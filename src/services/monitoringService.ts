import { getDatabase } from '../database';
import { featureCache } from '../cache/memoryCache';
import { getTotalFeatureCount, getTotalValueCount } from './featureService';

interface FreshnessEntry {
  feature_id: string;
  feature_name: string;
  group_name: string;
  entity_id: string;
  ingested_at: string;
  ttl_seconds: number;
  expires_at: string | null;
  is_stale: boolean;
  staleness_seconds: number;
}

interface FreshnessReport {
  total_checked: number;
  fresh_count: number;
  stale_count: number;
  entries: FreshnessEntry[];
  checked_at: string;
}

interface SystemStats {
  total_feature_groups: number;
  total_features: number;
  total_feature_values: number;
  total_ingestion_jobs: number;
  cache_stats: {
    hits: number;
    misses: number;
    size: number;
    maxSize: number;
    hitRate: number;
  };
  uptime_seconds: number;
}

const startTime = Date.now();

export function getFreshnessReport(): FreshnessReport {
  const db = getDatabase();

  const stmt = db.prepare(`
    SELECT
      f.id as feature_id,
      f.name as feature_name,
      fg.name as group_name,
      fv.entity_id,
      fv.ingested_at,
      f.ttl_seconds,
      fv.expires_at
    FROM feature_values fv
    JOIN features f ON f.id = fv.feature_id
    JOIN feature_groups fg ON fg.id = f.group_id
    ORDER BY fv.ingested_at DESC
  `);

  const rows = stmt.all() as Array<{
    feature_id: string;
    feature_name: string;
    group_name: string;
    entity_id: string;
    ingested_at: string;
    ttl_seconds: number;
    expires_at: string | null;
  }>;

  const now = Date.now();
  let freshCount = 0;
  let staleCount = 0;

  const entries: FreshnessEntry[] = rows.map((row) => {
    const ingestedTime = new Date(row.ingested_at + 'Z').getTime();
    const ageSeconds = Math.floor((now - ingestedTime) / 1000);
    const isStale = ageSeconds > row.ttl_seconds;

    if (isStale) {
      staleCount++;
    } else {
      freshCount++;
    }

    return {
      feature_id: row.feature_id,
      feature_name: row.feature_name,
      group_name: row.group_name,
      entity_id: row.entity_id,
      ingested_at: row.ingested_at,
      ttl_seconds: row.ttl_seconds,
      expires_at: row.expires_at,
      is_stale: isStale,
      staleness_seconds: isStale ? ageSeconds - row.ttl_seconds : 0,
    };
  });

  return {
    total_checked: rows.length,
    fresh_count: freshCount,
    stale_count: staleCount,
    entries,
    checked_at: new Date().toISOString(),
  };
}

export function getSystemStats(): SystemStats {
  const db = getDatabase();

  const groupCountStmt = db.prepare('SELECT COUNT(*) as count FROM feature_groups');
  const totalGroups = (groupCountStmt.get() as { count: number }).count;

  const jobCountStmt = db.prepare('SELECT COUNT(*) as count FROM ingestion_jobs');
  const totalJobs = (jobCountStmt.get() as { count: number }).count;

  return {
    total_feature_groups: totalGroups,
    total_features: getTotalFeatureCount(),
    total_feature_values: getTotalValueCount(),
    total_ingestion_jobs: totalJobs,
    cache_stats: featureCache.stats(),
    uptime_seconds: Math.floor((Date.now() - startTime) / 1000),
  };
}
