import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/index';

const app = createApp();

describe('Feature Groups API', () => {
  it('should create a feature group', async () => {
    const res = await request(app)
      .post('/api/v1/feature-groups')
      .send({
        name: 'user_features',
        description: 'User financial profile features',
        entity_type: 'user',
      });

    expect(res.status).toBe(201);
    expect(res.body).toHaveProperty('id');
    expect(res.body.name).toBe('user_features');
    expect(res.body.entity_type).toBe('user');
    expect(res.body.description).toBe('User financial profile features');
  });

  it('should list feature groups', async () => {
    await request(app).post('/api/v1/feature-groups').send({
      name: 'group_a',
      entity_type: 'user',
    });
    await request(app).post('/api/v1/feature-groups').send({
      name: 'group_b',
      entity_type: 'loan',
    });

    const res = await request(app).get('/api/v1/feature-groups');

    expect(res.status).toBe(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBe(2);
  });

  it('should get a feature group with its features', async () => {
    const createGroupRes = await request(app)
      .post('/api/v1/feature-groups')
      .send({
        name: 'loan_features',
        description: 'Loan-level features',
        entity_type: 'loan',
      });

    const groupId = createGroupRes.body.id;

    await request(app).post('/api/v1/features').send({
      group_id: groupId,
      name: 'principal_amount',
      data_type: 'float',
    });

    await request(app).post('/api/v1/features').send({
      group_id: groupId,
      name: 'interest_rate',
      data_type: 'float',
    });

    const res = await request(app).get(`/api/v1/feature-groups/${groupId}`);

    expect(res.status).toBe(200);
    expect(res.body.name).toBe('loan_features');
    expect(res.body).toHaveProperty('features');
    expect(res.body.features.length).toBe(2);
  });
});
