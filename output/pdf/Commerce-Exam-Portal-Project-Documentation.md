# Page 1: Cover

Commerce Exam Portal is an online examination system for commerce students. This technical project report documents the implemented React, PHP and MySQL application, the deployed environment, and verified behavior as of 5 December 2026. Prepared for the Bebin-Tech project repository. This is a technical submission document; it does not invent an institution, supervisor, certificate or academic declaration.

---

# Page 2: Abstract

The portal brings scheduled single-choice assessment, revisioned answer saving, automatic grading and performance review into one browser application. Students study six commerce subjects while administrators control publication, schedules, question content and reporting. Correctness is enforced by the PHP service and relational database rather than by trusting browser state. The latest real two-minute timeout test finalized correctly and the Admin review matched the Student result. The system is deployed, but production backup and restore acceptance remains an operational gap.

Implemented baseline Six subjects; two roles; single-choice assessment; stored shuffle order; server-side time and grading; revisioned autosave; privacy-aware results; email recovery; responsive light and dark interfaces.

Commerce students need a reliable way to take scheduled practice and assessment exams, resume interrupted sessions, and understand their performance. Administrators need controlled question authoring, assessment settings, student management, and accurate reports. Paper-based and loosely controlled online workflows create marking errors, inconsistent time limits, and unnecessary reporting work.

Repository source: docs/PHASE-0-PLAN.md / 1. Problem statement

---

# Page 3: Document control and reading guide

This report is an as-built snapshot, not a promise that every item in the original brief is available. Implementation files and current live evidence take precedence over older phase plans. Routes and database fields are drawn from the checked-in router and schema. Earlier automated counts are dated evidence, not claims that every suite was rerun during this retest. All time calculations use UTC; the user interface presents local display times. No password, JWT, API key or reset token is included.

Edition | As-built technical documentation

Date | 5 December 2026 / Asia-Kolkata display

Source baseline | GitHub main; UI fix 4059334, QA report e66a579

Page count | 80, including cover, contents and references

Evidence | Current live retest + explicitly dated earlier suites

Access | No real credentials or private account data included

---

# Page 4: Contents: foundations and backend

The first half explains the problem, requirements, architecture, persistent data model, security boundaries and API behavior. Read the data and attempt lifecycle chapters before changing save or grading code. The page numbers below refer to this exact 80-page edition.

Page | Topic

6 | Problem statement

7 | Objectives and success criteria

8 | Users and authorization matrix

9 | Student functional requirements

10 | Administrator functional requirements

11 | Non-functional requirements

12 | Use cases and acceptance mapping

13 | Student and Admin journeys

14 | Scope, assumptions and feasibility

15 | Risks and mitigation register

16 | System architecture

17 | Modules and repository structure

18 | Context data flow diagram

19 | Level-one data flow diagram

20 | Trust boundaries and failure handling

21 | Entity relationship diagram

22 | Users: identity and consent

23 | Exams: schedule and marking policy

24 | Questions: subject and difficulty

25 | Options: four choices and one key

26 | Attempts: immutable assessment snapshot

27 | Attempt answers: selection and award

28 | Audit logs: accountable administration

29 | Recovery and rate-limit stores

30 | Attempt events: advisory integrity

31 | Indexes, constraints and retention

32 | Seed content and reproducibility

33 | Transactions and lifecycle invariants

34 | Authentication and password handling

35 | JWT lifecycle and current-account checks

36 | Email recovery on the existing plan

37 | Validation, SQL and output safety

38 | CORS, CSRF and browser boundaries

39 | HTTP contracts and error semantics

40 | Authentication and profile API

41 | Exam catalog API

42 | Start and resume API

---

# Page 5: Contents: interface and operations

The second half describes interface decisions, exam interactions, testing evidence, installation, deployment and operational responsibilities. The live acceptance chapter distinguishes a real browser timeout from a simulated component timer. The final pages identify unverified work and provide the source map for maintenance.

Page | Topic

43 | Revisioned answer-save API

44 | Submission and result API

45 | Admin authoring API

46 | CSV preview and atomic import

47 | Results, statistics and exports

48 | Student directory and activation

49 | Leaderboard privacy and subject tags

50 | Integrity events and warning limits

51 | Frontend organization and data access

52 | Design tokens and component language

53 | Shared layouts and navigation

54 | Public pages and account forms

55 | Student dashboard and progress

56 | Exam discovery and instructions

57 | Exam rules and confirmed start

58 | Active exam interaction design

59 | Autosave coordinator and retry

60 | Refresh, resume and conflict recovery

61 | Timer and automatic finalization

62 | Results and learning review

63 | Admin overview and metric definitions

64 | Exam setup wizard and publication

65 | Question editing and preview

66 | Admin reports and Student management

67 | Test strategy and evidence hierarchy

68 | PHP unit tests: auth, grading and timer

69 | HTTP, database and concurrency checks

70 | React and release verification

71 | Live acceptance: autosave to grading

72 | Manual edge-case checklist

73 | Local installation and XAMPP

74 | Vercel and Railway deployment

75 | Environment and secret boundaries

76 | Workers, expiry and mail dispatch

77 | Operations, backups and rollback

78 | Known limits and future scope

79 | Conclusion and maintainer handover

80 | References and source map

---

# Page 6: Problem statement

Paper-based assessment and ad hoc online forms leave scheduling, time limits, marking and result aggregation dependent on manual coordination. Commerce questions often combine conceptual knowledge with numeric distractors, making consistent marking important. Students also need feedback after an interruption, not merely a final total. The portal addresses these needs through scheduled attempts, durable answers and explainable result review. It does not replace academic policy or the administrator's responsibility for the validity of authored questions.

Why a dedicated examination workflow is needed

A generic form can collect selections but does not by itself establish an official start time, a durable answer revision or an immutable grading context. If a student refreshes a timed form, the application must distinguish a resumed attempt from a new assessment. If the instructor edits a key after a start, the application must still reproduce the original assessment. These requirements make the attempt, rather than the current question row, the central business record.

For commerce teaching, a result also needs interpretation. A wrong numeric distractor can reveal a conceptual misunderstanding, while a skipped item may reflect time management or connectivity. Showing the chosen answer, correct answer, explanation and signed award makes the score reviewable. Administrative exports then reduce transcription work without substituting for academic oversight.

Repository source: docs/PHASE-0-PLAN.md / 1. Problem statement

---

# Page 7: Objectives and success criteria

Success means a Student can discover an eligible exam, accept its rules, answer within a server deadline, recover acknowledged work after refresh, and see a reproducible result. An Admin must be able to prepare and publish valid questions, inspect outcomes and export reports. Verification must establish the lifecycle, not just that pages render. A failed network operation must be visible, and an old browser tab must not silently overwrite a newer saved answer.

Criterion | Observable acceptance

Time integrity | Original deadline survives refresh

Save durability | Acknowledged revision reappears from server

Grade integrity | Known answer vector matches signed awards

Retry safety | Repeated submit keeps stored timestamp

Privacy | Foreign attempt denied; keys withheld before result

Deliver a responsive Student and Admin application covering Accountancy, Economics, Business Studies, Taxation, Auditing, and Banking. Enforce eligibility, schedules, duration, attempt limits, and marking on the server. Preserve submitted work and produce reproducible scores and clear performance reviews. Support individual question entry and validated CSV import. Provide usable local installation and documented shared-hosting/VPS deployment. Provide automated tests and a manual acceptance checklist before deployment.

Initial scope: single organization, English interface, single-choice questions with exactly four options and one correct answer, one answer per question, one timezone-aware schedule, and two roles. Each exam may contain questions from multiple subjects. All marks use decimal arithmetic with two decimal places. No payments, live video proctoring, descriptive-answer grading, multi-tenant administration, or claims of cheat-proof delivery.

Repository source: docs/PHASE-0-PLAN.md / 2. Objectives and scope

---

# Page 8: Users and authorization matrix

The two roles have intentionally different capabilities. Students own attempts; administrators manage assessment content and review finalized work. An administrator does not take an exam by impersonating a Student. Role gates in React improve navigation, while the backend checks the current account on every protected request. Deactivation preserves results but blocks new authenticated use. A public registration request cannot choose the Admin role.

Capability | Student | Admin

Start / answer / submit | Own attempts | No impersonation

View final review | Own results | Authorized all results

Author / publish | Denied | Allowed

Manage Student activation | Denied | Allowed, audited

Leaderboard participation | Explicit opt-in | Not eligible

Read credential material | Never | Never

The API checks role independently of route visibility. A hidden button does not protect a handler from a direct request. Ownership predicates are equally necessary within a valid role: one Student must not be able to read another Student's attempt by changing the numeric URL. The latest live negative tests returned 403 for wrong-role routes and 404 for a foreign attempt.

Disabled accounts cannot authenticate or use existing access tokens. Deactivation does not delete results. Student-targeting admin routes cannot alter Admin accounts.

Repository source: docs/PHASE-0-PLAN.md / 4. Roles and authorization

---

# Page 9: Student functional requirements

The Student workflow centers on predictable exam delivery. Discovery metadata must be sufficient to explain eligibility without revealing answers. An active attempt needs stable question identity, stable option order, a review flag and a saved revision. The result must separate correct, wrong and skipped questions and retain the original grading context. Profile management and optional leaderboard consent are supporting flows rather than prerequisites for taking an exam.

Start is transactional and idempotent for an existing active attempt; simultaneous requests cannot create duplicates or exceed the attempt limit. Return the active attempt and its saved answers to support reload/resume. Store stable shuffled question and option IDs; validate every answer against the stored attempt snapshot. Support clearing answers and setting a review flag independently. Save changed answers every ten seconds, immediately on navigation when needed, and before explicit submission. Display save status and retry transient failures. Use monotonic per-attempt client save revisions to reject stale autosaves; serialize writes in the client and lock the attempt while applying them. Use server_now and deadline_at to estimate remaining time; resync on resume, window focus, and periodic attempt refresh. Confirm manual submission and auto-submit on timeout. Submission grades only committed answers, is transactional and idempotent, and returns the same result on repetition. Expired in-progress attempts are finalized on access; an optional cron command finalizes unattended attempts for timely admin reporting. Correctness does not depend on cron being available. Return result score, maximum score, percentage, pass/fail, question review, and subject aggregates after submission only.

Repository source: docs/PHASE-0-PLAN.md / Exam delivery and grading

---

# Page 10: Administrator functional requirements

Administrators prepare exams as drafts, validate questions before publication and manage access without deleting assessment history. Reporting must use bounded queries and defined metrics. CSV preview is a validation step; import is a separate commit operation. Audit records are part of the write transaction so a successful sensitive change has corresponding evidence. Current Admin reporting includes completed timeout attempts as well as explicit submissions.

Provide exam/question CRUD, safe soft deletion, CSV preview and all-or-nothing import. List results using bounded pagination and allowlisted search/filter/sort fields. Show averages, pass rate, attempts per exam, and top performers using submitted attempts only. Include metric definitions in the UI/help text. Export filtered results as CSV and PDF. Prevent spreadsheet formula injection in CSV cells. List students and activate/deactivate accounts with audited reasons. Record admin mutations, authentication security events, and exam integrity events without storing secrets.

Repository source: docs/PHASE-0-PLAN.md / Administration and reporting

---

# Page 11: Non-functional requirements

Reliability, security, usability and maintainability constrain the design. The performance target in the original plan is an acceptance target, not a measured production capacity. Mobile layouts, focus rings and semantic form controls support accessibility, but the visual reviews do not certify complete WCAG compliance. The implementation favors a small set of durable services over additional paid infrastructure. Operational restore readiness remains necessary before institutional use.

Quality | Acceptance approach

Correctness | Known vectors, boundaries and concurrency tests

Reliability | Revision replay, resume and stable submission

Security | Current account, ownership, strict input and prepared SQL

Responsiveness | Desktop, compact desktop and 320px reviews

Accessibility | Labels, keyboard, focus, semantic controls; formal audit pending

Performance | Measure baseline and concurrency; do not infer from one user

Recovery | Encrypted live backup plus isolated restore; pending

Quality attributes can conflict. Aggressive animation might improve a marketing page while distracting a timed examination. Background polling improves clock synchronization but consumes service capacity. Broad exports are convenient but increase exposure and resource use. The implementation therefore keeps exam motion restrained, bounds query and export sizes and separates advisory integrity traffic from answer saving. Capacity claims require measured evidence on the actual hosting configuration.

Repository source: docs/PHASE-0-PLAN.md / 6. Non-functional requirements

---

# Page 12: Use cases and acceptance mapping

The use-case model connects user intent to observable evidence. Starting an attempt must test schedule and limit checks; saving must test acknowledgment and revision order; submitting must test final committed answers; reviewing must test authorization and withheld keys. Administration adds authoring, imports, reports and activation. Automated checks and live checks are complementary: fixture-based concurrency tests can cover races that would be disruptive to reproduce against a real class.

Use case | Primary evidence source

UC01-03 Account access | Auth tests + live login + Brevo acceptance

UC04-05 Discover / prepare | Student UI + catalog HTTP checks

UC06-08 Attempt lifecycle | Timer/grading suites + latest live retest

UC09-10 Review / profile | Owned result and preference checks

UC11-17 Administration / events | Admin, import, report and integrity suites

This map identifies checks of actual behavior. Test counts are recorded in docs/PHASE-7-TESTING.md; they are not a claim of exhaustive code coverage. Unit tests do not replace HTTP/database authorization checks or native-device manual checks.

Repository source: testing/TEST-MATRIX.md

---

# Page 13: Student and Admin journeys

Students move from authentication to dashboard, exam instructions, active attempt and result review. Administrators move from overview to draft authoring, question validation, publication and reporting. The timer starts only after a successful confirmed start request. A route change does not create a new attempt. A completed result is a terminal state, so returning to instructions cannot reopen it or restore an extra attempt.

Use cases: UC01 Register; UC02 Login/logout; UC03 Request/reset password; UC04 View dashboard; UC05 Browse exam/details; UC06 Start/resume attempt; UC07 Answer/review/autosave; UC08 Submit/timeout; UC09 Review results; UC10 Update profile/password; UC11 Manage exams; UC12 Manage questions; UC13 Preview/import CSV; UC14 Filter/export/review results; UC15 Manage students; UC16 View statistics; UC17 Record integrity signals.

Attempt state machine: in_progress -> submitted for manual submission, or in_progress -> expired for timeout finalization. Both terminal states have immutable grades and a submitted_at timestamp. A failed save never changes state; a failed transaction is rolled back. No terminal attempt can be reopened.

Repository source: docs/PHASE-0-PLAN.md / 7. Use cases and flows

---

# Page 14: Scope, assumptions and feasibility

The delivered assessment type is single-choice with four options and one correct answer. Exams can mix subjects, apply different penalties by question and allow a configured number of attempts. The current frontend uses React Router v7 following the approved upgrade; the original v6 plan is superseded. The live deployment uses separate Vercel and Railway origins. No paid plan upgrade or purchased domain was needed for the completed setup, although current quotas and credits still apply.

Included | Outside current acceptance

Six subjects; mixed-subject exams | Multi-tenant institutional administration

Four-option single-choice questions | Essay evaluation and arbitrary authored HTML

