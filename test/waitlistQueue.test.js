import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../src/domain/waitlistQueue.js';

test('an empty queue has size 0 and nothing to peek or dequeue', () => {
  const queue = new Queue();
  assert.equal(queue.size, 0);
  assert.equal(queue.peek(), undefined);
  assert.equal(queue.dequeue(), undefined);
});

test('first in, first out', () => {
  const queue = new Queue();
  queue.enqueue('a');
  queue.enqueue('b');
  queue.enqueue('c');
  assert.equal(queue.peek(), 'a');
  assert.equal(queue.dequeue(), 'a');
  assert.equal(queue.dequeue(), 'b');
  assert.equal(queue.dequeue(), 'c');
  assert.equal(queue.size, 0);
});

test('enqueue returns the new size, and the queue works again after being emptied', () => {
  const queue = new Queue();
  assert.equal(queue.enqueue('a'), 1);
  assert.equal(queue.enqueue('b'), 2);
  queue.dequeue();
  queue.dequeue();
  assert.equal(queue.enqueue('c'), 1);
  assert.equal(queue.peek(), 'c');
  assert.deepEqual(queue.toArray(), ['c']);
});
