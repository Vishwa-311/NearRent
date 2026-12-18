import mongoose from 'mongoose';
import { Item } from '../models/Item.js';
import { Booking, ACTIVE_STATUSES } from '../models/Booking.js';
import { Review } from '../models/Review.js';
import {
  DEFAULT_RADIUS_KM,
  DEFAULT_SERVICE_CENTER,
  EXPANDED_RADIUS_KM,
  SUPPORTED_SERVICE_AREAS,
  findSupportedServiceArea,
  supportedCityRegex,
} from '../config/serviceArea.js';
import { ApiError } from '../utils/ApiError.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { assertImagesBelongTo, deleteImages } from '../services/image.service.js';
import { CATEGORIES, CONDITIONS } from '../constants/categories.js';
import { SORT_OPTIONS } from '../validators/item.validators.js';
import { pageInfo, skipFor } from '../utils/pagination.js';

// Owner fields shown next to a listing (never email/phone).
const OWNER_PUBLIC_FIELDS = 'name city avatarUrl createdAt';

// Loads an item and checks the current user owns it. Used by update/delete.
async function findOwnedItem(itemId, user) {
  const item = await Item.findById(itemId);
  if (!item) throw ApiError.notFound('Item not found');
  if (!item.owner.equals(user._id)) throw ApiError.forbidden('Only the owner can change this listing');
  return item;
}

// GET /api/items/categories
export function getCategories(req, res) {
  res.json({ success: true, data: { categories: CATEGORIES, conditions: CONDITIONS } });
}

function matchingCategoryValues(pattern) {
  return CATEGORIES.filter((c) => pattern.test(c.value) || pattern.test(c.label)).map((c) => c.value);
}

function buildTokenMatch(token) {
  const pattern = new RegExp(escapeRegex(token), 'i');
  const clauses = [{ title: pattern }, { description: pattern }];
  const matchedCategories = matchingCategoryValues(pattern);
  if (matchedCategories.length > 0) {
    clauses.push({ category: { $in: matchedCategories } });
  }
  return { $or: clauses };
}

function buildItemFilter({ q, category, city, minPrice, maxPrice }) {
  const filter = { isActive: true };
  const tokens = String(q || '').trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 1) {
    filter.$or = buildTokenMatch(tokens[0]).$or;
  } else if (tokens.length > 1) {
    filter.$and = tokens.map(buildTokenMatch);
  }
  if (category) filter.category = category;
  if (city) filter.city = new RegExp(escapeRegex(city), 'i');
  if (minPrice !== undefined || maxPrice !== undefined) {
    filter.pricePerDay = {};
    if (minPrice !== undefined) filter.pricePerDay.$gte = minPrice;
    if (maxPrice !== undefined) filter.pricePerDay.$lte = maxPrice;
  }
  return filter;
}

function presentLeanItem(item) {
  return {
    ...item,
    dailyPrice: item.pricePerDay,
    securityDeposit: item.securityDeposit ?? 0,
  };
}

function buildGeoMatchFilter({ q, category, city, minPrice, maxPrice, excludeIds }) {
  const matchFilter = buildItemFilter({ q, category, minPrice, maxPrice });
  const supportedCity = supportedCityRegex();
  if (city) {
    matchFilter.$and = [
      ...(matchFilter.$and || []),
      { city: new RegExp(escapeRegex(city), 'i') },
      { city: supportedCity },
    ];
  } else {
    matchFilter.city = supportedCity;
  }
  if (excludeIds?.length) {
    matchFilter._id = { $nin: excludeIds.map((id) => new mongoose.Types.ObjectId(id)) };
  }
  return matchFilter;
}

function unsupportedServiceResponse(validatedQuery, search) {
  return {
    success: true,
    data: {
      items: [],
      pagination: pageInfo(validatedQuery, 0),
      serviceArea: {
        supported: false,
        supportedAreas: SUPPORTED_SERVICE_AREAS.map((a) => `${a.name}, ${a.state}`),
        expandedRadiusKm: EXPANDED_RADIUS_KM,
      },
      search,
    },
  };
}

