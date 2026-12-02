# User Authentication, Sessions & Role-Based Access Control (RBAC)

This document covers application-level login, indefinite persistent sessions, token refresh interception, route guards, and role-based access control in **Dhan Trader Pro UI**.

---

## 1. Overview & Capabilities

- **Dark-Mode Material 3 Login Screen** (`/login`): Username and password authentication backed by Google Cloud Firestore (`users` collection). Zero default credentials, hints, or pre-filled passwords are displayed anywhere in the UI.
- **Indefinite Persistent Sessions ("Stay Logged In")**:
  - **Access Token**: Stateless HS256 JWT (30-day TTL) sent via `Authorization: Bearer <accessToken>`.
  - **Refresh Token**: Long-lived cryptographically secure token (365-day TTL) stored in `localStorage` (`dhan_access_token`, `dhan_refresh_token`, `dhan_user`) and synced with Firestore.
  - Sessions persist across browser restarts and tab closures until the user explicitly clicks **Sign Out** or clears browser site data.
- **Silent Background Token Refresh**: `userAuthInterceptor` intercepts HTTP `401 Unauthorized` responses, silently refreshes the access token via `POST /api/user-auth/refresh`, and replays the failed request seamlessly.
- **Role-Based Access Control (RBAC)**:
  - Roles: `admin`, `trader`, and `viewer`.
  - Sensitive operations (placing/cancelling orders, conditional alerts, lot size & master data updates, historical data sync, liquidity sweep cron/cancel/simulate, and user/session CRUD) require the `admin` role (`userAuthService.isAdmin()`).
  - Non-admin users see clear read-only indicators and admin-only sections (such as User Management in Settings) are hidden.

---

## 2. Route Protection & Layout Behavior

- **`authGuard`**: Protects workspace routes (`/`, `/positions`, `/trades`, `/liquidity-sweep`, `/settings`). Unauthenticated visitors are redirected to `/login`.
- **`guestGuard`**: Protects `/login`, redirecting already-authenticated users to `/`.
- **Conditional App Header**: `<app-header>` in [app.html](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/app.html) renders only when `isAuthenticated()` is `true`.

---

## 3. API Endpoints Consumed

| Method & Endpoint | Purpose |
| :--- | :--- |
| `POST /api/user-auth/login` | Authenticate credentials and issue access + refresh tokens |
| `POST /api/user-auth/refresh` | Renew access token silently using stored refresh token |
| `POST /api/user-auth/logout` | Revoke active refresh token session on sign-out |
| `GET /api/user-auth/users` | List workspace users (Admin only) |
| `POST /api/user-auth/users` | Create a new user account (Admin only) |
| `PUT /api/user-auth/users/:username` | Update user role or reset password (Admin only) |
| `DELETE /api/user-auth/users/:username` | Delete a user account (Admin only) |
| `GET /api/user-auth/all-sessions` | List active device sessions across users (Admin only) |
| `DELETE /api/user-auth/sessions?othersOnly=true` | Revoke all other sessions for current user |
| `DELETE /api/user-auth/users/:username/sessions` | Revoke all active sessions for a user (Admin only) |
| `DELETE /api/user-auth/users/:username/sessions/:sessionId` | Revoke a specific session (Admin only) |

---

## 4. Source File Reference

- [login.component.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/auth/login/login.component.ts)
- [login.component.html](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/auth/login/login.component.html)
- [login.component.scss](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/features/auth/login/login.component.scss)
- [user-auth.service.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/api/user-auth.service.ts)
- [user-auth.models.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/models/user-auth.models.ts)
- [auth.guard.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/guards/auth.guard.ts)
- [user-auth.interceptor.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/core/interceptors/user-auth.interceptor.ts)
- [app.routes.ts](file:///Users/sarangsaraf/git/dhan-trader-ui/src/app/app.routes.ts)
