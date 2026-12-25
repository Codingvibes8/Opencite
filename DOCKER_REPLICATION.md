# Reusable Docker Setup and Runbook

This guide adapts the steps used to run OpenCite. Replace example names, ports, commands, and environment variables with those for your app.

## 1. Inspect the app

Before changing files, identify:

- Language/runtime and required runtime version.
- Dependency manager and lockfile (`pnpm-lock.yaml`, `package-lock.json`, `poetry.lock`, etc.).
- Build, start, and test commands.
- Listening port and whether the server binds to `0.0.0.0` inside a container.
- Required services (database, cache, queue) and persistent data.
- Required configuration and secrets. Do not bake secrets into an image or commit them to source control.

## 2. Add a `.dockerignore`

Exclude local dependencies, generated build output, VCS metadata, logs, and local secrets so they are not copied into the build context. Keep an example environment file only if it contains no secrets.

Example:

```dockerignore
node_modules
.next
.git
.env
.env.*
!.env.example
*.log
```

Adjust these patterns to your stack; do not exclude files needed to build the app.

## 3. Create or adapt a Dockerfile

Prefer a multi-stage build for production apps. Copy dependency manifests and lockfiles first, install reproducibly, then copy source and build. This lets Docker reuse dependency layers when only source files change.

Example Node.js template (adapt package manager, runtime, build/start scripts, and port):

```dockerfile
FROM node:22-bookworm-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS builder
COPY . .
RUN npm run build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
WORKDIR /app
COPY --from=builder /app ./
EXPOSE 3000
CMD ["npm", "start"]
```

For workspaces or apps that need runtime dependencies beyond build output, copy the required workspace files and modules explicitly, or use the project’s established workspace Dockerfile pattern. Verify the final stage has everything required at runtime.

## 4. Add Compose when services need coordination

Use Compose for an app plus database/cache or for multiple app processes. Include service health checks and `depends_on` health conditions where startup ordering matters. Put database files in a named volume. Use a non-conflicting host port if the default is already occupied.

Minimal example:

```yaml
services:
  app:
    build: .
    ports:
      - "3001:3000"
    environment:
      DATABASE_URL: postgresql://app:[REDACTED]@db:5432/app
    depends_on:
      db:
        condition: service_healthy

  db:
    image: postgres:16-alpine
    environment:
      POSTGRES_USER: app
      POSTGRES_PASSWORD: change-me
      POSTGRES_DB: app
    volumes:
      - dbdata:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U app -d app"]
      interval: 5s
      timeout: 5s
      retries: 12

volumes:
  dbdata:
```

The credentials above are placeholders for a local example only. Supply real secrets through an untracked `.env` file or your deployment secret manager, and change defaults before any shared or public deployment. Never bake credentials into images.

## 5. Install dependencies and configure

Run the app's package-manager install command from the repository root, preferably using the lockfile in frozen/CI mode. For example, `pnpm install --frozen-lockfile` or `npm ci`.

For Compose interpolation, copy `.env.example` to `.env` if available and fill required values. Environment can be supplied through `docker run -e`, `docker run --env-file`, Compose `environment:`, Compose `env_file:`, or automatically loaded Compose `.env` files. These mechanisms pass configuration at runtime; do not use Dockerfile `ENV` to embed secrets.

## 6. Build and start

Validate Compose configuration, then build and start services:

```sh
docker compose config --quiet
docker compose up -d --build --pull always
```

If only building an image without Compose:

```sh
docker build -t my-app:local .
docker run --rm -p 3000:3000 --env-file .env my-app:local
```

Change host port `3000` if it is already in use. For services with migrations, run migrations before starting dependent app services, using the project's documented migration command.

## 7. Verify and troubleshoot

```sh
docker compose ps
docker compose logs --tail=100
docker compose exec app <health-or-diagnostic-command>
```

Request the published app URL or health endpoint and confirm the expected HTTP response. Check that the container is running, the app listens on `0.0.0.0` inside the container, and host-to-container port mapping is correct. If a host port is occupied, choose another host port rather than stopping an unrelated container. For a failing service, inspect its logs before diagnosing.

## 8. Common lifecycle commands

```sh
# Follow logs
docker compose logs -f app

# Rebuild and restart after code/config changes
docker compose up -d --build --pull always

# Stop services but retain named volumes/data
docker compose down

# Destructive: also deletes Compose-managed volumes and their persistent data
# Run only when that data is intentionally disposable.
docker compose down --volumes
```

## OpenCite example from this setup

The app in this repository is a pnpm TypeScript workspace with a Next.js web service, a worker, PostgreSQL, and a one-shot migration target. Its Dockerfile builds the web app and Compose coordinates the services. Dependencies were installed using `pnpm install --frozen-lockfile`. The service stack runs with the web UI at `http://localhost:3001` in this environment because another container already uses host port `3000`; the worker health endpoint is `http://localhost:4000/health`. Add provider API keys to the local `.env` before using AI-provider features; keep them out of Git and images.
