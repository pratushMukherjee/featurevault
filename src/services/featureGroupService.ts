import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../database';
import { FeatureGroup, FeatureGroupWithFeatures, CreateFeatureGroupRequest } from '../models/featureGroup';
import { Feature } from '../models/feature';
import {
  validateRequiredString,
  validateOptionalString,
  validateEntityType,
  ValidationError,
  NotFoundError,
} from '../utils/validators';

export function createFeatureGroup(body: CreateFeatureGroupRequest): FeatureGroup {
  const db = getDatabase();
  const name = validateRequiredString(body.name, 'name');
  const description = validateOptionalString(body.description, 'description') || null;
  const entityType = validateRequiredString(body.entity_type, 'entity_type');

  if (!validateEntityType(entityType)) {
    throw new ValidationError(
      `entity_type must be one of: user, merchant, loan, transaction`
    );
  }

  const id = uuidv4();
  const stmt = db.prepare(`
    INSERT INTO feature_groups (id, name, description, entity_type)
    VALUES (?, ?, ?, ?)
  `);

  try {
    stmt.run(id, name, description, entityType);
  } catch (err: unknown) {
    const error = err as { code?: string };
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw new ValidationError(`Feature group with name '${name}' already exists`);
    }
    throw err;
  }

  return getFeatureGroupById(id);
}

export function listFeatureGroups(): FeatureGroup[] {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM feature_groups ORDER BY created_at DESC');
  return stmt.all() as FeatureGroup[];
}

export function getFeatureGroupById(id: string): FeatureGroup {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM feature_groups WHERE id = ?');
  const group = stmt.get(id) as FeatureGroup | undefined;

  if (!group) {
    throw new NotFoundError(`Feature group with id '${id}' not found`);
  }

  return group;
}

export function getFeatureGroupWithFeatures(id: string): FeatureGroupWithFeatures {
  const group = getFeatureGroupById(id);
  const db = getDatabase();

  const featuresStmt = db.prepare('SELECT * FROM features WHERE group_id = ? ORDER BY name, version DESC');
  const features = featuresStmt.all(id) as Feature[];

  return {
    ...group,
    features,
  };
}

export function getFeatureGroupByName(name: string): FeatureGroup | undefined {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM feature_groups WHERE name = ?');
  return stmt.get(name) as FeatureGroup | undefined;
}
