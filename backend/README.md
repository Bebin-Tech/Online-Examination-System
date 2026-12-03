# Phase 2: backend API

Phase 7 provides PHPUnit 11.5 tests in `tests/phpunit`, configured by `phpunit.xml`. After `composer install`, run `composer test` or `composer test:unit`. These unit tests load no `.env` and connect to no database. Full test instructions, the API collection, and the manual checklist are in `../testing/README.md`. Production installs omit PHPUnit with `composer install --no-dev`.

Phase 6 adds Student-only `GET /attempts/{id}/integrity` and `POST /attempts/{id}/events`, using the existing `attempt_events` schema. Logging is ownership-checked, rate/cap limited, atomic, and UUID-idempotent; it never changes grades. See `../docs/PHASE-6-INTEGRITY.md` and `../docs/api.md`. The full `python backend/tests/run_auth_smoke.py --with-security` command includes the event scenarios; `--with-integrity` runs authentication plus focused integrity scenarios.

This is a working authentication, Student exam, and Admin management API on the Phase 1 database. Phase 2 was delivered in three parts:

1. Foundation and authentication — complete in this delivery.
2. Student exam discovery, attempts, server timing, answer saving, grading, and results — complete. See [../docs/PHASE-2-PART-2.md](../docs/PHASE-2-PART-2.md).
3. Admin authoring, imports, reports/exports, students, and statistics — complete. See [../docs/PHASE-2-PART-3.md](../docs/PHASE-2-PART-3.md).

Phases 2–3 are complete. The security review/hardening changes are in [../docs/PHASE-3-SECURITY.md](../docs/PHASE-3-SECURITY.md). Browser screens and autosave scheduling arrive in Phases 4–5; anti-cheat events arrive in Phase 6.

## Requirements

- PHP **8.2.x**, Composer 2, and MySQL 8.0.16+ with the Phase 1 schema imported.
- PHP extensions: PDO/pdo_mysql, DOM, mbstring, OpenSSL, JSON, ctype, filter, hash, and PCRE. Composer's ZIP/cURL extensions are recommended. XML/SimpleXML/tokenizer are needed for the development style tool.
- Apache with mod_rewrite for XAMPP, or the PHP development server for a CLI-only smoke run.
- A writable backend/storage directory **outside the public document root**.
- SMTP with TLS/SMTPS for production password-reset delivery. File email is provided only for local/testing use.

No schema migration is needed for Parts 1–3. The Phase 1 tables support the complete backend. Run composer install after pulling Part 3 to install the newly locked PDF dependency. For CSV uploads, upload_max_filesize must be at least 2M and post_max_size must accommodate multipart overhead (4M is sufficient for the application limit).

## Install and configure

From the project root, after putting PHP and Composer on PATH:

```powershell
Set-Location backend
composer install
php bin/init-env.php
```

init-env.php creates .env from .env.example with a cryptographically random signing key. It refuses to overwrite an existing .env and never prints the key. Edit .env with your actual database connection values. Use the database name imported in Phase 1 and a dedicated MySQL application account. The runtime needs SELECT/INSERT/UPDATE/DELETE on that database, not CREATE/DROP/ALTER. An example DB_USERNAME is exam_app; that MySQL user must be provisioned separately by your database administrator.

Important environment settings:

