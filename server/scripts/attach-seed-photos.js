// Adds photos to the demo listings that don't have any yet.
//   npm run seed:photos --prefix server
// Unlike seed.js this deletes nothing: bookings, reviews and users are left alone,
// and listings that already have photos are skipped, so it is safe to re-run.
import { env } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { User } from '../src/models/User.js';
import { Item } from '../src/models/Item.js';
import { SEED_PHOTOS, storeSeedPhoto } from './seedPhotos.js';

if (env.nodeEnv === 'production' && !process.argv.includes('--force')) {
  console.error('Refusing to change a production database. Pass --force if you really mean it.');
  process.exit(1);
}

const DEMO_EMAILS = ['priya@example.com', 'arjun@example.com', 'demo@example.com'];

async function main() {
  await connectDB(env.mongoUri);
  const owners = await User.find({ email: { $in: DEMO_EMAILS } }).select('_id');

  const items = await Item.find({
    owner: { $in: owners.map((o) => o._id) },
    title: { $in: Object.keys(SEED_PHOTOS) },
    images: { $size: 0 },
  }).select('title owner');

  for (const item of items) {
    const images = await storeSeedPhoto(item.title, item.owner);
    await Item.updateOne({ _id: item._id, images: { $size: 0 } }, { $set: { images } });
    console.log(`Added a photo to "${item.title}"`);
  }
  console.log(`Done: ${items.length} listing(s) updated.`);
  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
