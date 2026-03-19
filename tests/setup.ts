import { initializeSchema, setDatabase, createInMemoryDatabase } from '../src/database';
import { featureCache } from '../src/cache/memoryCache';
import { beforeEach } from 'vitest';

beforeEach(() => {
  // Create a fresh in-memory database for each test
  const db = createInMemoryDatabase();
  initializeSchema(db);
  setDatabase(db);

  // Clear the cache before each test
  featureCache.clear();
});
