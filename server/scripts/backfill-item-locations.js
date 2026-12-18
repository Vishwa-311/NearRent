// Safe, non-destructive audit and cleanup script for existing Item locations.
//
// Usage (dry run by default; makes NO writes):
//   node --env-file-if-exists=.env.development scripts/backfill-item-locations.js
//
// Apply cleanup of malformed location objects (unsets invalid `location` fields
// without inventing coordinates or deleting any products):
//   node --env-file-if-exists=.env.development scripts/backfill-item-locations.js --apply
//
// Refuses to write to production unless --force is also passed.
import { env } from '../src/config/env.js';
import { connectDB, disconnectDB } from '../src/config/db.js';
import { Item } from '../src/models/Item.js';
import { isValidGeoCoordinates } from '../src/utils/geo.js';

const applyChanges = process.argv.includes('--apply');
const forceProd = process.argv.includes('--force');

if (applyChanges && env.nodeEnv === 'production' && !forceProd) {
  console.error('Refusing to modify a production database. Pass --force alongside --apply if intended.');
  process.exit(1);
}

async function main() {
  await connectDB(env.mongoUri);

  const items = await Item.find({}).select('_id title city location').lean();
  let validCount = 0;
  let missingCount = 0;
  const malformedIds = [];
  const missingByCity = new Map();

  for (const item of items) {
    if (item.location === undefined || item.location === null) {
      missingCount += 1;
      const cityKey = item.city || '(unspecified)';
      missingByCity.set(cityKey, (missingByCity.get(cityKey) ?? 0) + 1);
      continue;
    }

    if (item.location.type === 'Point' && isValidGeoCoordinates(item.location.coordinates)) {
      validCount += 1;
      continue;
    }

    malformedIds.push(item._id);
  }

  console.log(`Scanned ${items.length} item(s):`);
  console.log(`- Valid GeoJSON Point location: ${validCount}`);
  console.log(`- Without coordinates (kept in dashboard, excluded from geo search): ${missingCount}`);
  console.log(`- Malformed location objects needing unset: ${malformedIds.length}`);

  if (missingByCity.size > 0) {
    console.log('Items without coordinates by city:');
    for (const [city, count] of [...missingByCity.entries()].sort((a, b) => b[1] - a[1])) {
      console.log(`  - ${city}: ${count}`);
    }
  }

  if (applyChanges) {
    if (malformedIds.length > 0) {
      // Unset malformed subdocuments instead of inventing coordinates.
      const res = await Item.updateMany({ _id: { $in: malformedIds } }, { $unset: { location: 1 } });
      console.log(`Unset malformed location on ${res.modifiedCount} item(s).`);
    }
    await Item.syncIndexes();
    console.log('Synced Item indexes (including location_2dsphere).');
  } else {
    console.log('Dry run complete. No database changes were made.');
  }

  const indexes = await Item.collection.indexes();
  console.log('Current Item indexes:', indexes.map((idx) => `${idx.name} (${JSON.stringify(idx.key)})`).join(', '));

  await disconnectDB();
}

main().catch(async (err) => {
  console.error(err);
  await disconnectDB();
  process.exit(1);
});
