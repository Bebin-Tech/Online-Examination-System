# Online Examination System for Commerce Students

Phase 0 — planning baseline. Implementation begins only after approval through `next`.

## 1. Problem statement

Commerce students need a reliable way to take scheduled practice and assessment exams, resume interrupted sessions, and understand their performance. Administrators need controlled question authoring, assessment settings, student management, and accurate reports. Paper-based and loosely controlled online workflows create marking errors, inconsistent time limits, and unnecessary reporting work.

## 2. Objectives and scope

- Deliver a responsive Student and Admin application covering Accountancy, Economics, Business Studies, Taxation, Auditing, and Banking.
- Enforce eligibility, schedules, duration, attempt limits, and marking on the server.
- Preserve submitted work and produce reproducible scores and clear performance reviews.
- Support individual question entry and validated CSV import.
- Provide usable local installation and documented shared-hosting/VPS deployment.
- Provide automated tests and a manual acceptance checklist before deployment.

Initial scope: single organization, English interface, single-choice questions with exactly four options and one correct answer, one answer per question, one timezone-aware schedule, and two roles. Each exam may contain questions from multiple subjects. All marks use decimal arithmetic with two decimal places. No payments, live video proctoring, descriptive-answer grading, multi-tenant administration, or claims of cheat-proof delivery.

## 3. Assumptions and decisions

1. Use React 18, Vite, React Router v6, Axios, Tailwind CSS, Zustand, React Hook Form, Zod, and Recharts.
2. Use PHP 8.2, a small custom router, PDO, Composer, firebase/php-jwt, and vlucas/phpdotenv. Central middleware handles errors, authentication, authorization, and request IDs. Composer lockfiles and the npm lockfile are committed after dependency installation.
3. Use MySQL 8 with InnoDB, utf8mb4, and UTC timestamps. The interface displays Asia/Kolkata by default and labels its timezone. Schedule input is converted explicitly to UTC.
4. Registration always creates Students. The first Admin is created by a CLI bootstrap command; no fixed or public default password is shipped.
5. Public registration is enabled locally and configurable in production. Email verification is outside the initial scope; email delivery is required for production password resets.
6. Default attempt limit is one; admins can configure a positive integer per exam. At most one in-progress attempt exists for a student and exam.
7. A student must start during the half-open schedule window [starts_at, ends_at). Effective deadline is min(started_at + duration, ends_at). All duration and schedule values are server authoritative.
8. A five-second answer-transport grace period is configurable. The UI still ends at the advertised deadline. After deadline + grace, all answer mutations are rejected; submission remains available to finalize previously saved answers.
9. Question and option order are shuffled once and persisted. Content, correct options, marks, penalties, pass percentage, and schedule-derived deadline are snapshotted at attempt creation, so later authoring cannot change an existing attempt's score.
10. Results and correct-answer review are available after submission. This permits students to share answers with peers; delayed result release is a future extension if a high-stakes assessment requires it.
11. The total score is floored at zero after summing signed question scores. Unanswered questions score zero; wrong answers deduct the configured penalty. Pass threshold is an inclusive percentage comparison.
12. First implementation uses same-origin hosting for the frontend and `/api` in production. Local development uses the Vite origin and a configured XAMPP API origin.
13. Browser anti-cheat signals are advisory and never proof of misconduct. Network disruptions must not erase already saved answers.
14. Deployment destination and credentials can be supplied in Phase 8. Configuration and deployment packages can be completed without them; a live deployment requires access to the chosen host.

## 4. Roles and authorization

| Capability | Student | Admin |
| --- | --- | --- |
| Register and authenticate | Yes | CLI-provisioned account, then authenticate |
| Browse available/upcoming exams | Yes | Through admin management |
| Start/resume/answer/submit attempts | Own attempts | No impersonation |
| View results and answer reviews | Own submitted attempts | All submitted attempts |
| Update own profile/password | Yes | Yes |
| Manage exams/questions/imports | No | Yes |
| Manage student activation | No | Yes |
| Export results and view aggregate reports | Own UI results only | Yes |
| Read secrets or password hashes | Never | Never |

