# Shiftline Backend API (`/backend`)

Node.js + Fastify + TypeScript REST API enforcing strict Zod input validation, PostgreSQL Row Level Security (`waqt_api`), and Supabase Auth + Storage.

## Environment Variables

Copy `.env.example` to `.env` and fill in your Supabase project credentials:

```env
SUPABASE_URL=https://<project-ref>.supabase.co
SUPABASE_ANON_KEY=<anon-jwt>
SUPABASE_SERVICE_ROLE_KEY=<optional-service-role-key>
DATABASE_URL=postgresql://<pooler-user>:<password>@<pooler-host>:5432/postgres?sslmode=no-verify
DASHBOARD_ORIGIN=http://localhost:5173,http://localhost:8081
RESET_REDIRECT_URL=shiftline://reset
PORT=3000
SEED_PASSWORD=<at-least-8-chars>
```

## Database Migrations & Seed

1. Apply the SQL migrations inside `supabase/migrations/` in order:
   - `202612160001_time_tracker.sql` — Schema (`profiles`, `shifts`, `time_entries`, `breaks`, `break_rules`), `waqt_api` role, RLS policies, exclusion & unique constraints, `avatars` & `reports` buckets.
   - `202612160002_realtime_and_avatar_write.sql` — Avatar upload RLS policies and `supabase_realtime` publication for `time_entries` and `breaks`.
   - `202612160003_auto_confirm_signup.sql` — Auto-confirms newly registered `auth.users` rows so employees can sign in immediately without an email verification gate.
2. Optional Email Templates (`supabase/templates/`):
   - Copy `confirm-signup.html` into **Supabase Dashboard -> Authentication -> Email Templates -> Confirm signup** (OTP code + confirmation CTA).
   - Copy `reset-password.html` into **Supabase Dashboard -> Authentication -> Email Templates -> Reset password** (OTP code + deep-link `shiftline://reset` button).
3. Seed 5 employees + 1 manager + 2 weeks of shifts, attendance entries, breaks, and profile avatars:
   ```sh
   node --env-file=.env --import tsx src/seed.ts
   ```

## Running & Testing

```sh
# Development server (:3000)
node --env-file=.env --import tsx src/server.ts

# TypeScript check
npm run check --workspace=waqt-backend

# Contract & logic tests (18 routes, Cairo boundaries, break rules, 401 expiry)
npm run test:api
```

The live integration test writes an attendance entry and an archived CSV, so use an isolated seeded Supabase project. From this folder, set `WAQT_TEST_PROFILE=disposable` in its private `.env` and run:

```sh
node --env-file=.env --import tsx --test tests/supabase.live.ts
```

It covers employee and manager authentication, RLS isolation, the attendance workflow and private Storage. Use a seed employee with no entry for today before each fresh verification.
