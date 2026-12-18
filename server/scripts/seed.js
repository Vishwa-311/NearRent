// Fills the database with demo users, listings and reviewed past rentals.
//   npm run seed --prefix server
// Safe to re-run: it only replaces data belonging to the demo accounts below.
import { env } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Item } from '../src/models/Item.js';
import { Booking } from '../src/models/Booking.js';
import { Review } from '../src/models/Review.js';
import { Notification } from '../src/models/Notification.js';
import { addDays, todayDateOnly } from '../src/utils/dates.js';
import { deleteImages } from '../src/services/image.service.js';
import { calculatePrice } from '../src/services/booking.service.js';
import { storeSeedPhoto } from './seedPhotos.js';

if (env.nodeEnv === 'production' && !process.argv.includes('--force')) {
  console.error('Refusing to seed a production database. Pass --force if you really mean it.');
  process.exit(1);
}

const DEMO_PASSWORD = 'demo12345';

const owners = [
  { name: 'Priya Sharma', email: 'priya@example.com', city: 'Pune', bio: 'Weekend photographer and trekker.' },
  { name: 'Arjun Mehta', email: 'arjun@example.com', city: 'Mumbai', bio: 'DIY enthusiast with a garage full of tools.' },
  { name: 'Demo Renter', email: 'demo@example.com', city: 'Pune', bio: 'Rents gear for trips.' },
];

// [ownerIndex, item]
const items = [
  [0, { title: 'Canon EOS 200D DSLR with 18-55mm lens', category: 'cameras', condition: 'like-new', pricePerDay: 650, city: 'Pune',
    description: 'Lightweight DSLR, perfect for travel. Includes kit lens, 2 batteries, charger, 64 GB card and a shoulder bag.' }],
  [0, { title: 'GoPro Hero 11 action camera', category: 'cameras', condition: 'good', pricePerDay: 500, city: 'Pune',
    description: 'Waterproof to 10 m. Comes with chest mount, helmet mount, selfie stick and 3 batteries.' }],
  [0, { title: '4-person dome tent (Quechua)', category: 'outdoor', condition: 'good', pricePerDay: 300, city: 'Pune',
    description: 'Easy 10-minute setup, rainfly included. Used on a dozen Sahyadri treks, no tears.' }],
  [0, { title: 'Trekking backpack 60L with rain cover', category: 'outdoor', condition: 'like-new', pricePerDay: 150, city: 'Pune',
    description: 'Adjustable torso length, hip belt pockets, hydration sleeve. Ideal for 3-5 day treks.' }],
  [0, { title: 'Yamaha acoustic guitar F310', category: 'music', condition: 'good', pricePerDay: 200, city: 'Pune',
    description: 'Great beginner guitar, freshly restrung. Soft case and capo included.' }],
  [1, { title: 'Bosch cordless drill + bit set', category: 'tools', condition: 'good', pricePerDay: 180, city: 'Mumbai',
    description: '18V drill/driver with two batteries and a 30-piece bit set. Wall plugs available on request.' }],
  [1, { title: 'Pressure washer (Karcher K2)', category: 'tools', condition: 'good', pricePerDay: 400, city: 'Mumbai',
    description: 'Cleans cars, bikes, balconies. 110 bar. Hose and spray gun included.' }],
  [1, { title: 'PlayStation 5 with two controllers', category: 'electronics', condition: 'like-new', pricePerDay: 700, city: 'Mumbai',
    description: 'Disc edition with FIFA and Spider-Man 2. HDMI cable and charging dock included.' }],
  [1, { title: 'Party speaker JBL PartyBox 110', category: 'party', condition: 'good', pricePerDay: 900, city: 'Mumbai',
    description: '160W with light show and mic input. Battery lasts about 12 hours.' }],
  [1, { title: 'Hero Sprint 21-speed mountain bike', category: 'vehicles', condition: 'fair', pricePerDay: 250, city: 'Mumbai',
    description: 'Front suspension, disc brakes. Helmet and lock included. Some cosmetic scratches.' }],
  [1, { title: 'Badminton set with net and 4 rackets', category: 'sports', condition: 'good', pricePerDay: 120, city: 'Mumbai',
    description: 'Yonex rackets, portable net with stand, a tube of shuttles.' }],
  [0, { title: 'Projector 1080p with 100-inch screen', category: 'electronics', condition: 'good', pricePerDay: 800, city: 'Pune',
    description: 'Movie nights or presentations. HDMI, USB and a foldable tripod screen.' }],
];

