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
// modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
const chartEntry = fileURLToPath(new URL('./responsive-echarts.js', import.meta.url));
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
const documentsEntry = fileURLToPath(new URL('./document-sdk.js',import.meta.url));
const reportsEntry = fileURLToPath(new URL('./report-sdk.js',import.meta.url));
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
const sceneEntry = fileURLToPath(new URL('./scene3d.js', import.meta.url));
const threeModule = join(dirname(require.resolve('three')), 'three.module.js');
import { readFileSync } from 'node:fs';
import { glbPrefix, isModel } from './glb-model.mjs';
const builtInImports = new Map([
// end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  ['@kf/scene3d',sceneEntry],
  ['@kf/documents',documentsEntry],
// end
  ['@kf/reports', reportsEntry],
// end
  ['echarts', chartEntry],
// end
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
          // modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
          if (importer === sceneEntry && input === '@kf/client') return fileURLToPath(new URL('./variable-sdk.js',import.meta.url));
// end
          if (importer === sceneEntry && input.startsWith('three/addons/')) return require.resolve(input);
          if (input === 'three' && (importer === sceneEntry || importer?.startsWith(dirname(dirname(threeModule)) + sep))) return threeModule;
          if (importer === documentsEntry && input === '@kf-internal/zip') return require.resolve('jszip/dist/jszip.min.js');
// end
          if (importer === reportsEntry && input === '@kf-internal/excel') return require.resolve('exceljs/dist/exceljs.min.js');
// end
          if (importer === chartEntry && input === '@kf-internal/echarts-core') return require.resolve('echarts/dist/echarts.esm.min');
          // end
          if (!importer || !inside(importer) || input === 'vue' || input.startsWith('\0')) return;
          // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
          // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
          if (input === '@kf/client') return fileURLToPath(new URL('./variable-sdk.js',import.meta.url));
          // modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
          if (builtInImports.has(input)) return builtInImports.get(input);
          // end
          // end
          // end
          const source = input.split('?', 1)[0];
          const local = isAbsolute(source) ? source : source.startsWith('./') || source.startsWith('../')
            ? resolve(dirname(importer), source) : '';
          // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
          // modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
          if (isModel(local)) {
            if (!inside(local) || !inside(realpathSync(local))) this.error('请引用工程内的 GLB 模型。');
            return '\0kf-glb:' + local;
          }
// end
          if (!inside(local) && local !== vueRuntime) this.error('请引用工程内文件、Vue、@kf/client、Element Plus 或 ECharts。');
          // end
          // end
        },
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        load(id) {
          if (id.startsWith('\0kf-glb:')) return 'export default ' + JSON.stringify(glbPrefix + readFileSync(id.slice(8)).toString('base64'));
        },
      }, vuePlugin()],
// end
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
