# Dashboard and clarity improvements

This pass addresses the post-deployment UI review while retaining the existing REST endpoints and server grading/timing behavior.

## Changed

- Continue-exam banners now precede the four metrics. Students without an active attempt see a real open exam with a Start exam link to its instructions; otherwise they see a clear no-open-exams notice and the next known opening time.
- Metrics link to the student's result history. The generic completion caption is replaced with the actual percentage-point change between the latest two results. A single result invites a second attempt before comparison; no class rank or improvement is fabricated.
- Display names capitalize word initials without rewriting stored profile details or deliberate internal casing. Passed-attempt captions handle singular/plural.
- The available status chip reads **Open**, and visible application copy consistently uses **exam**. User-authored titles, database names, routes and endpoint contracts are preserved.
- The exams section link aligns with the bottom of its title group. Cards remain responsive and the mobile bottom navigation remains in place.
- Charts reserve 56px for their y-axis plus an 8px left margin, so **100%** remains visible. Sparse progress lines label their score dots. The dashboard uses a dashed pass-mark series obtained from each immutable result's actual exam settings, supporting mixed pass thresholds instead of assuming 40% for every exam.
- A short-history hint invites more exams before interpreting a trend. Subject strengths and recent results with outcome chips remain available below the main action.
- A result is labeled **No answers submitted** only when its review or answer counts confirm that all questions were skipped. A zero score alone never triggers that label. Zero-score summary rows fetch their own immutable result before showing the note.
- The notification bell shows actual unread open-exam notices from `/exams`. Opening the drawer acknowledges the displayed openings; a changed opening time produces a new notice. Read state is scoped to the account/device. Polling is once per minute while visible and online, plus focus/visibility refresh, and stops with the student layout. Up to 100 open exams are listed with a link to the full catalogue. No browser push permission or email provider is implied.
- A code-native SVG favicon and social title/description metadata are included. The existing description, custom 404, session-expired dialog, HTTPS API configuration, CSP and SPA rewrites remain intact.

## Existing functionality retained

The sticky amber/red timer, tappable answer cards, A–D/1–4 shortcuts, save indicator, offline notice, desktop/mobile question navigator, rules agreement, score ring, review filters, subject charts and Print/save PDF flow already exist. Administrator KPI/donut views, paginated/filterable results and column chooser, question preview, exam wizard, sampled question correctness and audit log also remain operational. Real option shuffling was verified during the live acceptance run.

## Data and configuration boundaries

The current catalogue does not return per-exam subjects. Cards use real subject metadata when supplied, or the selected subject filter; otherwise they retain an honest Commerce/Mixed subjects label. Six subject styles are available. A backend catalogue metadata extension is required to show precise tags for every unfiltered card; subjects are not guessed from exam titles.

Email password recovery needs a configured delivery provider and verified sender. The existing deployment uses operator-assisted recovery, so this UI pass does not promise an email was sent or purchase a subscription. A student leaderboard with a privacy opt-out needs persistent backend consent and authorized ranking data. No public ranking or cosmetic-only opt-out was introduced. Existing administrator-only top-performer reporting remains private to administrators.

## Validation and run commands

The full React suite passed **200 tests in 23 files**, including six new regressions for name/plural display, zero-score classification, actual score deltas, next/resume ordering, pass-mark data and notification acknowledgement/reopening. Existing exam save/timeout/submit regressions remain included. The sidebar submission action is called **Review and submit**, distinguishing it from the sticky header's **Submit exam** while keeping terminology consistent.

Desktop dark and mobile light previews were reviewed. The complete 100% tick, dashed pass mark, aligned section link, early continue action, live notice list and count acknowledgement were checked. The phone page had equal client/scroll widths, with no console errors on reviewed routes.

From `frontend`:

```powershell
npm run dev -- --mode student-preview --port 5183 --strictPort
npm run lint
npm test -- --maxWorkers=2
npm run test:deploy
npm run build
npm run test:ui-build
```

The sample mode is development-only. Normal production uses the existing HTTPS API. The audited release build uses `npm run build:vercel` with the existing public API environment setting; no new secret or plan change is needed.
