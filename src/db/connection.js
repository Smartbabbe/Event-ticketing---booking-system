import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DEFAULT_DATABASE_PATH = path.resolve('data', 'ticketing.db');
const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8');

export function openDatabase(
  databasePath = process.env.DATABASE_PATH || DEFAULT_DATABASE_PATH,
) {
  const resolvedPath = databasePath === ':memory:' ? databasePath : path.resolve(databasePath);
  if (resolvedPath !== ':memory:') {
    mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const database = new DatabaseSync(resolvedPath);
  database.exec('PRAGMA foreign_keys = ON');
  database.exec(SCHEMA);
  return database;
}