| Setting | Behavior |
| --- | --- |
| APP_ENV | local, testing, or production |
| API_BASE_PATH | Default /api/v1; change if a deployment mounts under another path |
| DB_HOST / DB_PORT / DB_DATABASE / DB_USERNAME / DB_PASSWORD | PDO connection, native prepared statements, UTC session |
| JWT_SECRET | At least 32 random bytes; generated locally as 64 hex characters |
| JWT_ISSUER / JWT_AUDIENCE | Exact expected claims; do not share signing keys across applications |
| JWT_TTL_SECONDS | Default 7200; configurable 300–43200 seconds |
| FRONTEND_URL | Trusted absolute frontend URL used for reset links; HTTPS required in production |
| CORS_ORIGINS | Comma-separated exact frontend origins; defaults include localhost/127.0.0.1:5173 |
| REGISTRATION_ENABLED | true locally; set according to production enrollment policy |
| LOGIN_ACCOUNT_LIMIT / LOGIN_IP_LIMIT | Defaults 5 per account and 30 per IP |
| LOGIN_WINDOW_SECONDS / LOGIN_LOCKOUT_SECONDS | Defaults 900 each; a blocked bucket returns Retry-After |
| REGISTER_IP_LIMIT | Default 10 registrations per IP per 15-minute window |
| RESET_IP_LIMIT / RESET_ACCOUNT_LIMIT | Default 20 per IP / 5 per account per 15 minutes |
| RESET_TTL_SECONDS | Default 1800; configurable 300–3600 |
| JSON_MAX_BYTES | Default 65536; bounded body reader rejects larger requests |
| API_IP_LIMIT / AUTH_IP_LIMIT | Default 1200 / 60 requests per IP/minute, before routing/body validation |
| TRUSTED_PROXIES | Empty by default; explicit proxy IPs/CIDRs enable controlled XFF/XFP handling |
| HSTS_MAX_AGE | Production secure responses only; default 31536000, host-scoped |
| RESET_DELIVERY | auto: immediate local/testing, encrypted queued delivery in production |
| STORAGE_PATH | Optional absolute private local directory; blank uses backend/storage |
| ANSWER_GRACE_SECONDS | Default 5, range 0–30; copied to each new attempt |
| MAIL_TRANSPORT | file in local/testing; smtp required in production |
| MAIL_FROM_ADDRESS / MAIL_FROM_NAME | Sender identity |
| SMTP_HOST / SMTP_PORT / SMTP_ENCRYPTION | SMTP endpoint; tls (STARTTLS) or smtps; certificate validation stays enabled |
| SMTP_USERNAME / SMTP_PASSWORD | SMTP auth; username blank disables SMTP authentication for an authorized relay |

System/process environment values take precedence over .env. Never put secrets in Vite variables, browser storage, source files, or the document root. Unknown/invalid configuration fails closed with a sanitized HTTP 503 response; the CLI gives configuration errors without printing secret values.

## Run with XAMPP Apache

Use XAMPP PHP 8.2 and enable the required extensions in its active php.ini. Set an Apache virtual host's DocumentRoot to **backend/public**, not the project root. Add this development virtual host to XAMPP's Apache virtual-host configuration, using the actual project path:

```apache
<VirtualHost *:80>
    ServerName exam-api.local
    DocumentRoot "C:/Users/bbebi/OneDrive/Documents/Online Examination System/backend/public"
    <Directory "C:/Users/bbebi/OneDrive/Documents/Online Examination System/backend/public">
        AllowOverride All
        Require all granted
    </Directory>
</VirtualHost>
```

Add `127.0.0.1 exam-api.local` to the Windows hosts file and restart Apache. These are user setup instructions; this delivery does not modify system Apache configuration or hosts files. Enable mod_rewrite. The supplied public/.htaccess preserves Authorization headers for common FastCGI configurations and routes requests through index.php.

