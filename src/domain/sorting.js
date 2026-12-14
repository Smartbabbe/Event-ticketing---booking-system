import { DomainError } from './errors.js';

// Merge sort, written by hand (no Array.prototype.sort).
//
// How it works:
//   1. Split the list in half, again and again, until each piece has 0 or 1 items.
//      (A list of 0 or 1 items is already sorted.)
//   2. Merge pairs of sorted pieces back together, always taking the smaller
//      front item. Merging two sorted lists of total size n takes O(n) steps.
//   3. There are about log2(n) levels of merging, so the total is O(n log n).
//
// Stable: when two items compare as equal, the one from the LEFT half goes
// first, so equal items keep their original order.
// Returns a NEW array. The array you pass in is never changed.
export function mergeSort(items, compare) {
  if (!Array.isArray(items)) {
    throw new DomainError('VALIDATION', 'mergeSort needs an array');
  }
  if (typeof compare !== 'function') {
    throw new DomainError('VALIDATION', 'mergeSort needs a compare function');
  }
  return sortCopy(items, compare);
}

function sortCopy(items, compare) {
  // Base case: 0 or 1 items. slice() makes a copy, so we always return a new array.
  if (items.length <= 1) return items.slice();

  const middle = Math.floor(items.length / 2);
  // slice(start, end) copies part of the array without touching the original.
  const left = sortCopy(items.slice(0, middle), compare);
  const right = sortCopy(items.slice(middle), compare);
  return merge(left, right, compare);
}

// Merge two ALREADY SORTED arrays into one sorted array.
function merge(left, right, compare) {
  const merged = [];
  let i = 0; // next unused item in left
  let j = 0; // next unused item in right

  while (i < left.length && j < right.length) {
    // compare(a, b) is negative if a goes first, positive if b goes first, 0 if equal.
    // "<= 0" takes from the LEFT on a tie. That one character is what makes it stable.
    if (compare(left[i], right[j]) <= 0) {
      merged.push(left[i]);
      i += 1;
    } else {
      merged.push(right[j]);
      j += 1;
    }
  }

  // One side ran out. Whatever is left on the other side is already sorted
  // and larger than everything merged so far, so add it all.
  while (i < left.length) merged.push(left[i++]);
  while (j < right.length) merged.push(right[j++]);
  return merged;
}
