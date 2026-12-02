// modified by jinlong.feng at 2026-12-01 KF AI客户端一期
import { createRequire } from 'node:module';
import { realpathSync } from 'node:fs';
import { dirname, isAbsolute, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ClientError } from './project-store.mjs';

const require = createRequire(new URL('../../../devFront/package.json', import.meta.url));
const { build } = await import(pathToFileURL(join(dirname(require.resolve('vite/package.json')), 'dist', 'node', 'index.js')));
const { default: vuePlugin } = await import(pathToFileURL(require.resolve('@vitejs/plugin-vue')));
const vueRoot = dirname(require.resolve('vue/package.json'));
const vueRuntime = join(vueRoot, 'dist', 'vue.runtime.esm-bundler.js');
// modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
const elementPlusImports = new Map([
  ['element-plus', require.resolve('element-plus/dist/index.full.min.mjs')],
  ['element-plus/dist/index.css', require.resolve('element-plus/dist/index.css')],
  ['element-plus/es/locale/lang/zh-cn', require.resolve('element-plus/dist/locale/zh-cn.min.mjs')],
]);
// end

export async function buildWorkbench(outDir) {
  return build({ configFile: fileURLToPath(new URL('../../../devFront/vite.ai-client.config.js', import.meta.url)),
    logLevel: 'warn', build: { outDir, emptyOutDir: true } });
}

export async function buildClient(root, outDir) {
  const projectRoot = realpathSync(root);
  const inside = (path) => path.startsWith(projectRoot + sep);
  try {
    await build({
      root: projectRoot, configFile: false, envFile: false, publicDir: false, base: './', logLevel: 'silent',
      plugins: [{
        name: 'kf-local-project-imports', enforce: 'pre',
        resolveId(input, importer) {
          if (!importer || !inside(importer) || input === 'vue' || input.startsWith('\0')) return;
          // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
          // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
          if (input === '@kf/client') return fileURLToPath(new URL('./variable-sdk.js',import.meta.url));
          if (elementPlusImports.has(input)) return elementPlusImports.get(input);
          // end
          // end
          const source = input.split('?', 1)[0];
          const local = isAbsolute(source) ? source : source.startsWith('./') || source.startsWith('../')
            ? resolve(dirname(importer), source) : '';
          // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
          if (!inside(local) && local !== vueRuntime) this.error('当前模板只可引用工程内文件、Vue 和内置 Element Plus。');
          // end
        },
      }, vuePlugin()],
      resolve: { alias: { vue: vueRuntime } },
      build: { outDir, emptyOutDir: true, reportCompressedSize: false, sourcemap: false, modulePreload: { polyfill: false } },
    });
  } catch (error) {
    const location = error.loc ? ` 第 ${error.loc.line} 行` : '';
    const message = String(error.reason || error.message || '构建失败').replaceAll(projectRoot + sep, '');
    throw new ClientError(422, `Vue 构建失败${location}。${message.slice(0, 500)}`);
  }
}
// end