Check [http://exam-api.local/api/v1/health](http://exam-api.local/api/v1/health). The response is ready only when the database is reachable. Apache must not expose backend/.env, vendor, src, storage, or the database directory. If your host uses an Alias/subdirectory, set API_BASE_PATH to the complete URL path, for example /examination/api/v1, and still map only public/ to the web.

## Run with the PHP development server

From backend/:

```powershell
composer serve
```

Equivalent command:

```powershell
php -S 127.0.0.1:8000 -t public public/index.php
```

Check [http://127.0.0.1:8000/api/v1/health](http://127.0.0.1:8000/api/v1/health). This server is for development only. The frontend is not implemented yet; requests can be made using curl.exe, PowerShell, or Postman.

For this workspace a portable, checksum-verified PHP 8.2.36 CLI and Composer were downloaded under ignored .local/tools to run checks. If PHP/Composer are not on PATH, equivalent commands from the project root are:

```powershell
& .\.local\tools\php82\php.exe .local\tools\composer.phar install --working-dir=backend
& .\.local\tools\php82\php.exe backend\bin\init-env.php
& .\.local\tools\php82\php.exe -S 127.0.0.1:8000 -t backend/public backend/public/index.php
```

This portable NTS CLI does not replace the PHP module bundled with XAMPP. .local is a development convenience, not a committed/deployment dependency. Other machines should install their own PHP/Composer normally.

## Create the first Admin

Public registration always creates Students and rejects a role field. Admin provisioning is CLI-only and never promotes an existing email silently. There is no fixed/default Admin password.

From backend/ in Windows PowerShell, collect the password without displaying it or writing it in a command:

```powershell
$env:ADMIN_EMAIL = Read-Host 'Admin email'
$env:ADMIN_NAME = Read-Host 'Admin name'
$adminSecurePassword = Read-Host 'Admin password (12+ characters, at most 72 bytes)' -AsSecureString
$adminPasswordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($adminSecurePassword)
try {
    $env:ADMIN_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($adminPasswordPointer)
    php bin/create-admin.php
} finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($adminPasswordPointer)
    Remove-Item Env:ADMIN_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:ADMIN_EMAIL -ErrorAction SilentlyContinue
    Remove-Item Env:ADMIN_NAME -ErrorAction SilentlyContinue
    $adminSecurePassword.Dispose()
}
```

On a Unix interactive terminal, `php bin/create-admin.php` prompts for email/name and uses a hidden terminal password prompt. In noninteractive provisioning, supply ADMIN_EMAIL, ADMIN_NAME, and ADMIN_PASSWORD as process environment variables through your secret manager. Do not place the password directly in shell history or process arguments. The CLI emits only the new user ID and creates an audit record.

## Password reset and local mail

With MAIL_TRANSPORT=file, emails are written as randomly named .eml files in backend/storage/mail. Open the newly written email locally to obtain the reset link. The token is in the link's fragment (`#token=...`) so HTTP request logs and Referer headers do not receive it. The later React reset page will read the fragment, clear it from the address bar, and send the token in a JSON POST body.

The API never returns reset tokens, even in development. The database stores only SHA-256 digests; tokens expire and can be consumed once. A new request invalidates older links, and changing/resetting the password invalidates outstanding reset links and all previously issued access JWTs. Password change returns a replacement session; reset requires a fresh login. Production automatically queues encrypted reset jobs and requires a scheduled `php bin/dispatch-reset-mail.php 10` worker; SMTP does not run inside its HTTP request. With queued local testing, run that worker before looking for the .eml file.

Queue/publication failures keep the same 202 and log a sanitized event. Worker delivery failures retain encrypted jobs for retry and return a nonzero CLI exit status. Known/absent accounts enqueue equal-size encrypted jobs; this removes SMTP timing from production responses without claiming mathematically identical DB/scheduling latency. See the security guide for scheduling, key rotation, retries, and local-outbox limitations. Real production SMTP/network delivery has not been exercised locally.

Treat local .eml files as secrets and clear expired development mail when no longer needed. They are ignored by Git, are never served from public/, and cannot be enabled as the production transport.

## Security and architecture notes

- Controllers validate JSON/allowlisted fields and call services; services own transactions and audit writes; models use PDO prepared statements. Authentication loads current role, activation, and token version from the database on each request.
- Access JWTs use HS256 with an explicit verification key/algorithm, issuer, audience, time claims, subject, role, random jti, and token version. No cookies or query-string credentials are accepted. Browser clients must supply Authorization headers; cookie-based CSRF assumptions do not apply to this bearer-only design.
- Rate-limit bucket identifiers are HMAC-SHA-256 digests. Atomic row locks prevent lost bucket increments. Account login allowance resets on successful login; IP limits remain. The counters conservatively include admitted login attempts, not only failures. Lockout is temporary. Registration/reset requests have separate buckets, and password changes are limited per user.
- Source IP defaults to REMOTE_ADDR. Only explicitly trusted peers can supply forwarded client IP/protocol; production requires direct TLS or that configured TLS terminator and sends host-scoped HSTS. See the Phase 3 guide; actual certificate/proxy isolation verification remains Phase 8 work.
- Passwords use cost-12 bcrypt consistently for PHP 8.2 portability and comparable unknown-account dummy verification. New passwords require at least 12 characters, at most 72 bytes, and no null bytes. This refines the earlier byte-only minimum; legacy valid login passwords remain accepted.
- Password changes lock/recheck the authenticated user. Login rechecks the observed hash/version after locking, so a concurrent password reset cannot issue a valid new token based on an obsolete password. Reset transactions lock the user before its reset-token row.
- Profile input is stored as plain text and returned as JSON; the later React UI must render it as text. HTML is not interpreted by this API. No raw exception messages, SQL, DSNs, passwords, or tokens are returned in error responses or application/audit logs.
- Audit writes for successful auth mutations occur in the same transaction as the mutation. The application log stores request IDs/event names/exception classes for unexpected failures. Single-token logout revocation is not implemented: the later frontend will clear its local token; password reset/change revokes all tokens.
- The readiness route checks application/database connectivity. It does not claim all migrations or external SMTP are healthy. It returns no hostnames, credentials, or stack traces.

## Run and test this part

From backend/ with PHP/Composer on PATH:

```powershell
composer validate --strict
composer lint
composer cs
composer test:auth
composer test:attempts
composer test:security
composer audit
```

From the project root, execute the real HTTP/database/CLI smoke runner:

```powershell
python backend\tests\run_auth_smoke.py --with-security
```

On other installations supply explicit binary paths:

```powershell
python backend\tests\run_auth_smoke.py --php 'C:\xampp\php\php.exe' --mysqld 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysqld.exe' --mysql 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
```

The runner requires MySQL binaries, not a connection to your application database. It initializes a unique ignored .local/auth-smoke-* data directory, starts MySQL and PHP on private loopback ports, imports the Phase 1 data, creates temporary test accounts, exercises the endpoints and bootstrap CLI, then shuts down both processes. The isolated test server's root password is blank solely for this short-lived local fixture. Never use that arrangement for an installed/shared/production server. Existing MySQL services/databases are untouched, generated test secrets are not printed, and test-generated .eml files are removed.

The retained .local diagnostics and database fixture are not deployment data. --with-student adds attempt race workers; --with-admin includes authoring/uploads/exports/activation/audit; --with-security includes all of those plus security, production proxy policy, and encrypted reset-mail worker scenarios. Every run uses isolated private storage, leaving existing development logs/mail/queues alone. Full HTTP load/capacity testing remains future validation. Omit all flags to run only the original auth HTTP scenarios.

Part 1 validation on 3 December 2026: PHP 8.2.36 and MySQL 8.0.46; 16 foundation/auth checks plus 54 HTTP/database/CLI checks passed. All 27 PHP files passed syntax validation; PSR-12 reported zero errors and zero warnings. Composer manifest/lock validation and platform requirements passed, and the Composer advisory feed reported no known dependency vulnerabilities at check time. Phase 1 generated SQL still matches its sources. The temporary PHP/MySQL servers were stopped and test reset emails were removed. XAMPP configuration and real SMTP delivery require verification in the user's actual environment.

API requests and response examples are in [../docs/api.md](../docs/api.md). The lifecycle/Admin records are in [../docs/PHASE-2-PART-2.md](../docs/PHASE-2-PART-2.md) and [../docs/PHASE-2-PART-3.md](../docs/PHASE-2-PART-3.md); the current security policy and worker/maintenance setup are in [../docs/PHASE-3-SECURITY.md](../docs/PHASE-3-SECURITY.md). Stop here and say `next` for Phase 4: Student frontend.
