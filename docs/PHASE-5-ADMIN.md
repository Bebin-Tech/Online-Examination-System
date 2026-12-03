# Phase 5 — Admin frontend

## Plan and implementation

Extend the existing React 18/Vite application with role-protected Admin pages, connect every action to the Phase 2/3 API, and verify the full management workflow against an isolated MySQL database. Preserve the Student interface and the established navy/teal design. Stop before Phase 6 anti-cheat work; no deployment occurs in this phase.

The Admin dashboard includes average marks/percentage, pass rate, participation, outcomes, attempts per examination, and top performers. Exam and UTC-date filters apply to server-computed summaries. Charts have equivalent readable tables or outcome counts. The per-exam series includes the API's top 100 examinations by attempt count; top performers includes ten Students. Raw marks from different exams may have different maxima, so the chart comparison uses average percentages while the summary retains average marks.

Exam management provides search, publication/activation filters, pagination, draft creation, editing, schedules, attempt limits, pass percentage, negative marking, shuffling, publication, and confirmed removal. Date/time inputs use the browser timezone and preserve seconds; the API receives explicit UTC timestamps. Published/active saves require confirmation. Archived exams are inactive. Permanent catalog removal uses the server's soft-delete operation and preserves historical attempts; setting publication status to archived retains the exam for later reuse. The server enforces a valid 1–500-question set for publication.

Question management provides exam/subject/difficulty/search filters, pagination, create/edit/delete, explanation, position, active status, marking overrides, and four distinct options with exactly one correct answer. A paginated exam picker supports large catalogs without silently truncating the selectable examinations. Editing cannot move a question to another exam. The client strips database option IDs and display metadata from authoring payloads. The server preserves attempt snapshots and rejects changes that invalidate published content.

CSV import supplies a downloadable template, UTF-8/size guidance, server-side preview, row-level validation errors, and explicit commit confirmation. Changing the file or examination invalidates the preview. Invalid rows prevent import. The server revalidates the entire file under its transaction before import. A lost commit response disables a blind retry because this endpoint is atomic but not idempotent; Admins must inspect the library before submitting another copy. New exam/question creation has the same uncertain-response safeguard.

Reports provide search, examination, Student ID, subject, outcome, date range, sort, direction, and pagination. CSV/PDF downloads use the currently applied filters across all matching pages, with the existing server limits of 5,000 CSV or 200 PDF rows. Draft filter edits do not silently affect an export. Date-only filters use inclusive final UTC days. Subject filters select attempts containing that subject; scores remain whole-attempt scores. Blob-wrapped JSON errors are decoded into readable messages. Exports use bearer headers and temporary object URLs; tokens never enter download URLs. Per-attempt review uses `/admin/results/{id}` and displays Student identity, grading, explanations, subject breakdown, and answers after finalization.

Student management provides name/email search, activation filtering, pagination, result-history links, and confirmed activation/deactivation with a mandatory audit reason. Deactivation revokes sessions and reset links; it preserves results and leaves exam deadlines in effect. The API records Admin authoring, import, export, and access changes in audit logs.

## Source files

All paths are relative to the repository root. Every file contains complete source.

| File | Responsibility |
| --- | --- |
| `frontend/src/pages/admin/Dashboard.jsx` | Filtered summary, four chart views, data tables, top performers |
| `frontend/src/pages/admin/Exams.jsx` | Exam catalog, editor, publication/removal confirmations |
| `frontend/src/pages/admin/Questions.jsx` | Question library and editor |
| `frontend/src/pages/admin/Import.jsx` | CSV template, multipart preview, row errors, confirmed import |
| `frontend/src/pages/admin/Results.jsx` | Filtered results, CSV/PDF downloads, Admin review wrapper |
| `frontend/src/pages/admin/Students.jsx` | Student search, activation, audit reasons |
| `frontend/src/components/admin/AdminUI.jsx` | Textareas, checkboxes, paginated exam picker, resource/filter helpers |
| `frontend/src/utils/admin.js` | Authoring schemas, exact decimal/date payloads, downloads/template |
| `frontend/src/routes/router.jsx`, `SessionBoundary.jsx` | Lazy-loaded Admin routes and role guard |
| `frontend/src/components/Layout.jsx`, `UI.jsx`, `src/styles.css` | Admin navigation, shared registered selects, form-safe pagination, responsive controls |
| `frontend/src/pages/Auth.jsx`, `Landing.jsx`, `Profile.jsx`, `Results.jsx` | Admin sign-in destinations, account behavior, shared graded review |
| `frontend/src/test/admin.test.js`, `AdminGuards.test.jsx`, `AdminImport.test.jsx` | Authoring contracts, role isolation, CSV review/commit boundaries |
| `frontend/tests/admin-browser-smoke.mjs`, `run_browser_smoke.py` | Real browser/API/MySQL management scenarios and audited fixture verification |

No new npm dependency, backend route, or database migration is needed.

## Run and test

Configure and start the existing PHP/MySQL API as described in `backend/README.md`. Bootstrap an Administrator through `backend/bin/create-admin.php` if one does not exist; no default credentials are distributed. From the frontend directory:

```powershell
npm ci
npm run dev
```

Open `http://127.0.0.1:5173/login` and sign in with that Administrator. Admins arrive at `/admin`; Students retain their `/dashboard` destination. Only Admins pass the Admin route guard, and every Admin endpoint independently verifies the role. Direct attempts by Students redirect to their dashboard and receive HTTP 403 from the API.

Run `npm test`, `npm run lint`, and `npm run build` inside the frontend directory. For isolated browser checks from the repository root:

```powershell
python frontend/tests/run_browser_smoke.py --suite admin
python frontend/tests/run_browser_smoke.py --suite all
```

The runner creates a private loopback-only MySQL/PHP/Vite stack and bootstraps generated Admin/Student credentials in memory. It uses real endpoints for grading fixtures and management actions, verifies actual CSV/PDF downloads, captures desktop/375px mobile screenshots, and checks persistence/audit types in MySQL. It never changes an existing database or application `.env`; private test settings override database/storage through child-process environment variables. All owned servers stop on completion/failure. Diagnostics remain in ignored `.local/student-ui-*`. Chrome is the default; `--browser msedge` selects Edge. Port 5173 must be free. The optional `--hold` preview stops when the printed stop-file path is created.

## Verification results

- **44 Vitest/Testing Library tests passed** across six files: the existing 27 Student checks plus 17 Admin authoring, role-guard, and CSV boundary checks.
- **25 real-browser scenarios passed in one combined run**: 13 Student and 12 Admin scenarios, with no uncaught browser errors. Desktop and 375px mobile layouts were checked for horizontal overflow and captured for visual review.
- Actual filtered CSV and PDF downloads were checked for expected contents/file signatures. Export failures returned as JSON Blobs displayed readable messages.
- MySQL verified completed grading fixtures and all **ten distinct Admin audit types**: exam create/update/archive, question create/update/delete, CSV import, Student deactivate/activate, and result export.
- ESLint passed and the production build succeeded with lazy-loaded Admin routes. The initial JavaScript bundle is approximately 426 kB / 139 kB gzip; charts load separately. Two upstream Zod comment annotations are removed harmlessly by Rollup.
- The test stack was shut down after verification; no existing database or deployment was changed.

The React Router v6 dependency advisories documented in `frontend/README.md` remain a production deployment gate. This phase does not change the requested Router major version. Phase 6 adds browser integrity events and exam interaction restrictions; those signals are not currently generated by the UI.
