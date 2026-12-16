import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
    // The backend allows exactly this origin (CORS_ORIGIN). Fail instead of silently moving to
    // another port, which the API would reject.
    strictPort: true,
  },
  preview: {
    port: 5173,
    strictPort: true,
  },
});
