import { cp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function apiBase(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error('Set VITE_API_BASE_URL to the hosted PHP API HTTPS URL ending in /api/v1.');
  }
  if (
    url.protocol !== 'https:' ||
    url.username || url.password || url.search || url.hash ||
    !/^\/api\/v1\/?$/.test(url.pathname) ||
    !/^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,63}$/i.test(url.hostname) ||
    /(?:^|\.)(?:localhost|test|local|internal|invalid|example)$/.test(url.hostname) ||
    /(?:^|\.)(?:example\.com|example\.org|example\.net)$/.test(url.hostname)
  ) {
    throw new Error('Vercel requires a real public HTTPS API hostname, /api/v1 path, and no credentials/query/fragment.');
  }
  return url.origin + '/api/v1';
}

export function assertCleanAudit(audit, exitStatus) {
  if (!audit || !audit.metadata || !audit.vulnerabilities || ![0, 1].includes(exitStatus)) {
    throw new Error('Production dependency audit unavailable; deployment is blocked.');
  }
  const findings = Object.values(audit.vulnerabilities);
  if (findings.length || exitStatus !== 0) {
    throw new Error('Deployment blocked by production dependency advisories: ' + findings.map((item) => item.name).join(', '));
  }
}

export function outputConfig(value) {
  const apiOrigin = new URL(apiBase(value)).origin;
  const csp = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:", "font-src 'self'", `connect-src 'self' ${apiOrigin}`,
    "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
    'upgrade-insecure-requests',
  ].join('; ');
  return {
    version: 3,
    routes: [
      { src: '/(.*)', headers: {
        'Content-Security-Policy': csp,
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), fullscreen=(self)',
        'Strict-Transport-Security': 'max-age=31536000',
        'Cache-Control': 'no-store',
      }, continue: true },
      // No PHP functions exist on this frontend deployment. Never rewrite API calls to HTML.
      { src: '/api(?:/.*)?', dest: '/api-unavailable.json', status: 503,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } },
      { src: '/(?:\\..*|(?:private|backend|database|deploy|testing|docs|vendor|node_modules)(?:/.*)?)', status: 404 },
      { src: '/.*\\.(?:php|phtml|phar|sql|env|ini|log|zip|bak|map)', status: 404 },
      { src: '/assets/(.*)', headers: { 'Cache-Control': 'public, max-age=31536000, immutable' }, continue: true },
      { handle: 'filesystem' },
      { src: '/assets/(.*)', status: 404, headers: { 'Cache-Control': 'no-store' } },
      { src: '/(.*)', dest: '/index.html', headers: { 'Cache-Control': 'no-store' } },
    ],
  };
}

function npm(args) {
  const cli = process.env.npm_execpath;
  const result = cli
    ? spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 })
    : spawnSync('npm', args, { cwd: root, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  if (result.error) throw new Error('Could not execute npm; run this command through npm run build:vercel.');
  return result;
}

async function main() {
  const base = apiBase(process.env.VITE_API_BASE_URL);
  const result = npm(['audit', '--omit=dev', '--json']);
  let audit;
  try {
    audit = JSON.parse(result.stdout);
  } catch {
    throw new Error('Production dependency audit unavailable; deployment is blocked.');
  }
  assertCleanAudit(audit, result.status);
  // Reject overrides that could expose secrets or point the browser at a different endpoint.
  process.env.VITE_API_BASE_URL = base;
  const build = npm(['run', 'build']);
  if (build.status !== 0) throw new Error('Vite production build failed. Run npm run build for diagnostics.');
  const output = join(root, '.vercel/output');
  await mkdir(join(root, '.vercel'), { recursive: true });
  if (await realpath(join(root, '.vercel')) !== join(await realpath(root), '.vercel')) {
    throw new Error('Refusing a linked output parent outside the frontend checkout.');
  }
  // Delete only this script's fixed generated directory, after resolving its workspace parent.
  await rm(output, { recursive: true, force: true });
  await mkdir(join(output, 'static'), { recursive: true });
  await cp(join(root, 'dist'), join(output, 'static'), { recursive: true });
  await writeFile(join(output, 'static/api-unavailable.json'), JSON.stringify({
    success: false, data: null, message: 'The PHP API is hosted separately. Use the configured API endpoint.', errors: {},
  }));
  await writeFile(join(output, 'config.json'), JSON.stringify(outputConfig(base), null, 2) + '\n');
  const html = await readFile(join(output, 'static/index.html'), 'utf8');
  if (!html.includes('/assets/')) throw new Error('Compiled frontend entry point is missing.');
  console.log('Built audited Vercel frontend with HTTPS API access, CSP, assets and SPA routing.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
