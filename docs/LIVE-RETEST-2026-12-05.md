# Live exam retest - 5 December 2026

The public Vercel frontend and Railway API were tested again using the existing
Admin and Student test accounts. The clearly labelled QA exam #1 was used;
no real assessment content was changed. The Student test account now has two
completed QA attempts, #6 and #7, consuming its two permitted attempts on this
QA exam. The account remains active and its password was not changed.

## Login and Admin review

Both accounts authenticated successfully through the API and browser. The
Admin reviewed both new results in the live UI; the marks, pass/fail outcome,
subject deductions and counts agreed with the Student view.

## Autosave and resume

Attempt #6 began at 08:50:53.049267 UTC (14:20:53 IST). A wrong Accountancy
answer was selected and marked for review without navigation or Save now.
A server read at 08:51:16.785659 UTC showed revision 1, option 10 and
review=true. Active payloads contained no correct-answer flags or explanations.
Refreshing recovered that selection, review flag and option order, while
preserving the original 08:52:53.049267 UTC deadline.

## Manual submission and negative grading

The correct Economics answer was selected and the submit dialog reported one
pending change. Save and submit flushed it before finalization. The result was
1 correct, 1 wrong, 0 skipped: 2.00 - 0.50 = **1.50/4, 37.50%, not passed**.
The Admin review retained Accountancy -0.50 and Economics +2.00.

## Real automatic submission

Attempt #7 began at 08:52:00.297809 UTC (14:22:00 IST). Both correct answers
were saved at revision 2, verified before the deadline. The page was left
running without a manual submit click or external finalization request. At
expiry the browser automatically navigated to `/attempts/7/result` and showed
the expired result: **4.00/4, 100.00%, passed**, 2 correct, 0 wrong/skipped.
The displayed elapsed time was 2m 00s.

Stored deadline: 08:54:00.297809 UTC; stored submitted_at:
08:54:00.704861 UTC, **407.052 ms after the deadline**. Subsequent Student and
Admin reads returned the same persisted grade and timestamps.

## Retry and access checks

- Repeated submissions on #6 and #7 returned the same grade, status and
  submitted_at.
- Saves after finalization returned 409 for both attempts.
- Student access to `/admin/students` returned 403.
- Admin access to the Student attempt route returned 403; the authorized
  Admin result-review route returned 200.
- Student access to a different account's attempt #3 returned 404.
- No browser console errors were captured during the tested flows.

## Outcome and limits

No new application defect was reproduced, so no application code change or
redeployment was necessary. The existing deployed release passed the requested
flows. These live checks do not establish load capacity, continuous offline
delivery, a full accessibility audit or production backup/restore readiness.
Credentials, access tokens and reset links are excluded from this report.
