import { defineConfig } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync, readFileSync, statSync } from 'node:fs';
import type { Plugin } from 'vite';

const here = path.dirname(fileURLToPath(import.meta.url));
const compilerSrc = path.resolve(here, '../compiler/src');
const docsDir = path.resolve(here, '../docs');
const runtimeSrc = path.resolve(here, '../runtime/src');

const host = process.env.TAURI_DEV_HOST;
const web = !!process.env.VI_WEB;
const webBase = (process.env.VI_WEB_BASE ?? '/vi-studio').replace(/\/$/, '');
const playerDir = path.resolve(here, 'player-dist');

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.ttf': 'font/ttf', '.png': 'image/png', '.ico': 'image/x-icon' };
/** `npm run dev:web`: serve the web player (npm run build:player) at <base>/player/, as on the site. */
function webPlayer(): Plugin {
  return {
    name: 'vi-web-player',
    configureServer(server) {
      server.middlewares.use(`${webBase}/player`, (req, res, next) => {
        const rel = decodeURIComponent((req.url ?? '/').split('?')[0]);
        const file = path.join(playerDir, rel.endsWith('/') ? rel + 'index.html' : rel);
        if (!file.startsWith(playerDir) || !existsSync(file) || !statSync(file).isFile()) return next();
        res.setHeader('Content-Type', TYPES[path.extname(file)] ?? 'application/octet-stream');
        res.end(readFileSync(file));
      });
    },
  };
}

export default defineConfig({
  plugins: [sveltekit(), ...(web ? [webPlayer()] : [])],
  resolve: {
    alias: {
      '@vi/compiler': path.join(compilerSrc, 'index.ts'),
      // The pure part of the app runtime (console programs run in Studio with it).
      '@vi/runtime': runtimeSrc,
    },
  },
  // Vite must be allowed to read the compiler sources that live outside studio/.
  server: {
    port: 1420,
    strictPort: true,
    host: host || false,
    hmr: host ? { protocol: 'ws', host, port: 1421 } : undefined,
    fs: { allow: [here, compilerSrc, docsDir, runtimeSrc] },
    watch: { ignored: ['**/src-tauri/**'] },
  },
  clearScreen: false,
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 6000,
  },
  optimizeDeps: {
    include: ['monaco-editor/esm/vs/editor/editor.api'],
  },
});
