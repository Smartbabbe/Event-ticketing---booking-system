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
  const bookingColumns = new Set(
    database.prepare('PRAGMA table_info(bookings)').all().map((column) => column.name),
  );
  const migrations = [
    ['expires_at', 'ALTER TABLE bookings ADD COLUMN expires_at TEXT'],
    [
      'cancel_reason',
      "ALTER TABLE bookings ADD COLUMN cancel_reason TEXT CHECK (cancel_reason IN ('user', 'expired') OR cancel_reason IS NULL)",
    ],
    [
      'refund_cents',
      'ALTER TABLE bookings ADD COLUMN refund_cents INTEGER CHECK (refund_cents IS NULL OR (typeof(refund_cents) = \'integer\' AND refund_cents >= 0))',
    ],
    ['refunded_at', 'ALTER TABLE bookings ADD COLUMN refunded_at TEXT'],
    ['checked_in_at', 'ALTER TABLE bookings ADD COLUMN checked_in_at TEXT'],
  ];
  for (const [column, statement] of migrations) {
    if (!bookingColumns.has(column)) database.exec(statement);
  }
  return database;
}
