<p align="center">
  <img src="assets/icon.png" width="96" alt="CoHealth icon" />
</p>

# CoHealth

Open-source companion app for Huawei and Honor watches, and a standalone workout & strength logger for Android (and iOS), supporting Indonesian and English. **Offline-first** — data stays on your phone, with optional direct sync to Strava, COROS Training Hub, HUAWEI ID / Health Kit, and Health Connect.

> **Fork notice:** CoHealth is a modified fork of [JoyoFit (`dzulfikar08/joyofit`)](https://github.com/dzulfikar08/joyofit), derived from [Gadgetbridge](https://codeberg.org/Freeyourgadget/Gadgetbridge) and [openScale](https://github.com/oliexdev/openScale). Licensed under **AGPL-3.0-or-later**.

## Download (Android)

Download the latest standalone Android APK (`com.cowei.app`) from **[GitHub Releases](https://github.com/DanielFirmans/CoHealth/releases/latest)**.

## What's New in CoHealth

Compared to upstream JoyoFit, CoHealth adds and changes:

- **CoHealth rebrand & icon:** Standalone app identity (**CoHealth**, Android package `com.cowei.app`) with a new app icon and splash screen.
- **Offline-first (no JoyoRogo dependency):** Removed JoyoRogo cloud dependencies, external redirects, and upsell prompts.
- **Direct COROS Training Hub upload:** Upload workout FIT files directly to [COROS Training Hub](https://t.coros.com/admin/views/activities) right below the Strava option.
- **Direct Strava OAuth 2.0 + Auto-sync:** Authenticate directly from the phone using your own Strava API Client ID & Secret, with an on/off **Auto-sync** toggle (plus manual WebView fallback).
- **Direct HUAWEI ID OAuth 2.0 + PKCE (two-way sync):** Sign in with HUAWEI ID (or use Manual Access Token mode) to pull/push health & workout data directly with Huawei Health Kit.
- **Health Connect & Apple Health:** Export and sync health/workout metrics directly to Android Health Connect and Apple Health.
- **Unlocked Coach & clean Share Cards:** Coach plans and watermark-free share stickers are unlocked locally; Coach and BYOK CoHealth AI can be toggled in *Settings → About & advanced*.
- **Custom share card branding:** Customize the card title and watermark/brand name when sharing workout statistics images.
- **Watch tab navigation:** The 3rd bottom tab is **Watch (Jam)** instead of Social.

## Core Features

- **Watch sync over Bluetooth:** Steps, calories, distance, heart rate, SpO2, resting heart rate, sleep stages, GPS workouts, and live heart rate without requiring the Huawei Health app.
- **Scores & workout analysis:** Recovery, strain, readiness, VO2max, training load, maps, splits, laps, HR zones, best efforts, and workout replay.
- **Strength logger:** Active workout timer, custom exercises, set types, RPE, supersets, PRs, routines, and weekly muscle heat map ([docs/strength.md](docs/strength.md)).
- **Works without a watch:** Strength-first Today view, phone-recorded workouts with GPS & Bluetooth sensors, manual workouts, and body-feel check-in.
- **Watch faces, routes & gear:** Install/customize watch faces, import/draw GPX/TCX routes, track shoe & bike mileage, and connect Bluetooth chest straps, cycling/running sensors, and smart scales.
- **Bilingual UI:** Full Indonesian and English localization.

## Architecture

```mermaid
flowchart LR
  W[Huawei or Honor watch] -- "Bluetooth Classic RFCOMM / LE GATT" --> M[modules/huawei-wear<br/>Kotlin + Swift protocol]
  M --> DB[(Local SQLite<br/>on the phone)]
  APP[Expo app<br/>src/] -- reads/writes --> DB
  APP -- "OAuth 2.0 + Auto-sync / FIT" --> ST[Strava]
  APP -- "FIT upload" --> CO[COROS Training Hub]
  APP -- "OAuth 2.0 PKCE Pull/Push" --> HW[HUAWEI ID / Health Kit]
  APP -- "Health sync" --> HC[Health Connect / Apple Health]
```

| Path | Description |
|---|---|
| `src/app/` | Expo Router screens (`Today`, `Workouts`, `Watch`, `More` tabs, plus strength, coach, routes, settings) |
| `src/features/` | Feature modules (`huaweihealth`, `strava`, `coros`, `strength`, `coach`, `fitness`, `workouts`, `stickers`, `share`, `routes`, `scale`, ...) |
| `src/db/` | Local SQLite queries and migrations |
| `src/i18n/` | i18next configuration and `locales/{id,en}/*.json` |
| `modules/huawei-wear/` | Local Expo module implementing the Huawei watch protocol in Kotlin & Swift |
| `modules/ble-sensors/` | Local Expo module for external BLE sensors, smart scales, and phone GPS sessions |
| `packages/hwt` | TypeScript codec for Huawei `.hwt` watch face packages |
| `plugins/` | Expo config plugins |
| `scripts/` | Build, i18n check, and asset helper scripts |

## Development

Requirements: [Bun](https://bun.sh), JDK 17, Android SDK (API 36). Bluetooth watch pairing requires a physical Android 10+ device.

```bash
bun install
bunx expo prebuild -p android      # generates android/ (gitignored)
bun run android                    # build, install, start Metro

bunx tsc --noEmit                  # TypeScript check
bun run lint                       # Expo ESLint
bun test ./src/                    # unit tests
bun scripts/i18n-check.ts          # id/en translation key parity
```

## Credits & Licence

CoHealth is licensed under **[AGPL-3.0-or-later](LICENSE)**.

- Forked from **[JoyoFit](https://github.com/dzulfikar08/joyofit)** (Copyright © 2026 dzulfikar08, AGPL-3.0-or-later).
- Watch protocol derived from **[Gadgetbridge](https://codeberg.org/Freeyourgadget/Gadgetbridge)** (AGPL-3.0-or-later).
- Bluetooth scale decoders derived from **[openScale](https://github.com/oliexdev/openScale)** (GPL-3.0-or-later).
- Full third-party attributions and trademarks are listed in [`NOTICE`](NOTICE) and [`LEGAL.md`](LEGAL.md).

CoHealth is independent open-source interoperability software and is not affiliated with or endorsed by Huawei, Honor, Strava, COROS, Google, or Apple. It is not a medical device.
