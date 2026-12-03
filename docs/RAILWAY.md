# Railway backend with a Vercel frontend

## Selected hosting and cost

Railway is selected for the PHP/MySQL backend because it supports Docker services, MySQL 8 images, persistent volumes, and private database networking. The React frontend remains on Vercel. This preserves the application's PHP/PDO/MySQL design and durable reset-mail queue.

The existing application sends mail using SMTP. Railway permits outbound SMTP only on **Pro and above**, so this configuration requires **Railway Pro, $20/month including $20 of resource usage**, with additional usage billed above that allowance. The cheaper Hobby plan cannot deliver SMTP reset mail. Do not purchase a plan or create billable resources without the owner's explicit price/budget approval. Account sign-in and an account/credit check come first. Costs and account eligibility must be checked again at deployment time. See [pricing](https://docs.railway.com/pricing/plans) and [SMTP restrictions](https://docs.railway.com/networking/outbound-networking).

## Services and layout

Create a dedicated project/environment with two trusted services: commerce-api and MySQL. Use MySQL **8.0.46** with persistent storage at /var/lib/mysql; do not accept a template's unreviewed latest major version. Keep MySQL private and use a dedicated non-root application user scoped to the examination database. Do not enable its public TCP proxy for ordinary operation.

Connect commerce-api to Bebin-Tech/Online-Examination-System, main branch, using the repository root as build context. Set its config file path to `/deploy/railway/railway.json`; it selects deploy/railway/Dockerfile. Attach a persistent API volume at **/data** before starting. One replica runs Apache/PHP and supervised expiry/mail/prune workers in the same container, sharing that private volume. No separate scheduled service is necessary. Volume-backed deployments need an appropriate maintenance window; do not promise zero downtime or deploy during active exams.

The public document root contains only the API bridge. PHP source, dependencies, templates, schema and CLI workers are outside it. Docker's allowlist excludes .env, local databases, test fixtures and frontend files. Composer installs locked production dependencies and audits them during build. Supervisor runs workers as www-data; storage is private and writable by that user. The entrypoint refuses a missing /data volume or invalid production configuration and never imports schema automatically.

## Variables and secrets

Use Railway's private service variables; do not commit or paste secrets into chat. Configure APP_ENV=production, API_BASE_PATH=/api/v1, FRONTEND_URL to the final Vercel canonical HTTPS origin, and CORS_ORIGINS to that exact origin. Keep REGISTRATION_ENABLED=false until the initial schema and Admin are ready.

Set DB_HOST/DB_PORT/DB_DATABASE/DB_USERNAME/DB_PASSWORD using private MySQL connection references. The application does not consume MYSQL_URL automatically. Generate JWT_SECRET as 32 random bytes encoded into 64 hex characters once and preserve it across deployments; rotating it invalidates sessions and queued encrypted mail. Configure MAIL_TRANSPORT=smtp, real SMTP_HOST/PORT/ENCRYPTION/USERNAME/PASSWORD, a verified MAIL_FROM_ADDRESS, and RESET_DELIVERY=queued. SMTP credentials and sending-domain setup are still required even on Pro. Set STORAGE_PATH=/data. Railway injects RAILWAY_VOLUME_MOUNT_PATH and RAILWAY_ENVIRONMENT_ID.

Generate an HTTPS domain for commerce-api, then set PUBLIC_API_ORIGIN to that exact origin with no path or trailing slash. Set RAILWAY_EDGE_TRUST=1 only after verifying that the environment contains trusted services only and ingress uses Railway's public HTTP edge. Keep TRUSTED_PROXIES empty. Do not expose the API through Railway's TCP proxy or attach untrusted workloads to its private environment.

## HTTPS trust boundary

Railway terminates public TLS before forwarding to the container. The Railway-only bridge validates explicit platform opt-in, environment identity, configured original host, HTTPS protocol and client IP before adapting the request for the API. Its healthcheck exception is limited to GET /api/v1/health with Railway's healthcheck hostname. Other deployments continue to use the original API's direct-TLS/explicit-proxy policy. This is **environment-level trust**, not cryptographic authentication of individual headers: private-network callers must be trusted. Do not treat environment IDs or header names as secrets or proof of edge identity.

Railway documents its [ingress headers and TLS behavior](https://docs.railway.com/networking/public-networking/specs-and-limits). The edge redirects plain HTTP before requests reach the container, and can convert a plain HTTP POST to GET. Clients must use HTTPS directly; do not send credentials to an HTTP URL expecting the application to reject them before edge processing.

## Initial database and Admin

After the API container starts against the empty dedicated database, open its private Railway SSH session. Run:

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

The smoke runner generates credentials in memory, starts isolated owned MySQL/storage fixtures, exercises the actual container and removes its fixtures in finally. It never changes an existing application database or sends real SMTP mail. The edge test checks the platform adapter's rejection/health boundaries. Real platform headers, SMTP delivery, billing and account access remain deployment-time checks.
