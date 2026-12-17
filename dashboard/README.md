# Shiftline Admin Web Dashboard (`/dashboard`)

React + TypeScript + Vite + Tailwind CSS v4 management portal with live Supabase Realtime attendance monitoring.

## Environment Variables

Copy `.env.example` to `.env`:

```env
VITE_API_URL=http://localhost:3000
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-jwt>
```

> `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` enable live `postgres_changes` WebSocket updates on the Daily Attendance board and notification popover using the signed-in manager's JWT.

## Commands

```sh
# Start development server (http://localhost:5173)
npm run dev --workspace=waqt-dashboard

# Type-check & production Vite build
npm run build:web

# Run Playwright cross-app E2E suite (with :3000, :5173, :8081 running)
WAQT_E2E_PASSWORD=<seed-password> npx playwright test --timeout=60000
```
