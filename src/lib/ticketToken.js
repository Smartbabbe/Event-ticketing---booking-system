import { createHmac, timingSafeEqual } from 'node:crypto';
import { DomainError } from '../domain/errors.js';

function requireSecret(secret) {
  if (typeof secret !== 'string' || Buffer.byteLength(secret, 'utf8') < 32) {
    throw new Error('TICKET_TOKEN_SECRET must contain at least 32 bytes');
  }
  return secret;
}

function invalidTicket() {
  return new DomainError('INVALID', 'Ticket code is invalid');
}

function encode(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

export function signTicketToken(reference, secret, { now = Date.now() } = {}) {
  requireSecret(secret);
  const timestamp = now instanceof Date ? now.getTime() : now;
  if (
    typeof reference !== 'string'
    || reference.trim() === ''
    || !Number.isSafeInteger(timestamp)
    || timestamp < 0
  ) {
    throw new TypeError('A booking reference and valid issued-at time are required');
  }

  const payload = encode({
    reference: reference.trim().toUpperCase(),
    issuedAt: Math.floor(timestamp / 1000),
  });
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyTicketToken(token, secret) {
  requireSecret(secret);
  if (typeof token !== 'string') throw invalidTicket();
  const parts = token.split('.');
  if (parts.length !== 2 || parts.some((part) => !/^[A-Za-z0-9_-]+$/.test(part))) {
    throw invalidTicket();
  }

  const expected = createHmac('sha256', secret).update(parts[0]).digest();
  const supplied = Buffer.from(parts[1], 'base64url');
  if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
    throw invalidTicket();
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  } catch {
    throw invalidTicket();
  }
  const keys = payload && typeof payload === 'object' && !Array.isArray(payload)
    ? Object.keys(payload).sort()
    : [];
  if (
    keys.length !== 2
    || keys[0] !== 'issuedAt'
    || keys[1] !== 'reference'
    || typeof payload.reference !== 'string'
    || payload.reference.trim() === ''
    || !Number.isSafeInteger(payload.issuedAt)
    || payload.issuedAt < 0
  ) {
    throw invalidTicket();
  }

  return { reference: payload.reference, issuedAt: payload.issuedAt };
}
