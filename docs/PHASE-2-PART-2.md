# Phase 2, Part 2: student exam API

## Delivered behavior

Student-only endpoints now cover exam discovery/details, start/resume, answer batches, submission, results, result history, and dashboard statistics. They use the existing Phase 1 database with no migration. All require a valid active Student session; Admin accounts use separate endpoints in Part 3.

| Method | Endpoint relative to /api/v1 | Behavior |
| --- | --- | --- |
| GET | /exams | Paginated published/active catalog with subject/search/availability filters |
| GET | /exams/{id} | Metadata, marking settings, eligibility, and active attempt ID |
| POST | /exams/{id}/start | Create a fixed attempt or return the existing active one; issue a covering JWT |
| GET | /attempts/{id} | Resume saved question/option order, answers, review flags, revision, and timing |
| PUT | /attempts/{id}/answer | Validate and atomically save a revisioned batch of up to 100 answers |
| POST | /attempts/{id}/submit | Grade committed answers exactly once and return result review |
| GET | /attempts/{id}/result | Return a terminal attempt's result; deny review before submission/expiry |
| GET | /my-results | Own terminal attempts with exam/subject/pass filters and pagination |
| GET | /my-stats | Own completed attempts, average/best percentage, pass rate, and exam count |

The browser autosave interval, countdown display, confirm-submit dialog, and timeout-triggered client call are Phase 4 UI work. This part implements the API rules they depend on. Anti-cheat browser events and their endpoint remain Phase 6 work.

## Files and responsibilities

Paths are relative to the repository root; the actual root is `C:\Users\bbebi\OneDrive\Documents\Online Examination System`.

| File | Responsibility |
| --- | --- |
| backend/src/Controllers/StudentController.php | Request/query validation and Student endpoint responses |
| backend/src/Models/Exam.php | Live exam/question loading and catalog query |
| backend/src/Models/Attempt.php | Ownership-scoped attempt and answer loading |
| backend/src/Services/AttemptService.php | Transactions, deadlines, start/save/finalize lifecycle, and expiry batches |
| backend/src/Services/SnapshotService.php | Fixed content, effective grading settings, secure shuffle, exam validation |
| backend/src/Services/AttemptPresenter.php | Explicit safe response mapping and terminal review mapping |
| backend/src/Services/GradingService.php | Integer-cent scoring, inclusive exact pass comparison, subject breakdown |
| backend/src/Services/StudentCatalogService.php | Discovery, result-history queries, and Student dashboard aggregates |
| backend/src/Utils/Clock.php | Database UTC clock, deadline arithmetic, ISO timestamps |
| backend/src/Utils/Decimal.php | Exact two-place decimal conversion and display formatting |
| backend/src/Utils/Query.php | Allowlisted bounded filters and pagination |
| backend/bin/finalize-expired-attempts.php | Optional cron/CLI timeout finalizer |
| backend/tests/attempt-smoke.php | Independent grading and safe-presentation checks |
| backend/tests/student_http_checks.py | Real HTTP, database, and concurrent-worker scenarios |
| backend/tests/attempt-worker.php | CLI-only, testing-only concurrent service worker |

Application.php, routes/api.php, Config.php, composer.json, .env.example, the integration runner, and the setup/API documentation were extended. All code is in the delivered files; no generated route stubs or placeholder responses are used.

## Time and attempt semantics

1. New starts require `starts_at <= database_now < ends_at`, a published/active/unarchived exam, a valid question set, and remaining attempts.
2. Start locks the Student row and exam row. The stored deadline is the earlier of start + duration or schedule close. Duration cannot be provided by the browser.
3. The DB-generated nullable unique key independently prevents two active attempts for one Student/exam. A duplicate start returns HTTP 200 and the same active attempt; a new start returns 201. Completed/expired attempts both consume the configured total limit.
4. An active attempt can be resumed after an exam is archived/deactivated. Existing content/settings/deadline are unchanged. Account deactivation or token-version revocation still denies access.
5. ANSWER_GRACE_SECONDS defaults to five and is configurable from 0–30. Its value is copied onto the attempt, so configuration changes do not change an existing attempt. Answers are accepted through deadline + saved grace, inclusively. The displayed timer ends at deadline; grace is for transport, not additional advertised exam time.
6. Answer/submit/resume operations recheck account state and lock the owned attempt before reading current database time. A queued request cannot use its earlier arrival time to extend the deadline.
7. Manual submission before deadline produces submitted status; submission at/after deadline produces expired status. Either is a terminal graded result. Explicit submission closes the attempt immediately, including during grace; the client must flush saves before submitting.
8. Past-grace access finalizes an active attempt before returning its new state. A rejected late save still commits expiry finalization. A failed restart due to an exhausted limit also preserves the old attempt's expiry result.
9. submitted_at records the actual server finalization time, including delayed cron/lazy finalization. deadline_at records when advertised answering time ended.

Every timing response includes server_now, started_at, deadline_at, saved grace, status, revision, and submitted_at. These timestamps use database UTC with microseconds; the UI must estimate elapsed time using its monotonic clock and resync on focus/refresh. Do not derive enforcement from the browser's local clock.

Start/resume-via-start returns `data.session` with a newly signed token covering at least the effective remaining deadline plus saved grace and 15 minutes, or the configured normal JWT lifetime, whichever is longer, capped at 12 hours. Exams are capped at eight hours. The client must replace its token with this returned session before entering the exam. Password change/reset/version revocation can still invalidate it; expiry coverage does not override account security.

