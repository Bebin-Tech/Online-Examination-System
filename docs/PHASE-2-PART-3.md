# Phase 2, Part 3: administration API

## Delivered scope

The PHP backend phase now covers authentication, Student examination delivery/results, and Admin management/reporting. This part adds 18 Admin routes, a working CSV import template, PDF/CSV exports, and integration scenarios. The database schema is unchanged. Frontend screens, browser anti-cheat events, the broad security review, and deployment remain their scheduled later phases.

| Method | Route relative to /api/v1 | Purpose |
| --- | --- | --- |
| GET, POST | /admin/exams | List/filter exams or create a draft |
| GET, PUT, DELETE | /admin/exams/{id} | Read, update, or archive an exam |
| GET, POST | /admin/questions | Filter questions or create a four-option question |
| GET, PUT, DELETE | /admin/questions/{id} | Read, edit, or soft-delete a question |
| POST | /admin/questions/import-csv | Validate/preview or transactionally commit an uploaded CSV |
| GET | /admin/results | Search/filter/sort/paginate final results |
| GET | /admin/results/{id} | Review a final attempt and integrity-event counts |
| GET | /admin/results/export | Download the filtered result set as CSV or PDF |
| GET | /admin/students | Search/filter/paginate Students |
| PATCH | /admin/students/{id} | Activate/deactivate a Student with an audited reason |
| GET | /admin/stats | Average score/percentage, pass rate, attempts by exam, top performers |
| GET | /admin/audit-logs | Paginated audit records, optionally filtered by actor |

## Implementation

Repository root: `C:\Users\bbebi\OneDrive\Documents\Online Examination System`.

| File under backend/ | Responsibility |
| --- | --- |
| src/Controllers/AdminController.php | Role-protected endpoint handlers, upload validation, rate limits |
| src/Utils/AdminInput.php | Allowlisted exam/question fields, strict types, UTC dates, monetary validation |
| src/Services/AdminGuard.php | Recheck/lock an Admin account at mutation time |
| src/Services/AdminAuthoringService.php | Transactional CRUD, parent exam locks, publication validation, history-safe edits |
| src/Services/CsvQuestionService.php | Strict CSV syntax, UTF-8/header/row validation, normalized preview, revalidated import |
| src/Services/AdminDirectoryService.php | Exam/question/Student directories, activation changes, audit reads |
| src/Services/ResultFilters.php | Shared allowlisted filter predicates and sorting for reports/exports |
| src/Services/AdminReportService.php | Final result reviews, aggregates, bounded exports, expiry refresh |
| src/Services/ResultsExportService.php | Formula-safe CSV and escaped local-only PDF rendering |
| src/Utils/DownloadResponse.php | Binary download response alongside the standard JSON response |
| templates/results-report.php | A4 landscape report, repeating table headings, wrapped text, page numbering |
| resources/questions-template.csv | Two real Commerce sample rows using the supported import contract |
| tests/admin_http_checks.py | Admin HTTP/upload/export/activation/audit/concurrency scenarios |

Application wiring, routes, Composer files, the expiry service, CORS exposed headers, lint targets, and the existing smoke runner were extended. The committed Composer lockfile now includes dompdf/dompdf and its dependencies. Runtime PDF cache/temp files stay under ignored backend/storage/pdf, outside public/.

## Authoring and history rules

