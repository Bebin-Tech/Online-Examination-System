# Commerce frontend — Phases 4–7

React 18, React Router 6, Vite, Axios, Tailwind CSS, Zustand, React Hook Form/Zod, and Recharts. Complete source lives in `frontend/src`; no demo API responses or hard-coded credentials are used.

## Run locally

Requirements: Node 22.12+ (Node 24 LTS recommended), npm, and the running Phase 2/3 PHP 8.2 + MySQL API. Follow `backend/README.md` to import the database and configure the backend first. PHP's built-in server or an XAMPP virtual host must serve `backend/public`, never the repository root.

From the project root, in a second PowerShell terminal:

```powershell
Set-Location frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Open `http://127.0.0.1:5173`. The Vite proxy sends `/api/v1` to `http://127.0.0.1:8000`. With XAMPP, change `API_PROXY_TARGET` in `frontend/.env` to your API virtual host, for example `http://exam-api.local`, and restart Vite. `VITE_API_BASE_URL=/api/v1` remains unchanged. For a separate API origin, set that public API URL and add the exact frontend origin to the backend CORS whitelist. Never place database credentials or a JWT secret in a `VITE_*` variable: these values are public in the browser bundle.

Register a Student through the UI. Registration deliberately returns to sign-in. No default login is shipped. Bootstrap an Administrator through `backend/bin/create-admin.php` as described in the backend guide, then sign in at `/login` to open `/admin`. Actual exam availability follows the database schedule and the server's clock. Sample exams have fixed demonstration windows; use the Admin exam editor to adjust schedules for local demonstrations. The browser test runner below uses rolling schedules in its own isolated database only.

## Pages and behavior

- `/`: public campus landing page describing all six commerce subjects.
- `/register`, `/login`, `/forgot-password`, `/reset-password`: validated authentication and reset forms. Reset email links use a fragment token, which is immediately removed from the address bar and held only in memory. Reloading that page requires reopening the email link.
- `/dashboard`: available/upcoming/in-progress exam cards, aggregate performance, and recent-result chart with an accessible data table.
- `/exams`, `/exams/:id`: search, subject/availability filters, pagination, schedules, marking rules, and explicit start confirmation.
- `/attempts/:id`: saved attempt restoration, question navigator, review flags, clear answer, server-synced monotonic countdown, 10-second autosave, navigation saves, explicit submission, and deadline submission.
- `/results`, `/attempts/:id/result`: paginated/filterable results, pass/fail, subject chart/table, correct/wrong/unanswered answer review, explanations, and signed marking deductions.
- `/profile`: name update and password change with immediate session-token replacement. Email changes remain institution-managed.

## Admin pages

Admin routes require an authenticated Administrator. Students redirect to their own dashboard, and the server independently returns HTTP 403 for their Admin API requests. The Admin sidebar includes overview, examinations, questions, reports, Students, and account settings.

- `/admin`: server-computed average marks/percentage, pass rate, participating Students, outcomes, attempts-per-exam charts, top performers, and corresponding data tables. Examination and UTC-date filters are supported.
- `/admin/exams`, `/admin/exams/new`, `/admin/exams/:id/edit`: searchable/paginated catalog and exam authoring. Settings include schedule, duration, pass percentage, attempt limit, marking/penalties, shuffling, activation, and publication. Publishing prompts for confirmation and requires valid questions. Removing a catalog entry preserves historical records; use archived status when planning to reuse it.
- `/admin/questions`, `/admin/questions/new`, `/admin/questions/:id/edit`: searchable/filterable/paginated question authoring, four distinct options with exactly one correct answer, explanations, difficulty, position, marking overrides, activation, and confirmed deletion. Exam selection supports paginated title search across large catalogs.
- `/admin/questions/import`: downloadable CSV template, multipart upload, server preview with row-level errors, and confirmed atomic import. File/exam changes invalidate the preview. An uncertain commit response blocks blind retry because repeating the file could create duplicates. Uncertain new-exam/question responses similarly direct the Admin to inspect the catalog/library first.
- `/admin/results`, `/admin/results/:id`: applied report filters, sorting, pagination, server-graded attempt review with Student identity, and actual CSV/PDF downloads. Exports include all filtered pages, up to 5,000 CSV rows or 200 PDF rows. Blob-wrapped JSON failures display their server message. Subject filters select whole attempts containing that subject; date filters include the entire final UTC day.
- `/admin/students`: name/email search, activation filter, pagination, result links, and confirmed activation/deactivation with a required audit reason. Deactivation revokes sessions and reset links while preserving historical results and running deadlines.
- `/account`: Admin profile and password change.

