// @ts-check
import { defineConfig } from 'astro/config';

import tailwindcss from '@tailwindcss/vite';

// https://astro.build/config
export default defineConfig({
  // Emit pages as flat .html files (e.g. dist/origin.html) instead of the
  // directory form (dist/origin/index.html). Cloudflare Pages serves
  // /origin.html directly when asked for /origin — no trailing-slash
  // redirect. Internal <a href> tags in the site use bare paths, so this
  // matches the link convention end-to-end.
  build: { format: 'file' },
  vite: {
    plugins: [tailwindcss()]
  }
});