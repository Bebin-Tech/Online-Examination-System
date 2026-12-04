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

A subsequent signed-in Student UI run passed dashboard and empty performance states, exam discovery/search empty state, protected-page refresh with search/session persistence, results empty state, and redirection from /admin to the Student dashboard. No browser console errors were recorded. At that Student run, no exams were published, so a timed attempt could not start; a labeled QA examination was subsequently published during the Admin run below. The session was a Student account rather than the separately bootstrapped Admin; a scoped read-only lookup identified the existing Admin login for private sign-in without changing roles or credentials. Timed Student attempts, reports containing completed live attempts, Student activation mutations and native tab/fullscreen/accessibility acceptance remain pending. Admin authoring/reporting checks completed subsequently are listed below. Personal account identifiers are excluded from this record.

## Live Admin UI verification and repaired defect

The owner privately signed into the existing Admin account. The live run verified:

- Dashboard empty-performance state and required exam-title validation.
- Draft exam creation with negative marking, two-minute duration, two-attempt limit and shuffling.
- Server rejection of publishing an exam without questions; refresh confirmed it remained draft.
- Manual Accountancy question creation, subsequent editing and persistence.
- Valid Economics CSV preview, explicit confirmation and a single committed imported question.
- Invalid correct-option CSV: row 2 error, no import action, and nothing imported.
- Valid exam publication and persisted schedule/settings in the exam library.
- Report empty state, applied exam filter and persistence after a protected-page refresh.
- Live CSV and PDF downloads. The CSV contained its 11-column header with no result rows; the 19,969-byte PDF had a PDF signature and end marker. Printed PDF layout and reports with completed live attempts remain unverified.
- Student management listing without changing any real account's access.

Live testing found that duplicate answer options prevented saving silently. React Hook Form nests the array-group error under options.root when option children are registered; the editor previously rendered only options.message. The editor now renders either shape. A rendered-form regression first reproduced the missing message, then passed after the fix and verified saving after correction. All 69 React tests, seven Vercel deployment tests, lint and the audited production build passed. The fix was pushed as 19a7f7e and verified on the deployed editor: the duplicate-option message appeared, correcting the option allowed saving, and the library still contained exactly two questions.

The retained synthetic exam is #1, titled QA LIVE TEST - Commerce workflow - Not for assessment. It has two questions, two minutes, two allowed attempts, 40 percent pass threshold, shuffled question/options, two marks per correct answer, and wrong-answer penalties of 0.50 for Accountancy and 0.25 for Economics. Its schedule is Dec 3, 2026 00:00 through Dec 11, 2026 23:59 in Asia/Calcutta. A server-clock check showed the browser-default opening time was still in the future, so only this test exam was deliberately opened earlier. No attempt had been started at the end of that Admin run; the subsequent Student run is recorded below. Archive this QA content after acceptance; it must not be treated as an institutional assessment.

## Timeout recovery and live Student attempt

An interrupted exam-details request had hit the frontend's 15-second timeout. Subsequent backend probes returned readiness in 0.41 to 0.62 seconds, and service logs showed the exam detail succeeding on retry. The evidence does not establish one persistent database failure or prove the exact cause of the earlier transient delay. To handle startup/network interruptions, commit 618d826 gives safe GET/HEAD requests a 45-second default and one cancelable retry for timeouts, network errors and transient 502/503/504 responses. Nontransient failures are not retried. Short Retry-After delays are honored; long delays remain explicit retries. POST/PUT/DELETE retain the 15-second default and are never automatically replayed. Server-side exam deadlines are unchanged.

Thirteen focused API recovery tests cover bounded retry, cancellation, mutation refusal, nontransient failures, timeout overrides and Retry-After. All 82 React tests, seven deployment tests, lint and the audited production build passed. Vercel reported 618d826 Ready / Current in Production, and a fresh live exam-details load succeeded.

The owner had already completed attempt #1 during the interruption; that existing result was preserved and observed as raw -0.50, final 0/4, one wrong and one unanswered. The controlled live run used the one remaining permitted attempt, #2:

| Check | Observed result |
| --- | --- |
| Start | Confirmation created attempt #2 with a two-minute server timer. |
| Autosave | Selected the correct Accountancy answer and marked it for review; without navigation or Save now, the status changed from an unsaved change to All answers saved. |
| Refresh/resume | Reload retained attempt #2, selected answer, review flag and question/option order. Countdown continued from 01:49 to 01:38 instead of restarting. |
| Navigation save | Selected an intentionally wrong Economics answer and navigated back; Saving answers completed and both questions remained answered. |
| Confirmation cancellation | Keep reviewing preserved the active attempt, both answers and the decreasing timer. |
| Submission | Save and submit finalized before timeout and navigated to the server-verified result. |
| Grading | One correct, one wrong, none unanswered: Accountancy +2, Economics -0.25, total 1.75/4, 43.75 percent, Passed against 40 percent. The review flag did not affect marks. |
| Answer review | Finalized review showed the chosen wrong answer, correct Economics answer and explanation. |
| Persistence | Refresh retained 1.75/4 and 43.75 percent. Opening /attempts/2 redirected to its result rather than reopening editing. |
| Attempt limit | Exam details showed 0 of 2 attempts left and a disabled Unavailable button. |

No browser console errors were recorded during the controlled run. The result page was left available for the owner. No real account was deactivated, no prior result was deleted, and no paid plan or subscription was added. Automatic timeout submission, native fullscreen/clipboard/accessibility checks, populated Admin report exports and production backup/restore remain separate unperformed acceptance items. A bounded retry improves transient recovery; it cannot guarantee availability when the hosting plan or network is unavailable.

## Automatic-timeout follow-up

Review found that ExamRoom awaited activity-queue delivery before calling the save/submit coordinator. A stalled telemetry request could therefore delay automatic submission after the countdown reached zero. A rendered-component regression reproduced the problem: answers were disabled but submission was never called while logging remained pending. The fix starts best-effort activity delivery without awaiting it; the queue retains its own retry state, and the answer save/finalization path proceeds immediately. This applies to both manual and automatic submission and does not change server deadlines or grading.

A second regression checks explicit retry after a timeout submission loses its response: already saved answers remain confirmed, the submitting lock clears, and retry submits without repeating a save. All 84 React tests, seven deployment tests, lint and the audited production build passed after this fix. These automated checks do not yet establish a live countdown-to-auto-submit run. The original Student has exhausted both allowed QA attempts; a separate clearly labeled QA Student with unused attempts is being prepared for the live expiry test, preserving the existing result history.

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

The demonstration is deployed; institutional acceptance remains incomplete. The core scheduled Student flow from the actual Vercel UI is now verified. Complete automatic timeout submission, native tab/fullscreen/clipboard behavior and accessibility checks, populated Admin reports, redacted report screenshots, and a provider-approved production database plus private-storage/config backup with an isolated restore. Do not mark human checklist cases as passed from automated analogues. The selected manual recovery mode needs a private operator identity-verification process; automatic email delivery is optional and has not been exercised with a real provider.

The Railway API and MySQL Backups pages were inspected: new snapshots require Pro on this account, and the MySQL volume reports no backups. No upgrade was selected. An alternative authorized private export and isolated restore is still required for production backup acceptance.

Keep the examination dataset separate from the existing project's other app. Do not restore into either live database or expose MySQL publicly to simplify a backup. Review current-plan availability before scheduling exams. PHP 8.2 requires a tested upgrade before its 2026-12-31 security-support deadline.
