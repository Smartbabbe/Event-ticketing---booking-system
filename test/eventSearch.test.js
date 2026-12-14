import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { filterEvents, sortEvents, searchEvents } from '../src/domain/eventSearch.js';

const fails = (code) => ({ name: 'DomainError', code });

// A fake summary with sensible defaults. Pass only what a test cares about.
let counter = 0;
function summary(overrides = {}) {
  counter += 1;
  return {
    id: `id-${String(counter).padStart(3, '0')}`,
    title: 'Event',
    city: 'Lagos',
    venue: 'Main Hall',
    startsAt: '2027-01-01T10:00:00.000Z',
    status: 'PUBLISHED',
    minPriceCents: 100000,
    seatsLeft: 10,
    tierCount: 1,
    ...overrides,
  };
}

// Freeze the list and every event in it: any attempt to change them throws.
function frozen(list) {
  list.forEach(Object.freeze);
  return Object.freeze(list);
}

const titles = (list) => list.map((e) => e.title);

describe('S05: search, filter and sort', () => {
  test('searching "JAZZ" returns only Abuja Jazz Night', () => {
    const list = [
      summary({ title: 'Lagos Tech Meetup' }),
      summary({ title: 'Abuja Jazz Night', city: 'Abuja' }),
    ];
    assert.deepEqual(titles(filterEvents(list, { q: 'JAZZ' })), ['Abuja Jazz Night']);
  });

  test('the text search also matches the venue, and a blank search returns everything', () => {
    const list = [summary({ title: 'A', venue: 'Eko Hotel' }), summary({ title: 'B', venue: 'Landmark' })];
    assert.deepEqual(titles(filterEvents(list, { q: 'eko' })), ['A']);
    assert.equal(filterEvents(list, { q: '   ' }).length, 2);
    assert.equal(filterEvents(list, {}).length, 2);
  });

  test('filtering by city "lagos" returns only Lagos events, whatever the capitals', () => {
    const list = [
      summary({ title: 'One', city: 'Lagos' }),
      summary({ title: 'Two', city: 'Abuja' }),
      summary({ title: 'Three', city: 'LAGOS' }),
    ];
    assert.deepEqual(titles(filterEvents(list, { city: 'lagos' })), ['One', 'Three']);
  });

  test('the city must match exactly, not just contain the text', () => {
    const list = [summary({ title: 'One', city: 'Lagos Island' })];
    assert.deepEqual(filterEvents(list, { city: 'lagos' }), []);
  });

  test('max price + sort by price: cheapest first, events with no tiers left out', () => {
    const list = [
      summary({ title: 'A', minPriceCents: 300000 }),
      summary({ title: 'B', minPriceCents: 100000 }),
      summary({ title: 'C', minPriceCents: null, tierCount: 0, seatsLeft: 0 }),
      summary({ title: 'D', minPriceCents: 800000 }),
      summary({ title: 'E', minPriceCents: 200000 }),
    ];
    const result = searchEvents(list, { maxPriceCents: 300000 }, 'price');
    assert.deepEqual(titles(result), ['B', 'E', 'A']);
  });

  test('sort by date: earlier first; events at the same time stay in title order', () => {
    const list = [
      summary({ title: 'Zulu', startsAt: '2027-05-01T10:00:00.000Z' }),
      summary({ title: 'Alpha', startsAt: '2027-05-01T10:00:00.000Z' }),
      summary({ title: 'Mid', startsAt: '2027-05-01T09:00:00.000Z' }),
    ];
    assert.deepEqual(titles(sortEvents(list, 'date')), ['Mid', 'Alpha', 'Zulu']);
  });

  test('an event at 5 PM on 5 December is included when filtering up to 2026-12-05', () => {
    const fivePm = summary({ title: 'Evening', startsAt: '2026-12-05T17:00:00.000Z' });
    const nextDay = summary({ title: 'Next day', startsAt: '2026-12-06T00:00:00.000Z' });
    const list = [fivePm, nextDay];
    assert.deepEqual(titles(filterEvents(list, { to: '2026-12-05' })), ['Evening']);
  });

  test('"from" is inclusive and a date-only "from" starts at the beginning of the day', () => {
    const list = [
      summary({ title: 'Early', startsAt: '2026-12-05T00:00:00.000Z' }),
      summary({ title: 'Before', startsAt: '2026-12-04T23:59:59.000Z' }),
    ];
    assert.deepEqual(titles(filterEvents(list, { from: '2026-12-05' })), ['Early']);
  });

  test('a full date-time works as a bound too', () => {
    const list = [
      summary({ title: 'Noon', startsAt: '2026-12-05T12:00:00.000Z' }),
      summary({ title: 'Late', startsAt: '2026-12-05T18:00:00.000Z' }),
    ];
    assert.deepEqual(titles(filterEvents(list, { to: '2026-12-05T12:00:00.000Z' })), ['Noon']);
  });

  test('a bad date, a price that is not a whole number, or an unknown sort gives VALIDATION', () => {
    const list = [summary()];
    assert.throws(() => filterEvents(list, { from: 'not-a-date' }), fails('VALIDATION'));
    assert.throws(() => filterEvents(list, { to: '2026-02-30' }), fails('VALIDATION'));
    assert.throws(() => filterEvents(list, { from: '05/12/2026' }), fails('VALIDATION'));
    assert.throws(() => filterEvents(list, { maxPriceCents: 99.5 }), fails('VALIDATION'));
    assert.throws(() => filterEvents(list, { maxPriceCents: '100' }), fails('VALIDATION'));
    assert.throws(() => filterEvents(list, { maxPriceCents: -5 }), fails('VALIDATION'));
    assert.throws(() => filterEvents(list, { q: 42 }), fails('VALIDATION'));
    assert.throws(() => filterEvents(list, { onlyAvailable: 'yes' }), fails('VALIDATION'));
    assert.throws(() => sortEvents(list, 'popularity'), fails('VALIDATION'));
    assert.throws(() => sortEvents(list, 'toString'), fails('VALIDATION'));
    assert.throws(() => sortEvents(list, undefined), fails('VALIDATION'));
    assert.throws(() => searchEvents(list, {}, 'popularity'), fails('VALIDATION'));
  });

  test('bad input is rejected even when the list is empty', () => {
    assert.throws(() => filterEvents([], { from: 'nope' }), fails('VALIDATION'));
    assert.throws(() => sortEvents([], 'nope'), fails('VALIDATION'));
  });

  test('the original list is unchanged by filtering, sorting and searching', () => {
    const list = frozen([
      summary({ title: 'C', minPriceCents: 300000, seatsLeft: 1 }),
      summary({ title: 'A', minPriceCents: 100000, seatsLeft: 9 }),
      summary({ title: 'B', minPriceCents: 200000, seatsLeft: 5 }),
    ]);
    const before = JSON.stringify(list);

    const filtered = filterEvents(list, { maxPriceCents: 250000 });
    const sorted = sortEvents(list, 'price');
    const searched = searchEvents(list, { city: 'lagos' }, 'availability');

    assert.equal(JSON.stringify(list), before);
    for (const result of [filtered, sorted, searched]) assert.notEqual(result, list);
  });
});

