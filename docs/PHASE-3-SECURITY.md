# Phase 3: security review and hardening

## Scope and trust boundaries

This phase reviews/hardens the existing PHP API. No frontend screens, deployment, or browser anti-cheat implementation is included. Student/Admin authorization, assessment snapshots, grading, CSV/PDF generation, and the original schema remain in place. There is no database migration or new Composer dependency.

Trust boundaries: browser -> HTTPS listener/reverse proxy -> public/index.php -> authentication/domain services -> MySQL and private local storage. Browser IDs, timing, grades, roles, headers, filenames, and reset tokens are untrusted. The server's environment, signing key, local filesystem owner, and explicitly configured proxy are administrative trust inputs.

## Review findings and changes

| Finding | Resolution |
| --- | --- |
| Malformed login JSON could fail before the login-specific throttle | An auth ingress limiter now runs before routing/body validation, alongside a general API request limiter |
| Production could accept plain HTTP and forwarded headers had no explicit deployment policy | Production rejects insecure requests; direct TLS or a configured trusted TLS terminator is required |
| Synchronous SMTP made reset responses depend on recipient/delivery behavior | Production queues encrypted fixed-size jobs for known and absent accounts; SMTP runs in a separate CLI worker |
| Invalid security configuration could be discovered only during a request | Limits, issuer/audience, origins, trusted ranges, delivery mode, storage path, and production signing-key shape are validated at startup |
| JWT input/claim validation could be stricter | Bound token size/format, numeric version bounds, issue/not-before consistency, pinned algorithm and existing issuer/audience/time/role/account checks |
| Errors before application startup lacked the full basic header set | Baseline no-store/nosniff/frame/referrer/CSP headers now cover bootstrap failures |
| Invalid requests were not centrally logged | Rejected 401/403/413/429 requests record generated request IDs, status, and HMAC client identifier without raw credentials or URLs |
| Diagnostic logs had no size boundary | Locked rotation keeps a current log and one previous 5 MiB file; logging failure does not replace the API response |
| Rate/reset state could accumulate indefinitely | A bounded CLI command prunes old unblocked rate buckets and long-expired reset records |
| Multibyte text could satisfy a byte-only minimum with too few characters | New/change/reset/Admin-bootstrap passwords require at least 12 characters and still at most 72 bytes for bcrypt |
| Test mail/log/queue activity could touch normal development storage | Every integration run now uses a private ignored storage root under its disposable runtime directory |
| Filesystem permission prechecks were unreliable on Windows/OneDrive | Private paths reject symlinks and check actual creation/write operations; POSIX modes are applied, without relying on directory is_writable() |

## Controls verified or preserved

### SQL injection, validation, and output

PDO uses native prepared statements; request values are bound. Dynamic table/column names originate from internal normalizers, and sort/filter identifiers are allowlisted. Searches escape LIKE wildcard characters. No eval/unserialize or request-built shell command is used in request handling. The Admin CLI's fixed terminal-control command accepts only a validated terminal-mode string.

JSON bodies are size/depth bounded and must be objects. Multipart CSV has independent size/row limits and strict parsing. Field types and allowed keys are checked before mutations; create/update endpoints cannot set their own role/author/token version/grade. The API stores authored/profile content as plain text. JSON now hex-escapes HTML-sensitive characters, with application/json and nosniff; clients still must render values as text. The PDF template context-escapes values; CSV neutralizes leading formula characters. These encoding layers do not replace React's later text rendering.

### Passwords and JWTs

Passwords use PHP cost-12 bcrypt, password_verify, and rehash checks. Null bytes and input beyond bcrypt's byte boundary are rejected. Registration/password-change/reset validate the new character minimum; login continues to accept legacy valid credentials rather than silently changing an existing password policy.

JWT verification pins HS256, validates signature and required claims, bounds tokens to 2048 bytes and 12 hours, and reloads current activation/role/token version. Subject, role, jti, issue/not-before/expiry, and token-version types/ranges are checked. Scheme casing such as `bearer` is supported; multiple tokens/malformed tokens fail. Changing/resetting a password and real activation changes revoke prior tokens through versioning. A role change also fails the authoritative-role comparison.

Production requires the signing key to be 64 hexadecimal characters with a low-variety-value rejection. This is a format/obvious-placeholder guard, not a proof of entropy: generate it using bin/init-env.php or a cryptographic secret manager. Do not reuse a key across applications.

### Ownership, roles, and audit

All attempt operations use authenticated identity and ownership predicates; another Student receives 404 for read/save/submit/result. Admin routes require the current Admin role. Student registration always assigns Student; Student-management routes cannot target Admins. Mutation transactions recheck account state/version after locking. Every successful Admin mutation/export remains audited atomically with its data change.

Export audit metadata now records filter names rather than raw search/filter values, reducing unnecessary log retention. Security rejection logs are separate from database mutation audits and contain no raw URLs, headers, passwords, JWTs, reset tokens, or email addresses. Existing audit reasons are intentionally retained because they are part of an Admin's requested state change; operators should not put secrets in free-text reasons.