- All Admin routes independently require the current active Admin role through middleware. Mutation transactions lock/recheck activation, role, and token version; caller-provided created_by/role/deleted_at fields are rejected.
- Create exams as draft, add valid questions, then publish. Creating or publishing an empty exam returns 409. An exam supports 1–500 active questions when published, duration 1–480 minutes, a positive attempt limit, pass percentage 0–100, and coherent default/effective marking settings.
- Schedule input requires an ISO 8601 timestamp with an explicit offset or Z. Invalid calendar dates, missing timezones, and reversed schedules return 422. Values are normalized to database UTC and returned as ISO UTC.
- PUT supports validated partial updates: omitted fields preserve their latest saved values. Two writes are serialized by the parent exam lock; if they update the same field, the later write wins. There is no optimistic version/If-Match contract in this phase.
- Question requests require four distinct option texts and one correct flag. Subject/difficulty are allowlisted. Questions cannot be moved between exams. A settings-only edit preserves live option IDs; supplying options replaces them with new IDs. Started attempts retain their saved old IDs/content/answer keys.
- All exam/question changes lock the same parent exam row used by Student start. The parent is discovered before the write transaction where needed, so its first consistent read occurs after acquiring that lock. This avoids stale repeatable-read content and mixed-version snapshots.
- Deleting an exam archives/deactivates it with deleted_at, preserving questions, attempts, and results. Soft-deleted exams cannot be edited/restored through this API. Deleting a question deactivates it with deleted_at. Removing the last active question of a published exam is rolled back; switch the exam to draft first if needed.
- Delete retries are idempotent while the parent remains accessible, and do not duplicate audit records. Physical deletion is not exposed.
- Successful mutations and their audit records commit together. Audit metadata contains field names, entity IDs, import digest/count, activation reason, or export count/filter summary, rather than passwords, JWTs, full snapshots, or question answer content.

## CSV workflow

Use [../backend/resources/questions-template.csv](../backend/resources/questions-template.csv) as the exact UTF-8 header/format reference. There are eleven columns:

```csv
subject,difficulty,question,option_a,option_b,option_c,option_d,correct_option,explanation,marks,negative_marks
```

Upload one file using multipart/form-data fields `exam_id`, `mode` (preview or commit), and `file`. The server parses CSV content rather than trusting its filename/MIME. Browser clients should let FormData set its own multipart boundary.

- Maximum file size: 2 MiB. Maximum question rows: 500. The total active questions after import must still fit the exam's 500-question cap.
- UTF-8 BOM is accepted. Commas, doubled quotes, and newlines inside properly quoted fields are supported. LF/CRLF line endings are supported; malformed quotes, invalid UTF-8/null bytes, incorrect headers/column counts, and invalid field values are rejected.
- correct_option is A/B/C/D, case-insensitive. Empty marks/negative_marks inherit exam defaults. Explanations may be blank. All imported rows are active and receive appended positions.
- Preview is read-only for domain data: valid normalized questions and logical CSV record numbers are returned. Invalid records produce standard 422 errors.rows with row/field messages, while valid preview rows remain available in data.rows. Each record currently reports its first failing validation group.
- Commit reuploads/revalidates the file and validates again against the locked current exam settings. Preview is not a promise that concurrent later authoring will leave it valid.
- Every insert is in one transaction. Any invalid row or final exam-cap/publication failure imports nothing; auto-increment gaps after a rollback are normal. Recommitting the same valid file intentionally creates another batch; automatic duplicate detection is not promised.
- A successful commit returns imported count and new question IDs, with one audited digest/count record. Raw uploads are not retained.

## Reporting, filters, and metric definitions

Result reports contain submitted/expired terminal attempts only. They support exam_id, student_id, subject, passed, search, date_from/date_to, sort/direction, and bounded pagination. Shared predicates are used by exports so a download applies the same filters as its table, across all matching pages.

Subject and exam title come from snapshots; Student name/email come from the current account. Search matches Student name/email and historical exam title. SQL identifiers/sort keys are allowlisted; values and pagination bounds are bound parameters. Date-only bounds are UTC days with an inclusive last day; full ISO timestamps permit precise boundaries.

Dashboard averages are unweighted means across all matching terminal attempts, including repeats. Pass rate is passed/total as a two-place percentage; empty averages/rates are null. Top performers are the ten Students ordered by mean percentage, then best percentage, then Student ID. The attempts-per-exam series includes the 100 busiest matching exams; it uses a representative stored title if historical titles differ. Average raw score is meaningful alongside average percentage because exams can have different maximum marks.

Reports/stats finalize up to 100 globally expired attempts per read and expose expirations_pending when more remain. The existing CLI finalizer can drain a backlog. A specific Admin review targets that attempt for expiry finalization before reading it. Active pre-expiry reviews return 409; final review includes the immutable question review, Student identity, and integrity-event counts. Those counts are empty until the later anti-cheat event workflow records events.

## Export behavior and PDF verification

