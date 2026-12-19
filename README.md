# OpenCite

> **Track how ChatGPT, Perplexity, Gemini, and Claude cite your brand—without paying $300+/mo or hiding how prompts are run.**

OpenCite is an open-source (MIT), self-hostable AI visibility tracker (also called GEO / AEO tracking). It asks the questions your buyers ask, records exactly what each AI engine answered, highlights where you and your competitors were mentioned or cited, and turns the results into shareable, white-label client reports.

Bring your own API keys. Run it on your own server. Read every raw answer yourself.

`Next.js 16` · `PostgreSQL 16` · `TypeScript` (strict) · `Docker Compose` · `MIT`

---

## Why OpenCite?

- **Bring your own keys — you pay providers at cost.** The worker calls OpenAI, Perplexity, Google and Anthropic directly with the keys you already have. No vendor credits, no per-seat pricing, no markup on model calls.
- **Nothing is hidden.** Every raw response is stored and viewable in the dashboard with brand and competitor mentions highlighted. Compare any two runs for a prompt side by side at the word level, see which citations appeared or disappeared, and export every underlying answer to CSV.
- **White-label reports are a first-class feature.** Every report has a clean public URL (`/r/<slug>`) you can send to a client without a login. Set an agency name, logo, website and hide the OpenCite credit with environment variables — no code changes and no enterprise upsell.
- **Self-hosted in one command.** `docker compose up -d` starts Postgres 16, applies migrations, and launches the web app and the background worker.
- **Scheduled and on-demand.** A cron scheduler in the worker runs due prompts daily or weekly; a "Run all prompts" button (and a JSON API) triggers runs whenever you want, with live progress in the UI.

## OpenCite vs. Profound vs. Otterly.AI

| | **OpenCite** | **Profound** | **Otterly.AI** |
| --- | --- | --- | --- |
| **Open Source** | ✅ MIT — read, audit, modify and fork the whole stack | ❌ Closed-source SaaS | ❌ Closed-source SaaS |
| **Self-Hostable** | ✅ Docker Compose (Postgres, web, worker) or plain Node.js | ❌ Vendor-hosted only | ❌ Vendor-hosted only |
| **BYOK** | ✅ Your OpenAI, Perplexity, Google and Anthropic keys | ❌ Vendor-managed; demo-gated enterprise plans | ❌ Vendor-managed, credit-metered plans |
| **White-Label Links** | ✅ Built in — env-configured agency branding on public `/r/<slug>` links, plus CSV export | ⚠️ Not a self-serve white-label link; agency/enterprise arrangements by quote | ⚠️ Agency Partner reports with your branding via Google Looker Studio |
| **Pricing** | **Free software.** You pay model providers at cost — typically a few dollars a month for a handful of prompts | Enterprise custom pricing only; Starter/Growth plans ($399–$499/mo) were retired in Sept 2026 | €29 / €189 / €489 per month (Lite / Standard / Premium; 16 / 120 / 403 prompts; excl. tax) |

<sub>Competitor details are from their public pricing pages as of December 2026 and can change — check with each vendor before making a buying decision. OpenCite is not affiliated with Profound or Otterly.AI.</sub>

## Quickstart (Docker Compose)

**Prerequisites:** Docker with the Compose plugin, and at least one AI provider API key (OpenAI, Perplexity, Google or Anthropic).

```bash
git clone https://github.com/Codingvibes8/Opencite.git
cd Opencite

cp .env.example .env
# Open .env and add at least one engine key, e.g.:
#   OPENAI_API_KEY=sk-...
# (that single key enables ChatGPT answers *and* mention extraction)

docker compose up -d
```

Open **http://localhost:3000**. To explore with 14 days of realistic demo data (5 prompts × 4 engines, 280 answers, plus a sample client report):

```bash
docker compose exec web pnpm db:seed
```

> `db:seed` **resets** the database (it clears OpenCite tables and reloads the demo brand, Northstar Studio). Run it on a fresh instance only — skip it if you want to start with an empty workspace and add your own brand.

Then open:

- **Dashboard:** http://localhost:3000
- **Demo public report:** http://localhost:3000/r/northstar-studio-ai-visibility
- **Worker health:** http://localhost:4000/health

What `docker compose up -d` starts:

| Service | Image / target | What it does |
| --- | --- | --- |
| `postgres` | `postgres:16-alpine` | Database, persisted in the `pgdata` volume (published on `127.0.0.1:5432`). |
| `migrate` | Dockerfile `migrate` | Runs `pnpm db:migrate` once, then exits. `web` and `worker` wait for it to finish. |
| `web` | Dockerfile `web` | Next.js dashboard, API routes and public reports on `:3000`. |
| `worker` | Dockerfile `worker` | Cron scheduler + engine/extraction pipeline on `:4000` (`127.0.0.1` only). |

> **No keys yet?** The stack still boots. Triggering a run marks engines without keys as **skipped** (never billed) so you can verify the plumbing before adding keys.

## Local development

**Prerequisites:** Node.js 22+ (24 recommended), `pnpm` 10.28+, and PostgreSQL 16 (local install or `docker compose up -d postgres`).

```bash
cp .env.example .env          # set DATABASE_URL + at least one engine key
pnpm install
pnpm db:migrate               # create tables
pnpm db:seed                  # optional demo workspace + sample report
pnpm dev                      # web on :3000 and worker on :4000 (Turborepo)
```

Prefer separate terminals? `pnpm --filter @opencite/web dev` and `pnpm --filter @opencite/worker dev`.

`.env` lives at the repository root and is loaded by the web app, the worker, and the database scripts automatically.

## What you get

### Overview dashboard (`/`)

- **KPI cards** for the last 7 days with deltas against the prior 7 days and 14-day sparklines: **Share of Voice %**, **Average Rank**, **Total Citations**, **Positive Sentiment %**.
- **Share-of-voice line chart** for the last 14 days with tracked brands overlaid and toggleable legend.
- **Citation sources table** grouped by domain and classified as owned / directory / community / editorial, with top URL and share of citations.
- **Share of voice by brand** leaderboard and **per-engine breakdown** (mention rate, average rank, sentiment).
- **"Run all prompts"** button with a live progress toast that polls the worker and refreshes the data when the run finishes.

### Prompt library (`/prompts`)

- Create, edit and delete tracked prompts.
- Tag each prompt with an **intent** (transactional, comparison, informational), choose its **target engines** (ChatGPT, Perplexity, Gemini, Claude) and set a **cadence** (daily or weekly).
- Trigger a single prompt immediately from its row and watch its engines run live.

### Runs & diff (`/runs`)

- Browse the latest stored answer for every engine on a prompt.
- Brand mentions, competitor mentions and cited URLs are highlighted directly in the response text; mention rank, sentiment and the extracted snippet appear above each answer.
- **Compare runs** shows the previous and latest answer side by side with a word-level diff (additions in green, removals in red), change chips (mention gained/lost, rank and sentiment shifts, sources added/dropped) and a citation diff.

### Client reports (`/reports` and `/r/[slug]`)

- Public, login-free report pages with a title, KPI band, share-of-voice composition bar, 14-day trend chart, competitive leaderboard, top citation sources and the markdown insights stored with the report.
- **White-label** with your agency name, logo and website; optionally hide the OpenCite credit.
- **CSV export** at `/r/<slug>/export` — one row per engine answer with mention status, rank, sentiment, competitors, cited URLs, the exact brand snippet, latency and token cost.

## How a run works

```
cron tick (worker) ─┐
dashboard button ───┼─▶ POST /run on worker ─▶ planner ─▶ engine calls (BYOK, concurrent)
API / curl ─────────┘                          (all | due | selected)        │
                                                                             ▼
                     Postgres ◀─ mentions + run rows ◀─ extractor (LLM) ◀─ raw answers
```

1. **Plan.** `all` targets every engine on every prompt; `selected` restricts to given prompt ids; `due` only picks (prompt, engine) pairs whose cadence window has elapsed.
2. **Query.** Each target calls its provider with your key and stores the raw answer, citations, latency and estimated token cost.
3. **Extract.** A structured extraction call identifies whether your brand was mentioned, its rank position, sentiment, competitor mentions and cited URLs. Engine-reported citations and extracted URLs are merged.
4. **Persist.** The run, its mentions and the brand snippet are written in one transaction; the dashboard polls job progress until it completes.

| Target status | Meaning |
| --- | --- |
| `ok` | Answer stored and mentions extracted. |
| `partial` | Answer stored, but extraction failed or no extraction key was configured — the raw answer is never lost. |
| `skipped` | The engine has no API key in the worker environment (nothing was spent). |
| `failed` | The provider call failed; the error is recorded on the job. |

**Cadence rules (`due` mode):** a `daily` prompt runs once per UTC day; a `weekly` prompt runs once every 7 days. The worker executes one job at a time so it never double-spends credits; a second trigger attaches to the active job instead of starting a parallel run.

