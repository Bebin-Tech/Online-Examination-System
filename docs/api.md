# API documentation

## Phase 6: examination activity

Student bearer authentication and attempt ownership are required for both endpoints. No answer keys are returned.

### GET /attempts/{id}/integrity

Returns 200 with `data` containing `attempt_id`, `counts` (all five event types), `total_events`, `warning_count` (tab-hidden plus fullscreen-exit counts), and `event_limit` (2000). No query parameters are accepted. Finalized attempts can still be inspected by their owner.

### POST /attempts/{id}/events

Send JSON with 1–25 distinct event IDs. IDs must be lowercase UUID v4 values. Supported types are `tab_hidden`, `fullscreen_exit`, `copy_blocked` (also used for cut), `paste_blocked`, and `context_menu_blocked`.

```json
{"events":[{"client_event_id":"38ab1f53-ead9-49b6-8e30-a0bfb205aa9d","event_type":"tab_hidden"}]}
```

Success is 200 in the standard envelope, with the same summary fields as GET plus `accepted_event_ids`. Replaying the same IDs and types is idempotent. Counts and receipt timestamps come from the server; client timestamps, clipboard content, and extra fields are rejected. Events never alter grading.

401: missing/invalid authentication. 403: wrong role/inactive account. 404: missing/non-owned attempt. 409: finalized attempt with new events, conflicting event-ID type, or 2000-row cap. 422: malformed/duplicate IDs, unknown types/fields, or invalid batch size. 429: more than 60 event requests per Student per minute, with Retry-After (existing ingress throttles also apply). Batches are atomic. Identical replay remains accepted after submission; new late events are rejected after normal server finalization/grace rules. Admins see aggregate counts only through finalized `/admin/results/{id}` reviews.

## Delivery status and conventions

Phase 2 implements health, authentication/profile, Student exam/attempt/result routes, and Admin management/reporting. Student and Admin contracts follow the authentication examples below. Browser anti-cheat event handling remains Phase 6 work.

Development base URL: `http://127.0.0.1:8000/api/v1`. XAMPP example: `http://exam-api.local/api/v1`. All request bodies are UTF-8 JSON objects with Content-Type: application/json. Responses use the same envelope:

```json
{
  "success": true,
  "data": null,
  "message": "Request completed.",
  "errors": null
}
```

Every response includes a server-generated X-Request-ID header. All API responses are no-store. Client-supplied role, token version, activation, or password-hash fields are rejected outside their explicit Admin endpoints. New/change/reset passwords require at least 12 characters, at most 72 bytes, and no null byte; passwords are not trimmed. Legacy valid login credentials remain accepted. Email is trimmed/lowercased and must be valid. Names are trimmed, 2–120 characters, and cannot contain controls.

Common errors: 400 malformed/non-object JSON or unsupported method override; 401 missing/invalid/expired token or invalid login; 403 denied origin/inactive account/disabled registration/insecure production request; 404 unknown route; 405 wrong method with Allow; 409 duplicate account; 413 body too large; 414 URI too long; 415 incorrect content type; 422 validation; 429 throttling with Retry-After; 500 unexpected sanitized error; 503 configuration/database connection unavailable. A denied CORS origin does not receive Access-Control-Allow-Origin. Request-level throttles run before body validation, so an exhausted bucket can return 429 even for malformed input.

## GET /health

No authentication. Checks database connectivity. Success 200:

```json
{
  "success": true,
  "data": {"status": "ready", "server_now": "2026-12-03T12:00:00Z"},
  "message": "Request completed.",
  "errors": null
}
```

Database unavailable: 503 with data.status=unavailable and no connection details. The timestamp above is illustrative; the server returns its current UTC clock.

## POST /auth/register

No authentication. Request:

```json
{
  "name": "Asha Mehta",
  "email": "asha@example.test",
  "password": "Commerce-Learning!2026",
  "password_confirmation": "Commerce-Learning!2026"
}
```

Example-only password; choose your own credentials. Success 201:

```json
{
  "success": true,
  "data": {
    "user": {
      "id": 1,
      "name": "Asha Mehta",
      "email": "asha@example.test",
      "role": "student",
      "is_active": true,
      "created_at": "2026-12-03T12:00:00.000000Z"
    }
  },
  "message": "Account created. Please log in.",
  "errors": null
}
```

