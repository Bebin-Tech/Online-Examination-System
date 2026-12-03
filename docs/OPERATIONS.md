# Operations runbook

## Backups and recovery

Before deploying or changing schema, take an encrypted MySQL backup and private storage/config backup. Use the database provider's backup tool or mysqldump with a private option file or interactive authentication; never embed a password in a shell argument. Store backups outside the document root and outside this repository. Define retention and test restoring into an isolated database. A backup is unverified until restore succeeds. Preserve user/attempt snapshots and audit records according to the institution's privacy/retention policy.

Use persistent private storage across releases. Keep .env and JWT_SECRET stable during routine deployments; encrypted reset queue entries depend on the signing secret. Replacing that secret invalidates sessions and can make pending mail unreadable. For deliberate rotation, stop registration/reset intake, drain or expire queued mail, change the secret privately, restart workers, and require sign-in again. Revoke leaked credentials immediately and investigate audit logs.

## Deployment and rollback

Prepare a new release alongside the running release. Run audits, tests, manifest checks and host preflight before switching the public/private pair together. Avoid replacing files in place while requests execute. Drain traffic and scheduled jobs during a shared-host switch; use a reviewed atomic release/symlink switch on a VPS. Preserve old assets long enough for existing tabs, or announce a maintenance window and ask Students to reload before starting. Avoid deployment during active exams.

Rollback application files only when compatible with the current schema. Never restore an older database over newly submitted attempts merely to roll back code. For schema changes, provide explicit forward/backward compatibility and a rehearsed recovery procedure. This project supplies an initial schema; it has no automatic upgrade migration engine. Resume workers and verify readiness, authentication, active attempt access, and mail delivery after a switch.

## Monitoring

Monitor HTTPS expiry/renewal, /api/v1/health, PHP-FPM availability, database connections/disk usage, worker failures, reset queue age, and expired-attempt backlog. Alert on sustained 5xx/429, unexpected Admin mutations, and repeated login lockouts. Synchronize server clocks with NTP; grading deadlines use server time.

Application logs are private. Nginx's generated access log omits query strings and client IPs; the host's default access/error logging may differ, so review it before publication. Prevent tokens/passwords from entering logs. Restrict and rotate PHP, Nginx, application and cron logs; avoid logging request bodies or Authorization headers. Audit records include sanitized actor/action metadata; browser activity signals require human interpretation and must not be treated as proof of cheating.

## Routine checks

Run production npm and Composer audits on each release and periodically after publication. Retest before dependency/runtime upgrades; do not blindly run update commands on the live server. PHP 8.2 support ends 2026-12-31. Keep the real host's packages, certificate automation, and database patched. Review Admin access, registration policy, backups, storage permissions, cron scheduling, SMTP authentication, and the unchecked manual acceptance checklist before each exam period.
