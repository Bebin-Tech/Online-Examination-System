# Phase 7 test suite

The suite tests the actual PHP services, real HTTP/MySQL behavior, rendered React interactions, and Student/Admin browser journeys. All automated integration runners create private disposable databases and generated credentials; they do not modify application `.env` files or an existing application database. No default Admin password is shipped.

## Prerequisites

- PHP 8.2 with PDO MySQL, DOM, XML, XMLWriter, mbstring, and OpenSSL; Composer dependencies installed from `backend/composer.lock`.
- Node 22.12+ and the frontend dependencies installed using `npm ci` in `frontend`.
- Python 3.10+, MySQL 8 binaries, and Chrome for the isolated browser runner. `--browser msedge` selects Edge; explicit binary-path flags are documented in `frontend/README.md`.
- Port 5173 must be free for browser integration checks. Shut down your own Vite dev server first. The runner refuses to take over an occupied port.

No additional npm package is required in `testing`: its collection replay uses Node built-ins. Its package and lockfile provide convenient scripts only. PHPUnit 11.5 is the compatible major for the required PHP 8.2 runtime; it is a development dependency and must not be installed in production with `--no-dev` deployments.

## Run PHPUnit

From `backend`:

```powershell
composer install
composer test
composer test:unit
```

`test:unit` adds TestDox output. `backend/phpunit.xml` finds the tests under `backend/tests/phpunit/Unit`. The bootstrap loads Composer only, does not load `.env`, and never creates a database connection. Authentication tests generate their signing secret in memory. The timer policy is shared with `AttemptService`, so changing a grace-boundary comparison affects both the unit test and actual API behavior. No sleep-based timer tests are used.

Optional JUnit output, after creating the target directory:

```powershell
New-Item -ItemType Directory -Force ..\.local\test-reports
composer test -- --log-junit ..\.local\test-reports\phpunit.xml
```

When using this workspace's optional local tool installations, replace `php` with `.local/tools/php82/php.exe` and Composer with `.local/tools/composer.phar`, adjusting `..` from the backend working directory. These tools are not bundled production dependencies.

## Run React tests

From `frontend`:

```powershell
npm ci
npm test
npm run lint
npm run build
```

`npm run test:watch` enables interactive Vitest. The exam page, revision coordinator, integrity queue/listeners, Admin role/authoring/import controls, and real timer/autosave hook all have tests. The timer harness uses fake monotonic clocks and explicit server timestamps, including a wall-clock jump, missed background ticks, ten-second autosave, thirty-second resync, deadline clamping, and cleanup after unmount.

## Run HTTP/MySQL checks

From the repository root:

```powershell
python backend/tests/run_auth_smoke.py --with-security
```

This runs authentication, Student timing/grading, concurrency, Admin authoring/export, security, mail-worker, and integrity scenarios against a new MySQL instance and real PHP HTTP server. Diagnostics stay under ignored `.local/auth-smoke-*`. MySQL and PHP stop on success or failure. The legacy focused PHP scripts remain available as `composer test:auth`, `composer test:attempts`, and `composer test:security` in `backend`; PHPUnit is the formal Phase 7 suite.

## Run browser journeys and the API collection together

From the repository root:

```powershell
python frontend/tests/run_browser_smoke.py --suite all --with-collection
```

This runs Student, Admin, and integrity journeys, then replays the Postman collection against the same isolated API. Generated credentials are passed through child-process memory, never shell arguments or tracked files. The runner captures desktop/375px mobile screenshots, verifies downloads and database/audit persistence, and stops every owned server. Use `--suite student`, `--suite admin`, or `--suite integrity` for narrower browser checks. A complete result and the private diagnostic directory are printed. `--hold` retains the preview until its printed stop-file path is created.

The installed headless Chrome keeps background tabs marked visible. The integrity browser check explicitly reports this and simulates visibility transitions to exercise the real application handler/server delivery. Actual Fullscreen API entry/exit is tested. Native tab switching, Escape behavior on each supported device, assistive technology, and real SMTP-provider delivery still require the manual checklist; automated checks do not certify those items.

## Postman artifacts and default-safe replay

Import `postman/Commerce.postman_collection.json` and `postman/Local.postman_environment.json` into Postman. The collection uses the official v2.1 format and contains 49 named requests covering all 37 backend method/path routes. Run the complete collection with the Collection Runner so generated Student credentials, tokens, and IDs remain temporary local run variables. They are not saved to collection/environment variables. Do not export runtime responses, credentials, or tokens to source control.

The supplied environment has `allow_mutations=false` and blank secrets. By default, the complete replay sends only readiness and anonymous-profile-denial GET checks. Login, registration, writes, password changes, CSV commits, and account activation are skipped. To exercise full workflows, use a disposable database, set `allow_mutations=true`, and supply the provisioned Admin email/password as local environment values. Set `csv_file` to the full path of `sample-questions.csv`, or select the CSV file directly in Postman's file-upload control. Set `include_csv_commit=true` to import the sample row. An available published exam must exist; the collection chooses an available item from the first catalog page. The isolated runner supplies rolling schedules.

The Student workflow creates a generated Student, starts/answers/submits an exam, checks idempotent replays, reads results, changes its generated password, and checks unauthorized access. The Admin workflow creates its own draft/question, previews/imports CSV, publishes it, reads/export results, toggles access for the generated Student, reads audits, and removes only its generated question/exam. Returning its exam to draft before deletion works whether CSV commit was enabled or skipped. Student records/attempts and soft-deleted authoring records remain in the disposable database; the collection does not promise to delete every fixture.

Recovery requests require `include_recovery=true`. Reset additionally requires the real single-use token from the generated email in `reset_token`. The automated replay intentionally skips these two examples; the HTTP/browser suites separately exercise reset delivery, expiry, single use, and session revocation. Use an approved local test transport rather than contacting real recipients from a test collection.

Check deterministic generation and route coverage from the repository root:

```powershell
python testing/postman/build_collection.py --check
```

Regenerate artifacts after adding/changing routes with `python testing/postman/build_collection.py`. This checks each method/path against `backend/routes/api.php`; it does not infer successful HTTP execution from the presence of a sample request.

For default-safe replay against a running local API:

```powershell
node testing/run_collection.mjs
```

The base URL defaults to `http://127.0.0.1:8000/api/v1`. Override `COLLECTION_BASE_URL` in the current process environment if needed. `COLLECTION_ALLOW_MUTATIONS`, `COLLECTION_ADMIN_EMAIL`, `COLLECTION_ADMIN_PASSWORD`, and `COLLECTION_INCLUDE_CSV_COMMIT` are consumed only in memory. Prefer the isolated `--with-collection` runner rather than putting passwords in shell commands or committing them to an environment file.

The dependency-free replay helper implements only the Postman APIs used by this repository's collection: local variables, pre/post scripts, skipRequest, JSON/multipart bodies, bearer headers, and the assertion methods in its scripts. It is not a general Postman/Newman runtime. It executes only this fixed trusted collection path; Node's `vm` is not an untrusted-code security boundary. The collection also passes the official Postman JSON schema; schema validation and HTTP replay are separate checks. No Newman dependency is delivered.

## Evidence and release gate

See `../docs/PHASE-7-TESTING.md` for verified counts and file inventory, `TEST-MATRIX.md` for requirements coverage, and `MANUAL-CHECKLIST.md` for human verification. The existing React Router v6 dependency advisories remain a production deployment gate. Phase 7 does not publish the app, change its stack, or replace the deployment/security decisions required in Phase 8.
