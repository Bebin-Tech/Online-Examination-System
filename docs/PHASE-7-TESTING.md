# Phase 7 — Testing deliverables

## Plan and delivery

Add formal PHPUnit authentication/grading/timer tests, retain and extend the meaningful Vitest/Testing Library exam tests, deliver an importable API request collection, and create a manual edge-case acceptance checklist. Verify the artifacts against the working isolated PHP/MySQL/React stack. Stop before Phase 8 deployment and final documentation.

## Complete files and behavior

| Repository path | Responsibility |
| --- | --- |
| `backend/composer.json`, `composer.lock` | Locked PHP 8.2-compatible PHPUnit 11.5 development dependency and `composer test` / `test:unit` commands |
| `backend/phpunit.xml` | Unit-suite bootstrap, source selection, warning/risky/deprecation failure rules |
| `backend/tests/phpunit/bootstrap.php` | Composer-only unit bootstrap; no `.env` loading or database connection |
| `backend/tests/phpunit/Fixtures/CommerceSnapshot.php` | Deterministic commerce snapshot with subjects, marking, options, and explanations |
| `backend/tests/phpunit/Unit/AuthTest.php` | JWT roles/identity/expiry/claims/algorithm/tampering, password hashing/validation, privilege-field rejection |
| `backend/tests/phpunit/Unit/GradingTest.php` | Decimal grading, negative marks, exact pass boundaries, signed subject totals, safe presentation |
| `backend/tests/phpunit/Unit/TimerTest.php` | Opening/closing schedule, duration/close deadline cap, midnight precision, grace equality and microsecond-after expiry, terminal attempts |
| `backend/src/Services/AttemptTimer.php`, `AttemptService.php` | Shared production timer decisions extracted without changing the API contract; PHPUnit exercises the same policy used by start/resume/answer/expiry paths |
| `frontend/src/test/useAttemptTimer.test.jsx` | Real timer/autosave hook rendered with Testing Library and controlled monotonic clocks |
| `frontend/src/test/ExamRoom.test.jsx`, other existing test files | Exam interaction/confirmation/timeout, revision concurrency/retry, integrity lifecycle, Admin guards/authoring/import contracts |
| `testing/postman/Commerce.postman_collection.json` | Complete Postman v2.1 collection with 49 named requests covering 37 backend method/path routes |
| `testing/postman/Local.postman_environment.json` | Default-safe local environment with empty secret values and mutation opt-in disabled |
| `testing/postman/sample-questions.csv` | Valid commerce CSV for preview/commit examples |
| `testing/postman/build_collection.py` | Deterministic artifact generation/check and backend route coverage validation |
| `testing/run_collection.mjs` | Dependency-free replay of this trusted collection's requests and assertion/script subset; no stored credentials or result dumps |
| `testing/package.json`, `package-lock.json` | Convenience replay/artifact-check scripts with no npm dependency tree |
| `frontend/tests/run_browser_smoke.py` | Optional `--with-collection` runs the collection with generated Admin credentials against its private API after browser journeys |
| `testing/README.md` | Full prerequisites, unit/integration/browser/collection commands, isolation boundaries and evidence guidance |
| `testing/TEST-MATRIX.md` | Requirement-to-automated/manual evidence map |
| `testing/MANUAL-CHECKLIST.md` | Human acceptance record and unchecked preparation/auth/exam/integrity/Admin/release cases |

There is no database migration. PHPUnit is a development dependency; production installation will use `composer install --no-dev`. The collection replay uses Node built-ins and is deliberately limited to the scripts shipped in this collection. It is not a general Postman/Newman runtime or an untrusted-code sandbox. An initially evaluated Newman dependency was removed before delivery because its dependency tree introduced advisories; no Newman package remains in the delivered testing lockfile.

## Tests implemented

PHPUnit checks Student/Admin JWT claims, tampering and unapproved algorithms, expired/future/excessive-lifetime tokens, token-version constraints, cost-12 password hashes, upgrade detection, null/byte/codepoint password boundaries, exact confirmation, and mass-assignment rejection. Real authentication/reset/session/role behavior remains covered by HTTP/MySQL tests rather than being mocked as proof of authorization.

