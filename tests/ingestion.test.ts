import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/index';

const app = createApp();

describe('Batch Ingestion API', () => {
  async function setupGroup() {
    const groupRes = await request(app)
      .post('/api/v1/feature-groups')
      .send({
        name: 'user_features',
        entity_type: 'user',
      });

    await request(app).post('/api/v1/features').send({
      group_id: groupRes.body.id,
      name: 'credit_score',
      data_type: 'int',
      ttl_seconds: 86400,
    });

    await request(app).post('/api/v1/features').send({
      group_id: groupRes.body.id,
      name: 'annual_income',
      data_type: 'float',
      ttl_seconds: 86400,
    });

    return groupRes.body;
  }

  it('should ingest a batch of feature values and create a job', async () => {
    await setupGroup();

    const res = await request(app)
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

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
    expect(res.body.status).toBe('completed');
    expect(res.body.records_total).toBe(2);
    expect(res.body.records_processed).toBe(2);
    expect(res.body.records_failed).toBe(0);
  });

  it('should retrieve ingestion job status', async () => {
    await setupGroup();

    const ingestRes = await request(app)
      .post('/api/v1/ingest')
      .send({
        feature_group: 'user_features',
        data: [
          { entity_id: 'user_001', features: { credit_score: 750 } },
        ],
      });

    const jobId = ingestRes.body.id;

    const jobRes = await request(app).get(`/api/v1/ingest/jobs/${jobId}`);

    expect(jobRes.status).toBe(200);
    expect(jobRes.body.id).toBe(jobId);
    expect(jobRes.body.status).toBe('completed');
  });

  it('should return error for non-existent feature group', async () => {
    const res = await request(app)
      .post('/api/v1/ingest')
      .send({
        feature_group: 'nonexistent_group',
        data: [
          { entity_id: 'user_001', features: { credit_score: 750 } },
        ],
      });

    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty('message');
  });
});
