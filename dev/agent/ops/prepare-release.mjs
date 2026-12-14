// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import {createHash} from 'node:crypto';
// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import {writeEditVersion} from '../../ai-client/src/edit-version.mjs';
// end
import {dirname,join,relative,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {parseArgs} from 'node:util';
import {copyFileSync,lstatSync,mkdirSync,readdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';

const repo = fileURLToPath(new URL('../../../',import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const json = obj => JSON.stringify(obj,null,2)+'\n';

export function extensionConfig(origin, native = false) {
  if (typeof origin !== 'string' || !/^https:\/\/[a-zA-Z0-9.-]+(?::\d+)?\/?$/.test(origin))
    throw Error('请指定唯一的 HTTPS 开发中心来源，含非默认端口。');
  const url = new URL(origin);
  if (!url.hostname.split('.').every(label=>/^[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(label)) ||
      url.port==='0' || url.hostname !== origin.slice(8).split(/[:/]/)[0].toLowerCase())
    throw Error('请使用完整域名或标准 IPv4 地址。');
  const manifest = JSON.parse(readFileSync(join(repo,'dev/agent/runtime-observer/manifest.json'),'utf8'));
  manifest.description = '仅允许指定 KF 开发中心请求核对用户手动关联的运行页。';
  manifest.action.default_title = '将此 KF 运行页关联到指定开发中心，再次单击解除';
  manifest.externally_connectable.matches=['https://'+url.hostname+'/*'];
  // Chrome match patterns cover all ports. The worker enforces the exact origin.
  const sites = [{origin:url.origin,native:native===true}];
  return {manifest,sites};
}

function files(directory) {
  const paths=[];
  function walk(path) {
    for (const name of readdirSync(path)) {
      if (name === '.DS_Store') continue;
      if (/^\.|[\x00-\x1f\\]|\.(?:env|pem|key|sqlite|log|bak|map)$/i.test(name) || name==='node_modules')
        throw Error('发布目录存在未许可文件 '+name);
      const file = join(path,name);
      const stats = lstatSync(file);
      if (stats.isDirectory()) walk(file);
      else if (stats.isFile()) paths.push(relative(directory,file).split(sep).join('/'));
      else throw Error('发布目录不能包含链接或特殊文件');
    }
  }
  walk(directory);
  return paths.sort();
}

async function stage({web,output,origin,native}) {
  if (!web || !output) throw Error('需要 --web 和全新的 --output 目录。');
  const {manifest,sites} = extensionConfig(origin,native);
  const source = realpathSync(web);
  const dest = resolve(output);
  // modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
  const {prepareEdit} = await import('../../ai-client/center/prepare-edit.mjs');
  // end
  const trees = ['dev/agent/src','dev/agent/runtime-observer','dev/agent/ops',
    'dev/ai-client/src','dev/ai-client/blank','dev/ai-client/template'];
  const roots = [...trees.map(tree=>[tree,join(repo,tree)]),['web',source]];
  for (const required of ['index.html','assistant.html','kf-assistant-editor.js','kf-workbench/index.html'])
    if (!lstatSync(join(source,required)).isFile()) throw Error('缺少开发中心或工作台文件 '+required);
  const items = roots.flatMap(([prefix,root])=>files(root).map(file=>[prefix+'/'+file,join(root,file)]));
  for (const path of ['dev/agent/package.json','dev/agent/package-lock.json',
      'dev/ai-client/center/project-access.mjs','dev/ai-client/center/kf-request.mjs','dev/ai-client/center/history.mjs']) {
    if (!lstatSync(join(repo,path)).isFile()) throw Error('缺少文件 '+path);
    items.push([path,join(repo,path)]);
  }
  mkdirSync(dest,{mode:0o700});
  for (const [path,file] of items) {
    mkdirSync(dirname(join(dest,path)),{recursive:true});
    copyFileSync(file,join(dest,path));
  }
  const extension = join(dest,'dev/agent/runtime-observer');
  writeFileSync(join(extension,'manifest.json'),json(manifest));
  writeFileSync(join(extension,'site-origins.js'),
    '// modified by jinlong.feng at 2026-12-12 开发助手上线准备\nexport const siteOrigins = '+JSON.stringify(sites)+';\n// end\n');
  // modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
  const clientRoot = join(dest,'dev/ai-client');
  await prepareEdit(join(clientRoot,'center'));
  writeEditVersion(clientRoot);
  // end
  const list = files(dest).map(path=>hash(readFileSync(join(dest,path)))+'  '+path+'\n').join('');
  writeFileSync(join(dest,'release.sha256'),list,{flag:'wx'});
  console.log('KF 3.6 试点候选 '+hash(list).slice(0,16)+' · '+sites[0].origin);
}

if (process.argv[1] && import.meta.url===pathToFileURL(resolve(process.argv[1])).href) {
  const {values}=parseArgs({options:{web:{type:'string'},output:{type:'string'},origin:{type:'string'},native:{type:'boolean'}}});
  await stage(values);
}
// end
