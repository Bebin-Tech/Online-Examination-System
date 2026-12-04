# Manual acceptance checklist

All boxes start unchecked. Automated tests are listed in `TEST-MATRIX.md`; they do not constitute a signed human acceptance run. Record an outcome and evidence for every case performed. Do not record passwords, bearer/reset tokens, clipboard contents, or real Student personal data in evidence.

## Run record

| Field | Record during execution |
| --- | --- |
| Date/time and timezone | Tester enters the actual run time |
| Tester / reviewer | Assigned operator and acceptance reviewer |
| Build/source identifier | Exact reviewed checkout or release identifier |
| Browser/version and OS | Exact browser/device combination used |
| Viewport / input | Desktop/mobile dimensions, keyboard/touch/assistive technology |
| API/frontend origins | Actual local or staging endpoints |
| Dataset | Disposable database; published available/upcoming/closed exams and generated accounts |
| Evidence directory | Private screenshots/reports with secrets excluded |
| Result notation | Pass / Fail / Blocked / Not run, with defect reference where needed |

## Preparation

- [ ] P01 — Use a disposable local/staging database and generated Student A, Student B, and Admin accounts. Confirm no production database or real recipient is targeted.
- [ ] P02 — Prepare an available exam, a future exam, a closed exam, an exam closing before its duration, an attempt-limit-one exam, and an exam with negative marking. Verify server UTC and displayed local schedule labels.
- [ ] P03 — Keep normal browser tabs and a second independent browser profile available. Prepare offline/throttled network controls and the valid/invalid CSV samples. Record exact marking expectations before taking an exam.

## Authentication and access

- [ ] A01 — Register with valid and invalid values (including mismatched confirmation and long Unicode passwords). Expect field errors, no role selection, and sign-in after successful registration.
- [ ] A02 — Sign in with correct/incorrect credentials. Repeated failures must show a generic error then lockout/Retry-After without exposing account existence. Retry after the lockout ends.
- [ ] A03 — Open Student and Admin URLs while signed out. Expect sign-in. As a Student, directly open `/admin` and call an Admin endpoint; expect dashboard redirection and API 403.
- [ ] A04 — In Student B's independent profile, request Student A's attempt/resume/result/integrity/event endpoints. Expect 404 and no foreign answer/order/score/count information.
- [ ] A05 — Update name and change password. Refresh with the replacement session; expect continued access. Old sessions and the old password must fail. Verify name/email rendering and password-manager behavior.
- [ ] A06 — Request reset for known/unknown emails. Expect the same generic response. In the test transport/provider, open the link; the fragment must disappear from the address bar. Reset once, reject replay/expiry, and reject the old session/password. Mark real provider delivery separately if not configured.

## Examination timer, save, and submit edge cases

- [ ] E01 — Browse and filter exams. Future/closed/exhausted exams must not start; an available exam must require confirmation. Canceling confirmation must not create an attempt.
- [ ] E02 — Begin and inspect network responses as a Student. Expect a stored start/deadline/order and no correct-option IDs, explanations, or grading keys before submission.
- [ ] E03 — Select answers and review flags; wait for “All answers saved.” Refresh mid-exam. Expect the same attempt/order/answers/review flags and a reduced timer; the timer must not restart.
- [ ] E04 — Change a selection and immediately attempt refresh/close before autosave. Expect an unsaved-work warning where the browser supports it. Cancel, save, then refresh. Do not claim browser/OS termination guarantees delivery.
- [ ] E05 — Navigate between questions and clear an answer. Expect correct navigator states and confirmed server saves. Edit again during a slow save; the newer choice must remain pending and eventually persist.
- [ ] E06 — Open the same attempt in two tabs; save different values. Expect the stale tab to pause editing and require explicit reload of the saved version. Canceling reload must retain its unsaved local choices.
- [ ] E07 — Disconnect during a save. Expect visible unsaved/error state and retained local choices. Reconnect and retry; no duplicate revision may overwrite newer edits or silently clear pending work.
- [ ] E08 — Leave the page through in-app navigation with pending work. Cancel once; then save and leave. Expect the timer to continue and the active attempt to resume from the dashboard.
- [ ] E09 — Move the browser/system wall clock forward/backward. The displayed timer must continue from elapsed server-synced time. Put the device to sleep or background it, then return; it must catch up or resync without extending the server deadline.
- [ ] E10 — Start shortly before the exam closing time. Expect the deadline to be capped by closing time, even when the stated duration is longer.
- [ ] E11 — Let time expire with saved answers, then repeat with an unsaved edit and a delayed/offline connection. Expect answering to stop, an honest submission/retry state, and grading of server-received answers. A failed activity log must not invent or block a grade.
- [ ] E12 — Reach the deadline/grace boundary using controlled staging fixtures. Expect acceptance only within server rules; answers after grace are rejected. Refresh/access must finalize expired attempts consistently.
- [ ] E13 — Cancel manual submit, then confirm with unanswered/reviewed items. Expect pending saves first, no edits after finalization, exact correct/wrong/unanswered counts, and negative marking consistent with prepared expectations.
- [ ] E14 — Double-click submit or repeat the same submit request, including after refresh. Expect the same final score and submission time, one attempt record, and no duplicate grading.
- [ ] E15 — Complete an attempt-limit-one exam and try to restart. Expect a refusal. An already active attempt must resume rather than consume another slot.
- [ ] E16 — Review the result and subject breakdown at desktop/mobile sizes. Verify explanations, selected/correct options, signed deductions, total floor at zero, pass threshold, chart/table equivalence, and usable horizontal scrolling.

