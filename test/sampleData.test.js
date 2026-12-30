import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSqliteRepository } from '../src/repositories/sqlite.js';
import { seedSampleEvents } from '../src/db/sampleData.js';

test('seeds sample events into an empty database only once', async () => {
  const repository = createSqliteRepository(':memory:');
  try {
    assert.equal(await seedSampleEvents(repository, { onlyWhenEmpty: true }), 3);
    assert.equal((await repository.listEvents()).length, 3);
    assert.equal((await repository.listTiersByEvent('seed-enugu-food-festival')).length, 1);

    assert.equal(await seedSampleEvents(repository, { onlyWhenEmpty: true }), 0);
    assert.equal((await repository.listEvents()).length, 3);
  } finally {
    repository.close();
  }
});

test('does not mix sample events into a database with user events', async () => {
  const repository = createSqliteRepository(':memory:');
  try {
    await repository.createEvent({
      id: 'user-event',
      organizerId: 'user-organizer',
      title: 'Existing event',
      city: 'Lagos',
      venue: 'Community Hall',
      startsAt: '2027-06-01T12:00:00.000Z',
      status: 'PUBLISHED',
      tiers: [],
    });

    assert.equal(await seedSampleEvents(repository, { onlyWhenEmpty: true }), 0);
    assert.deepEqual((await repository.listEvents()).map((event) => event.id), ['user-event']);
  } finally {
    repository.close();
  }
});