async function runGeoItemSearch({
  validatedQuery,
  searchLat,
  searchLng,
  maxDistanceMeters,
  minDistanceMeters = 0,
  excludeIds,
}) {
  const { q, category, city, minPrice, maxPrice, sort } = validatedQuery;
  const effectiveSort = sort ?? 'distance';
  const matchFilter = buildGeoMatchFilter({ q, category, city, minPrice, maxPrice, excludeIds });

  const geoNear = {
    key: 'location',
    near: { type: 'Point', coordinates: [searchLng, searchLat] },
    distanceField: 'distanceMeters',
    maxDistance: maxDistanceMeters,
    spherical: true,
    query: matchFilter,
  };
  if (minDistanceMeters > 0) geoNear.minDistance = minDistanceMeters;

  const [aggregated] = await Item.aggregate([
    { $geoNear: geoNear },
    { $sort: SORT_OPTIONS[effectiveSort] },
    {
      $facet: {
        items: [
          { $skip: skipFor(validatedQuery) },
          { $limit: validatedQuery.limit },
          {
            $lookup: {
              from: 'users',
              localField: 'owner',
              foreignField: '_id',
              pipeline: [{ $project: { name: 1, city: 1, avatarUrl: 1, createdAt: 1 } }],
              as: 'owner',
            },
          },
          { $unwind: { path: '$owner', preserveNullAndEmptyArrays: true } },
          { $project: { __v: 0, bookingVersion: 0 } },
        ],
        meta: [{ $count: 'total' }],
      },
    },
  ]);

  const items = (aggregated?.items ?? []).map(({ distanceMeters, ...item }) => ({
    ...presentLeanItem(item),
    distanceKm: Number((distanceMeters / 1000).toFixed(1)),
  }));
  const total = aggregated?.meta?.[0]?.total ?? 0;

  return { items, total };
}

// GET /api/items?lat=&lng=&radiusKm=&q=&category=&city=&minPrice=&maxPrice=&sort=&page=&limit=
export async function listItems(req, res) {
  const { q, category, city, minPrice, maxPrice, lat, lng, radiusKm, sort } = req.validatedQuery;
  const isGeoSearch = lat !== undefined || lng !== undefined || radiusKm !== undefined;

  if (isGeoSearch) {
    const searchLat = lat ?? DEFAULT_SERVICE_CENTER.lat;
    const searchLng = lng ?? DEFAULT_SERVICE_CENTER.lng;
    const selectedRadiusKm = radiusKm ?? DEFAULT_RADIUS_KM;

    const area = findSupportedServiceArea(searchLat, searchLng);
    if (!area) {
      return res.json(
        unsupportedServiceResponse(req.validatedQuery, {
          lat: searchLat,
          lng: searchLng,
          radiusKm: selectedRadiusKm,
        })
      );
    }

    const { items, total } = await runGeoItemSearch({
      validatedQuery: req.validatedQuery,
      searchLat,
      searchLng,
      maxDistanceMeters: selectedRadiusKm * 1000,
    });

    return res.json({
      success: true,
      data: {
        items,
        pagination: pageInfo(req.validatedQuery, total),
        serviceArea: {
          supported: true,
          area: `${area.name}, ${area.state}`,
          expandedRadiusKm: EXPANDED_RADIUS_KM,
        },
        search: { lat: searchLat, lng: searchLng, radiusKm: selectedRadiusKm },
      },
    });
  }

  // Non-geospatial listing query (kept for backward compatibility with existing filters).
  const filter = buildItemFilter({ q, category, city, minPrice, maxPrice });
  const effectiveSort = sort && sort !== 'distance' ? sort : 'newest';

  // Run the page query and the total count in parallel.
  const [items, total] = await Promise.all([
    Item.find(filter)
      .sort(SORT_OPTIONS[effectiveSort])
      .skip(skipFor(req.validatedQuery))
      .limit(req.validatedQuery.limit)
      .populate('owner', OWNER_PUBLIC_FIELDS)
      .select('-__v -bookingVersion')
      .lean(), // plain objects: faster for read-only lists
    Item.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: {
      items: items.map(presentLeanItem),
      pagination: pageInfo(req.validatedQuery, total),
    },
  });
}

