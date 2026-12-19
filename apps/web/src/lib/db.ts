import { createDatabaseConnection, type Database, type DatabaseConnection } from '@opencite/db';

const globalForDb = globalThis as unknown as { __openciteWebDb?: DatabaseConnection };

/** Shared postgres.js pool for server components and route handlers (dev HMR safe). */
export function getDb(): Database {
  if (!globalForDb.__openciteWebDb) {
    globalForDb.__openciteWebDb = createDatabaseConnection(undefined, { max: 5 });
  }
  return globalForDb.__openciteWebDb.db;
}
