# RAYFOLIO: Next.js redesign

> **Give Your Money A Job.** Behavioural money discipline for Nigerian earners.

This is a ground-up redesign of `../rayfolio_complete_project` (a single 600 KB HTML file plus a Python server), rebuilt on **Next.js 16 (App Router) + Tailwind CSS v4 + Motion**. The concept, copy, brand colours and logo are kept. The layout, typography, motion and code structure are new.

## Run it

The app uses the Supabase backend in [`../backend`](../backend/README.md) for accounts, sync, AI and payments. Start it first (needs the Supabase CLI and Docker), or point `.env.local` at a hosted project:

```bash
cd ../backend && supabase start && supabase functions serve api
cd ../web && npm install
cp .env.example .env.local   # NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (printed by supabase start)
npm run dev                  # http://localhost:3000
npm run build && npm start
npm test                     # bank-alert parser tests
```

## Accounts, sync and payments

- **Accounts:** Supabase Auth (`src/lib/supabase.ts`, `src/lib/api.ts`). Sign-up sends a confirmation email whose link lands on `/signin` and signs the user in. "Forgot password?" emails a link to `/reset-password`. "Continue with Google" shows once Google is enabled in Supabase; the Android app finishes it through the `com.rayfolio.app://login-callback` deep link. Changing the password in Settings signs out other devices. The session is kept on the device (`rayfolio:auth`).
- **Data:** stays on the device (`localStorage`, key `rayfolio:v3`) so the app works offline. `src/lib/sync.ts` backs it up to the `vaults` table (read under Row Level Security, written with the `save_vault` RPC) and keeps devices in step:
  - It pulls after sign-in and on focus or resume, and pushes changes after a short pause.
  - On a conflict the server copy wins, and the user is told.
  - Bank alerts detected on Android are never uploaded.
- **Signing out:** clears the device.
- **Old local data:** data saved before accounts existed is uploaded on the first sign-in.
- **Plans:** Junior is free. Senior, Manager and Partner are monthly Paystack subscriptions:
  - Pick one at the end of onboarding or in Settings to go to Paystack checkout (`src/lib/billing.ts`).
  - Paystack brings the user back to `/billing`, which confirms the payment.
  - Settings shows renewal status and offers card updates and cancellation.
  - The plan itself always comes from the server.
- **Exchange rates:** come from the `api` Edge Function (`/v1/fx`) when it can be reached.

## AI (Grok)

Onboarding asks for the monthly budget, occupation and, optionally, a few facts ("Pays rent", "Supports family"…) plus free text.

- **Planner:** the API asks Grok for 3–7 wallets with percentages, sub-wallets and a reason for each. The client turns the percentages into amounts that sum exactly to the budget.
- **Extra accounts:** "New account" first asks what the account is for (Personal or Business, and a name). The planner gets that, the occupation, facts and notes saved with the first account, and the user's other accounts and their wallets, so a business account gets business wallets and nothing is duplicated.
- **Coach:** the RF coach (`/app/coach`) sends a compact summary of the active account (score, wallets, goals, spending by category) and gets a reply from Grok. It can also suggest changes from the conversation: create a wallet, move money (between wallets, or to and from the Main Wallet), change a wallet's planned amount, or create a goal. Each suggestion shows as a card with **Apply** / **Dismiss**; nothing changes until the user taps Apply, and `src/lib/coachActions.ts` checks names and balances first.
- **Fallbacks:** if the API or Grok is unavailable, the built-in occupation blueprints and the offline coach answer instead, so nothing dead-ends. Daily limits depend on the plan.

Code: `src/lib/ai.ts` (planner + fallback), `src/lib/coach.ts` (offline coach + snapshot). Prompts and schemas live in `backend/supabase/functions/api/services`.

## Android app (Capacitor)

The same code ships as an Android app. `npm run build:mobile` makes a static export in `out/`. That build turns off Cache Components and leaves out `route.ts` files, since static exports can't run them. Capacitor wraps the export. The app talks to your hosted Supabase project (`NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`). Email links open the website (`NEXT_PUBLIC_SITE_URL`); after confirming, the user logs in in the app.

Requirements: **Node 24+** for the Capacitor CLI, JDK 21, and the Android SDK (Android Studio installs it).

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_... \
  NEXT_PUBLIC_SITE_URL=https://your-site.example npm run cap:sync