// GET /api/items/nearby-alternatives?lat=&lng=&radiusKm=&excludeIds=&q=&category=&city=&minPrice=&maxPrice=&sort=&page=&limit=
export async function listNearbyAlternatives(req, res) {
  const { lat, lng, radiusKm, excludeIds } = req.validatedQuery;
  const searchLat = lat ?? DEFAULT_SERVICE_CENTER.lat;
  const searchLng = lng ?? DEFAULT_SERVICE_CENTER.lng;
  const primaryRadiusKm = radiusKm ?? DEFAULT_RADIUS_KM;

  const area = findSupportedServiceArea(searchLat, searchLng);
  if (!area) {
    return res.json(
      unsupportedServiceResponse(req.validatedQuery, {
        lat: searchLat,
        lng: searchLng,
        primaryRadiusKm,
        expandedRadiusKm: EXPANDED_RADIUS_KM,
      })
    );
  }

  // Search strictly outside primaryRadiusKm up to EXPANDED_RADIUS_KM, excluding any primary item ids.
  const minDistanceMeters = primaryRadiusKm * 1000 + 0.001;
  const maxDistanceMeters = Math.max(EXPANDED_RADIUS_KM, primaryRadiusKm) * 1000;

  const { items, total } = await runGeoItemSearch({
    validatedQuery: req.validatedQuery,
    searchLat,
    searchLng,
    minDistanceMeters,
    maxDistanceMeters,
    excludeIds,
  });

  res.json({
    success: true,
    data: {
      items,
      pagination: pageInfo(req.validatedQuery, total),
      serviceArea: {
        supported: true,
        area: `${area.name}, ${area.state}`,
        expandedRadiusKm: EXPANDED_RADIUS_KM,
      },
      search: {
        lat: searchLat,
        lng: searchLng,
        primaryRadiusKm,
        expandedRadiusKm: EXPANDED_RADIUS_KM,
      },
    },
  });
}

// GET /api/items/mine  (protected) - the owner's listings, including paused ones
export async function listMyItems(req, res) {
  const items = await Item.find({ owner: req.user._id }).sort({ createdAt: -1 }).select('-__v -bookingVersion').lean();
  res.json({ success: true, data: { items: items.map(presentLeanItem) } });
}

// GET /api/items/:id  (public; paused listings are visible to their owner only)
export async function getItem(req, res) {
  const item = await Item.findById(req.params.id).populate('owner', OWNER_PUBLIC_FIELDS);
  const isOwner = Boolean(item?.owner && req.user && item.owner._id.equals(req.user._id));
  if (!item || (!item.isActive && !isOwner)) throw ApiError.notFound('Item not found');

  res.json({ success: true, data: { item } });
}

// POST /api/items  (protected)
export async function createItem(req, res) {
  await assertImagesBelongTo(req.body.images, req.user._id);
  const item = await Item.create({ ...req.body, owner: req.user._id });
  res.status(201).json({ success: true, data: { item } });
}

// PATCH /api/items/:id  (owner only)
export async function updateItem(req, res) {
  const item = await findOwnedItem(req.params.id, req.user);

  let removedImages = [];
  if (req.body.images) {
    await assertImagesBelongTo(req.body.images, req.user._id);
    const kept = new Set(req.body.images.map(String));
    removedImages = item.images.filter((id) => !kept.has(String(id)));
  }

  const { location, weeklyPrice, monthlyPrice, securityDeposit, ...fields } = req.body;
  // req.body holds only validated item fields (no owner, no ratings).
  Object.assign(item, fields);
  if (location === null) item.set('location', undefined);
  else if (location !== undefined) item.location = location;

  if (weeklyPrice === null) item.set('weeklyPrice', undefined);
  else if (weeklyPrice !== undefined) item.weeklyPrice = weeklyPrice;

  if (monthlyPrice === null) item.set('monthlyPrice', undefined);
  else if (monthlyPrice !== undefined) item.monthlyPrice = monthlyPrice;

  if (securityDeposit === null) item.securityDeposit = 0;
  else if (securityDeposit !== undefined) item.securityDeposit = securityDeposit;

  await item.save();
  await deleteImages(removedImages); // after a successful save, never before

  res.json({ success: true, data: { item } });
}

// DELETE /api/items/:id  (owner only)
export async function deleteItem(req, res) {
  const item = await findOwnedItem(req.params.id, req.user);

  // Don't pull a listing out from under renters who are waiting or booked.
  // Finished bookings keep the item's title as a snapshot, so history survives.
  const active = await Booking.exists({ item: item._id, status: { $in: ACTIVE_STATUSES } });
  if (active) {
    throw ApiError.conflict('This item has pending or upcoming bookings. Pause the listing instead, or resolve the bookings first.');
  }

  await item.deleteOne();
  await deleteImages(item.images);
  await Review.deleteMany({ item: item._id }); // nothing can show them once the listing is gone
  res.json({ success: true, data: { id: item._id } });
}
