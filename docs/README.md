# Dhan Trader Pro UI — Feature Documentation Index

Comprehensive documentation for every feature available in **Dhan Trader Pro UI** (`dhan-trader-ui`) and its integration with **Dhan Trader Backend API v2.0.0** (`dhan-trader-api`).

---

## Feature Guides

| Feature | Route(s) | Documentation |
| :--- | :--- | :--- |
| **User Authentication, Sessions & RBAC** | `/login`, guarded routes | [AUTHENTICATION_AND_RBAC.md](file:///Users/sarangsaraf/git/dhan-trader-ui/docs/AUTHENTICATION_AND_RBAC.md) |
| **Live Monitor, Conditional Alerts & Spotlight Search** | `/`, `Ctrl + K` | [LIVE_MONITOR_AND_ALERTS.md](file:///Users/sarangsaraf/git/dhan-trader-ui/docs/LIVE_MONITOR_AND_ALERTS.md) |
| **Positions, Portfolio P&L & Order Book** | `/positions` (`/portfolio`) | [POSITIONS_AND_ORDER_BOOK.md](file:///Users/sarangsaraf/git/dhan-trader-ui/docs/POSITIONS_AND_ORDER_BOOK.md) |
| **Historical Trade Book & 5m Index Chart Overlay** | `/trades` | [TRADE_HISTORY_AND_CHARTS.md](file:///Users/sarangsaraf/git/dhan-trader-ui/docs/TRADE_HISTORY_AND_CHARTS.md) |
| **Liquidity Sweep Strategy & Cloud Scheduler Monitor** | `/liquidity-sweep` | [LIQUIDITY_SWEEP.md](file:///Users/sarangsaraf/git/dhan-trader-ui/docs/LIQUIDITY_SWEEP.md) |
| **Settings, Master Sync, Dhan Token & Telegram** | `/settings`, Header Modals | [SETTINGS_AND_MASTER_SYNC.md](file:///Users/sarangsaraf/git/dhan-trader-ui/docs/SETTINGS_AND_MASTER_SYNC.md) |

---

## Shared Cross-Cutting Capabilities

- **Environment & Local Backend Routing** (`apiPrefixInterceptor`): Local dev/preview (`localhost`, `127.0.0.1`, `*.local`) routes strictly to `http://127.0.0.1:8000`; cloud deployments route to the GCP Cloud Run backend.
- **Section-Level Error Handling** (`SectionErrorComponent`): Isolates backend errors per card/panel with interactive **Retry** buttons while keeping the app shell intact.
- **Cross-Device Responsive UI**: Desktop navigation tabs, tablet compact header, and fixed mobile bottom navigation bar (`<= 768px`) with mobile card views for tables.
- **Indian Market Formatting Pipes**: `CurrencyInrPipe` (`₹` Indian numbering) and `IstDatePipe` (`Asia/Kolkata` timestamps).
