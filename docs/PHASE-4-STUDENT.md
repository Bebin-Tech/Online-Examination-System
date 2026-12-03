# Phase 4 — Student frontend

## Plan and delivery

Build the React 18/Vite Student workspace against the existing PHP REST contract, then verify correctness at three levels: save/timer logic, rendered exam interactions, and real browser/API/database flows. This phase completes the Student UI and stops before Phase 5 Admin management. It does not publish the application.

The frontend uses React Router v6 route guards and lazy-loaded pages, Axios with consistent errors and race-safe 401 handling, Zustand session/toast state, React Hook Form plus Zod validation, Tailwind and a responsive navy/teal stylesheet, Lucide icons, and Recharts with equivalent accessible tables. Native modal dialogs supply keyboard focus containment. Public and authenticated error, loading, empty, pagination, notification, and mobile states are implemented.

## Files and responsibilities

All paths below are relative to the repository root; each listed file contains complete runnable source.

| Location | Responsibility |
| --- | --- |
| `frontend/package.json`, `package-lock.json` | Requested dependencies, locked versions, dev/build/lint/test scripts |
| `frontend/index.html`, `vite.config.js`, `tailwind.config.js`, `postcss.config.js`, `eslint.config.js`, `.prettierrc.json`, `.env.example` | Build, proxy, styling, quality, and public configuration |
| `frontend/src/main.jsx`, `styles.css` | Application entry, bounded initial paths, responsive design |
| `frontend/src/routes/router.jsx`, `SessionBoundary.jsx` | Route definitions, lazy loading, restoration validation, auth/Student guards |
| `frontend/src/api/client.js` | JSON envelope adapter, authorization, field errors, cancellation, retry metadata |
| `frontend/src/store/session.js`, `toasts.js` | Tab-scoped session and notification state |
| `frontend/src/components/UI.jsx`, `Layout.jsx` | Accessible fields/selects, dialogs, alerts, loaders, sidebar, account controls |
| `frontend/src/components/ExamCard.jsx`, `Charts.jsx` | Exam summaries and accessible performance visualizations |
| `frontend/src/pages/Landing.jsx`, `Auth.jsx` | Landing, registration, login, forgot/reset password |
| `frontend/src/pages/Dashboard.jsx`, `Exams.jsx` | Summary, search/filter/paginated catalog, instructions, start confirmation |
| `frontend/src/pages/ExamRoom.jsx` | Countdown, options, navigator/review flags, save/error state, leave/submit confirmations |
| `frontend/src/pages/Results.jsx`, `Profile.jsx` | History, grading/review, subject chart/table, account/password settings |
| `frontend/src/hooks/useResource.js`, `useAttempt.js` | Cancellable GET lifecycle, autosave/tick/resync lifecycle |
| `frontend/src/utils/attemptSession.js`, `format.js`, `validation.js` | Serialized revision protocol, monotonic deadline, validation/display helpers |
| `frontend/src/test/` | Vitest/Testing Library setup and coordinator, validation, exam interaction tests |
| `frontend/tests/run_browser_smoke.py`, `browser-smoke.mjs` | Fresh MySQL/PHP/Vite fixtures and real desktop/mobile browser journeys |
| `frontend/README.md` | Full setup/run/test guide, API behavior, boundaries, dependency release gate |

## Important implementation decisions

The server is authoritative for question/option order, attempt ownership, deadlines, revision sequence, grading, and answer-key disclosure. The browser never calculates or invents a final grade. Correct answers only enter the UI from the submitted-result endpoint. API text is rendered as React text; no raw HTML injection is used.

The save coordinator keeps newer edits when an older request completes, batches at most 100 answers, preserves the exact body for uncertain-revision retries, and handles concurrent-tab conflicts by explicit reload confirmation. In-app departure saves first. The server-synced timer uses monotonic elapsed time, locks answering at its deadline, and handles network failure without pretending that submission succeeded. A browser unload warning protects unsaved in-memory edits where supported; refresh restores confirmed server work.

Reset tokens use the email URL fragment and are stripped immediately. Password byte and codepoint limits match the backend. Password change and start/resume sessions replace bearer tokens promptly. Restored sessions validate `/auth/me`; stale 401 responses cannot erase replacement sessions. Administrator sign-in is handled honestly with an account page and Phase 5 notice.

## Validation

The checks include atomic save batches, edits during in-flight requests, identical retry after a lost response, 205-question batching, explicit conflict recovery, Retry-After, timer non-extension, manual-save failure, automatic finalization, double-submit deduplication, and stale GET responses. Component checks exercise radio selection, review marking, navigation, confirmation, disabled answering at timeout, and visible failed saves.

Real-browser checks use a newly initialized MySQL instance, actual PHP endpoints, and the Vite proxy. They cover registration/login, empty dashboard, navigation save, 10-second autosave, reload recovery, true concurrent-tab conflicts, intercepted network failure/retry, manual grading/review, an actual server closing deadline, profile/password/session replacement, generated reset email, filtered history, and missing attempts. Database assertions verify both manual and timed completion. Desktop and 375px mobile screenshots are captured for landing, dashboard, exam, and result screens, with horizontal-overflow checks and an uncaught-error check.

Verified results: **27 Vitest/Testing Library tests**, **13 browser scenarios plus a real-database persistence assertion**, clean ESLint, and a successful production build. Browser checks passed on Chrome at desktop and 375px mobile sizes. Two-place marks/percentages are preserved in display. Build output is split into routes and a separately loaded chart bundle; the initial JavaScript bundle is approximately 416 kB / 137 kB gzip. Rollup reports two harmless annotations in upstream Zod comments and removes those comments.

The lockfile audit has two affected React Router dependency entries (one high and one moderate), requiring a v7 upstream fix. v6 was explicitly requested. No SSR hydration data is consumed, login returns are restricted to known bounded local routes, and initial paths are bounded, but these measures do not remove the dependency advisories. This remains a documented **deployment blocker** for Phase 8. Full detail and upstream advisory links are in `frontend/README.md`.

## Run and test

Follow `frontend/README.md`: configure/start the existing backend, run `npm ci` and `npm run dev` in `frontend`, then visit `http://127.0.0.1:5173`. Run `npm test`, `npm run lint`, and `npm run build` there. Run `python frontend/tests/run_browser_smoke.py` from the root for isolated end-to-end verification. No default user/password is shipped. No application database migration is required in this phase.

Phase 5 adds the Admin dashboard, exam/question/CSV management, reports/exports, and Student management. Wait for the user's `next` before beginning it.