npm run cap:open       # opens Android Studio; run on a device or emulator
npm run android:apk    # or build a debug APK from the command line
```

It behaves like an app, not a website:

- **No landing page.** The app build sets `NEXT_PUBLIC_NATIVE=1` (`src/lib/native/platform.ts`). `/` then renders only `AppEntry`, which routes to sign-up, onboarding or the dashboard, and the logo links to `/app`.
- **Splash screen.** The RAYFOLIO glyph on ink, through Android 12's splash API (older versions use `drawable*/splash.png`). `@capacitor/splash-screen` keeps it up until the first screen has rendered (`NativeShell`). `scripts/brand-assets.sh` regenerates the splash and launcher icons from `public/brand/` (needs ImageMagick).
- **Safe areas.** Edge-to-edge, with Capacitor's SystemBars in `css` mode. Headers use `.pt-safe` and bottom bars `.pb-safe`, which read `--sat`/`--sab` (the injected `--safe-area-inset-*` or `env()`).
- **Back button.** It closes the open modal or sheet first (`useBackLayer`), then goes back, and exits from top-level screens. The app also turns off overscroll bounce and text selection outside inputs.

### CI: GitHub Actions

`.github/workflows/web-and-android.yml` runs on pushes and pull requests that touch `web/`:

1. **Web:** `tsc`, ESLint, the parser tests and `next build`.
2. **Android:** static export, `cap sync`, native unit tests (`BankNotificationFilterTest`), then a **debug APK**, uploaded as a workflow artifact (`rayfolio-debug-…`).
3. **Tags `v*`** (e.g. `git tag v1.0.0 && git push --tags`) also build a **release APK** and attach both APKs to a GitHub Release. `versionCode` is the run number; `versionName` is the tag.

Repository settings (Settings → Secrets and variables → Actions), all optional:

| Name | Kind | Purpose |
| --- | --- | --- |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | variables | The Supabase project the APK uses. The key is public by design; RLS protects the data. |
| `SITE_URL` | variable | The deployed website, for email confirmation and reset links. |
| `ANDROID_KEYSTORE_BASE64` | secret | `base64 -w0 upload.jks`. Without it the release APK is unsigned. |
| `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD` | secrets | Keystore credentials |

To create a keystore: `keytool -genkeypair -keystore upload.jks -alias rayfolio -keyalg RSA -keysize 2048 -validity 10000`. Keep it safe; Play Store updates must be signed with the same key.

### Transaction detection

The Android app can pick up transactions from bank and fintech apps automatically:

- `BankNotificationService` (a `NotificationListenerService`) reads posted notifications once the user grants **notification access** (Settings → Transaction detection → Turn on). Bank SMS alerts are covered too, because the Messages app shows them as notifications, so no SMS permission is needed.
- On the phone, a notification is kept only if it has a money amount **and** a transaction word (debit, credit, sent, received…). Everything else is dropped in memory. Chat, social and email apps are never read. Kept alerts wait in a small on-device queue (`AlertStore`).
- The app imports the queue on launch, on resume and live while open. `src/lib/detect.ts` parses each alert: direction, amount, counterparty and balance. It ignores OTPs, failed transfers, payment requests and loan offers. Each result appears in a "Detected from your bank alerts" inbox on Home and Activity.
- Nothing is recorded automatically. The user taps **Pick a wallet**, which opens the spend sheet pre-filled so overspend handling still applies, or **Add to Main Wallet** for money in. They can also dismiss an alert or mute its source.

Limits: Android only (iOS and browsers don't let apps read other apps' notifications or SMS), and only alerts that appear as notifications. Before publishing on Google Play, add a prominent in-app disclosure and a privacy policy covering notification access.

Native code: `android/app/src/main/java/com/rayfolio/app/detect/`. JS bridge: `src/lib/native/detector.ts`.

## What's in it

| Route | Purpose |
| --- | --- |
| `/` | Marketing site: hero, manifesto, 4-step method, feature bento, score explainer, plans, FAQ |
| `/signup`, `/signin` | Account (stage 1 of 6) |
| `/onboarding` | AI (Grok) allocation from budget + occupation (+ optional context) → plan review → validation → plan setup |
| `/app` | Dashboard: balance, discipline score, next step, wallets, spending, activity |
| `/app/wallets` | Fund, spend, move, edit wallets & sub-wallets, "Fund to plan" |
| `/app/transactions` | Filterable ledger with statuses, CSV export |
| `/app/goals` | Goals with contribution frequency (no dates) |
| `/app/income` | Inflow consistency & sources |
| `/app/exchange` | Zero-fee inter-account exchange + 8-currency calculator |
| `/app/insights` | Discipline Score pillars, proactive guidance, anti-gaming rules |
| `/app/coach` | RF coach: Grok, with an offline fallback |
| `/app/settings` | Profile, accounts, transaction detection, Paystack subscription, password, sign out, delete account |
| `/billing` | Paystack return page: confirms the payment |
| `/new-account` | Add another account (any currency) / recalibrate with AI |

Rules from the original spec that are kept:

- **Date-free:** transactions carry a status, goals a contribution frequency.
- **Planned vs actual:** approving a plan never inflates cash; balances only move on deposit, fund, move or spend.
- **Multi-account isolation:** each account has its own currency, wallets and balances.
- **Overspend without guilt:** reallocate (trade-off), log an exception, or adjust the plan.
- **Non-wealth score:** the 0–100 score is built from behavioural ratios, so it can't be bought or gamed.

## Code map

```
src/
  app/                 routes (see table above)
  components/
    landing/           Nav, Hero, Sections (marketing site)
    app/               Shell (sidebar, top bar, phone tab bar), Actions (money sheets), Detection, bits
    Onboarding.tsx     the AI allocation flow
    AuthShell.tsx      split-screen auth layout
    AppEntry.tsx       the Android app's start screen (no marketing page)
    NativeShell.tsx    splash, back button, native-only behaviour
    ui.tsx             design-system primitives (IconTile, ScoreRing, Card, Modal…)
  lib/
    store.tsx          state + actions, persisted to localStorage
    supabase.ts        Supabase client
    api.ts             auth, vault sync and the `api` Edge Function (../backend)
    sync.ts            cloud sync of accounts between devices
    billing.ts         Paystack checkout
    allocation.ts      occupation blueprints, plan generation & validation
    ai.ts              AI planner client with offline fallback
    detect.ts          bank-alert parser (+ detect.test.ts)
    native/detector.ts bridge to the Android TransactionDetector plugin
    score.ts           Financial Discipline Score pillars
    coach.ts           offline coach + the snapshot sent to Grok
    currency.ts, plans.ts, types.ts
