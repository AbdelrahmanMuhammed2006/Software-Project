# ORVBA — Requirements Traceability Matrix

Maps every Functional Requirement (`FR-01..FR-33`), Non-Functional Requirement (`NFR-*`), Business Rule (`BR-01..BR-04, BR-10..BR-15`), and Use Case (`UC-01..UC-21 + UC-14a`) directly to verified backend, frontend, and test evidence.

---

## 1. Functional Requirements Traceability (`FR-01` .. `FR-33`)

| FR ID | Requirement Summary | Use Case(s) | Backend Module / Endpoint | Frontend Component | Test Verification | Status |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `FR-01` | User & Mechanic registration (`8+` char password, bcrypt) | `UC-01` | `POST /api/v1/user\|mechanic/auth/register` (`userController`, `mechanicController`) | `AuthPanel.jsx` | `TC-04`, `TC-08`, `TC-33`, (`TC-42` Manual UI pending re-verify) | **Implemented & Automated** |
| `FR-02` | Login issuing 1h JWT + rotating 7d SHA-256 `RefreshToken` | `UC-02` | `POST /api/v1/*/auth/login`, `/auth/refresh` (`auth.js`, `RefreshToken.js`) | `RoleSessionContext.jsx`, `AuthPanel.jsx` | `TC-04`, `TC-05` | **Implemented & Automated** |
| `FR-03` | Logout revoking active RefreshToken | `UC-03` | `POST /api/v1/*/auth/logout` | `Navbar.jsx`, `RoleSessionContext.jsx` | `TC-05`, `TC-07` | **Implemented & Automated** |
| `FR-04` | DB-backed role & status RBAC across HTTP/SSE/Socket | `UC-02..UC-21` | `src/middleware/auth.js` (`createRoleAuth`, `verifyAccountStatus`) | `ProtectedPortalGuard.jsx` | `TC-07`, `TC-08`, `TC-20`, `TC-48`, `TC-51`, `TC-52` | **Implemented & Automated** |
| `FR-05` | Single-session `sessionStorage` + opt-in Remember Me | `UC-02` | `RoleSessionContext.jsx` isolated per-role storage keys | `WorkspacePage.jsx`, `RoleSessionContext.jsx` | `TC-41` (Manual E2E pending re-verify; code verified) | **Implemented** |
| `FR-06` | Profile view & update (`User` / `Mechanic` / `Admin`) | `UC-05` | `GET/PUT /api/v1/user\|mechanic/profile`, `PUT /admin/password` | `UserPortalPage.jsx`, `MechanicPortalPage.jsx`, `AdminPortalPage.jsx` | `TC-20` | **Implemented & Automated** |
| `FR-07` | Forgot-password CSPRNG 6-digit OTP request | `UC-04` | `POST /api/v1/user\|mechanic/auth/forgot-password`, `OtpDeliveryService.js` | `AuthPanel.jsx` | `TC-19`, `TC-32`, `TC-39`, `TC-40` | **Implemented & Automated** |
| `FR-08` | OTP password reset + 5-attempt `429` lockout | `UC-04` | `POST /api/v1/user\|mechanic/auth/reset-password`, `helpers.js` | `AuthPanel.jsx` | `TC-19`, `TC-34`, `TC-40`, (`TC-44` Manual pending) | **Implemented & Automated** |
| `FR-09` | Production SMTP guard (`503` if unconfigured) | `UC-04` | `OtpDeliveryService.js` (`SmtpOtpSender`, `runtime.js`) | Error alert in `AuthPanel.jsx` | `TC-39` | **Implemented & Automated** |
| `FR-10` | Public active `ServiceCategory` listing | `UC-06`, `UC-07` | `GET /api/v1/categories` (`publicRoutes.js`) | `UserPortalPage.jsx` | `TC-03` | **Implemented & Automated** |
| `FR-11` | Filtered mechanic discovery (`search`, `categoryId`, `sortBy`) | `UC-06` | `GET /api/v1/user/mechanics` (`userController`, `DispatchMatcher`) | `UserPortalPage.jsx` | `TC-16`, `TC-47`, `TC-50` | **Implemented & Automated** |
| `FR-12` | Create Broadcast SOS with radius & target `mechanicIds` | `UC-07` | `POST /api/v1/user/requests/broadcast` (`userController`) | `UserPortalPage.jsx` | `TC-10`, `TC-11`, `TC-46`, `TC-47` | **Implemented & Automated** |
| `FR-13` | Create Direct booking to eligible `BR-10` mechanic | `UC-07` | `POST /api/v1/user/requests/direct` (`userController`) | `UserPortalPage.jsx` | `TC-16` | **Implemented & Automated** |
| `FR-14` | Diagnostic photo upload & authorized private file streaming | `UC-07`, `UC-13` | `POST /api/v1/uploads`, `GET /api/v1/attachments/:id/file` (`upload.js`, `chatPaymentController`) | `UserPortalPage.jsx`, `MechanicPortalPage.jsx`, `AttachmentModal.jsx` | `TC-09`, `TC-49`, `TC-52` | **Implemented & Automated** |
| `FR-15` | Track owned User requests & history | `UC-08` | `GET /api/v1/user/requests` (`userController`) | `UserPortalPage.jsx` | `TC-10..TC-15` | **Implemented & Automated** |
| `FR-16` | Cancel `'Pending'` User requests + scoped `broadcast:removed` | `UC-08` | `DELETE /api/v1/user/requests/:id` (`userController`) | `UserPortalPage.jsx` | `TC-15` | **Implemented & Automated** |
| `FR-17` | Submit 1–5 star rating on `'Completed'` job updating Mechanic average | `UC-09` | `POST /api/v1/user/requests/:id/rate` (`userController`) | `UserPortalPage.jsx` | `TC-14` | **Implemented & Automated** |
| `FR-18` | Mechanic Online/Offline availability toggle (`Allowed` guard) | `UC-10` | `PATCH /api/v1/mechanic/availability` (`mechanicController`) | `MechanicPortalPage.jsx` | `TC-08`, `TC-16`, `TC-51` | **Implemented & Automated** |
| `FR-19` | View eligible nearby broadcast feed (`expiresAt > now`, no open fallback) | `UC-11` | `GET /api/v1/mechanic/broadcasts` (`mechanicController`) | `MechanicPortalPage.jsx` | `TC-10`, `TC-11`, `TC-15`, `TC-47` | **Implemented & Automated** |
| `FR-20` | Atomic first-accept-wins broadcast claim (`200` vs `409`) | `UC-11` | `POST /api/v1/mechanic/broadcasts/:id/accept` (`Request.findOneAndUpdate`) | `MechanicPortalPage.jsx` | `TC-11` | **Implemented & Automated** |
| `FR-21` | Dismiss individual broadcast alert (`$addToSet: declinedBy`) | `UC-11` | `POST /api/v1/mechanic/broadcasts/:id/dismiss` (`mechanicController`) | `MechanicPortalPage.jsx` | `TC-15` | **Implemented & Automated** |
| `FR-22` | Validated Request status transitions (`In Progress`, `Completed`, `Declined`) | `UC-12` | `PATCH /api/v1/mechanic/requests/:id/status` (`mechanicController`) | `MechanicPortalPage.jsx` | `TC-14` | **Implemented & Automated** |
| `FR-23` | Participant-locked chat history & message creation | `UC-13` | `GET/POST /api/v1/chat/:requestId/messages` (`chatPaymentController`) | `ChatModal.jsx` | `TC-12` | **Implemented & Automated** |
| `FR-24` | Participant-guarded Socket.IO rooms & SSE event stream | `UC-13`, `UC-11`, `UC-14` | `RealtimeEventHub.js`, `realtime.js`, `eventRoutes.js` | `socket.js`, `ChatModal.jsx` | `TC-10`, `TC-11`, `TC-46`, `TC-48`, `TC-51`, `TC-52` | **Implemented & Automated** |
| `FR-25` | Mechanic digital invoice upsert (`Amount >= 1`, `USD/EGP/EUR`) | `UC-14a` | `POST /api/v1/requests/:requestId/invoice` (`chatPaymentController`) | `MechanicPortalPage.jsx` | `TC-13` | **Implemented & Automated** |
| `FR-26` | Scoped Socket.IO / SSE notification delivery (`<= 1s` target) | `UC-07`, `UC-11`, `UC-13` | `RealtimeEventHub.js` (`emitToRequestRoom`, `emitToUser`, `emitToMechanic`, `emitToMechanics`) | Portal Hooks & `ChatModal.jsx` | `TC-10`, `TC-11`, `TC-46`, `TC-47`, `TC-48` | **Implemented & Automated** |
| `FR-27` | Atomic single-settlement invoice checkout (`Pending` -> `Paid`, `409` dup guard) | `UC-14` | `POST /api/v1/payments/:paymentId/pay` (`Payment.findOneAndUpdate`, `crypto.randomInt`) | `UserPortalPage.jsx` | `TC-13` | **Implemented & Automated** |
| `FR-28` | Platform feedback submission (`General`, `Bug Report`, `Suggestion`, `Service Quality`) | `UC-15` | `POST /api/v1/user\|mechanic/feedback` (`Feedback.js`) | `UserPortalPage.jsx`, `MechanicPortalPage.jsx` | `TC-19` | **Implemented & Automated** |
| `FR-29` | Admin KPI overview & Chart.js dataset aggregation | `UC-21` | `GET /api/v1/admin/overview` (`adminController`) | `AdminPortalPage.jsx`, `AdminCharts.jsx` | `TC-18` | **Implemented & Automated** |
| `FR-30` | Admin paginated audit views with escaped regex search | `UC-18` | `GET /api/v1/admin/users\|mechanics\|requests\|payments\|feedback` | `AdminPortalPage.jsx` | `TC-18` | **Implemented & Automated** |
| `FR-31` | Admin mechanic vetting (`Allowed`/`Blocked`/`Pending` + live socket disconnect) | `UC-16` | `PATCH /api/v1/admin/mechanics/:id/status` | `AdminPortalPage.jsx` | `TC-08`, `TC-20`, `TC-51` | **Implemented & Automated** |
| `FR-32` | Admin category CRUD & inappropriate feedback deletion | `UC-17`, `UC-19` | `POST/DELETE /api/v1/admin/categories`, `DELETE /api/v1/admin/feedback/:id` | `AdminPortalPage.jsx` | `TC-03`, `TC-19` | **Implemented & Automated** |
| `FR-33` | Background job worker (stale broadcast auto-expiry + `JobLog` audit) | `UC-20` | `POST /api/v1/admin/jobs/run`, `GET /api/v1/admin/jobs`, `jobQueue.js` | `AdminPortalPage.jsx` | `TC-17` | **Implemented & Automated** |

