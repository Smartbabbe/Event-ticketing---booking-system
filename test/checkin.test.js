import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, defaultRouter } from '../src/http/app.js';
import { createClock } from '../src/lib/clock.js';
import { mockPaymentGateway } from '../src/lib/mockPaymentGateway.js';
import { signTicketToken } from '../src/lib/ticketToken.js';
import { signToken } from '../src/lib/token.js';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { createBookingService } from '../src/services/bookingService.js';
import { createEventService } from '../src/services/eventService.js';

const TOKEN_SECRET = 'test-login-secret-that-is-at-least-thirty-two-bytes';
const TICKET_SECRET = 'test-ticket-secret-that-is-different-and-long-enough';
const STAFF_TOKEN = signToken({ sub: 'staff-1', role: 'staff' }, TOKEN_SECRET);
const ATTENDEE_TOKEN = signToken({ sub: 'attendee-1', role: 'attendee' }, TOKEN_SECRET);

let repository;
let server;
let base;
let event;
let tier;
let bookings;
let clock;

async function createPaidBooking(userId = 'attendee-1') {
  const booking = await bookings.createBooking({ tierId: tier.id, quantity: 1 }, userId);
  await bookings.payBooking(booking.reference, userId);
  return booking;
}

async function postCheckin({ token = STAFF_TOKEN, code, eventId = event.id }) {
  return fetch(`${base}/api/checkin`, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify({ code, eventId }),
  });
}

beforeEach(async () => {
  repository = createSqliteRepository(':memory:');
  clock = createClock('2027-01-01T12:00:00.000Z');
  const events = createEventService(repository);
  event = await events.createEvent({
    title: 'Check-in Test Event',
    city: 'Lagos',
    venue: 'Test Venue',
    startsAt: '2027-03-20T18:00:00Z',
  }, 'organizer-1');
  tier = await events.addTier(event.id, {
    name: 'General',
    priceCents: 5000,
    capacity: 10,
  }, event.organizerId);
  await events.publishEvent(event.id, event.organizerId);
  bookings = createBookingService(repository, mockPaymentGateway, {
    clock,
    ticketTokenSecret: TICKET_SECRET,
  });
  const router = defaultRouter({
    repository,
    paymentGateway: mockPaymentGateway,
    tokenSecret: TOKEN_SECRET,
    ticketTokenSecret: TICKET_SECRET,
    clock,
  });
  server = createApp({ router });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  if (server?.listening) await new Promise((resolve) => server.close(resolve));
  repository?.close();
});

test('an edited or made-up ticket code is rejected as INVALID', async () => {
  const booking = await createPaidBooking();
  const validCode = signTicketToken(booking.reference, TICKET_SECRET, { now: clock.now() });
  const [payload, signature] = validCode.split('.');
  const edited = `${payload.slice(0, -1)}${payload.endsWith('A') ? 'B' : 'A'}.${signature}`;

  const response = await postCheckin({ code: edited });
  assert.equal(response.status, 400);
  assert.equal((await response.json()).error.code, 'INVALID');

  const madeUp = await postCheckin({ code: 'not-a-ticket' });
  assert.equal((await madeUp.json()).error.code, 'INVALID');
});

test('a ticket is admitted once and a duplicate reports the first-use time', async () => {
  const booking = await createPaidBooking();
  const code = signTicketToken(booking.reference, TICKET_SECRET, { now: clock.now() });
  const first = await postCheckin({ code });
  assert.equal(first.status, 200);
  const checkedIn = await first.json();
  assert.equal(checkedIn.status, 'checked_in');
  assert.equal(checkedIn.checkedInAt, clock.now().toISOString());

  const duplicate = await postCheckin({ code });
  assert.equal(duplicate.status, 409);
  const duplicateBody = await duplicate.json();
  assert.equal(duplicateBody.error.code, 'DUPLICATE_SCAN');
  assert.match(duplicateBody.error.message, new RegExp(checkedIn.checkedInAt));
});

test('cancelled bookings and tickets for a different event are rejected', async () => {
  const cancelled = await bookings.createBooking({ tierId: tier.id, quantity: 1 }, 'attendee-1');
  await bookings.cancelBooking(cancelled.reference, 'attendee-1');
  const cancelledCode = signTicketToken(cancelled.reference, TICKET_SECRET);
  const cancelledResponse = await postCheckin({ code: cancelledCode });
  assert.equal(cancelledResponse.status, 400);
  assert.equal((await cancelledResponse.json()).error.code, 'INVALID');

  const paid = await createPaidBooking();
  const paidCode = signTicketToken(paid.reference, TICKET_SECRET);
  const wrongEvent = await postCheckin({ code: paidCode, eventId: 'another-event' });
  assert.equal(wrongEvent.status, 400);
  assert.equal((await wrongEvent.json()).error.code, 'INVALID');
});

test('only staff can check in a ticket', async () => {
  const booking = await createPaidBooking();
  const code = signTicketToken(booking.reference, TICKET_SECRET);
  const response = await postCheckin({ token: ATTENDEE_TOKEN, code });
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'FORBIDDEN');
});

test('two simultaneous staff scans admit exactly one request', async () => {
  const booking = await createPaidBooking();
  const code = signTicketToken(booking.reference, TICKET_SECRET);
  const responses = await Promise.all([
    postCheckin({ code }),
    postCheckin({ code }),
  ]);
  const results = await Promise.all(responses.map(async (response) => ({
    status: response.status,
    body: await response.json(),
  })));

  assert.equal(results.filter((result) => result.status === 200).length, 1);
  assert.equal(
    results.filter((result) =>
      result.status === 409 && result.body.error.code === 'DUPLICATE_SCAN').length,
    1,
  );
  assert.equal((await repository.getBookingByReference(booking.reference)).status, 'checked_in');
});

test('attendees can retrieve a signed code only for their own paid booking', async () => {
  const booking = await createPaidBooking();
  const response = await fetch(`${base}/api/bookings/${booking.reference}/ticket-token`, {
    headers: { authorization: `Bearer ${ATTENDEE_TOKEN}` },
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(verifyTicketCode(result.token), booking.reference);

  const stranger = signToken({ sub: 'other-attendee', role: 'attendee' }, TOKEN_SECRET);
  const forbidden = await fetch(`${base}/api/bookings/${booking.reference}/ticket-token`, {
    headers: { authorization: `Bearer ${stranger}` },
  });
  assert.equal(forbidden.status, 403);
});

function verifyTicketCode(code) {
  const payload = JSON.parse(Buffer.from(code.split('.')[0], 'base64url').toString('utf8'));
  return payload.reference;
}
