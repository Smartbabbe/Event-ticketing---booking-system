import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp, defaultRouter } from '../src/http/app.js';
import { createMemoryRepository } from '../src/repositories/memory.js';

let server;
let base;
const paymentCalls = [];
const paymentGateway = {
  async charge(request) {
    paymentCalls.push(request);
    return request.decline ? { status: 'declined' } : { status: 'success' };
  },
};

async function request(path, { method = 'GET', userId = 'organizer-1', body } = {}) {
  const headers = {};
  if (userId !== null) headers['x-user-id'] = userId;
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

describe('Build 4 API', () => {
  before(async () => {
    paymentCalls.length = 0;
    const router = defaultRouter({
      repository: createMemoryRepository(),
      paymentGateway,
    });
    server = createApp({ router });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    base = `http://127.0.0.1:${server.address().port}`;
  });

  after(() => new Promise((resolve) => server.close(resolve)));

  test('creates, publishes, searches, books, pays and cancels using the HTTP API', async () => {
    const createdResponse = await request('/api/events', {
      method: 'POST',
      body: {
        title: 'Lagos Tech Meetup',
        city: 'Lagos',
        venue: 'Landmark Centre',
        startsAt: '2027-03-20T18:00:00Z',
      },
    });
    assert.equal(createdResponse.status, 200);
    const event = await json(createdResponse);
    assert.equal(event.status, 'DRAFT');

    const tierResponse = await request(`/api/events/${event.id}/tiers`, {
      method: 'POST',
      body: { name: 'General', priceCents: 500000, capacity: 3 },
    });
    assert.equal(tierResponse.status, 200);
    const tier = await json(tierResponse);
    assert.equal(tier.sold, 0);

    const publishResponse = await request(`/api/events/${event.id}/publish`, { method: 'POST' });
    assert.equal((await json(publishResponse)).status, 'PUBLISHED');

    const listResponse = await request('/api/events?q=tech&city=lagos&sortBy=date');
    const listed = await json(listResponse);
    assert.equal(listed.length, 1);
    assert.equal(listed[0].id, event.id);

    const bookingResponse = await request('/api/bookings', {
      method: 'POST',
      userId: 'attendee-1',
      body: { tierId: tier.id, quantity: 2 },
    });
    const booking = await json(bookingResponse);
    assert.equal(bookingResponse.status, 200);
    assert.equal(booking.status, 'pending');
    assert.equal(booking.amountCents, 1000000);

    const declinedResponse = await request(`/api/bookings/${booking.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-1',
      body: { decline: true, cardNumber: 'must-not-reach-gateway' },
    });
    assert.equal(declinedResponse.status, 402);
    assert.equal((await json(declinedResponse)).error.code, 'PAYMENT_DECLINED');
    assert.equal(paymentCalls.length, 1);
    assert.deepEqual(paymentCalls[0], { decline: true });

    const forbiddenResponse = await request(`/api/bookings/${booking.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-2',
      body: {},
    });
    assert.equal(forbiddenResponse.status, 403);
    assert.equal((await json(forbiddenResponse)).error.code, 'FORBIDDEN');
    assert.equal(paymentCalls.length, 1);

    const paidResponse = await request(`/api/bookings/${booking.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-1',
      body: {},
    });
    assert.equal((await json(paidResponse)).status, 'paid');
    assert.equal(paymentCalls.length, 2);

    const repaidResponse = await request(`/api/bookings/${booking.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-1',
      body: {},
    });
    assert.equal(repaidResponse.status, 409);
    assert.equal((await json(repaidResponse)).error.code, 'INVALID_TRANSITION');
    assert.equal(paymentCalls.length, 2);

    const paidCancelResponse = await request(`/api/bookings/${booking.reference}/cancel`, {
      method: 'POST',
      userId: 'attendee-1',
    });
    assert.equal(paidCancelResponse.status, 409);
    assert.equal((await json(paidCancelResponse)).error.code, 'INVALID_TRANSITION');

    const anotherBooking = await request('/api/bookings', {
      method: 'POST',
      userId: 'attendee-1',
      body: { tierId: tier.id, quantity: 1 },
    }).then(json);
    const cancelResponse = await request(`/api/bookings/${anotherBooking.reference}/cancel`, {
      method: 'POST',
      userId: 'attendee-1',
    });
    assert.equal((await json(cancelResponse)).status, 'cancelled');

    const cancelledPayResponse = await request(`/api/bookings/${anotherBooking.reference}/pay`, {
      method: 'POST',
      userId: 'attendee-1',
      body: {},
    });
    assert.equal(cancelledPayResponse.status, 409);
    assert.equal((await json(cancelledPayResponse)).error.code, 'INVALID_TRANSITION');
    assert.equal(paymentCalls.length, 2);
  });

  test('returns consistent errors for missing identity and invalid input', async () => {
    const missingIdentity = await request('/api/events', {
      method: 'POST',
      userId: null,
      body: {},
    });
    assert.equal(missingIdentity.status, 401);
    assert.deepEqual(await json(missingIdentity), {
      error: { code: 'UNAUTHORIZED', message: 'The x-user-id header is required' },
    });

    const invalidSearch = await request('/api/events?sortBy=unknown');
    assert.equal(invalidSearch.status, 400);
    assert.equal((await json(invalidSearch)).error.code, 'VALIDATION');
  });
});
