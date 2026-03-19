export interface EntityFeatureRequest {
  entity_type: string;
  entity_id: string;
  features: string[];
}

export interface BatchEntityFeatureRequest {
  entity_type: string;
  entity_ids: string[];
  features: string[];
}

export interface ServedFeatureValue {
  feature: string;
  value: string | number | boolean | object | null;
  data_type: string;
  ingested_at: string | null;
  is_fresh: boolean;
  from_cache: boolean;
}

export interface EntityFeatureResponse {
  entity_type: string;
  entity_id: string;
  features: ServedFeatureValue[];
  served_at: string;
}

export interface IngestionRecord {
  entity_id: string;
  features: Record<string, string | number | boolean | object>;
}

export interface IngestionRequest {
  feature_group: string;
  data: IngestionRecord[];
}

export interface IngestionJob {
  id: string;
  feature_group_id: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  records_total: number;
  records_processed: number;
  records_failed: number;
  started_at: string | null;
  completed_at: string | null;
  error_message: string | null;
  created_at: string;
}
