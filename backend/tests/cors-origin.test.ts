import { describe, expect, it } from 'vitest';
import { isCorsOriginAllowed, type CorsOriginPolicy } from '../src/config/cors.js';

const development: CorsOriginPolicy = {
  nodeEnv: 'development',
  allowedOrigins: ['http://localhost:5173', 'http://demo-store.localhost:5173'],
  shopBaseDomain: 'localhost',
};

describe('development tenant CORS origin policy', () => {
  it('allows exact origins and legitimate one-label tenant hosts on approved ports', () => {
    expect(isCorsOriginAllowed('http://localhost:5173', development)).toBe(true);
    expect(isCorsOriginAllowed('http://new-shop.localhost:5173', development)).toBe(true);
  });

  it('rejects lookalike hosts, nested labels, credentials and unapproved ports', () => {
    expect(isCorsOriginAllowed('http://new-shop.localhost.evil.test:5173', development)).toBe(false);
    expect(isCorsOriginAllowed('http://evil.new-shop.localhost:5173', development)).toBe(false);
    expect(isCorsOriginAllowed('http://user@new-shop.localhost:5173', development)).toBe(false);
    expect(isCorsOriginAllowed('http://new-shop.localhost:4173', development)).toBe(false);
  });

  it('keeps production restricted to explicit origins', () => {
    const production = { ...development, nodeEnv: 'production' as const };
    expect(isCorsOriginAllowed('http://demo-store.localhost:5173', production)).toBe(true);
    expect(isCorsOriginAllowed('http://new-shop.localhost:5173', production)).toBe(false);
  });
});
