import { getDatabase } from '../database';
import { featureCache } from '../cache/memoryCache';
import { getFeatureGroupByName } from './featureGroupService';
import { getLatestFeatureByGroupAndName } from './featureService';
import {
  EntityFeatureRequest,
  BatchEntityFeatureRequest,
  EntityFeatureResponse,
  ServedFeatureValue,
} from '../models/entity';
import {
  validateRequiredString,
  validateArray,
  validateFeatureReference,
  ValidationError,
  NotFoundError,
} from '../utils/validators';

function parseStoredValue(value: string, dataType: string): string | number | boolean | object | null {
  switch (dataType) {
    case 'int':
      return parseInt(value, 10);
    case 'float':
      return parseFloat(value);
    case 'boolean':
      return value === 'true';
    case 'json':
      try {
        return JSON.parse(value);
      } catch {
        return value;
      }
    case 'string':
    default:
      return value;
  }
}

function isFresh(ingestedAt: string, ttlSeconds: number): boolean {
  const ingestedTime = new Date(ingestedAt + 'Z').getTime();
  const now = Date.now();
  return now - ingestedTime < ttlSeconds * 1000;
}

export function serveFeatures(request: EntityFeatureRequest): EntityFeatureResponse {
  const entityType = validateRequiredString(request.entity_type, 'entity_type');
  const entityId = validateRequiredString(request.entity_id, 'entity_id');
  validateArray(request.features, 'features');

  const db = getDatabase();
  const servedFeatures: ServedFeatureValue[] = [];

  for (const featureRef of request.features) {
    const ref = validateFeatureReference(featureRef as string);
    const cacheKey = `${ref.groupName}:${ref.featureName}:${entityId}`;

    // Check cache first
    const cachedValue = featureCache.get(cacheKey);
    if (cachedValue !== undefined) {
      let cached: { value: string; data_type: string; ingested_at: string; ttl_seconds: number };
      try {
        cached = JSON.parse(cachedValue);
      } catch {
        // Invalid cache entry, remove and continue
        featureCache.delete(cacheKey);
        cached = { value: '', data_type: 'string', ingested_at: '', ttl_seconds: 0 };
      }

      if (cached.ingested_at) {
        servedFeatures.push({
          feature: featureRef as string,
          value: parseStoredValue(cached.value, cached.data_type),
          data_type: cached.data_type,
          ingested_at: cached.ingested_at,
          is_fresh: isFresh(cached.ingested_at, cached.ttl_seconds),
          from_cache: true,
        });
        continue;
      }
    }

    // Look up from database
    const group = getFeatureGroupByName(ref.groupName);
    if (!group) {
      servedFeatures.push({
        feature: featureRef as string,
        value: null,
        data_type: 'string',
        ingested_at: null,
        is_fresh: false,
        from_cache: false,
      });
      continue;
    }

    if (group.entity_type !== entityType) {
      throw new ValidationError(
        `Feature group '${ref.groupName}' is for entity type '${group.entity_type}', not '${entityType}'`
      );
    }

    const feature = getLatestFeatureByGroupAndName(group.id, ref.featureName);
    if (!feature) {
      servedFeatures.push({
        feature: featureRef as string,
        value: null,
        data_type: 'string',
        ingested_at: null,
        is_fresh: false,
        from_cache: false,
      });
      continue;
    }

    // Get latest value for this entity
    const stmt = db.prepare(`
      SELECT fv.value, fv.ingested_at, f.data_type, f.ttl_seconds
      FROM feature_values fv
      JOIN features f ON f.id = fv.feature_id
      WHERE fv.feature_id = ? AND fv.entity_id = ?
      ORDER BY fv.ingested_at DESC
      LIMIT 1
    `);

    const row = stmt.get(feature.id, entityId) as
      | { value: string; ingested_at: string; data_type: string; ttl_seconds: number }
      | undefined;

    if (!row) {
      servedFeatures.push({
        feature: featureRef as string,
        value: null,
        data_type: feature.data_type,
        ingested_at: null,
        is_fresh: false,
        from_cache: false,
      });
      continue;
    }

    // Store in cache
    featureCache.set(
      cacheKey,
      JSON.stringify({
        value: row.value,
        data_type: row.data_type,
        ingested_at: row.ingested_at,
        ttl_seconds: row.ttl_seconds,
      }),
      row.ttl_seconds
    );

    servedFeatures.push({
      feature: featureRef as string,
      value: parseStoredValue(row.value, row.data_type),
      data_type: row.data_type,
      ingested_at: row.ingested_at,
      is_fresh: isFresh(row.ingested_at, row.ttl_seconds),
      from_cache: false,
    });
  }

  return {
    entity_type: entityType,
    entity_id: entityId,
    features: servedFeatures,
    served_at: new Date().toISOString(),
  };
}

export function serveBatch(request: BatchEntityFeatureRequest): EntityFeatureResponse[] {
  const entityType = validateRequiredString(request.entity_type, 'entity_type');
  validateArray(request.entity_ids, 'entity_ids');
  validateArray(request.features, 'features');

  const responses: EntityFeatureResponse[] = [];

  for (const entityId of request.entity_ids) {
    const response = serveFeatures({
      entity_type: entityType,
      entity_id: entityId as string,
      features: request.features,
    });
    responses.push(response);
  }

  return responses;
}
