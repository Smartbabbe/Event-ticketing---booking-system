// randomInt and randomUUID come from Node's built-in crypto module.
// They are secure, so the values can't be predicted (Math.random can be).
import { randomInt, randomUUID } from 'node:crypto';

// Letters and digits allowed in a booking code.
// I, L, O, 0 and 1 are left out because they look alike when read aloud.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

// A unique internal id, like '3b241101-e2bb-4255-8caf-4136c566a962'.
export function newId() {
  return randomUUID();
}

// A short readable booking code, like 'K7M2-9QXP'.
export function newReference() {
  // pick() returns one random character from ALPHABET.
  // randomInt(31) gives a random whole number from 0 to 30, used as a position.
  const pick = () => ALPHABET[randomInt(ALPHABET.length)];
  // part() builds 4 random characters: make an array of length 4,
  // fill each slot by calling pick(), then join the characters into one string.
  const part = () => Array.from({ length: 4 }, pick).join('');
  // Two parts joined by a dash: 'K7M2-9QXP'.
  return `${part()}-${part()}`;
}