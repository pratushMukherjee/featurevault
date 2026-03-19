import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/index';

const app = createApp();

describe('Features API', () => {
  // Helper to create a feature group first
  async function createGroup() {
    const res = await request(app)
      .post('/api/v1/feature-groups')
      .send({
        name: 'test_user_features',
        description: 'Test user features',
        entity_type: 'user',
      });
    return res.body;
  }

  it('should create a feature', async () => {
    const group = await createGroup();

    const res = await request(app)
      .post('/api/v1/features')
      .send({
        group_id: group.id,
        name: 'credit_score',
        description: 'FICO credit score',
        data_type: 'int',
        ttl_seconds: 86400,
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
    expect(res.body.name).toBe('credit_score');
    expect(res.body.data_type).toBe('int');
    expect(res.body.version).toBe(1);
    expect(res.body.group_id).toBe(group.id);
  });

  it('should get a feature by id with stats', async () => {
    const group = await createGroup();

    const createRes = await request(app)
      .post('/api/v1/features')
      .send({
        group_id: group.id,
        name: 'annual_income',
        data_type: 'float',
      });

    const featureId = createRes.body.id;

    const res = await request(app).get(`/api/v1/features/${featureId}`);

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('annual_income');
    expect(res.body).toHaveProperty('stats');
    expect(res.body.stats).toHaveProperty('count');
    expect(res.body.stats).toHaveProperty('null_rate');
  });

  it('should list features filtered by group_id', async () => {
    const group = await createGroup();

    await request(app).post('/api/v1/features').send({
      group_id: group.id,
      name: 'feature_a',
      data_type: 'int',
    });

    await request(app).post('/api/v1/features').send({
      group_id: group.id,
      name: 'feature_b',
      data_type: 'float',
    });

    const res = await request(app).get(`/api/v1/features?group_id=${group.id}`);

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(2);
  });

  it('should update a feature', async () => {
    const group = await createGroup();

    const createRes = await request(app)
      .post('/api/v1/features')
      .send({
        group_id: group.id,
        name: 'score',
        data_type: 'int',
        ttl_seconds: 3600,
      });

    const featureId = createRes.body.id;

    const res = await request(app)
      .put(`/api/v1/features/${featureId}`)
      .send({
        description: 'Updated description',
        ttl_seconds: 7200,
      });

    expect(res.status).toBe(200);
    expect(res.body.description).toBe('Updated description');
    expect(res.body.ttl_seconds).toBe(7200);
  });

  it('should delete a feature', async () => {
    const group = await createGroup();

    const createRes = await request(app)
      .post('/api/v1/features')
      .send({
        group_id: group.id,
        name: 'temp_feature',
        data_type: 'string',
      });

    const featureId = createRes.body.id;

    const deleteRes = await request(app).delete(`/api/v1/features/${featureId}`);
    expect(deleteRes.status).toBe(204);

    const getRes = await request(app).get(`/api/v1/features/${featureId}`);
    expect(getRes.status).toBe(404);
  });
});
