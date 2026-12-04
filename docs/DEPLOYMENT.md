# Deployment guide

## Release gate

Before institutional use, complete production dependency audits, target preflight, a production backup/restore rehearsal, the selected password-recovery workflow, and manual acceptance. The current Vercel/Railway demonstration is deployed; see RAILWAY.md for its verified status and remaining operator checks. SMTP is optional and requires no subscription in the selected manual-recovery configuration. The owner approved migration to React Router v7.18.7; the fresh npm audit reports no findings. Continue auditing every release. Candidate archives are review artifacts and are never approved for publication.

PHP 8.2 reaches security end of life on 2026-12-31 ([PHP support schedule](https://www.php.net/supported-versions.php)); use patched 8.2.36 or later on that line now and plan a tested runtime upgrade before that date. MySQL must be 8, not an assumed-compatible MariaDB installation.

## Build from source

Install Python 3.10+, PHP 8.2 with PDO MySQL, mbstring, OpenSSL, DOM/XML/XMLWriter, Composer, Node/npm, and MySQL 8. Install the locked frontend/backend dependencies using the setup commands in the root README. Run the tests in testing/README.md.

From the repository root, this complete example builds a private candidate for an example domain, not a real deployment:

```powershell
python deploy/build_release.py --candidate --origin https://exam.example.org --install-root /srv/commerce/current
```

Pass `--php` and `--composer` with installed PHP executable/Composer PHAR paths if they are not at the documented local tool locations. Replace the origin and absolute installation root with actual target values for a real build. Omit `--candidate` only after fixing security findings. The default package uses the empty schema; `--include-demo-data` adds an explicitly named demo SQL file. No accounts, JWT secret, target .env, or runtime mail are shipped.

Outputs are in .local/releases: a release directory, ZIP, and detached SHA-256 file. Compare the ZIP's hash before extraction; review release-manifest.json and its file hashes. The manifest describes build-time audit results, not ongoing host security. Build again after source or dependency changes.

## Layout and shared Apache hosting

Extract the ZIP into the account directory containing public_html. Keep private/ and release-manifest.json as siblings of public_html, never inside it. Configure the domain document root to public_html. Only the generated API bridge and compiled React assets are public. Uploading the source repository to public_html is unsupported.

The host must offer PHP 8.2.36+, MySQL 8, SSH or scheduled CLI jobs, writable private storage, HTTPS, mod_rewrite, mod_headers, and AllowOverride for the generated .htaccess directives. Hosts that prohibit a private sibling directory need a separately reviewed layout; do not move secrets into the document root. Apply ops/php.ini-production through the host's supported PHP configuration interface; not every directive is legal in .user.ini.

Generate the archive using the actual account installation root, since scheduled jobs contain absolute paths. Place its public_html/.htaccess in the domain root. Enable the certificate in the hosting panel before accepting traffic. API requests over plain HTTP are rejected; browser page requests redirect to the fixed canonical HTTPS origin. A TLS-terminating proxy requires a reviewed web-server configuration and explicit trusted proxy ranges; never trust arbitrary forwarded headers.

## Nginx VPS

Install Nginx, PHP-FPM 8.2 with the required extensions, MySQL 8, and a valid certificate. Extract to the configured installation root, with public_html as document root. Include private/commerce/ops/nginx-site.conf inside Nginx's http context. The generated configuration expects standard fastcgi_params and mime.types includes; include mime.types in the http context. Its default FPM socket is /run/php/php8.2-fpm.sock; pass --php-upstream when building for a different socket or a loopback FastCGI port. Certificate paths default to /etc/letsencrypt/live/DOMAIN/fullchain.pem and privkey.pem; use --certificate and --certificate-key for other paths.

Before reload, run `nginx -t` on the actual host and verify the configured FPM socket, certificate permissions, public root, and private log directories. Then reload Nginx through the service manager. This repository does not assume a particular Linux distribution's package manager or service name. Restrict FPM and MySQL to local/private interfaces; expose HTTPS and the certificate/redirect HTTP listener only.

## Private configuration and database

From private/commerce/backend run `php bin/init-env.php`. It creates .env once with a cryptographically random JWT secret and never overwrites an existing file. Edit that private .env using a host-side secure editor. Set APP_ENV=production, the exact HTTPS FRONTEND_URL and CORS_ORIGINS, API_BASE_PATH=/api/v1, and dedicated DB_HOST/DB_PORT/DB_DATABASE/DB_USERNAME/DB_PASSWORD. Use an application-specific non-root MySQL user and a strong database password. Keep REGISTRATION_ENABLED=false until intentionally opening Student registration.

Choose MAIL_TRANSPORT=manual for operator-assisted recovery without an email service; follow RAILWAY.md for identity verification and private link issuance. Optional automatic mail supports smtp or resend over HTTPS. For smtp, configure SMTP_HOST/PORT/USERNAME/PASSWORD and SMTP_ENCRYPTION=tls or smtps. For resend, configure a private RESEND_API_KEY. Automatic mail needs a verified MAIL_FROM_ADDRESS, RESET_DELIVERY=queued and the provider's sender authentication. Keep TRUSTED_PROXIES empty for direct TLS. STORAGE_PATH should point to a persistent private directory writable by the PHP and CLI job user; the default is backend/storage. Maintain the same JWT secret across releases because it also protects queued reset mail. Use restrictive file permissions: .env readable only by the application user, storage writable only by that user, source read-only to web workers where possible. Never use mode 777.

Create an empty MySQL 8 database in the hosting panel or database administration tool. Import private/commerce/database/schema.sql once. Do not import this initial schema over an existing deployment: back it up and design/version subsequent migrations first. Demo-data.sql is for a disposable demonstration database only. Database connections use UTC; configure the host clock/NTP correctly.

Run `php bin/create-admin.php`; enter your actual Admin email/name and the hidden password when prompted. Consult backend/README.md for the Windows environment-based password flow. No default admin account or password exists. Do not put passwords into command arguments, Git, screenshots, or chat.

Run `php bin/preflight.php --database` from the installed private backend. It verifies the actual public/private layout, production config, required extensions, supported runtime, production vendor tree, real origin, candidate gate, schema, and active Admin. Run it as the same OS user/environment as PHP and cron. A failure must be resolved before traffic is enabled. It does not verify certificate issuance or SMTP delivery; test those separately.

## Scheduled jobs and acceptance

Install the generated private/commerce/ops/crontab.txt for the application OS user. It finalizes expired attempts and dispatches queued reset mail every minute, then prunes security state daily. Inspect cron.log privately and arrange rotation. Shared hosts may require their PHP CLI path; render with deploy/render_config.py --php-cli or update the generated commands to the verified executable. Do not expose workers as web endpoints.

Verify the HTTPS root, /register, a refreshed protected route, and compiled JS/CSS. Verify /api/v1/health reports readiness; unauthenticated /api/v1/auth/me returns JSON 401. Confirm HTTP API requests are refused, .env/private/source URLs cannot be downloaded, API responses use no-store, and security headers are present. Complete Student timed attempt/save/refresh/result and Admin import/export/activation journeys. For manual recovery, independently verify identity and issue the private single-use link through the operator CLI; confirm reuse fails. If automatic email is enabled, also verify real delivery through its worker and sender provider. Complete testing/MANUAL-CHECKLIST.md in real Chrome/Edge/mobile browsers; simulated visibility tests do not replace native tab switching.

GitHub Pages cannot run the PHP/MySQL backend. Pushing to GitHub is source publication, not application deployment. See OPERATIONS.md for backups, monitoring, and rollback.
