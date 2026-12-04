# Phase 2 — layouts and public pages

## Delivered

- Responsive public header and footer, mobile navigation drawer and persisted theme controls.
- Landing page with a clearly labeled illustrative score card, six subjects, four features, a three-step guide, keyboard-operable FAQ and account CTAs. No fabricated testimonials, users or live statistics.
- Split-screen sign-in, registration, forgot-password and reset-password pages. The brand illustration is built in React/CSS and requires no external image service.
- React Hook Form/Zod inline errors, password visibility, a descriptive password-strength meter, loading buttons and server error/rate-limit feedback.
- Student shell with topbar, profile menu, desktop navigation, phone bottom navigation and a drawer linking to examination updates. No notification count is invented.
- Administrator shell with persisted collapsible sidebar, breadcrumbs, searchable workspace navigation and a mobile navigation drawer. It links to implemented routes. Analytics and audit-log destinations are added with their actual pages in Phase 5.
- Distraction-free examination shell. The existing exam page still owns its timer, progress, autosave, resume and submission behavior until its Phase 4 redesign.
- Explicit 404 and 403 pages, route error recovery and a session-expired dialog. Existing role guards continue to prevent unauthorized page rendering.
- Separate route chunks for landing, authentication and workspace shells.

## Source files

Paths are relative to the repository root; each contains complete code.

| File | Responsibility |
| --- | --- |
| `frontend/src/layouts/PublicLayout.jsx` | Public navigation, mobile drawer, footer |
| `frontend/src/layouts/AuthLayout.jsx` | Responsive form/brand composition |
| `frontend/src/layouts/WorkspaceLayouts.jsx` | Student, administrator and exam shells |
| `frontend/src/components/Layout.jsx` | Selects the correct existing route shell |
| `frontend/src/pages/Landing.jsx` | Public landing content |
| `frontend/src/pages/Auth.jsx` | Four API-connected authentication forms |
| `frontend/src/features/auth/PasswordField.jsx` | Visibility and strength feedback |
| `frontend/src/pages/StatusPage.jsx` | 404, 403 and route failure states |
| `frontend/src/styles/portal.css` | Theme-aware page and layout styling |
| `frontend/src/routes/router.jsx` | Public layout and lazy route integration |
| `frontend/src/routes/SessionBoundary.jsx` | Session expiry notification |
| `frontend/src/test/PublicPages.test.jsx` | Authentication and shell regression tests |
| `frontend/src/test/AuthRecovery.test.jsx` | Email/manual recovery contract checks |
| `frontend/index.html` | Portal title and theme metadata |

## API and security behavior

All authentication requests retain their existing endpoints and payloads. The Axios instance and JWT storage remain unchanged. Registration creates student access only. The password rule remains a minimum of twelve characters and a maximum of seventy-two UTF-8 bytes; the strength indicator provides guidance without imposing extra character-class requirements.

Reset tokens are captured from the URL fragment, removed from browser history and submitted only to `/auth/reset-password`. A missing/invalid token never produces a reset request. Forgot-password responses distinguish administrator-assisted recovery from configured email delivery without revealing whether an account exists.

Regression testing found and fixed a sign-in redirect race: the immediate signed-in render now preserves the same validated return destination as the submit handler. Administrator login still routes to `/admin`; external destinations remain rejected by `safeReturn`.

The session-expired dialog does not claim that unsaved local answers survived. It explains that answers already saved to the server remain stored, and that examination time continues to elapse.

## Run and test

From the repository root:

```powershell
cd frontend
npm run dev -- --port 5176
```

Open http://127.0.0.1:5176/. Public routes are `/`, `/login`, `/register`, `/forgot-password`, `/reset-password` and `/403`; an unknown URL shows the 404 page. The development-only `/design-system` showcase remains available.

The public pages render without a backend. To submit real forms or open protected workspaces, run the existing PHP/MySQL backend or use the existing approved `VITE_API_BASE_URL` configuration. Browser QA in this phase did not create accounts, send recovery emails or reset production passwords; automated tests exercise those requests with isolated mocked responses.

```powershell
npm run lint
npm test
npm run test:deploy
npm run build
```

Validation: 130 frontend tests and 7 deployment checks passed; ESLint and the production build passed. Browser review covered desktop 1280×900 and phone 390×844, light/dark mode, mobile drawer/theme access, empty-form validation, registration form layout, invalid reset recovery, keyboard FAQ activation and absence of browser console errors on reviewed routes.

The student and admin content inside the new shells is still the existing implementation. Full content redesign and dark-mode QA proceed in phases 3–5. This phase is saved locally for review; it is not published to the live Vercel site.
