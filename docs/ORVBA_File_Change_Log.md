# ORVBA — File Change Log

All modified or newly created code, test, documentation, diagram, and submission files across Stages 1–9. Old/duplicate documentation artifacts (`docs/ORVBA_Project_Poster.png`, `docs/WIREFRAMES.md`, and the temporary `final_submission/` staging copy) were consolidated cleanly into [`docs/`](file:///e:/software%20final%20project/docs).

## 1. Backend Source Files Modified

| File | Summary of Changes |
| :--- | :--- |
| [server.js](file:///e:/software%20final%20project/server.js) | Removed public `app.use('/uploads', express.static(uploadDir))`; removed Socket.IO wildcard `true` CORS bypass by passing validated CORS options. |
| [src/middleware/auth.js](file:///e:/software%20final%20project/src/middleware/auth.js) | Added async DB-backed `verifyAccountStatus(decoded)` checking user/mechanic/admin existence and `Mechanic.status === 'Allowed'`; updated `createRoleAuth`; exported `requireAnyRole`. |
| [src/middleware/upload.js](file:///e:/software%20final%20project/src/middleware/upload.js) | Added `ALLOWED_MIME_EXTS` extension-to-MIME enforcement, `validateImageMagicBytes` (PNG/JPEG/GIF/WEBP headers), `safeUnlink`, and `resolveSafeUploadPath`. |
| [src/patterns/RealtimeEventHub.js](file:///e:/software%20final%20project/src/patterns/RealtimeEventHub.js) | Enforced server-side `verifySocketAccount` & `authorizeRequestJoin` on Socket.IO handshake and `request:join`; blocked empty `emitToMechanics` fallback to `role:mechanic`; added `disconnectAccount`; removed static wildcard CORS fallback. |
| [src/patterns/DispatchMatcher.js](file:///e:/software%20final%20project/src/patterns/DispatchMatcher.js) | Replaced `all_online` fallback in `finalizeMatches` with `{ scope: 'none', matches: [] }`; restricted `GeoHaversineStrategy` to enforce strict `<= radiusKm` when both request and mechanic carry valid coordinates. |
| [src/services/realtime.js](file:///e:/software%20final%20project/src/services/realtime.js) | Wired `verifyAccountStatus` and `authorizeRequestJoin` into `RealtimeEventHub.initSocketServer`, enforcing ObjectId validity, active status, and owner/assigned-mechanic participant check. |
| [src/services/helpers.js](file:///e:/software%20final%20project/src/services/helpers.js) | Added `escapeRegex(value)` helper to neutralize regex metacharacters in search filters. |
| [src/services/jobQueue.js](file:///e:/software%20final%20project/src/services/jobQueue.js) | Scoped `expireStaleBroadcasts` `broadcast:removed` emissions to each expired request's `targetMechanicIds`. |
| [src/routes/publicRoutes.js](file:///e:/software%20final%20project/src/routes/publicRoutes.js) | Registered authenticated attachment streaming endpoint `GET /api/v1/attachments/:id/file` behind `requireAnyRole`. |
| [src/controllers/chatPaymentController.js](file:///e:/software%20final%20project/src/controllers/chatPaymentController.js) | Added magic-byte check & error `safeUnlink` in `uploadAttachment`; enforced request participant / uploader ownership checks; served files via authorized `getAttachmentFile` (`X-Content-Type-Options: nosniff`); blocked messages on `Cancelled`/`Declined` requests; switched `payInvoice` `TXN-*` suffix to `crypto.randomInt`. |
| [src/controllers/userController.js](file:///e:/software%20final%20project/src/controllers/userController.js) | Canonicalized `sortBy` (`rating\|jobs\|distance`, `sort` alias, `400` on invalid value) & repaired sort behavior; added `resolveOwnedAttachments`; verified active `ServiceCategory` and filtered broadcast candidates by category when specified; scoped `cancelRequest` `broadcast:removed` to `targetMechanicIds`. |
| [src/controllers/mechanicController.js](file:///e:/software%20final%20project/src/controllers/mechanicController.js) | Enforced `Allowed` status in `toggleAvailability`; removed `noTargetsRecorded` open fallback & pre-claim `customerPhone` leak in `getBroadcastFeed`; added `isAvailable`, `expiresAt`, and `declinedBy` guards in `acceptBroadcastRequest`; scoped `broadcast:removed` to peers. |
| [src/controllers/adminController.js](file:///e:/software%20final%20project/src/controllers/adminController.js) | Applied `escapeRegex` to search queries; invoked `realtime.disconnectAccount('mechanic', mechanicId)` when status transitions away from `'Allowed'`. |
| [src/models/Feedback.js](file:///e:/software%20final%20project/src/models/Feedback.js) | Added `{ createdAt: -1 }` and `{ senderRole: 1, createdAt: -1 }` indexes. |
| [src/docs/openapi.json](file:///e:/software%20final%20project/src/docs/openapi.json) | Documented `GET /api/v1/attachments/{id}/file` (bringing total documented paths/routes to **61**) and canonical `sortBy` query parameter. |

## 2. Frontend Source Files Created / Modified

| File | Summary of Changes |
| :--- | :--- |
| [client/src/components/AttachmentModal.jsx](file:///e:/software%20final%20project/client/src/components/AttachmentModal.jsx) | **(New)** Modal component fetching private attachments via authenticated `Authorization: Bearer` `fetch` and rendering via `URL.createObjectURL` Blob URLs cleanly revoked on close. |
| [client/src/components/ChatModal.jsx](file:///e:/software%20final%20project/client/src/components/ChatModal.jsx) | Added Socket.IO `request:join_error` listener to surface room authorization denial cleanly in UI state. |
| [client/src/pages/UserPortalPage.jsx](file:///e:/software%20final%20project/client/src/pages/UserPortalPage.jsx) | Switched mechanic search query param to canonical `sortBy`; integrated `AttachmentModal` for authenticated attachment preview. |
| [client/src/pages/MechanicPortalPage.jsx](file:///e:/software%20final%20project/client/src/pages/MechanicPortalPage.jsx) | Integrated `AttachmentModal` for authenticated attachment preview. |
| [client/src/styles/app.css](file:///e:/software%20final%20project/client/src/styles/app.css) | Added `<=420px` and `<=320px` responsive overflow/wrap hardening for badges, tables, and action buttons. |

## 3. Automated Tests & Runner Modified / Created

| File | Summary of Changes |
| :--- | :--- |
| [tests/app.test.js](file:///e:/software%20final%20project/tests/app.test.js) | Updated Test `#9` (`TC-09`) to verify authorized `GET /api/v1/attachments/:id/file` streaming (`401` unauthenticated / `200` owner) and disabled static `/uploads`. |
| [tests/openapi.test.js](file:///e:/software%20final%20project/tests/openapi.test.js) | Updated exact registered route count expectation to `61` matching `src/docs/openapi.json`. |
| [tests/security_hardening.test.js](file:///e:/software%20final%20project/tests/security_hardening.test.js) | **(New)** Added **7 automated regression tests (`TC-46..TC-52`)** covering empty `emitToMechanics` target guards, targeted nearby broadcast scoping, Socket.IO `request:join` participant auth, attachment magic-byte/anti-hijack/private file download auth, canonical `sortBy` ordering & validation, live mechanic block revocation, and oversized upload cleanup + SSE role auth. |
| [tests/run-tests.js](file:///e:/software%20final%20project/tests/run-tests.js) | Registered `tests/security_hardening.test.js` in `INTEGRATION_TESTS` (total 7 suites, 47 automated tests). |

## 4. Diagrams, Documentation & Submission Deliverables

| File | Summary of Changes |
| :--- | :--- |
| [diagrams/phase2/P2_01_System_Architecture.drawio](file:///e:/software%20final%20project/diagrams/phase2/P2_01_System_Architecture.drawio) | Updated to reflect private `/api/v1/attachments/:id/file` streaming, `3 GoF Patterns + Delegation`, DB-backed RBAC, and `47 Tests`. |
| [diagrams/phase2/P2_03a_Sequence_Broadcast_Atomic_Claim.drawio](file:///e:/software%20final%20project/diagrams/phase2/P2_03a_Sequence_Broadcast_Atomic_Claim.drawio) | Corrected `broadcast:removed` call to `emitToMechanics(targetIds, 'broadcast:removed')`. |
| [diagrams/phase2/P2_04_Package_Diagram.drawio](file:///e:/software%20final%20project/diagrams/phase2/P2_04_Package_Diagram.drawio) | Updated `src::services & patterns` (`GoF Strategy` vs `Delegation`) and `tests & docs` (`27` + `20` = `47` tests, `61` OpenAPI routes). |
| [diagrams/phase2/P2_06_Class_Diagram_V3_Final_MVC_Patterns.drawio](file:///e:/software%20final%20project/diagrams/phase2/P2_06_Class_Diagram_V3_Final_MVC_Patterns.drawio) | Updated to **3 GoF Patterns (`Singleton`, `Observer`, `Strategy`) + Delegation-Based Design (`IOtpSender`)** and added `getAttachmentFile(req, res)` to `ChatPaymentController`. |
| [README.md](file:///e:/software%20final%20project/README.md) | Synced pattern classification, route count (`61`), test count (`47/47`), private attachment endpoint, and honest `TC-41..TC-45` status. |
| [docs/ORVBA_Phase1_SRS.docx](file:///e:/software%20final%20project/docs/ORVBA_Phase1_SRS.docx) | Final audited SRS reconciling `10` defined Business Rules (`BR-05..BR-09` reserved), `22` documented Use Cases (`UC-01..UC-21 + UC-14a`), `3 GoF + Delegation`, `/api/v1/attachments/:id/file`, `sortBy`, and `NFR-P1..P3` notes. |
| [docs/ORVBA_Phase2_SRS.docx](file:///e:/software%20final%20project/docs/ORVBA_Phase2_SRS.docx) | Final audited SRS embedding rebuilt `P2_01`, `P2_03a`, `P2_04`, `P2_06` PNGs, `3 GoF + Delegation`, `61` routes, `47/47` automated test rows (`TC-01..40, TC-46..52`), honest `TC-41..45` re-verification status, and `B-14c` clarification. |
| [docs/ORVBA_Project_Poster.pdf](file:///e:/software%20final%20project/docs/ORVBA_Project_Poster.pdf) | Final corrected A1 Poster PDF reflecting `3 GoF + Delegation`, `61` routes, `47/47` automated tests, updated `P2_01`, and honest `TC-41..45` note. |
| `docs/ORVBA_*.md` | Five final audit & QA reports (`Final_Audit_Report`, `File_Change_Log`, `Requirements_Traceability`, `Test_Execution_Report`, `Final_Submission_Checklist`). |
