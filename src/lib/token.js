import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

const TOKEN_LIFETIME_SECONDS = 60 * 60;

function requireSecret(secret) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('TOKEN_SECRET must contain at least 32 bytes');
  }
  return secret;
}

function encodeJson(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function invalidToken() {
  return new DomainError('UNAUTHENTICATED', 'A valid bearer token is required');
}

export function signToken(
  claims,
  secret = process.env.TOKEN_SECRET,
  { expiresInSeconds = TOKEN_LIFETIME_SECONDS, now = Date.now() } = {},
) {
  requireSecret(secret);
  if (claims === null || typeof claims !== 'object' || Array.isArray(claims)) {
    throw new TypeError('token claims must be an object');
  }
  if (!Number.isSafeInteger(expiresInSeconds) || expiresInSeconds <= 0) {
    throw new TypeError('expiresInSeconds must be a positive whole number');
  }

  const issuedAt = Math.floor(now / 1000);
  const header = encodeJson({ alg: 'HS256', typ: 'JWT' });
  const payload = encodeJson({ ...claims, iat: issuedAt, exp: issuedAt + expiresInSeconds });
  const unsigned = `${header}.${payload}`;
  const signature = createHmac('sha256', secret).update(unsigned).digest('base64url');
  return `${unsigned}.${signature}`;
}

export function verifyToken(token, secret = process.env.TOKEN_SECRET, { now = Date.now() } = {}) {
  requireSecret(secret);
  if (typeof token !== 'string') throw invalidToken();
  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) {
    throw invalidToken();
  }

  let header;
  let payload;
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    throw invalidToken();
  }

  if (header === null || typeof header !== 'object' || header.alg !== 'HS256') {
    throw invalidToken();
  }

  const unsigned = `${parts[0]}.${parts[1]}`;
  const expected = createHmac('sha256', secret).update(unsigned).digest();
  const supplied = Buffer.from(parts[2], 'base64url');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw invalidToken();
  }
  if (
    payload === null
    || typeof payload !== 'object'
    || typeof payload.sub !== 'string'
    || !Number.isSafeInteger(payload.exp)
    || payload.exp <= Math.floor(now / 1000)
  ) {
    throw invalidToken();
  }

  return payload;
}
