// These tests start a REAL server and send it REAL requests.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, defaultRouter } from '../src/http/app.js';

let server;
let base;

// Runs once before the tests: start the server.
before(async () => {
  const router = defaultRouter();
  // A route that crashes on purpose, to check what the client sees.
  router.add('GET', '/api/crash', () => {
    throw new Error('secret detail');
  });
  server = createApp({ router });
  // Port 0 means "give me any free port".
  await new Promise((resolve) => server.listen(0, resolve));
  base = `http://localhost:${server.address().port}`;
});

// Runs once after the tests: switch it off.
after(() => new Promise((resolve) => server.close(resolve)));

test('GET /health returns ok', async () => {
  const res = await fetch(`${base}/health`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { status: 'ok' });
});

test('serves index.html from public/', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  await res.text();
});

test('unknown API path is a JSON 404', async () => {
  const res = await fetch(`${base}/api/nothing`);
  assert.equal(res.status, 404);
  assert.deepEqual(await res.json(), { error: { code: 'NOT_FOUND', message: 'Not found' } });
});

test('bad JSON is a JSON 400', async () => {
  const res = await fetch(`${base}/api/nothing`, { method: 'POST', body: '{oops' });
  assert.equal(res.status, 400);
  assert.equal((await res.json()).error.code, 'BAD_JSON');
});

test('a path cannot escape public/', async () => {
  // %2f is an encoded "/", a common way to sneak "../" past a server.
  const res = await fetch(`${base}/..%2fpackage.json`);
  assert.equal(res.status, 404);
  assert.equal((await res.json()).error.code, 'NOT_FOUND');
});

test('a crash never shows details to the client', async (t) => {
  t.mock.method(console, 'error', () => {}); // keep the test output quiet
  const res = await fetch(`${base}/api/crash`);
  assert.equal(res.status, 500);
  assert.deepEqual(await res.json(), {
    error: { code: 'INTERNAL_ERROR', message: 'Something went wrong' },
  });
});