Disabled accounts cannot authenticate or use existing access tokens. Deactivation does not delete results. Student-targeting admin routes cannot alter Admin accounts.

## 5. Functional requirements

### Authentication and accounts

- Register with name, unique case-normalized email, and validated password.
- Login using generic failure messages, account checks, throttling, and temporary lockout.
- Return authenticated profile, update name, and change password after checking current password.
- Request password reset without revealing whether the email exists; deliver a short-lived single-use token through email.
- Invalidate outstanding tokens on password change/reset or account disablement using a per-user token version.
- Keep access JWTs in memory/sessionStorage according to the documented frontend policy, never in URLs. SessionStorage supports refresh/resume but is exposed if XSS occurs; short expiry and XSS controls remain necessary.
- Use a configurable access-token lifetime, initially two hours. Exam start requires enough remaining token lifetime for that exam; a server-issued replacement token can cover the effective deadline plus 15 minutes, bounded by a configured maximum exam duration and token lifetime. No silent expiry during a permitted exam.
- Logout clears local credentials. Immediate server revocation of a single stolen token requires a token denylist or session store, which is outside the initial token-version design; changing a password revokes all tokens.

### Exam authoring and discovery

- Admins create draft exams, set publication/activation, schedule, duration, pass percentage, attempt limit, and shuffle behavior.
- Each question has a subject, difficulty, prompt, explanation, four options, correct option, marks, and optional penalty override.
- Exams expose counts and maximum marks without correct-answer information.
- Students see upcoming, available, completed, exhausted, and expired states derived from current server time and their attempts.
- Published exams must have at least one active valid question, a valid schedule, positive duration, and a valid marking configuration.
- Existing attempt snapshots survive later exam or question changes. Deactivating an exam blocks new starts; already started attempts can finish to their stored deadline unless an account is disabled.
- An exam with attempts is archived through soft deletion; historical rows are never removed through CRUD.

### Exam delivery and grading

- Start is transactional and idempotent for an existing active attempt; simultaneous requests cannot create duplicates or exceed the attempt limit.
- Return the active attempt and its saved answers to support reload/resume.
- Store stable shuffled question and option IDs; validate every answer against the stored attempt snapshot.
- Support clearing answers and setting a review flag independently.
- Save changed answers every ten seconds, immediately on navigation when needed, and before explicit submission. Display save status and retry transient failures.
- Use monotonic per-attempt client save revisions to reject stale autosaves; serialize writes in the client and lock the attempt while applying them.
- Use server_now and deadline_at to estimate remaining time; resync on resume, window focus, and periodic attempt refresh.
- Confirm manual submission and auto-submit on timeout. Submission grades only committed answers, is transactional and idempotent, and returns the same result on repetition.
- Expired in-progress attempts are finalized on access; an optional cron command finalizes unattended attempts for timely admin reporting. Correctness does not depend on cron being available.
- Return result score, maximum score, percentage, pass/fail, question review, and subject aggregates after submission only.

### Administration and reporting

- Provide exam/question CRUD, safe soft deletion, CSV preview and all-or-nothing import.
- List results using bounded pagination and allowlisted search/filter/sort fields.
- Show averages, pass rate, attempts per exam, and top performers using submitted attempts only. Include metric definitions in the UI/help text.
- Export filtered results as CSV and PDF. Prevent spreadsheet formula injection in CSV cells.
- List students and activate/deactivate accounts with audited reasons.
- Record admin mutations, authentication security events, and exam integrity events without storing secrets.

## 6. Non-functional requirements

| Area | Requirement / acceptance target |
| --- | --- |
| Correctness | Deterministic server grading; deadline, duplicate submit, and simultaneous start tests pass |
| Security | Prepared queries, strict validation, ownership checks, secure password hashes, secret-free logs, HTTPS |
| Performance | Target p95 < 500 ms for ordinary API reads/writes at 50 concurrent students on a documented baseline host; validate before making capacity claims |
| Reliability | Transactional attempt lifecycle, replay-safe submission, visible save state, recoverable refresh |
| Accessibility | Keyboard navigation, semantic controls, labeled forms, visible focus, sufficient contrast; aim for WCAG 2.2 AA and verify relevant flows |
| Responsiveness | Usable exam navigation and forms from 360 px mobile width through desktop |
| Maintainability | PSR-12 PHP, layered services, centralized API client/errors, environment-driven configuration |
| Privacy | Collect only necessary account/results data; configure retention, restrict exports, never log reset tokens/JWTs/passwords |
| Observability | Request IDs, sanitized server error logs, audit records, readiness check without secret disclosure |
| Portability | No mandatory queue/Redis; Apache shared hosting supported with optional cron and SMTP |
| Recovery | Document encrypted off-host backups and verify a database restore before production release |

