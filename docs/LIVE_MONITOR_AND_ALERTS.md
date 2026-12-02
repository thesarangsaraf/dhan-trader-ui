# Live Monitor, Conditional Alert Composer & Spotlight Search

This document covers the primary trading dashboard (`/`) in **Dhan Trader Pro UI**, including the **Conditional Alert Composer**, **Automated Stop-Loss Protection**, **Live Alert Monitor**, and **Spotlight Scrip Searcher (`Ctrl + K`)**.

---

## 1. Dashboard Layout & Responsive Behavior

`DashboardComponent` provides a 2-zone workstation layout on desktop (`>= 1024px`) and a sticky **Trade / Alerts** zone switcher on tablets and phones (`<= 1023px`):

- **Left Zone (`AlertComposerComponent`)**: Instrument trigger setup, option expiry/strike selection, fixed lot sizing, and automated stop-loss calculation.
- **Center Zone (`AlertListComponent`)**: Live monitor displaying active, triggered, and cancelled alerts with unified entry + stop-loss trade cards.

---

## 2. Conditional Alert Composer Features

- **Backend-Driven Master Instruments**: Instrument dropdown loads strictly from `master_data/traded_instruments` (`GET /api/instruments/indices` / `traded-instruments`) and displays only instrument names (`Nifty 50`, `Nifty Bank`, `Nifty Midcap Select`, `Sensex`).
- **Automatic Dhan Trigger Operator**: Users enter only the target trigger price (`₹`). The operator is computed automatically relative to Spot LTP (`CROSSING_UP` when `target >= LTP`, `CROSSING_DOWN` when `target < LTP`), with a price-direction warning banner if a directional setup conflicts with current LTP.
- **Streamlined Options Execution**:
  - Action toggle: **CALL** (`BUY`) or **PUT** (`SELL`).
  - Product & Order Type: Fixed to `INTRADAY` (MIS) and `MARKET` for rapid execution.
  - **Option Expiries & Strikes**: Dynamically loads available expiries and displays up to **3 strike prices** around the target spot price (`ATM-1`, `ATM`, `ATM+1`) from Firestore `index_options`.
  - **Fixed Lot Sizing**: Quick selection buttons (`5`, `10`, `15` Lots) highlighting the configured `preferredLots` badge and dynamically computing `Total Order Quantity = lots * lotSize`.
- **Automated Compulsory Stop Loss**:
  - Uses index-specific point offsets configured in `master_data/traded_instruments` (`12 pts` for NIFTY 50, `20 pts` for BANK NIFTY, `15 pts` for MIDCAP NIFTY, `30 pts` for SENSEX).
  - Deploys both the Entry alert order and the Stop-Loss square-off alert order to Dhan HQ API v2 (`POST /api/alerts/conditional-order`).
- **Preview & Confirmation (`AlertPreviewDialogComponent`)**: Displays full order + SL parameters before submitting (restricted to `admin` users).

---

## 3. Live Alert Monitor (`AlertListComponent`)

- **Unified Trade Order Cards**: Entry orders and their attached child Stop-Loss alerts are grouped into a single unified card showing trigger progress, SL point distance, contract details, and execution status.
- **Lifecycle Actions**: Inspect alert details in preview dialog, cancel active alerts (`POST /api/alerts/:id/cancel`), or permanently delete alerts (`DELETE /api/alerts/:id`, removing both parent entry and child stop-loss alerts on Dhan).
- **Graceful Degradation**: Uses `SectionErrorComponent` with a **Retry** button when the backend is unreachable.

---

## 4. Spotlight Scrip Searcher (`Ctrl + K`)

`ScripSearcherModalComponent` provides a keyboard-navigable command palette (`↑`, `↓`, `Enter`, `ESC`) to search NSE equities, indices, and option contracts from `/api/instruments`, with a quick **Sync Master** trigger if Firestore master data is missing.

---

## 5. API Endpoints Consumed

| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/alerts` | Fetch live alerts and Dhan conditional triggers |
| `POST /api/alerts` | Create standalone price alert |
| `POST /api/alerts/conditional-order` | Place conditional entry + stop-loss alerts on Dhan (Admin) |
| `POST /api/alerts/:id/cancel` | Cancel an active alert (Admin) |
| `DELETE /api/alerts/:id` | Delete alert and linked stop-loss alert (Admin) |
| `GET /api/instruments/indices` | Fetch traded benchmark indices and live LTPs |
| `GET /api/instruments/option-contracts` | Fetch 3 ATM strikes (`ATM-1`, `ATM`, `ATM+1`) and expiries |
| `GET /api/instruments?q=...` | Search scrip master (`Ctrl + K` Spotlight modal) |

---

## 6. Source File Reference

- [dashboard.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/dashboard/dashboard.component.ts)
- [alert-composer.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/dashboard/components/alert-composer/alert-composer.component.ts)
- [alert-list.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/dashboard/components/alert-list/alert-list.component.ts)
- [alert-preview-dialog.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/shared/components/alert-preview-dialog/alert-preview-dialog.component.ts)
- [scrip-searcher-modal.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/shared/components/scrip-searcher-modal/scrip-searcher-modal.component.ts)
- [alert.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/alert.service.ts)
- [alert.models.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/models/alert.models.ts)
