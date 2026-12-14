// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {join,posix,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';

const home = fileURLToPath(new URL('../',import.meta.url));
const sha = bytes=>createHash('sha256').update(bytes).digest('hex');
// The transport adapters, publishing compiler and runtime are independently deployed.
// Treat the two packaged parsers and built-in form as required even when loaded lazily.
const required = [
  'src/edit-engine.mjs','src/edit-stream.mjs','src/model-provider.mjs',
  'src/studio-dialogue.mjs','src/workspace-edit.mjs','src/login-appearance-edit.mjs',
  'src/point-edit.mjs','src/edit-checkpoints.mjs','src/chat.mjs',
  'center/point-usage.cjs','center/login-parser.cjs',
  'blank/src/KfLocalForm.vue','blank/src/local-form.js',
];

function* imports(path,source) {
  // Match module declarations (including re-exports) and literal lazy imports.
  // Keep the CLI standalone so it can check an unpacked service without devFront.
  const declarations = /(?:^|;)\s*(?:import\s*|(?:import|export)\s*(?:[\w$]+\s*,?\s*)?(?:\{[^}]*\}|\*\s*(?:as\s+\w+)?)?\s*from\s*)(["'])(\.\.?\/[^'"\n]+)\1/gmu;
  const dynamic = /\bimport\s*\(\s*(["'])(\.\.?\/[^'"\n]+)\1/gu;
  const code = source.replace(/^\s*\/\/[^\n]*|\/\*[\s\S]*?\*\//gmu,'');
  for (const pattern of [declarations,dynamic]) {
    for (const [, ,specifier] of code.matchAll(pattern)) {
      // In production this fallback is replaced by the mandatory point-usage bundle.
      if (path==='src/point-edit.mjs' && specifier==='../../../devFront/src/ai-client/variable-usage.js') continue;
      const target=posix.join(posix.dirname(path),specifier.split(/[?#]/,1)[0]);
      if (target==='..' || target.startsWith('../') || target.includes('\\'))
        throw Error('改稿依赖超出部署目录 '+path+' → '+specifier);
      yield target;
    }
  }
}

function inspect(root) {
  const base=realpathSync(root);
  const queue=new Set(required), hashes={}, missing=[];
  for (const path of queue) {
    const file=join(base,path);
    const stats=lstatSync(file,{throwIfNoEntry:false});
    if (!stats) {
      missing.push(path);
      continue;
    }
    if (!stats.isFile() || !stats.size || realpathSync(file)!==file)
      throw Error('改稿依赖文件无效 '+path);
    const bytes=readFileSync(file);
    hashes[path]=sha(bytes);
    if (path.endsWith('.cjs')) continue;
    for (const dependency of imports(path,bytes.toString('utf8'))) queue.add(dependency);
  }
  const paths=Object.keys(hashes).sort();
  const files=Object.fromEntries(paths.map(path=>[path,hashes[path]]));
  const id=missing.length ? null : sha(paths.map(path=>hashes[path]+'  '+path+'\n').join(''));
  return {id,files,missing:missing.sort()};
}

export function editVersion(root=home) {
  const {id,files,missing}=inspect(root);
  if (missing.length) throw Error('缺少改稿依赖 '+missing.join('、'));
  return {id,files};
}

export function writeEditVersion(root) {
  const manifest=editVersion(root);
  writeFileSync(join(root,'edit-version.json'),JSON.stringify(manifest,null,2)+'\n');
  return manifest;
}

export function compareEditVersions(leftRoot,rightRoot) {
  const a=inspect(leftRoot), b=inspect(rightRoot);
  const paths=[...new Set([...Object.keys(a.files),...Object.keys(b.files)])].sort();
  const changed=paths.filter(path=>a.files[path] && b.files[path] && a.files[path]!==b.files[path]);
  const absent=side=>[...new Set([...side.missing,...paths.filter(path=>!side.files[path])])].sort();
  return {match:!!a.id && a.id===b.id,left:a.id,right:b.id,changed,missingLeft:absent(a),missingRight:absent(b)};
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const {values,positionals}=parseArgs({options:{write:{type:'boolean'}},allowPositionals:true});
  const [left,right]=positionals;
  if (positionals.length>2 || (values.write && (!left || right)))
    throw Error('用法 node edit-version.mjs <工程目录> [--write | <助手目录>]');
  const result=right ? compareEditVersions(left,right) : values.write ? writeEditVersion(left) : editVersion(left);
  console.log(JSON.stringify(result,null,2));
  if (result.match===false) process.exitCode=1;
}
// end
