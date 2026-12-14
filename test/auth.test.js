import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { hashPassword, verifyPassword } from '../src/lib/password.js';
import { signToken, verifyToken } from '../src/lib/token.js';

const SECRET = 'unit-test-token-secret-which-is-at-least-32-bytes';

test('password hashes use different salts and verify passwords', async () => {
  const firstHash = await hashPassword('correct-horse-42');
  const secondHash = await hashPassword('correct-horse-42');
  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyPassword('correct-horse-42', firstHash), true);
  assert.equal(await verifyPassword('incorrect-password', firstHash), false);
  assert.equal(await verifyPassword('correct-horse-42', 'invalid-hash'), false);
});

test('HS256 tokens verify, expire and reject other algorithms', () => {
  const now = Date.now();
  const token = signToken(
    { sub: 'user-1', role: 'attendee' },
    SECRET,
    { expiresInSeconds: 30, now },
  );
  assert.deepEqual(verifyToken(token, SECRET, { now }), {
    sub: 'user-1',
    role: 'attendee',
    iat: Math.floor(now / 1000),
    exp: Math.floor(now / 1000) + 30,
  });

  const expired = signToken(
    { sub: 'user-1', role: 'attendee' },
    SECRET,
    { expiresInSeconds: 1, now: now - 5000 },
  );
  assert.throws(() => verifyToken(expired, SECRET, { now }), { code: 'UNAUTHENTICATED' });

  const [, payload] = token.split('.');
  const wrongHeader = Buffer.from('{"alg":"HS384","typ":"JWT"}').toString('base64url');
  const unsignedWrongAlgorithm = `${wrongHeader}.${payload}`;
  const wrongSignature = createHmac('sha256', SECRET)
    .update(unsignedWrongAlgorithm)
    .digest('base64url');
  const wrongAlgorithm = `${unsignedWrongAlgorithm}.${wrongSignature}`;
  assert.throws(() => verifyToken(wrongAlgorithm, SECRET, { now }), {
    code: 'UNAUTHENTICATED',
  });
  assert.throws(() => verifyToken(`${token.split('.')[0]}.${payload}.invalid`, SECRET, { now }), {
    code: 'UNAUTHENTICATED',
  });
});
