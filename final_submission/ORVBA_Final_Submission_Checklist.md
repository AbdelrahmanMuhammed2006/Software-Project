# ORVBA — Final Submission Checklist (Phase 1 & Phase 2 Rubrics)

Audit against academic grading rubrics ([Phase 1 Rubric](file:///C:/Users/HP/.gemini/antigravity/brain/202ac424-6b95-440b-98ce-187965b5a38b/.user_uploaded/media_1796757122488_5bebcbd3.docx) & [Phase 2 Rubric](file:///C:/Users/HP/.gemini/antigravity/brain/202ac424-6b95-440b-98ce-187965b5a38b/.user_uploaded/media_1796757122499_7c54abd2.docx)) preserving baseline files in [`docs/`](file:///e:/software%20final%20project/docs) while delivering audited files in [`final_submission/`](file:///e:/software%20final%20project/final_submission).

---

## 1. Audited Academic & Verification Package (`final_submission/`)

| Deliverable | File Path | Status | Verification Notes |
| :--- | :--- | :--- | :--- |
| Audited Phase 1 SRS | [ORVBA_Phase1_SRS.docx](file:///e:/software%20final%20project/final_submission/ORVBA_Phase1_SRS.docx) | **Ready** | Reconciled `10` defined Business Rules (`BR-05..BR-09` reserved), `22` documented Use Cases (`UC-01..UC-21 + UC-14a`), `3 GoF + Delegation`, `sortBy`, `/api/v1/attachments/:id/file`, and `NFR-P1..P3` notes; `0` stale hits. |
| Audited Phase 2 SRS | [ORVBA_Phase2_SRS.docx](file:///e:/software%20final%20project/final_submission/ORVBA_Phase2_SRS.docx) | **Ready** | Embedded rebuilt `P2_01`, `P2_03a`, `P2_04`, `P2_06` PNGs; `47/47` automated tests (`TC-01..40, TC-46..52`), `61` OpenAPI routes, honest `TC-41..45` re-verification status, and `B-14c` note; `0` stale hits. |
| Audited Project Poster | [ORVBA_Project_Poster.pdf](file:///e:/software%20final%20project/final_submission/ORVBA_Project_Poster.pdf) & [.png](file:///e:/software%20final%20project/final_submission/ORVBA_Project_Poster.png) | **Ready** | Visually inspected (`2480x3508` high-DPI); `3 GoF + Delegation`, `47/47` automated tests, all 6 live UI captures clear, zero text clipping. |
| Final Audit Report | [ORVBA_Final_Audit_Report.md](file:///e:/software%20final%20project/final_submission/ORVBA_Final_Audit_Report.md) | **Ready** | Full severity-ranked issue/fix/test matrix across code, security, UI, schemas, and docs. |
| File Change Log | [ORVBA_File_Change_Log.md](file:///e:/software%20final%20project/final_submission/ORVBA_File_Change_Log.md) | **Ready** | Every edited/new file across backend, React client, tests, diagrams, and deliverables. |
| Traceability Matrix | [ORVBA_Requirements_Traceability.md](file:///e:/software%20final%20project/final_submission/ORVBA_Requirements_Traceability.md) | **Ready** | Maps `FR-01..FR-33`, `NFR-*`, `BR-01..BR-15` to code & exact passing test IDs. |
| Test Execution Report | [ORVBA_Test_Execution_Report.md](file:///e:/software%20final%20project/final_submission/ORVBA_Test_Execution_Report.md) | **Ready** | Records observed `npm run build` + `47/47` `npm test` execution + clean `uploads/` state. |

---

## 2. Phase 1 & Phase 2 Rubric Readiness Check

- **IEEE Phase 1 Sections + Appendix (`P1_01..P1_06`, Use Cases, ERD, Class V1, Wireframes):** Complete & consistent (`UC-01..UC-21 + UC-14a`, `10` defined Business Rules).
- **Phase 2 Architecture, Sequences/SSDs, Package, State Machine, Class V2 & V3:** Complete & updated in [`diagrams/phase2/`](file:///e:/software%20final%20project/diagrams/phase2) and embedded in `final_submission/ORVBA_Phase2_SRS.docx`.
- **[BONUS +2] Design Patterns (`src/patterns/`):** Strictly accurate classification — **3 GoF Patterns** (`Singleton`: `DatabaseManager`, `RealtimeEventHub`; `Observer`: `IEventObserver`/`SocketObserver`/`SseObserver`; `Strategy`: `DispatchMatcher`/`IMatchingStrategy`) **+ Delegation-Based Design** (`OtpDeliveryService`/`IOtpSender`), verified by unit tests (`TC-30..TC-32`).
- **[BONUS +1] Responsive UI & Live Captures:** `app.css` responsive rules (`>=320px`) & `vite build` pass; note below for updated browser capture.
- **Black-Box EP/BVA + Automated QA:** `47 / 47` automated tests passing live against MongoDB across 7 test files; `61 / 61` OpenAPI 3.0.3 routes verified.

---

## 3. Open External Submission Actions Needed From Team / Student

> [!IMPORTANT]
> The following external academic artifacts cannot be generated passively from CLI and require user action before university portal / defense submission:
> 1. **Post-Hardening Demo Video (`TC-41..TC-45`):** Record a fresh screen walkthrough demonstrating `/workspace`, responsive `375px` layout, BVA `<8` vs `>=8` passwords, 5-attempt OTP `429` lockout, and live chat + `AttachmentModal` Blob preview (replacing the pre-hardening Dec 7 local capture).
> 2. **Optional Standalone Load Benchmark (`NFR-P1..P2`):** If defense graders ask for measured `<500 ms` REST / `<=1 s` WebSocket latencies, run a local load/DevTools timing capture against a running server and attach the output log.
> 3. **Print / Upload Audited Copy & Push Commit:** Use [`final_submission/ORVBA_Project_Poster.pdf`](file:///e:/software%20final%20project/final_submission/ORVBA_Project_Poster.pdf) and [`final_submission/ORVBA_Phase1_SRS.docx`](file:///e:/software%20final%20project/final_submission/ORVBA_Phase1_SRS.docx) / [`ORVBA_Phase2_SRS.docx`](file:///e:/software%20final%20project/final_submission/ORVBA_Phase2_SRS.docx) for final submission (originals in `docs/` remain untouched), and push current changes to GitHub `main` once reviewed.
