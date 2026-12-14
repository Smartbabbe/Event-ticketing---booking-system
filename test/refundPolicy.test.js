import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculateRefund } from '../src/domain/refundPolicy.js';

const now = new Date('2027-01-01T00:00:00.000Z');
const DAY_MS = 24 * 60 * 60 * 1000;

function startsAfter(milliseconds) {
  return new Date(now.getTime() + milliseconds).toISOString();
}

test('refund thresholds include their exact boundary and floor cents', () => {
  assert.equal(calculateRefund({
    amountCents: 101,
    startsAt: startsAfter(7 * DAY_MS),
    now,
  }), 101);
  assert.equal(calculateRefund({
    amountCents: 101,
    startsAt: startsAfter(7 * DAY_MS - 60 * 60 * 1000),
    now,
  }), 50);
  assert.equal(calculateRefund({
    amountCents: 101,
    startsAt: startsAfter(2 * DAY_MS),
    now,
  }), 50);
  assert.equal(calculateRefund({
    amountCents: 101,
    startsAt: startsAfter(2 * DAY_MS - 60 * 60 * 1000),
    now,
  }), 0);
});

test('refunds are unavailable once an event has started', () => {
  assert.throws(
    () => calculateRefund({ amountCents: 100, startsAt: now, now }),
    { code: 'EVENT_STARTED' },
  );
});
