import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // React her zaman tek kopya yuklensin ("Invalid hook call" hatasini onler)
  resolve: { dedupe: ['react', 'react-dom'] },
  server: {
    port: 8080,
    host: true,
    proxy: { '/api': 'http://localhost:3000' },
  },
});
