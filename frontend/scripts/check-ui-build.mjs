import { readdir, readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const assets = path.join(root, 'assets');
const names = await readdir(assets);
const failures = [];
let largest = { bytes: 0, name: '' };
let count = 0;
for (const name of names) {
  if (name.endsWith('.map')) failures.push(`Public source map: ${name}`);
  if (!name.endsWith('.js')) continue;
  count++;
  const file = path.join(assets, name);
  const { size } = await stat(file);
  if (size > largest.bytes) largest = { bytes: size, name };
  if (size > 500000) failures.push(`JavaScript chunk exceeds 500 kB: ${name}`);
  const text = await readFile(file, 'utf8');
  if (
    /development-(?:admin-)?preview-only|Sample administrator workspace|sample-request-|maya@example\.test/.test(
      text,
    )
  )
    failures.push(`Development preview data found in ${name}`);
}
if (!count) failures.push('No production JavaScript assets found. Run npm run build first.');
const html = await readFile(path.join(root, 'index.html'), 'utf8');
if (!/<html\s+lang="en"/.test(html)) failures.push('The document language is missing.');
if (!/name="viewport"/.test(html)) failures.push('The responsive viewport declaration is missing.');
if (failures.length) {
  for (const failure of failures) console.error(failure);
  process.exitCode = 1;
} else {
  console.log(
    `Production UI checks passed: ${count} JS assets, largest ${(largest.bytes / 1000).toFixed(2)} kB (${largest.name}); no preview fixtures or source maps.`,
  );
}
