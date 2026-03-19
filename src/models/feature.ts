export type DataType = 'int' | 'float' | 'string' | 'boolean' | 'json';

export interface Feature {
  id: string;
  group_id: string;
  name: string;
  description: string | null;
  data_type: DataType;
  version: number;
  ttl_seconds: number;
  created_at: string;
  updated_at: string;
}

export interface FeatureValue {
  id: string;
  feature_id: string;
  entity_id: string;
  value: string;
  ingested_at: string;
  expires_at: string | null;
}

export interface CreateFeatureRequest {
  group_id: string;
  name: string;
  description?: string;
  data_type: DataType;
  ttl_seconds?: number;
}

export interface UpdateFeatureRequest {
  description?: string;
  ttl_seconds?: number;
}

export interface FeatureWithStats extends Feature {
  stats: FeatureStats;
}

export interface FeatureStats {
  count: number;
  null_rate: number;
  min?: number;
  max?: number;
  mean?: number;
  stddev?: number;
}
