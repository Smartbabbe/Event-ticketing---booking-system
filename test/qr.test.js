import { test } from 'node:test';
import assert from 'node:assert/strict';
import { qrMatrix, qrSvg } from '../public/js/qr.js';

// A QR code of version v is (17 + 4v) cells wide: 21, 25, 29, ...
const isValidSize = (n) => n >= 21 && n <= 177 && (n - 17) % 4 === 0;

test('qrMatrix gives a square grid of booleans with a valid QR size', () => {
  const matrix = qrMatrix('K7M2-9QXP');
  assert.ok(isValidSize(matrix.length));
  for (const row of matrix) {
    assert.equal(row.length, matrix.length);
    for (const cell of row) assert.equal(typeof cell, 'boolean');
  }
});

test('the same text always gives the same code; different text gives a different one', () => {
  assert.deepEqual(qrMatrix('ticket-A'), qrMatrix('ticket-A'));
  assert.notDeepEqual(qrMatrix('ticket-A'), qrMatrix('ticket-B'));
});

test('longer text makes a bigger code', () => {
  assert.ok(qrMatrix('x'.repeat(200)).length > qrMatrix('x').length);
});

test('the three finder squares are in the corners (top-left, top-right, bottom-left)', () => {
  const m = qrMatrix('hello');
  const n = m.length;
  // Each finder square starts with a solid dark 7-cell top edge.
  for (let i = 0; i < 7; i += 1) {
    assert.equal(m[0][i], true);
    assert.equal(m[0][n - 1 - i], true);
    assert.equal(m[n - 1][i], true);
  }
  assert.equal(m[n - 1][n - 1], false); // no finder in the bottom-right corner
});

test('qrSvg returns an svg with no script, no style attribute and no event handlers', () => {
  const svg = qrSvg('K7M2-9QXP');
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.endsWith('</svg>'));
  assert.doesNotMatch(svg, /<script|style=|\son\w+=/i);
});

test('the margin (quiet zone) is added around the code', () => {
  const size = qrMatrix('hello').length;
  const svg = qrSvg('hello', { cellSize: 5, margin: 4 });
  assert.match(svg, new RegExp(`width="${(size + 8) * 5}"`));
});

test('a signed-token-sized text (about 100 characters) fits', () => {
  const token = `${'a'.repeat(60)}.${'b'.repeat(43)}`;
  assert.ok(isValidSize(qrMatrix(token).length));
});

test('empty or non-string input is rejected with TypeError', () => {
  assert.throws(() => qrMatrix(''), TypeError);
  assert.throws(() => qrMatrix(null), TypeError);
  assert.throws(() => qrMatrix(42), TypeError);
});

test('text that is too long for any QR code is rejected with RangeError', () => {
  assert.throws(() => qrMatrix('x'.repeat(5000)), RangeError);
});
