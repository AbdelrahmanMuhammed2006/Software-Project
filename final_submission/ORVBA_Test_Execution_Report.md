# ORVBA — Test Execution Report

**Execution Timestamp:** December 9, 2026 (Post-Edit Final Verification)  
**Environment:** Windows PowerShell / Node.js `v26.14.0` / Live Local MongoDB (`127.0.0.1:27017`) / Vite `v6.4.6`

---

## 1. Executed Commands & Observed Outcomes

### A. Production Frontend Build (`npm run build`)
- Command: `npm run build` (`vite build`)
- Observed Result: **EXIT CODE 0** — `87` modules transformed in `2.65s`.
- Output Bundle:
  - `dist/index.html` (`0.73 kB`)
  - `dist/assets/index-B-fd42Gf.css` (`3.14 kB`)
  - `dist/assets/index-Cr9p0h5W.js` (`491.10 kB`)

### B. Full Automated Test Suite (`npm test`)
- Command: `npm test` (`node tests/run-tests.js`)
- Observed Summary: **`47 / 47` tests PASSED (`0` failed, `0` skipped, `0` cancelled, duration `6672.8568ms`)**

| Suite File | Cases | Observed Passing Cases & Timing Details |
| :--- | :--- | :--- |
| [tests/app.test.js](file:///e:/software%20final%20project/tests/app.test.js) | `TC-01 .. TC-20` (20 tests) | **20 / 20 PASSED** (`3660.9915ms` total suite) against live Express + Socket.IO + MongoDB. Includes Test #9 updated for `/api/v1/attachments/:id/file` authorization (`401`/`200`) and disabled static `/uploads`. |
| [tests/config.test.js](file:///e:/software%20final%20project/tests/config.test.js) | `TC-21 .. TC-27` (7 tests) | **7 / 7 PASSED** — startup credentials, HTTPS CORS allowlists, Codespaces loopback check, public MongoDB guard, JWT fallback ban, prod seed rejection. |
| [tests/openapi.test.js](file:///e:/software%20final%20project/tests/openapi.test.js) | `TC-28 .. TC-29` (2 tests) | **2 / 2 PASSED** — 1:1 OpenAPI 3.0.3 parity across all **61** registered `/api/v1` Express routes (including `/api/v1/attachments/{id}/file`) and health/server blocks. |
| [tests/patterns.test.js](file:///e:/software%20final%20project/tests/patterns.test.js) | `TC-30 .. TC-34` (5 tests) | **5 / 5 PASSED** — `DatabaseManager` Singleton guard, `RealtimeEventHub` Observer subscribe/unsubscribe, `DispatchMatcher` Strategy swap, `OtpDeliveryService` Delegation, min-8 password + 5th-attempt `429` OTP lockout. |
| [tests/sampleDb.test.js](file:///e:/software%20final%20project/tests/sampleDb.test.js) | `TC-35 .. TC-38` (4 tests) | **4 / 4 PASSED** — synthetic 11-collection schema validation (`validateSync()`) and FK integrity. |
| [tests/security.test.js](file:///e:/software%20final%20project/tests/security.test.js) | `TC-39 .. TC-40` (2 tests) | **2 / 2 PASSED** — production SMTP-absent `503` guard + SHA-256 OTP reset token verification. |
| [tests/security_hardening.test.js](file:///e:/software%20final%20project/tests/security_hardening.test.js) | `TC-46 .. TC-52` (7 tests) | **7 / 7 PASSED** (`4327.0497ms` total suite):<br>• `TC-46`: empty & undefined `emitToMechanics` targets never broadcast globally (`2.53ms`)<br>• `TC-47`: targeted broadcast reaches only eligible nearby mechanic (excludes offline, blocked, wrong category, far) (`365.76ms`)<br>• `TC-48`: Socket.IO `request:join` rejects pending targets, unrelated users, malformed/missing/cancelled IDs; allows only owner & assigned mechanic (`325.77ms`)<br>• `TC-49`: attachment uploads enforce participant auth, magic bytes, anti-hijack & private file download control (`342.79ms`)<br>• `TC-50`: canonical `sortBy` sorts mechanics cleanly & rejects invalid `sortBy` (`35.48ms`)<br>• `TC-51`: blocking a mechanic revokes live HTTP/SSE/Socket access immediately (`48.08ms`)<br>• `TC-52`: rejects oversized (`>5MB`) uploads without leaving disk files & enforces SSE role auth (`144.04ms`) |

### C. Disk Hygiene Check (`uploads/`)
- Observed `Get-ChildItem -Name uploads`: **`.gitkeep` only** (zero leftover uploaded test/spoofed artifacts remain on disk).

---

## 2. Manual Browser E2E Scenarios & Pending Items (`TC-41 .. TC-45`)

| Case ID | Scenario | Status | Verification Gap / Notes |
| :--- | :--- | :--- | :--- |
| `TC-41` | 3-Pane Split Workspace Dispatch (`/workspace`) | **PENDING RE-VERIFICATION** | An older screen recording existed from Dec 7 (`12/07`) outside the repo prior to Stage 2–6 hardening; must be re-run & recorded against the final code build. |
| `TC-42` | BVA Registration Validation UI (`7` vs `8` chars) | **PENDING RE-VERIFICATION** | Backend `>=8` char check is automated in `TC-33`; live UI capture requires fresh post-fix video. |
| `TC-43` | Mobile Responsive Layout (`375px` / `<=420px`) | **PENDING RE-VERIFICATION** | Verified via CSS media query audit (`app.css`) + `vite build`; live mobile browser capture needed after hardening CSS updates. |
| `TC-44` | OTP 5-Attempt Lockout Flow UI | **PENDING RE-VERIFICATION** | Backend 5th-attempt `429` lockout is automated in `TC-34`; UI click-through capture needs fresh video. |
| `TC-45` | Live Chat + Blob Attachment Preview + Invoice + Rating Flow | **PENDING RE-VERIFICATION** | Must be re-recorded showing new `AttachmentModal.jsx` Blob preview over `/api/v1/attachments/:id/file` and Socket.IO `request:join` flow. |

---

## 3. Non-Functional Performance Boundaries (`NFR-P1` .. `NFR-P3`)

- **`NFR-P1` (`< 500 ms` REST) & `NFR-P2` (`<= 1 s` push):** Specified design targets; no standalone load test (e.g., k6/Artillery) was executed in this audit.
- **`NFR-P3` (Claim/Pay Race Determinism):** Verified via automated concurrent execution in `TC-11` (`200` winner vs `409` loser) and `TC-13` (`200` vs `409` duplicate pay).
