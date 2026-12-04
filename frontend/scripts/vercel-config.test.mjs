import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apiBase, assertCleanAudit, outputConfig } from './build-vercel.mjs';

test('checked-in standard Vite deployment has the verified API routes and explicit output directory', () => {
  const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url)));
  assert.equal(config.framework, 'vite');
  assert.equal(config.outputDirectory, 'dist');
  assert.deepEqual(config.routes, outputConfig('https://commerce-exam-api-production.up.railway.app/api/v1').routes);
});

test('API endpoint canonicalizes the HTTPS path without changing its origin', () => {
  assert.equal(apiBase('https://api.college.edu:443/api/v1/'), 'https://api.college.edu/api/v1');
});

test('rejects missing, local, sample, unsafe and malformed backend settings', () => {
  for (const value of [undefined, '/api/v1', 'http://api.college.edu/api/v1',
    'https://u:p@api.college.edu/api/v1', 'https://api.college.edu/api/v1?token=x',
    'https://api.college.edu/api/v1#x', 'https://127.0.0.1/api/v1',
    'https://localhost/api/v1', 'https://api.example.org/api/v1', 'https://api.college.edu/other']) {
    assert.throws(() => apiBase(value));
  }
});

test('CSP permits only self and the selected backend for browser connections', () => {
  const config = outputConfig('https://api.college.edu/api/v1');
  const csp = config.routes[0].headers['Content-Security-Policy'];
  assert.ok(csp.includes("connect-src 'self' https://api.college.edu;"));
  assert.ok(csp.includes("script-src 'self';"));
  assert.ok(!csp.includes('https:;'));
  assert.ok(csp.includes("frame-ancestors 'none'"));
});

test('API errors precede filesystem and SPA routes, and do not return the SPA HTML', () => {
  const { routes } = outputConfig('https://api.college.edu/api/v1');
  const api = routes.findIndex((route) => route.src === '/api(?:/.*)?');
  assert.ok(api < routes.findIndex((route) => route.handle === 'filesystem'));
  assert.equal(routes[api].status, 503);
  assert.equal(routes[api].dest, '/api-unavailable.json');
  assert.equal(routes.at(-1).dest, '/index.html');
});

test('hash assets are cached and missing assets fail before the SPA fallback', () => {
  const { routes } = outputConfig('https://api.college.edu/api/v1');
  const missing = routes.findIndex((route) => route.src === '/assets/(.*)' && route.status === 404);
  assert.ok(missing > routes.findIndex((route) => route.handle === 'filesystem'));
  assert.ok(missing < routes.length - 1);
  assert.equal(routes[missing].headers['Cache-Control'], 'no-store');
});

test('audit gate fails closed for findings and unavailable/malformed audit responses', () => {
  assert.doesNotThrow(() => assertCleanAudit({ metadata: {}, vulnerabilities: {} }, 0));
  assert.throws(() => assertCleanAudit({ metadata: {}, vulnerabilities: { router: { name: 'router' } } }, 1));
  for (const response of [null, {}, { metadata: {} }, { vulnerabilities: {} }]) {
    assert.throws(() => assertCleanAudit(response, 0));
  }
  assert.throws(() => assertCleanAudit({ metadata: {}, vulnerabilities: {} }, 2));
});
