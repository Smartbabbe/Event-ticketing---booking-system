import { newReference } from '../src/domain/ids.js';

const BOOKINGS = 100_000; // how many bookings to create
const LOOKUPS = 500;      // how many we search for

// The same data stored two ways: a list and a Map.
const bookings = [];
const byReference = new Map();
// Keep making bookings until we have 100,000.
while (bookings.length < BOOKINGS) {
  const reference = newReference();
  // Skip the (very unlikely) duplicate reference.
  if (byReference.has(reference)) continue;
  const booking = { reference, attendee: `person-${bookings.length}` };
  bookings.push(booking);
  byReference.set(reference, booking);
}

// Pick 500 references spread evenly from the start to the end of the list,
// so the test includes early, middle and late bookings.
const targets = Array.from(
  { length: LOOKUPS },
  (_, i) => bookings[Math.floor((i * BOOKINGS) / LOOKUPS)].reference,
);

// Run a function and measure how many milliseconds it took.
function time(fn) {
  const start = performance.now();
  const hits = fn(); // how many lookups succeeded (should be 500)
  return { ms: performance.now() - start, hits };
}

// Array.find walks the list from the start until it finds a match: O(n).
const arrayRun = time(() => targets.filter((r) => bookings.find((b) => b.reference === r)).length);
// Map.get jumps straight to the answer: O(1).
const mapRun = time(() => targets.filter((r) => byReference.get(r)).length);

console.log(`${LOOKUPS} lookups among ${BOOKINGS.toLocaleString('en-US')} bookings`);
console.log(`  Array.find : ${arrayRun.ms.toFixed(2)} ms  (O(n): scans the list)  hits=${arrayRun.hits}`);
console.log(`  Map.get    : ${mapRun.ms.toFixed(2)} ms  (O(1): jumps straight to it)  hits=${mapRun.hits}`);
// Math.max(..., 0.001) avoids dividing by zero if the Map is too fast to measure.
console.log(`  Map was about ${Math.round(arrayRun.ms / Math.max(mapRun.ms, 0.001)).toLocaleString('en-US')}x faster`);