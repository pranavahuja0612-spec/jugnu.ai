import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Three.js is about 635 kB in one lazy chunk, downloaded only when the 3D garden opens.
  build: { chunkSizeWarningLimit: 700 },
});
