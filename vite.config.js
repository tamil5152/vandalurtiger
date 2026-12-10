import { defineConfig } from 'vite';

export default defineConfig({
  build: { outDir: 'dist', sourcemap: false },
  test: { include: ['tests/**/*.test.js'], environment: 'node' },
});
