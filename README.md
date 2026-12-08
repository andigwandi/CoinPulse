# CoinPulse — ZebPay + AI Market Intelligence

![CI](https://github.com/andigwandi/CoinPulse/actions/workflows/ci.yml/badge.svg)

Personal dashboard (Next.js App Router, TypeScript, Tailwind, Recharts, TanStack Query, CCXT, OpenAI) for a ZebPay spot account:

- **Portfolio** – INR + crypto balances, value in INR/USDT, average buy (running-cost basis from your trade history), unrealised and 24h P&L, privacy blur toggle.
- **Crowd flow monitor** – per-pair taker buy/sell ratio over 5m / 15m / 1h, order-book imbalance, bid/ask walls, whale-trade alerts, volume-spike leaderboard, RSI/EMA, price and depth charts.
- **AI co-pilot** – `/api/analyze` sends locally computed context to OpenAI with Structured Outputs (JSON schema) → sentiment + confidence, flow interpretation, entry/TP/SL with risk-reward. Plus an “Ask AI” chat drawer. **Insights only; nothing is ever executed.**
- **Demo mode** – header toggle (default ON) runs the whole UI on deterministic simulated data, no keys needed.

API keys stay on the server: the browser only talks to `app/api/*` route handlers. The app is protected by **Clerk** sign-in — every page and API route requires an authenticated session. This is a **multi-tenant** app: each signed-in user brings their own ZebPay and OpenAI keys via `/settings`; one person's credentials, portfolio, and history are never visible to another user.

## Quick start

```bash
npm install
cp .env.example .env.local   # add your Clerk keys below; demo mode works without ZebPay/OpenAI keys
npm run dev                  # http://localhost:3000 (bound to localhost only)
```

Create a free app at <https://dashboard.clerk.com>, copy its **Publishable key** and **Secret key** into `.env.local`, then open the app — you'll be redirected to `/sign-in`. Once signed in, explore with **Demo data** on, add your own ZebPay/OpenAI keys in `/settings`, press **Test connection**, and switch Demo data off.

## Configuration

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | Clerk authentication keys (required — see [dashboard.clerk.com](https://dashboard.clerk.com)) |
| `ADMIN_EMAILS` | Comma-separated Clerk account emails allowed to view `/admin` (usage dashboard) |
| `OPENAI_MODEL` | Default model if a user hasn't picked one: `gpt-4o-mini` (default), `gpt-4o`, `gpt-4.1-mini`, `gpt-4.1` |
| `WATCHLIST` | Default pairs if a user hasn't set one, e.g. `BTC/INR,ETH/INR,SOL/INR,XRP/INR,BTC/USDT,ETH/USDT` |
| `SETTINGS_ENCRYPTION_KEY` | Optional passphrase for encrypting saved secrets. If unset, a random key is generated in `.data/secret.key` (mode 600) |

ZebPay/OpenAI credentials are **per-user only** — there is no instance-wide env fallback for them, so a new sign-up can never inherit another user's (or the operator's) keys. Each user's keys are entered in `/settings`, encrypted with AES-256-GCM, and stored in `.data/monitor.db` (SQLite via Node's built-in `node:sqlite`, Node ≥ 22.5) scoped to their Clerk user id. `.data/` and `.env.local` are git-ignored. The API never returns a full key, only the last 4 characters.

## Creating a read-only ZebPay API key

ZebPay's UI and docs change over time, so follow the current official guide: <https://github.com/zebpay/zebpay-api-references> (API base `https://sapi.zebpay.com`; API management is available from your ZebPay account's API/developer settings).

1. Log in to ZebPay (KYC complete) and open API key management.
2. Create a new key. **Grant only read/view permissions** (balances, trade history). Do **not** enable trading or withdrawal permissions — this app never needs them.
3. If the dashboard asks for an **IP whitelist**, add the public IP of the machine running this app (`curl ifconfig.me`). A home connection's IP can change, so update it when requests start failing with 401/403.
4. Copy the key and secret immediately (the secret is usually shown once) into `/settings`.
5. Press **Test connection** on `/settings`. It checks the public market API and an authenticated balance call separately.

Public market data (tickers, order books, trades, candles) needs no key. If you see a 403 from `sapi.zebpay.com`, the request is being blocked upstream (Cloudflare / region / IP) — try from your whitelisted home network.

## Rate limits & resilience

