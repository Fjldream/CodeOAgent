// modified by jinlong.feng at 2026-12-02 智能客户端代码补全
import { ts as bundled, libFileMap } from 'monaco-editor/esm/vs/language/typescript/ts.worker.js';
import vue from 'vue/dist/vue.d.ts?raw';
import runtimeDom from '@vue/runtime-dom/dist/runtime-dom.d.ts?raw';
import runtimeCore from '@vue/runtime-core/dist/runtime-core.d.ts?raw';
import reactivity from '@vue/reactivity/dist/reactivity.d.ts?raw';
import shared from '@vue/shared/dist/shared.d.ts?raw';
import { componentInterface, templateContext, templateSuggestions, vueDocument } from './studio-vue-completion.js';

const ts = bundled.typescript;
const libraries = new Map(Object.entries(libFileMap).map(([name, content]) => ['/lib/'+name,content]));
for (const [name, content] of Object.entries({vue,'@vue/runtime-dom':runtimeDom,'@vue/runtime-core':runtimeCore,'@vue/reactivity':reactivity,'@vue/shared':shared})) {
  libraries.set('/node_modules/'+name+'/index.d.ts',content);
}
const files = new Map(), components = new Map();
let version = 0;
const options = {
  allowJs:true, allowNonTsExtensions:true, target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.ESNext,
  moduleResolution:ts.ModuleResolutionKind.NodeJs, moduleDetection:ts.ModuleDetectionKind.Force,
  baseUrl:'/', paths:{'@/*':['src/*']}, skipLibCheck:true, allowSyntheticDefaultImports:true,
};
function content(path) { return files.get(path)?.text ?? libraries.get(path); }
function resolveFile(spec, parent) {
  if (spec.startsWith('.') || spec.startsWith('@/') || spec.startsWith('/src/')) {
    let path;
    try {
      path = decodeURIComponent(new URL(spec.replace(/^@\//,'/src/'), 'https://kf.invalid'+parent).pathname);
    } catch { return; } // A partially typed escape sequence has no resolvable module yet.
    for (const target of [path,path+'.js',path+'.ts',path+'.vue.ts',path+'/index.js',path+'/index.vue.ts']) {
      if (files.has(target)) return target;
    }
  }
  const declaration = '/node_modules/'+spec+'/index.d.ts';
  if (libraries.has(declaration)) return declaration;
}
const host = {
  getCompilationSettings:() => options, getCurrentDirectory:() => '/', getDefaultLibFileName:() => '/lib/lib.es2022.full.d.ts',
  getScriptFileNames:() => [...files.keys(),'/node_modules/vue/index.d.ts'],
  getScriptVersion:path => String(files.get(path)?.version || 0), getProjectVersion:() => String(version),
  fileExists:path => content(path) !== undefined, readFile:content, readDirectory:() => [],
  getScriptSnapshot(path) {
    const source = content(path);
    if (source !== undefined) return ts.ScriptSnapshot.fromString(source);
  },
  resolveModuleNames:(names, parent) => names.map(spec => {
    const target = resolveFile(spec,parent);
    if (target) return {resolvedFileName:target,extension:target.endsWith('.d.ts') ? ts.Extension.Dts : target.endsWith('.ts') ? ts.Extension.Ts : ts.Extension.Js};
  }),
};
const service = ts.createLanguageService(host);

function updateFile(path,text) {
  if (files.get(path)?.text !== text) files.set(path,{text,version:++version});
}
function synchronize(changes) {
  for (const [path,source] of changes) {
    const filename = '/'+path+(path.endsWith('.vue') ? '.ts' : '');
    if (source === null) {
      components.delete(filename);
      files.delete(filename);
      version++;
    } else if (path.endsWith('.vue')) {
      const document = vueDocument(source);
      components.set(filename,{...document,source});
      updateFile(filename,document.script);
    } else updateFile(filename,source);
  }
}

function templateScript(filename, document, expression) {
  const program = service.getProgram();
  const file = program.getSourceFile(filename);
  const checker = program.getTypeChecker();
  const bindings = checker.getSymbolsInScope(file, ts.SymbolFlags.Value | ts.SymbolFlags.Alias)
    .filter(symbol => symbol.declarations?.some(d => d.getSourceFile() === file) && ts.isIdentifierText(symbol.name,ts.ScriptTarget.Latest))
    .map(symbol => symbol.name).filter(name => name !== 'default');
  const props = [...componentInterface(ts,program,filename).props].filter(name =>
    ts.isIdentifierText(name,ts.ScriptTarget.Latest) && !bindings.includes(name));
  const declarations = props.map(name => 'declare const '+name+': any;').join('\n');
  return document.script + '\n' + declarations + '\nconst __kfBindings = {' + bindings.join(',') + '};\n{\n' +
    (bindings.length ? 'const {'+bindings.join(',')+'} = {} as import("vue").ShallowUnwrapRef<typeof __kfBindings>;\n' : '') + expression;
}

function importPaths(prefix, filename) {
  const match = /(?:\bfrom\s*|\bimport\s*(?:\(\s*)?|\brequire\s*\(\s*)["']([^"'\n]*)$/.exec(prefix);
  if (!match) return;
  const typed = match[1], base = filename.split('/').slice(0,-1);
  const items = [];
  for (const target of files.keys()) {
    if (target === filename) continue;
    const path = target.replace(/\.vue\.ts$/,'.vue');
    let spec = path.replace(/^\/src\//,'@/');
    if (!typed.startsWith('@/')) {
      const parts = path.split('/');
      let same = 0;
      while (same < base.length && base[same] === parts[same]) same++;
      spec = ('../'.repeat(base.length-same) || './') + parts.slice(same).join('/');
    }
    items.push({label:spec,kind:'file'});
  }
  items.push({label:'vue',kind:'module'});
  return {items,replace:typed.length};
}

function query({path,offset,kind}) {
  const filename = '/'+path+(path.endsWith('.vue') ? '.ts' : '');
  const document = components.get(filename);
  let projected;
  if (document) {
    const block = document.blocks.find(block => offset >= block.start && offset <= block.end);
    if (block?.tag === 'template') {
      const context = templateContext(document.source,block.start,offset);
      if (context.expression === undefined) {
        if (kind !== 'completion' || (context.attribute === undefined && context.partialTag === undefined)) return;
        return {items:templateSuggestions(ts,service.getProgram(),filename,context,resolveFile),
          replace:(context.attribute ?? context.partialTag).length};
      }
      projected = templateScript(filename,document,context.expression);
      offset = projected.length;
      updateFile(filename,projected);
    } else if (block?.tag !== 'script') return;
  }
  try {
    if (kind === 'signature') {
      const help = service.getSignatureHelpItems(filename,offset,undefined);
      if (!help) return;
      const display = ts.displayPartsToString;
      return {activeSignature:help.selectedItemIndex,activeParameter:help.argumentIndex,signatures:help.items.map(item => {
        const parameters = item.parameters.map(parameter => ({label:display(parameter.displayParts),documentation:display(parameter.documentation)}));
        return {label:display(item.prefixDisplayParts)+parameters.map(p=>p.label).join(display(item.separatorDisplayParts))+display(item.suffixDisplayParts),
          parameters,documentation:display(item.documentation)};
      })};
    }
    const paths = importPaths(files.get(filename).text.slice(0,offset),filename);
    if (paths) return paths;
    const result = service.getCompletionsAtPosition(filename,offset,{});
    return {items:(result?.entries || []).filter(item=>!item.name.startsWith('__kf')).map(item=>({
      label:item.name,kind:item.kind,sortText:item.sortText,insertText:item.insertText,
    }))};
  } finally {
    if (projected !== undefined) updateFile(filename,document.script);
  }
}

self.onmessage = ({data}) => {
  try {
    synchronize(data.changes);
    self.postMessage({id:data.id,result:query(data)});
  } catch (error) {
    self.postMessage({id:data.id,error:String(error.message || error)});
  }
};
// end