Scheduled attempts and negative marking | Payments or paid subscriptions

Recorded browser focus events | Guaranteed remote proctoring

Current-plan email recovery | Unlimited sending or perpetual provider eligibility

Technical feasibility was demonstrated with a static frontend and a conventional PHP/MySQL backend. Operational feasibility depends on access to existing plan resources, provider activation and a durable private volume. Those resources are not equivalent to an unlimited service commitment. A college demonstration can use isolated sample data; real assessment use additionally needs enrollment policy, reviewed content, backups and support arrangements.

Repository source: docs/PHASE-0-PLAN.md / 2. Objectives and scope

---

# Page 15: Risks and mitigation register

The main correctness risks are unsaved changes at a deadline, duplicate starts, stale saves and later question edits altering history. Server locking, immutable snapshots, serial revisions and idempotent submission address these risks. Other risks require operational controls: backups, credit exhaustion, provider restrictions, stolen sessions and incorrect authored keys. Browser integrity warnings give context for human review; treating them as proof would create a new assessment risk.

Risk | Mitigation / remaining boundary

Last save races with timeout | Serialized flush plus terminal server locking

Two start requests | Transaction + generated unique active key

Question edited mid-exam | Immutable content and key snapshot

Lost HTTP response | Replay identical revision; stable submit

XSS steals bearer token | Text rendering, CSP, dependency review and revocation

Provider or credit exhaustion | Monitor current limits; no automatic paid upgrade

Data loss | Encrypted backup and restore rehearsal still required

A risk register should distinguish an implemented control from residual risk. An encrypted queue protects message contents on disk but cannot force a provider to deliver. A saved server revision protects acknowledged selections but cannot recover an unsent local choice after the tab is destroyed. Identifying these boundaries allows instructions and support policy to match what the software can actually guarantee.

Repository source: docs/PHASE-0-PLAN.md / 12. Risks and mitigations

---

# Page 16: System architecture

The browser is a presentation client, PHP is the policy and transaction boundary, and MySQL is the durable system of record. Vercel serves the static React build; Railway runs the PHP API, database connectivity and private workers. The backend sends password-reset jobs through a private queue to Brevo over HTTPS. Private credentials never belong in the Vite build because every compiled frontend variable is public.

[Vector diagram: arch]

This phase reviews/hardens the existing PHP API. No frontend screens, deployment, or browser anti-cheat implementation is included. Student/Admin authorization, assessment snapshots, grading, CSV/PDF generation, and the original schema remain in place. There is no database migration or new Composer dependency.

Trust boundaries: browser -> HTTPS listener/reverse proxy -> public/index.php -> authentication/domain services -> MySQL and private local storage. Browser IDs, timing, grades, roles, headers, filenames, and reset tokens are untrusted. The server's environment, signing key, local filesystem owner, and explicitly configured proxy are administrative trust inputs.

Repository source: docs/PHASE-3-SECURITY.md / Scope and trust boundaries

---

# Page 17: Modules and repository structure

Controllers translate authenticated HTTP requests into service calls. Services implement lifecycle and policy, models encapsulate database access, and utilities standardize requests, responses and decimal arithmetic. React separates page layouts, feature API adapters, shared components and the attempt coordinator. This division lets the interface change without rewriting the grading service. Environment-specific deployment scripts remain outside public application roots.

Repository area | Responsibility

frontend/src/pages | Student, auth and Admin page composition

frontend/src/components | UI primitives and shared controls

frontend/src/features | Feature-specific adapters and helpers

frontend/src/utils/attemptSession.js | Revision, timing and submission coordinator

backend/src/Controllers | HTTP validation and response mapping

backend/src/Services | Policy, transactions, grading, recovery and reports

backend/src/Models | Database access

database / deploy / testing | Schema, environment packaging and verification

Keep policy changes in the shared service or coordinator rather than adding isolated page logic. For example, changing the displayed timer component must not change the backend deadline comparison. A new answer option layout must continue submitting the snapshot option ID. This separation is the reason the redesigned interface can retain the original endpoints and grade model.

Paths are relative to the repository root; the actual root is C:\Users\bbebi\OneDrive\Documents\Online Examination System.

Application.php, routes/api.php, Config.php, composer.json, .env.example, the integration runner, and the setup/API documentation were extended. All code is in the delivered files; no generated route stubs or placeholder responses are used.

Repository source: docs/PHASE-2-PART-2.md / Files and responsibilities

---

# Page 18: Context data flow diagram

At the system boundary, Students supply account details and answer selections while Administrators supply exam configuration and question keys. The portal returns permitted metadata, save acknowledgments and finalized results. Email delivery is a separate outbound integration for account recovery. The database is never accessed directly by the browser. Every line crossing the public boundary is either authenticated HTTPS JSON or a public authentication request with strict validation.

[Vector diagram: context]

External entity | Inputs | Outputs

Student | Identity, consent, selected options | Eligible exams, save status, own result

Admin | Settings, question keys, activation | Reports, review and audit context

Email provider | Private recovery message | Delivery acknowledgment / failure

The context view deliberately omits internal tables and code classes. Its purpose is to identify who supplies or receives information and where policy is enforced. Neither role receives private signing material. The provider receives the recovery message needed for transactional delivery, not a marketing contact import or the Student result database. A downstream acknowledgment alone is insufficient to claim Inbox receipt.

---

# Page 19: Level-one data flow diagram

Authentication resolves a current account, authoring produces validated exam content, and start creates an attempt snapshot. Answer saving changes only owned snapshot questions and advances a revision. Finalization reads committed selections, computes the result and persists terminal state. Reporting reads terminal records and authorized aggregates. Audit and integrity records support review without becoming inputs to the numerical score. Password recovery uses a separate digest and encrypted delivery path.

[Vector diagram: dfd]

Store boundaries explain recovery behavior. The authoring store changes when an Admin edits a future assessment; the attempt store retains the exact version already started. The answer store contains only committed selections and review flags. Finalization reads that state under a lock, not the transient contents of a React component. A result view therefore remains reproducible after later authoring changes.

Error flows are part of this diagram: an invalid start returns to instructions, a failed save leaves a visible pending/error state, and a revision conflict requires reconciliation. A terminal result cannot transition back to answering. Email queue failure follows the recovery path with a uniform public acknowledgment and sanitized private diagnostic rather than exposing account existence.

---

# Page 20: Trust boundaries and failure handling

The client clock, route parameters and submitted IDs are untrusted. A server outage cannot be solved by displaying a client-calculated grade. Requests use a consistent error envelope and request ID, while private logs carry sanitized diagnostic events. Loss of the network leaves pending choices in the current tab, but only acknowledged answers are durable. Session-storage access requires XSS prevention because bearer credentials available to JavaScript cannot be made safe by CORS alone.

Untrusted input | Enforced boundary

Browser clock | Database timestamp and fixed deadline

Attempt URL ID | Current Student ownership predicate

Question / option ID | Membership in immutable snapshot

Client revision | Exact expected revision or identical replay

Submitted score | Rejected; server computes awards

Forwarded headers | Explicit trusted proxy and edge configuration

Event timestamps | Server receipt time; no client enforcement

Failures should preserve a truthful UI state. A transport failure is not proof that the server rejected a save, so retry identity matters. A result request after expiry may finalize a record; this is why the live automatic-timeout test avoided external finalization calls until the browser had moved itself. Evidence collection must not accidentally create the behavior it claims to observe.

Repository source: docs/PHASE-3-SECURITY.md / Remaining boundaries

---

# Page 21: Entity relationship diagram

The schema uses ten tables. Users author exams and own attempts; exams contain questions; questions contain options. Attempts own answer and activity rows, while the immutable JSON snapshot retains the private grading context and shuffled order. Reset tokens belong to users and rate limits use independent bucket keys. Restrictive foreign keys preserve exam history; cascade rules are limited to dependent records where deletion is explicitly safe.

[Vector diagram: er]

Relationship | Cardinality / deletion

users -> attempts | One-to-many; RESTRICT

exams -> questions / attempts | One-to-many; RESTRICT

questions -> options | One-to-many; CASCADE options

questions -> attempt_answers | One-to-many; RESTRICT historical question

attempts -> answers / events | One-to-many; CASCADE dependents

users -> audit_logs | Actor reference; SET NULL

users -> password_reset_tokens | One-to-many; CASCADE

---

# Page 22: Users: identity and consent

User identity is separate from exam performance. Email has a unique index and is normalized by the application. Password hashes are private and are never returned by profile APIs. The token version supports revoking prior sessions after password or access changes. Leaderboard consent defaults to false for existing and new accounts. Administrators manage Student activation, not arbitrary promotion or editing of security-critical account attributes.

Column | Type / nullability | Purpose / constraint

id | BIGINT UNSIGNED NOT NULL AUTO_INCREMENT | Primary record identity

name | VARCHAR(120) NOT NULL | Validated domain field; see schema and service contract

email | VARCHAR(254) NOT NULL | Unique normalized login identity

password_hash | VARCHAR(255) NOT NULL | Private password digest

role | ENUM('student', 'admin') NOT NULL | Student or Admin; never public-writable

is_active | TINYINT UNSIGNED NOT NULL | Boolean access or content visibility

leaderboard_opt_in | TINYINT UNSIGNED NOT NULL | Default false; explicit Student consent

token_version | INT UNSIGNED NOT NULL | Invalidates prior JWT versions

last_login_at | DATETIME(6) NULL | Validated domain field; see schema and service contract

created_at | DATETIME(6) NOT NULL | UTC creation timestamp

updated_at | DATETIME(6) NOT NULL | UTC update timestamp

Repository source: database/schema.sql / TABLE:users

---

# Page 23: Exams: schedule and marking policy

An exam combines authoring metadata with eligibility and marking rules. Opening and closing timestamps define a half-open start window; duration determines the upper bound on a new attempt deadline. Publication requires a complete valid active question set. Soft deletion archives and deactivates the exam while preserving historical references. Question overrides can specialize marks and penalties, but invalid effective penalties are rejected before publication or attempt creation.

Column | Type / nullability | Purpose / constraint

id | BIGINT UNSIGNED NOT NULL AUTO_INCREMENT | Primary record identity

created_by | BIGINT UNSIGNED NULL | Admin author; null for system seed

title | VARCHAR(200) NOT NULL | Human-readable exam title

description | TEXT NOT NULL | Catalog summary text

instructions | TEXT NOT NULL | Rules shown before start

pass_percentage | DECIMAL(5,2) NOT NULL | Inclusive threshold from 0 to 100

duration_minutes | SMALLINT UNSIGNED NOT NULL | 1 to 480 minutes

starts_at | DATETIME(6) NOT NULL | Inclusive start-window opening

ends_at | DATETIME(6) NOT NULL | Exclusive start-window close

marks_per_question | DECIMAL(7,2) NOT NULL | Positive inherited correct-answer award

negative_marking_enabled | TINYINT UNSIGNED NOT NULL | Boolean; false forces zero penalties

negative_marks | DECIMAL(7,2) NOT NULL | Default wrong-answer deduction

attempt_limit | SMALLINT UNSIGNED NOT NULL | Positive total attempts per Student

shuffle_questions | TINYINT UNSIGNED NOT NULL | Randomize once at attempt creation

shuffle_options | TINYINT UNSIGNED NOT NULL | Randomize once at attempt creation

status | ENUM('draft', 'published', 'archived') NOT NULL | Publication or attempt lifecycle state

is_active | TINYINT UNSIGNED NOT NULL | Boolean access or content visibility

deleted_at | DATETIME(6) NULL | Soft deletion; preserve history

created_at | DATETIME(6) NOT NULL | UTC creation timestamp

updated_at | DATETIME(6) NOT NULL | UTC update timestamp

Repository source: database/schema.sql / TABLE:exams

---

# Page 24: Questions: subject and difficulty

Question records belong to one exam and carry one of the six commerce subjects and a difficulty label. Prompts and explanations are plain text, not executable HTML. Overrides inherit exam defaults when null. Ordering is deterministic even where positions match because IDs break ties. Soft deletion and activation affect future starts; already-created attempts continue using their original snapshot rather than the mutable question row.

Column | Type / nullability | Purpose / constraint

id | BIGINT UNSIGNED NOT NULL AUTO_INCREMENT | Primary record identity

exam_id | BIGINT UNSIGNED NOT NULL | Parent exam identity

subject | ENUM('Accountancy', 'Economics', 'Business Studies', 'Taxation', 'Auditing', 'Banking') NOT NULL | One of six allowed commerce subjects

difficulty | ENUM('easy', 'medium', 'hard') NOT NULL | easy, medium or hard

prompt | TEXT NOT NULL | Plain-text question stem

explanation | TEXT NOT NULL | Post-submission learning feedback

marks_override | DECIMAL(7,2) NULL | Null inherits the exam award

negative_marks_override | DECIMAL(7,2) NULL | Null inherits the exam penalty

position | SMALLINT UNSIGNED NOT NULL | Stable authored display position

is_active | TINYINT UNSIGNED NOT NULL | Boolean access or content visibility

deleted_at | DATETIME(6) NULL | Soft deletion; preserve history

created_at | DATETIME(6) NOT NULL | UTC creation timestamp

updated_at | DATETIME(6) NOT NULL | UTC update timestamp

Repository source: database/schema.sql / TABLE:questions

---

# Page 25: Options: four choices and one key

Each authored question has exactly four distinct choices with one correct key. Database constraints enforce option positions and at most one correct option; service validation enforces completeness and exactly one key. Replacing an option set allocates new live IDs. Historical attempts can still reference their snapshotted old option IDs because answer validation is against the attempt snapshot, not the current options table.

Column | Type / nullability | Purpose / constraint

id | BIGINT UNSIGNED NOT NULL AUTO_INCREMENT | Primary record identity

question_id | BIGINT UNSIGNED NOT NULL | Question identity within allowed parent

option_text | VARCHAR(1000) NOT NULL | Plain-text displayed answer choice

position | TINYINT UNSIGNED NOT NULL | Stable authored display position

is_correct | TINYINT UNSIGNED NOT NULL | Private key or finalized correctness

correct_question_id | BIGINT UNSIGNED | Generated at-most-one-key uniqueness guard

created_at | DATETIME(6) NOT NULL | UTC creation timestamp

updated_at | DATETIME(6) NOT NULL | UTC update timestamp

Repository source: database/schema.sql / TABLE:options

---

# Page 26: Attempts: immutable assessment snapshot

The attempt stores the identity, start, deadline, grace, revision and terminal grade. A generated nullable key allows multiple completed attempts but only one active attempt per Student and exam. The private snapshot fixes content, correct keys, order and grading rules at start. It is not safe to serialize that JSON directly to the browser. The presenter constructs a public question structure that omits grading secrets.

Column | Type / nullability | Purpose / constraint

id | BIGINT UNSIGNED NOT NULL AUTO_INCREMENT | Primary record identity

user_id | BIGINT UNSIGNED NOT NULL | Owning account identity

exam_id | BIGINT UNSIGNED NOT NULL | Parent exam identity

attempt_number | SMALLINT UNSIGNED NOT NULL | Positive sequence per Student/exam

status | ENUM('in_progress', 'submitted', 'expired') NOT NULL | Publication or attempt lifecycle state

