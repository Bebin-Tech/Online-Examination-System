# Phase 3 — student workspace

## Delivered

The student dashboard, examination discovery and instructions, result history, result review, and profile/settings now use the shared light/dark design system. The [dashboard wireframe](UI-WIREFRAMES.md) preceded implementation. The active examination screen and coordinator remain unchanged for Phase 4.

- Dashboard: greeting, completed attempts, average, best score and pass rate; active-attempt resume banners; available/upcoming cards; recent results; trend and weighted subject insights.
- Discovery: server search, subject/availability filters, correct page transitions, persisted grid/list preference and a details drawer.
- Instructions: marking/schedule/attempt facts, readable rules, online-state check, explicit agreement, start confirmation and resume without creating another attempt.
- Result history: server pagination and subject/outcome filters, sortable current-page rows, persisted column visibility, trend and keyboard-accessible review links.
- Results: score ring plus exact percentage, pass/fail, correct/wrong/skipped/time counts, subject chart, answer-review accordion and filters, negative-marking explanation, print/save-PDF and a retake button only after checking current availability.
- Profile: initials avatar and real account details, validated name editing, password visibility/strength/confirmation, token replacement after password change and persisted light/dark/system preference.
- Every remote view has skeletons, empty/error handling and retry. Mutation successes/failures produce feedback; destructive exam start is confirmed before starting the timer.
- Navigation now scrolls to the top when switching workspace pages, without losing keyboard focus management.

## Files

All paths are relative to the repository root.

| File | Responsibility |
| --- | --- |
| `frontend/src/pages/Dashboard.jsx` | API-backed dashboard and subject insights |
| `frontend/src/pages/Exams.jsx` | Search/filter catalogue, drawer, instructions and start flow |
| `frontend/src/pages/Results.jsx` | History, grading review, print and retake availability |
| `frontend/src/pages/Profile.jsx` | Profile, appearance and password forms |
| `frontend/src/features/student/components.jsx` | Exam cards, subject tags, opening countdown, page/data states |
| `frontend/src/features/student/metrics.js` | Weighted subjects, chronological trend and bounded elapsed time |
| `frontend/src/styles/student.css` | Responsive page styling, theme and print rules |
| `frontend/src/layouts/WorkspaceLayouts.jsx` | Route-change scroll/focus behavior |
| `frontend/src/pages/admin/LegacyResultReview.jsx` | Preserves existing administrator review for Phase 5 |
| `frontend/src/features/student/preview.js` | Explicit development-only sample request adapter |
| `frontend/.env.student-preview` | Non-secret opt-in preview flags |
| `frontend/src/main.jsx` | Conditional preview installation and sample-data banner |
| `frontend/src/routes/SessionBoundary.jsx` | Keeps the explicit preview session in memory only |
| `frontend/src/test/StudentPages.test.jsx` | Student flow and metrics regression tests |
| `frontend/src/test/StudentPreview.test.js` | Preview production guard and request isolation tests |

## Data accuracy and API contracts

No backend files, endpoints, JWT rules, grading rules or attempt coordinator logic changed. The UI uses `/my-stats`, `/exams`, `/exams/{id}`, `/exams/{id}/start`, `/my-results`, `/attempts/{id}/result`, `PATCH /auth/me` and `/auth/change-password` through the existing Axios client.

The API exposes best score and pass rate but no rank/streak. The dashboard therefore displays supported metrics. Exam catalogue records do not include subjects: the badge shows the selected subject filter, or “Commerce” in an unfiltered catalogue. It never infers a subject from an examination title or requests private questions before starting.

Dashboard subject insights are weighted by possible marks across the latest six completed attempts; the chart labels that scope. Negative marks remain in the accumulated score, and displayed percentage has a minimum of zero. The trend uses those same completed attempts. Summary statistics remain the server's all-time statistics.

Result history uses the existing server filters and pagination. The API has no sorting parameter, so sorting is explicitly scoped to the displayed page. Its chart follows the current page and filters. No unsupported query parameters are sent.

Active attempts are fetched with their own `in_progress` filter so they cannot disappear behind catalogue pagination. Upcoming labels use `server_now` with monotonic elapsed time and update every thirty seconds. They are informational: only a fresh API response authorizes starting. A browser's online signal is a basic check, not a guarantee that the service is reachable.

The instructions require agreement and confirmation. Starting retains the server's replacement session and routes to the server-provided attempt ID. Resume uses the existing active attempt directly. The live timer, autosave, conflicts, timeout and grading continue to belong to the existing examination coordinator.

Results are rendered only after the result endpoint succeeds; a 409 shows a resume action and no answer review. Scores, grades, answer keys and deductions come from the server. Elapsed time is bounded by the earlier of submission and deadline, because delayed expiry processing is not extra working time.

Print/save-PDF uses the browser print dialog. Choose “Save as PDF” where your browser supports it. The current review filter is included, visible review accordions expand for printing, and their closed state is restored afterward. This is a browser export, not a server PDF endpoint.

## Run with the real API

```powershell
cd frontend
npm run dev
```

Use the existing PHP/MySQL or approved deployed API configuration, then sign in normally. All forms call the real existing endpoints. No request failure silently substitutes sample data.

## Preview without an account or backend

```powershell
cd frontend
npm run dev -- --mode student-preview --port 5177
```

Open http://127.0.0.1:5177/dashboard. Other example routes:

- `/exams` and `/exams/1` — discovery and instructions.
- `/results` and `/attempts/101/result` — history and review.
- `/profile` — details and appearance.
- `/dashboard?demo=empty` — first-time empty data.
- `/exams?demo=error` — connection error with retry.

The preview banner labels every record as illustrative. The development flag must be explicitly enabled; installation is refused outside development. All Axios requests are intercepted. Writes and unsupported routes fail locally with an explanation, and no request falls through to a live service. The preview session is kept in memory and does not replace a saved real session. Live exam execution is outside this preview; mutations and start/resume contracts are exercised by isolated automated tests.

The `.env.student-preview` file contains only non-secret flags and is intentionally versionable. Normal development does not enable it. The production build excludes the sample adapter and record markers even if preview flags exist in the checkout.

## Verification

Completed checks: 149 frontend tests passed in the full regression run, followed by 2 passing preview-isolation tests (151 total). All 7 deployment checks, ESLint, formatting and the production build passed. A scan of built JavaScript confirmed the sample token, record identity and preview banner were excluded.

```powershell
npm run lint
npm test
npm run test:deploy
npm run build
```

Browser QA used the sample adapter and covered desktop and 390×844 phone layouts in light and dark themes, filter/drawer navigation, instructions, result filters, correct-versus-selected answers, profile appearance, empty/error states, route scroll reset and page-width overflow checks. Reviewed routes produced no browser console errors. Production accounts and attempts were not mutated during browser QA.

Automated coverage includes real request contracts, consent/confirmation, resume without start, unavailable/offline start blocking, pagination/filter preservation, local view persistence, 409 result protection, review deductions, print expansion/restoration, profile updates, password validation/session replacement, weighted subjects, deadline-bounded elapsed time and preview isolation. Phase 4 redesigns the active exam screen next.
