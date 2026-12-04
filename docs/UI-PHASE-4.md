# Phase 4 — examination screen

## Delivered

The active examination now uses the shared design system and the [predefined examination wireframe](UI-WIREFRAMES.md). The PHP endpoints, server grading, JWT rules and `AttemptSession` coordinator are unchanged.

- Sticky examination title, server-synchronized countdown and answered progress; amber at five minutes, red at one minute, without per-second screen-reader announcements.
- Large question text, native radio cards, marks and negative-marking information, and keyboard selection using 1–4 or A–D. Shortcuts ignore modifiers, repeats, text fields and open dialogs.
- Mark for review, clear answer, Previous/Next and a collapsible desktop navigator. Phone users get a labeled bottom-sheet navigator and fixed, safe-area-aware Previous/Next controls.
- Question position is saved by user/attempt in session storage. Answer state, question/option order, revisions and the deadline remain server controlled. Storage restrictions do not prevent answering.
- Explicit saving, saved, pending and failed-save states. Offline status retains pending choices in the current tab and explains that the timer continues.
- Submission confirmation with answered/unanswered/review counts and pending-save information; errors stay visible, repeated submission is deduplicated, and result navigation waits for a successful response.
- Conflict recovery requires explicit confirmation before discarding local choices. Navigation is blocked until pending answers save or the student chooses to stay.
- Recorded tab/fullscreen warnings use a focus-managed dialog and a real logged count. Activity sync errors are separate from answer-save errors. Repeated identical events still produce new warnings.
- No question entrance animation, decorative navigation or unrelated workspace controls appear during an active examination. Theme is inherited from the workspace.

## Files

Paths are relative to the repository root and contain complete code.

| File | Responsibility |
| --- | --- |
| `frontend/src/pages/ExamRoom.jsx` | Examination UI and coordinator integration |
| `frontend/src/features/exam/components.jsx` | Save state, notices, activity and submission summary |
| `frontend/src/styles/exam.css` | Desktop/phone layout, sticky controls and theme styling |
| `frontend/src/components/ui/Overlays.jsx` | Optional close-focus hook for navigator selection |
| `frontend/src/utils/integrityQueue.js` | Local warning sequence/type metadata for the dialog |
| `frontend/src/features/exam/preview.js` | Isolated sample attempt, revisions, events and grading |
| `frontend/.env.exam-preview` | Non-secret opt-in preview flags |
| `frontend/src/main.jsx` | Development-only preview loading and banner |
| `frontend/src/test/ExamRoom.test.jsx` | Real-coordinator component regression tests |
| `frontend/src/test/ExamPreview.test.js` | Simulator isolation, safe payloads and grading tests |

## Timing, saving and the fixed race

`useAttempt` still autosaves every ten seconds, ticks against the monotonic server-time anchor and resynchronizes clean attempts on focus, reconnection and a thirty-second interval. The shared CountdownTimer only displays that remaining time. It never creates another deadline or grades an attempt.

The UI also flushes pending choices when navigating questions. A failed save retains its exact revision/payload for safe replay. “Saved” is not shown while a save or connection error needs attention. Refresh only promises to recover answers acknowledged by the server; unsaved choices remain in the current tab.

A new component regression reproduced an existing edge case: a manual submission could be waiting for a save when time expired. If that save then failed, automatic submission reused the same failing operation and never reached finalization. The UI now waits for the manual operation to settle before invoking the automatic path. If manual submission succeeded, the coordinator returns its existing result; if it failed, timeout finalization still reaches the server. The coordinator continues to deduplicate requests and the server remains authoritative.

Activity requests are best effort and are never awaited before saving or grading. Timeout closes answer inputs and relevant dialogs, attempts the final save, and then finalizes. If the final save cannot be confirmed, the result transition retains the existing lost-save warning. Failed submission remains explicit and offers retry; no client-calculated grade is presented as a server result.

Warning sequence/type fields are local UI metadata only; the event endpoint payload remains unchanged. Browser-reported activity is context for review and does not automatically change grades.

## Run against the real API

```powershell
cd frontend
npm run dev
```

Sign in normally, open an available examination, agree to the rules and start. The UI uses the existing `/attempts/{id}`, `/attempts/{id}/answer`, `/attempts/{id}/submit`, `/attempts/{id}/integrity` and `/attempts/{id}/events` endpoints. Real results continue to come from `/attempts/{id}/result`.

## Run the isolated examination preview

```powershell
cd frontend
npm run dev -- --mode exam-preview --port 5178
```

Open http://127.0.0.1:5178/attempts/202?run=1.

The explicit development-only mode intercepts all requests. Only sample attempt 202 accepts local answer, activity and submission operations; other mutations remain blocked by the student preview adapter. It never falls through to a live service. Sample state persists in this tab's session storage so refresh/resume is reviewable. The real PHP backend and production attempts are not touched. Answer keys are omitted from the sample active-attempt payload and are returned only after sample submission.

Useful sample scenarios:

| URL query | Behavior |
| --- | --- |
| `?run=2` | Fresh thirty-minute sample attempt |
| `?exam_case=timeout&run=1` | Twelve-second automatic-submission check |
| `?exam_case=expired&run=1` | Attempt already at the deadline |
| `?exam_case=save-error&run=1` | First save fails; retry retains the same revision |
| `?exam_case=conflict&run=1` | First save conflicts; explicit discard/reload is required |
| `?exam_case=submit-error&run=1` | First submission fails, then retry succeeds |
| `?exam_case=slow-activity&run=1` | Activity replies take five seconds; grading remains independent |

Change `run` to start a fresh sample for a scenario. These are local UI verification fixtures, not substitutes for production server grading tests. Production builds exclude the preview module and markers.

## Validation

Completed: all 167 frontend tests passed with two workers, all 7 deployment checks passed, and lint, formatting and the production build passed. A built-JavaScript scan confirmed that preview session, record and examination markers are excluded. An initial fully parallel run hit the existing admin form test's five-second limit; the complete two-worker rerun passed without changing that test or its timeout.

```powershell
npm run lint
npm test -- --maxWorkers=2
npm run test:deploy
npm run build
```

Component tests mount the real attempt coordinator and activity hook with an isolated transport. They cover server timer rendering, ten-second autosave, save retry and revision replay, shortcuts, marking/clearing, navigation and focus, question-position resume, submit confirmation, double-submit protection, pending-submission locks, automatic finalization, lost final saves, retry, stalled activity, conflicts, offline retention, repeated warnings and blocked navigation. The manual-save-at-deadline regression fails before the handoff fix and passes afterward.

Browser QA used the isolated preview in both themes and a 390×844 phone viewport. An answer and review mark survived autosave plus refresh; question position was restored and the countdown continued. Manual submission produced 0.50/8 (6.25%) for one correct, two wrong and five skipped answers. A separate twelve-second attempt automatically finalized with 1.75/8 (21.88%), two correct, one wrong and five skipped answers, including the answer chosen in its final seconds. The navigator drawer, confirmation summary, selected-answer styling and page width were reviewed; no console errors appeared on those reviewed routes.

These changes are local for phase review. Phase 5 redesigns administrator pages next.