## 7. Use cases and flows

Use cases: UC01 Register; UC02 Login/logout; UC03 Request/reset password; UC04 View dashboard; UC05 Browse exam/details; UC06 Start/resume attempt; UC07 Answer/review/autosave; UC08 Submit/timeout; UC09 Review results; UC10 Update profile/password; UC11 Manage exams; UC12 Manage questions; UC13 Preview/import CSV; UC14 Filter/export/review results; UC15 Manage students; UC16 View statistics; UC17 Record integrity signals.

Student flow:

```mermaid
flowchart TD
    A[Landing] --> B[Register or login]
    B --> C[Student dashboard]
    C --> D[Exam details and eligibility]
    D --> E[Start or resume]
    E --> F[Answer, review, autosave]
    F --> G{Submit or timeout?}
    G -->|Continue| F
    G -->|Finalize| H[Server grades saved answers]
    H --> I[Result and subject breakdown]
    C --> J[Profile or past results]
    B --> K[Request reset email]
    K --> L[Single-use reset token]
    L --> B
```

Admin flow:

```mermaid
flowchart TD
    A[Admin login] --> B[Statistics dashboard]
    B --> C[Create draft exam]
    C --> D[Enter questions or preview CSV]
    D --> E[Validate and publish with schedule]
    E --> F[Monitor submitted results]
    F --> G[Filter, export, review attempt]
    B --> H[Manage student activation]
    C --> I[Audit each mutation]
    H --> I
```

Attempt state machine: `in_progress -> submitted` for manual submission, or `in_progress -> expired` for timeout finalization. Both terminal states have immutable grades and a submitted_at timestamp. A failed save never changes state; a failed transaction is rolled back. No terminal attempt can be reopened.

## 8. Data model

The seven requested domain tables are retained. Three supporting tables provide password resets and reliable throttling/security event tracking. Final DDL and seed records belong to Phase 1.

```mermaid
erDiagram
    USERS ||--o{ EXAMS : authors
    USERS ||--o{ ATTEMPTS : takes
    EXAMS ||--o{ QUESTIONS : contains
    QUESTIONS ||--|{ OPTIONS : offers
    EXAMS ||--o{ ATTEMPTS : receives
    ATTEMPTS ||--o{ ATTEMPT_ANSWERS : records
    QUESTIONS ||--o{ ATTEMPT_ANSWERS : identifies
    USERS o|--o{ AUDIT_LOGS : acts
    USERS ||--o{ PASSWORD_RESET_TOKENS : requests
    ATTEMPTS ||--o{ ATTEMPT_EVENTS : logs

    USERS {
        bigint id PK
        string email UK
        string password_hash
        enum role
        boolean is_active
        int token_version
        datetime created_at
        datetime updated_at
    }
    EXAMS {
        bigint id PK
        bigint created_by FK
        string title
        decimal pass_percentage
        int duration_minutes
        datetime starts_at
        datetime ends_at
        decimal marks_per_question
        boolean negative_marking_enabled
        decimal negative_marks
        int attempt_limit
        boolean shuffle_questions
        boolean shuffle_options
        enum status
        boolean is_active
        datetime deleted_at
    }
    QUESTIONS {
        bigint id PK
        bigint exam_id FK
        enum subject
        enum difficulty
        text prompt
        text explanation
        decimal marks_override
        decimal negative_marks_override
        boolean is_active
        datetime deleted_at
    }
    OPTIONS {
        bigint id PK
        bigint question_id FK
        string option_text
        boolean is_correct
        int position
    }
    ATTEMPTS {
        bigint id PK
        bigint user_id FK
        bigint exam_id FK
        int attempt_number
        bigint active_user_id UK
        enum status
        datetime started_at
        datetime deadline_at
        datetime submitted_at
        json snapshot
        int answer_revision
        decimal score
        decimal max_score
        decimal percentage
        boolean passed
    }
    ATTEMPT_ANSWERS {
        bigint id PK
        bigint attempt_id FK
        bigint question_id FK
        bigint selected_option_id
        boolean marked_for_review
        boolean is_correct
        decimal awarded_marks
    }
    AUDIT_LOGS {
        bigint id PK
        bigint actor_id FK
        string action
        string entity_type
        bigint entity_id
        json metadata
        string request_id
    }
    PASSWORD_RESET_TOKENS {
        bigint id PK
        bigint user_id FK
        string token_hash UK
        datetime expires_at
        datetime used_at
    }
    AUTH_RATE_LIMITS {
        string bucket_key PK
        int failures
        datetime window_started_at
        datetime blocked_until
    }
    ATTEMPT_EVENTS {
        bigint id PK
        bigint attempt_id FK
        string client_event_id
        enum event_type
        datetime occurred_at
    }
```

