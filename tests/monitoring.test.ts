import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/index';

const app = createApp();

describe('Monitoring API', () => {
  async function setupAndIngest() {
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

    await request(app)
      .post('/api/v1/ingest')
      .send({
        feature_group: 'user_features',
        data: [
          { entity_id: 'user_001', features: { credit_score: 750 } },
          { entity_id: 'user_002', features: { credit_score: 680 } },
        ],
      });
  }

  it('should return a freshness report', async () => {
    await setupAndIngest();

    const res = await request(app).get('/api/v1/monitoring/freshness');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('total_checked');
    expect(res.body).toHaveProperty('fresh_count');
    expect(res.body).toHaveProperty('stale_count');
    expect(res.body).toHaveProperty('entries');
    expect(res.body).toHaveProperty('checked_at');
    expect(res.body.total_checked).toBe(2);
    // Just ingested, should be fresh
    expect(res.body.fresh_count).toBe(2);
    expect(res.body.stale_count).toBe(0);
  });

  it('should return system stats', async () => {
    await setupAndIngest();

    const res = await request(app).get('/api/v1/monitoring/stats');

    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('total_feature_groups');
    expect(res.body).toHaveProperty('total_features');
    expect(res.body).toHaveProperty('total_feature_values');
    expect(res.body).toHaveProperty('total_ingestion_jobs');
    expect(res.body).toHaveProperty('cache_stats');
    expect(res.body).toHaveProperty('uptime_seconds');
    expect(res.body.total_feature_groups).toBe(1);
    expect(res.body.total_features).toBe(1);
    expect(res.body.total_feature_values).toBe(2);
  });
});