## Browser integrity and accessibility

- [ ] I01 — In a normal, non-headless browser, switch tabs, minimize/restore, and switch mobile apps while answering. Expect visible warnings and confirmed server counts after returning. Record environmental false positives for instructor context; no automatic score/disqualification change is permitted.
- [ ] I02 — Enter fullscreen using the app button, exit with native Escape, and repeat rapidly. Expect one exit event per observed transition. Unsupported/denied fullscreen must allow answering with a clear message. Normal submission/navigation cleanup must not create a new exit warning.
- [ ] I03 — Select question text and use actual keyboard/menu copy/cut/paste/right-click actions. Expect restriction only inside the active exam, no clipboard-content collection, and eventual recorded counts. Repeat on result/profile/Admin pages; normal behavior must return.
- [ ] I04 — Disconnect before activity delivery, refresh, reconnect, and inspect counts. Expect same-UUID retry de-duplication and honest pending/error status. Sign out and confirm the tab's queued metadata/session is cleared.
- [ ] I05 — Use keyboard-only navigation, zoom, reduced-motion settings, and a screen reader. Verify labels, field errors, focus outlines, dialog focus/escape, question navigation, timer readability, and announced save/warning states.

## Admin authoring, import, reporting, and Student management

- [ ] M01 — Create a draft and edit schedule/marks/pass percentage/attempt limits/shuffling. Reject inverted dates, excess precision, and invalid penalties. Publishing an empty/invalid question set must fail with no partial write.
- [ ] M02 — Create/edit four distinct options with exactly one correct answer. Test duplicate/missing options and invalid overrides. Verify immutable historical attempt review after later authoring changes.
- [ ] M03 — Preview a valid UTF-8 CSV and files with invalid headers, malformed quotes, duplicate options, invalid correct letters, and oversized content. Expect row errors, no import on preview/failure, and confirmed all-or-nothing commit. File/exam changes invalidate the preview.
- [ ] M04 — Interrupt a create/import response. Expect an uncertain-response warning and no invitation to blindly create another copy. Inspect the library/audit before trying again.
- [ ] M05 — Apply search/exam/Student/subject/outcome/UTC-date filters, sort, and pagination. Refresh/back navigation must preserve applied report state. Unapplied edits must not silently affect exports.
- [ ] M06 — Export filtered CSV/PDF and open them in the institution's spreadsheet/PDF viewer. Verify contents, dates, formula neutralization, readability, and row limits; limits/errors must prompt filter narrowing rather than return a fake file.
- [ ] M07 — Deactivate a Student with an active browser session and a reason. Expect immediate session denial, preserved attempts/results, continuing deadlines, and an audit record. Reactivate and sign in afresh; old tokens must remain invalid.
- [ ] M08 — Review finalized attempt activity counts as an Admin. Expect context alongside the unchanged grade. No events must not be presented as proof of continuous focus.
- [ ] M09 — Cancel/delete/archive content. Confirm cancellations preserve records, published exams cannot lose their last valid question, catalog removal preserves historical snapshots, and all mutations/exports are audited.

## Collection and release acceptance

- [ ] C01 — Import collection/environment into Postman. Run default mode and verify only safe readiness/anonymous GET checks execute. In a disposable database, explicitly enable mutations and run the workflow using local secrets; do not sync/export tokens or passwords.
- [ ] C02 — Record any failed/blocked/manual-only case with a reproducible defect and a reviewer decision. Do not mark unperformed cases as passed because an automated analogue exists.
- [ ] C03 — Before institutional use, verify current dependency audits, real HTTPS, routing/rewrite, CORS, secrets, database permissions/backups, and the configured recovery mode in the target environment. The Router v7 upgrade and demonstration deployment are recorded in docs/PHASE-8-DEPLOYMENT.md; their automated checks do not constitute human acceptance. Manual operator recovery does not require email delivery.
