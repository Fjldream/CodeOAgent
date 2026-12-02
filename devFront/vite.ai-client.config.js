// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  envFile: false,
  base: './',
  publicDir: false,
  plugins: [vue()],
  build: { rollupOptions: { input: fileURLToPath(new URL('./ai-client.html', import.meta.url)) } },
});
// end
