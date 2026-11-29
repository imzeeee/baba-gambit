import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    rollupOptions: {
      output: { manualChunks(id) {
        const path=id.replaceAll('\\','/');
        if(path.includes('/node_modules/'))return 'vendor';
        // Keep the pure game engines together; UI registration stays in the entry chunk.
        if(path.includes('/src/minigames/')&&/\/(engine|ai|parser)\.ts$/.test(path)||path.includes('/src/m3/mainEngine.ts'))return 'game-engines';
        if(path.includes('/src/override/')&&/\/(engine|mirror|progression)\.ts$/.test(path))return 'game-engines';
      } },
    },
  },
});