Every table includes created_at and updated_at, including append-only tables where updated_at remains equal to created_at. The diagram abbreviates these common fields. `users.name` and standard exam description fields are also included in the DDL.

Integrity and indexes:

- Unique users.email; unique (exam_id, user_id, attempt_number); unique (attempt_id, question_id); unique (attempt_id, client_event_id); unique (question_id, position).
- `active_user_id` is a generated nullable column equal to user_id only while status is in_progress. Unique (exam_id, active_user_id) enforces one active attempt. Multiple terminal attempts are permitted by MySQL's nullable unique-key semantics.
- Start locks the user row before checking eligibility, prior attempts, and inserting the next attempt, serializing concurrent starts for the same student. Answer/submit locks the attempt row. The database uniqueness rule provides an additional guard.
- Index exams(status, is_active, starts_at, ends_at); questions(exam_id, is_active, subject, difficulty); attempts(user_id, created_at), (exam_id, status, submitted_at), and (status, deadline_at); audit_logs(actor_id, created_at), (entity_type, entity_id); reset expiry; throttle blocked_until.
- User/exam/question FKs use RESTRICT where deletion would destroy assessment history. Use soft deletion or deactivate instead. Reset tokens can cascade on an approved account purge; audit actor references use SET NULL on such a purge. Attempt answers/events cascade only if an explicit retention purge removes their parent attempt.
- Options may cascade when an unused question is physically purged. Student selections refer to option IDs in the immutable snapshot, not a live options FK: an admin can replace options without breaking historical review. Questions referenced by answers are preserved.
- CHECK constraints validate percentages, positive duration/marks/attempt limits, nonnegative penalties, valid schedules, and nonnegative revisions. Service validation ensures exactly four options and exactly one correct option.
- Snapshot contains full question content, option IDs/text/order, correct option ID, explanations, effective marks/penalty, subject/difficulty, pass percentage, and grading policy version. Never serialize this object directly to a pre-submission response; use explicit safe response mappers.
- Use integer hundredths when calculating marks; use an exact ratio for pass comparison before rounding the displayed percentage. Persist DECIMAL(10,2) totals. Penalty cannot exceed effective marks in the initial validation rules.

Seed plan: three exams with twelve questions each. Exam 1 covers Accountancy and Auditing; Exam 2 covers Economics and Banking; Exam 3 covers Business Studies and Taxation, six questions per subject. Each includes four options, explanations, and varied difficulty. Time-sensitive taxation questions identify jurisdiction and tax year and avoid unsupported current-law assumptions. Seed schedules are explicitly documented and accompanied by a local command to rebase dates. Demo accounts are development-only and created with generated password hashes; production uses the admin bootstrap flow.

## 9. API contract

Base path: `/api/v1`. JSON requests/responses use UTF-8, ISO 8601 UTC dates, numeric IDs, and decimal score strings where precision matters. Authentication: `Authorization: Bearer <access_token>`. All routes below are relative to the base path.

