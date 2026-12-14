// The starting point: `npm start` runs this file.
// app.js BUILDS the server; this file SWITCHES IT ON.
// Keeping them apart lets the tests build a server on their own port.

import { createApp } from './http/app.js';
import { readConfig } from './config.js';

const { port } = readConfig();

createApp().listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});