---

## 2. Non-Functional Requirements & Business Rules

| Rule / NFR | Specification Target / Constraint | Enforcement Mechanism | Verification Basis | Status |
| :--- | :--- | :--- | :--- | :--- |
| `BR-01..BR-04` | Email uniqueness, bcrypt>=8 passwords, SHA-256 RefreshToken rotation, OTP 6-digit + 5-attempt lock | Mongoose unique indexes, `auth.js`, `RefreshToken.js`, `helpers.js` | `TC-04`, `TC-05`, `TC-19`, `TC-33`, `TC-34`, `TC-40` | **Verified (Automated)** |
| `BR-10..BR-15` | Allowed+Online gating, owner/assigned-mech room lock, atomic claim, Pending-only cancel, atomic single pay, Completed-only 1..5 rating | `DispatchMatcher.js`, `realtime.js`, `Request.findOneAndUpdate`, `Payment.findOneAndUpdate` | `TC-08`, `TC-11`, `TC-12..15`, `TC-47..48`, `TC-51` | **Verified (Automated)** |
| `NFR-P1..P2` | REST `< 500 ms` target & real-time push `<= 1 s` target | Indexed MongoDB queries, Socket.IO/SSE event bus | Target SLA; functional test suite passes in `8.89s` total (no standalone load benchmark run yet) | **Design Target (No Load Test Run)** |
| `NFR-P3` | Deterministic concurrency under simultaneous claim / pay races | Conditional atomic `findOneAndUpdate` | `TC-11` & `TC-13` (`200` winner + `409` loser) | **Verified (Automated)** |
| `NFR-SEC1..2` | Helmet, strict CORS, NoSQL sanitize, DB-backed RBAC, magic-byte check, private `/api/v1/attachments/:id/file` | `security.js`, `auth.js`, `upload.js`, `realtime.js`, `server.js` | `TC-06`, `TC-07`, `TC-21..27`, `TC-39..40`, `TC-46..52` | **Verified (Automated)** |
| `NFR-Q1..Q2` | Responsive Bootstrap 5 UI (`>=320px`) & 3 GoF Patterns + Delegation modularity | `client/src/styles/app.css`, `src/patterns/*.js` | `vite build` + CSS audit + `TC-30..32`; manual `375px` visual check pending video (`TC-43`) | **Code/Build Verified; Manual Video Pending** |
