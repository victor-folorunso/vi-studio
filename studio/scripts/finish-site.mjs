// After `VI_WEB=1 vite build`: put the web player in and make 404.html (GitHub Pages serves it for
// any other path, so links into the app still open it).
import { copyFileSync, cpSync, existsSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDocsPages } from './build-docs-pages.mjs';

const studio = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const site = path.join(studio, 'build-web');
const player = path.join(studio, 'player-dist');
if (!existsSync(path.join(player, 'index.html'))) {
  console.error('The web player is missing: run npm run build:player first.');
  process.exit(1);
}
cpSync(player, path.join(site, 'player'), { recursive: true });
copyFileSync(path.join(site, 'index.html'), path.join(site, '404.html'));
writeFileSync(path.join(site, '.nojekyll'), ''); // folders starting with _ are served as they are
const pages = buildDocsPages(site, path.join(studio, '..', 'docs'));
console.log(`Site ready in build-web/ (${pages} pages in the sitemap)`);
