// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import {createRequire} from 'node:module';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const frontend = fileURLToPath(new URL('../../../devFront/',import.meta.url));

// Compile from the same frontend tree for both services, including the native Node 18 host.
export async function prepareEdit(centerDir) {
  const require = createRequire(join(frontend,'package.json'));
  const {build} = require('esbuild');
  const options = {
    absWorkingDir:frontend, bundle:true, platform:'node', format:'cjs', target:'node18', minify:true,
  };
  // modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
  await build({...options,stdin:{resolveDir:frontend,
    // modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
    contents:"export * from './src/ai-client/variable-usage.js'; export {babelParse} from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js'; export {parse as parseCss} from 'postcss'"},
    // end
    outfile:resolve(centerDir,'point-usage.cjs')});
  // end
  await build({...options,
    stdin:{contents:"export {parse} from '@vue/compiler-dom'",resolveDir:dirname(require.resolve('@vue/compiler-dom'))},
    define:{'process.env.NODE_ENV':'"production"'},outfile:resolve(centerDir,'login-parser.cjs')});
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  if (!process.argv[2]) throw Error('请指定暂存工程的 center 目录。');
  await prepareEdit(process.argv[2]);
}
// end
