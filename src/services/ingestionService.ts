import { v4 as uuidv4 } from 'uuid';
import { getDatabase } from '../database';
import { IngestionJob, IngestionRequest } from '../models/entity';
import { getFeatureGroupByName } from './featureGroupService';
import { getLatestFeatureByGroupAndName } from './featureService';
import { validateFeatureValue, ValidationError, NotFoundError } from '../utils/validators';
import { featureCache } from '../cache/memoryCache';

export function ingestFeatures(request: IngestionRequest): IngestionJob {
  const db = getDatabase();

  if (!request.feature_group || typeof request.feature_group !== 'string') {
    throw new ValidationError('feature_group is required and must be a string');
  }
  if (!Array.isArray(request.data) || request.data.length === 0) {
    throw new ValidationError('data is required and must be a non-empty array');
  }

  const group = getFeatureGroupByName(request.feature_group);
  if (!group) {
    throw new NotFoundError(`Feature group '${request.feature_group}' not found`);
  }

  const jobId = uuidv4();
  const now = new Date().toISOString().replace('T', ' ').replace('Z', '').split('.')[0];

  // Create the ingestion job
  const createJobStmt = db.prepare(`
    INSERT INTO ingestion_jobs (id, feature_group_id, status, records_total, started_at)
    VALUES (?, ?, 'running', ?, ?)
  `);
  createJobStmt.run(jobId, group.id, request.data.length, now);

  let recordsProcessed = 0;
  let recordsFailed = 0;
  let errorMessage: string | null = null;

  // Process each record in a transaction
  const processRecord = db.transaction(() => {
    for (const record of request.data) {
      if (!record.entity_id || typeof record.entity_id !== 'string') {
        recordsFailed++;
        errorMessage = 'Some records missing entity_id';
        continue;
      }

      if (!record.features || typeof record.features !== 'object') {
        recordsFailed++;
        errorMessage = 'Some records missing features object';
        continue;
      }

      let recordSuccess = true;

      for (const [featureName, rawValue] of Object.entries(record.features)) {
        const feature = getLatestFeatureByGroupAndName(group.id, featureName);
        if (!feature) {
          recordsFailed++;
          errorMessage = `Feature '${featureName}' not found in group '${request.feature_group}'`;
          recordSuccess = false;
          break;
        }

        try {
          const validatedValue = validateFeatureValue(rawValue, feature.data_type);

          // Compute expiration
          const expiresAt = feature.ttl_seconds
            ? new Date(Date.now() + feature.ttl_seconds * 1000)
                .toISOString()
                .replace('T', ' ')
                .replace('Z', '')
                .split('.')[0]
            : null;

          const valueId = uuidv4();
          const insertStmt = db.prepare(`
            INSERT INTO feature_values (id, feature_id, entity_id, value, expires_at)
            VALUES (?, ?, ?, ?, ?)
          `);
          insertStmt.run(valueId, feature.id, record.entity_id, validatedValue, expiresAt);

          // Invalidate cache for this entity+feature combo
          const cacheKey = `${request.feature_group}:${featureName}:${record.entity_id}`;
          featureCache.delete(cacheKey);
        } catch (err) {
          recordsFailed++;
          if (err instanceof ValidationError) {
            errorMessage = err.message;
          } else {
            errorMessage = `Error processing feature '${featureName}'`;
          }
          recordSuccess = false;
          break;
        }
      }

      if (recordSuccess) {
        recordsProcessed++;
      }
    }
  });

  try {
    processRecord();
  } catch (err) {
    errorMessage = err instanceof Error ? err.message : 'Unknown error during ingestion';
  }

  // Update job status
  const completedAt = new Date().toISOString().replace('T', ' ').replace('Z', '').split('.')[0];
  const status = recordsFailed > 0 && recordsProcessed === 0 ? 'failed' : 'completed';

  const updateJobStmt = db.prepare(`
    UPDATE ingestion_jobs
    SET status = ?, records_processed = ?, records_failed = ?, completed_at = ?, error_message = ?
    WHERE id = ?
  `);
  updateJobStmt.run(status, recordsProcessed, recordsFailed, completedAt, errorMessage, jobId);

  return getIngestionJob(jobId);
}

export function listIngestionJobs(): IngestionJob[] {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM ingestion_jobs ORDER BY created_at DESC');
  return stmt.all() as IngestionJob[];
}

export function getIngestionJob(id: string): IngestionJob {
  const db = getDatabase();
  const stmt = db.prepare('SELECT * FROM ingestion_jobs WHERE id = ?');
  const job = stmt.get(id) as IngestionJob | undefined;

  if (!job) {
    throw new NotFoundError(`Ingestion job with id '${id}' not found`);
  }

  return job;
}
