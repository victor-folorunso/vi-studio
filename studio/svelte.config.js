// Tauri has no Node server, so SvelteKit runs as a static SPA (adapter-static + fallback).
// VI_WEB=1 builds Vi Studio on the web instead: served from /vi-studio (GitHub Pages), into build-web/.
const web = !!process.env.VI_WEB;
const base = web ? (process.env.VI_WEB_BASE ?? '/vi-studio').replace(/\/$/, '') : '';
import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({ pages: web ? 'build-web' : 'build', assets: web ? 'build-web' : 'build', fallback: 'index.html' }),
    paths: { base },
    alias: {
      '@vi/compiler': '../compiler/src/index.ts',
      '@vi/runtime': '../runtime/src',
    },
  },
};

export default config;
