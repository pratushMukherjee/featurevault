// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite');
import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';
import * as fs from 'fs';

const sampleDataPath = path.join(__dirname, 'sample_features.json');
const sampleData = JSON.parse(fs.readFileSync(sampleDataPath, 'utf-8'));

const dbPath = process.env.DB_PATH || path.join(__dirname, '..', 'featurevault.db');
const db = new DatabaseSync(dbPath);
db.exec('PRAGMA journal_mode = WAL');
db.exec('PRAGMA foreign_keys = ON');

console.log(`Seeding database at: ${dbPath}`);

// Initialize schema
db.exec(`
  CREATE TABLE IF NOT EXISTS feature_groups (
    id TEXT PRIMARY KEY,
    name TEXT UNIQUE NOT NULL,
    description TEXT,
    entity_type TEXT NOT NULL CHECK(entity_type IN ('user', 'merchant', 'loan', 'transaction')),
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS features (
    id TEXT PRIMARY KEY,
    group_id TEXT NOT NULL REFERENCES feature_groups(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    description TEXT,
    data_type TEXT NOT NULL CHECK(data_type IN ('int', 'float', 'string', 'boolean', 'json')),
    version INTEGER NOT NULL DEFAULT 1,
    ttl_seconds INTEGER DEFAULT 86400,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now')),
    UNIQUE(group_id, name, version)
  );

  CREATE TABLE IF NOT EXISTS feature_values (
    id TEXT PRIMARY KEY,
    feature_id TEXT NOT NULL REFERENCES features(id) ON DELETE CASCADE,
    entity_id TEXT NOT NULL,
    value TEXT NOT NULL,
    ingested_at TEXT DEFAULT (datetime('now')),
    expires_at TEXT
  );

  CREATE TABLE IF NOT EXISTS ingestion_jobs (
    id TEXT PRIMARY KEY,
    feature_group_id TEXT NOT NULL REFERENCES feature_groups(id),
    status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'running', 'completed', 'failed')),
    records_total INTEGER DEFAULT 0,
    records_processed INTEGER DEFAULT 0,
    records_failed INTEGER DEFAULT 0,
    started_at TEXT,
    completed_at TEXT,
    error_message TEXT,
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE INDEX IF NOT EXISTS idx_feature_values_feature_entity ON feature_values(feature_id, entity_id);
  CREATE INDEX IF NOT EXISTS idx_feature_values_expires ON feature_values(expires_at);
  CREATE INDEX IF NOT EXISTS idx_features_group ON features(group_id);
  CREATE INDEX IF NOT EXISTS idx_ingestion_status ON ingestion_jobs(status);
`);

// Clear existing data
db.exec('DELETE FROM feature_values');
db.exec('DELETE FROM ingestion_jobs');
db.exec('DELETE FROM features');
db.exec('DELETE FROM feature_groups');

console.log('Cleared existing data');

// Prepare statements
const insertGroup = db.prepare(`
  INSERT INTO feature_groups (id, name, description, entity_type)
  VALUES (?, ?, ?, ?)
`);

const insertFeature = db.prepare(`
  INSERT INTO features (id, group_id, name, description, data_type, version, ttl_seconds)
  VALUES (?, ?, ?, ?, ?, 1, ?)
`);

const insertValue = db.prepare(`
  INSERT INTO feature_values (id, feature_id, entity_id, value, expires_at)
  VALUES (?, ?, ?, ?, ?)
`);

interface FeatureGroupDef {
  name: string;
  description: string;
  entity_type: string;
  features: Array<{
    name: string;
    description: string;
    data_type: string;
    ttl_seconds: number;
  }>;
}

interface SampleRecord {
  entity_id: string;
  features: Record<string, string | number | boolean>;
}

const groupMap = new Map<string, string>();
const featureMap = new Map<string, { id: string; data_type: string; ttl_seconds: number }>();

// Run all inserts in a transaction
db.exec('BEGIN');
try {
  // Create feature groups and features
  for (const groupDef of sampleData.feature_groups as FeatureGroupDef[]) {
    const groupId = uuidv4();
    insertGroup.run(groupId, groupDef.name, groupDef.description, groupDef.entity_type);
    groupMap.set(groupDef.name, groupId);
    console.log(`  Created feature group: ${groupDef.name} (${groupDef.entity_type})`);

    for (const featureDef of groupDef.features) {
      const featureId = uuidv4();
      insertFeature.run(
        featureId,
        groupId,
        featureDef.name,
        featureDef.description,
        featureDef.data_type,
        featureDef.ttl_seconds
      );
      featureMap.set(`${groupDef.name}:${featureDef.name}`, {
        id: featureId,
        data_type: featureDef.data_type,
        ttl_seconds: featureDef.ttl_seconds,
      });
      console.log(`    Created feature: ${featureDef.name} (${featureDef.data_type})`);
    }
  }

  // Insert sample values
  for (const [groupName, records] of Object.entries(sampleData.sample_data) as Array<[string, SampleRecord[]]>) {
    console.log(`\n  Ingesting data for ${groupName}:`);
    for (const record of records) {
      for (const [featureName, value] of Object.entries(record.features)) {
        const key = `${groupName}:${featureName}`;
        const featureInfo = featureMap.get(key);
        if (!featureInfo) {
          console.warn(`    Warning: Feature ${key} not found, skipping`);
          continue;
        }

        const expiresAt = new Date(Date.now() + featureInfo.ttl_seconds * 1000)
          .toISOString()
          .replace('T', ' ')
          .replace('Z', '')
          .split('.')[0];

        insertValue.run(uuidv4(), featureInfo.id, record.entity_id, String(value), expiresAt);
      }
      console.log(`    Ingested features for ${record.entity_id}`);
    }
  }

  // Create a sample ingestion job record
  const jobId = uuidv4();
  const userGroupId = groupMap.get('user_features');
  if (userGroupId) {
    db.prepare(`
      INSERT INTO ingestion_jobs (id, feature_group_id, status, records_total, records_processed, records_failed, started_at, completed_at)
      VALUES (?, ?, 'completed', 10, 10, 0, datetime('now'), datetime('now'))
    `).run(jobId, userGroupId);
    console.log('\n  Created sample ingestion job');
  }

  db.exec('COMMIT');
} catch (err) {
  db.exec('ROLLBACK');
  throw err;
}

const groupCount = (db.prepare('SELECT COUNT(*) as c FROM feature_groups').get() as { c: number }).c;
const featureCount = (db.prepare('SELECT COUNT(*) as c FROM features').get() as { c: number }).c;
const valueCount = (db.prepare('SELECT COUNT(*) as c FROM feature_values').get() as { c: number }).c;

console.log(`\nSeed complete:`);
console.log(`  Feature groups: ${groupCount}`);
console.log(`  Features: ${featureCount}`);
console.log(`  Feature values: ${valueCount}`);

db.close();
