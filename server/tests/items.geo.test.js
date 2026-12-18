import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { Item } from '../src/models/Item.js';
import { api, authHeader, createUser } from './helpers.js';

const validItem = (overrides = {}) => ({
  title: 'Bosch Cordless Drill Kit',
  description: '18V drill with two batteries and bit set for home projects.',
  category: 'tools',
  condition: 'good',
  pricePerDay: 250,
  city: 'Ambarnath',
  ...overrides,
});

describe('Item GeoJSON location foundation', () => {
  it('defines exactly one 2dsphere index on location with no duplicates', async () => {
    const indexes = await Item.collection.indexes();
    const geoIndexes = indexes.filter((idx) => idx.key?.location === '2dsphere');
    expect(geoIndexes).toHaveLength(1);
    expect(geoIndexes[0].name).toBe('location_2dsphere');
  });

  it('allows creating products without location and keeps them in owner mine & dashboard', async () => {
    const { token } = await createUser();
    const res = await api().post('/api/items').set(authHeader(token)).send(validItem());

    expect(res.status).toBe(201);
    expect(res.body.data.item.location).toBeUndefined();

    const stored = await Item.findById(res.body.data.item._id).lean();
    expect(stored.location).toBeUndefined();

    const mine = await api().get('/api/items/mine').set(authHeader(token));
    expect(mine.status).toBe(200);
    expect(mine.body.data.items).toHaveLength(1);

    const dash = await api().get('/api/dashboard').set(authHeader(token));
    expect(dash.status).toBe(200);
    expect(dash.body.data.listings).toHaveLength(1);
  });

  it('saves valid GeoJSON Point coordinates in [longitude, latitude] order', async () => {
    const { token } = await createUser();
    const res = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send(validItem({ location: { type: 'Point', coordinates: [73.1926, 19.1825] } }));

    expect(res.status).toBe(201);
    expect(res.body.data.item.location).toEqual({
      type: 'Point',
      coordinates: [73.1926, 19.1825],
    });

    // Also defaults type to "Point" when omitted inside a valid location object.
    const defaulted = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send(validItem({ location: { coordinates: [-180, 90] } }));

    expect(defaulted.status).toBe(201);
    expect(defaulted.body.data.item.location).toEqual({
      type: 'Point',
      coordinates: [-180, 90],
    });

    const maxBoundary = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send(validItem({ location: { type: 'Point', coordinates: [180, -90] } }));
    expect(maxBoundary.status).toBe(201);
  });

  it.each([
    ['longitude below -180', { type: 'Point', coordinates: [-180.01, 19.18] }],
    ['longitude above 180', { type: 'Point', coordinates: [180.01, 19.18] }],
    ['latitude below -90', { type: 'Point', coordinates: [73.19, -90.01] }],
    ['latitude above 90', { type: 'Point', coordinates: [73.19, 90.01] }],
    ['empty coordinates array', { type: 'Point', coordinates: [] }],
    ['single coordinate', { type: 'Point', coordinates: [73.19] }],
    ['three coordinates', { type: 'Point', coordinates: [73.19, 19.18, 10] }],
    ['string coordinates', { type: 'Point', coordinates: ['73.19', '19.18'] }],
    ['null coordinate element', { type: 'Point', coordinates: [73.19, null] }],
    ['missing coordinates', { type: 'Point' }],
    ['empty object', {}],
    ['unsupported GeoJSON type', { type: 'Polygon', coordinates: [73.19, 19.18] }],
    ['plain string', 'Ambarnath'],
    ['null on create', null],
  ])('rejects malformed location on create (%s)', async (_label, badLocation) => {
    const { token } = await createUser();
    const res = await api()
      .post('/api/items')
      .set(authHeader(token))
      .send(validItem({ location: badLocation }));

    expect(res.status).toBe(400);
    expect(await Item.countDocuments()).toBe(0);
  });

  it('allows adding, updating, preserving, and clearing location via PATCH', async () => {
    const { token } = await createUser();
    const created = await api().post('/api/items').set(authHeader(token)).send(validItem());
    const id = created.body.data.item._id;

    // Add location
    const added = await api()
      .patch(`/api/items/${id}`)
      .set(authHeader(token))
      .send({ location: { type: 'Point', coordinates: [73.1926, 19.1825] } });
    expect(added.status).toBe(200);
    expect(added.body.data.item.location).toEqual({
      type: 'Point',
      coordinates: [73.1926, 19.1825],
    });

    // Unrelated PATCH preserves existing location
    const preserved = await api()
      .patch(`/api/items/${id}`)
      .set(authHeader(token))
      .send({ pricePerDay: 300 });
    expect(preserved.status).toBe(200);
    expect(preserved.body.data.item.location).toEqual({
      type: 'Point',
      coordinates: [73.1926, 19.1825],
    });

    // Malformed PATCH is rejected and keeps old location intact
    const badPatch = await api()
      .patch(`/api/items/${id}`)
      .set(authHeader(token))
      .send({ location: { type: 'Point', coordinates: [200, 19] } });
    expect(badPatch.status).toBe(400);

    // Clear location with null
    const cleared = await api()
      .patch(`/api/items/${id}`)
      .set(authHeader(token))
      .send({ location: null });
    expect(cleared.status).toBe(200);
    expect(cleared.body.data.item.location).toBeUndefined();

    const stored = await Item.findById(id).lean();
    expect(stored.location).toBeUndefined();
  });

  it('enforces GeoJSON validation at Mongoose schema level too', async () => {
    const { user } = await createUser();
    await expect(
      Item.create({
        ...validItem(),
        owner: user._id,
        location: { type: 'Point', coordinates: [190, 19] },
      })
    ).rejects.toThrow();

    await expect(
      Item.create({
        ...validItem(),
        owner: user._id,
        location: { type: 'Point' },
      })
    ).rejects.toThrow();
  });

  it('excludes items without coordinates from $geoNear while returning nearby items', async () => {
    const { token } = await createUser();

    // 1. Ambarnath East (~0 km from search center)
    await api()
      .post('/api/items')
      .set(authHeader(token))
      .send(validItem({ title: 'Ambarnath Item', location: { type: 'Point', coordinates: [73.1926, 19.1825] } }));

    // 2. Ulhasnagar (~3.4 km away)
    await api()
      .post('/api/items')
      .set(authHeader(token))
      .send(validItem({ title: 'Ulhasnagar Item', location: { type: 'Point', coordinates: [73.175, 19.208] } }));

    // 3. Pune (~95 km away, outside 5 km)
    await api()
      .post('/api/items')
      .set(authHeader(token))
      .send(validItem({ title: 'Pune Item', city: 'Pune', location: { type: 'Point', coordinates: [73.8567, 18.5204] } }));

    // 4. Legacy / coordinate-less item
    await api()
      .post('/api/items')
      .set(authHeader(token))
      .send(validItem({ title: 'No Coordinates Item' }));

    const within5Km = await Item.aggregate([
      {
        $geoNear: {
          near: { type: 'Point', coordinates: [73.1926, 19.1825] },
          distanceField: 'distanceMeters',
          maxDistance: 5000,
          spherical: true,
          query: { isActive: true },
        },
      },
    ]);

    expect(within5Km.map((i) => i.title)).toEqual(['Ambarnath Item', 'Ulhasnagar Item']);
    expect(within5Km[0].distanceMeters).toBe(0);
    expect(within5Km[1].distanceMeters).toBeGreaterThan(3000);
    expect(within5Km[1].distanceMeters).toBeLessThan(5000);
  });
});

