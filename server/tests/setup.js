import { afterAll, afterEach, beforeAll } from 'vitest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

// Every test file gets a throwaway MongoDB running in memory, so tests are
// fast, repeatable and never touch Atlas. It's a one-node *replica set*
// (like Atlas) because accepting a booking uses a transaction, and MongoDB
// only supports transactions on replica sets.
let mongo;

beforeAll(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  await mongoose.connect(mongo.getUri());
  // Create collections and indexes up front: creating them inside a
  // transaction on first use isn't allowed.
  await Promise.all(Object.values(mongoose.models).map((model) => model.createCollection()));
  await mongoose.syncIndexes();
});

// Start each test with empty collections.
afterEach(async () => {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongo?.stop();
});
