// Import what the demo needs from the domain files.
import { DomainError } from '../src/domain/errors.js';
import {
  createStore, createEvent, addTier, bookTickets, cancelBooking,
  findBookingByReference, joinWaitlist, nextInWaitlist, waitlistSize, seatsLeft,
} from '../src/domain/inventory.js';

// Turn whole cents into printable text: 250000 -> '2,500.00'.
// Math.floor(cents / 100) = the whole part; cents % 100 = the remainder.
// padStart(2, '0') makes 5 print as '05'.
const money = (cents) =>
  `${Math.floor(cents / 100).toLocaleString('en-US')}.${String(cents % 100).padStart(2, '0')}`;

// Print a numbered heading for each step of the story.
const step = (n, text) => console.log(`\n${n}. ${text}`);

// Run fn. If it throws a DomainError, print the code instead of crashing.
// Any other kind of error is a real bug, so we re-throw it.
function attempt(label, fn) {
  try {
    return fn();
  } catch (err) {
    if (!(err instanceof DomainError)) throw err;
    console.log(`   ✗ ${label} refused: ${err.code} (${err.message})`);
    return null;
  }
}

const store = createStore();

step(1, 'An organizer creates an event with one tier of 3 seats');
const event = createEvent(store, {
  title: 'Lagos Tech Night',
  city: 'Lagos',
  venue: 'Landmark Centre',
  startsAt: '2027-03-20T18:00:00Z',
});
const tier = addTier(store, event.id, { name: 'Regular', priceCents: 250000, capacity: 3 });
console.log(`   ${event.title} · ${tier.name} · ${money(tier.priceCents)} each · ${seatsLeft(tier)} seats`);

step(2, 'Ada books 2 seats');
const ada = bookTickets(store, { tierId: tier.id, attendee: 'Ada', quantity: 2 });
console.log(`   ✓ ${ada.reference} · total ${money(ada.totalCents)} · seats left: ${seatsLeft(tier)}`);

step(3, 'Bayo asks for 2 but only 1 is left');
// This must fail with SOLD_OUT. attempt() prints it instead of crashing.
attempt('Bayo', () => bookTickets(store, { tierId: tier.id, attendee: 'Bayo', quantity: 2 }));
console.log(`   Nothing changed. Seats left: ${seatsLeft(tier)}`);

step(4, 'Chidi books the last seat: the event sells out');
const chidi = bookTickets(store, { tierId: tier.id, attendee: 'Chidi', quantity: 1 });
console.log(`   ✓ ${chidi.reference} · seats left: ${seatsLeft(tier)}`);

step(5, 'Bayo (2 seats) and Dara (1 seat) join the waitlist');
// Loop over two [name, quantity] pairs, in order.
for (const [attendee, quantity] of [['Bayo', 2], ['Dara', 1]]) {
  const entry = joinWaitlist(store, { tierId: tier.id, attendee, quantity });
  console.log(`   ✓ ${entry.attendee} wants ${entry.quantity} · position ${entry.position}`);
}

step(6, "Look up Ada's booking by reference (Map, O(1))");
// toLowerCase() shows that the lookup ignores capital letters.
const found = findBookingByReference(store, ada.reference.toLowerCase());
console.log(`   ${found.reference} → ${found.attendee}, ${found.quantity} seats, ${found.status}`);

step(7, 'Ada cancels: her seats are released');
cancelBooking(store, ada.reference);
console.log(`   ✓ cancelled · seats left: ${seatsLeft(tier)}`);
// Cancelling again must fail with ALREADY_CANCELLED.
attempt('Second cancel', () => cancelBooking(store, ada.reference));

step(8, 'Who is next in line?');
const next = nextInWaitlist(store, tier.id);
console.log(`   ${next.attendee} (wants ${next.quantity}) · ${waitlistSize(store, tier.id)} waiting · seats free: ${seatsLeft(tier)}`);
// Compare free seats with what the first person in line needs.
console.log(seatsLeft(tier) >= next.quantity
  ? `   → ${next.attendee} can be offered the seats.`
  : `   → not enough seats yet for ${next.attendee}.`);