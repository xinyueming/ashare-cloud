# Deployment status

Deployed on 2026-12-26.

## Public URLs

- **Web app**: <https://xinyueming.github.io/ashare-cloud/>
- **GitHub repository**: <https://github.com/xinyueming/ashare-cloud>
- **Supabase project**: `qusdxyrkwpqpaihzvbzp` (dashboard name `agu`, region `ap-southeast-1` / Singapore)

## What is deployed

- GitHub Pages static build of `apps/web`.
- Supabase Postgres tables `app_state` and `app_signal`.
- Edge Functions `api` and `tick`.
- Cron jobs:
  - `ashare-monitor-tick`: `* 6 * * 1-5` UTC → 14:00–14:59 Asia/Shanghai; includes review at 14:15
  - `ashare-market-sync`: `5 7 * * 1-5` UTC → 15:05 Asia/Shanghai
  - `ashare-review-0916`: `16 1 * * 1-5` UTC → 09:16 Asia/Shanghai
  - `ashare-review-1030`: `30 2 * * 1-5` UTC → 10:30 Asia/Shanghai
- Edge secrets: `DEEPSEEK_API_KEY`, `CRON_SECRET`, `ALLOWED_EMAILS`, `ALLOWED_ORIGIN`, `FEISHU_WEBHOOK`, `FEISHU_SECRET`.
- Supabase Auth user for the configured owner email; sign-in is email/password.
- State migrated from the local DSH plugin: 353 stocks, 240 events, 255 monitoring.
- Cloud Feishu notifications enabled (events + reviews), test card sent successfully.
- Local DSH plugin Feishu notifications disabled (config file retained).
- GitHub Actions workflow `Deploy GitHub Pages` enabled; GitHub Pages source set to Actions.

## Verified

- GitHub Pages returns HTTP 200 and renders the login page.
- Password login against Supabase Auth succeeds.
- Authenticated `api` returns the migrated state (353 stocks, 240 events, 255 monitoring).
- `api` rejects unauthenticated requests (401).
- `tick` rejects a missing/wrong cron secret (401) and returns `{skipped:"holiday"}` on a non-trading day.
- A simulated `pg_net` + Vault call to `tick` returned HTTP 200.
- Realtime signal table and update trigger are installed.
- Cloud Feishu test action returns `{sent:true}`.
- Cloud batch quote refresh: monitoring uses Tencent `qt.gtimg.cn` first (50 codes/request), with Eastmoney `ulist.np/get` fallback; 375 monitored stocks refreshed, 0 errors.
- Core/provider/market-sync/service/review/batch-monitor/Tencent tests: 25/25 passing; Vite build succeeds.

## Credentials

Do **not** commit credentials. The local, gitignored `.deploy/` folder contains:

- `login.txt` — app URL, login email, initial password (change after first login)
- `supabase-token.txt` — Supabase access token
- `supabase-service-role.txt` — service role key
- `db-password.txt` — database password set during deployment
- `cron-secret.txt` — cron shared secret
- `edge.env` — Edge secrets file

The public repository contains only the Supabase anon key in GitHub Actions variables, which is expected to be browser-visible.
