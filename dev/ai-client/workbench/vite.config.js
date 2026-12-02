// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  build: {
    target: 'esnext',
    outDir: fileURLToPath(new URL('../../../devFront/public/kf-workbench/', import.meta.url)),
    emptyOutDir: false,
    reportCompressedSize: false,
  },
});
// end
