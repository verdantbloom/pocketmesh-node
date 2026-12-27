import { defineConfig } from 'vite';

export default defineConfig({
  // Relative URLs, so dist/ works from any folder of any static server.
  base: './',
  build: {
    target: 'es2023',
    modulePreload: { polyfill: false },
    chunkSizeWarningLimit: 600,
    // Three.js changes rarely, so in a file of its own it stays cached when the app is updated.
    rolldownOptions: {
      output: { codeSplitting: { groups: [{ name: 'three', test: /node_modules[\\/]three[\\/]/ }] } },
    },
  },
  worker: { format: 'es' },
  oxc: { jsx: { runtime: 'automatic', importSource: 'preact' } },
});
