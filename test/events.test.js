import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createStore, createEvent, addTier, publishEvent, unpublishEvent,
  listEventSummaries, seatsLeft,
} from '../src/domain/inventory.js';

const validEvent = {
  title: 'Lagos Tech Meetup',
  city: 'Lagos',
  venue: 'Landmark Centre',
  startsAt: '2027-03-20T18:00:00Z',
};

// assert.throws checks that the error is a DomainError with this exact code.
const fails = (code) => ({ name: 'DomainError', code });

describe('S02: create an event', () => {
  test('saves a draft with a new id, hidden from the public list', () => {
    const store = createStore();
    const event = createEvent(store, validEvent);
    assert.equal(typeof event.id, 'string');
    assert.ok(event.id.length > 0);
    assert.equal(event.status, 'DRAFT');
    assert.equal(listEventSummaries(store).length, 0); // public list
    assert.equal(listEventSummaries(store, { publishedOnly: false }).length, 1);
  });

  test('every event gets its own id', () => {
    const store = createStore();
    assert.notEqual(createEvent(store, validEvent).id, createEvent(store, validEvent).id);
  });

  test('a missing title or city, or a date that is not real, gives VALIDATION and saves nothing', () => {
    const bad = [
      { ...validEvent, title: undefined },
      { ...validEvent, title: '   ' },
      { ...validEvent, city: undefined },
      { ...validEvent, city: '' },
      { ...validEvent, venue: undefined },
      { ...validEvent, startsAt: 'not a date' },
      { ...validEvent, startsAt: undefined },
      { ...validEvent, startsAt: 1234567890 },
    ];
    for (const input of bad) {
      const store = createStore();
      assert.throws(() => createEvent(store, input), fails('VALIDATION'));
      assert.equal(store.events.size, 0);
    }
  });
});

describe('S03: add ticket tiers', () => {
  test('saves the tier with 0 sold and 100 seats left', () => {
    const store = createStore();
    const event = createEvent(store, validEvent);
    const tier = addTier(store, event.id, { name: 'General', priceCents: 500000, capacity: 100 });
    assert.equal(tier.sold, 0);
    assert.equal(seatsLeft(tier), 100);
    assert.equal(event.tiers.length, 1);
  });

  test('a price that is not a whole number, or a capacity below 1, gives VALIDATION', () => {
    const store = createStore();
    const event = createEvent(store, validEvent);
    const bad = [
      { name: 'General', priceCents: 9.99, capacity: 10 },
      { name: 'General', priceCents: '500000', capacity: 10 },
      { name: 'General', priceCents: -1, capacity: 10 },
      { name: 'General', priceCents: 500000, capacity: 0 },
      { name: 'General', priceCents: 500000, capacity: 0.5 },
      { name: '', priceCents: 500000, capacity: 10 },
    ];
    for (const input of bad) {
      assert.throws(() => addTier(store, event.id, input), fails('VALIDATION'));
    }
    assert.equal(event.tiers.length, 0); // nothing was saved
  });

  test('an event id that does not exist gives NOT_FOUND', () => {
    const store = createStore();
    assert.throws(
      () => addTier(store, 'no-such-event', { name: 'General', priceCents: 500000, capacity: 100 }),
      fails('NOT_FOUND'),
    );
  });
});

// The class-written S04 criteria are not in docs/build-2.md yet. These three are
// a proposal: replace them with the ones your class wrote.
describe('S04: publish and unpublish', () => {
  test('publishing an event that has a tier puts it on the public list', () => {
    const store = createStore();
    const event = createEvent(store, validEvent);
    addTier(store, event.id, { name: 'General', priceCents: 500000, capacity: 100 });
    publishEvent(store, event.id);
    const list = listEventSummaries(store);
    assert.equal(list.length, 1);
    assert.equal(list[0].id, event.id);
    assert.equal(list[0].status, 'PUBLISHED');
  });

  test('publishing an event with no tiers gives INVALID_STATE and it stays a draft', () => {
    const store = createStore();
    const event = createEvent(store, validEvent);
    assert.throws(() => publishEvent(store, event.id), fails('INVALID_STATE'));
    assert.equal(event.status, 'DRAFT');
    assert.equal(listEventSummaries(store).length, 0);
  });

  test('unpublishing takes the event off the public list', () => {
    const store = createStore();
    const event = createEvent(store, validEvent);
    addTier(store, event.id, { name: 'General', priceCents: 500000, capacity: 100 });
    publishEvent(store, event.id);
    unpublishEvent(store, event.id);
    assert.equal(event.status, 'DRAFT');
    assert.equal(listEventSummaries(store).length, 0);
  });

  test('publishing or unpublishing an unknown event gives NOT_FOUND', () => {
    const store = createStore();
    assert.throws(() => publishEvent(store, 'nope'), fails('NOT_FOUND'));
    assert.throws(() => unpublishEvent(store, 'nope'), fails('NOT_FOUND'));
  });
});

describe('event summaries', () => {
  test('show the cheapest price and the total seats left across tiers', () => {
    const store = createStore();
    const event = createEvent(store, validEvent);
    addTier(store, event.id, { name: 'VIP', priceCents: 900000, capacity: 5 });
    addTier(store, event.id, { name: 'General', priceCents: 200000, capacity: 20 });
    publishEvent(store, event.id);
    const [summary] = listEventSummaries(store);
    assert.equal(summary.minPriceCents, 200000);
    assert.equal(summary.seatsLeft, 25);
    assert.equal(summary.tierCount, 2);
  });

  test('an event with no tiers has no price (null)', () => {
    const store = createStore();
    createEvent(store, validEvent);
    const [summary] = listEventSummaries(store, { publishedOnly: false });
    assert.equal(summary.minPriceCents, null);
    assert.equal(summary.seatsLeft, 0);
  });
});
