import { createSqliteRepository } from '../src/repositories/sqlite.js';

const events = [
  {
    id: 'seed-lagos-tech-night',
    organizerId: 'seed-organizer',
    title: 'Lagos Tech Night',
    city: 'Lagos',
    venue: 'Landmark Centre',
    startsAt: '2027-03-20T18:00:00.000Z',
    status: 'PUBLISHED',
    tiers: [],
    tier: {
      id: 'seed-lagos-tech-general',
      name: 'General',
      priceCents: 250000,
      capacity: 100,
      sold: 0,
    },
  },
  {
    id: 'seed-abuja-jazz-night',
    organizerId: 'seed-organizer',
    title: 'Abuja Jazz Night',
    city: 'Abuja',
    venue: 'Central Park',
    startsAt: '2027-04-12T19:00:00.000Z',
    status: 'PUBLISHED',
    tiers: [],
    tier: {
      id: 'seed-abuja-jazz-vip',
      name: 'VIP',
      priceCents: 500000,
      capacity: 40,
      sold: 0,
    },
  },
  {
    id: 'seed-enugu-food-festival',
    organizerId: 'seed-organizer',
    title: 'Enugu Food Festival',
    city: 'Enugu',
    venue: 'Michael Okpara Square',
    startsAt: '2027-05-08T12:00:00.000Z',
    status: 'PUBLISHED',
    tiers: [],
    tier: {
      id: 'seed-enugu-food-standard',
      name: 'Standard',
      priceCents: 150000,
      capacity: 200,
      sold: 0,
    },
  },
];

const repository = createSqliteRepository();

try {
  let added = 0;
  for (const { tier, ...event } of events) {
    if (!(await repository.getEvent(event.id))) {
      await repository.createEvent(event);
      added += 1;
    }
    if (!(await repository.getTier(tier.id))) {
      await repository.saveTier({ ...tier, eventId: event.id });
    }
  }
  console.log(added === 0 ? 'Seed data is already present.' : `Seeded ${added} events.`);
} finally {
  repository.close();
}
