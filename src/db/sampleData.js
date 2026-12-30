const SAMPLE_EVENTS = [
  {
    id: 'seed-lagos-tech-night',
    organizerId: 'seed-organizer',
    title: 'Lagos Tech Night',
    city: 'Lagos',
    venue: 'Landmark Centre',
    startsAt: '2027-03-20T18:00:00.000Z',
    status: 'PUBLISHED',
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
    tier: {
      id: 'seed-enugu-food-standard',
      name: 'Standard',
      priceCents: 150000,
      capacity: 200,
      sold: 0,
    },
  },
];

export async function seedSampleEvents(repository, { onlyWhenEmpty = false } = {}) {
  const existingEvents = await repository.listEvents();
  const sampleIds = new Set(SAMPLE_EVENTS.map(({ id }) => id));
  if (
    onlyWhenEmpty
    && existingEvents.some((event) => !sampleIds.has(event.id))
  ) {
    return 0;
  }

  let added = 0;
  for (const { tier, ...event } of SAMPLE_EVENTS) {
    if (!(await repository.getEvent(event.id))) {
      await repository.createEvent(event);
      added += 1;
    }
    if (!(await repository.getTier(tier.id))) {
      await repository.saveTier({ ...tier, eventId: event.id });
    }
  }
  return added;
}
