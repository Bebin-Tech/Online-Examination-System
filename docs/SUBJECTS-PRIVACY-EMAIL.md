# Subjects, leaderboard privacy and email recovery

## Subject metadata

Authenticated Student `GET /exams` and `GET /exams/{id}` include `subjects`, a deduplicated array of subjects from active, non-deleted questions. Subject filtering does not remove other subjects from a mixed exam's tags. No prompts, options or grading secrets are included. Cards, the dashboard's next/continued exam and instructions show these tags.

## Optional leaderboards

All existing and new users default to `leaderboard_opt_in=false`. Student Profile & settings contains an explicit consent checkbox and Save action. `PATCH /auth/me` accepts a strict JSON boolean, independently of the existing optional name update:

```json
{"leaderboard_opt_in":true}
```

The response is the usual envelope with `data.user.leaderboard_opt_in`. GET `/auth/me`, registration and login return this field too. Admins cannot join; arbitrary account IDs and role changes remain rejected. Consent changes are audited without credentials.

Student-only `GET /leaderboard?page=1&per_page=20` returns `items`, `pagination`, `your_rank`, `opted_in` and `server_now`. The maximum page size is 20. Only active consenting students with submitted/expired attempts participate. Each public row contains exactly `rank`, `display_name`, `attempts`, `average_percentage`, `best_percentage`, `is_you`. No emails, account IDs, answers or attempt identifiers are published. Scores average all completed attempts, including timeouts; ties use best percentage then stable internal account order. This compares different exams and is not a standardized academic ranking.

Opting out removes the student from Student and Admin leaderboards on subsequent reads. Academic reports, aggregates, grading and administrators' authorized access to results remain intact. Responses use the existing no-store security headers.

## Additive database upgrade

Back up the examination database using the institution's approved private export process before production changes. Run `php backend/bin/migrate.php` from the repository root with the backend environment configured. Railway's existing pre-deploy preparation runs this automatically. It uses an advisory lock and atomic additive MySQL 8 DDL, adding only the default-off preference and its boolean check constraint. Repeated runs validate the existing column and do nothing. It refuses the first upgrade while unexpired active exams exist. It never imports sample data or changes grades/answers. Rolling back application code can retain this compatible extra column.

## Existing Resend account, no additional subscription

The existing HTTPS Resend mail adapter and encrypted, volume-backed recovery queue are retained. Railway Free/Trial/Hobby blocks outbound SMTP: use HTTPS delivery. Configure privately on the existing `commerce-exam-api` service:

- `MAIL_TRANSPORT=resend`
- `RESEND_API_KEY`: a sending-only key restricted to the existing verified sending domain
- `MAIL_FROM_ADDRESS`: a sender on that verified domain
- `MAIL_FROM_NAME=Commerce Exam Portal`
- `RESET_DELIVERY=queued`
- `RUN_WORKERS=true`

Keep the existing `JWT_SECRET`, `STORAGE_PATH=/data`, HTTPS `FRONTEND_URL` and exact CORS origin. Enabling the supervised worker uses the existing service and credits, and may prevent idle sleeping; it does not create a subscription or another service. Stay within the existing Resend account's sending limits. Do not buy an upgrade or use the testing sender for arbitrary students.

The queue retries transient delivery errors with stable provider idempotency keys. Tokens are single-use, expire, and are stored as digests in MySQL; encrypted queued messages are private. Public forgot-password responses do not reveal account existence. Password reset revokes old sessions. Never expose API keys, reset links or mail bodies in logs, git or chat.

Before declaring email active: verify the sender/domain and current free quota, install secrets privately, redeploy with workers enabled, request recovery for an owner-controlled account, verify provider delivery and inbox receipt, and complete the one-use reset flow privately. Until then keep `MAIL_TRANSPORT=manual` and `RUN_WORKERS=false` so the app honestly shows administrator-assisted recovery.

## Verification

`python backend/tests/run_auth_smoke.py --with-security` exercises isolated MySQL migration/replay, real authenticated consent persistence/withdrawal, strict boolean validation, inactive-user exclusion, ranking privacy/pagination, subject list/detail, and the existing auth/reset/timer/grading/concurrency/security scenarios. SQL fixture output is file-backed to avoid intermittent Windows MySQL pipe truncation.

Run PHP unit tests from `backend` using `php vendor/bin/phpunit`. From `frontend`, run `npm test -- --maxWorkers=2`, `npm run lint`, `npm run test:deploy`, then an audited `npm run build:vercel` with the production `VITE_API_BASE_URL`, followed by `npm run test:ui-build`. Live Resend delivery remains a separate account-configuration acceptance check.

References: [Railway outbound networking](https://docs.railway.com/networking/outbound-networking), [Resend sending domains](https://resend.com/docs/dashboard/domains/introduction), [Resend API keys](https://resend.com/docs/dashboard/api-keys/introduction).

## Release acceptance — 5 December 2026

Commit `02943b9` was pushed to GitHub main. The existing Railway API deployment `b2c90d82-42ac-4d7b-a322-68a26bd414a3` succeeded with the additive migration and readiness check. Vercel serves the new leaderboard module and `/leaderboard` hard refresh returns HTTP 200. Neither hosting plan was upgraded.

Verification passed: 346 isolated HTTP/database/CLI checks; 60 PHP unit tests (144 assertions); 203 React tests; ESLint; PHP syntax/PSR-12 checks for changed source; 7 deployment checks; audited release build and UI artifact checks (largest chunk 446.07 kB). The 320px browser review of privacy settings and leaderboard empty state showed no horizontal document overflow; the original viewport was restored.

The live disposable Student #4 verified login, Accountancy/Economics metadata on list and detail, persisted opt-in then opt-out on profile reload, authenticated leaderboard access and safe public row fields. It created no attempts and was left opted out. Positive ranking inclusion and removal with actual completed results were verified in the isolated MySQL suite. Existing students, credentials, attempts and grades were not changed by these live checks.

Resend had no verified domain, and the owner confirmed that they do not own one. The selected domain-free alternative is now active: Brevo Free, a verified existing email sender, HTTPS delivery and supervised queued dispatch on the existing Railway service. A restricted private key was installed after explicit owner approval. Both Brevo Delivered status and actual Gmail Inbox receipt passed on 5 December 2026. See [BREVO-EMAIL.md](BREVO-EMAIL.md) for deployment and acceptance evidence. No domain, plan upgrade or paid add-on was purchased. No API key, password or reset token is included in this report.