Web server/access logs are a separate layer: configure them to omit query strings, credential headers, and request bodies. The development server's connection/access diagnostics are not the sanitized application event log. API clients must never put a token into a URL even though such a token is rejected for authentication.

### CSRF and CORS

Authentication accepts only an explicit Authorization Bearer header. There is no authentication cookie, query-token fallback, GET credential mutation, or credentialed CORS mode. Cookie-only and URL-token requests cannot authenticate. JSON-only auth endpoints reject HTML form content types. Browser cross-origin header requests require preflight and an exact allowlisted origin. CORS is not authorization: nonbrowser clients can forge Origin, and an allowed origin must be trusted. These distinctions follow the [OWASP CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).

No extra synchronizer CSRF token is added to this bearer-only API. If cookie authentication is introduced later, that is a new design requiring CSRF protection, cookie flags/SameSite policy, and updated tests. XSS on the frontend can still steal a token or make authorized requests; CSP/text rendering and dependency hygiene remain necessary.

## HTTPS, headers, and trusted proxies

- Production rejects an insecure request with 403 instead of constructing a redirect from an untrusted Host header. It emits host-scoped HSTS only on accepted production secure requests. includeSubDomains/preload are deliberately absent because they require domain-wide operator decisions.
- Direct TLS is recognized through the web server's HTTPS=on/1 variable. A terminating proxy may supply X-Forwarded-Proto=https only when its socket peer is explicitly trusted. Ambiguous protocol lists are rejected as TLS evidence.
- TRUSTED_PROXIES defaults empty. Accept exact IPv4/IPv6 addresses or canonical CIDRs. Wildcard /0 ranges, invalid masks, and leading-zero mask ambiguities are rejected. Do not trust the whole internet or broad shared-host networks.
- Client-IP resolution walks X-Forwarded-For from right to left, through trusted hops, and stops at the nearest untrusted hop. Forged left prefixes cannot override that client. Invalid/oversized chains fall back to the socket peer. IP spellings are canonicalized before throttling.
- Other forwarding conventions (Forwarded, X-Real-IP, CF-Connecting-IP) are not consumed. Configure your edge to overwrite protocol headers and sanitize/append a standard forwarding chain; prevent direct public access to the origin where appropriate.
- Headers include no-store, nosniff, DENY framing, no-referrer, restrictive API CSP (including form-action none), and disabled camera/microphone/geolocation/payment permissions. CORS exposes only the response metadata the clients need. This is an API CSP; it is not the future frontend HTML policy.
- URI and Authorization sizes are bounded, and method override headers are rejected. Configuration/database connection outages return sanitized 503 responses without a stack trace or credentials.

