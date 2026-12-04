# Phase 8: deployment and operational verification

## Plan and delivered work

Deploy the React frontend to Vercel, run the PHP/MySQL backend in an isolated service on the approved existing Railway project, verify authentication and hosting boundaries, and document setup and recovery without an additional subscription.

- Frontend: https://online-examination-system-black-gamma.vercel.app
- API readiness: https://commerce-exam-api-production.up.railway.app/api/v1/health
- Source: https://github.com/Bebin-Tech/Online-Examination-System (main).
- Vercel uses the standard Vite preset, frontend root, npm ci, the audited build command and explicit dist output. Routing/security configuration is checked against the configured API origin. GitHub pushes deploy the frontend.
- Railway uses commerce-exam-api, a private /data volume, the separate commerce_examinations database and a database-scoped application account. The existing Electricity Usage Analyzer app and database are preserved. Backend deployments currently use CLI uploads; a GitHub push does not deploy this service.
- Railway service settings explicitly configure the Dockerfile, guarded pre-deploy schema initializer and readiness check. Legacy railway.json is not active for this new service.
- First Admin creation and authenticated Admin reads passed. Temporary bootstrap variables were removed. Student registration is enabled. Production starts without sample exams.
- MAIL_TRANSPORT=manual provides operator-assisted password recovery. No email subscription or SMTP plan upgrade is required. RUN_WORKERS=false and idle sleeping reduce current-plan idle use; sleeping can delay cold requests and is unsuitable for an assured always-on examination service.
- No subscription was purchased. The existing Railway Trial remains limited by its time, credits and resource quotas; continued availability is not guaranteed after those limits.

## Verification evidence

Live hosting checks passed for readiness, anonymous authentication denial, exact CORS/preflight, hostile-origin rejection, manual recovery instructions, SPA refresh, missing assets, frontend API fallback and private-file denial. First Admin login and identity, statistics, exam list, Student list and results reads returned successful responses. The final cleanup deployment succeeded and preserved the Admin account.

Local regression evidence includes 60 PHPUnit tests / 144 assertions, 68 React tests, seven Vercel configuration tests, 320 backend integration checks, 31 browser scenarios, 47 Postman requests / 145 assertions, 13 platform-ingress adapter checks and eight release/configuration tests. These are separate recorded runs; they are not a claim that every suite was rerun for this documentation change. Current application builds retain dependency audit gates.

The expanded container rehearsal passed all 46 checks and uses owned disposable MySQL 8.0.46 fixtures, synthetic accounts and the 36-question commerce seed. It checks real exam start/save/resume/submit/double-submit, active answer redaction, terminal write refusal, and recovery. It dumps SQL to process memory, restores into a separate fresh fixture database, compares all restored rows, checks active/finalized attempts and foreign keys, and verifies that restoring did not alter the source. This is an isolated rehearsal, not a backup or restore of the live Railway database. See OPERATIONS.md for the command and limitations.

## Live public UI verification

Browser-driven checks on the deployed Vercel frontend passed for landing-to-registration navigation, blank registration validation, blank sign-in validation, administrator-assisted recovery instructions returned by the real API, and signed-out /admin redirection to /login. The browser recorded no console errors during those checks. Mobile sign-in and landing views were visually inspected at a 390 by 844 browser viewport; measured document widths did not exceed their client widths. The viewport override was reset afterwards.

A subsequent signed-in Student UI run passed dashboard and empty performance states, exam discovery/search empty state, protected-page refresh with search/session persistence, results empty state, and redirection from /admin to the Student dashboard. No browser console errors were recorded. Production currently has no published exams, so a timed Student attempt could not start. The session was a Student account rather than the separately bootstrapped Admin; a scoped read-only lookup identified the existing Admin login for private sign-in without changing roles or credentials. Admin authoring/reporting UI, timed Student attempts and native tab/fullscreen/accessibility acceptance remain pending. Personal account identifiers are excluded from this record.

## Deployment tooling and documentation

- deploy/build_release.py builds private release ZIPs with locked production dependencies, hashes and compiled assets, excluding secrets/runtime data.
- deploy/render_config.py generates shared-host Apache and VPS Nginx/TLS/FastCGI configuration. These are alternative hosting paths; the live deployment uses Railway's dedicated Apache container configuration.
- deploy/preflight.php checks production configuration, layout, runtime and optional database/Admin readiness for packaged installations.
- DEPLOYMENT.md, VERCEL.md, RAILWAY.md and OPERATIONS.md cover hosting, secrets, recovery and rollback.
- PROJECT-REPORT.md includes the college report outline and DFDs. SCREENSHOTS.md and testing/MANUAL-CHECKLIST.md retain explicit unperformed evidence/acceptance items.

## Run and test

With Docker running, build the reviewed image and run its fixture tests from the repository root:

```sh
docker build -f deploy/railway/Dockerfile -t commerce-api:railway-review .
python deploy/railway/run_container_smoke.py
php deploy/railway/test-edge.php
python -m unittest discover -s deploy/tests -v
```

The fixture runner removes only its uniquely named owned containers, network and volume. It does not touch a configured application database. No generated password, bearer/reset token or SQL backup is printed.

## Remaining operator acceptance

The demonstration is deployed; institutional acceptance remains incomplete. Complete a real scheduled Student examination from the actual Vercel UI, native tab/fullscreen/clipboard behavior and accessibility checks, redacted report screenshots, and a provider-approved production database plus private-storage/config backup with an isolated restore. Do not mark human checklist cases as passed from automated analogues. The selected manual recovery mode needs a private operator identity-verification process; automatic email delivery is optional and has not been exercised with a real provider.

The Railway API and MySQL Backups pages were inspected: new snapshots require Pro on this account, and the MySQL volume reports no backups. No upgrade was selected. An alternative authorized private export and isolated restore is still required for production backup acceptance.

Keep the examination dataset separate from the existing project's other app. Do not restore into either live database or expose MySQL publicly to simplify a backup. Review current-plan availability before scheduling exams. PHP 8.2 requires a tested upgrade before its 2026-12-31 security-support deadline.
