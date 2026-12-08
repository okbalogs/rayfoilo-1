# RAYFOLIO backend (Supabase)

Everything the website and Android app need from a server runs on [Supabase](https://supabase.com):

| Piece | What it does | Where |
| --- | --- | --- |
| **Auth** | Sign-up with email confirmation, log-in, password change and reset | Supabase Auth (`config.jsonc` → `auth`) |
| **Database** | Profiles, the synced vault (accounts, wallets, transactions), subscriptions, payments, AI usage | `supabase/migrations/` |
| **Row Level Security** | Each user reads only their own rows; writes go through checked RPCs | same migration |
| **`api` Edge Function** | Profile + plan, Grok AI (planner and coach), Paystack billing and webhook, exchange rates, account deletion | `supabase/functions/api/` (Deno + Hono) |

Bank alerts detected on the phone never leave it. Only accounts and the active account are synced.

## Layout

```
supabase/
  config.jsonc                  local stack + auth settings, function config
  migrations/20261205120000_init.sql
  tests/database.sql            RLS / RPC assertions (psql, rolled back)
  functions/api/
    index.ts                    entry: Deno.serve(app.fetch)
    app.ts                      Hono app, CORS, error shape, routes under /api
    env.ts                      environment (zod)
    store.ts                    data access interface
    supabase_store.ts           ...its Supabase implementation (service role)
    lib/                        auth middleware, errors, validation, crypto
    routes/                     me, ai, billing, fx
    services/                   grok, planner, coach, paystack, billing, entitlements, plans
    test/                       Deno tests on an in-memory store
```

## Data model

- **`profiles`**: name and phone; created by a trigger from sign-up metadata. Users can update only `first_name`, `last_name`, `phone`.
- **`vaults`**: one JSON document per user with a `version`. The app writes it with `rpc('save_vault', { base_version, new_data })`, a compare-and-swap: a stale version returns the server copy instead of overwriting another device's changes. Capped at 2 MB and 50 accounts.
- **`subscriptions`, `payments`, `webhook_events`, `ai_usage`**: server-only. RLS is on with no policies, so only the Edge Function (service role) can touch them.

## API (Edge Function `api`)

Base URL: `https://<project-ref>.supabase.co/functions/v1/api`. Signed-in routes take `Authorization: Bearer <access token>`.

| Route | |
| --- | --- |
| `GET /health` | liveness |
| `GET /v1/me` · `PATCH /v1/me` | profile and current plan · update name/phone |
| `DELETE /v1/me` | `{ password }`: cancels any Paystack subscription, then deletes the user (data cascades) |
| `POST /v1/ai/plan` | Grok allocation plan for onboarding (daily limit per user) |
| `POST /v1/ai/coach` | Grok money coach chat (daily limit by plan) |
| `GET /v1/billing/plans` | prices |
| `POST /v1/billing/checkout` | `{ tier, callbackUrl? }` → Paystack checkout URL |
| `POST /v1/billing/verify` | `{ reference }` after Paystack redirects back |
| `POST /v1/billing/cancel` · `GET /v1/billing/manage` | stop renewal · Paystack card management link |
| `POST /v1/billing/webhook` | Paystack events (signature checked with HMAC-SHA512) |
| `GET /v1/fx` | USD exchange rates (cached) |

The function has `verify_jwt = false` so the Paystack webhook and public routes can reach it. Every signed-in route checks the token itself.

## Security

See [`../SECURITY.md`](../SECURITY.md): RLS, rate limits (`rate_limits` table, `lib/ratelimit.ts`), password rules, webhook signatures and headers.

## Run it locally

Needs the [Supabase CLI](https://supabase.com/docs/guides/local-development) and Docker.

```bash
cd backend
supabase start                       # Postgres, Auth, Studio, Inbucket (emails) on :54321–54324
supabase functions serve api --env-file supabase/functions/.env
```

`supabase start` prints the API URL and the publishable (anon) key. Put them in `web/.env.local` (see `web/.env.example`). Confirmation and reset emails show up in Inbucket at http://127.0.0.1:54324.

`supabase/functions/.env` is ignored by git. Example contents:

```
XAI_API_KEY=xai-...
PAYSTACK_SECRET_KEY=sk_test_...
APP_URL=http://localhost:3000
```

Without `XAI_API_KEY` the AI routes answer `503` and the app falls back to its offline planner and coach. Without `PAYSTACK_SECRET_KEY` billing routes answer `503`.

## Tests

```bash
cd supabase/functions/api && deno task check && deno task test     # function, no services needed
supabase db start && psql "postgresql://postgres:postgres@127.0.0.1:54322/postgres" -v ON_ERROR_STOP=1 -f supabase/tests/database.sql
```

CI (`.github/workflows/supabase.yml`) runs both on every push touching `backend/`.

## Deploy (from GitHub, no local setup)

`.github/workflows/supabase-deploy.yml` does the whole deploy on GitHub: migrations, function secrets, the `api` function and Auth's redirect URLs.

1. Create a project at https://supabase.com/dashboard (note the database password).
2. In the GitHub repo, open **Settings → Secrets and variables → Actions** and add:

   | Name | Kind | Value |
   | --- | --- | --- |
   | `SUPABASE_ACCESS_TOKEN` | secret | https://supabase.com/dashboard/account/tokens → Generate new token |
   | `SUPABASE_DB_PASSWORD` | secret | the database password from step 1 |
   | `XAI_API_KEY` | secret | AI key: xAI Grok (`xai-…`, https://console.x.ai) or Groq (`gsk_…`, https://console.groq.com). The backend picks the service from the key. Optional: AI falls back offline |
   | `PAYSTACK_SECRET_KEY` | secret | Paystack → Settings → API Keys (optional) |
   | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | secrets | Google sign-in (optional, see below) |
   | `SUPABASE_PROJECT_REF` | variable | the `<ref>` in `https://<ref>.supabase.co` |
   | `SITE_URL` | variable | where the website is hosted, e.g. `https://rayfolio.example` |

3. Run **Actions → Deploy Supabase backend → Run workflow** (or push a change under `backend/supabase`). The run summary shows:
   - the Paystack webhook URL to paste into Paystack → Settings → API Keys & Webhooks,
   - the `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` values to add as repository variables for the website and APK builds.
4. Re-run **Web & Android** so the APK is built against your project.

Optional function secrets you can add later with the CLI or the dashboard (Edge Functions → Secrets): `XAI_MODEL` (default `grok-4-1-fast-non-reasoning`), `CORS_ORIGINS`, `PAYSTACK_PLAN_SENIOR` / `_MANAGER` / `_PARTNER` (otherwise plans named "RAYFOLIO Senior/Manager/Partner" are found or created). Keep **Confirm email** on and set up custom SMTP (Authentication → Emails) before real traffic: Supabase's built-in mailer sends only a few emails an hour.

### Google sign-in

1. In [Google Cloud Console](https://console.cloud.google.com/apis/credentials), configure the OAuth consent screen, then **Create credentials → OAuth client ID → Web application**.
2. Under **Authorised redirect URIs** add `https://<ref>.supabase.co/auth/v1/callback`.
3. Save the client ID and secret as the `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` repository secrets and run the deploy workflow. It switches Google on in Supabase Auth.

The "Continue with Google" button appears on the sign-in and sign-up pages once Google is on. In the Android app, Google opens in the browser and returns to the app through `com.rayfolio.app://login-callback` (already allowed as a redirect URL by the workflow).

### Deploy from a terminal instead

```bash
cd backend
supabase link --project-ref <ref>
supabase db push --remote
supabase secrets set XAI_API_KEY=... PAYSTACK_SECRET_KEY=... APP_URL=https://your-site.example
supabase functions deploy api --use-api
```

Then set Site URL and the redirect URLs `<site>/signin` and `<site>/reset-password` in Authentication → URL Configuration.

## Emails (Resend)

Supabase's built-in mailer only delivers to your Supabase team's own addresses, 2 an hour, so
sign-up confirmations and password resets go through [Resend](https://resend.com) instead.
The deploy workflow sets it up, along with the branded templates in `templates/`:

1. In Resend, add your domain under **Domains** and add the DNS records it shows at your domain
   registrar; wait until it says *Verified*.
2. Create an API key (**Sending access** is enough).
3. In GitHub → Settings → Secrets and variables → Actions add:
   - secret `RESEND_API_KEY`
   - variable `EMAIL_FROM`, e.g. `no-reply@yourdomain.com` (must be on the verified domain)
   - optional variable `EMAIL_FROM_NAME` (default `RAYFOLIO`)
4. Push any change under `backend/supabase/` (or re-run the deploy) and check the
   "Email sending" step.

Without a verified domain Resend only delivers to your own Resend account email.

## Plans

| Tier | Price / month | AI plans / day | Coach messages / day |
| --- | --- | --- | --- |
| Junior | free | 10 | 20 |
| Senior | ₦3,000 | 30 | 200 |
| Manager | ₦5,000 | 60 | 500 |
| Partner | ₦10,000 | 100 | 1,000 |

Limits live in `services/plans.ts`. A failed renewal keeps the paid tier for a 3-day grace period.

### Allocation limit

The combined balance of active wallets across all of a member's profiles, in NGN, is capped per plan: Junior ₦500,000, Senior ₦10,000,000, Manager ₦100,000,000, Partner unlimited. The Main Wallet and archived wallets don't count. The app stops funding at the limit, and `save_vault` checks it again on the server (migration `20261207180000_allocation_limit.sql`):

- a save that **adds** to active wallets beyond the limit (5% margin for exchange-rate differences) is refused with `reason: "allocation_limit"` and the saved copy. The app then keeps all its changes and undoes only the unsaved wallet funding that went over, newest first, putting it back in the Main Wallet (`undoExcessFunding` in `web/src/lib/limits.ts`); if that isn't enough, it restores the saved copy;
- a save that doesn't add (spending, moving, archiving) is always kept, so going over after a downgrade loses nothing;
- the first upload of data made before sign-in is kept whatever it holds;
- other currencies are converted with `public.fx_rates`, which the `/v1/fx` endpoint refreshes from live rates.

The caps are also in `allocation_cap()` in that migration and in `web/src/lib/plans.ts`; change all three together.
