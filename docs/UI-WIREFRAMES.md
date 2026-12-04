# Commerce Exam Portal — page wireframes

These compositions are specified before implementing the actual pages in phases 3–5. The Phase 1 gallery demonstrates components only.

## Student dashboard

Desktop uses a twelve-column grid; primary content spans eight columns and supporting insights span four.

```text
+-------------------------------------------------------------------+
| Commerce       Dashboard  Exams  Results       Notifications Theme Me|
+-------------------------------------------------------------------+
| Good morning, [name]                 [Explore examinations]        |
| A clear view of your progress.                                     |
| [Exams taken]   [Average]   [Best score]   [Supported fourth metric] |
|                                                                   |
| [Continue exam: title · remaining time · saved status     Resume]   |
|                                                                   |
| Available / Upcoming (8 columns)    | Performance trend (4 columns) |
| [Subject · status] [Subject · ...]  | [Line chart + exact values]   |
| [Title           ] [Title       ]  |                               |
| [Time/Qs/passmark] [Rules       ]  | Subject strengths              |
| [View details   ] [View details ]  | [Radar/bar + exact values]     |
|                                                                   |
| Recent results                                      [View all]    |
| Exam                          Date        Percentage       Status |
+-------------------------------------------------------------------+
```

On phones: compact topbar; greeting; two-by-two statistics; resume banner; single-column exam cards; trend and subject insights; recent results; bottom navigation for Dashboard, Exams, Results and Profile. The resume banner appears only when the API confirms an active attempt. The fourth statistic uses supported data, such as available exams, until a real rank or streak exists.

## Examination screen

No application sidebar, public navigation or decorative motion. The existing coordinator controls remaining time, saved answers, resume and final submission.

```text
+-------------------------------------------------------------------+
| Accountancy foundations                  Time remaining  24:18     |
| Question 7 of 30                 [============..........] 12 saved |
+-------------------------------------------------------------------+
| [Offline/retry warning only when applicable]                       |
|                                                   | Questions     |
| Question 7 · 2 marks · Medium                     | [1][2][3][4]   |
|                                                   | [5][6][7][8]   |
| Large readable question text, including safe       | ...           |
| formatted content and tables when provided.        | Answered      |
|                                                   | Unanswered    |
| [A] Answer radio card                              | Marked        |
| [B] Answer radio card                              | Current       |
| [C] Answer radio card                              |               |
| [D] Answer radio card                              | Summary       |
|                                                   | 12 answered   |
| [Mark for review]  [Clear answer]                  | 3 marked      |
| Saved / Saving / Not yet saved                     |               |
| [Previous]                             [Next]      | [Submit exam] |
+-------------------------------------------------------------------+
```

On phones: sticky title/timer/progress header, full-width question and options, sticky Previous/Next controls with safe-area padding, and a Questions button that opens a bottom-sheet navigator. Submit remains explicit and reachable. A confirmation dialog summarizes answered, unanswered and marked questions; it must not dismiss lost-save warnings. Countdown turns amber at five minutes and red at one minute without continuous live-region announcements.

Keyboard shortcuts 1–4/A–D apply only outside text fields and dialogs; arrows/native radio navigation remain usable. The existing autosave interval and server deadline are preserved. Refresh resumes the same attempt. At zero, submission must run through the existing idempotent flow; retry and pending states must not display a false successful result. Tab-switch warnings and connectivity banners use real attempt events.

## Administrator overview

Sidebar occupies its own desktop rail. Main content uses a twelve-column grid with charts and activity arranged for scanning.

```text
+---------------+---------------------------------------------------+
| Commerce      | Overview / Workspace        Search  Theme Profile |
|               +---------------------------------------------------+
| Overview      | Overview                           [Create exam]   |
| Exams         | Students  Exams  Attempts  Avg score  Pass rate     |
| Question Bank | [ KPI ]  [ KPI ] [ KPI ]  [ KPI ]    [ KPI ]        |
| Results       |                                                   |
| Students      | Attempts over time (8 cols) | Pass / fail (4 cols) |
| Analytics     | [Line + data table]         | [Donut + data table] |
| Audit Log     |                                                   |
| Settings      | Average by exam (8 cols)    | Difficulty (4 cols)  |
|               | [Bar + data table]          | [Supported metrics] |
|               |                                                   |
| [Collapse]    | Top performers              | Recent admin actions|
|               | Student · Exam · Score      | Event · actor · time|
+---------------+---------------------------------------------------+
```

On phones: the sidebar becomes an accessible navigation drawer; the topbar shows a menu button and page title. KPIs wrap into two columns, charts stack, tables retain labeled horizontal scrolling, and row details open a drawer. Unsupported aggregate metrics show clear unavailable states rather than fixture values. Actions and audit entries reflect actual API responses.
