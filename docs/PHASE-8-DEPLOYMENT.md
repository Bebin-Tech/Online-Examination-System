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

Fresh verification also passed 51 PHPUnit tests/118 assertions, 66 React tests, frontend lint, the production frontend build, PHP syntax and PSR-12 checks for deployment entry points. A normal release build correctly refused the known Router advisories. The candidate manifest remains deployable=false.

## Live deployment status

Vercel is the selected frontend target. Its signed-in account and repository import were verified; the import form is prepared with the frontend root and project name. No Vercel project/deployment has been created while its required API URL and Router remediation remain unresolved. The checked-in Vercel build emits Build Output API v3 routing/security settings and fails closed for invalid API configuration or npm advisories. Six focused Vercel configuration tests and frontend lint passed. See VERCEL.md for the split hosting setup.

Source publication to GitHub does not deploy the application. Live hosting, DNS/TLS, real SMTP and manual acceptance remain pending. Router v6 production advisories currently block a deployable release; candidate mode cannot bypass that gate. A reviewed migration to the patched Router major line requires a decision because the requested stack explicitly specifies v6. PHP 8.2 also needs an upgrade plan before its 2026-12-31 end of security support. No real-host configuration, mail delivery or Apache/Linux-FPM execution is claimed without host evidence.
