import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../src/app.js';

describe('health and error handling', () => {
  it('returns liveness', async () => {
    const response = await request(app).get('/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, status: 'alive' });
    expect(response.headers['x-request-id']).toBeTypeOf('string');
  });

  it('returns database readiness', async () => {
    const response = await request(app).get('/api/v1/health/ready');
    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, status: 'ready' });
  });

  it('returns a consistent 404 response', async () => {
    const response = await request(app).get('/api/v1/unknown');
    expect(response.status).toBe(404);
    expect(response.body.error.code).toBe('NOT_FOUND');
  });

  it('handles invalid JSON without exposing internals', async () => {
    const response = await request(app)
      .post('/api/v1/platform/auth/login')
      .set('content-type', 'application/json')
      .send('{bad json');
    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_JSON');
  });
});