## Snapshot and grading policy

- Start copies title/instructions, pass threshold, all active question content/subjects/difficulty/explanations, effective marks/penalties, correct option IDs, and option IDs/text into a private version-1 snapshot. The question/option arrays are shuffled once using random_int-based Fisher-Yates and saved in that order.
- Every question immediately receives an attempt_answers row, even before selection. Historical question FKs therefore protect all started content, not just answered questions.
- Admin authoring in Part 3 must lock the exam row before mutating questions/options/settings, preserving a consistent snapshot. Future physical retention purges must respect historical references; normal authoring uses soft deletion.
- Snapshot validation requires 1–500 active questions, exactly four options/one correct answer each, positive marks, and effective penalties no higher than marks. Disabling exam negative marking forces a zero effective penalty even if a question has an override.
- Student start/resume responses use explicit field allowlists; correct IDs, correct flags, explanations, awarded marks, and the private JSON are excluded. Even a terminal resume response remains safe; correct-answer review is provided through the result/submission endpoint only.
- Correct answers earn effective marks; wrong answers subtract effective penalty; unanswered questions earn zero. Calculations use integer hundredths, never floating-point accumulation. Final score is floored at zero after summing signed question scores.
- Percentage is displayed to two decimals using integer half-up rounding. Pass/fail compares the exact ratio against the snapshotted pass percentage, inclusively, before rounding. A displayed 33.34% can still fail a 33.34% threshold if its unrounded ratio was 33.335%.
- Subject scores retain their signed raw totals; subject display percentages are floored at zero. Their scores sum to raw_score, which can differ from the floored overall score. UI charts must label that distinction.
- Grades, per-question outcomes, state transition, and audit record commit in one transaction. Repeated submit returns the same persisted grade/submitted_at; server_now naturally advances. No reopen or terminal-answer update API exists.

## Save protocol for the later frontend

Start at answer_revision=0. Send only changed questions in batches of 1–100, each with all three fields: question_id, selected_option_id (positive integer or null), marked_for_review (boolean). Each accepted new batch uses current revision + 1. Duplicate question IDs, foreign question/option IDs, unknown fields, and client grading fields are rejected without any partial save.

Serialize saves per attempt across UI actions and split more than 100 changed questions into consecutive batches. If a response is lost, retrying the exact current revision with matching saved values is accepted without incrementing again. A revision gap, older revision, or different content at the current revision returns 409. On conflict, GET the attempt, reconcile pending local edits, then send the next server revision; never blindly increment until a request is accepted.

Use the server's saved state to resume after refresh. Before manual submission, wait for pending saves and flush remaining changes. POST submit accepts an empty object/no body; inline answers and grading fields are rejected. A save/submission race grades whichever changes were committed before finalization and rejects changes afterward. The UI must show unsaved/retry status instead of claiming local-only changes are stored.

## Lazy expiry and cron

Discovery, result-history, and statistics access each finalize up to 100 of the current Student's past-grace attempts. Their response includes expirations_pending=true if more remain; fetch again to drain this exceptional backlog. This bound prevents one read request from performing unbounded grading. A specific attempt request always handles that owned attempt directly.

For timely reporting when a Student never returns, run from backend/:

```powershell
php bin/finalize-expired-attempts.php 100
```

The optional batch size is 1–1000. Run it approximately once per minute with your host's cron or task scheduler; invoke again if the batch fills. It uses existing environment configuration and no web endpoint. Correct deadline enforcement does not require the scheduler.

Cron locks one attempt at a time and rechecks its deadline/state. Expiry audits have a NULL system actor so cron does not acquire a user FK lock while holding the attempt, avoiding a lock-order cycle against Student operations. Concurrent cron/submission attempts produce one terminal grade/audit event.

## Run and test

Reuse the Part 1 setup in [../backend/README.md](../backend/README.md): import Phase 1 SQL once, configure backend/.env, then run `composer serve` from backend/ or the XAMPP virtual host. Existing .env files may add ANSWER_GRACE_SECONDS=5; omission uses the same default. No dependency installation/update or SQL migration is needed beyond the committed Part 1 Composer lockfile.

From backend/:

```powershell
composer validate --strict
composer lint
composer cs
composer test:auth
composer test:attempts
```

From the repository root:

```powershell
python backend\tests\run_auth_smoke.py --with-student
python database\build_database.py --check
```

The runner accepts --php, --mysql, and --mysqld binary paths as described in the setup guide. It runs the Part 1 regression checks and Part 2 scenarios against a newly initialized ignored database; it does not use application data. Concurrency scenarios spawn independent PHP CLI workers on the same isolated database. They test real transaction/row-lock behavior without requiring a multi-worker HTTP server. This is not a production load benchmark. All temporary server processes are stopped after the run.

Validation on 3 December 2026 using PHP 8.2.36 and MySQL 8.0.46: 155 HTTP/database/CLI checks passed (54 existing auth checks and 101 new Student scenarios), plus 19 grading/presentation checks and all 16 auth/foundation checks: 190 checks total. All 41 PHP files passed syntax validation, PSR-12 reported zero errors/warnings, Composer manifest/lock validation passed, and both Python runner modules compiled. Phase 1 database.sql still matches its sources. The isolated test servers were shut down and generated reset emails were removed. PHPUnit suites, Postman collection, and browser component tests remain Phase 7 work.

Stop here. Say `continue` for Phase 2, Part 3: Admin authoring, CSV import, results/exports, students, and statistics.
