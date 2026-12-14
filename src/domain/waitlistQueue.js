// A queue is first in, first out: the person who joined first leaves first.
// This one is a linked list: items are "nodes" that point to the next node.
export class Queue {
  // The # means private: code outside the class can't touch these fields.
  #head = null; // the front node (next to leave). null = empty.
  #tail = null; // the back node (last to join).
  #size = 0;    // how many items are in the queue.

  // Add a value at the BACK of the line.
  enqueue(value) {
    // A node holds the value and a pointer to the node behind it.
    // The new node is last, so nothing is behind it yet.
    const node = { value, next: null };
    if (this.#tail) {
      // Queue has people: the old last node now points to the new one.
      this.#tail.next = node;
    } else {
      // Queue was empty: the new node is also the front.
      this.#head = node;
    }
    // Either way, the new node is now the back of the line.
    this.#tail = node;
    // One more person in line.
    this.#size += 1;
    // Return the size, which is also the newcomer's position.
    return this.#size;
  }

  // Remove and return the person at the FRONT.
  dequeue() {
    // Nobody in line: return undefined.
    if (!this.#head) return undefined;
    // Grab the front node's value before we move on.
    const { value } = this.#head;
    // The second person becomes the front.
    this.#head = this.#head.next;
    // If that left the queue empty, the back pointer must be cleared too.
    if (!this.#head) this.#tail = null;
    // One fewer person in line.
    this.#size -= 1;
    return value;
  }

  // Look at the front value without removing it.
  peek() {
    // "?" style check: if there is a front node, return its value.
    return this.#head ? this.#head.value : undefined;
  }

  // A getter: you write queue.size (no brackets) and get the number.
  get size() {
    return this.#size;
  }

  // Copy the whole queue into an array, for printing and debugging only.
  toArray() {
    const items = [];
    // Start at the front and follow the "next" pointers to the end.
    for (let node = this.#head; node; node = node.next) items.push(node.value);
    return items;
  }
}