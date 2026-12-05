# Live release acceptance — 5 December 2026

Tested the deployed UI release `434cc0b` against the real Vercel frontend and Railway PHP/MySQL API. No mock adapter, browser clock override or local backend was used.

## Scope and fixtures

Used the existing examination #1, **QA LIVE TEST - Commerce workflow - Not for assessment**, and a newly generated disposable student (#3). No institutional examination or existing student's answers were changed. The exam has two questions, a two-minute duration, two allowed attempts, two marks per correct answer, a 40% pass threshold, and wrong-answer penalties of 0.50 for Accountancy and 0.25 for Economics.

## Results

| Check | Live evidence | Outcome |
| --- | --- | --- |
| Registration and login | New disposable account registered; invalid password returned 401; valid API and browser login reached the real student dashboard. | Passed |
| Timed autosave | Selected the intentionally wrong Accountancy answer and marked it for review without using Save now or navigating. A subsequent server read showed revision 1, selected option 10 and review=true. | Passed |
| Refresh/resume | Refreshed attempt #3. Saved selection/review flag and shuffled option order persisted; the original deadline remained unchanged. | Passed |
| Manual submission | Selected the correct Economics answer with a pending change, then used Save and submit. The final pending answer was saved before grading. | Passed |
| Negative grading | Attempt #3: 1 correct, 1 wrong, 0 skipped; 2.00 − 0.50 = **1.50/4**, **37.50%**, not passed. Review showed the correct key only after finalization. | Passed |
| Automatic timeout | Attempt #4 had both correct answers saved at revision 2. No manual submit click or external result/finalization request was made at expiry. The browser automatically moved to its expired result page. | Passed |
| Timeout timing | Started `2026-12-05T05:36:37.604087Z`; deadline `05:38:37.604087Z`; finalized `05:38:37.913070Z`, about **309 ms after deadline**. UI elapsed time was exactly two minutes. | Passed |
| Timeout grading | Attempt #4: expired, 2 correct, 0 wrong/skipped; **4.00/4**, **100.00%**, passed. | Passed |
| Duplicate submission | Repeated submit on both finalized attempts returned the same score, state and stored submission timestamp. | Passed |
| Late answers | A new save after expiry returned 409 and did not change the grade. | Passed |
| Attempt limit | A third start returned 409 after the two completed attempts. | Passed |
| Role separation | The test student received 403 from the administrator student directory. | Passed |
| History and runtime | Both actual results appeared in My results. No browser console errors appeared during the tested flow. | Passed |

Question and option order differed between the two attempts and remained stable within each attempt. In-progress API responses contained no correct-answer flags or explanations. The server was the grading and deadline authority throughout.

## Cleanup and limits

The disposable student was deactivated after verification and its token version incremented. The two results remain for audit evidence. Its generated password/token were removed from local test state. A temporary private operator SSH key used for the separately requested administrator recovery was revoked and its files removed. No secret or reset token is included in this report or Git.

No application defect was found, so no code fix or redeployment was required for these acceptance tests. Administrator password recovery is a separate user-controlled step; an existing password cannot be recovered from its hash.

This verifies the requested login, autosave, refresh/resume, manual submission, real automatic timeout and grading paths. It does not replace production backup/restore acceptance, load testing, physical-device/screen-reader review, or the operator identity-verification process for future manual recovery.
