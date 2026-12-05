# Railway backend with a Vercel frontend

## Selected hosting and cost

Railway is selected for the PHP/MySQL backend because it supports Docker services, MySQL 8 images, persistent volumes, and private database networking. The React frontend remains on Vercel. This preserves the application's PHP/PDO/MySQL design and durable reset-mail queue.

The owner requires the existing plan with **no additional subscription**. Do not open an upgrade checkout or purchase a plan. The current deployment uses MAIL_TRANSPORT=brevo with a verified existing email address and a restricted private Free-plan API key over HTTPS; live Gmail Inbox delivery passed. See [BREVO-EMAIL.md](BREVO-EMAIL.md). MAIL_TRANSPORT=manual remains an operator-controlled fallback. Resend is an alternative when a verified domain is available. SMTP is not required. Free-tier provider limits still apply. See [Railway's HTTPS email guidance](https://docs.railway.com/networking/outbound-networking) and [Resend pricing](https://resend.com/pricing).

The account's new-project quota was reached. The owner explicitly approved using available capacity in the existing Electricity Usage Analyzer project, while preserving its app and data. A separate commerce-exam-api service, /data volume, commerce_examinations database and commerce_exam_app account are allocated there. The database account is granted access only to commerce_examinations.*. Never point this app at the existing application's database or reuse its application account. The current Trial has finite time/credits; current-plan deployment does not promise unlimited hosting or bypass provider resource limits.

## Services and layout

Use the approved existing project/environment and its trusted MySQL server, with a separate database and scoped account. The existing target reports MySQL 8.4.13; the isolated local fixture uses MySQL 8.0.46. Keep the existing service image and storage unchanged. Keep MySQL private and use a dedicated non-root application user scoped to the examination database. Do not enable its public TCP proxy for ordinary operation.

Deploy commerce-exam-api from the repository root. The current service uses CLI uploads; GitHub pushes automatically deploy the Vercel frontend only. Configure Railway service settings explicitly: RAILWAY_DOCKERFILE_PATH=deploy/railway/Dockerfile, pre-deploy command `php /srv/commerce/platform/prepare.php`, healthcheck `/api/v1/health`, default Docker start command, and one replica. The Railway dashboard reports that new services cannot opt into legacy config-as-code; the retained root railway.json is a legacy reference and is not applied to this service. Serverless sleeping is enabled for this current-plan demonstration. Attach a persistent API volume at **/data** before starting. One replica runs Apache/PHP. The current email-enabled deployment sets RUN_WORKERS=true so the existing supervised worker dispatches queued resets. Polling consumes current-plan credits and may prevent idle sleeping. For an intentionally selected manual-recovery fallback, set RUN_WORKERS=false. Exam deadlines remain server-enforced and results lazily finalize expired attempts. Enable supervised workers only when automatic mail or scheduled cleanup is intentionally configured; workers share the private volume. No separate scheduled service is required. Volume-backed deployments need an appropriate maintenance window; do not promise zero downtime or deploy during active exams.

The public document root contains only the API bridge. PHP source, dependencies, templates, schema and CLI workers are outside it. Docker's allowlist excludes .env, local databases, test fixtures and frontend files. Composer installs locked production dependencies and audits them during build. Supervisor runs workers as www-data; storage is private and writable by that user. The entrypoint refuses a missing /data volume or invalid production configuration and never imports schema automatically.

## Deployed instance

- Frontend: https://online-examination-system-black-gamma.vercel.app
- API: https://commerce-exam-api-production.up.railway.app/api/v1
- Railway service: commerce-exam-api in the approved Electricity Usage Analyzer project.
- Schema initialization and first Admin creation completed. Live Admin login, role identity, statistics, exams, students and results reads passed. Student registration is enabled. Temporary bootstrap email/password variables were removed after verification; the Admin account remains in the database. Production was initialized without seeds; a labeled two-question QA exam (#1) has since been authored and published for live acceptance only. The full sample exams remain in the local database seed. Live Student autosave, refresh/resume, manual submission and negative-mark grading are verified. Broader human acceptance and production backup/restore remain checks before institutional use; automatic timeout was verified in the follow-up below. The isolated 46-check container rehearsal includes a successful SQL restore; it is not a live backup. Railway's API/MySQL Backups pages require Pro to create snapshots, and the MySQL volume reports no backups. No upgrade was selected; an authorized private export route remains required.
- The completed UI release passed real login, autosave, refresh/resume, manual/automatic submission and grading acceptance on 5 December 2026. See [LIVE-ACCEPTANCE-2026-12-05.md](LIVE-ACCEPTANCE-2026-12-05.md) for stored timing, negative marking, duplicate-submit and access-control evidence. Automatic timeout submission is now verified; backup/restore and broader institutional acceptance remain outstanding.
- No additional subscription was purchased. Continued availability depends on the existing plan's remaining credits, time and resource limits.

## Variables and secrets

Use Railway's private service variables; do not commit or paste secrets into chat. Configure APP_ENV=production, API_BASE_PATH=/api/v1, FRONTEND_URL to the final Vercel canonical HTTPS origin, and CORS_ORIGINS to that exact origin. Keep REGISTRATION_ENABLED=false until the initial schema and Admin are ready.

Set DB_HOST/DB_PORT/DB_DATABASE/DB_USERNAME/DB_PASSWORD using private MySQL connection references. The application does not consume MYSQL_URL automatically. Generate JWT_SECRET as 32 random bytes encoded into 64 hex characters once and preserve it across deployments; rotating it invalidates sessions and queued encrypted mail. Set MAIL_TRANSPORT=brevo, RESET_DELIVERY=queued and RUN_WORKERS=true for this deployment. Store BREVO_API_KEY privately and use the verified MAIL_FROM_ADDRESS. Optional Resend HTTPS mail uses MAIL_TRANSPORT=resend and RESEND_API_KEY with a verified domain. No SMTP credentials or paid plan are required in manual/HTTPS mode. Set STORAGE_PATH=/data. Railway injects RAILWAY_VOLUME_MOUNT_PATH and RAILWAY_ENVIRONMENT_ID.

Generate an HTTPS domain for commerce-api, then set PUBLIC_API_ORIGIN to that exact origin with no path or trailing slash. Set RAILWAY_EDGE_TRUST=1 only after verifying that the environment contains trusted services only and ingress uses Railway's public HTTP edge. Keep TRUSTED_PROXIES empty. Do not expose the API through Railway's TCP proxy or attach untrusted workloads to its private environment.

## HTTPS trust boundary

Railway terminates public TLS before forwarding to the container. The Railway-only bridge validates explicit platform opt-in, environment identity, configured original host, HTTPS protocol and client IP before adapting the request for the API. Its healthcheck exception is limited to GET /api/v1/health with Railway's healthcheck hostname. Other deployments continue to use the original API's direct-TLS/explicit-proxy policy. This is **environment-level trust**, not cryptographic authentication of individual headers: private-network callers must be trusted. Do not treat environment IDs or header names as secrets or proof of edge identity.

Railway documents its [ingress headers and TLS behavior](https://docs.railway.com/networking/public-networking/specs-and-limits). The edge redirects plain HTTP before requests reach the container, and can convert a plain HTTP POST to GET. Clients must use HTTPS directly; do not send credentials to an HTTP URL expecting the application to reject them before edge processing.

## Initial database and Admin

The pre-deploy initializer imports the initial schema only into an empty dedicated database, refuses a partial/unexpected schema, and preserves existing accounts. The schema may be prepared without an Admin, while registration stays disabled. Enter BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD privately in Railway variables and redeploy to create the first Administrator; omit/remove those bootstrap values once established. Never infer a real recipient or expose that password in chat. For an already authorized private operator session, the original CLI commands remain available:

```sh
php /srv/commerce/backend/bin/install-schema.php --confirm-empty-database
php /srv/commerce/backend/bin/create-admin.php
```

The first command refuses any nonempty database and imports only the unseeded initial schema. MySQL DDL is not transactional; investigate a partial import instead of repeating it. The Admin CLI prompts for email/name and a hidden password in an interactive terminal. No default credentials exist. Never pass passwords in command arguments. Use temporary process environment from a secure prompt if terminal echo controls are unavailable; remove those values afterwards.

Health readiness verifies the database connection, not completion of schema/Admin/mail setup. Keep registration disabled until all acceptance checks pass. Verify the full schema, Admin login and workers, then intentionally enable registration. For future upgrades, use reviewed migrations and backups; do not reimport this initial schema.

## Vercel connection and acceptance

Set Vercel's frontend Root Directory to frontend and VITE_API_BASE_URL to PUBLIC_API_ORIGIN followed by /api/v1. Use the audited checked-in build command. Preview testing requires explicitly whitelisting the intended preview origin; never allow all vercel.app origins. Rebuild when changing the API URL because Vite embeds it in the client bundle.

Verify real TLS, CORS, registration/login, timed answer save/refresh/submission, Admin import/report/download and password-reset mail from the actual Vercel site. Check that workers run without exposing reset material, storage survives restart, and database/API volumes are backed up and restore-tested. Do not enable service sleeping for scheduled examinations or rely on a free trial as always-on production hosting.

## Local verification commands

From the repository root with Docker running:

```sh
docker build -f deploy/railway/Dockerfile -t commerce-api:railway-review .
python deploy/railway/run_container_smoke.py
php deploy/railway/test-edge.php
```

The smoke runner generates credentials in memory, starts isolated owned MySQL/storage fixtures, exercises the actual container and removes its fixtures in finally. It never changes an existing application database or sends real SMTP mail. The edge test checks the platform adapter's rejection/health boundaries. Real platform headers, selected recovery delivery and account access remain deployment-time checks.

## Operator-assisted recovery without email

When MAIL_TRANSPORT=manual is intentionally selected, the public forgot-password endpoint returns the same administrator-contact instructions for known and unknown addresses and issues no undeliverable token. The current automatic Brevo mode instead queues indistinguishable known/unknown jobs and dispatches valid recovery mail. After independently verifying the account owner, an authorized operator runs `php /srv/commerce/backend/bin/issue-reset-link.php --identity-verified` in a private terminal. It prompts for the verified address and a bounded verification reference, stores only a token digest, invalidates older links and audits the action. Share the displayed single-use link privately with that verified owner; never run it in public CI logs or paste it into chat. The normal reset page consumes the link, revokes old sessions and rejects reuse/expiry. Automatic Brevo HTTPS email is now enabled without changing this recovery endpoint or the grading system.
