# Historical Trade Book & 5-Minute Index Chart Overlay

This document covers the **Trade History** feature (`/trades`) in **Dhan Trader Pro UI**, including consolidated trade pairing, Financial Year analytics, and the interactive TradingView `lightweight-charts` 5-minute index replay overlay.

---

## 1. Overview & Capabilities

### Historical Trade Book (`TradeHistoryComponent`)
- **Financial Year & Custom Range Filtering**: Switch between Indian Financial Years (e.g., current FY and prior FYs) or select a custom `From` / `To` date range.
- **KPI Summary Cards**: Realized P&L (color-coded profit/loss), total paired trades, win rate, and turnover metrics computed from Dhan trade history (`GET /api/trades/history`).
- **Consolidated Paired Trades**: Groups entry and exit legs with buy/sell prices, quantities, IST execution timestamps, and net realized P&L.
- **Responsive Desktop & Mobile Views**: Full data table on desktop workstations and card-based trade summaries on mobile viewports (`<= 768px`).
- **Section-Level Error Handling**: Displays `SectionErrorComponent` with a Retry action if historical trade retrieval fails.

### 5-Minute Index Chart Overlay (`TradeIndexChartComponent`)
- Powered by `lightweight-charts` (`CandlestickSeries` + `createSeriesMarkers`) reading 5-minute `NIFTY 50` (`nifty50-5m`) and `BANK NIFTY` (`banknifty-5m`) OHLCV candles archived in Firestore (`historical_candles`).
- **Entry & Exit Marker Alignment**: Resolves trade entry/exit timestamps in IST (`Asia/Kolkata`) via `resolveTradeEntryExit()` and overlays entry/exit markers and price lines onto the corresponding 5-minute underlying index candles for post-trade review.
- **Database Sync Prompt**: If historical 5-minute candles are not yet populated in Firestore, prompts the user with a direct link to `/settings` to sync the 5m archive.

---

## 2. API Endpoints Consumed

| Method & Endpoint | Purpose |
| :--- | :--- |
| `GET /api/trades/history` | Fetch consolidated historical trade book for selected FY or date range |
| `GET /api/historical-data/nifty50-5m/status` | Check NIFTY 50 5m Firestore archive availability |
| `GET /api/historical-data/nifty50-5m/candles` | Query NIFTY 50 5m OHLCV candles for trade date window |
| `GET /api/historical-data/banknifty-5m/status` | Check BANK NIFTY 5m Firestore archive availability |
| `GET /api/historical-data/banknifty-5m/candles` | Query BANK NIFTY 5m OHLCV candles for trade date window |

---

## 3. Source File Reference

- [trade-history.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/trade-history/trade-history.component.ts)
- [trade-index-chart.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/trade-history/components/trade-index-chart/trade-index-chart.component.ts)
- [trade.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/trade.service.ts)
- [trade.models.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/models/trade.models.ts)
- [historical-data.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/historical-data.service.ts)
- [historical-data.models.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/models/historical-data.models.ts)
