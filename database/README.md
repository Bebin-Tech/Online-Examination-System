# Phase 1: database

## Deliverables

| File | Purpose |
| --- | --- |
| `database.sql` | Complete standalone schema plus three seeded exams; primary Phase 1 import |
| `schema.sql` | Schema-only import for a clean production database |
| `seeds/commerce.json` | Human-readable questions, four options, correct answers, and explanations |
| `build_database.py` | Reproducibly generate database.sql from schema and seed content |
| `verify.sql` | Read-only counts and consistency queries |
| `check_database.py` | Clean import and transactional constraint checks in a new disposable database |
| `check_seed_math.py` | Independent Decimal calculations for numerical answer keys |
| `rebase-demo-schedules.sql` | Development-only schedule rebasing for recognized, unused sample exams |

Target: MySQL **8.0.16 or newer**, InnoDB. CHECK enforcement requires 8.0.16+, and the schema uses MySQL's utf8mb4_0900_ai_ci collation. MariaDB is not the supported target. If a local XAMPP database reports MariaDB, use XAMPP for PHP/Apache and install a separate MySQL 8 server for this database. The API connection settings will be added in Phase 2.

No Python dependency is needed to import the delivered SQL. Python 3.10+ is only needed for development checks and regeneration. PHP, Composer, Node, and frontend code are not needed in this phase.

## Import using the MySQL CLI on Windows

From the project root in PowerShell:

```powershell
Set-Location 'C:\Users\bbebi\OneDrive\Documents\Online Examination System\database'
& 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe' --host=127.0.0.1 --port=3306 --user=root -p --default-character-set=utf8mb4
```

Use the installed MySQL client path if different. Enter your existing database-administrator password at the prompt. Then run inside the MySQL client:

```sql
SELECT VERSION();
CREATE DATABASE online_examination CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE online_examination;
SOURCE database.sql;
SOURCE verify.sql;
```

If the database name already exists, choose a new empty database name rather than overwriting it. Import is **one-time**, not idempotent: CREATE TABLE intentionally fails if tables already exist. Do not use the client's `--force` flag. DDL commits implicitly; a failed schema import may leave a partial database. Correct the error and retry in another fresh database. Seed inserts are a separate transaction after all tables have been created.

For phpMyAdmin: connect to the MySQL 8 server, create/select an empty database with utf8mb4_0900_ai_ci collation, then use Import to upload database.sql. Import verify.sql or paste its queries in the SQL tab afterward. Do not place these files under an Apache document root.

For production: import **schema.sql only** into the selected empty host-provided database. Neither SQL file issues CREATE DATABASE, creates MySQL accounts, drops tables, or changes global server settings, making them suitable for restricted hosting database names. Use a dedicated application database user rather than root. Credential/bootstrap tooling is part of Phase 2; the runtime user will not need CREATE/DROP/ALTER privileges.

## Expected demo data

| ID | Exam | Subjects | Questions | Duration | Pass | Correct / wrong | Attempts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Accountancy and Auditing Foundations | Accountancy, Auditing | 12 | 30 min | 40% | +2 / -0.50 | 2 |
| 2 | Economics and Banking Applications | Economics, Banking | 12 | 35 min | 50% | +2 / 0 | 1 |
| 3 | Business Studies and Taxation Concepts | Business Studies, Taxation | 12 | 40 min | 50% | +2 / -0.50 | 2 |

Each subject has six questions. Each exam has two easy, three medium, and one hard question **per subject**, 24 maximum marks, four choices per question, and explanations. Questions and options shuffle by default.

The import captures UTC_TIMESTAMP once. Exams 1 and 3 open one day before import and close 30 days after import. Exam 2 opens one day after import and closes 31 days after import, demonstrating the upcoming state. All schedule timestamps are UTC; the later UI will display Asia/Kolkata. API database connections must also set the session timezone to +00:00.

To rebase an old local sample, run `SOURCE rebase-demo-schedules.sql;` in the client after selecting the database. This updates only recognized system-seeded exams with no attempts. An exam that already has attempts is deliberately left unchanged. Schedule rebasing is a local-development operation, not an application migration.

All Taxation calculations state supplied hypothetical assumptions; they do not assert current tax rates, deductions, or slabs. Arithmetic answer keys are independently checked. Conceptual answers were reviewed during authoring; academic/institutional review is still appropriate before using these samples for an actual assessment.

**No users, passwords, attempts, or fake results are seeded.** The nullable created_by on sample exams denotes system-authored content. Normal API creation will require an Admin. This refines the planning document's optional demo-account proposal: accounts will be created through registration/admin bootstrap in Phase 2 rather than distributing reusable demo credentials.

## Tables and deletion rules

All ten tables have created_at and updated_at with microsecond precision. Mutable tables automatically update updated_at; append-only audit_logs and attempt_events leave it equal to their creation timestamp. IDs are unsigned BIGINT, except hashed rate-limit bucket keys. Foreign keys are enabled throughout import.

