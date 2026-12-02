# Settings, Master Data Sync, Dhan Token & Telegram Configuration

This document covers the **Settings & Engine Configuration** page (`/settings`) as well as the **Dhan Access Token Modal** and **Telegram Bot Bridge Modal** in **Dhan Trader Pro UI**.

---

## 1. Settings Page Sections (`SettingsPageComponent`)

### Quick Status Ribbon
Displays live connection health for Google Cloud Firestore (`/api/firestore/status`) and NSE Equities Master count (`sec_id_to_name_mapping`).

### A. User Management, Access Control & Active Sessions (Admin Only)
- Visible strictly when `userAuthService.isAdmin()` is `true`.
- Create new workspace users (`admin`, `trader`, `viewer`), update roles or passwords, delete accounts (protecting seed superuser `sarang`), inspect active device sessions across users, and terminate individual or all sessions.

### B. Traded Instruments Master Data (`master_data/traded_instruments`)
- Manages preferred lot sizes (`5`, `10`, `15` Lots or custom count) and shows dynamic order quantities (`preferredLots * lotSize`) for `NIFTY 50`, `BANK NIFTY`, `MIDCAP NIFTY`, and `SENSEX`.
- **Sync from Master JSON**: Fast-syncs official Dhan scrip fields (`POST /api/instruments/traded-instruments/sync-json`) while preserving user preferences.
- **Save Configuration to Firestore**: Persists updated preferences (`PUT /api/instruments/traded-instruments`).

### C. NSE Security Masters & Firestore Sync
- **Cash Equities & Benchmark Indices** (`sec_id_to_name_mapping`): Displays sync status (`GET /api/instruments/sync/status`) and triggers **Flush & Reload Equities** (`POST /api/instruments/flush-and-reload/equities`).
- **Traded Index Options** (`index_options`): Displays option chain sync status (`GET /api/instruments/sync/options/status`) and triggers **Flush & Reload Options** (`POST /api/instruments/flush-and-reload/options`).

### D. Historical 5-Minute Data Archive (`historical_candles`)
- Tracks available month coverage and IST date span for **NIFTY 50** (`nifty50-5m`) and **BANK NIFTY** (`banknifty-5m`).
- Supports **Sync Latest 5m Data** (incremental sync, `force: false`) and **Full Rebuild** (`force: true`) for Admin users.

---

## 2. Dhan Access Token & Lifecycle Modal (`AuthModalComponent`)

Accessible by clicking the token countdown pill in the top header (`HeaderComponent`):
- **JWT Inspection**: Displays Client ID, masked token preview, Issued At (IST), Expires At (IST), live countdown timer, color alerts (yellow `< 60m`, red `< 10m`), and Postback Webhook URL status.
- **1-Click Auto-Renew**: Renews the Dhan access token via `POST /api/auth/renew`.
- **Manual Token Update**: Allows pasting a refreshed Dhan token via `POST /api/auth/update`.

---

## 3. Telegram Alerts & Bot Bridge Modal (`TelegramModalComponent`)

- **Bridge Health**: Shows Telegram Bot configuration status and masked Chat ID (`GET /api/telegram/status`).
- **Test Notification**: Sends a live verification message (`POST /api/telegram/test`).
- **Credential Update**: Updates Telegram Bot Token and Chat ID dynamically in Firestore (`POST /api/telegram/update`).

---

## 4. Source File Reference

- [settings-page.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/settings/settings-page/settings-page.component.ts)
- [auth-modal.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/settings/auth-modal/auth-modal.component.ts)
- [telegram-modal.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/settings/telegram-modal/telegram-modal.component.ts)
- [header.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/shared/components/header/header.component.ts)
- [auth.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/auth.service.ts)
- [instrument.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/instrument.service.ts)
- [firestore.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/firestore.service.ts)
- [telegram.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/telegram.service.ts)
- [historical-data.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/historical-data.service.ts)