Standard success:

```json
{"success":true,"data":{"id":1},"message":"Request completed.","errors":null}
```

Standard validation failure:

```json
{"success":false,"data":null,"message":"Validation failed.","errors":{"email":["Enter a valid email address."]}}
```

List data uses `{items, pagination: {page, per_page, total, total_pages}}`. Maximum per_page is 100; default is 20. Error responses include a request ID header. HTTP codes: 200 read/update/idempotent repeat, 201 created, 400 malformed body, 401 invalid/missing authentication, 403 wrong role/inactive account, 404 missing or non-owned resource, 409 state/attempt/revision conflict, 413 oversized upload, 415 unsupported content, 422 invalid fields, 429 rate limit, 500 sanitized unexpected error. Successful deletes return HTTP 200 with the standard JSON envelope. CSV/PDF downloads are documented binary-response exceptions; errors retain the JSON envelope.

### Authentication and profile

| Method | Endpoint | Input / behavior |
| --- | --- | --- |
| POST | /auth/register | name, email, password, password_confirmation; create Student |
| POST | /auth/login | email, password; token, expiry, user |
| GET | /auth/me | Current active profile |
| PATCH | /auth/me | Update own name; email changes deferred to avoid unverified identity changes |
| POST | /auth/change-password | current_password, password, password_confirmation; invalidate prior tokens |
| POST | /auth/forgot-password | email; uniform accepted response |
| POST | /auth/reset-password | token, password, password_confirmation; consume token transactionally |

### Student

| Method | Endpoint | Input / behavior |
| --- | --- | --- |
| GET | /exams | page, per_page, subject, availability, search |
| GET | /exams/{id} | Settings, eligibility, counts, active attempt ID; no answers |
| POST | /exams/{id}/start | Create attempt or return active one, safe ordered questions, server clock and deadline |
| GET | /attempts/{id} | Additional resume/time synchronization endpoint; own attempt only |
| PUT | /attempts/{id}/answer | revision and answers array: question_id, selected_option_id or null, marked_for_review |
| POST | /attempts/{id}/submit | Finalize saved answers; retries return the same result |
| GET | /attempts/{id}/result | Own terminal attempt, question review and subject totals |
| GET | /my-results | Paginated own terminal attempts, exam/subject filters |
| GET | /my-stats | Own performance summary used by the dashboard |
| POST | /attempts/{id}/events | Allowlisted integrity signal, client_event_id; rate limited and deduplicated |

Every attempt response used for timing returns server_now, deadline_at, status, and answer_revision. Requests from another student's account return 404. Future exams return metadata only; attempts never include correct choices/explanations until terminal submission.

### Admin

| Method | Endpoint | Input / behavior |
| --- | --- | --- |
| GET, POST | /admin/exams | Paginated list or create draft |
| GET, PUT, DELETE | /admin/exams/{id} | Read, validated update, archive/soft delete |
| GET, POST | /admin/questions | Filter by exam/subject/difficulty or create with options |
| GET, PUT, DELETE | /admin/questions/{id} | Read/update/soft delete |
| POST | /admin/questions/import-csv | multipart exam_id, file, mode=preview or commit; full validation before commit |
| GET | /admin/results | exam_id, student_id, subject, passed, date_from, date_to, search, sort, page, per_page |
| GET | /admin/results/{attemptId} | Per-attempt result and integrity-event summary |
| GET | /admin/results/export | Same filters, format=csv or pdf; bounded export size |
| GET | /admin/students | search, is_active, page, per_page |
| PATCH | /admin/students/{id} | is_active and reason; increment token version on disable |
| GET | /admin/stats | Optional exam/date filters; documented aggregate definitions |
| GET | /admin/audit-logs | Paginated authorized audit review |

Operational endpoint: GET /health checks application/database readiness and returns no credentials or internal stack traces.

CSV contract: UTF-8 header `subject,difficulty,question,option_a,option_b,option_c,option_d,correct_option,explanation,marks,negative_marks`. correct_option is A/B/C/D; optional blank marks and negative_marks inherit exam defaults. exam_id comes from the upload form. Quoted commas/newlines are parsed by a CSV parser. Preview returns normalized rows and row/field errors; commit revalidates the supplied file transactionally. Initial limits: 2 MB, 500 rows, and no partial import.

