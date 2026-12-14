// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import {existsSync} from 'node:fs';
import {prepareEdit} from './prepare-edit.mjs';
import {writeEditVersion} from '../src/edit-version.mjs';
// end
const require = createRequire(new URL('../../../devFront/package.json', import.meta.url));
const { build } = require('esbuild');
await build({
  entryPoints:[fileURLToPath(new URL('./compiler-entry.js', import.meta.url))], bundle:true,
  platform:'browser', format:'cjs', target:'es2022', outfile:process.argv[2], minify:true,
  define:{ 'process.env.NODE_ENV':'"production"' },
  plugins:[{ name:'kf-embedded-vue', setup(builder) {
    builder.onResolve({ filter:/\?raw$/ }, args => {
      const source = args.path.slice(0,-4);
      return { path:source.startsWith('.') ? resolve(args.resolveDir,source) : require.resolve(source), namespace:'raw' };
    });
    builder.onLoad({ filter:/.*/, namespace:'raw' }, async args => ({ contents:await readFile(args.path,'utf8'), loader:'text' }));
  }}],
});
// end
// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
const center = dirname(resolve(process.argv[2]));
await prepareEdit(center);
// The preview compiler can also be built on its own outside a staged service.
const root = dirname(center);
if (existsSync(resolve(root,'src/services.mjs'))) writeEditVersion(root);
// end
