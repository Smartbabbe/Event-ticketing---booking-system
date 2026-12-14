import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRouter } from '../src/http/router.js';

// A fresh router with two routes, for each test.
function makeRouter() {
  const router = createRouter();
  router.add('GET', '/health', () => 'health');
  router.add('GET', '/api/events/:id', () => 'one event');
  return router;
}

test('matches a plain path', () => {
  assert.equal(makeRouter().match('GET', '/health').handler(), 'health');
});

test('reads :params from the path', () => {
  assert.deepEqual(makeRouter().match('GET', '/api/events/42').params, { id: '42' });
});

test('decodes encoded characters in params', () => {
  assert.equal(makeRouter().match('GET', '/api/events/a%20b').params.id, 'a b');
});

test('the method must match', () => {
  assert.equal(makeRouter().match('POST', '/health'), null);
});

test('shorter and longer paths do not match', () => {
  assert.equal(makeRouter().match('GET', '/api/events'), null);
  assert.equal(makeRouter().match('GET', '/api/events/42/tiers'), null);
});

test('badly encoded params are a validation error', () => {
  assert.throws(() => makeRouter().match('GET', '/api/events/%zz'), { code: 'VALIDATION' });
});