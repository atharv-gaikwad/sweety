import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { loadEnv } from 'vite';
import { fileURLToPath } from 'node:url';

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const env = loadEnv(mode, root, '');
  const proxy = { '/api': `http://localhost:${env.PORT || 4000}` };
  return { plugins: [react()], server: { port: 5173, strictPort: true, proxy }, preview: { port: 4173, proxy } };
});
