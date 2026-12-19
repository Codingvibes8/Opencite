import { config as loadEnv } from 'dotenv';
import type { NextConfig } from 'next';
import { resolve } from 'node:path';

// The monorepo keeps its .env at the repository root. Next only loads env files from
// apps/web by default, so load root files here (apps/web-local files still win).
const appDir = process.cwd();
const repoRoot = resolve(appDir, '../..');
loadEnv({ path: resolve(repoRoot, '.env'), quiet: true });
loadEnv({ path: resolve(repoRoot, '.env.local'), override: true, quiet: true });
loadEnv({ path: resolve(appDir, '.env'), quiet: true });
loadEnv({ path: resolve(appDir, '.env.local'), override: true, quiet: true });

const nextConfig: NextConfig = {
  transpilePackages: ['@opencite/db'],
  poweredByHeader: false,
};

export default nextConfig;
