# ORVBA — On Road Vehicle Breakdown Assistance Platform

![Stack](https://img.shields.io/badge/Stack-MongoDB%20%7C%20Express%20%7C%20React%2018%20%7C%20Bootstrap%205%20%7C%20Socket.IO-0f172a)
![Version](https://img.shields.io/badge/Version-3.0.0--SE-blue)
![Architecture](https://img.shields.io/badge/Architecture-3--Tier%20MVC%20%2B%20GoF%20Patterns-4f46e5)

A full-stack, real-time web application that connects stranded motorists with vetted roadside mechanics via GPS-assisted broadcast and direct dispatch, atomic first-accept-wins claiming, Socket.IO request-room chat, digital invoicing, and administrator oversight.

---

## Institutional Metadata & Team Roster

| Attribute | Details |
| :--- | :--- |
| **University & Faculty** | Faculty of Computers & Information Systems — **Egyptian Chinese University (ECU)** |
| **Course** | Software Engineering I (Phase 1 & Phase 2 Submission) |
| **Supervision** | Dr. Heba Hamdy & TA/Mariam Nasr EL Deen |
| **Documentation & Diagrams** | Original IEEE SRS in `docs/` (`ORVBA_Phase1_SRS.docx`, `ORVBA_Phase2_SRS.docx`) + Audited Submission Package in [`final_submission/`](final_submission/ORVBA_Final_Submission_Checklist.md) + 18 Draw.io Diagrams in `diagrams/` |
| **Project Tracking & Repo** | Atlassian Jira Cloud (`ORVBA` — Sprint 1–3 backlog items `43/43 Done` prior to post-audit code hardening) · [GitHub Repo](https://github.com/AbdelrahmanMuhammed2006/Software-Project) |

| Student Name | Student ID | Primary SE & Engineering Responsibilities |
| :--- | :--- | :--- |
| **Abdelrahman Mohamed** | `692400609` | System Architecture, Express MVC Backend, JWT/RefreshToken Auth, Design Patterns (`3 GoF: Singleton, Observer, Strategy` + `Delegation`), Socket.IO Real-Time Hub |
| **Yasmeen Ismail** | `692400072` | Database ERD & Specification (11 Mongoose Models + 23 Indexes), Migration/Seeding Scripts, OpenAPI 3.0 Docs, Verification & Pattern Tests |
| **Youssef Mahmoud** | `692400642` | React 18 SPA & Bootstrap 5 Responsive Portals (`UserPortalPage`, `MechanicPortalPage`, `WorkspacePage`), RoleSessionContext, Activity & Sequence Modeling |
| **Ahmed Haytham** | `692400385` | Admin Governance Center (`AdminPortalPage`, Chart.js KPIs, Background Job Logs), Use-Case Descriptions, Jira Scrum Backlog & Sprint Execution |
| **Mark Nasser** | `692400387` | Requirements Engineering, State Machine / Communication / Object Diagrams, Black-Box EP/BVA & White-Box Test Case Design, Project Poster |

---

## Applied Architectural & Design Patterns (`src/patterns/`: 3 GoF + Delegation)

1. **3-Tier Layered MVC + Front-Controller Pipeline:** React 18 SPA View → Express Versioned Router & Security Middleware (`/api/v1`) → MVC Controllers → Mongoose ODM.
2. **GoF Creational — Singleton (`src/patterns/DatabaseManager.js`):** Private constructor guard + `DatabaseManager.getInstance()` ensures idempotent shared MongoDB connection management.
3. **GoF Behavioral (+ Singleton) — Observer (`src/patterns/RealtimeEventHub.js`):** `RealtimeEventHub.getInstance()` maintains registered `IEventObserver` instances (`SocketObserver` & `SseObserver`), enforces JWT+DB handshake and `request:join` room participant authorization, and enforces explicit `targetIds` scoping.
4. **GoF Behavioral — Strategy (`src/patterns/DispatchMatcher.js`):** `DispatchMatcher` delegates nearby mechanic scoring to interchangeable `IMatchingStrategy` implementations (`GeoHaversineStrategy` enforcing strict radius when GPS coordinates exist, and `TextOverlapStrategy`).
5. **Delegation-Based Design (`src/patterns/OtpDeliveryService.js`):** Non-GoF architectural delegation where `OtpDeliveryService` delegates 6-digit CSPRNG OTP transmission to `IOtpSender` delegates (`SmtpOtpSender` or `DemoOtpSender`).

---

## Core Modules (6 Implemented Modules)

1. **User Role Management & RBAC Security Module:** Role-isolated portals (`User`, `Mechanic`, `Admin`), JWT (`1h`) + rotating SHA-256 `RefreshToken` (`7d`), DB-backed account status verification on HTTP/SSE/Socket, instant WebSocket disconnect on Mechanic block, `8+` char password enforcement, and 5-attempt CSPRNG OTP lockout.
2. **Account & Mechanic Profile Manipulation Module:** Registration, profile/vehicle updates, password rotation, and canonical `sortBy` (`rating | jobs | distance`) Haversine + token search filtering (`status='Allowed'`, `isAvailable=true`).
3. **Service Resource & Category Control Module:** Admin CRUD for `ServiceCategory`, magic-byte verified diagnostic photo `Attachment` uploads (Multer) streamed exclusively via participant-authorized `GET /api/v1/attachments/:id/file` (no public static `/uploads`), `Request` records, digital `Payment` invoices, and general `Feedback` moderation.
4. **Real-Time Dispatch, Claiming & Scheduling Module:** Broadcast dispatch with `expiresAt` TTL + Direct mechanic booking, conditional `findOneAndUpdate` atomic claim locking, `Pending -> Accepted -> In Progress -> Completed` state transitions (`Cancelled` / `Declined` terminals), and background job worker (`JobLog`).
5. **Operational Analytics & KPI Reporting Module:** Live Admin KPI counters, Chart.js breakdowns (status, urgency, mechanic distribution), and JSON database export (`npm run db:export`).
6. **Live Notification & Email Module:** Socket.IO rooms + SSE stream observers (`broadcast:new`, `broadcast:removed`, `request:updated`, `chat:message`, `payment:updated`, `admin:refresh`) and Nodemailer OTP emails.

---

## Project Layout

- `client/` — React 18 + Vite + Bootstrap 5 responsive multi-portal frontend
- `src/patterns/` — Explicit GoF OOP Design Pattern implementations (`DatabaseManager`, `RealtimeEventHub`, `DispatchMatcher`, `OtpDeliveryService`)
- `src/models/` — 11 Mongoose collections (`Admin`, `User`, `Mechanic`, `ServiceCategory`, `Request`, `Message`, `Attachment`, `Payment`, `Feedback`, `RefreshToken`, `JobLog`)
- `src/controllers/`, `src/routes/`, `src/middleware/`, `src/services/` — Express MVC API (`/api/v1`)
- `diagrams/phase1/` & `diagrams/phase2/` — 18 Draw.io (`.drawio`) UML & Architecture diagrams (including Bonus Communication & Object UMLs)
- `docs/` — Original baseline Phase 1 & Phase 2 IEEE SRS (`.docx`), A1 Project Poster, `WIREFRAMES.md`, and 13 captures in `docs/report_assets/`
- `final_submission/` — Audited final SRS copies, updated A1 Poster (`.pdf` / `.png`), Audit Report, File Change Log, Requirements Traceability, Test Execution Report, and Submission Checklist
- `tests/` — Automated unit, config, security, hardening regression, OpenAPI, sample-dataset, design pattern, and DB integration test suites (`47` passing tests)

---

## Testing Methodology, Setup & Verification (`47 / 47` Automated Passed)

```bash
npm install
npm run build
npm run migrate
npm test
npm start
```

### How Testing Is Conducted
- **Automated Runner (`npm test` -> `tests/run-tests.js`):** Probes MongoDB at `127.0.0.1:27017` and runs all `7` Node native test suites (`47` automated assertions; if MongoDB is absent locally, `ORVBA_SKIP_DB_INTEGRATION_TESTS=1` safely skips only DB-dependent integration suites):
  1. `tests/app.test.js` (`20` Live Integration Tests): Full Express + Socket.IO workflows against MongoDB (RBAC, NoSQL sanitization, rotating `RefreshToken`, Pending mechanic lock, Multer uploads + private attachment streaming, concurrent atomic claim `200`/`409` race, participant-locked chat, duplicate-pay `409` guard, ratings, OTP reset, job queue, Admin telemetry).
  2. `tests/config.test.js` (`7` Unit Tests): Startup credentials, HTTPS CORS allowlists, Codespaces loopback guard, and production non-public MongoDB checks.
  3. `tests/openapi.test.js` (`2` Contract Tests): Verifies 1:1 OpenAPI 3.0.3 parity across all `61` versioned `/api/v1` Express routes and path params.
  4. `tests/patterns.test.js` (`5` Design Pattern & BVA Security Tests): Tests `DatabaseManager` Singleton guard, `RealtimeEventHub` Observer subscribe/unsubscribe, `DispatchMatcher` Strategy switching, `OtpDeliveryService` Delegation, `>=8`-char passwords, and 5th-attempt HTTP `429` OTP lockout.
  5. `tests/sampleDb.test.js` (`4` Schema Tests): Validates `database/orvba_web_database.json` across all `11` collections with Mongoose `validateSync()` & FK integrity.
  6. `tests/security.test.js` (`2` Security Tests): Production SMTP-absent `503` guard and SHA-256 OTP hash verification.
  7. `tests/security_hardening.test.js` (`7` Hardening Regression Tests, `TC-46..TC-52`): Empty `emitToMechanics` guard, targeted nearby broadcast scoping, Socket.IO `request:join` participant auth, attachment magic-byte/anti-hijack/private file download auth, canonical `sortBy`, live mechanic block revocation, and oversized upload cleanup + SSE role auth.
- **CI/CD Gate (`.github/workflows/ci-cd.yml`):** GitHub Actions runs `npm ci`, `npm run build`, `npm run migrate`, and `npm test` against `mongo:7` on every push to `main`.
- **Manual End-to-End Walkthrough (`TC-41..TC-45` — Pending Post-Hardening Video):** Five manual browser E2E scenarios (`/workspace` split view, BVA UI hints, `375px` mobile layout, 5-attempt OTP lockout UI, full chat/pay/rate loop) require an updated screen recording captured after Stage 2–6 hardening before marking `PASSED`.

> Configure `.env` using `.env.example` (`MONGO_URI`, `JWT_SECRET`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `CORS_ORIGINS`) before running `npm run migrate`, `npm start`, or full DB integration tests.