async function seedRadiusItems() {
  const owner = await createUser({
    name: 'Ambarnath Owner',
    email: 'ambarnath-owner@example.com',
    phone: '9876543210',
    city: 'Ambarnath',
  });

  // ~0.0 km from Ambarnath center (19.1825, 73.1926)
  const center = await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send(
      validItem({
        title: 'Center Drill',
        category: 'tools',
        pricePerDay: 200,
        city: 'Ambarnath',
        location: { type: 'Point', coordinates: [73.1926, 19.1825] },
      })
    );

  // ~0.8 km away (Ambarnath East)
  const east = await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send(
      validItem({
        title: 'East Camera',
        category: 'cameras',
        pricePerDay: 600,
        city: 'Ambarnath East',
        location: { type: 'Point', coordinates: [73.198, 19.188] },
      })
    );

  // ~2.3 km away (Ambarnath West: outside 2 km, inside 5 km)
  const west = await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send(
      validItem({
        title: 'West Projector',
        category: 'electronics',
        pricePerDay: 450,
        city: 'Ambarnath West',
        location: { type: 'Point', coordinates: [73.172, 19.19] },
      })
    );

  // ~4.7 km away (still Ambarnath, near 5 km edge)
  const outer = await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send(
      validItem({
        title: 'Outer Ambarnath Tent',
        category: 'outdoor',
        pricePerDay: 350,
        city: 'Ambarnath',
        location: { type: 'Point', coordinates: [73.23, 19.16] },
      })
    );

  // Unsupported city within 4.8 km (must NEVER appear)
  await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send(
      validItem({
        title: 'Badlapur Drill',
        category: 'tools',
        pricePerDay: 150,
        city: 'Badlapur',
        location: { type: 'Point', coordinates: [73.2355, 19.1668] },
      })
    );

  // Unsupported city far away (Pune)
  await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send(
      validItem({
        title: 'Pune Camera',
        category: 'cameras',
        pricePerDay: 500,
        city: 'Pune',
        location: { type: 'Point', coordinates: [73.8567, 18.5204] },
      })
    );

  // Ambarnath item without coordinates (must NOT appear in nearby search)
  await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send(validItem({ title: 'No Coords Ambarnath Item', category: 'tools', pricePerDay: 180, city: 'Ambarnath' }));

  // Paused Ambarnath item within 0 km (must NOT appear)
  const paused = await api()
    .post('/api/items')
    .set(authHeader(owner.token))
    .send(
      validItem({
        title: 'Paused Center Drill',
        category: 'tools',
        pricePerDay: 100,
        city: 'Ambarnath',
        location: { type: 'Point', coordinates: [73.1926, 19.1825] },
      })
    );
  await api().patch(`/api/items/${paused.body.data.item._id}`).set(authHeader(owner.token)).send({ isActive: false });

  return {
    owner,
    ids: {
      center: center.body.data.item._id,
      east: east.body.data.item._id,
      west: west.body.data.item._id,
      outer: outer.body.data.item._id,
    },
  };
}

