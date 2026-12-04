# Commerce Exam Portal — UI design system

All six UI phases are implemented locally. See [UI-PHASE-6.md](UI-PHASE-6.md) for final accessibility/responsive fixes, production checks, run commands and release limitations.

The administrator workspace is implemented in Phase 5; see [UI-PHASE-5.md](UI-PHASE-5.md) for routes, source files, API limits, preview and validation.

Phase 2 is also implemented. See [UI-PHASE-2.md](UI-PHASE-2.md) for the layouts, public/authentication pages, API behavior and validation details. The Phase 1 notes below describe the original foundational delivery.

The student workspace is implemented in Phase 3; see [UI-PHASE-3.md](UI-PHASE-3.md) for its files, API mapping, isolated preview and QA instructions.

The active examination is implemented in Phase 4; see [UI-PHASE-4.md](UI-PHASE-4.md) for its UI, timeout handoff fix, isolated preview and validation.

## Phase 1 delivery

The new system lives alongside the existing application. Phase 1 provides complete reusable components and a development-only interactive gallery at `/design-system`. Public, student, examination and administrator pages migrate in phases 2–5. Existing page layouts are not redesigned in this phase. The existing Axios client, JWT handling, endpoints, grading and examination coordinator remain authoritative.

The installed React Router 7 is retained from the previously approved security upgrade. Phase 1 does not change its version or routing contracts. React remains version 18.

## Run and verify

Use Node 22.12 or later. From the repository root:

```powershell
cd frontend
npm ci
npm run dev -- --port 5175
```

Open http://127.0.0.1:5175/design-system. No account or backend is needed for the gallery. Its records are clearly labeled synthetic; the gallery is excluded from the production route tree. Real pages use the existing backend configured by `VITE_API_BASE_URL`.

```powershell
npm run lint
npm test
npm run test:deploy
npm run build
npm audit
```

## Source map

All paths below are relative to `frontend/`.

```text
tailwind.config.js
src/
  components/
    ui/
      Primitives.jsx       Buttons, fields, radio cards, tabs, cards, progress
      Overlays.jsx         Radix dialogs, drawers, confirmations and toasts
      index.js
    shared/
      ThemeProvider.jsx    Persisted theme, system preference, reduced motion
      Reveal.jsx           Optional subtle entrance for non-exam content
      Patterns.jsx         Search, filters, states, breadcrumbs, CSV dropzone
      DataTable.jsx        Sorting, pagination, selection, column preferences
      Navigation.jsx       Brand, theme controls, sidebar, topbar, bottom nav
      ExamControls.jsx     Controlled timer and question navigator
      ChartCard.jsx        Line, bar, donut and radar charts with data tables
      index.js
  features/
    auth/api.js
    student/api.js
    student/demoData.js     Synthetic development-gallery fixtures only
    exam/api.js
    admin/api.js
  layouts/DesignSystemLayout.jsx
  pages/DesignSystem.jsx
  hooks/usePreference.js
  store/theme.js
  lib/api.js                Reuses the existing api/client.js instance
  lib/utils.js
  routes/router.jsx
  styles/
    tokens.css
    components.css
    showcase.css
  test/
    DesignSystem.test.jsx
    DesignTokens.test.js
    FeatureApi.test.js
```

Import the new UI barrel using its explicit path, for example `../components/ui/index.js`. The existing `components/UI.jsx` must not shadow it on case-insensitive Windows filesystems.

## Short style guide

### Color

Values are HSL channels stored in CSS custom properties, consumed as `hsl(var(--primary))` or Tailwind classes such as `bg-primary text-primary-foreground`. Never use a surface color as a foreground without its paired foreground token.

| Purpose | Light | Dark | Usage |
| --- | --- | --- | --- |
| Primary | `239 67% 48%` | `237 95% 78%` | Main action, selected navigation, focus |
| Accent | `174 73% 27%` | `171 63% 63%` | Calm progress and secondary emphasis |
| Canvas | `220 33% 98%` | `224 35% 9%` | Application background |
| Surface | `0 0% 100%` | `224 30% 13%` | Cards, dialogs and tables |
| Foreground | `224 38% 17%` | `220 30% 95%` | Primary text |
| Supporting text | `220 17% 40%` | `220 18% 72%` | Descriptions and metadata |

