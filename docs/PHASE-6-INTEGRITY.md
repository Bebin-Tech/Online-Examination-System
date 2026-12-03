# Phase 6 — Exam integrity signals and interaction controls

## Plan and delivery

Add exam-scoped browser warnings and interaction restrictions, store retry-safe event counts through an ownership-checked API, display those counts to Administrators, then test the complete Student and Admin application. No deployment or schema migration is required. The existing `attempt_events` table already supports the five event types.

Students see an activity notice before starting and an activity panel during their attempt. The panel distinguishes confirmed focus-warning counts from locally pending activity events. A visible-to-hidden document transition records `tab_hidden`; exiting an entered Fullscreen API session records `fullscreen_exit`. Entering fullscreen requires a button click, and denied/unsupported fullscreen is handled without a fabricated violation. The browser's Escape and navigation controls remain available.

Copy, cut, paste, and context-menu events are prevented inside the active examination. Cut uses the `copy_blocked` event category. Selected question text is covered even when the event target is outside the question element. The listeners are removed at the displayed deadline, during submission, and when leaving the exam. Copying content on result/profile/Admin pages is unaffected. Normal application cleanup of fullscreen does not count as an exit warning.

These are browser-reported review signals, not proof of cheating. The system does not disqualify Students, change grades, or terminate attempts based on warnings. Visibility events can also result from minimizing a window or switching mobile applications. The Fullscreen API cannot observe every browser/OS fullscreen mode, second device, screenshot, extension, disabled script, or external application. No clipboard contents, selected text, visited URLs, or client timestamps are collected.

## Server and retry rules

The Student-only `GET /attempts/{id}/integrity` returns all five counts, total events, the combined tab/fullscreen warning count, and the event limit. `POST /attempts/{id}/events` accepts 1–25 UUID/type pairs. Requests are limited to 60 per Student per minute, in addition to the existing ingress limits. Storage is capped at 2,000 events per attempt.

Both endpoints use the existing authenticated user and owned-attempt transaction locks. Foreign/missing attempts return 404. New events require an in-progress attempt; the normal transport grace applies to late receipt. When grace has elapsed, expiry is committed even if the new event is rejected. An identical event replay is accepted after finalization, while new events or reusing an ID for another type return 409. Batches are validated atomically before inserts. Receipt time is supplied by the server. Correct answers are not exposed by either endpoint.

The browser queues UUID/type pairs in tab-scoped sessionStorage under a user/attempt-specific key. A batch of at most 25 is sent serially. A lost response retries the same UUIDs; the database uniqueness constraint prevents duplicate counts. Events added during delivery remain queued. Monotonic confirmed counts cannot be rolled back by a stale summary response. Automatic retries respect `Retry-After` and use at least ten seconds after failures. The local pending queue is capped at 200; unavailable storage or a full queue is reported visibly. Sign-out/session clearing removes queued activity from that tab.

Activity requests have a two-second timeout. Submission makes a best-effort activity flush, then proceeds with the separate answer/grade flow even if activity delivery fails. If the deadline passes during that flush, submission uses the automatic timeout path. Unconfirmed activity can be lost on browser/OS termination or when the server has already finalized the attempt; a warning never claims those events were recorded successfully. Server-saved answers retain their existing independent save/revision behavior.

Admin attempt review displays the five recorded categories alongside the grade, with context explaining that the signals require human review. An empty event log is not represented as verification of continuous focus.

## Complete source files

