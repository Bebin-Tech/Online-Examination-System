# Vercel frontend deployment

The React frontend can run on Vercel. The current PHP API needs a separate PHP/MySQL host with persistent private storage and scheduled CLI workers. Vercel's PHP runtime is community-maintained, and Functions have read-only filesystems with temporary writable scratch space. Hosting this unchanged backend there would lose durable mail/security/log state and omit its worker arrangement. No backend rewrite or database replacement is implied by choosing Vercel.

## Current deployment

Frontend: https://online-examination-system-black-gamma.vercel.app. API: https://commerce-exam-api-production.up.railway.app/api/v1. Both are deployed on existing plans. Router v7.18.7 resolves the previous dependency gate. First Admin creation, live login and protected Admin reads passed. Registration is enabled. Current limits and remaining operational acceptance are recorded in RAILWAY.md. The build continues to reject invalid API settings and production dependency advisories.

## Project settings

The selected PHP/MySQL backend target is [Railway](RAILWAY.md). The current Railway service uses the approved existing project and automatic Brevo Free HTTPS password-reset delivery; live inbox acceptance is recorded in [BREVO-EMAIL.md](BREVO-EMAIL.md). No plan upgrade is required by this configuration.

Import Bebin-Tech/Online-Examination-System from GitHub into the existing Vercel account. Set the project name to online-examination-system and **Root Directory to frontend**. The checked-in frontend/vercel.json selects the Vite preset, audited build command, npm ci installation, and explicit dist output directory. Use those matching settings in the import form; do not select Other. Security headers and SPA/API routing are defined explicitly in the project configuration. Use a supported Node version satisfying package.json, such as Node 24.

Set VITE_API_BASE_URL to the actual public PHP API URL, including /api/v1, for each intended Vercel environment. This value is public and compiled into JavaScript. Never add database passwords, JWT secrets, SMTP credentials or the backend .env to Vercel frontend variables. The API must use a valid HTTPS certificate and be reachable from Students' browsers. No local Vite proxy exists in production.

Configure the PHP host's FRONTEND_URL to the canonical Vercel domain (or custom domain) and CORS_ORIGINS to that exact origin. Do not whitelist every vercel.app domain. Add a specific trusted preview domain only when intentionally testing it. The backend must answer CORS preflights for Authorization and Content-Type, preserve bearer headers, expose existing download/retry headers, and run its private expiry/mail/prune jobs. See DEPLOYMENT.md for PHP/MySQL/SMTP configuration and preflight. Apply the backend host's TLS certificate and provision the empty schema/Admin before enabling registration.

## Build, tests and routing

From frontend run `npm run test:deploy`, `npm test`, `npm run lint`, and `npm run build`. A real Vercel build runs `npm run build:vercel`, which validates VITE_API_BASE_URL, checks production npm advisories, builds Vite into dist and verifies that the checked-in routing/CSP matches the configured API URL. To change that public URL, run node scripts/render-vercel.mjs with the new HTTPS /api/v1 URL, review and commit the generated vercel.json, then rebuild. The generated CSP allows browser connections only to self and the configured API origin. It retains Recharts inline style support, blocks framing, and keeps HTML uncached while caching hashed assets. PHP/private/source paths are blocked. Frontend /api URLs return a JSON 503 rather than SPA HTML; actual Axios calls use the configured external API.

After blockers are resolved, deploy from the Git-linked Vercel project. Verify a hard refresh of /register and protected routes, JavaScript/CSS MIME types, security headers, no mixed content/CORS errors, real registration/login, timed save/refresh/submission, Admin import, CSV/PDF export, and the selected password-recovery mode (Brevo Free HTTPS delivery in this deployment). Preview authentication/protection may require signing in; a protected preview is not evidence of public production availability. Do not declare deployment complete until the PHP/MySQL integration works from the actual Vercel domain.

The .vercel directory is ignored because it can contain local project identity and downloaded environment files. Generated artifacts and secrets must never be committed. GitHub remains the source of truth; pushing an authorized change to its linked branch triggers the configured build once the project is connected.

## Official references

- [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
- [Build Output API](https://vercel.com/docs/build-output-api)
- [Build Output configuration](https://vercel.com/docs/build-output-api/configuration)
- [Function runtimes and filesystem constraints](https://vercel.com/docs/functions/runtimes)
