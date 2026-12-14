import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mergeSort } from '../src/domain/sorting.js';

const numeric = (a, b) => a - b;

test('sorts numbers into ascending order', () => {
  assert.deepEqual(mergeSort([5, 2, 9, 1, 5, 6], numeric), [1, 2, 5, 5, 6, 9]);
});

test('an empty list gives an empty list', () => {
  assert.deepEqual(mergeSort([], numeric), []);
});

test('a list with one item gives a copy, not the same array', () => {
  const input = [7];
  const output = mergeSort(input, numeric);
  assert.deepEqual(output, [7]);
  assert.notEqual(output, input);
});

test('never changes the array it was given, and returns a new one', () => {
  const input = Object.freeze([3, 1, 2]); // a frozen array throws if anything writes to it
  const output = mergeSort(input, numeric);
  assert.deepEqual(output, [1, 2, 3]);
  assert.deepEqual([...input], [3, 1, 2]);
  assert.notEqual(output, input);
});

test('is stable: equal items keep their original order', () => {
  // Sort by "group" only. Items in the same group must stay in the order given.
  const items = [
    { group: 2, label: 'a' },
    { group: 1, label: 'b' },
    { group: 2, label: 'c' },
    { group: 1, label: 'd' },
    { group: 2, label: 'e' },
    { group: 1, label: 'f' },
  ];
  const sorted = mergeSort(items, (x, y) => x.group - y.group);
  assert.deepEqual(sorted.map((i) => i.label), ['b', 'd', 'f', 'a', 'c', 'e']);
});

test('gives the same answer as the built-in sort on 2000 pseudo-random numbers', () => {
  let seed = 12345; // a tiny repeatable random generator, so the test never changes
  const next = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed % 1000;
  };
  const input = Array.from({ length: 2000 }, next);
  assert.deepEqual(mergeSort(input, numeric), [...input].sort(numeric));
});

test('does not call Array.prototype.sort', () => {
  const original = Array.prototype.sort;
  Array.prototype.sort = () => { throw new Error('built-in sort was called'); };
  try {
    assert.deepEqual(mergeSort([3, 2, 1], numeric), [1, 2, 3]);
  } finally {
    Array.prototype.sort = original; // always put it back
  }
});

test('rejects a non-array or a missing compare function with VALIDATION', () => {
  assert.throws(() => mergeSort('abc', numeric), { name: 'DomainError', code: 'VALIDATION' });
  assert.throws(() => mergeSort([1, 2], undefined), { name: 'DomainError', code: 'VALIDATION' });
});
