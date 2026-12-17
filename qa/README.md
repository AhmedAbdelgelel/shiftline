# Shiftline verification

Run `npm ci` from the root with Node.js 22.13 or newer. From the root, run the API tests and build the dashboard before running the component tests.

```sh
npm run test:api
npm run build:web
npm run test:components
npx playwright install chromium
npm run test:browser
```

The browser test serves the Vite build and routes its requests to a real Fastify instance with isolated identity, data and Storage. Set `WAQT_CHROMIUM` if using an installed Chromium-based browser instead of Playwright's managed binary.

## Production Expo Web in the browser

Use PowerShell from the root. The API origin is intentional because Playwright routes requests to Fastify inside the test.

```powershell
$env:EXPO_PUBLIC_API_URL = 'http://localhost:3000'
npm run export:web -w waqt-mobile -- --output-dir ../qa/test-results/expo-web
$env:WAQT_EXPO_WEB = (Resolve-Path 'qa/test-results/expo-web').Path
npm run test:browser
```

The additional test launches the exported Expo app. It checks registration, recovery feedback, error recovery, the attendance lifecycle, manager approval appearing in employee history, the in-app reminder, and theme and language preferences. Optional `WAQT_QA_SCREEN` and `WAQT_QA_MOBILE_SCREEN` save screenshots to chosen paths.

For live checks use a disposable seeded Supabase project. Follow [the backend setup](../backend/README.md) for the Auth/DB/Storage integration test, [the dashboard setup](../dashboard/README.md) for the live browser journey, and [the mobile setup](../mobile/README.md) for device tests. Verify Realtime with a manager already signed in while the employee clocks in and starts a break. Confirm that the live board updates without using Refresh.