- CSV: UTF-8 with BOM, CRLF records, stable column header, quoted CSV escaping, maximum 5,000 matching rows. Text beginning with formula characters after ASCII whitespace/control prefixes receives a leading apostrophe.
- PDF: A4 landscape, maximum 200 matching rows, DejaVu Sans, clearly labeled UTC times, repeated column headings, intact rows, and numbered footers. The report contains ID, Student/email, exam/attempt, marks, percentage, outcome, and finalization time.
- Both downloads use Content-Disposition attachment and are no-store. CORS exposes Content-Disposition so a browser client can use the server filename. Download errors remain standard JSON; successful files are explicit exceptions to the JSON envelope.
- The requested sort/filter set applies to the entire bounded download; page/per_page are rejected. Empty exports are supported. Oversized requests return 422 and require narrower filters rather than silently truncating.
- PDF HTML escapes every data value. Remote resources, inline PHP, and PDF JavaScript are disabled; resource access is restricted to Dompdf's bundled directory. No arbitrary HTML/CSS/file path is accepted from an API caller.
- Single-page and three-page reports were rendered with bundled Poppler and every page inspected. Column headings repeat, text is legible, user markup remains literal, rows/footer do not overlap, and page numbers are consistent. These are local test fixtures under ignored .local/, not production data or a load benchmark.

## Student activation

PATCH requires a boolean is_active and a nonempty reason of up to 500 characters. Only Student accounts can be targeted; targeting an Admin returns 404. Each real state transition increments token_version. Deactivation also consumes outstanding reset tokens. Reactivation never makes an old access JWT valid again. Repeating the same state is idempotent and adds no transition audit/version increment. Historical attempts/results remain available to Admin reporting.

## Run and test

From backend/, install the new locked PDF dependency and use the existing .env/database setup:

```powershell
composer install
composer validate --strict
composer lint
composer cs
composer test:auth
composer test:attempts
composer audit
composer serve
```

PHP DOM/mbstring must be enabled; the extension set is checked by Composer. Apache/PHP needs write access to storage/logs, storage/mail for local mail, and storage/pdf for PDF temp/cache. Keep public/ as the only web document root. For CSV uploads configure PHP upload_max_filesize at least 2M and post_max_size above the complete multipart body, for example 4M. No schema migration or additional application .env keys are needed.

From the repository root, run the complete disposable-database regression suite:

```powershell
python backend\tests\run_auth_smoke.py --with-admin
python database\build_database.py --check
```

The runner initializes its own MySQL instance, runs auth/Student/Admin requests and independent concurrent PHP workers, writes ignored PDF samples, stops both servers, and removes generated reset mail. It does not connect to an installed application database. All test SQL sessions explicitly use UTC, matching the API's PDO sessions. Binary paths can be supplied through --php, --mysqld, and --mysql as documented in the backend setup guide.

## Final verification record

On 3 December 2026, using PHP 8.2.36 and MySQL 8.0.46:

- All 247 HTTP/database/CLI checks passed: 155 prior auth/Student scenarios and 92 Admin scenarios. These include real multipart uploads, rollback after a full 500-row import exceeds the exam cap, both export size limits, token/reset revocation, audit idempotency, and independent concurrent authoring/start workers.
- All 16 auth/foundation and 19 grading/presentation checks passed: 282 behavioral checks total.
- All 52 PHP files passed syntax checks; PSR-12 reported zero errors/warnings. All three Python integration modules compiled.
- Composer manifest/lock validation and platform requirements passed. The locked advisory audit reported no known dependency vulnerabilities at check time. Dompdf 3.1.6 is installed through Composer; its [maintained documentation](https://github.com/dompdf/dompdf) informed the restricted renderer configuration.
- The original standalone database SQL still matches its schema/seed sources; no migration was introduced.
- Actual exported one-page and three-page PDFs were rendered with Poppler and all pages visually inspected. PDF extraction verified all 31 multi-page records, repeated headings, footer numbers, landscape pages, and no JavaScript action.
- Temporary PHP/MySQL servers were stopped and generated reset emails removed. PDF fixtures/diagnostics are retained under ignored .local/.

A new reset-token fixture initially failed because its separate test-client connection inherited the host timezone. The test SQL helper now explicitly sets UTC on every connection, matching the API's existing PDO policy. The complete suite was rerun successfully after that correction. This is distinct from an application reset-token defect.

End of Phase 2: stop here and say `next` to begin Phase 3, the security review/hardening phase.
