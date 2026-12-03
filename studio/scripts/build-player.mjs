// Builds the web player (studio/player) into studio/player-dist, for Vi Studio on the web only (the
// desktop app never ships it). `vite dev` serves it and `npm run build:site` copies it in, at <base>/player/.
// It is the preview template (preview-template/) with its own entry, exported once with Expo for web.
// Needs preview-template/node_modules (npm ci there first). Base path: VI_WEB_BASE (default /vi-studio).
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const studio = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.resolve(studio, '..');
const template = path.join(root, 'preview-template');
const work = path.join(studio, '.player-build');
const out = path.join(studio, 'player-dist');
const base = (process.env.VI_WEB_BASE ?? '/vi-studio').replace(/\/$/, '');

if (!existsSync(path.join(template, 'node_modules'))) {
  console.error('preview-template/node_modules is missing: run npm ci in preview-template first.');
  process.exit(1);
}

rmSync(work, { recursive: true, force: true });
mkdirSync(work, { recursive: true });
const skip = new Set(['node_modules', '.expo', 'App.tsx', 'index.ts', 'vi', 'dist', 'web-build']);
cpSync(template, work, { recursive: true, filter: (src) => src === template || !skip.has(path.relative(template, src).split(path.sep)[0]) });
cpSync(path.join(root, 'runtime', 'src'), path.join(work, 'vi', 'runtime'), { recursive: true });
cpSync(path.join(studio, 'player', 'index.ts'), path.join(work, 'index.ts'));
cpSync(path.join(studio, 'player', 'Player.tsx'), path.join(work, 'Player.tsx'));
symlinkSync(path.join(template, 'node_modules'), path.join(work, 'node_modules'), 'junction');

const app = JSON.parse(readFileSync(path.join(work, 'app.json'), 'utf8'));
app.expo.name = 'Vi player';
app.expo.web = { ...app.expo.web, output: 'single' };
app.expo.experiments = { ...app.expo.experiments, baseUrl: `${base}/player` };
writeFileSync(path.join(work, 'app.json'), JSON.stringify(app, null, 2));

rmSync(out, { recursive: true, force: true });
execSync(`npx expo export --platform web --output-dir "${out}" --clear`, { cwd: work, stdio: 'inherit' });
console.log(`Web player built in ${path.relative(root, out)} (base ${base}/player)`);