active_user_id | BIGINT UNSIGNED | Generated nullable uniqueness guard

started_at | DATETIME(6) NOT NULL | Original start; never reset on resume

deadline_at | DATETIME(6) NOT NULL | min(start + duration, exam close)

answer_grace_seconds | TINYINT UNSIGNED NOT NULL | Saved transport grace; 0 to 30 seconds

submitted_at | DATETIME(6) NULL | Actual finalization time

snapshot | JSON NOT NULL | Private versioned question/order/grading JSON

answer_revision | INT UNSIGNED NOT NULL | Serialized save acknowledgment counter

score | DECIMAL(10,2) NULL | Final floored awarded total

max_score | DECIMAL(10,2) NOT NULL | Available marks fixed at start

percentage | DECIMAL(5,2) NULL | Two-place result display value

passed | TINYINT UNSIGNED NULL | Persisted exact-ratio decision

created_at | DATETIME(6) NOT NULL | UTC creation timestamp

updated_at | DATETIME(6) NOT NULL | UTC update timestamp

Repository source: database/schema.sql / TABLE:attempts

---

# Page 27: Attempt answers: selection and award

Each attempt has at most one answer row per snapshot question. Null selection means skipped, and the review flag is independent of grading. The option ID is meaningful within the stored snapshot. Grading fields remain null until finalization and are persisted with terminal state. The paired-field checks prevent partial grading, while the unanswered rule keeps a skipped response at zero awarded marks.

Column | Type / nullability | Purpose / constraint

id | BIGINT UNSIGNED NOT NULL AUTO_INCREMENT | Primary record identity

attempt_id | BIGINT UNSIGNED NOT NULL | Parent attempt identity

question_id | BIGINT UNSIGNED NOT NULL | Question identity within allowed parent

selected_option_id | BIGINT UNSIGNED NULL | Choice inside immutable snapshot

marked_for_review | TINYINT UNSIGNED NOT NULL | Independent advisory Student flag

is_correct | TINYINT UNSIGNED NULL | Private key or finalized correctness

awarded_marks | DECIMAL(10,2) NULL | Signed per-question result

created_at | DATETIME(6) NOT NULL | UTC creation timestamp

updated_at | DATETIME(6) NOT NULL | UTC update timestamp

Repository source: database/schema.sql / TABLE:attempt_answers

---

# Page 28: Audit logs: accountable administration

Audit records identify an actor, action, entity, request and sanitized metadata. The actor may be null for system work or after permitted account removal. Administrator mutations write their audit entry inside the same transaction. Neither password values nor bearer tokens belong in metadata. An audit log supports investigation, but meaningful retention, access reviews and backup policy are still institutional responsibilities.

Column | Type / nullability | Purpose / constraint

id | BIGINT UNSIGNED NOT NULL AUTO_INCREMENT | Primary record identity

actor_id | BIGINT UNSIGNED NULL | Acting account; nullable for system

action | VARCHAR(80) NOT NULL | Allowlisted recorded activity name

entity_type | VARCHAR(60) NULL | Affected domain record type

entity_id | BIGINT UNSIGNED NULL | Affected record identity

metadata | JSON NULL | Sanitized JSON context; no credentials

request_id | VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL | Generated HTTP or worker correlation ID

created_at | DATETIME(6) NOT NULL | UTC creation timestamp

updated_at | DATETIME(6) NOT NULL | UTC update timestamp

Repository source: database/schema.sql / TABLE:audit_logs

---

# Page 29: Recovery and rate-limit stores

Recovery persists a token digest with expiry and one-use state rather than storing the usable token as plaintext. The encrypted private delivery queue is a separate filesystem concern. Rate-limit buckets track request windows and blocking intervals in MySQL, avoiding a mandatory Redis service. Maintenance prunes old state. Uniform public responses conceal whether an active account exists without claiming perfectly identical timing under every database condition.

Column | Type / nullability | Purpose / constraint

id | BIGINT UNSIGNED NOT NULL AUTO_INCREMENT | Primary record identity

user_id | BIGINT UNSIGNED NOT NULL | Owning account identity

token_hash | CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL | Digest only; never usable reset plaintext

expires_at | DATETIME(6) NOT NULL | Recovery-token validity boundary

used_at | DATETIME(6) NULL | One-use consumption time

created_at | DATETIME(6) NOT NULL | UTC creation timestamp

updated_at | DATETIME(6) NOT NULL | UTC update timestamp

Rate-limit field | Meaning

bucket_key | Hashed key; primary identity

failures | Window request/failure count

window_started_at | Beginning of active window

blocked_until | Temporary lockout boundary

updated_at | Cleanup and retention index

Repository source: database/schema.sql / TABLE:password_reset_tokens

---

# Page 30: Attempt events: advisory integrity

Activity events have a server receipt timestamp and a client-generated UUID used only for retry identity. Supported event types cover hidden tabs, fullscreen exit and blocked clipboard/context-menu actions. Uniqueness by attempt and UUID prevents a retry from counting twice. The service limits batch size and total rows. It stores no clipboard contents, and the grading service does not consume these events.

Column | Type / nullability | Purpose / constraint

id | BIGINT UNSIGNED NOT NULL AUTO_INCREMENT | Primary record identity

attempt_id | BIGINT UNSIGNED NOT NULL | Parent attempt identity

client_event_id | CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL | UUID replay identity

event_type | ENUM('tab_hidden', 'fullscreen_exit', 'copy_blocked', 'paste_blocked', 'context_menu_blocked') NOT NULL | Allowlisted advisory activity signal

occurred_at | DATETIME(6) NOT NULL | Server receipt time

created_at | DATETIME(6) NOT NULL | UTC creation timestamp

updated_at | DATETIME(6) NOT NULL | UTC update timestamp

Repository source: database/schema.sql / TABLE:attempt_events

---

# Page 31: Indexes, constraints and retention

Indexes follow the main access paths: normalized identity, catalog discovery, exam/question ordering, user history, result filtering and expiry scanning. Constraints validate local invariants, while services enforce cross-row completeness and effective marking policy. Restrictive deletion protects attempts and exam history. Backups and schema changes must preserve the generated columns, foreign keys and snapshot JSON; a raw data export without those relationships is not a complete recovery plan.

Target: MySQL 8.0.16 or newer, InnoDB. CHECK enforcement requires 8.0.16+, and the schema uses MySQL's utf8mb4_0900_ai_ci collation. MariaDB is not the supported target. If a local XAMPP database reports MariaDB, use XAMPP for PHP/Apache and install a separate MySQL 8 server for this database. The backend environment supplies the API database connection settings.

No Python dependency is needed to import the delivered SQL. Python 3.10+ is only needed for development checks and regeneration. PHP, Composer, Node, and frontend code are not needed in this phase.

Use the installed MySQL client path if different. Enter your existing database-administrator password at the prompt. Then run inside the MySQL client:

If the database name already exists, choose a new empty database name rather than overwriting it. Import is one-time, not idempotent: CREATE TABLE intentionally fails if tables already exist. Do not use the client's --force flag. DDL commits implicitly; a failed schema import may leave a partial database. Correct the error and retry in another fresh database. Seed inserts are a separate transaction after all tables have been created.

For phpMyAdmin: connect to the MySQL 8 server, create/select an empty database with utf8mb4_0900_ai_ci collation, then use Import to upload database.sql. Import verify.sql or paste its queries in the SQL tab afterward. Do not place these files under an Apache document root.

For production: import schema.sql only into the selected empty host-provided database. Neither SQL file issues CREATE DATABASE, creates MySQL accounts, drops tables, or changes global server settings, making them suitable for restricted hosting database names. Use a dedicated application database user rather than root. The CLI bootstrap is implemented; the runtime user does not need CREATE/DROP/ALTER privileges.

Each subject has six questions. Each exam has two easy, three medium, and one hard question per subject, 24 maximum marks, four choices per question, and explanations. Questions and options shuffle by default.

The import captures UTC_TIMESTAMP once. Exams 1 and 3 open one day before import and close 30 days after import. Exam 2 opens one day after import and closes 31 days after import, demonstrating the upcoming state. All schedule timestamps are UTC; the UI displays local times. API database connections must also set the session timezone to +00:00.

To rebase an old local sample, run SOURCE rebase-demo-schedules.sql; in the client after selecting the database. This updates only recognized system-seeded exams with no attempts. An exam that already has attempts is deliberately left unchanged. Schedule rebasing is a local-development operation, not an application migration.

All Taxation calculations state supplied hypothetical assumptions; they do not assert current tax rates, deductions, or slabs. Arithmetic answer keys are independently checked. Conceptual answers were reviewed during authoring; academic/institutional review is still appropriate before using these samples for an actual assessment.

Repository source: database/README.md

---

# Page 32: Seed content and reproducibility

The repository supplies a clean schema and a separate sample-data import. The sample has three exams, 36 questions and 144 options across six subjects. It is suitable for local demonstrations and isolated tests. Live deployment was initialized without that sample dataset; the public QA exam is separately labelled. Never import the demo SQL over an existing live database merely to refresh schedules or add practice questions.

No users, passwords, attempts, or fake results are seeded. The nullable created_by on sample exams denotes system-authored content. Normal API creation requires an Admin. Accounts are created through registration and private Admin bootstrap; no reusable demo credentials are distributed.

All ten tables have created_at and updated_at with microsecond precision. Mutable tables automatically update updated_at; append-only audit_logs and attempt_events leave it equal to their creation timestamp. IDs are unsigned BIGINT, except hashed rate-limit bucket keys. Foreign keys are enabled throughout import.

All FK updates use RESTRICT. Normal APIs will never physically delete history; deletion rules support controlled retention operations separately.

The options correct_question_id is a VIRTUAL generated column with a unique index. It permits multiple NULL distractors while rejecting a second correct option. It is virtual because stored generated-column dependencies restrict the desired cascading foreign key. The attempts active_user_id is STORED and indexed with exam_id, enforcing a single active attempt per student/exam while allowing multiple terminal attempts. Application inserts omit both generated columns.

Database checks enforce valid settings, positive marks/duration/attempt numbers, bounded penalties, deadlines after starts, valid flags, snapshot shape, complete terminal grades, and total scores between zero and maximum marks. Duration is bounded to eight hours; saved answer grace is 0-30 seconds with default five.

Exactly four options and at least one correct choice are required before publication/start. The database enforces at most four positions and at most one correct choice, allowing incomplete drafts while they are edited. The effective penalty resolves question overrides against exam defaults and cannot exceed effective marks. A penalty override is ignored when the exam disables negative marking. Cross-table comparisons are validated on question/exam edits, publish, and start, and also reported by verify.sql. Check student role, activation, schedule, and total attempt limit, then lock the student row and create the attempt. The database uniqueness key independently prevents two active attempts. Build a complete private snapshot with fixed question/option order, grading policy version, marks, penalties, pass percentage, and effective deadline. The schema checks outer shape, not every nested business field.

Answer question IDs must belong to the attempt's snapshot and exam; option IDs must belong to that snapshot question. selected_option_id deliberately has no live options FK, preserving history when options are replaced. Lock attempts for answer revisions and finalization; reject stale writes, late answers, terminal edits, and attempts to reopen a completed exam. Grading writes per-question and total results atomically, floors the total at zero, and compares exact pass ratios before rounding display percentages. NULL grades mean not yet graded; an unanswered terminal question is is_correct=0 and awarded_marks=0. Neither question membership in attempts nor immutable terminal state is implemented with database triggers. Service ownership and transaction tests in later phases will enforce those boundaries. Audit actor roles and reset-token hash formatting are service-validated. Do not accept arbitrary metadata/events or expose snapshots, correct flags, or reset hashes to students.

Repository source: database/README.md

---

# Page 33: Transactions and lifecycle invariants

Start, save and submit are transactional operations. A start rechecks current eligibility under locks and the database prevents duplicate active attempts. A save locks the attempt, checks time and revision, validates every selected ID and commits the batch atomically. Submit locks the same record, grades committed selections and stores terminal state. Competing requests therefore converge on a single result rather than separately calculated scores.

[Vector diagram: state]

New starts require starts_at <= database_now < ends_at, a published/active/unarchived exam, a valid question set, and remaining attempts. Start locks the Student row and exam row. The stored deadline is the earlier of start + duration or schedule close. Duration cannot be provided by the browser. The DB-generated nullable unique key independently prevents two active attempts for one Student/exam. A duplicate start returns HTTP 200 and the same active attempt; a new start returns 201. Completed/expired attempts both consume the configured total limit. An active attempt can be resumed after an exam is archived/deactivated. Existing content/settings/deadline are unchanged. Account deactivation or token-version revocation still denies access. ANSWER_GRACE_SECONDS defaults to five and is configurable from 0-30. Its value is copied onto the attempt, so configuration changes do not change an existing attempt. Answers are accepted through deadline + saved grace, inclusively.

The displayed timer ends at deadline; grace is for transport, not additional advertised exam time. Answer/submit/resume operations recheck account state and lock the owned attempt before reading current database time. A queued request cannot use its earlier arrival time to extend the deadline. Manual submission before deadline produces submitted status; submission at/after deadline produces expired status. Either is a terminal graded result. Explicit submission closes the attempt immediately, including during grace; the client must flush saves before submitting. Past-grace access finalizes an active attempt before returning its new state. A rejected late save still commits expiry finalization. A failed restart due to an exhausted limit also preserves the old attempt's expiry result. submitted_at records the actual server finalization time, including delayed cron/lazy finalization. deadline_at records when advertised answering time ended.

Repository source: docs/PHASE-2-PART-2.md / Time and attempt semantics

---

# Page 34: Authentication and password handling

Registration creates only a Student and rejects mass-assigned privilege fields. Password values are validated and hashed through the password service; the account API exposes no hash. Login uses generic failures and bounded lockout buckets. Changing a password checks the current secret and returns a replacement session, whereas reset requires a new sign-in. No fixed Admin credentials are shipped in source or this report.

Passwords use PHP cost-12 bcrypt, password_verify, and rehash checks. Null bytes and input beyond bcrypt's byte boundary are rejected. Registration/password-change/reset validate the new character minimum; login continues to accept legacy valid credentials rather than silently changing an existing password policy.

JWT verification pins HS256, validates signature and required claims, bounds tokens to 2048 bytes and 12 hours, and reloads current activation/role/token version. Subject, role, jti, issue/not-before/expiry, and token-version types/ranges are checked. Scheme casing such as bearer is supported; multiple tokens/malformed tokens fail. Changing/resetting a password and real activation changes revoke prior tokens through versioning. A role change also fails the authoritative-role comparison.

Production requires the signing key to be 64 hexadecimal characters with a low-variety-value rejection. This is a format/obvious-placeholder guard, not a proof of entropy: generate it using bin/init-env.php or a cryptographic secret manager. Do not reuse a key across applications.

Repository source: docs/PHASE-3-SECURITY.md / Passwords and JWTs

---

# Page 35: JWT lifecycle and current-account checks

A JWT carries identity, expiry and role context, but authorization also loads the current account and checks activation and token version. Exam start can issue a replacement session covering the remaining permitted exam interval. The frontend replaces its token with that session. Logout clears the local session; global revocation relies on version changes rather than a per-token denylist. Treat a stolen valid token as an incident requiring revocation.

