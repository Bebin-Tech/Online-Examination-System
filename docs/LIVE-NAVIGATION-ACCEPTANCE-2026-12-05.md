# Live navigation and main-page layout acceptance — 5 December 2026

Tested real Admin and Student Test sign-ins at `https://online-examination-system-black-gamma.vercel.app` against the existing Railway API. No mock adapter or database mutation was used for the live checks. Passwords, sessions and reset tokens are excluded from this report.

## Main-page layout correction

The owner's screenshot showed the expanded sidebar hiding the Exams heading and first table column. Its initial 240px overlay occupied an 80px rail. Commit `57d5b4f` makes the rail reserve the expanded width. A live keyboard check then found that a nested CSS `:has()` branch did not expand the rail for keyboard focus. Commit `3054f66` uses separate, valid hover and focus selectors and allows the Admin footer caption to wrap.

On the final public release, keyboard focus produces a 240px sidebar, a workspace beginning at 240px and a heading beginning at 272px in both roles. Pointer entry expands automatically; pointer exit closes to 80px, including after selecting a route. No manual collapse button remains. The main content stays outside the sidebar. The corrected footer fits its available width.

## Admin desktop checks

Real login reached the administrator overview. Overview, Exams, Question bank, Results, Students, Analytics, Audit log and Settings all navigated successfully. At 1280px, every reviewed main page had sidebar right/workspace left at 240px and heading left at 272px, without document overflow. Hover entry, pointer exit, route selection and keyboard-visible focus passed. The final keyboard correction was verified again after deployment.

A 950px desktop check with the actual long administrator display name also fit: document client/scroll widths were both 935px, and header client/scroll widths were both 695px with the sidebar expanded.

## Student desktop checks

Real Student Test login reached the student dashboard. Exams, My results, Leaderboard, Profile and Dashboard all navigated successfully on the final public release. Each page's expanded sidebar right/workspace left was 240px and heading left was 272px, without document overflow. Pointer exit returned the sidebar to 80px. Keyboard focus on Dashboard expanded both the panel and reserved space. The reviewed Student tab reported no browser console errors.

## Admin mobile checks

At 390px, the desktop rail was hidden and the navigation button opened the Administration drawer. All eight destinations navigated to their expected routes, and the drawer closed after each selection. Escape also closed it. Document client and scroll widths matched on every route. At 320px, the overview still fit with client/scroll widths of 305px, the rail hidden and navigation available. No exam, question, student status or password form was submitted.

## Student mobile checks

At 320px, the desktop rail was hidden and all five bottom-bar destinations remained available with their full accessible names. Exams, My results, Leaderboard, Profile and Dashboard reached the expected route and heading. Client and scroll widths matched on each page (305px with the scrollbar, 320px without it). No exam attempt was started or submitted.

## Release and limits

The final CSS correction passed ESLint, the audited Vercel release build and production UI artifact checks. Seven deployment checks passed for the spacing release; the existing sidebar implementation's 203 React tests across 23 files had already passed. These follow-up fixes changed styles only and did not require backend deployment or new account credentials.

One Student tab opened before a deployment hit the existing stale-page fallback during lazy navigation. Reloading fetched the new release and restored the page; all subsequent fresh-release route checks passed. This report verifies the final navigation/layout behavior, not uninterrupted navigation across an in-flight deployment or a physical-device/screen-reader audit.

Temporary viewport overrides were restored and the test tabs closed. Authentication audits are normal sign-in side effects; existing academic data, accounts and passwords were not changed by these tests. No hosting plan, subscription or paid add-on was changed.