## 10. Architecture and folder structure

Request path: router -> request validation -> authentication/role middleware -> controller -> domain service -> PDO model/repository -> response mapper. Services own transactions, attempt lifecycle, grading, and audit writes. Controllers never calculate scores.

```text
Online Examination System/
  README.md
  .gitignore
  docs/
    PHASE-0-PLAN.md
    api.md
    deployment.md
    manual-test-checklist.md
    project-report-outline.md
    screenshots-checklist.md
  database/
    database.sql
    migrations/
    seeds/
  backend/
    composer.json
    composer.lock
    .env.example
    phpunit.xml
    public/
      index.php
      .htaccess
    src/
      Config/
      Controllers/
      Models/
      Middleware/
      Services/
      Utils/
    routes/
      api.php
    bin/
      create-admin.php
      finalize-expired-attempts.php
      rebase-demo-schedules.php
    storage/
      logs/
    tests/
      Unit/
      Integration/
  frontend/
    package.json
    package-lock.json
    .env.example
    index.html
    vite.config.js
    tailwind.config.js
    postcss.config.js
    src/
      main.jsx
      App.jsx
      index.css
      pages/
        public/
        student/
        admin/
      components/
        ui/
        exam/
        charts/
        layout/
      api/
      store/
      hooks/
      routes/
      utils/
      tests/
  collections/
    online-examination.postman_collection.json
    local.postman_environment.json
  deploy/
    apache-vhost.conf
    nginx.conf
```

This tree is the intended final structure, not a list of files already implemented. Only this planning document is delivered in Phase 0.

Frontend routes: `/`, `/register`, `/login`, `/forgot-password`, `/reset-password`, `/dashboard`, `/exams/:id`, `/attempts/:id`, `/results/:id`, `/results`, `/profile`, `/admin`, `/admin/exams`, `/admin/exams/new`, `/admin/exams/:id/edit`, `/admin/questions`, `/admin/results`, `/admin/results/:id`, `/admin/students`. Route guards improve UX; the API independently enforces authorization.

## 11. Security design

- Use PDO native prepared statements; allowlist dynamic sort identifiers, never interpolate user-provided identifiers.
- Prefer Argon2id where available, bcrypt fallback; verify and rehash with PHP password APIs. Validate password length according to the selected hashing algorithm, including bcrypt's 72-byte input limit.
- JWT verification pins its algorithm and validates signature, exp, iat, issuer, audience, subject, role, and user token version. Load account activation and authoritative role server-side.
- Secrets stay outside document roots and version control. XAMPP/production web roots expose backend/public only; never expose backend/.env, vendor, storage, or database.sql.
- Login throttles both IP and normalized-account buckets with bounded temporary lockouts. Reset, registration, exports, and event logging have separate rate limits. Store hashed throttle keys and configure trusted proxy handling explicitly.
- CORS uses an exact origin whitelist. Browser bearer tokens are explicitly supplied in headers; the API accepts no authentication cookie or query-string token and uses no GET mutations. This avoids ambient-cookie CSRF, while CORS is not an authorization control and does not protect against XSS. If cookie auth is introduced, add CSRF tokens and appropriate cookie flags.
- React renders question content as plain text; do not use dangerouslySetInnerHTML. Validate at boundaries and encode for the output context instead of destructive blanket sanitization.
- Add content-type protections, referrer policy, frame restrictions, CSP for the frontend, and HSTS only over production HTTPS. Disable debug traces in production.
- Reset tokens use cryptographic randomness, hashed storage, short expiry, one-time use, and a configured trusted frontend origin for reset links. Use SMTP through an explicitly installed mail library; local development uses a documented non-production log/mail sink that never appears in API responses.
- Size-limit JSON, uploads, and exports. Audit allowed field changes without copying password hashes, tokens, or whole private snapshots. Define retention and log access before deployment.
- Add cross-user ownership, role bypass, malformed input, stale autosave, and answer-leakage checks from the first backend implementation; Phase 3 hardens and audits these protections.