- CCXT's built-in rate limiter is enabled; all ZebPay calls go through a concurrency limit of 3.
- Retries with exponential backoff + jitter (up to 3) on rate-limit, timeout and 5xx/network errors; 401/403 are not retried.
- Short server-side TTL cache with in-flight de-duplication (tickers/books 4s, trades 5s, candles 60s, trade history 60s) so multiple browser tabs don't multiply upstream traffic. Failures are cached ~3s to avoid hammering.
- The UI polls market data every 8s and portfolio every 10s (paused when the tab is hidden).
- AI analysis results are cached 5 minutes unless you press **Re-analyze**, to control token spend.

## How the metrics are computed

- **Taker buy %** = buy-side quote volume ÷ total over the window, from ZebPay's public trades (side = taker side). ZebPay returns a limited trade history, so the 1h window may be partial (shown in the UI).
- **Whale trade**: trade cost ≥ max(97th percentile, 6× median) of the last hour.
- **Wall**: order-book level ≥ 4× the median level size among the top 40 levels.
- **Book bias**: (bid notional − ask notional) ÷ total, within 1% of mid.
- **Volume spike**: last 5m volume ÷ average 5m volume over the covered window; ≥ 1.8× is flagged.
- **RSI(14) / EMA(20, 50)** from 15-minute candles.
- AI trade setups are sanity-checked server-side (stop < entry < target, near price); risk/reward is recomputed locally rather than trusted from the model.

## Admin module

Set `ADMIN_EMAILS` (comma-separated) to grant one or more Clerk accounts access to `/admin` — a usage dashboard showing total users, how many have ZebPay/OpenAI connected, request volume (24h/7d/30d) and error rate, a daily request chart, top API routes, and a per-user table (joined date, last active, credentials configured, 30-day request count). It never exposes anyone's actual keys or portfolio data — only counts and timestamps from `request_log` and Clerk's user directory. Non-admins get a 404 on `/admin` and a 403 from `/api/admin/*`.

## Testing & CI

Unit/integration tests (Vitest) cover the pure computation logic (`lib/indicators.ts`, `lib/flow.ts`), the encrypted per-user settings store (`lib/config.ts`), the SQLite schema/migration (`lib/db.ts`), request logging, the `/admin` authorization + stats aggregation (`lib/admin.ts`, Clerk mocked), and the shared API route wrapper (`lib/http.ts`, Clerk mocked). Each test file runs against an isolated temp SQLite DB (never `.data/monitor.db`).

```bash
npm test             # run the full suite once
npm run test:watch   # watch mode
npm run test:coverage
npm run typecheck    # tsc --noEmit
npm run lint
```

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs lint, typecheck, tests (with coverage), and a production build on every push/PR to `main`. Two jobs then run in parallel once that succeeds:

- **SonarCloud analysis** — static analysis + code-coverage scan ([`sonar-project.properties`](sonar-project.properties)). Requires a `SONAR_TOKEN` repo secret generated from your SonarCloud project; skipped automatically on forked PRs, which don't have access to the secret.
- **Vercel deploy** — builds and deploys to production using the Vercel CLI, only on direct pushes to `main` (never for PRs). Requires `VERCEL_TOKEN`, `VERCEL_ORG_ID`, and `VERCEL_PROJECT_ID` repo secrets (from `vercel link` / your Vercel account), plus the app's runtime env vars (Clerk keys, `SETTINGS_ENCRYPTION_KEY`, `ADMIN_EMAILS`, etc.) configured directly in the Vercel project's Production environment.

All of these go in Settings → Secrets and variables → Actions.

## Security notes

- The server binds to `localhost` only (loopback, IPv6 `::1`). Don't expose it publicly without reviewing who can sign up: **Clerk** gates every page and API route, but by default anyone can create an account — restrict sign-ups (allowlist/invite-only) in the Clerk dashboard if you share this beyond yourself.
- Use read-only ZebPay keys and an OpenAI project key with a spend limit.
- API routes also reject cross-origin browser requests.
- Error messages are redacted of configured secrets before reaching the client.

## Project layout

```
app/                 pages (/, /settings, /admin) and route handlers (app/api/*)
components/          dashboard widgets + shadcn-style UI primitives (components/ui)
lib/zebpay.ts        CCXT client, backoff, caching, balances/trades (per-user credentials)
lib/flow.ts          flow, whale, wall, indicator computation
lib/ai.ts            OpenAI structured outputs, chat, demo heuristic (per-user key)
lib/mock.ts          deterministic demo market
lib/config.ts,db.ts  per-user encrypted settings + SQLite snapshots/insights/request log
lib/admin.ts         admin allowlist + app-wide usage stats for /admin
tests/               Vitest unit/integration tests for lib/*
```

## Disclaimer

Analytical tooling only — not financial advice. Crypto is highly volatile; AI output can be wrong.
