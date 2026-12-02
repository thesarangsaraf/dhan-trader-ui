# Liquidity Sweep Buy/Sell Recommendation Feature

This document describes the end-to-end **Liquidity Sweep** monitoring and recommendation workflow implemented across **Dhan Trader Pro UI** (`dhan-trader-ui`) and **Dhan Trader Backend API** (`dhan-trader-api`).

---

## 1. Strategy & Core Behavior

A liquidity sweep occurs when price pushes through a key intraday liquidity pool (such as Day Low or Day High stop-loss clusters) and then reverses:

- **BUY Recommendation (Low Sweep Reversal)**: Price sweeps a downside liquidity pool, Dhan triggers the webhook, and the next closed 5-minute Yahoo Finance candle prints **green** (`close > open`).
- **SELL Recommendation (High Sweep Reversal)**: Price sweeps an upside liquidity pool, Dhan triggers the webhook, and the next closed 5-minute Yahoo Finance candle prints **red** (`close < open`).

### Key Design Rules
1. **Dhan as Sole Invocation Source**: The system stores **zero** pre-registered or upcoming liquidity pool levels. Monitoring begins strictly when Dhan sends a `POST` webhook request.
2. **Preferred Master Instruments Only**: Resolves strictly against `master_data/traded_instruments` (`NIFTY`, `BANKNIFTY`, `MIDCPNIFTY`, `SENSEX`).
3. **Live Yahoo Finance 5-Minute Feed**: Uses `YahooFinanceService.getCandles({ interval: '5m', range: '1d', bypassCache: true })` so evaluations always inspect fresh 5m OHLC candles (`^NSEI`, `^NSEBANK`, `NIFTY_MID_SELECT.NS`, `^BSESN`).
4. **Immediate Candle Window**: The 5m candle active at the time the webhook arrives (`triggerCandleStartEpoch = Math.floor(epochSec / 300) * 300`) is eligible for evaluation as soon as it closes.
5. **Concurrent Multi-Instrument Tracking**: Multiple instruments and directions (e.g., `NIFTY BUY` and `BANKNIFTY SELL`) can be monitored concurrently, while duplicate identical active `dateIst + instrument + side` watches are deduplicated.
6. **Notification-Only Telegram Alerts**: Sends a clean **BUY** or **SELL** spot reversal notification via `TelegramService` without placing any Dhan orders.
7. **3:00 PM IST Hard Cutoff**:
   - Webhooks arriving at or after `15:00 IST` are ignored (`AFTER_3PM_IST`) without creating watches or scheduler jobs.
   - Any active watches still unresolved at `15:00 IST` are marked `EXPIRED_3PM` silently (no Telegram message) and the temporary Cloud Scheduler job is deleted.

---

## 2. End-to-End Architecture & Lifecycle

```text
Dhan Alert Triggers
       │
       ▼  POST /api/webhooks/liquidity-sweep[/:instrument[/:side]]
Dhan Trader Backend (Cloud Run)
  ├─ Reject if IST >= 15:00
  ├─ Resolve instrument from URL, payload, or Yahoo Day H/L snapshot
  ├─ Infer BUY / SELL if omitted (closest intraday Day Low vs Day High)
  ├─ Persist watch in Firestore (`liquidity_sweeps`, status = MONITORING)
  └─ Create/reuse GCP Cloud Scheduler job `liquidity-sweep-monitor`
       │
       ▼  Every 5m (`1-56/5 9-15 * * 1-5` Asia/Kolkata) -> POST /api/liquidity-sweep/cron-check
Evaluation Cycle
  ├─ If IST >= 15:00 -> mark active watches EXPIRED_3PM, delete scheduler (silent)
  ├─ Fetch fresh 5m Yahoo Finance candles (`bypassCache: true`)
  ├─ Check closed candles >= triggerCandleStartEpoch:
  │     ├─ BUY  -> close > open (green candle)
  │     └─ SELL -> close < open (red candle)
  ├─ If reversed -> send Telegram BUY/SELL alert, mark NOTIFIED
  └─ If 0 MONITORING watches remain -> delete `liquidity-sweep-monitor` via GCP API
```

---

## 3. Webhook Integration Options

The public webhook endpoints in `WebhooksController` (`src/webhooks/webhooks.controller.ts`) accept empty POST bodies, JSON payloads, or URL-encoded forms:

| Endpoint | Behavior |
| :--- | :--- |
| `POST /api/webhooks/liquidity-sweep` | Resolves instrument from Dhan payload (`securityId`, `tradingSymbol`, `customSymbol`, `symbol`, `alertInstrument`, `condition.securityId`) or falls back to inspecting all preferred master instruments on Yahoo Finance. |
| `POST /api/webhooks/liquidity-sweep/:instrument` | Encodes instrument in the URL path (e.g. `/NIFTY`); auto-detects `BUY` vs `SELL` from intraday Day Low / Day High unless provided in body/query. |
| `POST /api/webhooks/liquidity-sweep/:instrument/:side` | Explicitly specifies both instrument and side in the URL path (e.g. `/NIFTY/BUY` or `/BANKNIFTY/SELL`). |

