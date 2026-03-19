import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/index';

const app = createApp();

describe('Online Serving API', () => {
  // Helper: set up a group, feature, and ingest a value
  async function setupAndIngest() {
    const groupRes = await request(app)
      .post('/api/v1/feature-groups')
      .send({
        name: 'user_features',
        description: 'User features',
        entity_type: 'user',
      });

    const groupId = groupRes.body.id;

    await request(app).post('/api/v1/features').send({
      group_id: groupId,
      name: 'credit_score',
      data_type: 'int',
      ttl_seconds: 86400,
    });

    await request(app).post('/api/v1/features').send({
      group_id: groupId,
      name: 'annual_income',
      data_type: 'float',
      ttl_seconds: 86400,
    });

    await request(app)
      .post('/api/v1/ingest')
      .send({
        feature_group: 'user_features',
        data: [
          {
            entity_id: 'user_001',
            features: { credit_score: 750, annual_income: 85000.0 },
          },
          {
            entity_id: 'user_002',
            features: { credit_score: 680, annual_income: 52000.0 },
          },
        ],
      });

    return groupId;
  }

  it('should serve features for a single entity', async () => {
    await setupAndIngest();

    const res = await request(app)
      .post('/api/v1/serve')
      .send({
        entity_type: 'user',
        entity_id: 'user_001',
        features: ['user_features:credit_score', 'user_features:annual_income'],
      });

    expect(res.status).toBe(200);
    expect(res.body.entity_id).toBe('user_001');
    expect(res.body.features).toHaveLength(2);

    const creditScore = res.body.features.find(
      (f: { feature: string }) => f.feature === 'user_features:credit_score'
    );
    expect(creditScore.value).toBe(750);
    expect(creditScore.is_fresh).toBe(true);
    expect(creditScore.from_cache).toBe(false);
  });

  it('should serve batch features for multiple entities', async () => {
    await setupAndIngest();

    const res = await request(app)
      .post('/api/v1/serve/batch')
      .send({
        entity_type: 'user',
        entity_ids: ['user_001', 'user_002'],
        features: ['user_features:credit_score'],
      });

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(2);
    expect(res.body[0].entity_id).toBe('user_001');
    expect(res.body[1].entity_id).toBe('user_002');
  });

  it('should return cached values on second request', async () => {
    await setupAndIngest();

    // First request - from database
    await request(app)
      .post('/api/v1/serve')
      .send({
        entity_type: 'user',
        entity_id: 'user_001',
        features: ['user_features:credit_score'],
      });

    // Second request - should be from cache
    const res = await request(app)
      .post('/api/v1/serve')
      .send({
        entity_type: 'user',
        entity_id: 'user_001',
        features: ['user_features:credit_score'],
      });

    expect(res.status).toBe(200);
    const creditScore = res.body.features[0];
    expect(creditScore.value).toBe(750);
    expect(creditScore.from_cache).toBe(true);
  });

  it('should return null for non-existent feature values', async () => {
    await setupAndIngest();

    const res = await request(app)
      .post('/api/v1/serve')
      .send({
        entity_type: 'user',
        entity_id: 'user_999',
        features: ['user_features:credit_score'],
      });

    expect(res.status).toBe(200);
    const creditScore = res.body.features[0];
    expect(creditScore.value).toBeNull();
    expect(creditScore.is_fresh).toBe(false);
  });
});
