import { createServer } from 'node:http';
import request from 'supertest';

// Supertest calls server.close() when the first Test created against a
// non-listening server finishes. With concurrent requests (Promise.all) that
// closes the shared server while other requests are still connecting, which
// surfaces as ECONNRESET. Listen once up front so supertest only reuses the
// server, and close it explicitly when the test file finishes.
export async function listen(app) {
  const server = createServer(app);
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const api = request(server);
  api.close = () => new Promise((resolve, reject) => {
    server.close(error => (error ? reject(error) : resolve()));
    server.closeIdleConnections?.();
  });
  return api;
}