The HTTPS/JWT/header policy was checked against [OWASP REST guidance](https://cheatsheetseries.owasp.org/cheatsheets/REST_Security_Cheat_Sheet.html). Application checks cannot encrypt credentials that a caller already sent over HTTP: the actual TLS listener, certificates, port-80 handling, and proxy isolation still need real-host verification in Phase 8. Local production-policy tests simulate a trusted TLS terminator over loopback and do not claim certificate testing.

## Request limiting and maintenance

Existing per-account/IP login lockout, registration/reset limits, per-user saves, admin mutations, imports, and exports remain. Added ingress limits run before body parsing or authentication:

| Setting | Default | Window |
| --- | --- | --- |
| API_IP_LIMIT | 1200 | One minute, per resolved client IP |
| AUTH_IP_LIMIT | 60 | One minute, per resolved client IP for /auth/ routes |

Only GET /health and accepted CORS preflights bypass those new DB-backed counters. Login still has its separate account/IP policy. Invalid/malformed login requests cannot avoid the auth ingress counter. Buckets are HMAC identifiers, increments are row-locked, and 429 includes Retry-After. Limits are abuse controls, not a DDoS/capacity guarantee; account/NAT/proxy traffic should inform deployment settings.

Run from backend/ periodically, for example hourly:

```powershell
php bin/prune-security-state.php 1000
```

The batch is 1–10000 per table. It removes rate rows untouched for two days only when no future lock remains, and reset records expired more than one day ago. It does not delete accounts, attempts, results, or audit records. Invoke again if a backlog fills the batch. Audit retention/backup policy is an operator decision; no automated assessment-history purge is introduced.

## Queued password-reset delivery

RESET_DELIVERY=auto is immediate in local/testing and queued in production. `queued` can be selected locally to exercise the worker. Production rejects `immediate` and still requires SMTP transport.

Each queued request publishes a random-named fixed-size encrypted job, including a no-op for absent/inactive accounts. AES-256-GCM uses a fresh 96-bit nonce, a 128-bit tag, a version-specific authenticated context, and a domain-separated HMAC-derived key. Addresses/tokens are not plaintext on disk. Only token digests are stored in MySQL as before. SMTP is removed from the HTTP response path; small DB/scheduling variations are not claimed to be mathematically constant-time. This addresses the main synchronous-delivery signal identified during the review, in line with the [OWASP reset-flow guidance](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html).

Run the worker approximately once per minute, using the same environment/storage/key as the web process:

```powershell
php bin/dispatch-reset-mail.php 10
```

Batch size is 1–100. Before delivery the worker verifies the digest is unused/unexpired and the account is still active. No-op, tampered, superseded, expired, and old-key jobs are discarded. Healthy parallel workers use file locks/consumption markers to avoid simultaneous duplicate delivery. A mail failure retains the encrypted job and returns a nonzero CLI exit status for monitoring. If a worker crashes after SMTP accepted a message but before consumption is recorded, delivery can repeat; reset tokens remain single-use.

Queue publication is a local filesystem operation after the reset-token transaction, not a transactional distributed outbox. A disk/publish failure returns the same 202 and a sanitized private error; the user must request another link. This limitation is explicit rather than an exactly-once-delivery claim. Key rotation invalidates access tokens and makes old queued jobs unreadable; dispatch outstanding mail before rotation when appropriate, otherwise users request new links.

The worker needs a private writable local filesystem and regular scheduling. On a single shared host/VPS, run it as the application user. Multiple independent application hosts would each need their own local worker or a deliberately designed shared queue. Real SMTP delivery remains a Phase 8 environment check; tests use local files or a deliberately closed loopback port.

## Configuration and filesystem changes

New optional .env entries (defaults apply if omitted):

```dotenv
API_IP_LIMIT=1200
AUTH_IP_LIMIT=60
TRUSTED_PROXIES=
HSTS_MAX_AGE=31536000
RESET_DELIVERY=auto
STORAGE_PATH=
```

STORAGE_PATH blank uses backend/storage. A configured path must be absolute/private and cannot be inside public/. Local integration tests use an isolated directory beneath their .local runtime. Private subdirectories reject symlinks; POSIX directories/files use 0700/0600 and the app uses a restrictive umask. Windows ACLs must grant only the intended application owner/service accounts; PHP mode bits do not replace Windows ACLs.

Source-root and backend/.htaccess files deny web access as defense in depth; public/.htaccess explicitly allows the intended entry point. Continue serving only backend/public, never the repository or backend root. Nginx does not read .htaccess and must use the matching document-root/location restrictions at deployment. Actual Apache/Nginx config verification is not claimed by PHP development-server tests.

## Remaining boundaries

- Frontend implementation/security is not yet complete. React text rendering, protected-route UX, token storage, browser CSP, and accessible auth/exam flows are Phase 4/5/8 work. The API already enforces permission independently of UI routes.
- Public registration intentionally returns a duplicate-email conflict and does not verify email ownership, as scoped in Phase 0. Disable public registration for closed enrollment if that disclosure is unsuitable. Reset-body uniformity is not a claim that an open registration flow hides account existence.
- There is no MFA, per-token logout denylist, remote proctoring, or distributed DDoS protection. Token clearing at logout does not revoke a stolen unexpired individual token; password/version changes revoke all prior tokens.
- These are source and local regression checks, not a third-party penetration test or a claim that all possible vulnerabilities are absent. Real HTTPS/proxy/SMTP/ACL and load/backup verification remain deployment work.

## Run and test

No database import/migration or dependency update is needed. Preserve your signing key when editing an existing .env; do not regenerate it accidentally. Local XAMPP/dev-server use remains HTTP with APP_ENV=local, no trusted proxies, and immediate file mail by default.

From backend/:

```powershell
composer validate --strict
composer lint
composer cs
composer test:auth
composer test:attempts
composer test:security
composer audit
composer serve
```

From the repository root:

```powershell
python backend\tests\run_auth_smoke.py --with-security
python database\build_database.py --check
```

The extended runner includes all earlier auth/Student/Admin scenarios plus security cases. It starts private loopback PHP/MySQL instances with a test-only database/storage/key, simulates production proxy policy, sends no external mail, exercises authenticated queue tampering/retry/concurrency and cleanup, then stops its servers. Existing development logs/mail/queues are not consumed or rotated by these tests.

## Verification record

On 3 December 2026, using PHP 8.2.36 and MySQL 8.0.46:

- All 296 HTTP/database/CLI scenarios passed, including the 247 earlier backend scenarios and 49 new security scenarios.
- All 53 focused security checks passed, including IPv4/IPv6/proxy parsing, fail-closed production configuration, token claim validation, Unicode password limits, formula handling, and bounded private-log rotation.
- All 16 auth/foundation and 19 grading/presentation checks passed: 384 behavioral checks total.
- All 58 PHP files passed syntax validation. PSR-12 reported zero errors/warnings. Composer manifest/lock validation and platform requirements passed; the locked Composer advisory feed reported no known dependency vulnerabilities at check time.
- All four Python integration modules compiled. The original generated database SQL still matches the Phase 1 schema/seed sources; no migration was added.
- The test servers were stopped and test reset emails removed. Test logs/queue/PDF/cache activity was isolated under .local, without consuming normal development reset jobs.

Tests exercised a closed loopback SMTP port and a later successful file dispatch, not an external email service. Simulated production proxy policy is distinct from verifying a deployed TLS certificate. The Windows/OneDrive permission-precheck issue found during hardening was corrected by checking actual writes rather than is_writable(); the full prior backend suite then passed.

Stop at Phase 3 and say `next` for Phase 4: Student frontend.
