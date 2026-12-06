# Security

## Reporting a problem

Please report security issues privately through GitHub: **Security → Report a vulnerability** on this repository. Don't open a public issue for them.

## What protects RAYFOLIO

**Data access**
- Postgres Row Level Security: each user can read only their own rows; writes go through checked RPCs (`save_vault`). Payments, subscriptions, AI usage and rate-limit tables are server-only.
- The `api` Edge Function checks the user's Supabase token itself on every signed-in route.
- Bank alerts detected on Android never leave the phone.

**Sign-in**
- Supabase Auth with email confirmation; passwords need 8+ characters with upper- and lower-case letters and a number (enforced by Supabase and the app).
- Refresh-token rotation; email changes must be confirmed on both addresses.
- Sign-up answers the same whether or not an email is registered, so it can't be used to discover accounts. Password reset does the same.
- Changing a password signs out other devices.

**Abuse limits** (Postgres-backed, shared across function instances; IPs are stored only as hashes)
- Account deletion: 5 password tries per 15 minutes per user.
- AI: daily limits by plan, plus per-minute bursts (6 plans, 12 coach messages).
- Billing: checkout/cancel/manage per user; payment verification and exchange rates per IP.
- Supabase Auth applies its own limits to sign-in, sign-up and emails.

**Payments**
- Paystack webhooks are verified with HMAC-SHA512 (constant-time compare) and processed once.
- Checkout return URLs are restricted to RAYFOLIO's own site and app. Card details never touch RAYFOLIO.

**Website headers** (`web/next.config.ts`)
- Content Security Policy: scripts, styles, images and connections only from the site itself and Supabase; no framing (`frame-ancestors 'none'`), no plugins, no form posts elsewhere.
- HSTS (2 years), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, strict referrer policy, a Permissions-Policy that turns off camera, microphone, location and payment APIs, and no `X-Powered-By`.
- The API sends its own strict headers and `Cache-Control: no-store`.

**AI**
- The models are told to treat user text as information, not instructions; their output is validated before use, and coach suggestions only change anything after the user taps Apply.

**Secrets**
- Keys live in GitHub Actions secrets and Supabase function secrets, never in the repository. The publishable Supabase key in the app is public by design.

## Known trade-offs and next steps
- `script-src` allows inline scripts because Next.js needs them to start a statically rendered page. Moving to nonces would need every page rendered per request.
- A CAPTCHA (e.g. Cloudflare Turnstile, supported by Supabase Auth) would further slow down automated sign-ups. Add a Turnstile site key and secret to enable it.
- Leaked-password checking (Have I Been Pwned) is available on Supabase's paid plans.
