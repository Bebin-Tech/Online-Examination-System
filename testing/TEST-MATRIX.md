# Requirements and test coverage map

This map identifies checks of actual behavior. Test counts are recorded in `docs/PHASE-7-TESTING.md`; they are not a claim of exhaustive code coverage. Unit tests do not replace HTTP/database authorization checks or native-device manual checks.

| Requirement / risk | Automated evidence | Human verification |
| --- | --- | --- |
| Password hashing, JWT identity/roles/version/expiry | PHPUnit `AuthTest`; legacy auth/security checks; HTTP login/reset/session-revocation scenarios | Password manager/autofill and user-facing error wording |
| Registration cannot self-assign Admin | PHPUnit validator test; real HTTP mass-assignment checks; Postman Student role-denial request | Native form validation/accessibility |
| Password reset is private, expiring, and single-use | HTTP file/encrypted-queue worker tests and Student browser journey | Actual provider delivery, institution sender identity, spam handling |
| Start respects schedule and attempt limit | Shared `AttemptTimer` PHPUnit boundaries; real Student HTTP/concurrency checks | Browser locale/timezone labels and exam-close messaging |
| Server deadline is min(duration, closing time) | PHPUnit `TimerTest`; HTTP expired-attempt tests; real browser timed submission | Device sleep/resume and native tab return |
| Answer grace is inclusive at equality, expired immediately after | PHPUnit microsecond data cases; real HTTP expiry/rejection tests | Transport delay behavior on representative network |
| Correct answers stay private before finalization | PHPUnit presenter test; Student HTTP safe-key checks; browser/collection start-resume assertions | Browser text/DOM inspection as a Student |
| Exact negative marking and pass threshold | PHPUnit `GradingTest`; real HTTP grade results; legacy integer-decimal checks | Institution approval of marking examples |
| One active attempt and immutable shuffle order | Concurrent PHP/MySQL workers; real refresh/resume browser test | Two-device/tab usage policy and instructions |
| Autosave every ten seconds | `useAttemptTimer.test.jsx`; real Student browser autosave | Weak/offline network feedback and keyboard navigation |
| In-flight edits / retry after lost response / stale GET | `attemptSession.test.js`; real failed-save/conflicting-tab recovery | Refresh only after confirmed save; unsaved unload prompt |
| Countdown ignores local wall-clock changes | Real timer-hook harness with fake performance clock and wall-clock jump | System-clock edit, background suspension, OS sleep |
| Manual/automatic/double submission | ExamRoom component checks; coordinator tests; HTTP concurrency/replay checks; actual timed browser submit | Rapid double-click and retry UX on a physical device |
| IDOR and role isolation | HTTP non-owner/forged-role cases; Admin guards; browser Student-to-Admin denial | Independent browser profile with separate accounts |
| Admin authoring preserves attempt snapshots | Admin HTTP mutation tests and real create/edit/delete workflow | Approval/confirmation wording and historical result review |
| CSV validation/preview/atomic commit | Admin import component tests; HTTP CSV checks; browser import; collection sample CSV | Quoted multiline UTF-8 CSV from the institution's actual spreadsheet tool |
| Results filters/pagination/sorting/review | Admin HTTP reports, browser filters/review/pagination, collection | Mobile table scrolling and clear applied-filter indication |
| CSV/PDF export | API size/filter/escaping checks; actual browser download signatures/content; collection assertions | Read exported files with the institution's viewer/spreadsheet application |
| Student deactivation revokes existing sessions | HTTP token-version checks; real Admin browser test; collection activation/re-activation | Active Student-tab messaging when institution revokes access |
| Login lockout, CORS, proxy/HTTPS, injection defenses | Legacy security unit + HTTP checks, actual prepared SQL paths, text rendering | Production host/proxy/TLS configuration in Phase 8 |
| Integrity counts are retry-safe and never alter grading | Integrity queue/listener tests, HTTP ownership/replay/cap/rate/expiry checks, browser reload recovery | Human review of warning context; no automatic cheating verdict |
| Fullscreen lifecycle and interaction restrictions | Real fullscreen browser check; cancelable browser clipboard/context events; listener unit tests | Native Escape, actual copy/paste shortcuts, mobile API support |
| Native tab visibility | Simulated visibility handler in headless browser plus transition unit tests | **Required native check; not certified by headless automation** |
| Postman artifact completeness | Official v2.1 schema validation; generator route map; real dependency-free replay | Import into Postman and use local secret values without syncing/exporting them |
| Deployment readiness | Local build and dependency checks | Phase 8 HTTPS/routing/CORS/secrets/backups; Router v6 gate unresolved |
