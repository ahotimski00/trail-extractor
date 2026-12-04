import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// GitHub Pages serves the app from /<repo-name>/.
export default defineConfig({
  base: '/trail-extractor/',
  plugins: [react()],
  // Upload parsers load on first use; pre-bundle them so dev doesn't reload mid-upload.
  optimizeDeps: { include: ['jszip', 'shpjs'] },
  build: {
    target: 'es2022',
    // The ArcGIS SDK core chunk is about 3 MB minified; it is loaded once and cached.
    chunkSizeWarningLimit: 3500,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