// Completed rentals with reviews: [itemIndex, renterIndex, endedDaysAgo, days, rating, comment]
// (renters 0 = Priya, 1 = Arjun, 2 = Demo; nobody reviews their own item)
const pastRentals = [
  [0, 2, 20, 3, 5, 'Camera was spotless and Priya showed me the settings before I left. Great photos from Lonavala!'],
  [0, 1, 9, 2, 4, 'Works perfectly. One battery drained faster than the other, but two were plenty for a day.'],
  [2, 2, 30, 2, 5, 'Survived a rainy night at Rajmachi without a drop inside. Easy to pitch.'],
  [2, 1, 12, 3, 4, 'Good tent, a bit snug for four adults with backpacks.'],
  [11, 1, 6, 1, 4, 'Bright enough for an evening movie night on the terrace.'],
  [5, 0, 15, 1, 5, 'Mounted three shelves in an hour. Batteries were fully charged.'],
  [5, 2, 4, 2, 4, 'Did the job. Bring your own wall plugs.'],
  [7, 2, 8, 2, 5, 'Weekend sorted. Controllers were charged and both games worked.'],
  [9, 0, 18, 1, 3, 'Fine for a short ride, but the gears slip on the steeper climbs.'],
];

async function upsertOwner({ email, ...profile }) {
  let user = await User.findOne({ email });
  if (!user) user = new User({ email, password: DEMO_PASSWORD });
  Object.assign(user, profile);
  await user.save();
  return user;
}

async function main() {
  await connectDB(env.mongoUri);

  const users = [];
  for (const owner of owners) users.push(await upsertOwner(owner));
  const ownerIds = users.map((u) => u._id);

  // Remove only the demo accounts' previous listings (and their photos).
  const oldItems = await Item.find({ owner: { $in: ownerIds } }).select('images');
  await deleteImages(oldItems.flatMap((i) => i.images));
  await Item.deleteMany({ owner: { $in: ownerIds } });
  // ...and any bookings the demo accounts made or received, so none point at deleted items.
  await Booking.deleteMany({ $or: [{ owner: { $in: ownerIds } }, { renter: { $in: ownerIds } }] });
  await Review.deleteMany({ $or: [{ owner: { $in: ownerIds } }, { reviewer: { $in: ownerIds } }] });
  // Their notifications link to those bookings and items, so they go too (start with an empty bell).
  await Notification.deleteMany({ user: { $in: ownerIds } });

  // Spread createdAt over the past few weeks so "Newest" sorting looks natural.
  const now = Date.now();
  const docs = [];
  for (const [i, [ownerIndex, item]] of items.entries()) {
    const owner = users[ownerIndex]._id;
    docs.push({
      ...item,
      owner,
      images: await storeSeedPhoto(item.title, owner), // a real photo for each listing
      createdAt: new Date(now - i * 2 * 24 * 60 * 60 * 1000),
    });
  }
  const createdItems = await Item.insertMany(docs);

  // Past rentals with reviews, so ratings and "Top rated" have something to show.
  // These skip the API on purpose (the API only allows future dates).
  const today = todayDateOnly();
  const bookings = [];
  const reviewDocs = [];
  for (const [itemIndex, renterIndex, endedDaysAgo, days, rating, comment] of pastRentals) {
    const item = createdItems[itemIndex];
    const endDate = addDays(today, -endedDaysAgo);
    const startDate = addDays(endDate, -(days - 1));
    const reviewedAt = addDays(endDate, 1);
    const booking = new Booking({
      item: item._id,
      renter: users[renterIndex]._id,
      owner: item.owner,
      startDate,
      endDate,
      ...calculatePrice(item.pricePerDay, startDate, endDate), // days, pricePerDay, totalPrice
      itemTitle: item.title,
      status: 'completed',
      reviewed: true,
      statusHistory: [
        { status: 'pending', by: users[renterIndex]._id, at: addDays(startDate, -3) },
        { status: 'accepted', by: item.owner, at: addDays(startDate, -2) },
        { status: 'completed', by: item.owner, at: reviewedAt },
      ],
    });
    bookings.push(booking);
    reviewDocs.push({
      booking: booking._id,
      item: item._id,
      reviewer: users[renterIndex]._id,
      owner: item.owner,
      rating,
      comment,
      createdAt: reviewedAt,
    });
  }
  await Booking.insertMany(bookings);
  await Review.insertMany(reviewDocs);

  // Store each item's rating summary, as the review service would have.
  const byItem = new Map();
  for (const r of reviewDocs) byItem.set(String(r.item), [...(byItem.get(String(r.item)) ?? []), r.rating]);
  await Item.bulkWrite(
    [...byItem].map(([id, ratings]) => ({
      updateOne: {
        filter: { _id: id },
        update: { ratingCount: ratings.length, ratingAverage: ratings.reduce((a, b) => a + b, 0) / ratings.length },
      },
    }))
  );

  console.log(`Seeded ${users.length} users, ${docs.length} items and ${reviewDocs.length} reviewed past rentals.`);
  console.log(`Log in as any of: ${owners.map((o) => o.email).join(', ')} (password: ${DEMO_PASSWORD})`);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
