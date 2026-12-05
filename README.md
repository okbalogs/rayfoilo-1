# rayfoilo-1
give your money a job

- **`web/`**: the RAYFOLIO website and Android app (Next.js 16, Tailwind v4, Capacitor). See [`web/README.md`](web/README.md).
- **`backend/`**: the Supabase backend: Auth, Postgres with Row Level Security, and one Edge Function for AI (Grok) and payments (Paystack). See [`backend/README.md`](backend/README.md).
- **`rayfolio_complete_project/`**: the original single-file HTML app and Python server, kept for reference.

```bash
cd backend && supabase start && supabase functions serve api   # local Supabase (needs Docker)
cd web && npm install && npm run dev                            # site on :3000
```
