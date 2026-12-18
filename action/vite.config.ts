import { defineConfig } from 'vite';

// The action game borrows the tactics game's models (../public) and its Art Deco kit (../src/three).
// A relative base keeps the same build working on a web host and inside the Tauri desktop app.
export default defineConfig({
  base: './',
  publicDir: '../public',
  clearScreen: false,
  server: { port: 5174, strictPort: true, fs: { allow: ['..'] } },
  build: { target: 'es2022', chunkSizeWarningLimit: 2000 },
});