describe('GET /api/items radius-based discovery', () => {

  it('filters strictly by 2 km vs 5 km radius and returns distanceKm ascending', async () => {
    await seedRadiusItems();

    const r2 = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 2 });
    expect(r2.status).toBe(200);
    expect(r2.body.data.serviceArea).toMatchObject({ supported: true, area: 'Ambarnath, Maharashtra' });
    expect(r2.body.data.serviceArea.expandedRadiusKm).toBeGreaterThan(5);
    expect(r2.body.data.items.map((i) => i.title)).toEqual(['Center Drill', 'East Camera']);
    expect(r2.body.data.items[0].distanceKm).toBe(0);
    expect(r2.body.data.items[1].distanceKm).toBeGreaterThan(0.5);
    expect(r2.body.data.items[1].distanceKm).toBeLessThanOrEqual(2);
    expect(r2.body.data.pagination.total).toBe(2);

    const r5 = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 5 });
    expect(r5.status).toBe(200);
    expect(r5.body.data.items.map((i) => i.title)).toEqual([
      'Center Drill',
      'East Camera',
      'West Projector',
      'Outer Ambarnath Tent',
    ]);
    expect(r5.body.data.items[2].distanceKm).toBeGreaterThan(2);
    expect(r5.body.data.items[2].distanceKm).toBeLessThanOrEqual(5);
    expect(r5.body.data.items[3].distanceKm).toBeGreaterThan(4);
    expect(r5.body.data.items[3].distanceKm).toBeLessThanOrEqual(5);
    expect(r5.body.data.pagination.total).toBe(4);
  });

  it('preserves category, keyword, price filters, sorting, and pagination after $geoNear', async () => {
    await seedRadiusItems();

    const filtered = await api().get('/api/items').query({
      lat: 19.1825,
      lng: 73.1926,
      radiusKm: 5,
      minPrice: 300,
      maxPrice: 650,
      sort: 'price_asc',
      page: 2,
      limit: 2,
    });
    expect(filtered.status).toBe(200);
    // Matching items in [300..650]: Outer Ambarnath Tent (350), West Projector (450), East Camera (600)
    expect(filtered.body.data.pagination).toEqual({ page: 2, limit: 2, total: 3, pages: 2 });
    expect(filtered.body.data.items.map((i) => i.title)).toEqual(['East Camera']);

    const keyword = await api().get('/api/items').query({
      lat: 19.1825,
      lng: 73.1926,
      radiusKm: 5,
      q: 'camera',
      category: 'cameras',
    });
    expect(keyword.status).toBe(200);
    expect(keyword.body.data.items.map((i) => i.title)).toEqual(['East Camera']);
  });

  it('never exposes private owner fields (email, phone, password) in geo responses', async () => {
    await seedRadiusItems();

    const res = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 2 });
    expect(res.status).toBe(200);
    const owner = res.body.data.items[0].owner;
    expect(owner.name).toBe('Ambarnath Owner');
    expect(owner.city).toBe('Ambarnath');
    expect(owner.email).toBeUndefined();
    expect(owner.phone).toBeUndefined();
    expect(owner.password).toBeUndefined();
    expect(owner.tokenVersion).toBeUndefined();
  });

  it('returns empty results when searching from an unsupported city (Pune / Badlapur)', async () => {
    await seedRadiusItems();

    const pune = await api().get('/api/items').query({ lat: 18.5204, lng: 73.8567, radiusKm: 5 });
    expect(pune.status).toBe(200);
    expect(pune.body.data.serviceArea.supported).toBe(false);
    expect(pune.body.data.items).toEqual([]);
    expect(pune.body.data.pagination.total).toBe(0);

    const badlapur = await api().get('/api/items').query({ lat: 19.1668, lng: 73.2355, radiusKm: 5 });
    expect(badlapur.status).toBe(200);
    expect(badlapur.body.data.serviceArea.supported).toBe(false);
    expect(badlapur.body.data.items).toEqual([]);
  });

  it('rejects invalid radiusKm and incomplete coordinates', async () => {
    const badRadius = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 10 });
    expect(badRadius.status).toBe(400);
    expect(badRadius.body.details?.radiusKm).toBeDefined();

    const missingLng = await api().get('/api/items').query({ lat: 19.1825, radiusKm: 5 });
    expect(missingLng.status).toBe(400);
    expect(missingLng.body.details?.lng).toBeDefined();
  });
});

