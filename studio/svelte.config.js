// Tauri has no Node server, so SvelteKit runs as a static SPA (adapter-static + fallback).
import adapter from '@sveltejs/adapter-static';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({ fallback: 'index.html' }),
    alias: {
      '@vi/compiler': '../compiler/src/index.ts',
      '@vi/runtime': '../runtime/src',
    },
  },
};

export default config;