## Bring your own keys (BYOK)

| Engine | Environment variable | Notes |
| --- | --- | --- |
| ChatGPT | `OPENAI_API_KEY` | Also the default mention-extraction provider. |
| Perplexity | `PERPLEXITY_API_KEY` | |
| Gemini | `GOOGLE_GENERATIVE_AI_API_KEY` | `GEMINI_API_KEY` is accepted as a fallback. Also a supported extractor. |
| Claude | `ANTHROPIC_API_KEY` | |

- **Extraction:** the worker uses `EXTRACTOR_PROVIDER` (`openai` or `gemini`) when set; otherwise it picks OpenAI if `OPENAI_API_KEY` exists, then Gemini. Override the model with `EXTRACTOR_MODEL`.
- **Partial setups are fine:** one OpenAI key is enough for ChatGPT answers, Gemini answers (extraction only uses OpenAI), Perplexity answers and Claude answers — any engine without a key is simply skipped.
- **No extraction key at all:** prompts still run and answers are stored, but they are marked `partial` and have no parsed mentions until you add a key.

## White-label client reports

Set these in `.env` (they are read on the server at request time; restart `web` after changing them):

| Variable | Effect |
| --- | --- |
| `NEXT_PUBLIC_AGENCY_NAME` | Your agency wordmark in the report header and footer. |
| `NEXT_PUBLIC_AGENCY_LOGO_URL` | Square logo URL shown beside the wordmark. |
| `NEXT_PUBLIC_AGENCY_WEBSITE` | Links the wordmark back to your site (http/https URLs only). |
| `NEXT_PUBLIC_HIDE_OPENCITE_BRANDING` | `true` hides the "Powered by OpenCite" credit. |

Example:

```bash
NEXT_PUBLIC_AGENCY_NAME="Fieldnote SEO"
NEXT_PUBLIC_AGENCY_LOGO_URL="https://fieldnote.example/logo.png"
NEXT_PUBLIC_AGENCY_WEBSITE="https://fieldnote.example"
NEXT_PUBLIC_HIDE_OPENCITE_BRANDING=true
```

The report's insights text comes from the snapshot stored in `reports.summary_markdown`; its KPI band, trend chart, leaderboard, sources and CSV are computed from the stored runs inside the 14-day window ending on the report's creation date. Report pages send `robots: noindex` and are reachable by anyone with the link.

## Configuration reference

Everything lives in `.env` — see [`.env.example`](.env.example) for annotated defaults.

| Group | Variables | Required? |
| --- | --- | --- |
| Database | `DATABASE_URL`; compose also uses `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, `POSTGRES_HOST_PORT`; `WEB_PORT`, `WORKER_HOST_PORT` | **Yes** (`DATABASE_URL`) |
| BYOK engines | `OPENAI_API_KEY`, `PERPLEXITY_API_KEY`, `GOOGLE_GENERATIVE_AI_API_KEY` (`GEMINI_API_KEY`), `ANTHROPIC_API_KEY` | **At least one** |
| Extraction | `EXTRACTOR_PROVIDER`, `EXTRACTOR_MODEL` (keys are shared with the engines above) | Optional |
| Worker | `WORKER_PORT` (4000), `WORKER_HOST`, `RUN_CONCURRENCY` (3), `RUN_CRON_ENABLED` (true), `RUN_CRON_SCHEDULE` (`0 8 * * *`), `RUN_CRON_TIMEZONE` (`UTC`), `RUN_ON_STARTUP` (false) | Optional |
| Web → worker | `WORKER_URL` (`http://127.0.0.1:4000`; compose sets `http://worker:4000`), `WORKER_TRIGGER_TOKEN` | Optional |
| White-label | `NEXT_PUBLIC_AGENCY_NAME`, `NEXT_PUBLIC_AGENCY_LOGO_URL`, `NEXT_PUBLIC_AGENCY_WEBSITE`, `NEXT_PUBLIC_HIDE_OPENCITE_BRANDING` | Optional |
| OpenCite Cloud (future hosted offering) | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Not used by the self-hosted stack |

## API

### Web app (used by the dashboard)