Register with name, unique case-normalized email, and validated password. Login using generic failure messages, account checks, throttling, and temporary lockout. Return authenticated profile, update name, and change password after checking current password. Request password reset without revealing whether the email exists; deliver a short-lived single-use token through email. Invalidate outstanding tokens on password change/reset or account disablement using a per-user token version. Keep access JWTs in memory/sessionStorage according to the documented frontend policy, never in URLs. SessionStorage supports refresh/resume but is exposed if XSS occurs; short expiry and XSS controls remain necessary. Use a configurable access-token lifetime, initially two hours. Exam start requires enough remaining token lifetime for that exam; a server-issued replacement token can cover the effective deadline plus 15 minutes, bounded by a configured maximum exam duration and token lifetime. No silent expiry during a permitted exam. Logout clears local credentials. Immediate server revocation of a single stolen token requires a token denylist or session store, which is outside the initial token-version design; changing a password revokes all tokens.

Repository source: docs/PHASE-0-PLAN.md / Authentication and accounts

---

# Page 36: Email recovery on the existing plan

The selected live transport is Brevo HTTPS with a verified existing sender address. The private queue keeps reset delivery outside the HTTP response and rechecks token validity before sending. Provider acknowledgment and actual Inbox receipt were both verified on 5 December. This setup used the existing hosting plans without buying a domain. Provider eligibility, quotas and key expiry remain operational constraints; the report does not promise unlimited free sending.

Layer | Recovery property

HTTP response | Uniform 202 for valid known/unknown addresses

Database | Digest + expiry + single-use state

Private queue | Encrypted fixed-size jobs; durable volume

Delivery | Brevo HTTPS; stable retry key

Validation | Provider Delivered and actual Inbox receipt verified

Operational limit | Quota, account activation and key expiry monitored

backend/src/Services/BrevoMailer.php calls only https://api.brevo.com/v3/smtp/email with a private api-key header, TLS certificate/hostname verification, a ten-second timeout, no redirects and bounded response size. It submits plain-text messages with the existing single-use reset URL fragment. Provider responses and private payloads are excluded from application error logs.

The existing reset queue stores encrypted, fixed-size jobs and checks account status, token validity and expiry immediately before sending. Unknown accounts still receive identical public API responses. Rate limits, token digests, expiry, superseded-link invalidation and session revocation remain unchanged.

Retries use a stable token-derived UUID without revealing the token. Brevo's provider deduplication lasts 15 minutes. A specifically acknowledged idempotency replay completes its queue job; unrelated duplicate/validation errors remain failures. A response lost for longer than that provider window could produce another copy of the same reset email; this is not an exactly-once delivery guarantee.

Repository source: docs/BREVO-EMAIL.md / Implementation and security

---

# Page 37: Validation, SQL and output safety

Prepared PDO statements bind untrusted values. Dynamic query choices use allowlists and strict input rules rather than accepting arbitrary column names. Request bodies have type, size and unknown-field checks. The UI renders authored text through React, and CSV/PDF output has its own escaping rules. Validation does not replace authorization: a well-formed attempt ID still needs an ownership check before any read or mutation.

PDO uses native prepared statements; request values are bound. Dynamic table/column names originate from internal normalizers, and sort/filter identifiers are allowlisted. Searches escape LIKE wildcard characters. No eval/unserialize or request-built shell command is used in request handling. The Admin CLI's fixed terminal-control command accepts only a validated terminal-mode string.

JSON bodies are size/depth bounded and must be objects. Multipart CSV has independent size/row limits and strict parsing. Field types and allowed keys are checked before mutations; create/update endpoints cannot set their own role/author/token version/grade. The API stores authored/profile content as plain text. JSON now hex-escapes HTML-sensitive characters, with application/json and nosniff; clients still must render values as text. The PDF template context-escapes values; CSV neutralizes leading formula characters. These encoding layers do not replace React's later text rendering.

Repository source: docs/PHASE-3-SECURITY.md / SQL injection, validation, and output

---

# Page 38: CORS, CSRF and browser boundaries

The browser sends bearer authentication in an Authorization header. Ambient authentication cookies are not used, so an unrelated form cannot automatically authenticate a request. Exact allowed origins and preflight rules further restrict browser access. This design does not protect a token stolen by XSS, and CORS does not stop direct non-browser clients. HTTPS, output safety, current-account checks and short-lived sessions remain necessary controls.

