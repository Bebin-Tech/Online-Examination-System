# College project report outline

1. **Title and declaration:** Online Examination System for Commerce Students; institution, author, supervisor, academic year, originality declaration, acknowledgements.
2. **Abstract:** A browser-based assessment platform for Accountancy, Economics, Business Studies, Taxation, Auditing and Banking. React provides Student/Admin interfaces; a PHP REST API controls access, time windows and grading; MySQL persists immutable attempt snapshots and results. Describe validation evidence and acknowledge limits of browser integrity signals.
3. **Problem and objectives:** Replace manual scheduling, paper distribution and result calculation with scheduled examinations, reliable timed attempts, automatic scoring, review and administration. Discuss the target users and measurable acceptance criteria.
4. **Requirements and scope:** Use docs/PHASE-0-PLAN.md for functional/nonfunctional requirements, roles, assumptions and use cases. Include accessibility, mobile use, privacy, recovery, negative marking and schedule boundaries. Exclude guaranteed remote proctoring and unsupported essay grading.
5. **System design:** Explain the React/API/MySQL separation, trust boundaries, authentication, authorization, autosave revisions, snapshot grading, and workers. Reuse the detailed ER diagram from PHASE-0-PLAN.md and validate table names against database/schema.sql.

```mermaid
flowchart LR
  Student[Student] --> UI[React interface]
  Admin[Administrator] --> UI
  UI -->|HTTPS JSON + bearer token| API[PHP REST API]
  API -->|Prepared SQL| DB[(MySQL 8)]
  Jobs[Private CLI workers] --> DB
  Jobs --> Queue[(Encrypted private mail queue)]
  Queue --> SMTP[SMTP provider]
  API --> Queue
```

6. **Data flow diagrams:** Context diagram above; level-one DFD below. Explain each store and who may access it; include the API's ownership/role checks.

```mermaid
flowchart TD
  S[Student] --> A[Authenticate and authorize]
  M[Admin] --> A
  A --> E[Manage exams and questions]
  A --> T[Start or resume timed attempt]
  E --> Q[(Exam/question store)]
  Q --> T
  T --> W[Save revisioned answers]
  W --> D[(Attempt snapshots and answers)]
  D --> G[Finalize and grade]
  G --> R[(Results)]
  R --> V[Review and export]
  V --> S
  V --> M
  E --> L[(Audit log)]
```

7. **Implementation:** Describe folder structure and major modules. Use docs/api.md for endpoint/request/response examples. Explain server timer enforcement, transaction boundaries, one active attempt, answer redaction, CSV preview/import validation, exports and role checks. Include selected code with explanations rather than pasting the entire repository.
8. **Security:** Prepared statements, password hashes, expiring JWTs, exact CORS, header-token CSRF design, IDOR prevention, rate limits, private reset queue, escaping and production transport rules. Describe open dependency findings and deployment gates accurately.
9. **Testing:** Use testing/TEST-MATRIX.md and PHASE-7-TESTING.md. Record actual commands/environment/results, distinguishing automated tests, simulated browser signals, and manual acceptance. Include failure/recovery cases and evidence; do not mark unchecked tests as passed.
10. **Deployment and user guide:** Follow DEPLOYMENT.md and OPERATIONS.md. Add redacted screenshots from SCREENSHOTS.md and Student/Admin steps. Document target environment and deployment date only after a real deployment succeeds.
11. **Conclusion and future scope:** Evaluate objectives against evidence. Future work: reviewed runtime/router upgrades, richer question banks, accessibility audits, notifications, observability, migration management, and additional assessment types. State known limitations and dependency remediation.
12. **References and appendices:** Official stack documentation, source repository, API collection, ER/schema, manual checklist, and sample commerce questions. Never include real passwords, JWTs, reset links, private .env, or personal Student data.
