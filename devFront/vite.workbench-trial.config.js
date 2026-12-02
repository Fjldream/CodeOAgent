// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
import { fileURLToPath } from 'node:url';
import { defineConfig, mergeConfig } from 'vite';
import kfConfig from './vite.config.js';

// The existing 5186 preview serves the same KF application from a separate output directory.
export default defineConfig(environment => mergeConfig(kfConfig(environment), {
  build: {outDir: fileURLToPath(new URL('../dev/ai-client/workbench/kf-preview/', import.meta.url)), emptyOutDir: false},
  preview: {host: '127.0.0.1', port: 5186, strictPort: true},
}));
// end
