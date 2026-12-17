# Shiftline — Full-Stack Employee Time Tracker

End-to-end employee attendance, break tracking, shift scheduling, and manager reporting platform built **100% in TypeScript** across three applications (`/mobile`, `/backend`, `/dashboard`) backed by **Supabase** (PostgreSQL + Auth + Storage + Realtime).

---

## Submission Deliverables

- **Source Repository (GitHub):** [AhmedAbdelgelel/shiftline](https://github.com/AhmedAbdelgelel/shiftline)
- **Shared Videos Folder (Google Drive):** [Shiftline - Technical Task Videos](https://drive.google.com/drive/folders/1jBhT90XOm0CFk9FrhqBUPLYgN5HaflVv)
  - **Video 1 — Application Walkthrough (~4:22, EN):** [`01-Shiftline-Application-Walkthrough.mp4`](https://drive.google.com/file/d/1XLZnmgUzjeknKdr8QECxQWLTQ696w9sg/view?usp=drivesdk)
  - **Video 2 — Backend Architecture & Strength Showcase (~3:35, EN):** [`02-Shiftline-Backend-Strength-Showcase.mp4`](https://drive.google.com/file/d/1g8Al1D4R6-jo2mOY5BjQdxzvVW1x6JUv/view?usp=drivesdk)
- **Cloud Android / Web Mobile Preview (Expo Snack):** [Launch Shiftline Mobile on Expo Snack](https://snack.expo.dev/pHdSyycnZsfIoID-7lSvo?platform=android)

---

## Architecture Overview

```text
shiftline/
├── shared/       # Shared TypeScript contracts, Africa/Cairo time math, typed API client & error mapper
├── backend/      # Fastify 5 REST API (exact 18 spec endpoints + /auth/logout cookie handler), Zod, Postgres RLS
├── dashboard/    # React 19 + Vite + Tailwind CSS v4 Manager Dashboard with Supabase Realtime
├── mobile/       # Expo React Native App (Android / iOS / Web) + SecureStore + Expo Notifications
└── qa/           # Component-tree integration, Playwright Chromium E2E, and multi-viewport visual suites
```

- **Strict Spec Compliance:** Backend implements the exact specification endpoints for Auth, Shifts, Time Entries, Breaks, and Reports, returning uniform `{ statusCode, error, message }` responses and `Africa/Cairo` timezone calculations across server, dashboard, and mobile.
- **Database Ownership:** Time calculations (`netSeconds`, `breakSeconds`, `overtimeSeconds`, `late`, and 6-hour / 30-min break compliance warnings) are computed authoritatively on the server in PostgreSQL-backed transactions.

---

## UI / UX Design Decisions

- **Unified Cross-Platform Design System:** Shared Warm Stone light surfaces (`#F7F6F3`), Deep Graphite dark surfaces (`#0E0F0E` / `#161716`), and Emerald accents (`#0F6B52` / `#3CC89B`) across both the Manager Dashboard and Employee Mobile App.
- **Team Activity Timeline:** Replaces bare timestamps with a visual planned-vs-actual timeline track showing scheduled shifts, worked segments, break periods, late delay pills, live clock indicator, and a toggleable `List` view.
- **Interactive Analytics & Weekly Shift Planner:** `Reports` pairs an interactive **Hours Breakdown** stacked chart (click any day to inspect per-employee hours, overtime, and tardiness) with a **Team Distribution** punctuality card; `Shift Planner` surfaces weekly scheduled hours per employee, daily coverage pills, and today's focus column.
- **Bilingual & Responsive:** Instant `EN` (`LTR`) / `العربية` (`RTL`) localization, Light/Dark themes with matched browser autofill styling, stacked mobile cards (`< 768px`) paired with full tablet/desktop tables (`>= 768px`), and an ergonomic connected **Activity Timeline** drawer for time review and approvals.

---

## Frontend, Mobile & Emulator Workflow

- **Manager Dashboard (`/dashboard`):** Built with **React 19**, **Vite 6**, and **Tailwind CSS v4** (`tsc --noEmit` strict type-checking, zero runtime UI framework bloat).
- **Employee Mobile App (`/mobile`):** Built with **Expo (React Native)** with an interactive SVG **Attendance Dial**, weekly **My Shifts** calendar strip, Day/Week **History**, **Expo SecureStore** token persistence on native, **Expo Notifications** shift/break reminders, **Expo Web** (`http://localhost:8081`) local preview, and **Expo Snack** cloud Android/Web emulator execution.

---

## Realtime Architecture

- **Supabase Realtime (`postgres_changes`):** [realtime.ts](dashboard/src/realtime.ts) maintains an authenticated WebSocket subscription to `public.time_entries` and `public.breaks` using the manager's in-memory Supabase JWT (`supabase.realtime.setAuth`) so PostgreSQL Row-Level Security authorizes live streams without exposing credentials in storage.
- Clock-ins, breaks, and clock-outs appear immediately on the **Who Is Clocked In Now** board, **Team Activity Timeline**, and the header **Notifications** popover.

---

## Security Controls

- **Cookie Sessions & CSRF Protection:** Web sessions store access and refresh tokens in scoped **`HttpOnly; SameSite=Lax`** cookies (`shiftline_admin_*` for Manager Dashboard, `shiftline_*` for Employee Web) while native mobile persists JWTs in **Expo SecureStore**. Every cookie-authenticated mutating route (`POST` / `PATCH` / logout) validates both the request `Origin` against `DASHBOARD_ORIGIN` and a double-submit **`X-CSRF-Token`** checked with `crypto.timingSafeEqual`.
- **PostgreSQL Least-Privilege & RLS:** Every database transaction drops privileges to the non-superuser `waqt_api` role (`SET LOCAL ROLE`) with `request.jwt.claims` injected (`sub`, `app_metadata.role`) so RLS enforces employee self-isolation and manager-only write/approval rules directly in Postgres.
- **Strict Validation & Safe Exports:** Every route enforces **Zod `.strict()`** schemas (rejecting unknown fields), per-route rate limiting (`429 Retry-After`), report-grade CSV exports (UTF-8 BOM, CRLF; header block, summary, daily detail in H:MM and decimal hours, per-employee totals, descriptive server-set filename) with formula-injection neutralization on text cells (`=`, `+`, `-`, `@`), `Cache-Control: no-store`, and `0` service-role secrets in client bundles.

---

## Performance & Concurrency

- **Three-Layer Race-Condition Protection:**
  1. **Lock-free Reads:** Read queries execute under `BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY`.
  2. **Serialized Writes:** Mutating transactions acquire `pg_advisory_xact_lock` so concurrent requests (e.g., rapid double-tapped clock-ins) serialize cleanly without deadlocks.
  3. **Database Constraints:** Partial unique indexes (`single_open_entry`, `single_open_break`) and `EXCLUDE USING gist` range constraints prevent overlapping shifts or breaks at the engine level, returning clean `409 Conflict` responses.
- **Server Pagination & Zero-Bloat Queries:** Filtered attendance records paginate server-side (12 per page), keeping dashboard payloads fast and predictable.

---

## Quick Setup & Seeded Accounts

1. **Install dependencies:**
   ```sh
   npm install
   ```
2. **Configure environment files** from `.env.example` templates in [backend](backend/.env.example), [dashboard](dashboard/.env.example), and [mobile](mobile/.env.example).
3. **Start all services:**
   ```sh
   # Terminal 1 — Backend API (:3000)
   cd backend && node --env-file=.env --import tsx src/server.ts

   # Terminal 2 — Manager Web Dashboard (:5173)
   npm run dev --workspace=waqt-dashboard

   # Terminal 3 — Expo Mobile App (:8081)
   npm run start --workspace=waqt-mobile
   ```

| Role | Email | Password |
|---|---|---|
| Manager (Dashboard) | `manager@waqt.example.com` | Value of `SEED_PASSWORD` |
| Employee (Mobile App) | `employee@waqt.example.com` | Value of `SEED_PASSWORD` |

---

## Automated Verification Suites

```sh
npm run test:api                                      # 18 REST contracts, HttpOnly cookies, CSRF, Cairo timezone math, break rules
npm run build:web                                     # Dashboard TypeScript check + Vite production bundle
npm run check --workspace=waqt-mobile                 # Mobile TypeScript check
npm run test:components                               # React Dashboard + Expo component-tree integration against Fastify
$env:WAQT_EXPO_WEB='./mobile/dist'; npm run test:browser   # Chromium E2E across desktop (1440), tablet (820), & mobile (390)
```