| Repository path | Responsibility |
| --- | --- |
| `backend/src/Services/AttemptIntegrityService.php` | Event validation, UUID/type idempotency, atomic inserts, counts, storage cap |
| `backend/src/Services/AttemptService.php` | Reuses authenticated ownership, locks, expiry/finalization transactions |
| `backend/src/Controllers/StudentController.php`, `backend/routes/api.php` | Student event/summary routes and request throttling |
| `frontend/src/utils/integrityQueue.js` | Bounded refresh-safe queue, serialized batches, confirmed counts, retries |
| `frontend/src/hooks/useIntegrity.js` | Visibility/fullscreen lifecycle, scoped clipboard/context-menu restrictions |
| `frontend/src/components/IntegrityPanel.jsx` | Student warnings, counts, fullscreen action, delivery status |
| `frontend/src/pages/ExamRoom.jsx`, `Exams.jsx` | Exam integration, pre-start notice, best-effort submission flush |
| `frontend/src/pages/Results.jsx` | Admin activity review |
| `frontend/src/store/session.js`, `src/styles.css` | Queue clearing and responsive activity/review presentation |
| `backend/tests/integrity_http_checks.py`, `run_auth_smoke.py` | Authenticated API, ownership, replay, atomicity, caps, rate, expiry/grade checks |
| `frontend/src/test/integrityQueue.test.js`, `useIntegrity.test.jsx`, `ExamRoom.test.jsx` | Queue/listener and existing exam interaction verification |
| `frontend/tests/integrity-browser-smoke.mjs`, `run_browser_smoke.py` | Real fullscreen, blocked browser events, offline/reload recovery, Admin review |

The existing question library already supports difficulty filtering. Random question selection and exam-notification emails remain optional future enhancements; this phase implements all mandatory integrity controls without adding those optional settings or dependencies.

## Run and test

Start the configured PHP/MySQL API using the backend setup guide, then run `npm run dev` in the frontend directory. Open `http://127.0.0.1:5173`, sign in as a Student, and start/resume an available exam. Use **Enter fullscreen**, exit with Escape, switch away and return, and try copy/paste/right-click on a question. Check confirmed warning counts, submit, and inspect the attempt using an Administrator account.

From the repository root, run:

```powershell
python backend/tests/run_auth_smoke.py --with-security
python frontend/tests/run_browser_smoke.py --suite all
```

The API command includes the integrity checks. Use `--with-integrity` instead for authentication plus focused event scenarios. The browser command covers Student, Admin, and integrity journeys. Use `--suite integrity` for the focused browser checks. Runners provision isolated databases/storage and generated credentials; they do not modify application `.env` files or existing databases. Chrome is the tested browser; `--browser msedge` selects Edge. All owned servers are shut down on completion/failure. Diagnostics remain in ignored `.local/` directories.

Inside the frontend directory, run `npm test`, `npm run lint`, and `npm run build`. Backend syntax/PSR-12 and focused PHP checks are documented in `backend/README.md`. No dependency installation beyond the existing lockfiles is needed.

Native tab switching requires a manual check on this host: the installed headless Chrome keeps background tabs and minimized virtual windows marked visible. The browser test reports that limitation explicitly and simulates visibility transitions to verify the actual application handler and server delivery. Unit checks cover transition de-duplication, listener cleanup, denied fullscreen, and inactive attempts. Fullscreen entry/exit is exercised through the real browser API, not a simulated fullscreen event. Clipboard/context-menu checks dispatch cancelable events in the real browser; no clipboard contents are read.

## App testing results

- **320 HTTP/database/CLI checks passed**, including 24 new integrity scenarios: role/ownership isolation, exact replay, conflicting UUIDs, atomic validation, timestamps, finalized attempts, lazy expiry, caps, throttling, and unchanged grades.
- **88 focused PHP checks passed**: 16 authentication/foundation, 19 grading/presentation, and 53 security checks. All **59 PHP files** passed syntax checks and PSR-12 checks completed cleanly.
- **59 Vitest/Testing Library checks passed** across eight files, including 15 activity queue/listener cases. A regression check covers fullscreen exit before the browser's entry-change event arrives.
- **13 Student and 12 Admin browser scenarios passed** in the combined updated-app run. After fixing the fullscreen timing issue, all **six focused integrity browser scenarios passed**, including actual fullscreen, explicit headless visibility simulation, blocked interaction events, offline/reload idempotency, submission cleanup, and Admin review. No uncaught browser errors were observed in those successful scenarios.
- MySQL confirmed browser-generated activity records. Desktop/mobile screenshots were captured and reviewed. ESLint and the production Vite build passed; the existing upstream Zod comment-annotation warnings do not prevent the build.

Native background-tab visibility remains a manual verification item because of the documented headless-browser limitation; the check is not represented as a real native tab-switch test. The existing React Router v6 advisories remain a production deployment gate. Phase 7 will add the requested PHPUnit/Vitest test deliverables, request collections, and the formal manual edge-case checklist. Wait for `next` before beginning that phase.