describe('GET /api/items/nearby-alternatives', () => {
  it('returns empty primary results when filtering for electronics within 2 km, then returns nearby alternatives only on expand', async () => {
    await seedRadiusItems();

    // Primary 2 km search for electronics -> 0 items (must NOT automatically return West Projector at 2.3 km)
    const primary = await api()
      .get('/api/items')
      .query({ lat: 19.1825, lng: 73.1926, radiusKm: 2, category: 'electronics' });
    expect(primary.status).toBe(200);
    expect(primary.body.data.items).toEqual([]);

    // Explicit Expand Nearby Search for 2 km -> returns West Projector (2.3 km away)
    const expanded = await api()
      .get('/api/items/nearby-alternatives')
      .query({ lat: 19.1825, lng: 73.1926, radiusKm: 2, category: 'electronics' });
    expect(expanded.status).toBe(200);
    expect(expanded.body.data.items.map((i) => i.title)).toEqual(['West Projector']);
    expect(expanded.body.data.items[0].distanceKm).toBeGreaterThan(2);
    expect(expanded.body.data.search.primaryRadiusKm).toBe(2);
    expect(expanded.body.data.search.expandedRadiusKm).toBeGreaterThan(5);
  });

  it('works for 5 km primary radius and excludes primary results and duplicate excludeIds', async () => {
    const { owner, ids } = await seedRadiusItems();

    // Add an Ambarnath listing ~7.5 km away (outside 5 km, inside expanded 15 km)
    await api()
      .post('/api/items')
      .set(authHeader(owner.token))
      .send(
        validItem({
          title: 'Far Ambarnath Generator',
          category: 'tools',
          pricePerDay: 900,
          city: 'Ambarnath',
          location: { type: 'Point', coordinates: [73.255, 19.215] },
        })
      );

    // 5 km primary search returns Center Drill, East Camera, West Projector, Outer Ambarnath Tent
    const primary5 = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 5 });
    expect(primary5.body.data.items).toHaveLength(4);

    // Expanded from 5 km excludes all <= 5 km items and excludes unsupported Badlapur/Pune + paused + no-coords items
    const expanded5 = await api()
      .get('/api/items/nearby-alternatives')
      .query({ lat: 19.1825, lng: 73.1926, radiusKm: 5 });
    expect(expanded5.status).toBe(200);
    expect(expanded5.body.data.items.map((i) => i.title)).toEqual(['Far Ambarnath Generator']);
    expect(expanded5.body.data.items[0].distanceKm).toBeGreaterThan(5);

    // Also excludes explicit excludeIds when passed
    const expanded2 = await api()
      .get('/api/items/nearby-alternatives')
      .query({
        lat: 19.1825,
        lng: 73.1926,
        radiusKm: 2,
        excludeIds: `${ids.center},${ids.east},${ids.west}`,
      });
    expect(expanded2.status).toBe(200);
    expect(expanded2.body.data.items.map((i) => i.title)).toEqual(['Outer Ambarnath Tent', 'Far Ambarnath Generator']);
  });

  it('returns empty alternatives when none match filters and enforces Ambarnath service area', async () => {
    await seedRadiusItems();

    const noMatches = await api()
      .get('/api/items/nearby-alternatives')
      .query({ lat: 19.1825, lng: 73.1926, radiusKm: 5, category: 'music' });
    expect(noMatches.status).toBe(200);
    expect(noMatches.body.data.items).toEqual([]);
    expect(noMatches.body.data.pagination.total).toBe(0);

    // Unsupported city search point (Pune) must not bypass Ambarnath restriction
    const pune = await api()
      .get('/api/items/nearby-alternatives')
      .query({ lat: 18.5204, lng: 73.8567, radiusKm: 5 });
    expect(pune.status).toBe(200);
    expect(pune.body.data.serviceArea.supported).toBe(false);
    expect(pune.body.data.items).toEqual([]);
  });

  it('rejects malformed excludeIds and malformed geo/price parameters on nearby-alternatives', async () => {
    const res = await api()
      .get('/api/items/nearby-alternatives')
      .query({ lat: 19.1825, lng: 73.1926, radiusKm: 2, excludeIds: 'not-an-objectid' });
    expect(res.status).toBe(400);
    expect(res.body.details?.excludeIds).toBeDefined();

    const missingLng = await api()
      .get('/api/items/nearby-alternatives')
      .query({ lat: 19.1825, radiusKm: 2 });
    expect(missingLng.status).toBe(400);
    expect(missingLng.body.details?.lng).toBeDefined();

    const badPrice = await api()
      .get('/api/items/nearby-alternatives')
      .query({ lat: 19.1825, lng: 73.1926, radiusKm: 2, minPrice: 900, maxPrice: 100 });
    expect(badPrice.status).toBe(400);
    expect(badPrice.body.details?.minPrice).toBeDefined();

    const badCoords = await api()
      .get('/api/items')
      .query({ lat: 'abc', lng: 73.1926, radiusKm: 5 });
    expect(badCoords.status).toBe(400);

    const outOfRange = await api()
      .get('/api/items')
      .query({ lat: 95, lng: -185, radiusKm: -5 });
    expect(outOfRange.status).toBe(400);
  });

  it('handles legacy products with null/missing location without crashing geo queries or dashboards', async () => {
    const { owner } = await seedRadiusItems();
    await Item.collection.insertOne({
      owner: new mongoose.Types.ObjectId(owner.user._id),
      title: 'Raw Legacy Null Location Item',
      description: 'Inserted directly in DB with location: null',
      category: 'tools',
      condition: 'good',
      pricePerDay: 120,
      city: 'Ambarnath',
      images: [],
      isActive: true,
      ratingAverage: 0,
      ratingCount: 0,
      bookingVersion: 0,
      location: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    const geoRes = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 5 });
    expect(geoRes.status).toBe(200);
    expect(geoRes.body.data.items.some((i) => i.title === 'Raw Legacy Null Location Item')).toBe(false);

    const dash = await api().get('/api/dashboard').set(authHeader(owner.token));
    expect(dash.status).toBe(200);
    expect(dash.body.data.listings.some((i) => i.title === 'Raw Legacy Null Location Item')).toBe(true);
  });

  it('paginates geo results strictly within radius without leaking distant items on later pages', async () => {
    await seedRadiusItems();

    const page1 = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 2, page: 1, limit: 1 });
    expect(page1.status).toBe(200);
    expect(page1.body.data.items.map((i) => i.title)).toEqual(['Center Drill']);
    expect(page1.body.data.pagination).toEqual({ page: 1, limit: 1, total: 2, pages: 2 });

    const page2 = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 2, page: 2, limit: 1 });
    expect(page2.status).toBe(200);
    expect(page2.body.data.items.map((i) => i.title)).toEqual(['East Camera']);

    const page3 = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 2, page: 3, limit: 1 });
    expect(page3.status).toBe(200);
    expect(page3.body.data.items).toEqual([]);
  });

  it('matches category names and multi-word queries when searching by keyword', async () => {
    const owner = await createUser({ email: 'cam-owner@example.com', name: 'Cam Owner' });
    await api()
      .post('/api/items')
      .set(authHeader(owner.token))
      .send(
        validItem({
          title: 'Canon Cam 360',
          description: 'Great condition 360 unit',
          category: 'cameras',
          city: 'Ambernath',
          location: { type: 'Point', coordinates: [73.195843, 19.191567] },
        })
      );

    const single = await api().get('/api/items').query({ lat: 19.1825, lng: 73.1926, radiusKm: 2, q: 'camera' });
    expect(single.status).toBe(200);
    expect(single.body.data.items.map((i) => i.title)).toEqual(['Canon Cam 360']);

    const multi = await api()
      .get('/api/items')
      .query({ lat: 19.1825, lng: 73.1926, radiusKm: 5, q: 'canon camera' });
    expect(multi.status).toBe(200);
    expect(multi.body.data.items.map((i) => i.title)).toEqual(['Canon Cam 360']);

    const mismatch = await api()
      .get('/api/items')
      .query({ lat: 19.1825, lng: 73.1926, radiusKm: 5, q: 'camera', category: 'tools' });
    expect(mismatch.status).toBe(200);
    expect(mismatch.body.data.items).toEqual([]);
  });
});
