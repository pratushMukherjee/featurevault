import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../database';
import {
  Feature,
  FeatureWithStats,
  CreateFeatureRequest,
  UpdateFeatureRequest,
} from '../models/feature';
import { getFeatureGroupById } from './featureGroupService';
import {
  validateRequiredString,
  validateOptionalString,
  validateDataType,
  validateOptionalPositiveInteger,
  ValidationError,
  NotFoundError,
} from '../utils/validators';
import { computeFeatureStats } from '../utils/statistics';

export function createFeature(body: CreateFeatureRequest): Feature {
  const db = getDatabase();
  const groupId = validateRequiredString(body.group_id, 'group_id');
  const name = validateRequiredString(body.name, 'name');
  const description = validateOptionalString(body.description, 'description') || null;
  const dataType = validateRequiredString(body.data_type, 'data_type');
  const ttlSeconds = validateOptionalPositiveInteger(body.ttl_seconds, 'ttl_seconds') || 86400;

  if (!validateDataType(dataType)) {
    throw new ValidationError('data_type must be one of: int, float, string, boolean, json');
  }

  // Verify group exists
  getFeatureGroupById(groupId);

  // Determine version: find the latest version for this group+name combo
  const versionStmt = db.prepare(
    'SELECT MAX(version) as max_version FROM features WHERE group_id = ? AND name = ?'
  );
  const result = versionStmt.get(groupId, name) as { max_version: number | null };
  const version = (result.max_version || 0) + 1;

  const id = uuidv4();
  const stmt = db.prepare(`
    INSERT INTO features (id, group_id, name, description, data_type, version, ttl_seconds)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  stmt.run(id, groupId, name, description, dataType, version, ttlSeconds);

  return getFeatureById(id);
}

export function listFeatures(groupId?: string): Feature[] {
  const db = getDatabase();

  if (groupId) {
    const stmt = db.prepare('SELECT * FROM features WHERE group_id = ? ORDER BY name, version DESC');
    return stmt.all(groupId) as Feature[];
  }

  const stmt = db.prepare('SELECT * FROM features ORDER BY name, version DESC');
  return stmt.all() as Feature[];
}

export function getFeatureById(id: string): Feature {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM features WHERE id = ?');
  const feature = stmt.get(id) as Feature | undefined;

  if (!feature) {
    throw new NotFoundError(`Feature with id '${id}' not found`);
  }

  return feature;
}

export function getFeatureWithStats(id: string): FeatureWithStats {
  const feature = getFeatureById(id);
  const db = getDatabase();

  // Get all values for this feature
  const valuesStmt = db.prepare('SELECT value FROM feature_values WHERE feature_id = ?');
  const values = (valuesStmt.all(id) as { value: string }[]).map((r) => r.value);

  // Get distinct entity count for computing null rate
  const entityStmt = db.prepare(
    'SELECT COUNT(DISTINCT entity_id) as total FROM feature_values WHERE feature_id = ?'
  );
  const entityResult = entityStmt.get(id) as { total: number };

  const stats = computeFeatureStats(values, feature.data_type, entityResult.total);

  return {
    ...feature,
    stats,
  };
}

export function updateFeature(id: string, body: UpdateFeatureRequest): Feature {
  const db = getDatabase();
  const feature = getFeatureById(id);

  const description = body.description !== undefined
    ? validateOptionalString(body.description, 'description') || null
    : feature.description;
  const ttlSeconds = body.ttl_seconds !== undefined
    ? validateOptionalPositiveInteger(body.ttl_seconds, 'ttl_seconds') || feature.ttl_seconds
    : feature.ttl_seconds;

  const stmt = db.prepare(`
    UPDATE features
    SET description = ?, ttl_seconds = ?, updated_at = datetime('now')
    WHERE id = ?
  `);

  stmt.run(description, ttlSeconds, id);
  return getFeatureById(id);
}

export function deleteFeature(id: string): void {
  const db = getDatabase();
  getFeatureById(id); // Verify exists

  const stmt = db.prepare('DELETE FROM features WHERE id = ?');
  stmt.run(id);
}

export function getLatestFeatureByGroupAndName(groupId: string, featureName: string): Feature | undefined {
  const db = getDatabase();
  const stmt = db.prepare(`
    SELECT * FROM features
    WHERE group_id = ? AND name = ?
    ORDER BY version DESC
    LIMIT 1
  `);
  return stmt.get(groupId, featureName) as Feature | undefined;
}

export function getTotalFeatureCount(): number {
  const db = getDatabase();
  const stmt = db.prepare('SELECT COUNT(*) as count FROM features');
  return (stmt.get() as { count: number }).count;
}

export function getTotalValueCount(): number {
  const db = getDatabase();
  const stmt = db.prepare('SELECT COUNT(*) as count FROM feature_values');
  return (stmt.get() as { count: number }).count;
}
