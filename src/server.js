// The starting point: `npm start` runs this file.
// app.js BUILDS the server; this file SWITCHES IT ON.
// Keeping them apart lets the tests build a server on their own port.

import { createApp, defaultRouter } from './http/app.js';
import { readConfig } from './config.js';
import { createSqliteRepository } from './repositories/sqlite.js';

const { port, databasePath, tokenSecret } = readConfig();
const repository = createSqliteRepository(databasePath);
const server = createApp({ router: defaultRouter({ repository, tokenSecret }) });

server.on('close', () => repository.close());
server.listen(port, () => {
  console.log(`Server running at http://localhost:${port}`);
});