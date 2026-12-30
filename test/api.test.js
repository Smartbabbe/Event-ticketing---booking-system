import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, defaultRouter } from '../src/http/app.js';
import { createMemoryRepository } from '../src/repositories/memory.js';
import { signToken } from '../src/lib/token.js';
import { createAuthService } from '../src/services/authService.js';

let server;
let base;
let repository;
const TOKEN_SECRET = 'test-only-secret-that-is-long-enough-123456';
const TICKET_TOKEN_SECRET = 'test-only-ticket-secret-that-is-different-123456';
const paymentCalls = [];
const paymentGateway = {
  async charge(request) {
    paymentCalls.push(request);
    return request.decline ? { status: 'declined' } : { status: 'success' };
  },
  async refund({ amountCents }) {
    return { status: 'success', amountCents };
  },
};

async function request(path, { method = 'GET', token, authorization, body } = {}) {
  const headers = {};
  if (authorization) headers.authorization = authorization;
  else if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  return fetch(`${base}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

async function json(response) {
  return response.json();
}

async function signup(email, role) {
  const body = { email, password: 'correct-horse-42' };
  if (role !== undefined && role !== 'attendee') {
    return createAuthService(repository, TOKEN_SECRET).signup({ ...body, role });
  }
  const response = await request('/api/auth/signup', {
    method: 'POST',
    body,
  });
  assert.equal(response.status, 200);
  return json(response);
}

describe('Build 7 and 8 authenticated API', () => {
  before(async () => {
    paymentCalls.length = 0;
    repository = createMemoryRepository();
    const router = defaultRouter({
      repository,
      paymentGateway,
      tokenSecret: TOKEN_SECRET,
      ticketTokenSecret: TICKET_TOKEN_SECRET,
    });
    server = createApp({ router });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => new Promise((resolve) => server.close(resolve)));

  test('signs up and logs in without returning a password or hash', async () => {
    const created = await signup('attendee@example.test');
    assert.deepEqual(created.user, {
      id: created.user.id,
      email: 'attendee@example.test',
      role: 'attendee',
    });
    assert.equal(typeof created.token, 'string');
    assert.equal(Object.hasOwn(created, 'password'), false);
    assert.equal(Object.hasOwn(created.user, 'passwordHash'), false);

    const shortPassword = await request('/api/auth/signup', {
      method: 'POST',
      body: { email: 'short@example.test', password: 'short' },
    });
    assert.equal(shortPassword.status, 400);
    assert.equal((await json(shortPassword)).error.code, 'VALIDATION');

    for (const role of ['organizer', 'staff', 'admin']) {
      const privilegedSignup = await request('/api/auth/signup', {
        method: 'POST',
        body: {
          email: `${role}-signup@example.test`,
          password: 'correct-horse-42',
          role,
        },
      });
      assert.equal(privilegedSignup.status, 403);
      assert.equal((await json(privilegedSignup)).error.code, 'FORBIDDEN');
    }

    const loginResponse = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'attendee@example.test', password: 'correct-horse-42' },
    });
    assert.equal(loginResponse.status, 200);
    const loggedIn = await json(loginResponse);
    assert.equal(loggedIn.user.id, created.user.id);
    assert.equal(Object.hasOwn(loggedIn.user, 'passwordHash'), false);

    const currentResponse = await request('/api/auth/me', { token: loggedIn.token });
    assert.deepEqual(await json(currentResponse), { user: created.user });

    const duplicate = await request('/api/auth/signup', {
      method: 'POST',
      body: { email: 'ATTENDEE@example.test', password: 'correct-horse-42' },
    });
    assert.equal(duplicate.status, 409);
    assert.equal((await json(duplicate)).error.code, 'EMAIL_TAKEN');

    const wrongPassword = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'attendee@example.test', password: 'wrong-password' },
    });
    const unknownEmail = await request('/api/auth/login', {
      method: 'POST',
      body: { email: 'unknown@example.test', password: 'wrong-password' },
    });
    assert.equal(wrongPassword.status, 401);
    const wrongPasswordBody = await json(wrongPassword);
    const unknownEmailBody = await json(unknownEmail);
    assert.deepEqual(wrongPasswordBody, unknownEmailBody);
    assert.equal(unknownEmailBody.error.code, 'INVALID_CREDENTIALS');
  });

  test('rejects missing, malformed and expired bearer tokens', async () => {
    const missing = await request('/api/auth/me');
    assert.equal(missing.status, 401);
    assert.equal((await json(missing)).error.code, 'UNAUTHENTICATED');

    const malformed = await request('/api/auth/me', { authorization: 'Bearer not-a-token' });
    assert.equal(malformed.status, 401);
    assert.equal((await json(malformed)).error.code, 'UNAUTHENTICATED');

    const expiredToken = signToken(
      { sub: 'expired-user', role: 'attendee' },
      TOKEN_SECRET,
      { expiresInSeconds: 1, now: Date.now() - 5000 },
    );
    const expired = await request('/api/auth/me', { token: expiredToken });
    assert.equal(expired.status, 401);
    assert.equal((await json(expired)).error.code, 'UNAUTHENTICATED');
  });

  test('enforces roles and booking ownership on the server', async () => {
    const organizer = await signup('organizer@example.test', 'organizer');
    const otherOrganizer = await signup('other-organizer@example.test', 'organizer');
    const attendee = await signup('buyer@example.test');
    const anotherAttendee = await signup('another-buyer@example.test');
    const staff = await signup('staff@example.test', 'staff');

    const forbiddenCreate = await request('/api/events', {
      method: 'POST',
      token: attendee.token,
      body: {
        title: 'Forbidden event',
        city: 'Lagos',
        venue: 'Test Hall',
        startsAt: '2027-03-20T18:00:00Z',
      },
    });
    assert.equal(forbiddenCreate.status, 403);
    assert.equal((await json(forbiddenCreate)).error.code, 'FORBIDDEN');

    const eventResponse = await request('/api/events', {
      method: 'POST',
      token: organizer.token,
      body: {
        title: 'Lagos Tech Meetup',
        city: 'Lagos',
        venue: 'Landmark Centre',
        startsAt: '2099-03-20T18:00:00Z',
      },
    });
    const event = await json(eventResponse);
    assert.equal(eventResponse.status, 200);
    assert.equal(event.status, 'DRAFT');

    const forbiddenTier = await request(`/api/events/${event.id}/tiers`, {
      method: 'POST',
      token: otherOrganizer.token,
      body: { name: 'General', priceCents: 500000, capacity: 3 },
    });
    assert.equal(forbiddenTier.status, 403);
    assert.equal((await json(forbiddenTier)).error.code, 'FORBIDDEN');

    const tierResponse = await request(`/api/events/${event.id}/tiers`, {
      method: 'POST',
      token: organizer.token,
      body: { name: 'General', priceCents: 500000, capacity: 3 },
    });
    const tier = await json(tierResponse);
    assert.equal(tierResponse.status, 200);

    const publishResponse = await request(`/api/events/${event.id}/publish`, {
      method: 'POST',
      token: organizer.token,
    });
    assert.equal((await json(publishResponse)).status, 'PUBLISHED');

    const listResponse = await request('/api/events?q=tech&city=lagos&sortBy=date');
    const listed = await json(listResponse);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].id, event.id);

    const bookingResponse = await request('/api/bookings', {
      method: 'POST',
      token: attendee.token,
      body: { tierId: tier.id, quantity: 2 },
    });
    const booking = await json(bookingResponse);
    assert.equal(bookingResponse.status, 200);
    assert.equal(booking.status, 'pending');
    assert.equal(booking.amountCents, 1000000);

    const ownBooking = await request(`/api/bookings/${booking.reference}`, { token: attendee.token });
    assert.equal((await json(ownBooking)).userId, attendee.user.id);
    const ownList = await request('/api/bookings', { token: attendee.token });
    assert.equal((await json(ownList)).length, 1);
    const otherList = await request('/api/bookings', { token: anotherAttendee.token });
    assert.deepEqual(await json(otherList), []);

    const privateBooking = await request(`/api/bookings/${booking.reference}`, {
      token: anotherAttendee.token,
    });
    assert.equal(privateBooking.status, 403);
    assert.equal((await json(privateBooking)).error.code, 'FORBIDDEN');

    const forbiddenCancel = await request(`/api/bookings/${booking.reference}/cancel`, {
      method: 'POST',
      token: anotherAttendee.token,
    });
    assert.equal(forbiddenCancel.status, 403);
    assert.equal((await json(forbiddenCancel)).error.code, 'FORBIDDEN');

    const forbiddenBooking = await request('/api/bookings', {
      method: 'POST',
      token: staff.token,
      body: { tierId: tier.id, quantity: 1 },
    });
    assert.equal(forbiddenBooking.status, 403);

    const declined = await request(`/api/bookings/${booking.reference}/pay`, {
      method: 'POST',
      token: attendee.token,
      body: { decline: true, cardNumber: 'must-not-reach-gateway' },
    });
    assert.equal(declined.status, 402);
    assert.equal((await json(declined)).error.code, 'PAYMENT_DECLINED');
    assert.equal((await request(`/api/bookings/${booking.reference}`, { token: attendee.token })
      .then(json)).status, 'pending');
    assert.deepEqual(paymentCalls.at(-1), { decline: true });

    const paid = await request(`/api/bookings/${booking.reference}/pay`, {
      method: 'POST',
      token: attendee.token,
      body: {},
    });
    assert.equal((await json(paid)).status, 'paid');
    const refundPreview = await request(
      `/api/bookings/${booking.reference}/refund-preview`,
      { token: attendee.token },
    );
    assert.equal((await json(refundPreview)).refundCents, 1000000);
    const paidCancel = await request(`/api/bookings/${booking.reference}/cancel`, {
      method: 'POST',
      token: attendee.token,
    });
    assert.equal(paidCancel.status, 200);
    const refunded = await json(paidCancel);
    assert.equal(refunded.status, 'refunded');
    assert.equal(refunded.refundCents, 1000000);
    const recordedRefund = await request(
      `/api/bookings/${booking.reference}/refund-preview`,
      { token: attendee.token },
    );
    assert.equal((await json(recordedRefund)).refundCents, 1000000);

    const secondBooking = await request('/api/bookings', {
      method: 'POST',
      token: attendee.token,
      body: { tierId: tier.id, quantity: 1 },
    }).then(json);
    const cancelled = await request(`/api/bookings/${secondBooking.reference}/cancel`, {
      method: 'POST',
      token: attendee.token,
    });
    assert.equal((await json(cancelled)).status, 'cancelled');

    const notSoldOut = await request('/api/waitlist', {
      method: 'POST',
      token: anotherAttendee.token,
      body: { tierId: tier.id, quantity: 1 },
    });
    assert.equal(notSoldOut.status, 409);
    assert.equal((await json(notSoldOut)).error.code, 'NOT_SOLD_OUT');

    const soldOutBooking = await request('/api/bookings', {
      method: 'POST',
      token: attendee.token,
      body: { tierId: tier.id, quantity: 3 },
    }).then(json);
    const joined = await request('/api/waitlist', {
      method: 'POST',
      token: anotherAttendee.token,
      body: { tierId: tier.id, quantity: 1 },
    });
    const waitlistEntry = await json(joined);
    assert.equal(joined.status, 200);
    assert.equal(waitlistEntry.position, 1);
    const duplicateJoin = await request('/api/waitlist', {
      method: 'POST',
      token: anotherAttendee.token,
      body: { tierId: tier.id, quantity: 1 },
    });
    assert.equal((await json(duplicateJoin)).error.code, 'ALREADY_ON_WAITLIST');

    const released = await request(`/api/bookings/${soldOutBooking.reference}/cancel`, {
      method: 'POST',
      token: attendee.token,
    });
    assert.equal(released.status, 200);
    const offers = await request('/api/waitlist/offers', { token: anotherAttendee.token });
    const [offer] = await json(offers);
    assert.equal(offer.id, waitlistEntry.id);
    const acceptedOffer = await request(`/api/waitlist/${offer.id}/accept`, {
      method: 'POST',
      token: anotherAttendee.token,
    });
    assert.equal((await json(acceptedOffer)).status, 'pending');
  });

  test('rejects invalid search input without requiring authentication', async () => {
    const invalidSearch = await request('/api/events?sortBy=unknown');
    assert.equal(invalidSearch.status, 400);
    assert.equal((await json(invalidSearch)).error.code, 'VALIDATION');
  });
});
