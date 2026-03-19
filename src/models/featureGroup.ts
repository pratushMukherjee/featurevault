import { Feature } from './feature';

export type EntityType = 'user' | 'merchant' | 'loan' | 'transaction';

export interface FeatureGroup {
  id: string;
  name: string;
  description: string | null;
  entity_type: EntityType;
  created_at: string;
  updated_at: string;
}

export interface FeatureGroupWithFeatures extends FeatureGroup {
  features: Feature[];
}

export interface CreateFeatureGroupRequest {
  name: string;
  description?: string;
  entity_type: EntityType;
}
