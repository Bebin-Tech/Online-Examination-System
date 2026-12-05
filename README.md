# Online Examination System for Commerce Students

React 18 + Vite frontend, PHP 8.2 REST API, MySQL 8 database. Development proceeds in user-approved phases.

## Current status

- Phase 0: requirements, architecture, flows, ER diagram, API plan, and risks completed in [docs/PHASE-0-PLAN.md](docs/PHASE-0-PLAN.md).
- Phase 1: database schema and realistic commerce samples completed. Setup, integrity rules, and checks are in [database/README.md](database/README.md).
- Phase 2, Part 1: PHP API foundation, authentication/profile endpoints, password reset delivery, and Admin CLI bootstrap completed. See [backend/README.md](backend/README.md) and [docs/api.md](docs/api.md).
- Phase 2, Part 2: Student exam discovery, start/resume, revisioned saves, server deadlines, snapshot grading, results/statistics, and CLI expiry finalization completed. See [docs/PHASE-2-PART-2.md](docs/PHASE-2-PART-2.md).
- Phase 2, Part 3: Admin authoring, CSV preview/import, filtered results, CSV/PDF exports, Student activation, dashboard statistics, and audit review completed. See [docs/PHASE-2-PART-3.md](docs/PHASE-2-PART-3.md).
- Phase 3: security review/hardening completed, including production transport/proxy rules, ingress throttles, encrypted reset-mail queue, private logs, and regression checks. See [docs/PHASE-3-SECURITY.md](docs/PHASE-3-SECURITY.md).
- Phase 4: Student frontend completed: responsive auth/profile pages, dashboard, exam discovery, save/resume/timed submission, results, and answer review. See [frontend/README.md](frontend/README.md) and [docs/PHASE-4-STUDENT.md](docs/PHASE-4-STUDENT.md).
- Phase 5: Admin frontend provides performance charts, exam/question authoring, CSV preview/import, filtered results with CSV/PDF exports, attempt review, and Student activation. See [docs/PHASE-5-ADMIN.md](docs/PHASE-5-ADMIN.md).
- Phase 6: exam integrity warnings, scoped copy/cut/paste/context-menu controls, authenticated retry-safe event logging, and Admin activity counts are implemented. See [docs/PHASE-6-INTEGRITY.md](docs/PHASE-6-INTEGRITY.md).
- Phase 7: PHPUnit auth/grading/timer tests, extended React timer tests, complete Postman collection, dependency-free replay, coverage map, and manual acceptance checklist are delivered. See [testing/README.md](testing/README.md) and [docs/PHASE-7-TESTING.md](docs/PHASE-7-TESTING.md).
- Phases 0–7 are complete. Phase 8 has deployed the [Vercel frontend](https://online-examination-system-black-gamma.vercel.app) and [Railway API](https://commerce-exam-api-production.up.railway.app/api/v1/health) on existing plans without an additional subscription. React Router v7 is installed. The isolated production schema and first Admin are initialized. Live Admin login and protected Admin reads passed; student registration is enabled and temporary bootstrap secrets have been removed. Production was initialized without sample exams; a labeled two-question QA exam is now published for live acceptance; live autosave/resume/submission/grading are verified; automatic timeout submission is verified; production backup/restore remains an acceptance check before institutional use. See [deployment status and operator setup](docs/RAILWAY.md).

## Database quick start

Use MySQL 8.0.16+ and import [database/database.sql](database/database.sql) into a new empty database. It includes ten tables, three exams, 36 questions, and 144 options covering Accountancy, Economics, Business Studies, Taxation, Auditing, and Banking. Import [database/schema.sql](database/schema.sql) instead for a clean database without sample content.

No login credentials are shipped. Use [backend/bin/create-admin.php](backend/bin/create-admin.php) to bootstrap an Admin and POST /auth/register to create Students. Keep database exports and source files outside the web document root.

From the project root, run the checks that require no database:

```powershell
python database\build_database.py --check
python database\check_seed_math.py
```

See [database/README.md](database/README.md) for Windows CLI/phpMyAdmin import steps and executable MySQL constraint checks. Secrets, dependencies, and temporary local test databases are excluded by .gitignore.

## API quick start

After importing the database and installing PHP 8.2/Composer:

```powershell
Set-Location backend
composer install
php bin/init-env.php
```

Edit backend/.env with your database settings, then run `composer serve`. Readiness is at http://127.0.0.1:8000/api/v1/health. See [backend/README.md](backend/README.md) for the XAMPP virtual host, hidden-password Admin provisioning, mail setup, and executable checks. Public web roots must expose backend/public only.

Run `composer install` in backend/ to install the locked dependencies. The complete regression command from the repository root is `python backend/tests/run_auth_smoke.py --with-security` and uses its own disposable database/storage. Automatic production password-reset delivery uses the queued-mail worker; the current deployment uses automatic Brevo Free HTTPS delivery without a domain purchase or plan upgrade, as documented in [docs/BREVO-EMAIL.md](docs/BREVO-EMAIL.md).

## Student frontend quick start

With the configured PHP/MySQL API running, open a second terminal:

```powershell
Set-Location frontend
npm ci
Copy-Item .env.example .env
npm run dev
```

Open http://127.0.0.1:5173. The default Vite proxy connects to the API at http://127.0.0.1:8000. For XAMPP, change `API_PROXY_TARGET` in frontend/.env to your API virtual host. Run `npm test`, `npm run lint`, and `npm run build` in frontend/. For isolated end-to-end checks, run `python frontend/tests/run_browser_smoke.py` from the repository root. These tests provision their own database and never alter the application's database.

## Admin workspace

Sign in with the Administrator provisioned through `backend/bin/create-admin.php` to open `/admin`. There are no default credentials. Administrators can create draft exams, add questions or import a validated CSV, publish schedules/settings, review/export results, and manage Student access. Students cannot access these pages or Admin endpoints.

Run `python frontend/tests/run_browser_smoke.py --suite admin` for isolated Admin browser verification, or `--suite all` for both Student and Admin journeys. The frontend needs no additional dependency or database migration for Phase 5.

## Examination activity

Active attempts display confirmed focus warnings, pending activity delivery, and an explicit fullscreen button. Browser signals support instructor review and do not automatically affect grades. Copy/cut/paste and right-click are restricted inside the active examination only. No clipboard contents are stored. The existing database schema supports this phase without migration.

Run `python backend/tests/run_auth_smoke.py --with-security` and `python frontend/tests/run_browser_smoke.py --suite all` to check the full updated API and Student/Admin/integrity journeys. The headless browser's native tab-visibility limitation is documented in the Phase 6 guide.

## Formal testing

Run `composer test` in backend/ for PHPUnit and `npm test` in frontend/ for Vitest/Testing Library. The formal test entry point is [testing/README.md](testing/README.md); it includes the API collection, requirement coverage map, and unchecked manual acceptance checklist.

```powershell
python testing/postman/build_collection.py --check
python backend/tests/run_auth_smoke.py --with-security
python frontend/tests/run_browser_smoke.py --suite all --with-collection
```

The Postman collection contains 49 requests covering all 37 backend routes. Default-safe replay uses `node testing/run_collection.mjs`; full isolated replay is included in `--with-collection`. Secrets remain in process/local run memory, and no Newman dependency is required.

## Deployment

For the requested Vercel frontend target, see [Vercel deployment](docs/VERCEL.md). Set the Vercel project Root Directory to `frontend`. The PHP/MySQL API remains on a separate suitable host; its real HTTPS URL and completed host acceptance checks are required before publication.

The approved Router v7.18.7 upgrade passes the full Student/Admin/integrity regression suite and clears the former npm audit findings. [Railway is selected for the backend](docs/RAILWAY.md), with a Docker PHP/Apache service, persistent private storage, supervised workers, and private MySQL 8. The current-plan configuration uses Brevo Free HTTPS recovery email with a verified existing address; actual Gmail Inbox delivery is verified. No domain purchase or paid upgrade was made. The approved existing project hosts an isolated exam service/database. First Admin setup and live authentication/Admin checks are complete; live Student autosave/resume/submission/grading are verified; automatic timeout submission is verified; production backup/restore acceptance remains pending.

Follow [the deployment guide](docs/DEPLOYMENT.md) for shared Apache hosting or an Nginx/PHP-FPM VPS. The release builder produces a private backend, a compiled public frontend, generated server configuration, and a SHA-256 manifest. It excludes local secrets, development dependencies, and test databases. A normal release fails if production dependency advisories remain; `--candidate` produces a clearly blocked review archive only.

See [operations](docs/OPERATIONS.md), [Phase 8 status](docs/PHASE-8-DEPLOYMENT.md), [college report outline](docs/PROJECT-REPORT.md), and [screenshots checklist](docs/SCREENSHOTS.md). GitHub publication provides source control; PHP/MySQL hosting is required to run the application.

## Project documentation and latest live retest

The [80-page project PDF](output/pdf/Commerce-Exam-Portal-Project-Documentation.pdf) covers the as-built system, architecture, data dictionary, API, UI, testing and operations. Its [rebuild guide](docs/report/README.md) includes rendering checks. The [latest live retest](docs/LIVE-RETEST-2026-12-05.md) verified both roles, autosave, refresh/resume, manual and automatic timeout submission, negative grading, retry safety and access control. The Student test account remains active; its two permitted QA exam attempts are now used. No application defect was reproduced.
