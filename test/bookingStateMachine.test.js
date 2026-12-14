import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BOOKING_STATES,
  canTransition,
  assertTransition,
} from '../src/domain/bookingStateMachine.js';

// Written out by hand ON PURPOSE. If the test read the table from the code,
// a mistake in the table would pass the test too.
const ALLOWED = [
  'pending>paid',
  'pending>cancelled',
  'paid>checked_in',
  'paid>refunded',
  'paid>cancelled',
];

const states = Object.values(BOOKING_STATES);

test('there are exactly five states', () => {
  assert.deepEqual(states.toSorted(), ['cancelled', 'checked_in', 'paid', 'pending', 'refunded']);
});

// Try every "from" with every "to": 5 x 5 = 25 moves.
for (const from of states) {
  for (const to of states) {
    const allowed = ALLOWED.includes(`${from}>${to}`);

    test(`${from} -> ${to} is ${allowed ? 'allowed' : 'refused'}`, () => {
      assert.equal(canTransition(from, to), allowed);

      if (allowed) {
        assert.doesNotThrow(() => assertTransition(from, to));
      } else {
        assert.throws(() => assertTransition(from, to), { code: 'INVALID_TRANSITION' });
      }
    });
  }
}

test('unknown states are refused', () => {
  assert.equal(canTransition('banana', 'paid'), false);
  assert.equal(canTransition('toString', 'paid'), false);
  assert.equal(canTransition('pending', 'banana'), false);
});