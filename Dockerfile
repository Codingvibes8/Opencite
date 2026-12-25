# syntax=docker/dockerfile:1.7
# OpenCite multi-stage build. Targets:
#   migrate → one-shot `pnpm db:migrate` (run before web/worker in docker compose)
#   web     → Next.js dashboard + API on :3000
#   worker  → cron scheduler + run engine pipeline on :4000

FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    NEXT_TELEMETRY_DISABLED=1 \
    CI=true
RUN npm install --fetch-retries=5 --fetch-retry-mintimeout=20000 --fetch-retry-maxtimeout=120000 -g pnpm@10.28.0
WORKDIR /app

# ---------------------------------------------------------------------------
# Dependencies: install against the lockfile only so Docker layer caching
# survives source edits.
# ---------------------------------------------------------------------------
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/package.json
COPY apps/worker/package.json apps/worker/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/engines/package.json packages/engines/package.json
COPY packages/extractor/package.json packages/extractor/package.json
RUN pnpm install --frozen-lockfile

# ---------------------------------------------------------------------------
# Builder: full source + production build of the web app. Workspace packages
# export raw TypeScript, so the runtime targets keep the source and the
# installed toolchain (tsx / drizzle-kit) alongside the build output.
# ---------------------------------------------------------------------------
FROM deps AS builder
COPY . .
RUN pnpm --filter @opencite/web build

# ---------------------------------------------------------------------------
# Runtime targets
# ---------------------------------------------------------------------------
FROM base AS migrate
ENV NODE_ENV=production
COPY --from=builder /app ./
CMD ["pnpm", "db:migrate"]

FROM base AS web
ENV NODE_ENV=production \
    HOSTNAME=0.0.0.0 \
    PORT=3000
COPY --from=builder /app ./
EXPOSE 3000
CMD ["pnpm", "--filter", "@opencite/web", "start"]

FROM base AS worker
ENV NODE_ENV=production
COPY --from=builder /app ./
EXPOSE 4000
CMD ["pnpm", "--filter", "@opencite/worker", "start"]
