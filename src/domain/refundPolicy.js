import { DomainError } from './errors.js';

const DAY_MS = 24 * 60 * 60 * 1000;

function timestamp(value, field) {
  const time = value instanceof Date ? value.getTime() : Date.parse(value);
  if (!Number.isFinite(time)) {
    throw new DomainError('VALIDATION', `${field} must be a valid date`);
  }
  return time;
}

export function calculateRefund({ amountCents, startsAt, now }) {
  if (!Number.isSafeInteger(amountCents) || amountCents < 0) {
    throw new DomainError('VALIDATION', 'amountCents must be a non-negative whole number');
  }

  const startTime = timestamp(startsAt, 'startsAt');
  const nowTime = timestamp(now, 'now');
  const remainingTime = startTime - nowTime;
  if (remainingTime <= 0) {
    throw new DomainError('EVENT_STARTED', 'The event has already started');
  }

  const percentage = remainingTime >= 7 * DAY_MS
    ? 1
    : remainingTime >= 2 * DAY_MS
      ? 0.5
      : 0;
  return Math.floor(amountCents * percentage);
}