Exam schedules are entered in the browser timezone, preserve seconds, and are converted to explicit UTC API timestamps. Report date-only ranges intentionally use UTC and are labeled accordingly. Decimal marking values remain strings in authoring payloads. Admin actions use bearer headers and the existing audit-enabled API; there are no credentials in URLs or client-side answer keys outside authenticated authoring/finalized review responses. Existing attempt snapshots remain unchanged by later authoring edits.

See `docs/PHASE-5-ADMIN.md` from the repository root for the Admin implementation/file inventory. No Phase 5 database migration or additional npm package is required.

Dates display in the user's browser locale/timezone. API dates are UTC. Decimal API values are formatted for display only; the PHP server performs grading. Negative subject scores remain visible, while the total and displayed subject percentages have a minimum of zero, matching the server.

## Saving, deadlines, and session boundaries

`src/utils/attemptSession.js` owns one serialized save queue per mounted attempt. A batch contains at most 100 answers. Failed/uncertain saves retry the **identical revision and body** before sending newer edits, preserving idempotency after a lost response. Edits made during an in-flight save remain queued. A stale GET cannot roll back an acknowledged PUT revision. A 409 pauses editing and offers an explicit, confirmed reload of the server's saved version; it never silently overwrites work from another tab. A 429 respects `Retry-After` before another save request.

The timer anchors the server's `server_now` and `deadline_at` to `performance.now()`, subtracting half the request round-trip time conservatively. It ticks through background time and resynchronizes on focus/online events and every 30 seconds when no save is pending. Resynchronization cannot extend the displayed deadline. The server remains authoritative and can reject late answers; transport grace is never shown as extra answering time.

Manual submission waits for pending saves and stops on a failed save. Automatic timeout locks inputs and attempts finalization even if a final save fails; a visible notice says that only server-received work is graded. An unreachable server does not produce a fake success page: retry remains available. The server's idempotent submit endpoint handles repeated requests.

Refresh restores **server-saved** answers, order, and review flags. Unsaved edits are retained in memory only; a browser unload warning is requested while any remain. Browser/OS termination cannot guarantee delivery. Check “All answers saved” before refreshing or closing. In-app departure prompts to save first; the server timer continues while away. Avoid multiple tabs for one attempt.

Sessions live in `sessionStorage` and memory, scoped to the browser tab; persistent localStorage is not used. Restored sessions are validated against `/auth/me`. An old 401 response cannot erase a newer token. Password changes and exam starts replace the current token with the server-issued session. SessionStorage remains accessible to same-origin JavaScript: React renders content as text, and the production frontend CSP/header configuration belongs in Phase 8. Sign-out clears the tab's session; it is client-side sign-out, not a new server revocation endpoint.

## Run checks

Phase 7 extends the suite with a rendered timer/autosave-hook test harness. Formal test commands, the Postman collection, coverage map, and manual checklist are in `testing/README.md` from the repository root. The isolated browser runner accepts `--with-collection` to execute the collection against its private API after the browser journeys.

```powershell
Set-Location frontend
npm test
npm run lint
npm run build
```

Vitest/Testing Library checks cover the exam interactions and save/timer coordinator. The production bundle is in `frontend/dist`. `npm run preview` previews the compiled frontend but does not include the development API proxy; use a production-style same-origin reverse proxy or configure a public API origin and CORS for that check. Deployment instructions and HTTPS configuration are Phase 8 work.

From the repository root, run the full browser smoke test:

```powershell
python frontend/tests/run_browser_smoke.py
python frontend/tests/run_browser_smoke.py --suite admin
python frontend/tests/run_browser_smoke.py --suite all
```

