import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import app from '../src/app.js';

const startTestServer = () =>
  new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, () => {
      const address = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${address.port}` });
    });
  });

test('GET /api/health returns service status and JSON payload', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const response = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: 'http://localhost:5173' },
    });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('access-control-allow-origin'), 'http://localhost:5173');

    const body = await response.json();
    assert.equal(body.success, true);
    assert.equal(body.data.service, 'vyapardesk-backend');
    assert.equal(body.data.status, 'ok');
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test('Unknown API route returns 404 JSON response', async () => {
  const { server, baseUrl } = await startTestServer();
  try {
    const response = await fetch(`${baseUrl}/api/does-not-exist`);
    assert.equal(response.status, 404);
    const body = await response.json();
    assert.equal(body.success, false);
    assert.match(body.message, /Route not found/i);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
