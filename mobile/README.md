# Shiftline Mobile App (`/mobile`)

Expo React Native + TypeScript employee app supporting Android, iOS, and Expo Web with SecureStore token storage, `expo-notifications`, Dark/Light themes, and bilingual English/Arabic (`LTR`/`RTL`) layouts.

## Environment Variables

Copy `.env.example` to `.env`:

```env
EXPO_PUBLIC_API_URL=http://10.0.2.2:3000
EXPO_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon-jwt>
```

> Use your machine's LAN IP (e.g. `http://192.168.1.x:3000`) when testing on a physical phone in **Expo Go**, or `http://10.0.2.2:3000` for an Android emulator.

## Commands

```sh
# Start Expo Metro bundler (Expo Go + Web on port 8081)
npx expo start --lan --port 8081

# TypeScript check
npm run check --workspace=waqt-mobile

# Verify dependency versions & export production bundles
npx expo install --check
npx expo export --platform web
npx expo export --platform android
```

- Deep link scheme for Supabase password recovery: `shiftline://reset` (configured in `app.json`).
- An Android export produces the JS/Hermes bundle. For the installable app and native recovery check, use an Android SDK, compatible JDK, and a phone or an emulator visible to `adb devices`.
- With those installed, run `npm run android -- --device` from this folder. Run `maestro test -e WAQT_E2E_PASSWORD=YOUR_TEST_PASSWORD .maestro/clock.yaml` against a disposable seeded backend.
- Use the native build to verify SecureStore across a relaunch, the recovery deep link, and reminders in the foreground and background. Expo Notifications schedules the shift and break reminders locally on the device. The web build has an in-app notification center and a browser notification fallback for the test reminder.