| Table | Main data / indexes | Parent deletion |
| --- | --- | --- |
| users | Unique case-insensitive email; role/activation lookup; password hash; token version | Referenced accounts are restricted; deactivate instead |
| exams | Schedule, duration, marking settings, pass percentage, attempt limit, lifecycle; discovery index | Author deletion RESTRICT; archive exams |
| questions | Subject, difficulty, content, explanation, optional marking overrides; exam/filter/order indexes | Exam deletion RESTRICT; soft delete questions |
| options | Four positions, text, correct flag; unique position and at-most-one-correct key | Question deletion CASCADE for unused questions |
| attempts | User/exam/attempt number, server deadline and grace, private JSON snapshot, revision, terminal results | User/exam deletion RESTRICT |
| attempt_answers | Unique attempt/question; selected snapshot option ID; review and grading | Attempt deletion CASCADE for explicit retention purge; question deletion RESTRICT |
| audit_logs | Actor/time/entity indexes, sanitized metadata, request ID, optional packed IPv4/IPv6 | Actor deletion SET NULL; audit record retained |
| password_reset_tokens | Unique SHA-256 token hash, expiry/used state and cleanup indexes | User deletion CASCADE |
| auth_rate_limits | SHA-256 bucket key, failure window, lockout and cleanup indexes | No parent |
| attempt_events | Attempt/type/time index; unique attempt/client-event key | Attempt deletion CASCADE |

All FK updates use RESTRICT. Normal APIs will never physically delete history; deletion rules support controlled retention operations separately.

The options correct_question_id is a VIRTUAL generated column with a unique index. It permits multiple NULL distractors while rejecting a second correct option. It is virtual because stored generated-column dependencies restrict the desired cascading foreign key. The attempts active_user_id is STORED and indexed with exam_id, enforcing a single active attempt per student/exam while allowing multiple terminal attempts. Application inserts omit both generated columns.

## Boundary between database and service rules

Database checks enforce valid settings, positive marks/duration/attempt numbers, bounded penalties, deadlines after starts, valid flags, snapshot shape, complete terminal grades, and total scores between zero and maximum marks. Duration is bounded to eight hours; saved answer grace is 0–30 seconds with default five.

Some rules need transactional application services in Phase 2:

- Exactly four options and at least one correct choice are required before publication/start. The database enforces at most four positions and at most one correct choice, allowing incomplete drafts while they are edited.
- The effective penalty resolves question overrides against exam defaults and cannot exceed effective marks. A penalty override is ignored when the exam disables negative marking. Cross-table comparisons are validated on question/exam edits, publish, and start, and also reported by verify.sql.
- Check student role, activation, schedule, and total attempt limit, then lock the student row and create the attempt. The database uniqueness key independently prevents two active attempts.
- Build a complete private snapshot with fixed question/option order, grading policy version, marks, penalties, pass percentage, and effective deadline. The schema checks outer shape, not every nested business field.
- Answer question IDs must belong to the attempt's snapshot and exam; option IDs must belong to that snapshot question. selected_option_id deliberately has no live options FK, preserving history when options are replaced.
- Lock attempts for answer revisions and finalization; reject stale writes, late answers, terminal edits, and attempts to reopen a completed exam.
- Grading writes per-question and total results atomically, floors the total at zero, and compares exact pass ratios before rounding display percentages. NULL grades mean not yet graded; an unanswered terminal question is is_correct=0 and awarded_marks=0.
- Neither question membership in attempts nor immutable terminal state is implemented with database triggers. Service ownership and transaction tests in later phases will enforce those boundaries.
- Audit actor roles and reset-token hash formatting are service-validated. Do not accept arbitrary metadata/events or expose snapshots, correct flags, or reset hashes to students.

This separation keeps authoring usable and avoids pretending a row CHECK can validate another table's state. verify.sql detects consistency issues; it does not repair data or replace authorization checks.

## Run development checks

From the project root:

```powershell
python database\build_database.py --check
python database\check_seed_math.py
```

After editing schema.sql or seeds/commerce.json, regenerate and rerun those checks:

```powershell
python database\build_database.py
```

For executable database constraint checks, use a **new disposable database**, not the application database. Configure a saved login without putting a password in shell history:

```powershell
& 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql_config_editor.exe' set --login-path=exam-local --host=127.0.0.1 --user=root --password
python database\check_database.py --mysql 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe' --login-path exam-local --user root --port 3306 --database online_examination_phase1_check
```

The script reads saved login credentials, explicitly uses the supplied host/port/user, creates the named database if necessary, refuses a database containing tables, imports the full SQL, and runs transactional positive/negative checks. Use a fresh database name on subsequent runs. It never drops a database or disables foreign keys. Failed mutation cases are rolled back on connection close; successful cases explicitly roll back. The imported demo database remains available for inspection. Python subprocess calls pass SQL through standard input and never place passwords in arguments or output.

Expected read-only results: 10 tables, zero users, three exams, 36 questions, 144 options; 12 questions per exam; six per subject. All violation queries below the summaries in verify.sql must return zero rows.

## Phase 1 verification record

Executed locally against a separately initialized MySQL Community Server 8.0.46 on loopback port 33079, isolated from any existing database. No existing server credentials or application data were used. The temporary test server was shut down after checking. Its data files are ignored under .local/ and are not deployment artifacts.

- Full schema/seed import: passed.
- 45 executable database checks: passed, including invalid-setting rejection, uniqueness/FK rules, grading-state checks, active-attempt release, cascade/RESTRICT/SET NULL behavior, and rollback cleanup.
- All 16 numerical sample-answer checks: passed using independent Decimal calculations.
- Generated-file consistency and compilation of all three Python scripts: passed.

The initial import revealed a MySQL generated-column/FK restriction; changing the single-correct-option key to VIRTUAL resolved it. The final standalone import was then tested from a fresh database. No frontend/API is implemented in this phase.

Database behavior references: [MySQL CHECK constraints](https://dev.mysql.com/doc/refman/8.0/en/create-table-check-constraints.html), [generated columns](https://dev.mysql.com/doc/refman/8.0/en/create-table-generated-columns.html), and [foreign keys](https://dev.mysql.com/doc/refman/8.0/en/create-table-foreign-keys.html).

Stop here and say `next` to start Phase 2: backend API.