describe('filtering details', () => {
  test('onlyAvailable leaves out sold-out events', () => {
    const list = [summary({ title: 'Open', seatsLeft: 3 }), summary({ title: 'Full', seatsLeft: 0 })];
    assert.deepEqual(titles(filterEvents(list, { onlyAvailable: true })), ['Open']);
    assert.equal(filterEvents(list, { onlyAvailable: false }).length, 2);
  });

  test('several criteria combine (all must match)', () => {
    const list = [
      summary({ title: 'Jazz Lagos', city: 'Lagos', minPriceCents: 100000 }),
      summary({ title: 'Jazz Abuja', city: 'Abuja', minPriceCents: 100000 }),
      summary({ title: 'Jazz Lagos VIP', city: 'Lagos', minPriceCents: 900000 }),
    ];
    const result = filterEvents(list, { q: 'jazz', city: 'lagos', maxPriceCents: 500000 });
    assert.deepEqual(titles(result), ['Jazz Lagos']);
  });

  test('a price of exactly maxPriceCents is included', () => {
    const list = [summary({ minPriceCents: 250000 })];
    assert.equal(filterEvents(list, { maxPriceCents: 250000 }).length, 1);
    assert.equal(filterEvents(list, { maxPriceCents: 249999 }).length, 0);
  });
});

describe('sorting details', () => {
  test('price: events with no price go last', () => {
    const list = [
      summary({ title: 'None', minPriceCents: null }),
      summary({ title: 'Dear', minPriceCents: 900000 }),
      summary({ title: 'Cheap', minPriceCents: 100000 }),
    ];
    assert.deepEqual(titles(sortEvents(list, 'price')), ['Cheap', 'Dear', 'None']);
  });

  test('availability: most seats left first, ties by title', () => {
    const list = [
      summary({ title: 'B', seatsLeft: 5 }),
      summary({ title: 'C', seatsLeft: 50 }),
      summary({ title: 'A', seatsLeft: 5 }),
    ];
    assert.deepEqual(titles(sortEvents(list, 'availability')), ['C', 'A', 'B']);
  });

  test('ties on date and title are broken by id', () => {
    const list = [summary({ title: 'Same', id: 'b' }), summary({ title: 'Same', id: 'a' })];
    assert.deepEqual(sortEvents(list, 'date').map((e) => e.id), ['a', 'b']);
  });

  test('title ties ignore capital letters', () => {
    const list = [summary({ title: 'beta' }), summary({ title: 'Alpha' })];
    assert.deepEqual(titles(sortEvents(list, 'date')), ['Alpha', 'beta']);
  });

  test('searchEvents sorts by date when no sort option is given', () => {
    const list = [
      summary({ title: 'Later', startsAt: '2027-06-01T10:00:00.000Z' }),
      summary({ title: 'Sooner', startsAt: '2027-02-01T10:00:00.000Z' }),
    ];
    assert.deepEqual(titles(searchEvents(list)), ['Sooner', 'Later']);
  });

  test('an empty list gives an empty list everywhere', () => {
    assert.deepEqual(filterEvents([], { q: 'x' }), []);
    assert.deepEqual(sortEvents([], 'date'), []);
    assert.deepEqual(searchEvents([], {}, 'price'), []);
  });

  test('a non-array gives VALIDATION', () => {
    assert.throws(() => filterEvents(null, {}), fails('VALIDATION'));
    assert.throws(() => sortEvents('abc', 'date'), fails('VALIDATION'));
  });
});
