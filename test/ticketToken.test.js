import { test } from 'node:test';
import assert from 'node:assert/strict';
import { signTicketToken, verifyTicketToken } from '../src/lib/ticketToken.js';

const SECRET = 'a-test-ticket-secret-that-is-more-than-32-bytes';

test('ticket token signs only the booking reference and issued-at time', () => {
  const token = signTicketToken('abcd-efgh', SECRET, {
    now: new Date('2027-01-02T03:04:05.000Z'),
  });
  const payload = JSON.parse(Buffer.from(token.split('.')[0], 'base64url').toString('utf8'));

  assert.deepEqual(Object.keys(payload).sort(), ['issuedAt', 'reference']);
  assert.deepEqual(verifyTicketToken(token, SECRET), {
    reference: 'ABCD-EFGH',
    issuedAt: Math.floor(Date.parse('2027-01-02T03:04:05.000Z') / 1000),
  });
});

test('ticket token rejects edits, made-up codes and a different secret', () => {
  const token = signTicketToken('ABCD-EFGH', SECRET);
  const [payload, signature] = token.split('.');
  const editedPayload = `${payload.slice(0, -1)}${payload.endsWith('A') ? 'B' : 'A'}`;

  assert.throws(() => verifyTicketToken(`${editedPayload}.${signature}`, SECRET), {
    code: 'INVALID',
  });
  assert.throws(() => verifyTicketToken('made-up-code', SECRET), { code: 'INVALID' });
  assert.throws(
    () => verifyTicketToken(token, 'another-test-secret-that-is-more-than-32-bytes'),
    { code: 'INVALID' },
  );
});