Grading tests use stored snapshot values and integer decimal arithmetic. They cover all-correct, all-unanswered, mixed negative marking, negative raw total with zero final floor, exact threshold, displayed-rounding versus unrounded pass/fail, zero penalties, signed subject scores, invalid snapshots, and stripping correct-answer keys from the safe attempt response even after finalization.

Timer tests exercise the shared policy for inclusive opening/exclusive closing, deadline capping by exam close, preservation of UTC microseconds across midnight, and inclusive transport-grace equality followed by expiry one microsecond later. Terminal attempts cannot reopen. React timer tests cover elapsed monotonic time, local wall-clock jumps, missed background ticks on focus, ten-second autosave, dirty-answer protection during resync, zero clamping, thirty-second clean resync, and removal of intervals/listeners. The existing ExamRoom tests cover confirmation, radio/review/navigation interactions, disabled answering at timeout, automatic submission, and visible retry states.

The Postman collection captures temporary tokens/IDs as local run variables. Full mutation workflows require explicit opt-in and a disposable database. It exercises Student answers/event/submission idempotency, results/password replacement/denials, Admin authoring/CSV/report downloads/access changes/audits, and cleanup of its own generated authoring records. The two recovery examples are skipped without explicit recovery opt-in and a real email token; reset flows are independently exercised by the HTTP/browser tests. The supplied environment contains no credentials. The default replay sends only two safe GET requests.

## Verification evidence

- **51 PHPUnit tests / 118 assertions passed**, with no skipped/risky/warning/deprecation failures.
- **66 Vitest/Testing Library tests passed** across nine files, including seven new real timer-hook lifecycle cases.
- **320 HTTP/database/CLI checks passed** after the production timer extraction.
- The existing **88 focused PHP regression checks** also passed (authentication, grading/presentation, and security).
- **31 browser scenarios passed in the combined run**: 13 Student, 12 Admin, and six integrity scenarios, with no uncaught browser errors in those journeys.
- **47 collection requests / 145 assertions passed**, with exactly two optional recovery examples skipped. The default-safe replay passed **two requests / seven assertions**, with every mutation skipped.
- The generated collection passed the **official Postman v2.1 JSON schema**. Its deterministic generator confirmed all **37 API routes** have sample coverage.
- **65 PHP files passed syntax checks**, and PSR-12 completed cleanly. Composer's PHPUnit command and the production frontend build are also checked as described in the run guide.
- The delivered `testing` package/lock has zero npm dependencies and its audit reported zero vulnerabilities. Installing the locked PHPUnit dependencies reported no Composer security advisories.

The native tab-switch case remains manual: headless Chrome on this host reports background tabs as visible, so the browser suite explicitly simulates the visibility transition and reports that limit. Fullscreen entry/exit uses the real browser API. The manual checklist starts unchecked; it does not turn automated analogues into human sign-off. Real provider delivery, native-device/assistive-technology checks, and production hosting behavior are not certified by these local runs.

The existing React Router v6 advisories remain a **Phase 8 deployment gate**. Tests do not resolve those upstream findings or authorize publication.

## Run and test

From `backend`, run `composer install` then `composer test` or `composer test:unit`. From `frontend`, run `npm ci`, `npm test`, `npm run lint`, and `npm run build`. From the repository root:

```powershell
python testing/postman/build_collection.py --check
python backend/tests/run_auth_smoke.py --with-security
python frontend/tests/run_browser_smoke.py --suite all --with-collection
```

The browser command requires Chrome, a free port 5173, MySQL binaries, PHP PDO MySQL, and installed frontend/backend dependencies. It supplies generated credentials in memory to the collection runner and shuts down its owned stack afterward. See `testing/README.md` for exact prerequisites, alternative binary/browser paths, JUnit output, and Postman import instructions.

Say `next` to begin Phase 8: deployment configuration and final project documentation. No deployment has occurred in Phase 7.
