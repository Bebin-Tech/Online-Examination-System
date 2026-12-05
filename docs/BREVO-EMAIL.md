# Domain-free password-reset email on the existing hosting plans

## Selected service

Brevo's Free plan includes transactional emails, 300 sends per day, no time limit and no credit card. A sender can be verified using a code emailed to an existing address. For free email addresses such as Gmail, Brevo rewrites the visible sender through its own authenticated domain. Its documentation describes this rewriting as temporary: eligibility, account activation and delivery must be verified in the actual account. No custom domain is purchased, and neither Vercel nor Railway needs a paid upgrade. Stay within the account's free limits; do not enable paid add-ons or auto-recharge.

Resend remains available if a verified domain is obtained later, but its testing domain cannot deliver password resets to arbitrary students. The deployed recovery mode is now `brevo`, with queued delivery and workers enabled on the existing Railway service. Live sender and inbox acceptance passed on 5 December 2026, as recorded below. Manual recovery remains an optional operator-controlled fallback.

## Owner-controlled setup

1. Sign in or create a Brevo Free account. The account owner must accept the service's terms and complete email/phone verification or any requested approval using truthful details. Do not import the student database or enroll students in marketing lists.
2. In Settings → Senders, Domains, IPs → Senders, add **Commerce Exam Portal** using the owner's existing email address and verify the emailed code. A custom sending domain is not required for this selected flow. Confirm transactional sending is activated; request provider review if needed rather than buying an upgrade.
3. Create a dedicated API key privately. Use the minimum available sending permissions; never put the key in a frontend variable, repository, screenshot, chat or public build log. API-key creation and account authorization remain owner-approved actions.
4. Install the key as `BREVO_API_KEY` in the existing Railway `commerce-exam-api` service. Set `MAIL_TRANSPORT=brevo`, `MAIL_FROM_ADDRESS` to the verified sender, `MAIL_FROM_NAME=Commerce Exam Portal`, `RESET_DELIVERY=queued`, and `RUN_WORKERS=true`. Keep `JWT_SECRET` unchanged so encrypted queued messages remain readable. Keep the existing `/data` volume, HTTPS frontend URL and exact CORS origin.
5. Deploy to the existing Railway service. Its supervisor dispatches mail from the persistent encrypted queue once per minute. No separate service or subscription is created. Running workers consumes the existing credits and may keep the service awake.
6. Request a password reset for an owner-controlled active account. Verify a sent/delivered event in Brevo and actual inbox receipt. Have the owner complete the reset privately, then confirm the old session is revoked and the link cannot be reused. Never claim inbox delivery solely from an HTTP 201.

Until acceptance passes, keep manual recovery active and workers disabled. If activation is rejected or the free quota is exhausted, surface the operational limitation honestly; do not purchase credit or change plans automatically.

## Implementation and security

`backend/src/Services/BrevoMailer.php` calls only `https://api.brevo.com/v3/smtp/email` with a private `api-key` header, TLS certificate/hostname verification, a ten-second timeout, no redirects and bounded response size. It submits plain-text messages with the existing single-use reset URL fragment. Provider responses and private payloads are excluded from application error logs.

The existing reset queue stores encrypted, fixed-size jobs and checks account status, token validity and expiry immediately before sending. Unknown accounts still receive identical public API responses. Rate limits, token digests, expiry, superseded-link invalidation and session revocation remain unchanged.

Retries use a stable token-derived UUID without revealing the token. Brevo's provider deduplication lasts 15 minutes. A specifically acknowledged idempotency replay completes its queue job; unrelated duplicate/validation errors remain failures. A response lost for longer than that provider window could produce another copy of the same reset email; this is not an exactly-once delivery guarantee.

## Validation

PHPUnit covers correct payloads with a free sender address, stable/distinct retry keys, acknowledged replays, rejected/unverified/limited/server responses, redirects, malformed responses, missing message IDs and credential header injection. The complete isolated HTTP/MySQL suite covers uniform recovery responses, encrypted queue dispatch, invalid/expired/reused/superseded tokens, password changes, session revocation, exam timers and grading.

Run from `backend`: `php vendor/bin/phpunit`, `php bin/lint.php`, and the Composer PSR-12 check. From the repository root: `python backend/tests/run_auth_smoke.py --with-security`. File-backed MySQL test input/output avoids intermittent Windows pipe truncation and is confined to the runner's ignored disposable directory.

Live provider activation, sender verification, credentials and inbox delivery are separate required acceptance checks; unit tests use a fake HTTPS response and send no real email.

## Live acceptance — 5 December 2026

The owner completed account, phone and action-code verification and explicitly approved creation of a restricted key and private storage in Railway. The dedicated key grants **Transactional email: All** (the narrowest UI scope supporting sending), with every other resource disabled. Its displayed expiry is 5 December 2027; Brevo also expires keys after 90 days unused. Renew it privately before expiry. No MCP key, marketing contact import, paid add-on or plan upgrade was created.

Railway deployment `eb6c556b-bc0d-4248-bb3b-4ba40485da93` succeeded and `/api/v1/health` returned ready. Configuration is `MAIL_TRANSPORT=brevo`, `RESET_DELIVERY=queued`, `RUN_WORKERS=true`, with the verified sender and a private `BREVO_API_KEY`. The existing application/database services, persistent volume and JWT secret were retained. The supervised workers now consume the existing plan credits even while idle; no additional subscription was purchased.

One disposable Student #5, using an owner-controlled Gmail plus-address, requested recovery at **07:28:26 UTC / 12:58:26 IST**. The known and nonexistent accounts received identical HTTP 202 envelopes with no reset token. At **07:29:11 UTC / 12:59:11 IST**, the worker reported `processed=2, sent=1, discarded=1, retry=0`. Later worker cycles reported no pending jobs, no retries and no duplicate sends.

Brevo recorded **Sent** and **Delivered** for the test message. The owner's Gmail browser session independently showed that message labeled **Inbox**, addressed to the disposable plus-address, with the expected portal sender name. The provider rewrote the sender through its authenticated `brevosend.com` domain, confirming the selected domain-free path. The body states a 30-minute expiry. Its reset link uses the exact production Vercel HTTPS origin and `/reset-password`, a valid 64-character token in the fragment, and no query-string token.

This live acceptance verified actual inbox delivery and link formatting; it did not change an existing account's password or consume the test reset link. The disposable account created no exam attempts and remains opted out of leaderboards. Token reuse/expiry, completed password changes and old-session revocation are covered by the existing isolated regression suite (72 PHPUnit tests / 180 assertions and 346 HTTP/database/CLI checks passed before deployment). The application retained no generated test password or email token in the repository or acceptance report.

Sources: [Brevo Free plan](https://help.brevo.com/hc/en-us/articles/208589409-About-Brevo-s-pricing-plans), [sender verification](https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email), [free-address sender rewriting](https://help.brevo.com/hc/en-us/articles/16045394674066-Troubleshooting-Domain-authentication), [transactional API](https://developers.brevo.com/reference/send-transac-email), [idempotency window](https://developers.brevo.com/changelog/2021/11/10).
