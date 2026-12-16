import { defineConfig } from 'vite';

// Relative base so the same build works on a web host and inside the Tauri desktop app.
export default defineConfig({
  base: './',
  clearScreen: false,
  server: { port: 5173, strictPort: true },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
