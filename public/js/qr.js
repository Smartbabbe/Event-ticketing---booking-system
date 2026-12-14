// QR code rendering for tickets.html.
//
// The encoder is the vendored library in ./vendor/qrcode.js:
//   "QR Code Generator for JavaScript" by Kazuhiko Arase, v2.0.4, MIT licence
//   https://github.com/kazuhikoarase/qrcode-generator
// It is copied in unchanged. Do not edit the vendored file; call it only
// through this wrapper.
//
// Public API (everything else in this file is private):
//   qrMatrix(text)                  -> array of rows, each row an array of booleans (true = dark)
//   qrSvg(text, { cellSize, margin }) -> an SVG string
//   drawQr(container, text, opts)   -> puts the QR code (an <svg>) inside a DOM element
import qrcode from './vendor/qrcode.js';

// 'M' error correction survives about 15% damage: a good balance for a screen or a printout.
const ERROR_CORRECTION = 'M';

export function qrMatrix(text) {
  if (typeof text !== 'string' || text === '') {
    throw new TypeError('qrMatrix needs a non-empty string');
  }
  // Type number 0 means "pick the smallest QR version that fits the text".
  const qr = qrcode(0, ERROR_CORRECTION);
  qr.addData(text);
  try {
    qr.make();
  } catch {
    // The library throws when the text is longer than the biggest QR code can hold.
    throw new RangeError('That ticket code is too long to fit in a QR code');
  }
  const size = qr.getModuleCount();
  const rows = [];
  for (let row = 0; row < size; row += 1) {
    const cells = [];
    for (let col = 0; col < size; col += 1) cells.push(qr.isDark(row, col));
    rows.push(cells);
  }
  return rows;
}

// Build the SVG as a string. It uses attributes only (no style="..." and no
// scripts), so it works under a strict Content-Security-Policy.
// margin = the blank "quiet zone" around the code, in cells. Scanners need it: keep 4.
export function qrSvg(text, { cellSize = 6, margin = 4 } = {}) {
  const matrix = qrMatrix(text);
  const size = matrix.length;
  const full = (size + margin * 2) * cellSize;

  // One <path> for all dark cells: "M x y h w v h h -w z" draws one square each.
  let path = '';
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      if (!matrix[row][col]) continue;
      const x = (col + margin) * cellSize;
      const y = (row + margin) * cellSize;
      path += `M${x} ${y}h${cellSize}v${cellSize}h-${cellSize}z`;
    }
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" ` +
    `width="${full}" height="${full}" role="img" aria-label="Ticket QR code" ` +
    `shape-rendering="crispEdges">` +
    `<rect width="${full}" height="${full}" fill="#ffffff"/>` +
    `<path d="${path}" fill="#000000"/>` +
    `</svg>`
  );
}

// Show the QR code inside a page element. Uses DOMParser instead of innerHTML,
// so nothing is injected as raw HTML.
export function drawQr(container, text, options) {
  const svg = new DOMParser().parseFromString(qrSvg(text, options), 'image/svg+xml').documentElement;
  container.replaceChildren(svg);
  return svg;
}
