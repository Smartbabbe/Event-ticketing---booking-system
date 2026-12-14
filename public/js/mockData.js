export const mockEvents = [
  {
    id: 'lagos-tech-night',
    title: 'Lagos Tech Night',
    city: 'Lagos',
    venue: 'Landmark Centre',
    startsAt: '2027-03-20T18:00:00.000Z',
    status: 'PUBLISHED',
    tiers: [
      { id: 'lagos-tech-general', name: 'General', priceCents: 250000, capacity: 100, sold: 22 },
      { id: 'lagos-tech-vip', name: 'VIP', priceCents: 500000, capacity: 20, sold: 20 },
    ],
  },
  {
    id: 'abuja-jazz-night',
    title: 'Abuja Jazz Night',
    city: 'Abuja',
    venue: 'Central Park',
    startsAt: '2027-04-04T19:30:00.000Z',
    status: 'PUBLISHED',
    tiers: [
      { id: 'abuja-jazz-standard', name: 'Standard', priceCents: 180000, capacity: 80, sold: 80 },
    ],
  },
  {
    id: 'lagos-food-festival',
    title: 'Lagos Food Festival',
    city: 'Lagos',
    venue: 'Muri Okunola Park',
    startsAt: '2027-05-10T12:00:00.000Z',
    status: 'PUBLISHED',
    tiers: [
      { id: 'lagos-food-early', name: 'Early bird', priceCents: 150000, capacity: 60, sold: 0 },
      { id: 'lagos-food-standard', name: 'Standard', priceCents: 250000, capacity: 100, sold: 32 },
    ],
  },
  {
    id: 'enugu-comedy-live',
    title: 'Enugu Comedy Live',
    city: 'Enugu',
    venue: 'Unity Hall',
    startsAt: '2027-06-02T18:00:00.000Z',
    status: 'PUBLISHED',
    tiers: [
      { id: 'enugu-comedy-general', name: 'General', priceCents: 100000, capacity: 120, sold: 46 },
    ],
  },
];

export const mockBookings = [];
