// Copies runtime/src into preview-template/vi/runtime (or into the folder given as the first argument).
// Usage: node runtime/sync-to-template.mjs [targetDir]
import { cpSync, rmSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const src = resolve(here, 'src');
const dest = resolve(process.argv[2] ?? resolve(here, '..', 'preview-template', 'vi', 'runtime'));

rmSync(dest, { recursive: true, force: true });
cpSync(src, dest, { recursive: true });
console.log(`vi runtime copied to ${dest}`);
