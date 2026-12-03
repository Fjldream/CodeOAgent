// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import { cpSync, mkdirSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const source = fileURLToPath(new URL('../', import.meta.url));
const target = resolve(process.argv[2] || 'KingFusion3.6_Center/kingdevopscenter/kingaiclient/exe');
for (const category of ['src', 'center', 'runtime', 'blank', 'template']) {
  mkdirSync(join(target, category), {recursive: true});
  if (['blank', 'template'].includes(category)) {
    cpSync(join(source, category), join(target, category), {recursive: true});
    continue;
  }
  const files = readdirSync(join(source, category));
  for (const name of files) {
    if (category === 'runtime' && name !== 'freeze-sources.mjs') continue;
    if (category === 'center' && /^(?:install-|prepare-|compiler-entry|configure-)/.test(name)) continue;
    if (!/\.(mjs|js|html|py)$/.test(name)) continue;
    cpSync(join(source, category, name), join(target, category, name));
  }
}
cpSync(join(source, 'center/entry.cjs'), join(target, 'index.js'));
execFileSync(process.execPath, [join(source, 'center', 'prepare-compiler.mjs'), join(target, 'center/compiler.cjs')], {stdio: 'inherit'});
// end