This endpoint does not automatically log in. Duplicate normalized email returns 409. Including `role` returns 422. Public registration can be disabled through configuration.

## POST /auth/login

No authentication. Request:

```json
{"email":"asha@example.test","password":"Commerce-Learning!2026"}
```

Success 200 returns data with access_token (signed JWT string), token_type=Bearer, expires_in (seconds), expires_at (UTC), and user (the public profile above). Each token is generated by the server; no canned token is supplied in this document. Invalid credentials, unknown accounts, and inactive accounts return the same 401 body:

```json
{"success":false,"data":null,"message":"Invalid email or password.","errors":null}
```

Account and IP lockouts return 429, not another password check, with Retry-After in seconds. Successful login clears the account bucket but not the IP bucket.

Use the returned token as the value after `Bearer ` in the Authorization header for authenticated requests. Do not put it in a query string or URL. No authentication cookie is set.

## GET /auth/me

Bearer authentication required. Success 200 returns data.user containing only id, name, email, role, is_active, and created_at. Password hashes and token versions are never returned.

## PATCH /auth/me

Bearer authentication required. Request:

```json
{"name":"Asha Shah"}
```

Success 200 returns data.user with the updated profile and message `Profile updated.` Email/role changes are not accepted. The existing bearer token remains valid.

## POST /auth/change-password

Bearer authentication required. Request:

```json
{
  "current_password":"Commerce-Learning!2026",
  "password":"New-Commerce-Pass!2026",
  "password_confirmation":"New-Commerce-Pass!2026"
}
```

Success 200 returns a replacement access_token, token_type, expires_in, expires_at, and user, with message `Password changed. Other sessions have been revoked.` Replace the current frontend token immediately. All previously issued tokens and outstanding reset links stop working. Wrong current password returns 422 with errors.current_password. This action is rate limited per user.

## POST /auth/forgot-password

No authentication. Request:

```json
{"email":"asha@example.test"}
```

For syntactically valid input, returns the same 202 whether the account is active, absent, inactive, or mail delivery fails:

```json
{"success":true,"data":null,"message":"If an active account exists, password reset instructions will be sent.","errors":null}
```

Input validation still returns 422, and request throttles return 429 by account/IP bucket. Known active accounts receive a short-lived reset link with the token in the URL fragment; tokens are never returned by the API. RESET_DELIVERY=auto delivers immediately in local/testing and queues encrypted fixed-size jobs in production (including no-ops for absent/inactive accounts). Production requires the CLI dispatch worker plus SMTP; delivery no longer runs inside the HTTP request. Development .eml files are under the configured private storage mail/ directory, default backend/storage/mail. Re-requesting invalidates the previous unused link. Bodies/statuses are uniform; small database/scheduling timing differences are not claimed absent.

## POST /auth/reset-password

No bearer authentication. JSON fields: token (the full 64-character lowercase hex value from the emailed fragment), password, and password_confirmation. Send the token in the body, not a query parameter. A usable request must contain the newly issued token, so obtain it through the email workflow rather than copying a fixed example.

Success 200:

```json
{"success":true,"data":null,"message":"Password reset. Please log in with your new password.","errors":null}
```

Malformed, unknown, expired, inactive-account, and already-used tokens return 422:

```json
{"success":false,"data":null,"message":"Reset token is invalid or expired.","errors":{"token":["Request a new password reset."]}}
```

Missing/non-string token is also 422 with a required-field message. A successful reset consumes all outstanding links and revokes prior JWTs; it does not issue a new session. The client must log in again.

## Validation example

```json
{"success":false,"data":null,"message":"Validation failed.","errors":{"email":["Enter a valid email address of at most 254 bytes."]}}
```

Errors are field-to-message-array mappings. Validation reports the first failing group to keep the contract simple; clients must not assume every invalid field is returned together.

## Try the current API from PowerShell

Run the API first. This interactive example avoids putting a password into command history. It registers a Student, logs in, reads the profile, and clears its in-memory variables. Use a new email for registration. It does not send any mail.