android/               Capacitor Android project (detect/ holds the notification listener + plugin)
```

## Design direction

Brand tokens come straight from the original `rayfolio-theme.css` (deep green `#072B24`/`#041814`, mint `#00E599`, teal `#00A3A6`, mint-white `#F4FBF7`) and live in `src/app/globals.css`. The logo is the original artwork, cut out to a transparent mark and glyph in `public/brand/`.

The first pass followed Awwwards-style tropes (glow, grain, serif-italic accents, mono labels) and read as generic and AI-made, so the design was rebuilt around how real consumer-finance products present themselves. Awwwards itself could not be reached from the build environment, so the references are the live sites of Wise, PiggyVest, Ramp, Mercury and Cowrywise:

- **Flat, full-bleed brand colour.** Mint is used as a surface (hero, balance card, selected states), not as a glow. No gradients, blur blobs or noise.
- **Heavy condensed display type.** Archivo at 68% width, weight 900, uppercase, for the few big statements. Everything else is plain Geist.
- **The product as the hero.** The landing hero is a working allocation calculator, as on Wise's transfer widget and PiggyVest's savings calculator.
- **Real icons, not emoji.** Wallets and goals use lucide icons on flat colour tiles, keyed by name (`food`, `bus`, `shield`...).
- **Plain-language copy.** Short labels, no numbered micro-labels or marketing jargon.

### Phones first

- The app uses a bottom tab bar (Home, Wallets, a central **+** action sheet, Activity, More) with safe-area padding, plus a compact top bar. A light sidebar appears from `lg`.
- Every modal is a bottom sheet with a drag handle and a sticky header. Its content scrolls inside the sheet.
- Onboarding pins its main button to the bottom of the screen on phones.
- Stat tiles sit two per row on phones; filter rows and page actions scroll sideways instead of wrapping.
- Inputs are 16px or larger on touch devices, so iOS does not zoom.
- Each page was checked at 390px and 1440px for horizontal overflow and console errors.

`prefers-reduced-motion` is respected.
