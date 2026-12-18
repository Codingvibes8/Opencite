import { drizzle, type PostgresJsDatabase } from 'drizzle-orm/postgres-js';
import postgres, { type Sql } from 'postgres';
import * as schema from './schema';

export type Database = PostgresJsDatabase<typeof schema>;

export interface DatabaseConnection {
  db: Database;
  client: Sql;
  close: () => Promise<void>;
}

export interface CreateDatabaseOptions {
  /** Maximum pooled connections. Use a small pool for serverless runtimes. */
  max?: number;
  /** Disable prepared statements when connecting through a pooler such as Neon or PgBouncer. */
  prepare?: boolean;
}

export function requireDatabaseUrl(): string {
  const url = process.env.DATABASE_URL?.trim();
  if (!url) {
    throw new Error(
      'DATABASE_URL is not set. Copy .env.example to .env and provide a PostgreSQL connection string.',
    );
  }
  return url;
}

/**
 * Create a postgres.js connection that works with local Docker Postgres, Neon,
 * Supabase, and other standard PostgreSQL providers.
 */
export function createDatabaseConnection(
  databaseUrl: string = requireDatabaseUrl(),
  options: CreateDatabaseOptions = {},
): DatabaseConnection {
  const client = postgres(databaseUrl, {
    max: options.max ?? 10,
    prepare: options.prepare ?? false,
    idle_timeout: 20,
    connect_timeout: 10,
  });

  const db = drizzle(client, { schema });

  return {
    db,
    client,
    close: async () => {
      await client.end({ timeout: 5 });
    },
  };
}

/**
 * Create a database client without opening or closing the pool manually.
 * Call `client.end()` from the returned `client` when the process exits.
 */
export function createDatabase(databaseUrl: string = requireDatabaseUrl()): Database {
  return createDatabaseConnection(databaseUrl, { prepare: false }).db;
}