| Route | Method | Description |
| --- | --- | --- |
| `/api/prompts` | `GET` | List prompts for the active brand. |
| `/api/prompts` | `POST` | Create a prompt: `{ queryText, intent, engines, schedule? }`. |
| `/api/prompts/:id` | `PATCH` | Update any of `queryText`, `intent`, `engines`, `schedule`. |
| `/api/prompts/:id` | `DELETE` | Delete a prompt and its stored runs (cascade). |
| `/api/runs/trigger` | `POST` | Start a run. Body `{}` runs all prompts; `{ "promptIds": ["<uuid>"] }` runs selected prompts and their target engines. Returns `{ job, attached }`. |
| `/api/runs/trigger?jobId=<id>` | `GET` | Poll a worker job's progress and results. |
| `/r/:slug/export` | `GET` | Download the report's underlying answers as CSV (UTF-8 with BOM). |

```bash
# Trigger all prompts and watch the job
curl -s -X POST http://localhost:3000/api/runs/trigger \
  -H 'Content-Type: application/json' -d '{}'
curl -s "http://localhost:3000/api/runs/trigger?jobId=<job-id>"
```

If the worker is unreachable, the trigger route returns `503` with `{ "error": "...", "code": "worker_unreachable" }` and a hint to start it.

### Worker (internal HTTP server, default port 4000)

| Route | Method | Description |
| --- | --- | --- |
| `/health` | `GET` | Which engines and extractor keys are configured, cron settings, active job. No auth required. |
| `/run` | `POST` | Start a run: `{ mode?: "all" \| "due" \| "selected", promptIds?, brandId? }`. Returns `202` with the job, or `409` with the already-running job. |
| `/jobs/:id` | `GET` | Job snapshot: status, progress counters, current targets, per-target results. |
| `/jobs` | `GET` | Recent jobs kept in memory. |

When `WORKER_TRIGGER_TOKEN` is set, `/run` and `/jobs*` require `x-worker-token: <token>` (or `Authorization: Bearer <token>`). Keep the worker on a private network; in Docker Compose it is only published on `127.0.0.1`.

## Project structure

```
opencite/
├─ apps/
│  ├─ web/                 Next.js 16 dashboard, API routes, public reports
│  │  └─ src/
│  │     ├─ app/           (dashboard) pages, /api routes, /r/[slug] report + CSV export
│  │     ├─ components/    overview, prompts, runs, report, shell, ui
│  │     └─ lib/           metrics, highlighting, diff, CSV, queries, validation
│  └─ worker/              node-cron scheduler + run pipeline HTTP server
│     └─ src/              planner, run-job, job-manager, server, scheduler, tests
├─ packages/
│  ├─ db/                  Drizzle schema, migrations (drizzle/), demo seed
│  ├─ engines/             ChatGPT, Perplexity, Gemini, Claude adapters + citation normalization
│  └─ extractor/           LLM mention/rank/sentiment extraction
├─ Dockerfile              migrate / web / worker targets
├─ docker-compose.yml      postgres + migrate + web + worker
└─ .env.example            annotated configuration
```

## Scripts

| Command | What it does |
| --- | --- |
| `pnpm dev` | Start web (`:3000`) and worker (`:4000`) in watch mode. |
| `pnpm build` | Production build of the web app. |
| `pnpm typecheck` | Strict TypeScript checks across all packages. |
| `pnpm test` | Unit/integration tests (metrics, diff, highlighting, CSV, PGlite-backed DB + worker pipeline). |
| `pnpm db:migrate` | Apply SQL migrations from `packages/db/drizzle`. |
| `pnpm db:seed` | Reset the database and load the demo workspace: Northstar Studio, 280 answers, sample report. |
| `pnpm db:generate` | Generate a new Drizzle migration after schema edits. |
| `pnpm db:push` | Push the schema directly (prototyping). |
| `pnpm format` | Format with Prettier. |

## Good to know

- **Single-workspace model:** the open-source dashboard manages the first brand in the database (the seeded demo brand or the first brand you insert). Reports are looked up by their globally unique slug, so they are safe to share publicly.
- **No login in the OSS dashboard:** run it on your own network or put it behind your SSO / reverse proxy before exposing it to the internet. The public `/r/[slug]` report route intentionally needs no session.
- **Model output is untrusted:** raw responses are rendered as plain text with highlighting, never as HTML.
- **Not affiliated** with OpenAI, Perplexity, Google, Anthropic, Profound or Otterly.AI. Product names are trademarks of their respective owners.

## Contributing

Issues and pull requests are welcome. Before opening a PR:

```bash
pnpm typecheck && pnpm test && pnpm build
```

## License

[MIT](LICENSE) © OpenCite contributors