```powershell
$apiBase = 'http://127.0.0.1:8000/api/v1'
$studentEmail = Read-Host 'New Student email'
$studentName = Read-Host 'Student name'
$studentSecurePassword = Read-Host 'Password (12+ characters, at most 72 bytes)' -AsSecureString
$studentPasswordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($studentSecurePassword)
try {
    $studentPassword = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($studentPasswordPointer)
    $registrationBody = @{name=$studentName;email=$studentEmail;password=$studentPassword;password_confirmation=$studentPassword} | ConvertTo-Json
    Invoke-RestMethod -Method Post -Uri "$apiBase/auth/register" -ContentType 'application/json' -Body $registrationBody
    $loginBody = @{email=$studentEmail;password=$studentPassword} | ConvertTo-Json
    $loginResponse = Invoke-RestMethod -Method Post -Uri "$apiBase/auth/login" -ContentType 'application/json' -Body $loginBody
    $apiHeaders = @{Authorization=('Bearer ' + $loginResponse.data.access_token)}
    Invoke-RestMethod -Method Get -Uri "$apiBase/auth/me" -Headers $apiHeaders
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($studentPasswordPointer)
    $studentSecurePassword.Dispose()
    Remove-Variable studentPassword,registrationBody,loginBody,loginResponse,apiHeaders -ErrorAction SilentlyContinue
}
```

## Runtime references

