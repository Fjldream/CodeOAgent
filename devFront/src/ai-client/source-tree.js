// modified by jinlong.feng at 2026-12-02 智能客户端工程文件结构管理
import { babelParse, parse } from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';

// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { assetType, validSourcePath } from '../../../dev/ai-client/src/project-assets.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
import {loginAppearancePath,parseLoginAppearance} from '../../../dev/ai-client/src/login-appearance.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import {loginPagePath} from '../../../dev/ai-client/src/login-page.mjs';
// end
// end
// end
import { mapCssReferences } from './asset-references.js';

// end
// modified by jinlong.feng at 2026-12-02 智能客户端文件未保存状态
import { directories } from './studio-draft-status.js';
export { directories };
// end

function relative(from, to) {
  const base = from.split('/').slice(0,-1), target = to.split('/');
  while (base.length && target.length && base[0] === target[0]) { base.shift(); target.shift(); }
  return (base.length ? '../'.repeat(base.length) : './') + target.join('/');
}
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
function rewriteSource(source, file, moved, files, nextPaths, onReference) {
// end
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  if (file === loginAppearancePath) {
    const settings = parseLoginAppearance(source,new Set(Object.keys(files)));
    let changed = false;
    for (const key of ['logo','background']) {
      const path = settings[key];
      if (moved?.[path]) { settings[key] = moved[path]; changed = true; }
    }
    return changed ? JSON.stringify(settings,null,2)+'\n' : source;
  }
  // end
  const edits = [];
  function reference(value, start, end, absolute = false, localAsset = false) {
    if (!value || (!localAsset && !absolute && !/^(?:\.{1,2}(?:\/|$)|@\/|\/src\/)/.test(value))) return;
    // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
    if (localAsset && /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(value)) return;
    // end
    const spec = value.split(/[?#]/,1)[0];
    const suffix = value.slice(spec.length);
    const alias = spec.startsWith('@/');
    const rooted = spec.startsWith('/src/');
    const fromFile = path => (absolute ? spec : alias ? 'src/' + spec.slice(2) :
      decodeURIComponent(new URL(spec, 'https://kf.invalid/' + path).pathname.slice(1))).replace(/\/$/,'');
    const resolvePath = (path, exists) => [path,path+'.js',path+'.vue',path+'/index.js',path+'/index.vue'].find(exists);
    const old = fromFile(file);
    const resolved = resolvePath(old,p => Object.hasOwn(files,p) || p === 'bindings.json');
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
    if (!resolved) return;
    if (onReference) { onReference(resolved); return; }
// end
    const target = moved[resolved] || resolved;
    const existsAfter = p => nextPaths.has(p) || p === 'bindings.json';
    const origin = moved[file] || file;
    if (resolvePath(fromFile(origin),existsAfter) === target) return;
    let spelling = target;
    if (!absolute && old !== resolved) {
      const shorthand = resolved.startsWith(old+'/index.') && /\/index\.(js|vue)$/.test(target)
        ? target.slice(0,target.lastIndexOf('/')) : target.replace(/\.(vue|js)$/,'');
      if (resolvePath(shorthand,existsAfter) === target) spelling = shorthand;
    }
    const path = absolute ? target : rooted ? '/' + spelling : alias ? '@/' + spelling.slice(4) : relative(origin,spelling);
    if (path + suffix !== value) edits.push({start,end,text:path+suffix});
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  function css(text, offset) {
    mapCssReferences(text, ({whole,value,index}) => {
      const token = whole.indexOf(value, whole.toLowerCase().startsWith('@import') ? 7 : 4);
      reference(value, offset+index+token, offset+index+token+value.length, false, true);
      return whole;
    });
  }
  function script(text, offset) {
  // end
    const ast = babelParse(text, {sourceType:'unambiguous',plugins:['typescript','jsx','importAttributes']});
    function literal(node) {
      if (node?.type === 'StringLiteral') reference(node.value,offset+node.start+1,offset+node.end-1);
      if (node?.type === 'TemplateLiteral' && node.expressions.length === 0) reference(node.quasis[0].value.cooked,offset+node.start+1,offset+node.end-1);
    }
    function visit(node) {
      if (!node?.type) return;
      if (['ImportDeclaration','ExportNamedDeclaration','ExportAllDeclaration','ImportExpression'].includes(node.type)) literal(node.source);
      if (node.type === 'CallExpression' && (node.callee.type === 'Import' || node.callee.name === 'require')) literal(node.arguments[0]);
      if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression' && !node.callee.computed &&
          node.callee.object.name === 'require' && node.callee.property.name === 'resolve') literal(node.arguments[0]);
      if (node.type === 'NewExpression' && node.callee.name === 'URL') {
        const base = node.arguments[1];
        if (base?.type === 'MemberExpression' && base.property.name === 'url' &&
            base.object.type === 'MetaProperty' && base.object.meta.name === 'import') literal(node.arguments[0]);
      }
      for (const child of Object.values(node)) {
        if (Array.isArray(child)) child.forEach(visit);
        else if (child?.type) visit(child);
      }
    }
    visit(ast.program);
  }
  if (file.endsWith('.vue')) {
    const {descriptor,errors} = parse(source,{filename:file});
    if (errors.length) throw Error('请先修复 ' + file + ' 的 Vue 语法再重命名。');
    for (const block of [descriptor.script,descriptor.template,...descriptor.styles,...descriptor.customBlocks].filter(b=>b?.src)) {
      const end = block.loc.start.offset;
      const start = source.lastIndexOf('<'+block.type, end-1);
      const attr = /\s+src\s*=\s*(["'])(.*?)\1/s.exec(source.slice(start,end));
      if (attr) {
        const offset = start + attr.index + attr[0].indexOf(attr[1]) + 1;
        reference(block.src,offset,offset+attr[2].length);
      }
    }
    for (const block of descriptor.styles) if (!block.src) css(block.content, block.loc.start.offset);
    for (const block of [descriptor.script,descriptor.scriptSetup].filter(Boolean)) script(block.content,block.loc.start.offset);
    function template(node) {
      for (const prop of node.props || []) {
        if (prop.type === 6 && ['data-kf-file','src','poster','href','xlink:href'].includes(prop.name) && prop.value) {
          const {start,end,source:raw} = prop.value.loc;
          const quoted = /^["']/.test(raw);
          reference(prop.value.content,start.offset+Number(quoted),end.offset-Number(quoted),prop.name==='data-kf-file',prop.name!=='data-kf-file');
        }
      }
      (node.children || []).forEach(template);
    }
    if (descriptor.template?.ast) template(descriptor.template.ast);
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  } else if (file.endsWith('.css')) css(source,0);
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  else if (!assetType(file)) script(source,0);
// end
  // end
  for (const edit of edits.sort((a,b)=>b.start-a.start)) source = source.slice(0,edit.start) + edit.text + source.slice(edit.end);
  return source;
}

// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
export function projectModelReferences(files) {
  const parents = new Map(), unreadable = [];
  for (const [path, source] of Object.entries(files)) {
    if (!/\.(vue|js|css)$/i.test(path)) continue;
    try {
      rewriteSource(source, path, null, files, null, dependency => {
        if (!parents.has(dependency)) parents.set(dependency, new Set());
        parents.get(dependency).add(path);
      });
    } catch { unreadable.push(path); }
  }
  return model => {
    const pages = new Set(), seen = new Set(), queue = [...parents.get(model) || []];
    for (const file of queue) {
      if (seen.has(file)) continue;
      seen.add(file);
      if (/^src\/(?:views|pages)\/.*\.vue$/.test(file) || file === 'src/App.vue') {
        pages.add(file);
      } else {
        for (const parent of parents.get(file) || []) queue.push(parent);
      }
    }
    return {pages:[...pages].sort(), direct:[...parents.get(model) || []].sort(), unreadable};
  };
}

export function changeSourceTree(files, explicit, action, path, name) {
// end
  const folders = directories(files,explicit);
  const isFolder = folders.includes(path);
  if (!isFolder && !Object.hasOwn(files,path)) throw Error('所选路径已变化，请重新选择。');
  if (action !== 'mkdir' && ['src','src/main.js','bindings.json'].includes(path)) throw Error('工程根目录、启动入口和绑定清单由工作台管理。');
  const matches = key => key === path || key.startsWith(path + '/');
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  if (action === 'rename' && Object.hasOwn(files,loginPagePath) && matches(loginPagePath))
    throw Error('运行登录页使用固定的 LoginPage.vue 路径。');
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  if (action === 'rename' && Object.hasOwn(files,loginAppearancePath) && matches(loginAppearancePath))
    throw Error('运行登录页使用固定的外观文件路径。');
  if (action === 'delete' && Object.hasOwn(files,loginAppearancePath) && !matches(loginAppearancePath)) {
    const appearance = parseLoginAppearance(files[loginAppearancePath],new Set(Object.keys(files)));
    if ([appearance.logo,appearance.background].some(image => image && matches(image)))
      throw Error('图片正在运行登录页中使用，请先替换或移除对应图片。');
  }
  // end
  if (action === 'delete') {
    return {files:Object.fromEntries(Object.entries(files).filter(([key])=>!matches(key))),
      folders:folders.filter(key=>!matches(key)), moved:Object.fromEntries(Object.keys(files).filter(matches).map(key=>[key,null]))};
  }
  if (!['mkdir','rename'].includes(action)) throw Error('未知的文件树操作。');
  const parent = action === 'mkdir' ? path : path.slice(0,path.lastIndexOf('/'));
  if (action === 'mkdir' && !isFolder) throw Error('请选择目标目录。');
  const target = parent + '/' + name;
  const valid = isFolder ? /^[\p{L}0-9_-]+$/u.test(name) :
    validSourcePath(target) && !name.includes('/') && name.endsWith(path.slice(path.lastIndexOf('.')));
  if (!valid) throw Error(isFolder ? '目录名可使用文字、数字、下划线或短横线。' : '请输入有效文件名并保持原扩展名。');
  const folded = value => value.normalize('NFC').toLowerCase();
  if ([...folders,...Object.keys(files)].some(key=>folded(key)===folded(target) && (action==='mkdir' || key!==path))) throw Error('目标位置已有同名文件或目录。');
  if (action==='mkdir') {
    if (target.length>180 || target.split('/').length>7 || folders.length>=288) throw Error('目录长度、层级或数量超出工程限制。');
    return {files,folders:[...folders,target],moved:{}};
  }
  if (target===path) throw Error('请输入不同的名称。');
  const replace = key => matches(key) ? target + key.slice(path.length) : key;
  if ([...folders,...Object.keys(files)].some(key=>replace(key).length>180)) throw Error('更名后的路径超过 180 个字符。');
  const moved = Object.fromEntries(Object.keys(files).filter(matches).map(key=>[key,replace(key)]));
  if (!Object.keys(moved).length) return {files,folders:folders.map(replace),moved};
  const next = {};
  const nextPaths = new Set(Object.keys(files).map(replace));
  for (const [key,source] of Object.entries(files)) {
    try { next[replace(key)] = rewriteSource(source,key,moved,files,nextPaths); }
    catch (error) { throw Error('无法安全更新 ' + key + ' 的引用：' + error.message); }
  }
  return {files:next,folders:folders.map(replace),moved};
}
// end
