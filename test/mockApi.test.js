import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBooking, listEvents } from '../public/js/api.js';
import { setSession } from '../public/js/session.js';
import { formatMoney } from '../public/js/ui.js';

class MemoryStorage {
  #items = new Map();

  getItem(key) {
    return this.#items.get(key) ?? null;
  }

  setItem(key, value) {
    this.#items.set(key, String(value));
  }

  removeItem(key) {
    this.#items.delete(key);
  }
}

test('browser API uses the real routes and sends bearer tokens only when authenticated', async (t) => {
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
  Object.defineProperty(globalThis, 'sessionStorage', {
    configurable: true,
    value: new MemoryStorage(),
  });
  t.after(() => {
    if (previousStorage) {
      Object.defineProperty(globalThis, 'sessionStorage', previousStorage);
    } else {
      delete globalThis.sessionStorage;
    }
  });

  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ url, options });
    const data = requests.length === 1
      ? [{ id: 'event-1' }]
      : { id: 'booking-1', reference: 'ABCD-EFGH' };
    return { ok: true, async json() { return data; } };
  });

  setSession({
    token: 'signed-test-token',
    user: { id: 'user-1', role: 'attendee' },
  });
  assert.equal(formatMoney(250000), '₦2,500');
  assert.deepEqual(await listEvents({ q: 'JAZZ', onlyAvailable: true }), [{ id: 'event-1' }]);
  await createBooking({ tierId: 'tier-1', quantity: 1 });

  assert.match(requests[0].url, /^\/api\/events\?q=JAZZ&onlyAvailable=true$/);
  assert.equal(requests[0].options.headers.Authorization, undefined);
  assert.equal(requests[1].url, '/api/bookings');
  assert.equal(requests[1].options.headers.Authorization, 'Bearer signed-test-token');
  assert.deepEqual(JSON.parse(requests[1].options.body), { tierId: 'tier-1', quantity: 1 });
});