This starts isolated loopback-only MySQL, PHP, and Vite processes, creates a fresh database, registers a generated Student, and exercises actual registration/login, autosave, refresh, concurrent-tab conflict recovery, failed-save retry, manual/time-expiry submission, results, profile/password change, reset email, and error states. It checks persistence in MySQL and captures desktop/mobile screenshots. Test database/storage settings override `.env` through the child process environment; application `.env` files and existing databases are never modified. Diagnostics and fixture data stay under ignored `.local/student-ui-*`; all owned processes stop on completion or failure. No test credentials are printed.

The default suite exercises Students. `--suite admin` bootstraps an isolated Administrator and checks question/exam authoring, publication guards, CSV validation/import, actual CSV/PDF files, reports/review, pagination, activation/session revocation, and all ten corresponding audit event types in MySQL. `--suite all` runs both journeys against the same isolated stack. Unit/component tests cover authoring payloads, role isolation, CSV review/commit boundaries, and the Student exam coordinator/interactions.

Requirements: installed backend Composer dependencies, MySQL 8 binaries, PHP with PDO MySQL, Python 3.10+, and Chrome. Use `--browser msedge` for Edge. On other systems, pass `--php`, `--mysqld`, and `--mysql` binary paths; `--browser chromium` uses a Playwright-managed browser installed with `npx playwright install chromium`. Port 5173 must be free; the runner refuses to steal an existing server. `--hold` retains the verified preview until the printed stop-file path is created, then shuts the owned stack down.

## Known dependency release gate

The requested React Router **v6** line is preserved. The installed lockfile's `npm audit` reports two affected dependency entries: one high and one moderate, both from React Router; the offered upstream fix requires v7. This is a **production deployment blocker**, not a clean security audit. Do not run `npm audit fix --force` and silently change the requested architecture.

Current app-level exposure is reduced: this is a client-rendered SPA with no SSR hydration, all links are fixed local application routes, login return destinations are validated, and initial path length/control characters are bounded before router construction. These mitigations do not remove the dependency findings or constitute an upstream fix. Revisit patched v6 availability, a reviewed backport, or an explicitly approved v7 migration before Phase 8 publication. Advisory details: [redirect normalization](https://github.com/advisories/GHSA-wrjc-x8rr-h8h6), [SSR deserialization](https://github.com/advisories/GHSA-337j-9hxr-rhxg), [tab-character redirect bypass](https://github.com/advisories/GHSA-7m2v-44vx-v55w), and [route matching ReDoS](https://github.com/advisories/GHSA-x8j4-g9rr-8j87).

## Examination activity — Phase 6

The exam page displays recorded tab/fullscreen warnings, pending event delivery, and an explicit Enter fullscreen action. Copy, cut, paste, and right-click are prevented within the active exam. Controls/listeners are removed at the deadline, submission, or navigation. Unsupported/denied fullscreen does not invent a violation and does not prevent answering. Starting an exam includes a notice about these controls.

Event UUID/type pairs are queued in tab-scoped, user/attempt-specific sessionStorage and retried idempotently through the authenticated API. Recorded counts come from the server. No clipboard contents, selected text, URLs, or client timestamps are collected. Pending delivery has its own status and never determines grading. Admin attempt review shows recorded categories as signals requiring human review; absence of events does not verify continuous focus.

Use `python frontend/tests/run_browser_smoke.py --suite integrity` from the repository root for focused browser checks; `--suite all` now includes Student, Admin, and integrity scenarios. Headless Chrome on this host does not report native background-tab visibility. The browser check explicitly reports that limit and simulates visibility transitions; native tab switching needs a manual check in a normal browser. Actual Fullscreen API entry/exit, browser event prevention, retry/reload recovery, and Admin event review are exercised. See `docs/PHASE-6-INTEGRITY.md` for API limits, file inventory, and verification details. Random question selection and examination-notification emails remain optional future enhancements.
# Vercel hosting

The Vercel project uses `frontend` as its Root Directory and the checked-in `vercel.json`. See [../docs/VERCEL.md](../docs/VERCEL.md) for the external PHP API, exact CORS, build security gate and deployment checks. Run `npm run test:deploy` for the Vercel configuration checks. A successful static build alone does not establish a working PHP/MySQL integration.