Authentication accepts only an explicit Authorization Bearer header. There is no authentication cookie, query-token fallback, GET credential mutation, or credentialed CORS mode. Cookie-only and URL-token requests cannot authenticate. JSON-only auth endpoints reject HTML form content types. Browser cross-origin header requests require preflight and an exact allowlisted origin. CORS is not authorization: nonbrowser clients can forge Origin, and an allowed origin must be trusted. These distinctions follow the OWASP CSRF guidance (https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

No extra synchronizer CSRF token is added to this bearer-only API. If cookie authentication is introduced later, that is a new design requiring CSRF protection, cookie flags/SameSite policy, and updated tests. XSS on the frontend can still steal a token or make authorized requests; CSP/text rendering and dependency hygiene remain necessary.

Repository source: docs/PHASE-3-SECURITY.md / CSRF and CORS

---

# Page 39: HTTP contracts and error semantics

Every JSON response has success, data, message and errors fields. HTTP status carries the transport outcome: 401 for missing or invalid authentication, 403 for a role or origin denial, 404 for missing or non-owned resources, 409 for state conflicts, and 422 for validation. The frontend must not treat an error envelope as a successful save. Request IDs help connect an error to sanitized server diagnostics without exposing internal exceptions.

Status | Meaning

200 / 201 / 202 | Completed / created / accepted recovery

401 / 403 | Authentication invalid / access denied

404 | Missing or non-owned resource

409 | Revision, lifecycle or eligibility conflict

422 / 429 | Validation / temporary rate limit

500 / 503 | Sanitized internal failure / unavailable service

Development base URL: http://127.0.0.1:8000/api/v1. XAMPP example: http://exam-api.local/api/v1. All request bodies are UTF-8 JSON objects with Content-Type: application/json. Responses use the same envelope:

Every response includes a server-generated X-Request-ID header. All API responses are no-store. Client-supplied role, token version, activation, or password-hash fields are rejected outside their explicit Admin endpoints. New/change/reset passwords require at least 12 characters, at most 72 bytes, and no null byte; passwords are not trimmed. Legacy valid login credentials remain accepted. Email is trimmed/lowercased and must be valid. Names are trimmed, 2-120 characters, and cannot contain controls.

Common errors: 400 malformed/non-object JSON or unsupported method override; 401 missing/invalid/expired token or invalid login; 403 denied origin/inactive account/disabled registration/insecure production request; 404 unknown route; 405 wrong method with Allow; 409 duplicate account; 413 body too large; 414 URI too long; 415 incorrect content type; 422 validation; 429 throttling with Retry-After; 500 unexpected sanitized error; 503 configuration/database connection unavailable. A denied CORS origin does not receive Access-Control-Allow-Origin. Request-level throttles run before body validation, so an exhausted bucket can return 429 even for malformed input.

Repository source: docs/api.md / Delivery status and conventions

---

# Page 40: Authentication and profile API

Authentication routes cover registration, login, current profile, profile update, password change, forgot password and reset. Public recovery returns a uniform accepted response for valid input. The profile update accepts a name and strict boolean leaderboard preference where permitted; role, activation and email are not generally writable through it. Password-reset links deliver tokens privately in the fragment and the reset API receives the token in the JSON body.

Method | Path relative to /api/v1

POST | /auth/register

POST | /auth/login

GET | /auth/me

PATCH | /auth/me

POST | /auth/change-password

POST | /auth/forgot-password

POST | /auth/reset-password

New passwords require at least twelve characters and no more than seventy-two UTF-8 bytes, matching the implemented bcrypt boundary. They are not trimmed. Names and email have separate normalization rules. A password change returns a replacement access session; a completed reset revokes prior tokens and asks for fresh login. These distinctions prevent a UI from incorrectly keeping a revoked token after a successful security operation.

The profile route returns only permitted public fields. For a Student, PATCH /auth/me can persist leaderboard_opt_in as a strict boolean; a string such as "false" is not an accepted substitute. Email, role, password hash and activation are not arbitrary profile attributes. Admin provisioning uses the private CLI and does not silently promote an existing public account.

Bearer authentication required. Success 200 returns data.user containing only id, name, email, role, is_active, and created_at. Password hashes and token versions are never returned.

Repository source: docs/api.md / GET /auth/me

---

# Page 41: Exam catalog API

Catalog rows expose eligibility, timing, question counts, maximum marks, attempts remaining and subject tags. They do not include question prompts, options, correct keys or explanations. Subject filtering examines the active question set and mixed exams retain all their tags. Catalog eligibility is advisory until the transactional start operation rechecks it. In-progress status has priority so a Student can find an existing owned attempt.

Method | Path relative to /api/v1

GET | /exams

GET | /exams/{id}

Example: /exams?subject=Banking&availability=upcoming&per_page=10&page=1. Query arrays, unknown parameters, and unsupported values return 422.

Success 200 data contains items, pagination, server_now, and expirations_pending. Pagination is {page,per_page,total,total_pages}. Each item includes id, title, description, instructions, duration_minutes, pass_percentage, starts_at, ends_at, attempt_limit, marks_per_question, negative_marking_enabled, negative_marks, shuffle_questions, shuffle_options, question_count, max_score, attempts_used, completed_attempts, active_attempt_id, availability, attempts_remaining, can_start, and can_resume.

Only published, active, unarchived exams appear. Subject filtering examines active questions. No question prompts/options/correct answers/explanations are included. Counts/maximum marks reflect the current live exam; started attempts retain their own snapshot. Eligibility is advisory until the transactional start recheck. In-progress state takes priority; otherwise schedule precedes the exhausted/available decision. A previously completed exam with attempts remaining can be available again. completed_attempts exposes completion independently of availability.

Repository source: docs/api.md / GET /exams

---

# Page 42: Start and resume API

Start accepts no client timer, ordering or marking policy. A fresh attempt returns 201, while an existing active attempt is resumed with 200. The response includes a public snapshot projection and a session appropriate for the permitted duration. Resume returns saved selections, flags, revision and original order. Refresh cannot reset the deadline. Terminal attempts are reviewed through the result route rather than reopening answer controls.

Method | Path relative to /api/v1

POST | /exams/{id}/start

GET | /attempts/{id}

Send {} with application/json, or no body. Client timer/order/marking fields are rejected. A new attempt returns 201; an existing active attempt returns 200 with its saved answers/order. Data contains attempt and session.

attempt: id, exam (snapshotted id/title/description/instructions/duration_minutes/pass_percentage), attempt_number, max_score, questions, and the common timing fields. questions: ordered array containing id, subject, difficulty, prompt, marks, negative_marks, ordered options of {id,text}, selected_option_id (null initially), and marked_for_review. session: access_token, token_type, expires_in, expires_at. Replace the login token with this session to cover a long exam. The policy is remaining time + saved grace + 15 minutes or normal JWT lifetime, whichever is longer, capped at 12 hours.

The exam must have 1-500 valid active questions, four options/one correct choice per question, and valid effective marking settings. The schedule is starts_at <= now < ends_at; the deadline is min(start + duration, ends_at). Snapshot/private grading keys never appear in the response. Both submitted and expired attempts count toward the total attempt limit. A valid existing active attempt is resumed even if its exam was later deactivated/archived; no new attempt can start in that state.

Responses: 409 outside schedule, exhausted limit, incomplete questions, or invalid effective marking; 404 missing/unavailable exam; 429 start limit (60 calls per Student per minute). Concurrent duplicate starts return one stored attempt rather than creating another.

Repository source: docs/api.md / POST /exams/{id}/start

---

# Page 43: Revisioned answer-save API

Each answer batch carries the next revision and complete changed-answer objects. Null clears a selection and the review flag is always explicit. An identical current-revision replay is safe after a lost response; a conflicting or stale revision returns 409. The service validates every question and option against the snapshot before committing. The client serializes batches and reconciles conflicts instead of blindly retrying with a higher number.

PUT /attempts/6/answer
{
  "revision": 1,
  "answers": [{
    "question_id": 1,
    "selected_option_id": 10,
    "marked_for_review": true
  }]
}

IDs above belong to the labelled QA fixture only.

Method | Path relative to /api/v1

PUT | /attempts/{id}/answer

These IDs illustrate the seed content; use the actual returned question/option IDs rather than array positions or option letters. Send 1-100 answer objects per batch. All three per-question fields are required. null clears the answer; the review flag does not affect marks. Revisions are positive unsigned 32-bit integers.

Success 200 data includes id, saved=true, and common timing fields. The accepted new revision is the previous server revision + 1. Matching current-revision retries with identical saved values succeed without a second increment; stale/gapped revisions and conflicting current-revision content return 409 with a revision message. Invalid question/option membership, duplicate question IDs, nonboolean review flags, or grading fields return 422 and make no partial save.

Serialize autosaves and navigation saves. Split more than 100 changed questions into consecutive revisions. On 409, reload the attempt and reconcile; never overwrite another tab's saved answers blindly. On transport failure, retry the same batch/revision or reload to determine whether it committed. A later client revision is not evidence that earlier saves succeeded.

The server checks time after taking the attempt lock. Answers are accepted through deadline + snapshotted grace, inclusively; later saves return 409 and persist timeout finalization. The advertised UI countdown still ends at deadline. Rate limit: 120 save requests per Student per minute; 429 includes Retry-After.

Repository source: docs/api.md / PUT /attempts/{id}/answer

---

# Page 44: Submission and result API

Submission accepts no inline score or answer key. It grades only committed answers and stores one terminal result. Repeated submissions retrieve that same result and original submitted_at. Before finalization, the result route refuses access to correct keys. Final review includes signed question awards, subject totals and explanations from the snapshot. The displayed percentage is rounded, while pass/fail uses the exact inclusive ratio.

Grading input | Award

Correct selection | + effective marks

Wrong selection | - effective penalty

Unanswered | 0.00

Overall score | max(0, sum of signed awards)

Pass decision | score * 10000 >= maximum * pass percentage in hundredths

Subject score | Signed sum; percentage display floored at zero

Method | Path relative to /api/v1

POST | /attempts/{id}/submit

GET | /attempts/{id}/result

An active pre-expiry attempt returns 409; correct answers cannot be obtained early. Past-grace access finalizes the attempt first. All review content comes from the original snapshot, not later edited/deleted live options. Unanswered questions have is_correct=false, state=unanswered, and awarded_marks=0.00.

Correct answers earn effective marks. Wrong answers deduct effective penalties; unanswered items score zero. Negative marking disabled at the exam forces zero penalties. The final total is floored at zero. Subject scores stay signed and sum to raw_score; subject display percentages are floored at zero. Pass/fail uses the unrounded ratio against the original inclusive pass threshold, independently of display rounding.

Repository source: docs/api.md / GET /attempts/{id}/result

---

# Page 45: Admin authoring API

The Admin API creates drafts, updates settings, validates publication and archives records. Question writes validate subject, difficulty, four options and the single key. Omitted fields preserve existing values on partial updates. An archived or deactivated exam blocks new starts, but an existing active snapshot remains usable. Mutations recheck the active Admin inside the transaction and record a successful audit entry atomically.

Method | Path relative to /api/v1

GET | /admin/exams

POST | /admin/exams

GET | /admin/exams/{id}

PUT | /admin/exams/{id}

DELETE | /admin/exams/{id}

GET | /admin/questions/{id}

PUT | /admin/questions/{id}

DELETE | /admin/questions/{id}

Success 201 returns {exam} under data, including its generated ID and created_by from the authenticated Admin. Defaults: description/instructions empty, 30 minutes, 40.00% pass, +2.00 marks, negative marking disabled/0.00 penalty, attempt limit 1, shuffles true, active true, status draft. Title/opening/closing timestamps are required. Create a draft, add questions, then publish; creating a published empty exam returns 409 and rolls back.

Bounds: title 200 characters, description 4000, instructions 8000, duration 1-480 minutes, pass percentage 0-100, marks 0.01-99999.99, penalty 0-marks, attempt limit 1-65535. Monetary/percentage fields accept decimal strings (or whole JSON integers), with at most two decimals; floating-point JSON values are rejected. Flags must be booleans. Timestamps require an explicit offset or Z and a real calendar date. Schedule close must be later than open. A disabled penalty must be 0.00.

Repository source: docs/api.md / POST /admin/exams

---

# Page 46: CSV preview and atomic import

CSV import is deliberately two-stage. Preview reports row-level validation without committing content. The confirmed import revalidates the whole file and writes atomically, so invalid data cannot leave a partially imported question set. The question key is an explicit column mapping, not inferred from option order. Upload size, MIME handling and row count are bounded. Operators should preview numeric commerce examples and check distractors before publication.

Method | Path relative to /api/v1

POST | /admin/questions/import-csv

Use ../backend/resources/questions-template.csv (../backend/resources/questions-template.csv) as the exact UTF-8 header/format reference. There are eleven columns:

Upload one file using multipart/form-data fields exam_id, mode (preview or commit), and file. The server parses CSV content rather than trusting its filename/MIME. Browser clients should let FormData set its own multipart boundary.

Maximum file size: 2 MiB. Maximum question rows: 500. The total active questions after import must still fit the exam's 500-question cap. UTF-8 BOM is accepted. Commas, doubled quotes, and newlines inside properly quoted fields are supported. LF/CRLF line endings are supported; malformed quotes, invalid UTF-8/null bytes, incorrect headers/column counts, and invalid field values are rejected. correct_option is A/B/C/D, case-insensitive. Empty marks/negative_marks inherit exam defaults. Explanations may be blank. All imported rows are active and receive appended positions. Preview is read-only for domain data: valid normalized questions and logical CSV record numbers are returned. Invalid records produce standard 422 errors.rows with row/field messages, while valid preview rows remain available in data.rows. Each record currently reports its first failing validation group. Commit reuploads/revalidates the file and validates again against the locked current exam settings.

Preview is not a promise that concurrent later authoring will leave it valid. Every insert is in one transaction. Any invalid row or final exam-cap/publication failure imports nothing; auto-increment gaps after a rollback are normal. Recommitting the same valid file intentionally creates another batch; automatic duplicate detection is not promised. A successful commit returns imported count and new question IDs, with one audited digest/count record. Raw uploads are not retained.

Repository source: docs/PHASE-2-PART-3.md / CSV workflow

---

# Page 47: Results, statistics and exports

Reporting includes both submitted and expired attempts and uses bounded pagination. Average percentage and pass rate are different measures; a timeout with no saved selections can lower the average and must not be hidden. CSV protects against formula execution when opened in spreadsheet tools. PDF export is a server-side report path distinct from the Student browser print action. Filters define which records appear in an export.

Method | Path relative to /api/v1

GET | /my-results

GET | /my-stats

GET | /admin/results

GET | /admin/results/export

GET | /admin/results/{id}

GET | /admin/stats

Result reports contain submitted/expired terminal attempts only. They support exam_id, student_id, subject, passed, search, date_from/date_to, sort/direction, and bounded pagination. Shared predicates are used by exports so a download applies the same filters as its table, across all matching pages.

Subject and exam title come from snapshots; Student name/email come from the current account. Search matches Student name/email and historical exam title. SQL identifiers/sort keys are allowlisted; values and pagination bounds are bound parameters. Date-only bounds are UTC days with an inclusive last day; full ISO timestamps permit precise boundaries.

Dashboard averages are unweighted means across all matching terminal attempts, including repeats. Pass rate is passed/total as a two-place percentage; empty averages/rates are null. Top performers are the active consenting Students ordered by mean percentage, then best percentage, then Student ID. The attempts-per-exam series includes the 100 busiest matching exams; it uses a representative stored title if historical titles differ. Average raw score is meaningful alongside average percentage because exams can have different maximum marks.

Reports/stats finalize up to 100 globally expired attempts per read and expose expirations_pending when more remain. The existing CLI finalizer can drain a backlog. A specific Admin review targets that attempt for expiry finalization before reading it. Active pre-expiry reviews return 409; final review includes the immutable question review, Student identity, and integrity-event counts. Counts are empty if the attempt has no recorded events.

Repository source: docs/PHASE-2-PART-3.md / Reporting, filters, and metric definitions

---

# Page 48: Student directory and activation

The Student directory is an Admin-only management surface. Activation changes affect current-session authorization while preserving attempts and grades. It cannot be used to mutate an Admin account through a Student endpoint. Deactivation is not a data deletion workflow and does not remove a Student's prior academic record. Every account action needs clear UI feedback and the corresponding server-side audit evidence.

Method | Path relative to /api/v1

GET | /admin/students

PATCH | /admin/students/{id}

Activation is a state transition with a reason, not a checkbox-only browser preference. A true transition increments token_version and deactivation consumes outstanding reset links. Reactivating a Student does not make their old JWT valid again. Repeating an already-applied state is idempotent and should not manufacture a second audit transition.

Directory responses are authorized educational administration data and must not be reused as a public leaderboard. The UI can offer search, filtering and details, but the service still limits target roles and writable fields. Any future retention or deletion feature needs a separate policy because current attempt foreign keys intentionally protect history.

PATCH requires a boolean is_active and a nonempty reason of up to 500 characters. Only Student accounts can be targeted; targeting an Admin returns 404. Each real state transition increments token_version. Deactivation also consumes outstanding reset tokens. Reactivation never makes an old access JWT valid again. Repeating the same state is idempotent and adds no transition audit/version increment. Historical attempts/results remain available to Admin reporting.

Repository source: docs/PHASE-2-PART-3.md / Student activation

---

# Page 49: Leaderboard privacy and subject tags

Leaderboard participation is an explicit optional preference with default opt-out. Public rows expose display name and aggregate performance, not email, account ID, answer selections or attempt IDs. Withdrawing consent removes participation on subsequent reads without deleting authorized academic results. Mixed-subject exam tags come from active question metadata. Comparing unstandardized exams is a learning aid, not a defensible class-wide academic ranking.

Method | Path relative to /api/v1

GET | /auth/me

PATCH | /auth/me

GET | /leaderboard

All existing and new users default to leaderboard_opt_in=false. Student Profile & settings contains an explicit consent checkbox and Save action. PATCH /auth/me accepts a strict JSON boolean, independently of the existing optional name update:

The response is the usual envelope with data.user.leaderboard_opt_in. GET /auth/me, registration and login return this field too. Admins cannot join; arbitrary account IDs and role changes remain rejected. Consent changes are audited without credentials.

Student-only GET /leaderboard?page=1&per_page=20 returns items, pagination, your_rank, opted_in and server_now. The maximum page size is 20. Only active consenting students with submitted/expired attempts participate. Each public row contains exactly rank, display_name, attempts, average_percentage, best_percentage, is_you. No emails, account IDs, answers or attempt identifiers are published. Scores average all completed attempts, including timeouts; ties use best percentage then stable internal account order. This compares different exams and is not a standardized academic ranking.

Opting out removes the student from Student and Admin leaderboards on subsequent reads. Academic reports, aggregates, grading and administrators' authorized access to results remain intact. Responses use the existing no-store security headers.

Repository source: docs/SUBJECTS-PRIVACY-EMAIL.md / Optional leaderboards

---

# Page 50: Integrity events and warning limits

The event API is Student-only and ownership-checked. Batches contain lowercase UUID v4 identities and allowlisted event types. Identical replay is idempotent, but reusing the same ID for another event conflicts. New events on a finalized attempt are rejected. Counts and timestamps are server-managed; arbitrary client timestamps and extra telemetry are not accepted. Admin review shows aggregate context without silently applying a penalty.

Method | Path relative to /api/v1

GET | /attempts/{id}/integrity

POST | /attempts/{id}/events

Send JSON with 1-25 distinct event IDs. IDs must be lowercase UUID v4 values. Supported types are tab_hidden, fullscreen_exit, copy_blocked (also used for cut), paste_blocked, and context_menu_blocked.

Success is 200 in the standard envelope, with the same summary fields as GET plus accepted_event_ids. Replaying the same IDs and types is idempotent. Counts and receipt timestamps come from the server; client timestamps, clipboard content, and extra fields are rejected. Events never alter grading.

401: missing/invalid authentication. 403: wrong role/inactive account. 404: missing/non-owned attempt. 409: finalized attempt with new events, conflicting event-ID type, or 2000-row cap. 422: malformed/duplicate IDs, unknown types/fields, or invalid batch size. 429: more than 60 event requests per Student per minute, with Retry-After (existing ingress throttles also apply). Batches are atomic. Identical replay remains accepted after submission; new late events are rejected after normal server finalization/grace rules. Admins see aggregate counts only through finalized /admin/results/{id} reviews.

Repository source: docs/api.md / POST /attempts/{id}/events

---

# Page 51: Frontend organization and data access

React pages compose layouts and shared controls while feature adapters retain the existing REST paths. The attempt coordinator centralizes save and submission behavior so visual components do not independently calculate deadlines or grades. The current build uses React 18, Vite, React Router v7, Axios, Zustand, React Hook Form, Zod and Recharts. Development-only preview adapters are explicitly labelled and excluded from audited production assets.

Concern | Client ownership

API origin and envelope | Central API client

Authenticated identity | Session store and route boundaries

Remote resource states | Resource hook and feature adapters

Exam revision / retry | AttemptSession coordinator

Ten-second autosave | useAttempt hook

Theme and preferences | Token provider and persisted preferences

Charts and tables | Shared accessible wrappers

Feature previews are development tools, not fallback production data. The explicit preview modes intercept requests and label the workspace; the release artifact check rejects their markers. If the API fails in production, show an error with retry rather than substituting a sample grade. Separating fixtures from the real transport keeps visual development useful without compromising academic correctness.

All paths below are relative to the repository root; each listed file contains complete runnable source.

Repository source: docs/PHASE-4-STUDENT.md / Files and responsibilities

---

# Page 52: Design tokens and component language

The visual system uses indigo as the primary action color, teal as a supporting accent and slate neutrals for hierarchy. Semantic success, error and warning colors communicate exam state. Theme tokens support light and dark surfaces without substituting hard-coded page colors. Spacing, readable type and large option targets keep the exam calm. Focus visibility and text labels carry meaning even where color cannot be perceived.

Token / rule | Usage

Primary #2b28cd | Primary action in the light theme

Teal accent | Supporting progress and calm emphasis

Green / red / amber | Correct or success / wrong or error / marked or warning

Spacing | 8px rhythm; rounded cards and restrained shadows

Motion | Short transitions; reduced-motion support

Typography | Readable Inter hierarchy; clear focus and labels

Values are HSL channels stored in CSS custom properties, consumed as hsl(var(--primary)) or Tailwind classes such as bg-primary text-primary-foreground. Never use a surface color as a foreground without its paired foreground token.

Use success, danger, and warning with their *-foreground tokens. Pair state color with text and an icon or shape. Keep subtle decorative borders separate from the stronger --input-border needed to identify controls. Token tests enforce 4.5:1 for sampled text pairs and 3:1 for input boundaries against card surfaces; this is not a claim of complete application WCAG certification.

Inter is self-hosted in weights 400, 500, 600 and 700. Use 48px display, 32px page title, 24px major heading, 20px section title, 16px body/control text, 14px supporting text and 12px metadata. Keep body line height generous. Display text scales down on phones.

Use an 8px spacing rhythm: 8, 16, 24, 32, 48 and 64px. A 4px adjustment is allowed inside compact badges and icon groups. Controls use 12px corners; cards and dialogs use 16px corners. Use quiet shadows and borders to express grouping. Page compositions in later phases use a responsive 12-column grid; the gallery uses content-driven demonstration grids.

Use one primary action per decision. Secondary is bordered, ghost is low emphasis, danger is reserved for destructive actions. Loading preserves the action label and disables repeated activation. asChild supports routing links. Fields always have visible labels. RHF can receive their forwarded refs; pass Zod messages into error and help into hint. Date and DateTime controls use native accessible pickers and receive local input values; convert to the API timezone explicitly at page boundaries. RadioCard uses native radio semantics. Group it in a fieldset with a legend. Checkbox supports mixed selection. Dialog and Drawer use Radix focus management, Escape dismissal and accessible titles. Supply a description. ConfirmDialog keeps errors visible and supports async retry; the cancel action receives initial focus. DataTable supports local rows or server pagination through {page, pageSize, total}.

Implementation references: Radix Dialog (https://www.radix-ui.com/primitives/docs/components/dialog), Motion accessibility (https://motion.dev/docs/react-accessibility).

Repository source: docs/UI-DESIGN-SYSTEM.md / Short style guide

---

# Page 53: Shared layouts and navigation

Public, authentication, Student, Admin and active-exam layouts have different navigation needs. Desktop workspace sidebars expand on hover or keyboard focus and reserve the full expanded width. Mobile Admin navigation is a drawer; Students use a bottom tab bar. The active exam removes unrelated workspace navigation. The latest layout fix constrains the Student grid so a wide results table scrolls inside its own accessible region.

Authenticated browser checks covered these routes in light and dark mode at 1280 × 800 desktop and 320 × 800 mobile (52 route/theme/viewport combinations):

Admin: Overview, Exams, Question bank, Results, Students, Analytics, Audit log, and Settings. Student: Dashboard, Exams, My results, Leaderboard, and Profile.

All checked pages loaded without page-level error alerts or horizontal document overflow. No browser console errors were captured during the live sweeps. The Admin mobile navigation drawer closed after selecting Exams. The Student mobile bottom navigation remained present. At 950px desktop width, keyboard focus expanded the Student sidebar to approximately 240px, reserved content space (heading began at approximately 272px), and caused no page overflow.

Repository source: docs/UI-THEME-LAYOUT-ACCEPTANCE-2026-12-05.md / Live main pages

---

# Page 54: Public pages and account forms

The landing page explains timed practice, results and subjects, then leads to account access. Authentication pages use labelled fields, password visibility controls, validation and explicit loading states. Recovery maintains a neutral response regardless of account existence. Role-aware routing opens the appropriate workspace after sign-in. Session expiry must return the user to authentication with clear context rather than leaving protected pages apparently usable.

Responsive public header and footer, mobile navigation drawer and persisted theme controls. Landing page with a clearly labeled illustrative score card, six subjects, four features, a three-step guide, keyboard-operable FAQ and account CTAs. No fabricated testimonials, users or live statistics. Split-screen sign-in, registration, forgot-password and reset-password pages. The brand illustration is built in React/CSS and requires no external image service. React Hook Form/Zod inline errors, password visibility, a descriptive password-strength meter, loading buttons and server error/rate-limit feedback. Student shell with topbar, profile menu, desktop navigation, phone bottom navigation and a drawer linking to examination updates. No notification count is invented. Administrator shell with persisted collapsible sidebar, breadcrumbs, searchable workspace navigation and a mobile navigation drawer. It links to implemented routes. Analytics and audit-log destinations are added with their actual pages in Phase 5. Distraction-free examination shell. The existing exam page still owns its timer, progress, autosave, resume and submission behavior until its Phase 4 redesign. Explicit 404 and 403 pages, route error recovery and a session-expired dialog. Existing role guards continue to prevent unauthorized page rendering. Separate route chunks for landing, authentication and workspace shells.

Paths are relative to the repository root; each contains complete code.

All authentication requests retain their existing endpoints and payloads. The Axios instance and JWT storage remain unchanged. Registration creates student access only. The password rule remains a minimum of twelve characters and a maximum of seventy-two UTF-8 bytes; the strength indicator provides guidance without imposing extra character-class requirements.

Reset tokens are captured from the URL fragment, removed from browser history and submitted only to /auth/reset-password. A missing/invalid token never produces a reset request. Forgot-password responses distinguish administrator-assisted recovery from configured email delivery without revealing whether an account exists.

Regression testing found and fixed a sign-in redirect race: the immediate signed-in render now preserves the same validated return destination as the submit handler. Administrator login still routes to /admin; external destinations remain rejected by safeReturn.

The session-expired dialog does not claim that unsaved local answers survived. It explains that answers already saved to the server remain stored, and that examination time continues to elapse.

Open http://127.0.0.1:5176/. Public routes are /, /login, /register, /forgot-password, /reset-password and /403; an unknown URL shows the 404 page. The development-only /design-system showcase remains available.

The public pages render without a backend. To submit real forms or open protected workspaces, run the existing PHP/MySQL backend or use the existing approved VITE_API_BASE_URL configuration. Browser QA in this phase did not create accounts, send recovery emails or reset production passwords; automated tests exercise those requests with isolated mocked responses.

Repository source: docs/UI-PHASE-2.md

---

# Page 55: Student dashboard and progress

The dashboard prioritizes a continued or next available exam before supporting metrics. Greeting text uses the student's display name. Exam cards carry subject tags, schedule status and eligibility. Performance metrics link to result history where useful. A trend built from few attempts needs visible points and careful explanatory copy; it should not imply statistical confidence or a class percentile the backend does not provide.

This pass addresses the post-deployment UI review while retaining the existing REST endpoints and server grading/timing behavior.

Continue-exam banners now precede the four metrics. Students without an active attempt see a real open exam with a Start exam link to its instructions; otherwise they see a clear no-open-exams notice and the next known opening time. Metrics link to the student's result history. The generic completion caption is replaced with the actual percentage-point change between the latest two results. A single result invites a second attempt before comparison; no class rank or improvement is fabricated. Display names capitalize word initials without rewriting stored profile details or deliberate internal casing. Passed-attempt captions handle singular/plural. The available status chip reads Open, and visible application copy consistently uses exam. User-authored titles, database names, routes and endpoint contracts are preserved. The exams section link aligns with the bottom of its title group.

Cards remain responsive and the mobile bottom navigation remains in place. Charts reserve 56px for their y-axis plus an 8px left margin, so 100% remains visible. Sparse progress lines label their score dots. The dashboard uses a dashed pass-mark series obtained from each immutable result's actual exam settings, supporting mixed pass thresholds instead of assuming 40% for every exam. A short-history hint invites more exams before interpreting a trend. Subject strengths and recent results with outcome chips remain available below the main action. A result is labeled No answers submitted only when its review or answer counts confirm that all questions were skipped. A zero score alone never triggers that label. Zero-score summary rows fetch their own immutable result before showing the note. The notification bell shows actual unread open-exam notices from /exams.

Opening the drawer acknowledges the displayed openings; a changed opening time produces a new notice. Read state is scoped to the account/device. Polling is once per minute while visible and online, plus focus/visibility refresh, and stops with the student layout. Up to 100 open exams are listed with a link to the full catalogue. No browser push permission or email provider is implied. A code-native SVG favicon and social title/description metadata are included. The existing description, custom 404, session-expired dialog, HTTPS API configuration, CSP and SPA rewrites remain intact.

The sticky amber/red timer, tappable answer cards, A-D/1-4 shortcuts, save indicator, offline notice, desktop/mobile question navigator, rules agreement, score ring, review filters, subject charts and Print/save PDF flow already exist. Administrator KPI/donut views, paginated/filterable results and column chooser, question preview, exam wizard, sampled question correctness and audit log also remain operational. Real option shuffling was verified during the live acceptance run.

The current catalogue does not return per-exam subjects. Cards use real subject metadata when supplied, or the selected subject filter; otherwise they retain an honest Commerce/Mixed subjects label. Six subject styles are available. A backend catalogue metadata extension is required to show precise tags for every unfiltered card; subjects are not guessed from exam titles.

Repository source: docs/UI-POLISH-FOLLOWUP.md

---

# Page 56: Exam discovery and instructions

Search and subject/status filters reduce catalog complexity. Exam metadata and instruction views explain duration, penalties, pass threshold, schedule and attempt limits before a start is confirmed. A system check can report online state and browser capabilities but cannot guarantee uninterrupted connectivity. The agreement checkbox and confirmation prevent an accidental timer start. The server still performs the final eligibility check after the button is pressed.

The server is authoritative for question/option order, attempt ownership, deadlines, revision sequence, grading, and answer-key disclosure. The browser never calculates or invents a final grade. Correct answers only enter the UI from the submitted-result endpoint. API text is rendered as React text; no raw HTML injection is used.

The save coordinator keeps newer edits when an older request completes, batches at most 100 answers, preserves the exact body for uncertain-revision retries, and handles concurrent-tab conflicts by explicit reload confirmation. In-app departure saves first. The server-synced timer uses monotonic elapsed time, locks answering at its deadline, and handles network failure without pretending that submission succeeded. A browser unload warning protects unsaved in-memory edits where supported; refresh restores confirmed server work.

Reset tokens use the email URL fragment and are stripped immediately. Password byte and codepoint limits match the backend. Password change and start/resume sessions replace bearer tokens promptly. Restored sessions validate /auth/me; stale 401 responses cannot erase replacement sessions. Administrator sign-in opens the implemented Admin workspace.

Repository source: docs/PHASE-4-STUDENT.md / Important implementation decisions

---

# Page 57: Exam rules and confirmed start

Rules distinguish an answer transport grace period from the advertised countdown. Students are told that refresh does not pause time, marking for review does not exclude a selected answer, and only received answers can be graded. The confirm-start dialog begins the exam only after the server creates or resumes an attempt. A rejected start must keep the explanation visible rather than opening an empty exam screen.

The active examination now uses the shared design system and the predefined examination wireframe (UI-WIREFRAMES.md). The PHP endpoints, server grading, JWT rules and AttemptSession coordinator are unchanged.

Sticky examination title, server-synchronized countdown and answered progress; amber at five minutes, red at one minute, without per-second screen-reader announcements. Large question text, native radio cards, marks and negative-marking information, and keyboard selection using 1-4 or A-D. Shortcuts ignore modifiers, repeats, text fields and open dialogs. Mark for review, clear answer, Previous/Next and a collapsible desktop navigator. Phone users get a labeled bottom-sheet navigator and fixed, safe-area-aware Previous/Next controls. Question position is saved by user/attempt in session storage. Answer state, question/option order, revisions and the deadline remain server controlled. Storage restrictions do not prevent answering. Explicit saving, saved, pending and failed-save states. Offline status retains pending choices in the current tab and explains that the timer continues. Submission confirmation with answered/unanswered/review counts and pending-save information; errors stay visible, repeated submission is deduplicated, and result navigation waits for a successful response.

Conflict recovery requires explicit confirmation before discarding local choices. Navigation is blocked until pending answers save or the student chooses to stay. Recorded tab/fullscreen warnings use a focus-managed dialog and a real logged count. Activity sync errors are separate from answer-save errors. Repeated identical events still produce new warnings. No question entrance animation, decorative navigation or unrelated workspace controls appear during an active examination. Theme is inherited from the workspace.

Repository source: docs/UI-PHASE-4.md / Delivered

---

# Page 58: Active exam interaction design

The exam header keeps time and submission visible, while a large question card provides radio options, clear selection and a review flag. Keyboard shortcuts use the displayed option order, not the original authored position. The desktop navigator differentiates answered, unanswered, marked and current questions. On a narrow phone it becomes a labelled bottom sheet with a close control; Previous and Next remain reachable without horizontal page scrolling.

[Vector diagram: wire]

Option cards use native radios so the choice remains understandable to assistive technology and keyboard users. The shortcut handler ignores text fields, modified keystrokes, repeats and open dialogs. Because options are shuffled per attempt, the letter is a display shortcut while the saved value is the immutable option ID. Selecting a marked answer still counts toward the final grade.

The phone layout keeps the timer and progress near the top and navigation near the bottom. Opening the question sheet moves focus into a labelled dialog; selecting or closing returns to the exam. Offline and save-error notices describe the actual condition. Decorative motion is restrained so that time-critical controls do not shift attention or create accidental taps.

Repository source: docs/UI-PHASE-4.md / Delivered

---

# Page 59: Autosave coordinator and retry

The hook checks dirty answers every ten seconds and flushes when navigating or submitting. The coordinator owns the exact pending revision and payload across transport retries. A Saved label means no pending work or blocking save error; it is not shown as a substitute for a server acknowledgment. Integrity delivery is independent and cannot stall grading. A failed last save may leave an explicit lost-save warning rather than a fabricated result.

useAttempt still autosaves every ten seconds, ticks against the monotonic server-time anchor and resynchronizes clean attempts on focus, reconnection and a thirty-second interval. The shared CountdownTimer only displays that remaining time. It never creates another deadline or grades an attempt.

The UI also flushes pending choices when navigating questions. A failed save retains its exact revision/payload for safe replay. "Saved" is not shown while a save or connection error needs attention. Refresh only promises to recover answers acknowledged by the server; unsaved choices remain in the current tab.

A new component regression reproduced an existing edge case: a manual submission could be waiting for a save when time expired. If that save then failed, automatic submission reused the same failing operation and never reached finalization. The UI now waits for the manual operation to settle before invoking the automatic path. If manual submission succeeded, the coordinator returns its existing result; if it failed, timeout finalization still reaches the server. The coordinator continues to deduplicate requests and the server remains authoritative.

Activity requests are best effort and are never awaited before saving or grading. Timeout closes answer inputs and relevant dialogs, attempts the final save, and then finalizes. If the final save cannot be confirmed, the result transition retains the existing lost-save warning. Failed submission remains explicit and offers retry; no client-calculated grade is presented as a server result.

Warning sequence/type fields are local UI metadata only; the event endpoint payload remains unchanged. Browser-reported activity is context for review and does not automatically change grades.

Repository source: docs/UI-PHASE-4.md / Timing, saving and the fixed race

---

# Page 60: Refresh, resume and conflict recovery

Refresh loads the owned attempt from the server with the same immutable order, revision and deadline. Session storage can retain question position, but it is not the authoritative answer database. Only acknowledged answers are promised to survive a full reload. If another tab has advanced the revision, the UI requires explicit reconciliation before discarding local choices. Keeping one tab per attempt avoids ambiguous multi-writer behavior.

No query parameters. Success 200 data is {attempt} with the same safe attempt structure as start, including every saved answer, review flag, revision, and immutable question/option order. This endpoint synchronizes time and supports refresh/resume. It never exposes grading keys, including when an attempt is already terminal. Use the result route for answer review.

If the saved deadline plus grace has passed, the attempt is finalized first and returned with expired status. It cannot subsequently accept answers. A missing/foreign attempt returns 404.

Repository source: docs/api.md / GET /attempts/{id}

---

# Page 61: Timer and automatic finalization

The remaining time is anchored to server_now and deadline_at and advanced with a monotonic browser clock. The hook ticks at 250 ms and resynchronizes clean attempts periodically and on focus/reconnection. Amber begins at five minutes and red at one minute. At zero, inputs close and the automatic path finalizes saved answers. Server time, not timer color or browser scheduling precision, determines whether a mutation is late.

Event | Timing policy

Start | starts_at <= database_now < ends_at

Deadline | min(started_at + duration, ends_at)

Answer grace | Snapshotted 5 seconds in current QA attempts

Manual finalize | submitted before deadline; expired at/after

Late save | 409 after grace or any finalization

Resume | Original deadline and order remain fixed

Every timing response includes server_now, started_at, deadline_at, saved grace, status, revision, and submitted_at. These timestamps use database UTC with microseconds; the UI must estimate elapsed time using its monotonic clock and resync on focus/refresh. Do not derive enforcement from the browser's local clock.

Start/resume-via-start returns data.session with a newly signed token covering at least the effective remaining deadline plus saved grace and 15 minutes, or the configured normal JWT lifetime, whichever is longer, capped at 12 hours. Exams are capped at eight hours. The client must replace its token with this returned session before entering the exam. Password change/reset/version revocation can still invalidate it; expiry coverage does not override account security.

Repository source: docs/PHASE-2-PART-2.md / Time and attempt semantics

---

# Page 62: Results and learning review

Results combine a score ring, explicit percentage, pass/fail, count chips, elapsed time and subject breakdown. Review filters isolate wrong, skipped or correct answers. Negative question awards remain visible even where a subject percentage is floored at zero. Print/save PDF uses the current review filter. A timeout with no answers is distinct from evidence of low knowledge and should be read with the attempt status and count context.

Metric | Interpretation

Score | Overall total after zero floor

Percentage | Two-place display; ring may use rounded whole text

Pass / fail | Exact ratio against fixed pass threshold

Correct / wrong / skipped | Mutually exclusive question outcomes

Subject awards | Signed totals, including penalties

Elapsed time | Through submit or deadline, whichever came first

Trend average | Completed attempts, including timeouts

The latest deliberate negative-grading example produced Accountancy -0.50 and Economics +2.00, so raw_score and score were both 1.50. With a maximum of 4.00, the percentage was 37.50 and the 40% threshold was not met. A different vector with a negative total would show a zero overall score while preserving signed awards in review. That is a policy distinction rather than an arithmetic inconsistency.

No query parameters. Success 200 data contains completed_attempts, passed_attempts, failed_attempts, exams_taken (distinct exam IDs), average_percentage (unweighted mean of completed attempts' stored two-place percentages), best_percentage, pass_rate, server_now, and expirations_pending. Both submitted and expired terminal attempts are included. With no terminal attempts the average, best percentage, and pass rate are null; all counts are zero.

Repository source: docs/api.md / GET /my-stats

---

# Page 63: Admin overview and metric definitions

The overview summarizes students, exams, attempts, average score and pass rate with charts and top performers where data permits. Each metric needs a denominator: mean score is not pass rate, and multiple attempts can count separately from unique students. Consent applies to leaderboards while authorized academic aggregates remain available. Sparse datasets should show useful empty states instead of inventing trends or defaulting missing values to misleading zeros.

Dashboard measure | Definition / boundary

Attempt count | Terminal attempts, not unique Students

Average percentage | Unweighted mean of included stored percentages

Pass rate | Passed terminal attempts / all terminal attempts

Average by exam | Use matching exam/result filters

Top performers | Active consenting Students only

Empty aggregate | Null or clear empty state, not invented success

Difficulty analysis | Use available finalized answer outcomes

The original reporting phase described all-Student top performers; the later privacy feature supersedes that behavior. Both Student and Admin leaderboards now respect explicit consent. Academic result reports remain authorized even after opt-out. Charts must not confuse a missing series with a score of zero, and rank across different exam sets must be presented as an informal portal comparison.

Repository source: docs/PHASE-2-PART-3.md / Reporting, filters, and metric definitions

---

# Page 64: Exam setup wizard and publication

The Admin wizard separates basics, schedule, rules and review/publication. This reduces the chance of hiding a critical setting in a long form. Publication is still a server validation operation, not merely a visual status toggle. Effective marks and penalties must be valid for every active question. Duplicating or editing content cannot rewrite an existing attempt snapshot, and destructive actions require clear confirmation and result feedback.

Draft duplication copies settings and up to 100 questions sequentially through existing endpoints. It never auto-publishes. On failure, confirmed draft IDs are linked for review; uncertain writes are never automatically replayed. Bank copying supports up to 50 selected record IDs per operation, requires confirmation and reports confirmed copies on partial failure. Copies strip source IDs and position, retaining options and correct answers. Reordering changes only displayed questions' existing position slots; questions outside the first 100 remain untouched. Keyboard buttons accompany dragging. The current editor's position is synchronized after saving so later edits do not restore a stale value. These sequential requests are not a bulk transaction; on failure the UI directs a reload/review before retrying. Existing attempts retain snapshot ordering. CSV files are limited to 2 MB and 500 rows. Mapping requires eight unique source columns; explanation/marks/negative marks are optional. Quoted multiline cells and escaped quotes are preserved. Canonical CSV goes to the existing server validator. File/mapping/exam changes invalidate preview, stale file reads are ignored, and lost commit responses block blind retries. Existing Zod rules, publication confirmation, account access reason, soft deletion, write timeouts and no-write-retry policy remain in place.

Repository source: docs/UI-PHASE-5.md / Write safeguards

---

# Page 65: Question editing and preview

The question editor combines subject, difficulty, prompt, explanation, four options and the correct-key selector with a Student-style preview. The current content contract is plain text; the preview is not a license to execute arbitrary HTML. CSV preview offers a second authoring path. Saved option replacement can change live IDs, so active attempts continue to use their immutable snapshot keys and order.

The preview should match what the Student will see: prompt, option text, marks, difficulty and theme treatment. It should not expose the correct-key control in a Student response. A settings-only edit can preserve live option IDs; supplying a new option set replaces IDs. This is safe for historical attempts because both selected choices and correct keys are preserved in their snapshot.

Authoring validation checks all four choices and one key before publication. Numeric questions should also be reviewed by a subject expert: a syntactically valid CSV does not prove the capital calculation or tax rule is academically correct. Taxation material should identify its applicable context and be revised for the relevant syllabus. The software cannot infer those policy details from a difficulty tag.

All paths below are relative to the repository; complete implementations are saved in the checkout.

Integration updates are in frontend/src/main.jsx, frontend/src/routes/router.jsx, frontend/src/layouts/WorkspaceLayouts.jsx, frontend/src/components/admin/AdminUI.jsx and frontend/src/components/shared/DataTable.jsx. The shared table can suppress its footer when a screen supplies server pagination separately. Preferences persist per table.

frontend/src/components/shared/FormattedText.jsx renders a small escaped formatting grammar consistently in the author preview, examination screen and result reviews. It never interprets HTML, URLs or scripts. Normal API calls and backend grading are unchanged.

Repository source: docs/UI-PHASE-5.md / Screens and source files

---

# Page 66: Admin reports and Student management

Results combine bounded server pagination, filters and authorized per-attempt review. The review includes subject marks, answer details and advisory activity counts. Table preferences such as visible columns are presentation settings and do not expand API access. Student management preserves academic history on deactivation. Analytics must describe what the API actually measures; unsupported time-per-question or psychometric claims are future work rather than simulated production data.

Global student/exam counts use directory pagination totals. Filtered KPIs, examination aggregates and leaderboard use /admin/stats. Participation and histogram charts use the latest 100 matching completed attempts. Question/difficulty analysis reads at most ten attempt reviews, labels this sample explicitly and includes skipped questions in the denominator. Levels without observations are omitted. Historical question wording is grouped separately so edited versions are not merged.

The current API has no question tags, per-question timing, individual browser-event timestamps or global configuration writes. These cannot become operational through a UI-only change. Analytics explains the timing limitation. The attempt timeline shows actual stored start/deadline/submission times, plus aggregate tab/fullscreen/copy signals. These signals do not establish misconduct. Settings exposes supported account/theme operations.

Result sorting applies across matching server records. Other table sorting applies to the current page and is labeled accordingly. Existing server exports retain their 5,000-row CSV and 200-row PDF limits. Exam pickers remain searchable and paginated.

Repository source: docs/UI-PHASE-5.md / API scope

---

# Page 67: Test strategy and evidence hierarchy

The project uses unit tests for pure rules, real HTTP/MySQL tests for persistence and transactions, component tests for interactions, and browser acceptance for deployment integration. A passing mocked timer is not proof of real timeout submission, so the latest retest used the public frontend, API and actual two-minute duration. Earlier reports remain dated evidence. Production backups, physical-device behavior and load capacity require separate verification.

PHPUnit checks Student/Admin JWT claims, tampering and unapproved algorithms, expired/future/excessive-lifetime tokens, token-version constraints, cost-12 password hashes, upgrade detection, null/byte/codepoint password boundaries, exact confirmation, and mass-assignment rejection. Real authentication/reset/session/role behavior remains covered by HTTP/MySQL tests rather than being mocked as proof of authorization.

Grading tests use stored snapshot values and integer decimal arithmetic. They cover all-correct, all-unanswered, mixed negative marking, negative raw total with zero final floor, exact threshold, displayed-rounding versus unrounded pass/fail, zero penalties, signed subject scores, invalid snapshots, and stripping correct-answer keys from the safe attempt response even after finalization.

Timer tests exercise the shared policy for inclusive opening/exclusive closing, deadline capping by exam close, preservation of UTC microseconds across midnight, and inclusive transport-grace equality followed by expiry one microsecond later. Terminal attempts cannot reopen. React timer tests cover elapsed monotonic time, local wall-clock jumps, missed background ticks on focus, ten-second autosave, dirty-answer protection during resync, zero clamping, thirty-second clean resync, and removal of intervals/listeners. The existing ExamRoom tests cover confirmation, radio/review/navigation interactions, disabled answering at timeout, automatic submission, and visible retry states.

The Postman collection captures temporary tokens/IDs as local run variables. Full mutation workflows require explicit opt-in and a disposable database. It exercises Student answers/event/submission idempotency, results/password replacement/denials, Admin authoring/CSV/report downloads/access changes/audits, and cleanup of its own generated authoring records. The two recovery examples are skipped without explicit recovery opt-in and a real email token; reset flows are independently exercised by the HTTP/browser tests. The supplied environment contains no credentials. The default replay sends only two safe GET requests.

Repository source: docs/PHASE-7-TESTING.md / Tests implemented

---

# Page 68: PHP unit tests: auth, grading and timer

PHPUnit loads Composer without loading the live environment or connecting to MySQL. Auth tests exercise token rules and password handling; grading tests cover signed awards, skips, zero flooring and pass boundaries; timer tests compare exact UTC timestamps. Mailer tests use fake HTTPS responses. The latest recorded pre-mail-deployment suite had 72 tests and 180 assertions; that count is historical evidence, separate from this live retest.

test:unit adds TestDox output. backend/phpunit.xml finds the tests under backend/tests/phpunit/Unit. The bootstrap loads Composer only, does not load .env, and never creates a database connection. Authentication tests generate their signing secret in memory. The timer policy is shared with AttemptService, so changing a grace-boundary comparison affects both the unit test and actual API behavior. No sleep-based timer tests are used.

When using this workspace's optional local tool installations, replace php with .local/tools/php82/php.exe and Composer with .local/tools/composer.phar, adjusting .. from the backend working directory. These tools are not bundled production dependencies.

Repository source: testing/README.md / Run PHPUnit

---

# Page 69: HTTP, database and concurrency checks

The isolated runner starts disposable MySQL/PHP infrastructure with generated credentials and private diagnostics. It exercises real queries, locking, current-account gates, recovery, authoring, exports and integrity. Concurrency cases establish one active attempt and stable finalization under competing requests. The last recorded full suite passed 346 checks before the email release. No production database is reset or imported by this runner.

Scenario family | Why real MySQL / HTTP matters

Concurrent starts | Unique key and lock ordering

Revision replay | Persisted values after a lost response

Competing finalization | One terminal grade and audit outcome

Authoring race | Consistent snapshot after parent exam lock

Reset / activation | Current token version and durable expiry state

Exports / imports | Actual parsing, transaction and output contracts

Keep isolated runners separate from the live service. Disposable databases allow destructive fixture setup and race scenarios without affecting a class. Their generated diagnostics may still contain local test secrets and stay ignored. The live retest used the existing labelled QA exam and preserved two new results rather than recreating the schema or running the full mutation collection against production.

This runs authentication, Student timing/grading, concurrency, Admin authoring/export, security, mail-worker, and integrity scenarios against a new MySQL instance and real PHP HTTP server. Diagnostics stay under ignored .local/auth-smoke-*. MySQL and PHP stop on success or failure. The legacy focused PHP scripts remain available as composer test:auth, composer test:attempts, and composer test:security in backend; PHPUnit is the formal Phase 7 suite.

Repository source: testing/README.md / Run HTTP/MySQL checks

---

# Page 70: React and release verification

The latest UI release passed 203 React tests across 23 files, ESLint, seven deployment-configuration checks and the audited production build. Artifact checks found no preview fixtures or source maps. Populated fixtures exposed a mobile results-grid overflow that empty live history did not reveal; the corrected grid was verified at 320px. Testing both realistic populated states and empty states matters for responsive reliability.

ESLint passed. React tests: 203 passed across 23 files. Deployment configuration tests: 7 passed. Audited production build passed. Production UI checks: 47 JavaScript assets, largest 445.09 kB; no preview fixtures or source maps shipped. git diff --check passed.

The fix was pushed in commit 4059334. The public Vercel site returned HTTP 200 and served /assets/index-Df1L82H2.css containing the corrected grid rule. Fresh browser reload confirmed that asset. All five Student main routes were then checked again in both themes at desktop and mobile (20 combinations), with no document overflow, page alerts or console errors. The deployed mobile My results page measured 305px for both client and scroll width in both themes.

Repository source: docs/UI-THEME-LAYOUT-ACCEPTANCE-2026-12-05.md / Verification and deployment

---

# Page 71: Live acceptance: autosave to grading

The latest real acceptance used the existing Student test account and labelled QA exam, then confirmed the same outcomes as Admin. Attempt 6 verified timed autosave, refresh recovery and pending-save submission with a deliberate negative deduction. Attempt 7 verified real automatic timeout without a manual submit click. Subsequent API checks established stable repeated submission, late-save rejection and role/ownership isolation. Both QA records remain as evidence.

Check | Fresh live result

Autosave | Attempt 6: revision 1; wrong choice + review saved

Resume | Selection, review, order and deadline survived refresh

Manual grade | 1.50/4; 37.50%; 1 correct + 1 wrong

Timeout | Attempt 7 auto-navigated; expired; 4.00/4

Deadline delta | 407.052 ms after stored deadline

Retry / access | Stable duplicate submit; 409 late save; 403/404 guards

The public Vercel frontend and Railway API were tested again using the existing Admin and Student test accounts. The clearly labelled QA exam #1 was used; no real assessment content was changed. The Student test account now has two completed QA attempts, #6 and #7, consuming its two permitted attempts on this QA exam. The account remains active and its password was not changed.

Both accounts authenticated successfully through the API and browser. The Admin reviewed both new results in the live UI; the marks, pass/fail outcome, subject deductions and counts agreed with the Student view.

Attempt #6 began at 08:50:53.049267 UTC (14:20:53 IST). A wrong Accountancy answer was selected and marked for review without navigation or Save now. A server read at 08:51:16.785659 UTC showed revision 1, option 10 and review=true. Active payloads contained no correct-answer flags or explanations. Refreshing recovered that selection, review flag and option order, while preserving the original 08:52:53.049267 UTC deadline.

The correct Economics answer was selected and the submit dialog reported one pending change. Save and submit flushed it before finalization. The result was 1 correct, 1 wrong, 0 skipped: 2.00 - 0.50 = 1.50/4, 37.50%, not passed. The Admin review retained Accountancy -0.50 and Economics +2.00.

Attempt #7 began at 08:52:00.297809 UTC (14:22:00 IST). Both correct answers were saved at revision 2, verified before the deadline. The page was left running without a manual submit click or external finalization request. At expiry the browser automatically navigated to /attempts/7/result and showed the expired result: 4.00/4, 100.00%, passed, 2 correct, 0 wrong/skipped. The displayed elapsed time was 2m 00s.

Stored deadline: 08:54:00.297809 UTC; stored submitted_at: 08:54:00.704861 UTC, 407.052 ms after the deadline. Subsequent Student and Admin reads returned the same persisted grade and timestamps.

No new application defect was reproduced, so no application code change or redeployment was necessary. The existing deployed release passed the requested flows. These live checks do not establish load capacity, continuous offline delivery, a full accessibility audit or production backup/restore readiness. Credentials, access tokens and reset links are excluded from this report.

Repository source: docs/LIVE-RETEST-2026-12-05.md

---

# Page 72: Manual edge-case checklist

Before a real exam period, rehearse refresh during a saved and unsaved change, reconnect after a brief outage, and inspect a deadline reached while a manual save is pending. Verify double-submit and stale-tab behavior against the expected conflict policy. Check small phones, keyboard-only navigation and assistive technologies. Use dedicated QA accounts and explicit expected grades; never infer success from a toast or local state alone.

All boxes start unchecked. Automated tests are listed in TEST-MATRIX.md; they do not constitute a signed human acceptance run. Record an outcome and evidence for every case performed. Do not record passwords, bearer/reset tokens, clipboard contents, or real Student personal data in evidence.

[ ] P01  -  Use a disposable local/staging database and generated Student A, Student B, and Admin accounts. Confirm no production database or real recipient is targeted. [ ] P02  -  Prepare an available exam, a future exam, a closed exam, an exam closing before its duration, an attempt-limit-one exam, and an exam with negative marking. Verify server UTC and displayed local schedule labels. [ ] P03  -  Keep normal browser tabs and a second independent browser profile available. Prepare offline/throttled network controls and the valid/invalid CSV samples. Record exact marking expectations before taking an exam.

[ ] A01  -  Register with valid and invalid values (including mismatched confirmation and long Unicode passwords). Expect field errors, no role selection, and sign-in after successful registration. [ ] A02  -  Sign in with correct/incorrect credentials. Repeated failures must show a generic error then lockout/Retry-After without exposing account existence. Retry after the lockout ends. [ ] A03  -  Open Student and Admin URLs while signed out. Expect sign-in. As a Student, directly open /admin and call an Admin endpoint; expect dashboard redirection and API 403. [ ] A04  -  In Student B's independent profile, request Student A's attempt/resume/result/integrity/event endpoints. Expect 404 and no foreign answer/order/score/count information. [ ] A05  -  Update name and change password. Refresh with the replacement session; expect continued access. Old sessions and the old password must fail. Verify name/email rendering and password-manager behavior. [ ] A06  -  Request reset for known/unknown emails. Expect the same generic response. In the test transport/provider, open the link; the fragment must disappear from the address bar. Reset once, reject replay/expiry, and reject the old session/password. Mark real provider delivery separately if not configured.

[ ] E01  -  Browse and filter exams. Future/closed/exhausted exams must not start; an available exam must require confirmation. Canceling confirmation must not create an attempt. [ ] E02  -  Begin and inspect network responses as a Student. Expect a stored start/deadline/order and no correct-option IDs, explanations, or grading keys before submission. [ ] E03  -  Select answers and review flags; wait for "All answers saved." Refresh mid-exam. Expect the same attempt/order/answers/review flags and a reduced timer; the timer must not restart. [ ] E04  -  Change a selection and immediately attempt refresh/close before autosave. Expect an unsaved-work warning where the browser supports it. Cancel, save, then refresh. Do not claim browser/OS termination guarantees delivery. [ ] E05  -  Navigate between questions and clear an answer. Expect correct navigator states and confirmed server saves.

Repository source: testing/MANUAL-CHECKLIST.md

---

# Page 73: Local installation and XAMPP

Local development needs PHP 8.2, Composer, MySQL 8.0.16 or newer, and Node satisfying the frontend engine requirement. Import into a new empty database, configure private backend environment values, install locked dependencies and create the first Admin through the CLI. XAMPP must expose only backend/public with rewrite support. Run Vite separately and point its development proxy at the API. Do not expose the repository root as a website.

From a new local checkout:

1. Import database/schema.sql into a NEW empty MySQL database.
2. cd backend
   composer install
   php bin/init-env.php
3. Configure backend/.env privately, then create the Admin.
4. Point XAMPP DocumentRoot at backend/public.
5. cd frontend
   npm ci
   npm run dev
6. Check /api/v1/health before signing in.

Use XAMPP PHP 8.2 and enable the required extensions in its active php.ini. Set an Apache virtual host's DocumentRoot to backend/public, not the project root. Add this development virtual host to XAMPP's Apache virtual-host configuration, using the actual project path:

Add 127.0.0.1 exam-api.local to the Windows hosts file and restart Apache. These are user setup instructions; this delivery does not modify system Apache configuration or hosts files. Enable mod_rewrite. The supplied public/.htaccess preserves Authorization headers for common FastCGI configurations and routes requests through index.php.

Check http://exam-api.local/api/v1/health (http://exam-api.local/api/v1/health). The response is ready only when the database is reachable. Apache must not expose backend/.env, vendor, src, storage, or the database directory. If your host uses an Alias/subdirectory, set API_BASE_PATH to the complete URL path, for example /examination/api/v1, and still map only public/ to the web.

Repository source: backend/README.md / Run with XAMPP Apache

---

# Page 74: Vercel and Railway deployment

Vercel builds the static frontend from the frontend root and uses the real HTTPS API base URL. Railway runs the existing PHP service with private database connectivity and persistent storage. The current frontend is Git-linked; the backend uses its separate reviewed deployment flow. A frontend push does not deploy PHP. Verify public readiness, deep-link refresh, asset MIME types, authentication and exam flow after an authorized release.

The selected PHP/MySQL backend target is Railway (RAILWAY.md). The current Railway service uses the approved existing project and automatic Brevo Free HTTPS password-reset delivery; live inbox acceptance is recorded in BREVO-EMAIL.md (BREVO-EMAIL.md). No plan upgrade is required by this configuration.

Import Bebin-Tech/Online-Examination-System from GitHub into the existing Vercel account. Set the project name to online-examination-system and Root Directory to frontend. The checked-in frontend/vercel.json selects the Vite preset, audited build command, npm ci installation, and explicit dist output directory. Use those matching settings in the import form; do not select Other. Security headers and SPA/API routing are defined explicitly in the project configuration. Use a supported Node version satisfying package.json, such as Node 24.

Set VITE_API_BASE_URL to the actual public PHP API URL, including /api/v1, for each intended Vercel environment. This value is public and compiled into JavaScript. Never add database passwords, JWT secrets, SMTP credentials or the backend .env to Vercel frontend variables. The API must use a valid HTTPS certificate and be reachable from Students' browsers. No local Vite proxy exists in production.

Configure the PHP host's FRONTEND_URL to the canonical Vercel domain (or custom domain) and CORS_ORIGINS to that exact origin. Do not whitelist every vercel.app domain. Add a specific trusted preview domain only when intentionally testing it. The backend must answer CORS preflights for Authorization and Content-Type, preserve bearer headers, expose existing download/retry headers, and run its private expiry/mail/prune jobs. See DEPLOYMENT.md for PHP/MySQL/SMTP configuration and preflight. Apply the backend host's TLS certificate and provision the empty schema/Admin before enabling registration.

Repository source: docs/VERCEL.md / Project settings

---

# Page 75: Environment and secret boundaries

VITE_API_BASE_URL is public configuration compiled into JavaScript. JWT signing material, database credentials and Brevo keys stay in the backend's private environment. Exact FRONTEND_URL and CORS_ORIGINS connect the two origins. Persistent private storage holds encrypted recovery jobs and operational files. Do not download a hosted environment into tracked source, publish reset links, or include secrets in screenshots, logs, report examples or release archives.

Variable class | Location / treatment

VITE_API_BASE_URL | Public frontend build: real HTTPS /api/v1 URL

DB_* | Backend private database connection

JWT_SECRET | Backend only; preserve across routine releases

CORS_ORIGINS | Exact frontend origin; no wildcard

STORAGE_PATH | Private persistent /data on Railway

BREVO_API_KEY | Private backend sender credential

MAIL_TRANSPORT / RESET_DELIVERY | brevo / queued

RUN_WORKERS | Enabled in the existing service

From frontend run npm run test:deploy, npm test, npm run lint, and npm run build. A real Vercel build runs npm run build:vercel, which validates VITE_API_BASE_URL, checks production npm advisories, builds Vite into dist and verifies that the checked-in routing/CSP matches the configured API URL. To change that public URL, run node scripts/render-vercel.mjs with the new HTTPS /api/v1 URL, review and commit the generated vercel.json, then rebuild. The generated CSP allows browser connections only to self and the configured API origin. It retains Recharts inline style support, blocks framing, and keeps HTML uncached while caching hashed assets. PHP/private/source paths are blocked. Frontend /api URLs return a JSON 503 rather than SPA HTML; actual Axios calls use the configured external API.

After blockers are resolved, deploy from the Git-linked Vercel project. Verify a hard refresh of /register and protected routes, JavaScript/CSS MIME types, security headers, no mixed content/CORS errors, real registration/login, timed save/refresh/submission, Admin import, CSV/PDF export, and the selected password-recovery mode (Brevo Free HTTPS delivery in this deployment). Preview authentication/protection may require signing in; a protected preview is not evidence of public production availability. Do not declare deployment complete until the PHP/MySQL integration works from the actual Vercel domain.

The .vercel directory is ignored because it can contain local project identity and downloaded environment files. Generated artifacts and secrets must never be committed. GitHub remains the source of truth; pushing an authorized change to its linked branch triggers the configured build once the project is connected.

Repository source: docs/VERCEL.md / Build, tests and routing

---

# Page 76: Workers, expiry and mail dispatch

Workers finalize unattended expired attempts, dispatch recovery email and prune old security state in bounded batches. A specific attempt endpoint can finalize an overdue owned attempt, so correctness does not depend on cron punctuality. Background expiry improves reporting freshness. The existing Railway supervisor runs private commands rather than exposing public job routes. Worker activity consumes the current plan's resources and can prevent idle sleeping.

Private commands from backend/:

php bin/finalize-expired-attempts.php 100
php bin/dispatch-reset-mail.php 10
php bin/prune-security-state.php

Run through the existing supervisor or scheduler.
Do not expose these commands as public HTTP endpoints.

Discovery, result-history, and statistics access each finalize up to 100 of the current Student's past-grace attempts. Their response includes expirations_pending=true if more remain; fetch again to drain this exceptional backlog. This bound prevents one read request from performing unbounded grading. A specific attempt request always handles that owned attempt directly.

For timely reporting when a Student never returns, run from backend/:

The optional batch size is 1-1000. Run it approximately once per minute with your host's cron or task scheduler; invoke again if the batch fills. It uses existing environment configuration and no web endpoint. Correct deadline enforcement does not require the scheduler.

Cron locks one attempt at a time and rechecks its deadline/state. Expiry audits have a NULL system actor so cron does not acquire a user FK lock while holding the attempt, avoiding a lock-order cycle against Student operations. Concurrent cron/submission attempts produce one terminal grade/audit event.

Repository source: docs/PHASE-2-PART-2.md / Lazy expiry and cron

---

# Page 77: Operations, backups and rollback

Keep encrypted database, private storage and configuration backups outside the document root and repository. A successful restore into an isolated environment is the acceptance criterion, not merely a backup button. The current live production backup/restore rehearsal remains incomplete; paid snapshot availability must not be assumed. Roll back compatible application files without overwriting newly submitted answers with an old database. Maintain the existing secret unless executing a deliberate rotation plan.

Before deploying or changing schema, take an encrypted MySQL backup and private storage/config backup. Use the database provider's backup tool or mysqldump with a private option file or interactive authentication; never embed a password in a shell argument. Store backups outside the document root and outside this repository. Define retention and test restoring into an isolated database. A backup is unverified until restore succeeds. Preserve user/attempt snapshots and audit records according to the institution's privacy/retention policy.

Use persistent private storage across releases. Keep .env and JWT_SECRET stable during routine deployments; encrypted reset queue entries depend on the signing secret. Replacing that secret invalidates sessions and can make pending mail unreadable. For deliberate rotation, stop registration/reset intake, drain or expire queued mail, change the secret privately, restart workers, and require sign-in again. Revoke leaked credentials immediately and investigate audit logs.

Repository source: docs/OPERATIONS.md / Backups and recovery

---

# Page 78: Known limits and future scope

Remaining work includes verified production backup/restore, a measured load baseline, full accessibility review and provider/resource monitoring. Browser focus signals are not remote proctoring. The current service does not establish time-per-question analytics or guarantee email delivery. Future extensions could add delayed review release, richer question-bank assignment, enrollment controls and additional assessment types, but each requires explicit schema, security and acceptance design rather than decorative UI alone.

Boundary | Current status

Production backup / restore | Not yet accepted against live production data

Load capacity | Target specified; production baseline unmeasured

Accessibility | Responsive/focus checks; full audit pending

Anti-cheat | Advisory browser signals only

Offline recovery | Only acknowledged answers durable after reload

Email | Inbox delivery verified; provider limits still apply

Run production npm and Composer audits on each release and periodically after publication. Retest before dependency/runtime upgrades; do not blindly run update commands on the live server. Plan a reviewed PHP runtime upgrade using the supported dependency matrix. Keep the real host's packages, certificate automation, and database patched. Review Admin access, registration policy, backups, storage permissions, cron scheduling, SMTP authentication, and the unchecked manual acceptance checklist before each exam period.

Repository source: docs/OPERATIONS.md / Routine checks

---

# Page 79: Conclusion and maintainer handover

The implemented system connects controlled authoring to server-timed delivery and reproducible assessment results. Live verification demonstrated login for both roles, autosave, recovered acknowledged answers, pending-save submission, automatic timeout and matching Admin grading. The latest UI release also addresses mobile table overflow and preserves light/dark navigation behavior. Handover should focus on operating the existing system responsibly: keep dependencies reviewed, protect private credentials, monitor workers and establish a tested production restore before institutional reliance.

The main engineering result is a durable attempt contract. The Student interface can become more polished, the question bank can grow and the hosting arrangement can change, but acknowledged answers, original deadlines and recorded grading rules must remain stable. Future maintainers should keep regression vectors for negative marking, exact pass boundaries, stale saves and finalization races alongside any new feature.

For academic submission, this report provides the problem analysis, design, implementation explanation and observed validation. It intentionally leaves institution-specific certification and authorship declarations to the actual submitter. For operations, it is a handover baseline: check the current repository and dated acceptance notes before deploying, and complete the listed remaining acceptance work before relying on the portal for institutional assessment.

Handover check | Required owner action

Assessment preparation | Review content, keys and publication window

Before each exam period | Check readiness, quotas, workers and user access

Recovery readiness | Verify encrypted backup and isolated restore

Release discipline | Audit, test, deploy outside active exams and smoke check

Incident response | Revoke sessions, retain audit evidence and investigate

---

# Page 80: References and source map

The repository is the primary source for this as-built report. Database claims come from database/schema.sql; route names come from backend/routes/api.php; timer and grading rules come from the corresponding services; UI behavior comes from the attempt coordinator and page components. Acceptance statements link to dated reports. Official technology documentation is listed as background reading rather than evidence that this particular deployment passed a test.

Source repository: https://github.com/Bebin-Tech/Online-Examination-System

Live frontend: https://online-examination-system-black-gamma.vercel.app

API readiness: https://commerce-exam-api-production.up.railway.app/api/v1/health

Implementation: database/schema.sql; backend/routes/api.php; backend/src/Services/AttemptService.php; GradingService.php; AttemptTimer.php; frontend/src/utils/attemptSession.js.

Evidence: docs/LIVE-RETEST-2026-12-05.md; docs/UI-THEME-LAYOUT-ACCEPTANCE-2026-12-05.md; docs/BREVO-EMAIL.md; testing/TEST-MATRIX.md.

Operations: docs/DEPLOYMENT.md; docs/VERCEL.md; docs/RAILWAY.md; docs/OPERATIONS.md.

Background: React https://react.dev/; Vite https://vite.dev/guide/; React Router https://reactrouter.com/; Tailwind https://tailwindcss.com/docs/; PHP https://www.php.net/manual/en/; MySQL https://dev.mysql.com/doc/refman/8.0/en/; Brevo https://developers.brevo.com/; Vercel https://vercel.com/docs; Railway https://docs.railway.com/.

Rebuild: docs/report/pages.txt is the reviewed editorial plan. Run docs/report/build_report.py with ReportLab and pypdf; render the resulting PDF with Poppler and inspect every page before delivery.