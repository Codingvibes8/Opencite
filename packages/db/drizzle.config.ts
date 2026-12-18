import { config as loadEnv } from 'dotenv';
import { defineConfig } from 'drizzle-kit';
import { resolve } from 'node:path';

// drizzle-kit runs this config from the package directory (packages/db).
loadEnv({ path: resolve(process.cwd(), '../../.env') });
loadEnv({ path: resolve(process.cwd(), '../../.env.local'), override: true });
loadEnv();

const databaseUrl =
  process.env.DATABASE_URL ?? 'postgresql://opencite:opencite@localhost:5432/opencite';

export default defineConfig({
  schema: './src/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: {
    url: databaseUrl,
  },
  strict: true,
  verbose: true,
});