## 12. Risks and mitigations

| Risk | Impact | Planned mitigation |
| --- | --- | --- |
| Client timer tampering | Extra answering time | Stored deadline, server checks, no client duration authority |
| Concurrent starts/submissions | Duplicate attempts or scores | Row locks, uniqueness, transactional/idempotent finalization |
| Autosave races or offline timeout | Lost latest edits | Serialized revisioned saves, visible pending state, deadline-aware retries; explain that unsaved local edits cannot be recovered server-side |
| Admin edits during an exam | Inconsistent scores | Complete immutable attempt snapshots and safe response mapping |
| Answer leakage | Compromised exam | Explicit response allowlists, private snapshot access, negative tests |
| Browser signal false positives | Unfair penalties | Advisory event logs, no automatic disqualification |
| Shared-hosting constraints | Broken routing/email/cron | Public-root isolation guidance, rewrite checks, SMTP configuration, lazy expiry finalization |
| Tax and accounting ambiguity | Incorrect learning material | Specify question assumptions/jurisdiction/year; review sample calculations and answer keys |
| JWT theft through XSS | Unauthorized account access | Plain-text rendering, CSP, short bounded tokens, version revocation |
| Open result review | Answers shared with later candidates | Explicit accepted practice-exam assumption; future delayed release |
| Question pool changes between attempts | Unequal difficulty | Stable snapshots; document that authoring revisions can differ across attempts |
| Production data loss | Missing assessments/results | Backups, restore drill, explicit retention and deletion procedures |
| PDF dependency limits | Export failure on host | Select a PHP 8.2-compatible renderer during implementation and document required extensions/fonts |
| Unknown capacity | Slow saves | Benchmark realistic concurrency and document measured host limits |

## 13. Delivery phases and acceptance

| Phase | Deliverable | Completion gate |
| --- | --- | --- |
| 0 Planning | This requirements/architecture/API plan | Coverage review complete; stop for `next` |
| 1 Database | Executable MySQL DDL, constraints/indexes, 3 x 12 seeded commerce questions | Clean import, seed counts, referential/marking validation |
| 2 Backend | Complete API, environment example, CLI bootstrap, mail adapter | Endpoint smoke checks, safe response shapes, transactional lifecycle |
| 3 Security | Hardened middleware, throttles, audit, headers, CORS | Ownership/role/injection/token/answer-leakage checks |
| 4 Student frontend | All public/student screens and exam workflow | Mobile/desktop flow, autosave, resume, timer, result chart |
| 5 Admin frontend | Authoring, import preview, management, reports/exports | CRUD/import/filter/export and authorization checks |
| 6 Anti-cheat and extras | Advisory tab/fullscreen/copy-paste controls and event counts | Deduplication/rate limiting and accessibility checks; optional extras only if selected |
| 7 Testing | PHPUnit, Vitest/Testing Library, Postman, manual checklist | Required tests pass; known limitations recorded |
| 8 Deployment/documentation | Host config, build/deploy guide, API examples, report outline | Reproducible setup, production build, backup/restore check; deploy when host access is available |

Each phase starts with a short plan and ends with delivered files, run/test instructions, observed verification, and an explicit stop. Oversized phases may be split into parts and wait for `continue`. Do not implement the next phase until the user says `next`.

## 14. Phase 0 run and review

There is no executable application yet, so no install, database import, or dev server is required in this phase. Open this Markdown document and render Mermaid diagrams in a compatible viewer.

Review checklist:

- Both requested roles and all six subjects are represented.
- All requested endpoint families are mapped; added routes close resume/profile/statistics/integrity-event gaps.
- Duration, schedule closure, grace, negative marking, pass comparison, snapshotting, and attempt limits have explicit semantics.
- Phase 1 schema accounts for password reset, throttling, audit, and advisory integrity events.
- Deployment does not require a publicly known Admin password or a public secrets directory.
- Automated and manual validation gates are specified for subsequent phases.

Phase 0 acceptance means this is the implementation baseline; later discoveries and user changes will be recorded as explicit amendments.
