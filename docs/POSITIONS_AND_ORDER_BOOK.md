# Positions, Portfolio P&L & Order Book

This document covers the **Positions & Order Book** workspace (`/positions`, with legacy `/portfolio` redirect) in **Dhan Trader Pro UI**.

---

## 1. Overview & Capabilities

`PositionsPageComponent` combines live Dhan account margin details with a two-tab Material interface (`Positions` and `Order Book`), complete with badge counters for open positions and pending orders.

### Positions Summary (`PositionsSummaryComponent`)
- **Live P&L Metrics Header**: Displays **Net Total P&L**, **Unrealized P&L**, **Realized P&L** (via `PriceBadgeComponent` in JetBrains Mono), and **Available Balance**.
- **Open & Closed Positions List**: Shows trading symbol, signed net quantity (`long` / `short` / `closed`), Entry price, Exit price, live LTP, and per-position P&L.
- **1-Click Square-Off Exit**: Admin users can square off any open position directly after confirming in `ConfirmationDialogComponent` (`POST /api/orders` reverse `MARKET` order). Non-admin users have execution actions disabled.
- **Section-Level Error Handling**: Uses `SectionErrorComponent` with a Retry button if `/api/positions` fails.

### Order Book (`OrderBookComponent`)
- **Live Dhan Order Stream**: Displays total and open order counts (`PENDING`, `TRANSIT`, `COMPLETE`, `REJECTED`, `CANCELLED`).
- **Order Card Metadata**: Shows `BUY` / `SELL` tag, symbol, Dhan Order ID, product/order type (`INTRADAY` / `MARKET` / etc.), quantity, price (or `MKT`), and IST creation timestamp (`IstDatePipe`).
- **Order Cancellation**: Admin users can cancel `PENDING` or `TRANSIT` orders via confirmation dialog (`DELETE /api/orders/:orderId`).

### Top App Bar Funds Integration (`HeaderComponent`)
- Displays live **Available Balance** (or **Demat Value** when trading cash is `0` and demat holdings exist) with a 1-click refresh action.

---

## 2. API Endpoints Consumed

| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/positions` | Load live open/closed positions and P&L summary |
| `GET /api/funds` | Load available cash balance, utilized margin, and demat value |
| `GET /api/orders` | Load Dhan order book |
| `POST /api/orders` | Place market square-off order (Admin only) |
| `DELETE /api/orders/:orderId` | Cancel an open pending order (Admin only) |

---

## 3. Source File Reference

- [positions-page.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/positions/positions-page.component.ts)
- [positions-summary.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/dashboard/components/positions-summary/positions-summary.component.ts)
- [order-book.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/dashboard/components/order-book/order-book.component.ts)
- [order.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/order.service.ts)
- [order.models.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/models/order.models.ts)
- [price-badge.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/shared/components/price-badge/price-badge.component.ts)
- [confirmation-dialog.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/shared/components/confirmation-dialog/confirmation-dialog.component.ts)
