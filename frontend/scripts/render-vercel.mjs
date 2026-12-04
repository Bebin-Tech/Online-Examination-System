import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { outputConfig } from './build-vercel.mjs';

const routes = outputConfig(process.argv[2]).routes;
const config = {
  $schema: 'https://openapi.vercel.sh/vercel.json', version: 2,
  framework: 'vite', installCommand: 'npm ci', buildCommand: 'npm run build:vercel',
  outputDirectory: 'dist', routes,
};
await writeFile(fileURLToPath(new URL('../vercel.json', import.meta.url)), JSON.stringify(config, null, 2) + '\n');
console.log('Rendered standard Vite/dist settings and security/routing rules for the public API origin.');
