import { defineConfig } from 'vite';
import { sveltekit } from '@sveltejs/kit/vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const compilerSrc = path.resolve(here, '../compiler/src');
const docsDir = path.resolve(here, '../docs');
const runtimeSrc = path.resolve(here, '../runtime/src');

const host = process.env.TAURI_DEV_HOST;

export default defineConfig({
  plugins: [sveltekit()],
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
