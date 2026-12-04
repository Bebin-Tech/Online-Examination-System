# Phase 8: deployment preparation

## Plan and delivered work

Prepare a private production layout, generate Apache/Nginx settings, package locked production dependencies, reject insecure release output, document setup/operations, and verify the artifacts before selecting the real host.

- deploy/build_release.py creates ZIPs with SHA-256 manifests, compiled React assets and no-dev PHP dependencies. It copies PDF templates and private CLI workers; excludes .env, development vendor packages, tests and runtime databases/mail.
- deploy/render_config.py produces same-origin Apache rules, an Nginx TLS/FastCGI site, and private scheduled-job commands from explicit target values.
- deploy/preflight.php checks installed production configuration, runtime, layout, vendor, database/schema/Admin and release gate. It is CLI-only and emits no configuration secrets.
- DEPLOYMENT.md and OPERATIONS.md cover host configuration, HTTPS/CORS, private environment, initial schema import, Admin creation, workers, backups and rollback.
- PROJECT-REPORT.md and SCREENSHOTS.md provide the requested college report outline and evidence checklist. API documentation remains in api.md; setup is in the root/backend/frontend READMEs.

## Run and test

Run `python -m unittest discover -s deploy/tests -v` for configuration/package checks. Build a review archive with `python deploy/build_release.py --candidate --origin https://exam.example.org --install-root /srv/commerce/current`. Run `php -l deploy/preflight.php` and `php -l deploy/public-api.php`. Verify archive hashes and inspect release-manifest.json. Run Nginx's `-t` against target certificates/socket/paths and Apache's configuration check on the actual server before enabling traffic.

## Local verification

Eight deployment regression tests passed, including the built archive's per-file and ZIP hashes, absence of .env/dev vendor packages, private PDF template inclusion, and the single public PHP bridge. Generated Nginx configuration passed its real syntax check and 25 HTTPS/FastCGI/SPA checks using a locally generated, explicitly trusted certificate. Those checks verify compiled assets, MIME/cache/security headers, SPA refresh paths, private-path blocking, HTTPS redirects and HTTP API refusal. Database unavailability deliberately produced a sanitized JSON 503 through the actual PHP bridge; this local routing check does not claim a production database or SMTP service was deployed. Nginx and PHP-CGI listeners were stopped afterwards. Apache and Linux PHP-FPM remain target-host checks.

Fresh verification also passed 51 PHPUnit tests/118 assertions, 66 React tests, frontend lint, the production frontend build, PHP syntax and PSR-12 checks for deployment entry points. Before the approved upgrade, a normal release build correctly refused the Router advisories. That earlier review candidate remains deployable=false; it must not be mistaken for the upgraded build.

## Live deployment status

The user approved and received the Router v7.18.7 migration. Obsolete future flags were removed and lazy initialization now uses a route HydrateFallback. All 66 component tests, six Vercel configuration tests, frontend lint/build and the audited Vercel artifact build pass. The full browser run passes 31 scenarios and the Postman replay passes 47 requests/145 assertions. The live production npm audit reports zero vulnerabilities.

Railway is selected for the backend. Its Docker image includes PHP 8.2.36/Apache, no-dev locked dependencies, a private schema installer, a platform-specific ingress adapter, persistent /data storage, and supervised unprivileged expiry/mail/prune workers. The image builds successfully and its production Composer audit is clean. The ingress adapter passes 13 checks. Railway Pro is required by the existing SMTP transport; no paid resources have been provisioned. Account sign-in and billing approval are pending. See RAILWAY.md for the exact topology, trust boundary, cost, configuration and acceptance steps.

The final backend image passed 25 isolated MySQL 8.0.46 container checks: one-time schema installation/refusal on reuse, CLI Admin creation, Student/Admin login and ownership/role boundaries, exact CORS, trusted-ingress rejection, private URL denial, Linux PDF export, unprivileged workers, and database/session/private-volume persistence after restart. All owned containers, network and volume fixtures were removed. No real SMTP delivery or cloud deployment is claimed by these local tests.

Vercel is the selected frontend target. Its signed-in account and repository import were verified; the import form is prepared with the frontend root and project name. No Vercel project/deployment has been created while its required live API URL remains unavailable. The checked-in Vercel build emits Build Output API v3 routing/security settings and fails closed for invalid API configuration or npm advisories. Six focused Vercel configuration tests and frontend lint passed. See VERCEL.md for the split hosting setup.

Source publication to GitHub does not deploy the application. Live hosting, DNS/TLS, real SMTP and manual acceptance remain pending. The user-approved migration to Router v7.18.7 has passed frontend/component and full browser regression checks. The fresh npm audit reports zero vulnerabilities; all future builds retain the fail-closed dependency gate. PHP 8.2 also needs an upgrade plan before its 2026-12-31 end of security support. No real-host configuration, mail delivery or Apache/Linux-FPM execution is claimed without host evidence.

## Current-plan deployment correction

The owner declined additional subscriptions and approved use of available capacity in Electricity Usage Analyzer. A separate exam service, persistent /data volume, database and database-scoped account are configured without changing its existing app/database. The previous Pro-only recommendation is superseded: manual operator recovery and optional Resend HTTPS delivery now remove any mandatory SMTP plan upgrade. RUN_WORKERS=false avoids idle database polling in manual mode. A guarded pre-deploy initializer can prepare the empty schema, while user-entered private first-admin credentials remain pending. An attempted broad SSH-key registration was rejected by approval review; the existing Railway database interface provided a safer route and no SSH key was registered.

HTTPS mail regression tests pass without SMTP configuration and keep provider failures retryable without disclosing provider bodies or tokens. All 60 PHPUnit tests/144 assertions pass. The existing full backend suite passed 320 checks after adding HTTPS delivery. First-admin credential provisioning was rejected because the real recipient/access grant was not explicitly confirmed; the deployment instead waits for credentials entered privately by the owner. No plan upgrade or purchase was made.

## Live deployment configuration review

Vercel's custom-preset warning was reviewed after approval review blocked the initial deploy action. The deployment now uses the standard Vite preset and explicit dist output, with the same CSP/security/SPA/API routing rules checked into vercel.json. Seven deployment tests verify those rules and the build refuses API/config drift. The renderer updates public host settings deterministically. This correction replaces the earlier custom Build Output API configuration; generated .vercel artifacts remain ignored.
