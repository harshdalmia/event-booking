/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:4000',
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.ts',
    css: true,
    poolOptions: {
      forks: {
        // Node 25+ ships its own localStorage, which hides jsdom's and is undefined
        // unless --localstorage-file is given. Turn it off so tests get the browser one.
        execArgv: ['--no-experimental-webstorage'],
      },
    },
  },
});