Dependency usage follows the maintained [JWT library](https://github.com/firebase/php-jwt), [phpdotenv](https://github.com/vlucas/phpdotenv), [PHPMailer](https://github.com/PHPMailer/PHPMailer), and [Dompdf](https://github.com/dompdf/dompdf) documentation. The committed Composer lockfile records the versions actually installed for this delivery.

## Student API: shared rules

All routes below require a Bearer token whose current account role is student. An authenticated Admin receives 403. Missing/foreign attempts return 404 on resume/save/submit/result; account ownership is never taken from the request body. IDs are positive integers.

Dates are ISO 8601 UTC strings. Scores/percentages are two-place decimal strings; counts/revisions are integers; flags are JSON booleans. Start/resume/answer/result timing includes server_now, started_at, deadline_at, answer_grace_seconds, answer_revision, status, and submitted_at. The database clock is authoritative. All endpoints retain the standard success/data/message/errors envelope described above.

### GET /exams

Allowed query parameters:

| Parameter | Values / default |
| --- | --- |
| page | 1–10000, default 1 |
| per_page | 1–100, default 20 |
| subject | Exact Accountancy, Economics, Business Studies, Taxation, Auditing, or Banking |
| search | Up to 100 characters, literal case-insensitive title search; percent/underscore are escaped |
| availability | available, upcoming, in_progress, expired, exhausted |

Example: `/exams?subject=Banking&availability=upcoming&per_page=10&page=1`. Query arrays, unknown parameters, and unsupported values return 422.

Success 200 data contains items, pagination, server_now, and expirations_pending. Pagination is `{page,per_page,total,total_pages}`. Each item includes id, title, description, instructions, duration_minutes, pass_percentage, starts_at, ends_at, attempt_limit, marks_per_question, negative_marking_enabled, negative_marks, shuffle_questions, shuffle_options, question_count, max_score, attempts_used, completed_attempts, active_attempt_id, availability, attempts_remaining, can_start, and can_resume.

Only published, active, unarchived exams appear. Subject filtering examines active questions. No question prompts/options/correct answers/explanations are included. Counts/maximum marks reflect the current live exam; started attempts retain their own snapshot. Eligibility is advisory until the transactional start recheck. In-progress state takes priority; otherwise schedule precedes the exhausted/available decision. A previously completed exam with attempts remaining can be available again. completed_attempts exposes completion independently of availability.

### GET /exams/{id}

No query parameters. Success 200 data is `{exam,server_now,expirations_pending}` with the catalog item described above. Invisible/missing exams return 404. Students may see metadata for upcoming exams but cannot start them. An existing archived exam attempt remains reachable through its owned attempt endpoint even though the exam detail route is hidden.

### POST /exams/{id}/start

Send `{}` with application/json, or no body. Client timer/order/marking fields are rejected. A new attempt returns 201; an existing active attempt returns 200 with its saved answers/order. Data contains attempt and session.

- attempt: id, exam (snapshotted id/title/description/instructions/duration_minutes/pass_percentage), attempt_number, max_score, questions, and the common timing fields.
- questions: ordered array containing id, subject, difficulty, prompt, marks, negative_marks, ordered options of `{id,text}`, selected_option_id (null initially), and marked_for_review.
- session: access_token, token_type, expires_in, expires_at. Replace the login token with this session to cover a long exam. The policy is remaining time + saved grace + 15 minutes or normal JWT lifetime, whichever is longer, capped at 12 hours.

The exam must have 1–500 valid active questions, four options/one correct choice per question, and valid effective marking settings. The schedule is `starts_at <= now < ends_at`; the deadline is `min(start + duration, ends_at)`. Snapshot/private grading keys never appear in the response. Both submitted and expired attempts count toward the total attempt limit. A valid existing active attempt is resumed even if its exam was later deactivated/archived; no new attempt can start in that state.

Responses: 409 outside schedule, exhausted limit, incomplete questions, or invalid effective marking; 404 missing/unavailable exam; 429 start limit (60 calls per Student per minute). Concurrent duplicate starts return one stored attempt rather than creating another.

### GET /attempts/{id}

No query parameters. Success 200 data is `{attempt}` with the same safe attempt structure as start, including every saved answer, review flag, revision, and immutable question/option order. This endpoint synchronizes time and supports refresh/resume. It never exposes grading keys, including when an attempt is already terminal. Use the result route for answer review.

If the saved deadline plus grace has passed, the attempt is finalized first and returned with expired status. It cannot subsequently accept answers. A missing/foreign attempt returns 404.

### PUT /attempts/{id}/answer

Example request using IDs from the returned snapshot:

```json
{
  "revision": 1,
  "answers": [
    {"question_id": 1, "selected_option_id": 2, "marked_for_review": false},
    {"question_id": 2, "selected_option_id": null, "marked_for_review": true}
  ]
}
```

These IDs illustrate the seed content; use the actual returned question/option IDs rather than array positions or option letters. Send 1–100 answer objects per batch. All three per-question fields are required. null clears the answer; the review flag does not affect marks. Revisions are positive unsigned 32-bit integers.

Success 200 data includes id, saved=true, and common timing fields. The accepted new revision is the previous server revision + 1. Matching current-revision retries with identical saved values succeed without a second increment; stale/gapped revisions and conflicting current-revision content return 409 with a revision message. Invalid question/option membership, duplicate question IDs, nonboolean review flags, or grading fields return 422 and make no partial save.

Serialize autosaves and navigation saves. Split more than 100 changed questions into consecutive revisions. On 409, reload the attempt and reconcile; never overwrite another tab's saved answers blindly. On transport failure, retry the same batch/revision or reload to determine whether it committed. A later client revision is not evidence that earlier saves succeeded.

The server checks time after taking the attempt lock. Answers are accepted through deadline + snapshotted grace, inclusively; later saves return 409 and persist timeout finalization. The advertised UI countdown still ends at deadline. Rate limit: 120 save requests per Student per minute; 429 includes Retry-After.

### POST /attempts/{id}/submit

Send `{}` or no body. Inline answers, client scores, or timer fields are rejected with 422. Flush/await outstanding saves first. The server grades only committed answers, with no dependency on browser calculations.

Success 200 data contains the result shape documented below. Before deadline the terminal status is submitted; at/after deadline it is expired. Explicit submission finalizes immediately, even during transport grace. Repeated/concurrent submission returns the same persisted grade and submitted_at; server_now changes naturally. A late or terminal attempt can still be submitted to retrieve its existing result. Further saves return 409.

### GET /attempts/{id}/result

No query parameters. Success 200 data fields:

| Field | Meaning |
| --- | --- |
| id / exam / attempt_number | Owned attempt identity and snapshotted exam metadata |
| status / timing fields | Terminal submitted or expired status and server/start/deadline/submission timestamps |
| score / raw_score / max_score | Floored total, signed pre-floor total, and available marks |
| percentage / passed | Two-place display percentage and exact-ratio pass decision |
| correct / wrong / unanswered | Question outcome counts |
| subjects | subject, score, max_score, percentage, correct, wrong, unanswered, question_count per subject |
| review | Each question's question_id, selected_option_id, is_correct, awarded_marks, state, prompt, subject, difficulty, options, correct_option_id, explanation, marks, negative_marks |

An active pre-expiry attempt returns 409; correct answers cannot be obtained early. Past-grace access finalizes the attempt first. All review content comes from the original snapshot, not later edited/deleted live options. Unanswered questions have is_correct=false, state=unanswered, and awarded_marks=0.00.

Correct answers earn effective marks. Wrong answers deduct effective penalties; unanswered items score zero. Negative marking disabled at the exam forces zero penalties. The final total is floored at zero. Subject scores stay signed and sum to raw_score; subject display percentages are floored at zero. Pass/fail uses the unrounded ratio against the original inclusive pass threshold, independently of display rounding.

### GET /my-results

Allowed filters: page, per_page (same bounds/defaults as catalog), exam_id (positive integer up to 999999999), subject (same six values), and passed (`true`, `false`, `1`, `0`). Example: `/my-results?subject=Accountancy&passed=true&per_page=20`.

Success 200 data contains items, pagination, server_now, and expirations_pending. Items contain id, exam_id, exam_title, attempt_number, status, started_at, deadline_at, submitted_at, score, max_score, percentage, and passed. Results sort by submitted_at descending, then ID descending. Only the current Student's terminal attempts appear. The returned title and subject filtering use snapshot content so later authoring changes do not rewrite history. No full review/private snapshot is included in this listing.

### GET /my-stats

No query parameters. Success 200 data contains completed_attempts, passed_attempts, failed_attempts, exams_taken (distinct exam IDs), average_percentage (unweighted mean of completed attempts' stored two-place percentages), best_percentage, pass_rate, server_now, and expirations_pending. Both submitted and expired terminal attempts are included. With no terminal attempts the average, best percentage, and pass rate are null; all counts are zero.

### Lazy finalization and operational command

Catalog/history/stats reads each finalize up to 100 of the Student's past-grace attempts; expirations_pending=true signals that more remain. Fetch again or run the scheduler to drain a large backlog. Specific attempt access always handles that owned attempt directly.

The optional CLI command `php bin/finalize-expired-attempts.php 100` finalizes unattended attempts in bounded batches; it is not a public route and is safe to race with a Student submission. submitted_at is the actual finalization time; deadline_at remains the advertised end time. Expiry audits use a system actor. Timing correctness does not depend on cron running, but timely aggregate reporting benefits from it.

See [PHASE-2-PART-2.md](PHASE-2-PART-2.md) for transaction/locking details, frontend save protocol, and executable verification commands. The Admin contract follows; browser anti-cheat events remain Phase 6 work.

## Admin API: common rules

All Admin endpoints require an active current Admin Bearer session. Students receive 403 before handlers inspect mutation/upload bodies. Mutations recheck/lock the Admin inside their database transaction and audit successful changes atomically. Unknown/mass-assigned fields are rejected with 422.

List pagination defaults to page=1/per_page=20, capped at page=10000/per_page=100. Query arrays, unknown filter names, and invalid values return 422. Names/content are plain text; render them as text in browser clients. The backend never accepts authored HTML as executable content.

### GET /admin/exams

Filters: page, per_page, search (literal title search up to 100 characters), status (draft/published/archived), is_active (true/false/1/0). Returns data.items and data.pagination. Items contain all exam settings, author ID, UTC created/updated timestamps, and flags. Soft-deleted exams are omitted; archived status without deletion can still be listed.

### POST /admin/exams

Example request:

```json
{
  "title":"Commerce Practice Assessment",
  "description":"Accounting and banking practice.",
  "instructions":"Choose one answer for each question.",
  "starts_at":"2026-12-04T09:00:00+05:30",
  "ends_at":"2026-12-31T18:00:00+05:30",
  "duration_minutes":30,
  "pass_percentage":"40.00",
  "marks_per_question":"2.00",
  "negative_marking_enabled":true,
  "negative_marks":"0.50",
  "attempt_limit":2,
  "shuffle_questions":true,
  "shuffle_options":true,
  "is_active":true,
  "status":"draft"
}
```

Success 201 returns `{exam}` under data, including its generated ID and created_by from the authenticated Admin. Defaults: description/instructions empty, 30 minutes, 40.00% pass, +2.00 marks, negative marking disabled/0.00 penalty, attempt limit 1, shuffles true, active true, status draft. Title/opening/closing timestamps are required. Create a draft, add questions, then publish; creating a published empty exam returns 409 and rolls back.

Bounds: title 200 characters, description 4000, instructions 8000, duration 1–480 minutes, pass percentage 0–100, marks 0.01–99999.99, penalty 0–marks, attempt limit 1–65535. Monetary/percentage fields accept decimal strings (or whole JSON integers), with at most two decimals; floating-point JSON values are rejected. Flags must be booleans. Timestamps require an explicit offset or Z and a real calendar date. Schedule close must be later than open. A disabled penalty must be 0.00.

### GET /admin/exams/{id}

Success 200 data is `{exam}`. Missing/soft-deleted exams return 404. No query parameters.

### PUT /admin/exams/{id}

Accepts the same editable fields as create. Omitted fields preserve current values. Example publication request:

```json
{"status":"published"}
```

Success 200 returns `{exam}`. Publication requires 1–500 complete active questions with valid effective grading settings. Invalid cross-question penalties return 422; incomplete publication or question-count failures return 409. The entire update rolls back on validation failure. Setting status=archived also deactivates the exam; soft-deleted exams cannot be edited through this route. Existing attempt settings/content/deadlines are unchanged.

### DELETE /admin/exams/{id}

No body or `{}`. Success 200 returns the archived `{exam}`. It sets is_active=false, status=archived, and deleted_at; it does not remove assessment history. A repeat returns 200 without another archive audit. A genuinely missing exam returns 404.

### GET /admin/questions

Filters: page, per_page, exam_id, subject (the six supported values), difficulty (easy/medium/hard), search (literal prompt search). Returns items/pagination. Each item is a complete Admin question, including live options and correct flags. Soft-deleted questions and questions in soft-deleted exams are omitted; inactive questions remain visible for management.

### POST /admin/questions

Example request; replace exam_id with the ID returned by exam creation:

```json
{
  "exam_id":42,
  "subject":"Accountancy",
  "difficulty":"medium",
  "prompt":"Assets are INR 180,000 and liabilities are INR 65,000. What is capital?",
  "explanation":"Capital = assets - liabilities = INR 115,000.",
  "marks_override":null,
  "negative_marks_override":null,
  "is_active":true,
  "options":[
    {"text":"INR 115,000","is_correct":true},
    {"text":"INR 245,000","is_correct":false},
    {"text":"INR 65,000","is_correct":false},
    {"text":"INR 180,000","is_correct":false}
  ]
}
```

Success 201 data is `{question}`. Each returned option includes its live id, text, position, and boolean is_correct. Question data includes id, exam_id, subject, difficulty, prompt, explanation, overrides, position, is_active, deleted_at, created_at, updated_at, and options.

Exactly four distinct nonempty option texts and one correct flag are required. Prompt/explanation are bounded to 10000 characters; explanation may be empty. Options are bounded to 1000 characters. Null overrides inherit exam defaults; effective penalties cannot exceed marks. Difficulty defaults to medium, is_active to true. Optional position is 1–65535; omission appends after the current maximum (including deleted rows). Duplicate question positions are resolved deterministically by ID, not treated as an option position. Options themselves always receive unique positions 1–4.

### GET /admin/questions/{id}

Returns data.question with the full Admin question shape. Missing/deleted questions return 404. No query parameters.

### PUT /admin/questions/{id}

Accepts partial updates of the question create fields. A supplied exam_id must equal the existing parent; moving questions is not supported. Omitted options preserve their IDs; supplying options replaces the whole set and allocates new live IDs. No option IDs or client-generated correct option IDs are accepted in the request. Existing attempt snapshots and selected old IDs continue to work.

Success 200 returns `{question}`. Invalid fields return 422. Violating a published exam's complete question set/cap returns 409 and rolls back.

### DELETE /admin/questions/{id}

No body or `{}`. Success 200 data is `{id,deleted:true}`. The question is deactivated/soft-deleted, retaining history. Removing the last active question of a published exam returns 409 and rolls back; first switch that exam to draft if needed. Retries are idempotent while the parent exam remains accessible.

### POST /admin/questions/import-csv

Content-Type: multipart/form-data, with fields:

| Field | Meaning |
| --- | --- |
| exam_id | Positive ID of an existing nondeleted exam |
| mode | preview (default) or commit |
| file | One UTF-8 CSV upload, at most 2 MiB |

Use [../backend/resources/questions-template.csv](../backend/resources/questions-template.csv). The exact eleven-column header is:

```csv
subject,difficulty,question,option_a,option_b,option_c,option_d,correct_option,explanation,marks,negative_marks
```

Up to 500 nonblank question rows. Quoted commas/doubled quotes/newlines and a UTF-8 BOM are supported. Malformed CSV, UTF-8/null-byte issues, missing/extra headers, unsupported correct option letters, and invalid field values are rejected. Empty marks/negative_marks inherit current exam defaults.

Preview success 200 data: `{valid:true,row_count,rows,errors:[]}`. rows contains logical CSV record number (header is record 1) and normalized question content with boolean flags; final positions/IDs are assigned on commit. No questions are inserted by preview. Invalid rows return 422 with `data={valid:false,row_count,rows}` for the valid preview records and field errors like:

```json
{
  "success":false,
  "data":{"valid":false,"row_count":1,"rows":[]},
  "message":"CSV validation failed. Nothing was imported.",
  "errors":{"rows":[{"row":2,"errors":{"subject":["Choose one of the six Commerce subjects."]}}]}
}
```

Commit requires reuploading the file with mode=commit; it reparses/revalidates and locks/rechecks current exam settings. Success 201 data contains exam_id, imported count, question_ids. If any row or final exam-cap/publication check fails, no rows/options/audit commit. Duplicate valid commits intentionally import another batch; use the preview/confirmation flow in the UI to prevent accidental repeats. Raw uploads are not retained. Limits return 413 for size and 422 for CSV syntax/row validation; exceeding the exam's active-question cap returns 409.

### GET /admin/results

Allowed filters:

| Parameter | Values |
| --- | --- |
| exam_id / student_id | Positive integer, at most 999999999 |
| subject | Supported subject, matched against immutable questions |
| passed | true/false/1/0 |
| search | Up to 100 characters; matches current Student name/email or historical exam title |
| date_from / date_to | YYYY-MM-DD UTC day, or ISO timestamp with explicit timezone |
| sort | submitted_at (default), score, percentage, student_name, exam_title |
| direction | desc (default) or asc |
| page / per_page | Standard bounded pagination |

Example: `/admin/results?subject=Accountancy&passed=true&sort=percentage&direction=desc&per_page=20`.

Date-only end includes the whole UTC day. Timestamp endpoints are inclusive; reversed ranges return 422. All sorting has an attempt-ID tie breaker. Results contain terminal submitted/expired attempts only.

Success 200 data: items, pagination, server_now, expirations_pending. Each item contains id, student_id, student_name, student_email, exam_id, exam_title, attempt_number, status, started_at, deadline_at, submitted_at, score, max_score, percentage, passed. No password fields/private snapshot are included. Archived exams remain reportable.

### GET /admin/results/{id}

No query parameters. Success 200 returns the same detailed final result structure as the Student result endpoint, plus student `{id,name,email}` and integrity_events `[{event_type,count}]`. The latter is empty until the anti-cheat workflow records events in Phase 6. Missing attempts return 404; an active nonexpired attempt returns 409. A past-grace attempt is finalized before review. Old question/option content remains reviewable after live authoring/deletion.

### GET /admin/results/export

Accepts the same filters/sorting as the results table, plus format=csv (default) or pdf; page/per_page are rejected. It exports all matching rows within the format cap rather than only the displayed table page. Cap: 5000 CSV rows or 200 PDF rows. Exceeding it returns JSON 422 asking for narrower filters; there is no silent truncation.

Success 200 is a file response with Content-Type text/csv; charset=utf-8 or application/pdf and Content-Disposition attachment. X-Request-ID/no-store headers remain. CSV uses UTF-8 BOM, CRLF records, safe quoting, and formula-safe text. PDF is an escaped A4 landscape report with repeated table headings and page numbers. Errors remain the standard JSON envelope, so blob-download clients must inspect error content type before presenting a download.

CSV columns: Attempt ID, Student, Email, Exam, Attempt number, Status, Score, Maximum marks, Percentage, Passed, Submitted at (UTC). PDF includes the same core reporting data in a readable table; current filters and generation time are labeled. Empty matching sets still produce a valid header/empty-state file. Successful exports are audited by format/count/filter summary.

### GET /admin/students

Filters: page, per_page, search (name/email), is_active (true/false/1/0). Success 200 data has items/pagination. Items are public Student profiles only; Admin accounts, password hashes, and token versions are excluded.

### PATCH /admin/students/{id}

Example:

```json
{"is_active":false,"reason":"Enrollment needs verification."}
```

is_active must be a boolean; reason is required plain text up to 500 characters. Success 200 returns `{user}` with the public updated profile. A real state transition increments token_version. Deactivation consumes outstanding reset links and revokes access tokens. Reactivation requires a new login; it cannot revive old tokens. An identical-state retry adds no transition audit/version increment. Missing Students and Admin targets return 404. Role/password/email fields cannot be assigned through this endpoint.

### GET /admin/stats

Optional filters: exam_id, date_from, date_to. Date semantics match results. Success 200 data:

- completed_attempts, passed_attempts, failed_attempts, participating_students.
- average_score and average_percentage: unweighted means over matching terminal attempts, including repeat attempts. Empty averages are null.
- pass_rate: passed/total as a two-place percentage, null for no attempts.
- attempts_per_exam: up to the 100 busiest matching exams with exam_id, representative stored exam_title, attempts, average_percentage, passed_attempts, pass_rate.
- top_performers: ten Students ordered by mean percentage, then best percentage, then Student ID; each has student_id, student_name, attempts, average_percentage, best_percentage.
- server_now and expirations_pending.

Reports/stats lazily finalize up to 100 globally expired attempts per call; run the CLI scheduler or fetch again to drain a larger pending backlog. This does not extend any answer window.

### GET /admin/audit-logs

Filters: page, per_page, actor_id. Success 200 data is items/pagination. Rows contain id, actor_id (null for system actions), action, entity_type, entity_id, sanitized metadata, request_id, and UTC created_at. Auth security events and Admin mutations are visible here. No password/JWT/reset-token values or full grading snapshots are logged.

### Admin request limits and completion

Write requests share 120 calls per Admin per minute; CSV uploads additionally allow 20 per 15 minutes and exports 10 per 15 minutes. All routed requests also have the Phase 3 ingress policy: default 1200 per resolved IP/minute and a separate 60 per IP/minute on /auth/ routes, before body parsing. Only GET readiness and accepted preflights are exempt from those two new counters. Throttling returns 429 with Retry-After. Production requires HTTPS (direct TLS or an explicitly trusted terminator), exact HTTPS CORS origins, and a generated signing key. Real-host verification remains Phase 8 work.

The backend/Admin record is in [PHASE-2-PART-3.md](PHASE-2-PART-3.md). Current security configuration, CSRF explanation, proxy/HTTPS policy, encrypted reset queue, maintenance commands, and checks are in [PHASE-3-SECURITY.md](PHASE-3-SECURITY.md). The complete regression command is `python backend/tests/run_auth_smoke.py --with-security`. Production installation and host acceptance are documented in [DEPLOYMENT.md](DEPLOYMENT.md).

### Current-plan recovery mode

With MAIL_TRANSPORT=manual, POST /auth/forgot-password still returns uniform HTTP 202 for known and unknown accounts, with data {"delivery":"administrator"} and instructions to contact the exam administrator. It sends no email and exposes no reset token. After identity verification, an authorized private operator issues a single-use link through backend/bin/issue-reset-link.php --identity-verified. POST /auth/reset-password retains the same token, expiry, session-revocation and one-use rules. MAIL_TRANSPORT=resend optionally sends queued resets through a fixed HTTPS provider endpoint; SMTP remains an alternative for hosts that support it.
