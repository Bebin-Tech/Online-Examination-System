# Phase 6 — Polish, accessibility and responsive QA

All six UI phases are implemented locally. This phase fixes keyboard focus and narrow-screen defects, improves chart interpretation and checks the production output. Existing backend endpoints, examination timing, saved answers and server grading remain unchanged.

## Changes

| Full repository path | Change |
| --- | --- |
| `frontend/src/components/ui/Overlays.jsx` | Dialogs, drawers and confirmation dialogs capture the ordinary opener before autofocus and return focus on dismissal. Repeated opens and React StrictMode are covered. Disconnected/disabled openers are skipped; examination-specific focus handlers retain priority. |
| `frontend/src/components/ui/Primitives.jsx` | Custom `aria-describedby` references are combined with validation/help references so contextual guidance survives an inline error. |
| `frontend/src/hooks/usePageTitle.js`, `frontend/src/routes/SessionBoundary.jsx` | Each application screen has a meaningful browser title. Titles omit record IDs, queries, reset tokens and student names. |
| `frontend/src/styles/tokens.css` | Disclosure summaries receive the shared visible focus ring. |
| `frontend/src/styles/polish.css`, `frontend/src/main.jsx` | Long formatted text wraps, row/menu action targets have a 44px minimum height, forced-color selection indicators use system colors, and the 320px public header fits without overflow. |
| `frontend/src/layouts/PublicLayout.jsx` | The narrow mobile menu retains registration/sign-in actions and offers the current workspace to authenticated users. The hero CTA remains visible when the extra header action is hidden below 360px. |
| `frontend/src/layouts/WorkspaceLayouts.jsx` | Administrator settings menu targets the settings route; the workspace breadcrumb uses the shared component's supported link property. |
| `frontend/src/components/shared/ChartCard.jsx`, `frontend/src/pages/admin/Dashboard.jsx` | Percentage axes use a fixed 0–100 domain, including radar charts. Count axes omit fractional ticks. Pass/fail donut slices use success/danger colors with textual labels. |
| `frontend/vite.config.js` | Chart math dependencies receive a separate cacheable production chunk. The warning threshold stays unchanged. |
| `frontend/scripts/check-ui-build.mjs`, `frontend/package.json` | A production artifact check enforces a 500 kB JavaScript chunk budget, rejects development fixture markers/public source maps, and checks document language/viewport metadata. |
| `frontend/src/test/AccessibilityPolish.test.jsx` | Regression tests for ordinary-opener focus restoration, StrictMode/repeated opens, examination focus overrides, combined field guidance and route titles. |

## Defects found and verified

Closing the exam submit dialog previously left focus on the document body. It now returns to **Submit exam**; closing the navigator after choosing a question still focuses that question's heading. Tests cover dialogs, drawers and alert confirmations with ordinary page buttons rather than requiring a Radix Trigger.

At 320px, the public brand, extra CTA and menu button exceeded the usable document width by about 11px after fonts loaded. The final header preserves the brand/menu, moves the extra action into the mobile menu and leaves the hero CTA in place. The final production page measured 305px scroll width against a 305px client width (the remaining viewport width is the scrollbar).

A 9.38% subject score previously used an automatically scaled chart axis near 12%, visually exaggerating the bar. The final chart shows ticks at **0%, 25%, 50%, 75%, 100%**. Exact values remain available in the chart's data table. Count charts no longer imply fractional attempts.

## Verification performed

- Full Vitest suite: **194 tests in 22 files passed**. This includes authentication, validation, autosave, resume, timeout/manual-submission coordination, grading, student/admin workflows and the six new accessibility regressions.
- After the last public-navigation/CSS adjustment, the focused accessibility, public-page and design-token suites passed **38 tests**.
- Existing deployment configuration checks: **7 passed**.
- ESLint and `git diff --check` passed.
- Production build and `npm run test:ui-build` passed. There are **44 JavaScript assets**, largest approximately **445.83 kB**. The chart component bundle is approximately **434.79 kB**, with a separate **75.31 kB** chart-math chunk; the previous chart chunk was approximately 504.60 kB. This improves chunk sizing/cache boundaries, not a claim of equivalent total transfer reduction.
- No oversized-chunk warning remains. Upstream Zod annotation notices remain informational. The artifact check found no development fixture markers or public source maps.

Browser review used the isolated student/exam and administrator modes plus the actual static production build. Desktop 1280×900, tablet 768×1024 and phone 320×740 were inspected; the prior phase also covered 390×844. Reviewed public landing/sign-in/registration, student dashboard/catalog, examination navigator and submit confirmation, submitted result, administrator wizard and reports. Both themes were reviewed.

Verified keyboard answer selection, dialog Escape/cancel focus restoration, the native skip link focusing `main`, mobile navigation, route titles and the corrected percentage chart. Representative pages exposed one main landmark and one H1, with no duplicate IDs, unnamed visible buttons, unlabeled visible form fields or broken `aria-describedby` references in the focused DOM checks. Reviewed routes emitted no browser console errors.

The sample examination was submitted locally to exercise the result transition; no live production record was changed. Preview modes intercept network requests and do not provide production credentials. All owned preview servers were stopped after QA; temporary viewport overrides were reset.

These checks are not a full WCAG certification or a physical-device/screen-reader audit. Existing contrast tests cover sampled text/control token combinations. Reduced-motion behavior is implemented through the existing MotionConfig/CSS rules; forced-colors styling was added but was not visually verified with an operating-system high-contrast session. Physical iOS/Android, VoiceOver/NVDA and production account smoke tests remain release checks.

## Run and test

From the repository root:

```powershell
cd frontend
npm ci
npm run dev
```

Use the existing API configuration and account for normal development. For isolated UI review, run one of:

```powershell
npm run dev -- --mode exam-preview --port 5180 --strictPort
npm run dev -- --mode admin-preview --port 5181 --strictPort
```

Open `/dashboard` or `/admin` on the corresponding local server. Exam preview supports local answer saving/submission; administrator preview is read-only. These flags are development-only.

```powershell
npm run lint
npm test -- --maxWorkers=2
npm run test:deploy
npm run build
npm run test:ui-build
npm run preview -- --port 5182 --strictPort
```

The last command serves the real production assets at `http://127.0.0.1:5182/` with no fixture session. Stop local servers with Ctrl+C. Run the artifact check after a fresh production build; it intentionally fails when `dist` is missing or exceeds the budget.

## Release handoff

The redesign is saved in the working tree and has not been pushed or deployed during these UI phases. API limitations (tags, per-question timing and individual integrity-event timestamps) remain documented in `UI-PHASE-5.md`. No paid plan or additional subscription was introduced. Continue with release review and the existing GitHub/Vercel deployment workflow when requested.

Chunk configuration follows [Rollup's manual chunk documentation](https://rollupjs.org/configuration-options/#output-manualchunks); the implementation is validated against the installed Vite 7 build.