Optional query parameters also supported: `?instrument=NIFTY&side=BUY&level=25400`.

---

## 4. Authenticated API Endpoints

All endpoints under `/api/liquidity-sweep` require authentication (`UserAuthGuard`), and mutating / check endpoints require the `admin` role (`@Roles(UserRole.ADMIN)`) or the `x-cron-secret` header (for Cloud Scheduler):

| Method & Path | Access | Purpose |
| :--- | :--- | :--- |
| `GET /api/liquidity-sweep` | Authenticated | Returns `active` watches, `history` watches, live GCP `scheduler` status, `tradedInstruments`, and ready-to-copy `webhookEndpoints`. |
| `POST /api/liquidity-sweep/cron-check` | Admin / `x-cron-secret` | Evaluates active `MONITORING` watches against fresh 5m Yahoo candles, enforces `15:00 IST` cutoff, notifies Telegram, and deletes the scheduler when done. Accepts `{ watchId?, force? }`. |
| `POST /api/liquidity-sweep/simulate` | Admin | Simulates an incoming Dhan webhook (`{ instrument, side, level?, ignoreCutoff? }`) for safe testing. |
| `POST /api/liquidity-sweep/:id/cancel` | Admin | Cancels an active watch and deletes the Cloud Scheduler job if no active monitors remain. |
| `POST /api/liquidity-sweep/stop-all` | Admin | Cancels all active watches and deletes the Cloud Scheduler job immediately. |
| `DELETE /api/liquidity-sweep/:id` | Admin | Deletes a watch record from Firestore (and cleans up the scheduler if no active monitors remain). |

---

## 5. GCP Cloud Scheduler Details

Managed programmatically by `CloudSchedulerService` (`../dhan-trader-api/src/liquidity-sweep/cloud-scheduler.service.ts`):

- **Job ID**: `liquidity-sweep-monitor`
- **Region**: `CLOUD_RUN_REGION` (default: `asia-south1`)
- **Cron Schedule**: `1-56/5 9-15 * * 1-5` (`Asia/Kolkata`) — runs 1 minute after every 5-minute NSE candle close (`:01, :06, :11, :16, ...`) so Yahoo Finance's closed 5m bar is available.
- **Target**: `POST <WEBHOOK_BASE_URL>/api/liquidity-sweep/cron-check` with header `x-cron-secret: <CRON_SECRET>`.
- **Cloud Run Credentials**: Uses the Cloud Run runtime metadata server / Application Default Credentials (`https://www.googleapis.com/auth/cloud-platform`), requiring `cloudscheduler.googleapis.com` enabled and Cloud Scheduler job create/delete permissions on the Cloud Run service account.
- **Cleanup**: Automatically deleted via `DELETE` API when the last active watch resolves or at the `15:00 IST` cutoff.

---

## 6. UI Tab (`dhan-trader-ui`)

Accessible from the top navigation bar (desktop/tablet) and bottom navigation bar (mobile) via **`/liquidity-sweep`** (`LiquiditySweepComponent`):

- **Active 5m Monitors**: Displays each Dhan-triggered watch with `BUY`/`SELL` badge, swept level, spot price at webhook hit, 5m check count, side source (`URL`, `Dhan Payload`, or `Auto (Yahoo H/L)`), and latest evaluated 5m candle OHLC.
- **Scheduler Status Pill**: Reflects live GCP `liquidity-sweep-monitor` state (`ENABLED (5m)` vs `Deleted / Idle`) alongside the `Cutoff: 15:00 IST` indicator.
- **Dhan Webhook Endpoints & Simulator**: Expandable card with 1-click copy URLs (generic + per-instrument `BUY`/`SELL`) and an Admin-only simulation + `Force Check` toolbar.
- **Recommendation & Watch History**: Responsive desktop table and mobile card list (`<= 768px`) showing `Notified`, `Expired 3 PM`, and `Cancelled` entries.

---

## 7. File Reference

### Frontend (`dhan-trader-ui`)
- [liquidity-sweep.models.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/models/liquidity-sweep.models.ts)
- [liquidity-sweep.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/liquidity-sweep.service.ts)
- [liquidity-sweep.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/liquidity-sweep/liquidity-sweep.component.ts)
- [liquidity-sweep.component.spec.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/liquidity-sweep/liquidity-sweep.component.spec.ts)
- [app.routes.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/app.routes.ts)
- [header.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/shared/components/header/header.component.ts)

### Backend (`dhan-trader-api`)
- `src/liquidity-sweep/liquidity-sweep.module.ts`
- `src/liquidity-sweep/liquidity-sweep.service.ts`
- `src/liquidity-sweep/cloud-scheduler.service.ts`
- `src/liquidity-sweep/liquidity-sweep.controller.ts`
- `src/liquidity-sweep/dto/liquidity-sweep.dto.ts`
- `src/webhooks/webhooks.controller.ts`
- `src/yahoo/yahoo.service.ts`
- `tests/liquidity-sweep.service.spec.ts`
- `tests/liquidity-sweep.e2e-spec.ts`