Use `success`, `danger`, and `warning` with their `*-foreground` tokens. Pair state color with text and an icon or shape. Keep subtle decorative borders separate from the stronger `--input-border` needed to identify controls. Token tests enforce 4.5:1 for sampled text pairs and 3:1 for input boundaries against card surfaces; this is not a claim of complete application WCAG certification.

### Type and spacing

Inter is self-hosted in weights 400, 500, 600 and 700. Use 48px display, 32px page title, 24px major heading, 20px section title, 16px body/control text, 14px supporting text and 12px metadata. Keep body line height generous. Display text scales down on phones.

Use an 8px spacing rhythm: 8, 16, 24, 32, 48 and 64px. A 4px adjustment is allowed inside compact badges and icon groups. Controls use 12px corners; cards and dialogs use 16px corners. Use quiet shadows and borders to express grouping. Page compositions in later phases use a responsive 12-column grid; the gallery uses content-driven demonstration grids.

### Components and behavior

- Use one primary action per decision. Secondary is bordered, ghost is low emphasis, danger is reserved for destructive actions. Loading preserves the action label and disables repeated activation. `asChild` supports routing links.
- Fields always have visible labels. RHF can receive their forwarded refs; pass Zod messages into `error` and help into `hint`. Date and DateTime controls use native accessible pickers and receive local input values; convert to the API timezone explicitly at page boundaries.
- RadioCard uses native radio semantics. Group it in a fieldset with a legend. Checkbox supports mixed selection.
- Dialog and Drawer use Radix focus management, Escape dismissal and accessible titles. Supply a description. ConfirmDialog keeps errors visible and supports async retry; the cancel action receives initial focus.
- DataTable supports local rows or server pagination through `{page, pageSize, total}`. For server mode, `onPageChange` must fetch that page; use controlled sort plus `onSort` for server sorting. Supply stable row IDs and a unique preference key per table. First-cell buttons provide keyboard access to row details; the rest of the row also opens details when clicked outside another control.
- FileDropzone validates extension, file count and size. It selects a CSV only; mapping, row validation and actual imports belong to phase 5.
- Charts use consistent semantic tokens and expose exact values in an expandable data table. They do not animate examination content.
- CountdownTimer receives `remainingMs` from the existing server-synchronized coordinator. It does not create a separate deadline. `null` means loading, zero can emit `onExpire` once. A page must still perform server-authoritative submission; the shared component alone does not submit an attempt.
- QuestionNavigator exposes answered, marked and current states through accessible labels and shapes as well as colors. Page state supplies selection and saved-answer status.
- ThemeToggle switches light/dark; ThemePreference also supports system mode. Preferences persist locally and tolerate unavailable storage. Table visibility and sidebar expansion use separate preference keys.
- Scope new layouts with `cep`. New tokens and component styles coexist with legacy styles during migration. Verify dark mode on each page when it migrates.

### Accessibility and motion

Use visible focus rings, semantic buttons, native inputs, explicit icon-button labels, 44px touch targets, a skip link, labeled regions and scrollable table containers. Use 200ms transitions and respect system reduced motion through CSS and MotionConfig. Do not add entrance animation to the examination screen. Loading, empty and error states must preserve context and offer a useful next step.

The gallery contains examples of every shared family. Automated interaction tests cover keyboard tabs, dialog focus restoration, confirmation failures, table identity, theme persistence, CSV limits, timer expiry and navigator labels. Manual browser review covers desktop and a 390×844 phone viewport in both themes.

Implementation references: [Radix Dialog](https://www.radix-ui.com/primitives/docs/components/dialog), [Motion accessibility](https://motion.dev/docs/react-accessibility).

## Data policy and next phases

Feature API adapters call the existing API client. They never silently substitute demonstration data after a request fails. Use skeletons while loading, an honest empty state without records, and an error state with retry after failure. Rank, streak, time per question and other metrics must be supported by actual API data or explicitly shown as unavailable; never fabricate production statistics.

1. Tokens and shared components — this delivery.
2. Public/student/admin/exam layout shells, landing and authentication pages.
3. Student dashboard, exam discovery, instructions, results and profile.
4. Examination screen integrated with the existing timer, autosave and submission coordinator.
5. Administrator pages, editors, import and analytics supported by the API.
6. Full responsive, accessibility and integration QA.

See [UI-WIREFRAMES.md](UI-WIREFRAMES.md) for the required pre-implementation page wireframes.
