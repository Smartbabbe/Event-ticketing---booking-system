// The booking "life cycle": which status a booking may move to next.
//
// A state machine is just a fixed list of states plus the moves allowed
// between them. Keeping it here, as data, means the rule lives in ONE place.

import { DomainError } from './errors.js';

// Every status a booking can have. Object.freeze stops other code editing it.
export const BOOKING_STATES = Object.freeze({
  PENDING: 'pending', // booked, not paid yet
  PAID: 'paid', // money received
  CANCELLED: 'cancelled', // called off, no money returned by this move
  REFUNDED: 'refunded', // called off and money returned
  CHECKED_IN: 'checked_in', // the person has entered the event
});

// Read each line as: "from this status, you may move to these".
// An empty list means the status is FINAL: nothing leaves it.
export const TRANSITIONS = Object.freeze({
  pending: Object.freeze(['paid', 'cancelled']),
  paid: Object.freeze(['checked_in', 'refunded', 'cancelled']),
  cancelled: Object.freeze([]),
  refunded: Object.freeze([]),
  checked_in: Object.freeze([]),
});

// Answers the question "is this move allowed?" with true or false.
export function canTransition(from, to) {
  // Object.hasOwn makes sure `from` is one of OUR states, not a built-in
  // property name such as "toString" that every JavaScript object has.
  return Object.hasOwn(TRANSITIONS, from) && TRANSITIONS[from].includes(to);
}

// Same question, but throws an error when the answer is no.
// Use this right before changing a booking's status.
export function assertTransition(from, to) {
  if (!canTransition(from, to)) {
    throw new DomainError(
      'INVALID_TRANSITION',
      `A booking cannot move from ${from} to ${to}`,
      { from, to },
    );
  }
}