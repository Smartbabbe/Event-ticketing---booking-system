function toValidDate(value) {
  const date = value instanceof Date ? new Date(value.getTime()) : new Date(value);
  if (Number.isNaN(date.getTime())) throw new TypeError('clock time must be a valid date');
  return date;
}

export const systemClock = Object.freeze({
  now: () => new Date(),
});

export function createClock(initialTime = new Date()) {
  let currentTime = toValidDate(initialTime);
  return {
    now: () => new Date(currentTime.getTime()),
    set(value) {
      currentTime = toValidDate(value);
    },
    advance(milliseconds) {
      if (!Number.isFinite(milliseconds)) {
        throw new TypeError('milliseconds must be a finite number');
      }
      currentTime = new Date(currentTime.getTime() + milliseconds);
      return this.now();
    },
  };
}
