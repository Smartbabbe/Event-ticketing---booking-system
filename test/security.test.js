import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, defaultRouter } from '../src/http/app.js';
import { createRateLimiter } from '../src/lib/rateLimit.js';
import { readConfig } from '../src/config.js';

const TOKEN_SECRET = 'test-login-secret-that-is-at-least-thirty-two-bytes';
const TICKET_SECRET = 'test-ticket-secret-that-is-different-and-long-enough';
let server;
let base;

before(async () => {
  const router = defaultRouter({
    tokenSecret: TOKEN_SECRET,
    ticketTokenSecret: TICKET_SECRET,
  });
  server = createApp({
    router,
    rateLimiters: {
      login: createRateLimiter({ limit: 1, windowMs: 60_000 }),
      checkin: createRateLimiter({ limit: 1, windowMs: 60_000 }),
    },
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

after(() => new Promise((resolve) => server.close(resolve)));

test('security headers are sent with API responses', async () => {
  const response = await fetch(`${base}/health`);
  assert.match(response.headers.get('content-security-policy'), /script-src 'self'/);
  assert.doesNotMatch(response.headers.get('content-security-policy'), /unsafe-inline/);
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
});

test('login and check-in attempts are independently limited per IP', async () => {
  const login = () => fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal((await login()).status, 401);
  const limitedLogin = await login();
  assert.equal(limitedLogin.status, 429);
  assert.equal((await limitedLogin.json()).error.code, 'RATE_LIMITED');
  assert.ok(Number(limitedLogin.headers.get('retry-after')) >= 1);

  const checkin = () => fetch(`${base}/api/checkin`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal((await checkin()).status, 401);
  const limitedCheckin = await checkin();
  assert.equal(limitedCheckin.status, 429);
  assert.equal((await limitedCheckin.json()).error.code, 'RATE_LIMITED');
});

test('rate limiter expires attempts at the window boundary', () => {
  let currentTime = 100;
  const limiter = createRateLimiter({
    limit: 1,
    windowMs: 10,
    now: () => currentTime,
  });

  assert.equal(limiter.consume('127.0.0.1').allowed, true);
  assert.equal(limiter.consume('127.0.0.1').allowed, false);
  currentTime = 110;
  assert.equal(limiter.consume('127.0.0.1').allowed, true);
});

test('production config requires distinct login and ticket secrets', () => {
  const config = readConfig({
    PORT: '3000',
    DATABASE_PATH: ':memory:',
    TOKEN_SECRET,
    TICKET_TOKEN_SECRET: TICKET_SECRET,
  });
  assert.equal(config.ticketTokenSecret, TICKET_SECRET);
  assert.throws(() => readConfig({
    TOKEN_SECRET,
    TICKET_TOKEN_SECRET: TOKEN_SECRET,
  }), /different/);
  assert.throws(() => readConfig({ TOKEN_SECRET }), /TICKET_TOKEN_SECRET/);
});
