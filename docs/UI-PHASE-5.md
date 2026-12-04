# Phase 5 — Administrator workspace

This phase changes the frontend and uses the existing JWT API. No new endpoint, database migration, hosting plan or subscription is required. Changes remain local for phase review.

## Screens and source files

All paths below are relative to the repository; complete implementations are saved in the checkout.

| File | Delivered behavior |
| --- | --- |
| `frontend/src/pages/admin/Dashboard.jsx` | Directory counts, filtered attempt/score/pass KPIs, participation line, outcomes donut, average score and attempt count by exam, sampled difficulty, leaderboard and real audit feed. |
| `frontend/src/pages/admin/Exams.jsx` | Search/filter/table controls, server pagination, publication confirmation, draft duplication, soft removal and Basics → Schedule → Rules → Review wizard. Step validation and server errors return to the affected step. |
| `frontend/src/pages/admin/Questions.jsx` | Bank filters, selection, bulk copies, CRUD and question editor with four distinct options, one correct choice, difficulty and marking overrides. |
| `frontend/src/features/admin/QuestionTools.jsx` | Navigation rail, drag/keyboard ordering, bold/italic/code/bullet toolbar and live student preview. |
| `frontend/src/pages/admin/Import.jsx` | CSV dropzone, column mapping, server preview, row-specific validation errors, commit confirmation and import summary. |
| `frontend/src/pages/admin/Results.jsx` | Applied filters, server sorting/pagination, column choices, CSV/PDF export, row-detail drawer and full review route. |
| `frontend/src/pages/admin/Students.jsx` | Search/status filters, confirmed access change with reason, history drawer and sampled performance summary. |
| `frontend/src/pages/admin/Insights.jsx` | Student/attempt drawers, score histogram, participation and difficulty charts, question analysis and paginated audit log with actor filter and metadata. |
| `frontend/src/pages/admin/LegacyResultReview.jsx` | Server grading, answer review, subject chart and stored attempt timeline/activity counts. |
| `frontend/src/pages/Profile.jsx` | Existing account details, password and theme settings, reused at protected `/admin/settings`. |
| `frontend/src/features/admin/ui.jsx` | Shared admin controls, headings, callouts and table adapter. |
| `frontend/src/features/admin/actions.jsx` | Confirmed publication, bounded draft/question copies and explicit position saves. |
| `frontend/src/features/admin/csv.js` | Strict quoted CSV parser and canonical column mapping. |
| `frontend/src/features/admin/metrics.js` | UTC aggregation, histogram, historical question-version grouping and weighted difficulty rates. |
| `frontend/src/features/admin/preview.js` | Isolated, read-only development fixtures and request adapter. |
| `frontend/src/styles/admin.css` | Responsive compositions, shared-control compatibility and light/dark review/dialog styling. |

Integration updates are in `frontend/src/main.jsx`, `frontend/src/routes/router.jsx`, `frontend/src/layouts/WorkspaceLayouts.jsx`, `frontend/src/components/admin/AdminUI.jsx` and `frontend/src/components/shared/DataTable.jsx`. The shared table can suppress its footer when a screen supplies server pagination separately. Preferences persist per table.

`frontend/src/components/shared/FormattedText.jsx` renders a small escaped formatting grammar consistently in the author preview, examination screen and result reviews. It never interprets HTML, URLs or scripts. Normal API calls and backend grading are unchanged.

## API scope

Global student/exam counts use directory pagination totals. Filtered KPIs, examination aggregates and leaderboard use `/admin/stats`. Participation and histogram charts use the latest 100 matching completed attempts. Question/difficulty analysis reads at most ten attempt reviews, labels this sample explicitly and includes skipped questions in the denominator. Levels without observations are omitted. Historical question wording is grouped separately so edited versions are not merged.

The current API has no question tags, per-question timing, individual browser-event timestamps or global configuration writes. These cannot become operational through a UI-only change. Analytics explains the timing limitation. The attempt timeline shows actual stored start/deadline/submission times, plus aggregate tab/fullscreen/copy signals. These signals do not establish misconduct. Settings exposes supported account/theme operations.

Result sorting applies across matching server records. Other table sorting applies to the current page and is labeled accordingly. Existing server exports retain their 5,000-row CSV and 200-row PDF limits. Exam pickers remain searchable and paginated.

## Write safeguards

- Draft duplication copies settings and up to 100 questions sequentially through existing endpoints. It never auto-publishes. On failure, confirmed draft IDs are linked for review; uncertain writes are never automatically replayed.
- Bank copying supports up to 50 selected record IDs per operation, requires confirmation and reports confirmed copies on partial failure. Copies strip source IDs and position, retaining options and correct answers.
- Reordering changes only displayed questions' existing position slots; questions outside the first 100 remain untouched. Keyboard buttons accompany dragging. The current editor's position is synchronized after saving so later edits do not restore a stale value. These sequential requests are not a bulk transaction; on failure the UI directs a reload/review before retrying. Existing attempts retain snapshot ordering.
- CSV files are limited to 2 MB and 500 rows. Mapping requires eight unique source columns; explanation/marks/negative marks are optional. Quoted multiline cells and escaped quotes are preserved. Canonical CSV goes to the existing server validator. File/mapping/exam changes invalidate preview, stale file reads are ignored, and lost commit responses block blind retries.
- Existing Zod rules, publication confirmation, account access reason, soft deletion, write timeouts and no-write-retry policy remain in place.

## Run and test

From the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Normal development uses the configured API and real administrator login. For an isolated UI preview:

```powershell
npm run dev -- --mode admin-preview --port 5179 --strictPort
```

Open `http://127.0.0.1:5179/admin`. The explicit mode installs an in-memory sample administrator and intercepts all requests. Writes return a read-only error; unsupported routes never fall back to the network. Sample tokens are not persisted. Production builds remove the preview import/data. Stop with Ctrl+C.

```powershell
npm run lint
npm test -- --maxWorkers=2
npm run build
```

Two test workers keep interaction tests stable on this Windows workspace. `AdminTools.test.jsx` covers wizard validation/draft submission, CSV mapping and malformed input, escaped formatting, analytics, controlled server sorting, confirmed bank copies, uncertain duplication, reordering and drawer errors/timing. `AdminPreview.test.js` covers development guards, filtered fixture reads and blocked mutations. Existing import/question validation tests remain, alongside auth, autosave, timer, submission and grading regressions.

## Verification

Browser checks used read-only sample data at 1280×900 and 390×844: light/dark overview, wizard progression and corrected width, question bank/editor navigation, mobile menu, mobile attempt timeline/activity sheet, student-history drawer, analytics, audit log and account settings. Reviewed routes emitted no console errors. Live production records were not mutated; writes were exercised with isolated component mocks.

All 188 tests in 21 files pass. Lint and production build pass. The build retains upstream Zod annotation notices and a roughly 505 kB chart chunk warning. A production JavaScript scan found no sample administrator token, fixture identifier or sample user address. The owned preview server was stopped after review.

Phase 6 covers application-wide polish, accessibility and responsive QA.
