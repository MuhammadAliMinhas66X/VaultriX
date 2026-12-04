import { describe, it, expect } from 'vitest';
import request from 'supertest';
import app from '../../src/app.js';

// Browsers send a preflight (OPTIONS) before any cross-origin request that carries a
// custom header. The admin step-up actions send X-Confirm-Password, so the API has to
// list it in Access-Control-Allow-Headers or those actions never reach the server.
describe('CORS preflight for admin step-up requests', () => {
  it('allows the X-Confirm-Password header from the frontend origin', async () => {
    const res = await request(app)
      .options('/api/admin/users/abc123')
      .set('Origin', 'http://localhost:5173')
      .set('Access-Control-Request-Method', 'DELETE')
      .set('Access-Control-Request-Headers', 'authorization,x-confirm-password');

    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:5173');
    expect(res.headers['access-control-allow-headers'].toLowerCase()).toContain('x-confirm-password');
    expect(res.headers['access-control-allow-methods']).toContain('DELETE');
  });
});
