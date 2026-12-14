// modified by jinlong.feng at 2026-12-01 KF智能客户端开发态
import { parse, compileScript, compileStyle, compileTemplate, babelParse } from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';
import runtime from 'vue/dist/vue.runtime.esm-browser.prod.js?raw';
// modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
import elementPlus from 'element-plus/dist/index.full.min.mjs?raw';
import elementPlusStyles from 'element-plus/dist/index.css?raw';
import elementPlusChinese from 'element-plus/dist/locale/zh-cn.min.mjs?raw';
import elementPlusLicense from 'element-plus/LICENSE?raw';
// modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
import echartsModule from 'echarts/dist/echarts.esm.min?raw';
import echartsNotice from 'echarts/NOTICE?raw';
import echartsLicense from 'echarts/LICENSE?raw';
import responsiveECharts from '../../../dev/ai-client/src/responsive-echarts.js?raw';
const chartCore = '/*!\n' + echartsNotice + '\n' + echartsLicense + '\n*/\n' + echartsModule;
// end

// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import documentSdk from '../../../dev/ai-client/src/document-sdk.js?raw';
import zipBrowser from 'jszip/dist/jszip.min.js?raw';
import zipLicense from 'jszip/LICENSE.markdown?raw';
const zipModule = '/*!\n'+zipLicense.replaceAll('*/','* /')+'\n*/\nconst module={exports:{}};const exports=module.exports;\n'+zipBrowser+'\nexport default module.exports;';
import reportSdk from '../../../dev/ai-client/src/report-sdk.js?raw';
import excelBrowser from 'exceljs/dist/exceljs.min.js?raw';
import excelLicense from 'exceljs/LICENSE?raw';
const excelModule = '/*!\n'+excelLicense+'\n*/\nconst module={exports:{}};const exports=module.exports;\n'+excelBrowser+'\nexport default module.exports;';
// end
import variableSdk from '../../../dev/ai-client/src/variable-sdk.js?raw';
const themeModule = 'element-plus/dist/index.css';
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import scene3d from '../../../dev/ai-client/src/scene3d.js?raw';
import threeRuntime from '../../node_modules/three/build/three.module.min.js?raw';
import threeLicense from '../../node_modules/three/LICENSE?raw';
import controlsSource from 'three/addons/controls/OrbitControls.js?raw';
import loaderSource from 'three/addons/loaders/GLTFLoader.js?raw';
import geometrySource from 'three/addons/utils/BufferGeometryUtils.js?raw';
const libraryModules = {
// end
  // modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  '@kf/scene3d': scene3d,
  echarts: responsiveECharts,
// end
  // end
  // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  '@kf/documents': documentSdk,
  '@kf/reports': reportSdk,
// end
  '@kf/client': variableSdk,
  'element-plus': '/*!\n' + elementPlusLicense + '\n*/\n' + elementPlus,
  // end
  'element-plus/es/locale/lang/zh-cn': elementPlusChinese,
  [themeModule]: 'export {}',
};
// end

// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { instrumentElements } from './element-locations.js';
// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import previewSelection from './preview-selection.js?raw';
// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
import comparisonScroll from './comparison-scroll.js?raw';
// end
// end

// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { assetType } from '../../../dev/ai-client/src/project-assets.mjs';
// end
// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
import { projectCss, resolveResource } from './asset-references.js';
import { decode } from '@jridgewell/sourcemap-codec';

function originalLines(map, firstLine = 1) {
  return map ? decode(map.mappings).map(segments => {
    const segment = segments.find(item => item.length >= 4);
    return segment ? segment[2] + firstLine : 0;
  }) : [];
}
// end
function diagnostic(file, error) {
  return { file:(error.file || file).replace(/^\/+(?=src\/)/,''), message:error.message || String(error), line:Math.max(1,error.line || error.loc?.start?.line || error.loc?.line || 1) };
// end
}

function compileComponent(filename, source, id, files) {
  const { descriptor, errors } = parse(source, { filename });
  if (errors.length) throw errors[0];
  const scoped = descriptor.styles.some((style) => style.scoped);
  const hasScript = descriptor.script || descriptor.scriptSetup;
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
  let script;
  try { script = hasScript ? compileScript(descriptor, { id, genDefaultAs: 'component' }) : null; }
  catch (error) {
    const block = [descriptor.script,descriptor.scriptSetup].find(b => b && error.message.includes(b.content.split('\n').find(line=>line.trim()) || ''));
    if (error.loc && (block || descriptor.scriptSetup || descriptor.script)) error.line = error.loc.line + (block || descriptor.scriptSetup || descriptor.script).loc.start.line - 1;
    throw error;
  }
  // end
  let result = script?.content || 'const component = {};';
  const sourceLines = originalLines(script?.map);
  if (descriptor.template) {
    const template = compileTemplate({
      source: descriptor.template.content, filename, id, scoped,
      compilerOptions: { bindingMetadata: script?.bindings },
    });
    // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
    if (template.errors.length) {
      const error = template.errors[0];
      if (error.loc) error.line = error.loc.start.line + descriptor.template.loc.start.line - 1;
      throw error;
    }
    // end
    const offset = result.split('\n').length;
    originalLines(template.map,descriptor.template.loc.start.line).forEach((line,index) => { sourceLines[offset+index] = line; });
    result += '\n' + template.code + '\ncomponent.render = render;';
  }
  if (scoped) result += '\ncomponent.__scopeId = ' + JSON.stringify('data-v-' + id) + ';';
  const styles = descriptor.styles.map((style) => {
    // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
    const path = style.src ? resolveResource(filename,style.src,files) : filename;
    try {
      const content = projectCss(style.src ? files[path] : style.content,path,files);
      const compiled = compileStyle({source:content, filename:path, id:'data-v-'+id, scoped:style.scoped});
      if (compiled.errors.length) { compiled.errors[0].file = path; throw compiled.errors[0]; }
      return compiled.code;
    } catch (error) {
      error.file ??= path;
      if (!style.src && error.file === filename) error.line = (error.line || 1) + style.loc.start.line - 1;
      throw error;
    }
    // end
  });
  return { code: result + '\nexport default component;', styles, sourceLines };
}

// modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
function linkImports(code, filename, files, modules, original) {
// end
  const imports = babelParse(code, { sourceType: 'module' }).program.body.filter((node) => node.source);
  for (const node of imports.reverse()) {
    const specifier = node.source.value;
    // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
    if (Object.hasOwn(libraryModules, specifier)) {
      modules[specifier] = libraryModules[specifier];
      // modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
      if (specifier === '@kf/scene3d') {
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
        modules['@kf/client'] = variableSdk;
// end
        modules.three = '/*!\n' + threeLicense + '\n*/\n' + threeRuntime;
        modules['three/addons/controls/OrbitControls.js'] = controlsSource;
        modules['three/addons/loaders/GLTFLoader.js'] = loaderSource.replace("'../utils/BufferGeometryUtils.js'", "'three/addons/utils/BufferGeometryUtils.js'");
        modules['three/addons/utils/BufferGeometryUtils.js'] = geometrySource;
      }
      if (specifier === '@kf/documents') modules['@kf-internal/zip'] = zipModule;
// end
      if (specifier === '@kf/reports') modules['@kf-internal/excel'] = excelModule;
// end
      if (specifier === 'echarts') modules['@kf-internal/echarts-core'] = chartCore;
      // end
      continue;
    }
    // end
    if (specifier === 'vue') continue;
    const base = new URL(filename, 'https://project.invalid/');
    const path = decodeURIComponent(new URL(specifier.startsWith('@/') ? '/src/' + specifier.slice(2) : specifier, base).pathname.slice(1));
    const resolved = [path, path + '.js', path + '.vue'].find((entry) => Object.hasOwn(files, entry));
    // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
    if (!resolved || !/^(\.|@\/|\/src\/)/.test(specifier)) {
      const error = Error('无法解析工程引用 ' + specifier);
      const offset = original.indexOf(specifier);
      error.line = offset < 0 ? 1 : original.slice(0,offset).split('\n').length;
      throw error;
    }
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    if (assetType(resolved)) modules['kf/'+resolved] = 'export default ' + JSON.stringify(files[resolved]);
// end
    // end
    code = code.slice(0, node.source.start) + JSON.stringify('kf/' + resolved) + code.slice(node.source.end);
  }
  return code;
}

// modified by jinlong.feng at 2026-12-11 智能客户端预览与版本工作台
// modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
// modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
export function buildPreviewDocument(files, buildId, bindings = {}, liveSnapshot, verifyMount = false, observePage, comparison, dutyReview = false) {
// end
// end
// end
// end
  const modules = { vue: runtime, 'kf/bindings.json': 'export default ' + JSON.stringify(bindings) }, styles = [], issues = [];
  // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
  // Vue normally logs an unhandled setup/render error in a production build.
  // The trial iframe must receive the exception before it acknowledges a candidate.
  if (verifyMount) {
    modules['kf-preview/vue-runtime'] = runtime;
    modules.vue = `export * from 'kf-preview/vue-runtime';
      import {createApp as createVueApp} from 'kf-preview/vue-runtime';
      export function createApp(...args) {
        const app=createVueApp(...args);
        app.config.throwUnhandledErrorInProduction=true;
        return app;
      }`;
  }
  // end
  const available = { ...files, 'bindings.json': '' };
  const lineMaps = {};
  // end
  for (const [file, source] of Object.entries(files)) {
    // modified by jinlong.feng at 2026-12-02 智能客户端手动开发
    try {
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
      if (assetType(file)) continue;
// end
      if (file.endsWith('.css')) {
        const css = projectCss(source,file,available);
        const compiled = compileStyle({source:css,filename:file,id:'kf-file',scoped:false});
        if (compiled.errors.length) throw compiled.errors[0];
        modules['kf/' + file] = 'const css=' + JSON.stringify(compiled.code) + ';const style=document.createElement("style");style.textContent=css;document.head.insertBefore(style,document.head.querySelector("[data-kf-components]"));export default css;';
        continue;
      }
      if (!/\.(vue|js)$/.test(file)) continue;
    // end
      // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
      const componentSource = bindings.schema === 2 && file.endsWith('.vue') ? instrumentElements(file,source) : source;
      const unit = file.endsWith('.vue') ? compileComponent(file, componentSource, String(styles.length) + '-' + Object.keys(modules).length, available) : { code:source, styles:[] };
      // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
      // Observe the real props on the receiving Vue instance only inside the disposable mock.
      // The event stays inside the sandbox. Neither the host nor the model receives its payload.
      if (verifyMount && !liveSnapshot && file===observePage && file.endsWith('.vue')) {
        unit.code += `
          component.mixins = [...(component.mixins || []), {
            mounted() { this.$el.dispatchEvent(new CustomEvent('kf-review-params',
              {detail:this.$props.filters ?? this.$attrs.filters})); },
            updated() { this.$el.dispatchEvent(new CustomEvent('kf-review-params',
              {detail:this.$props.filters ?? this.$attrs.filters})); }
          }];`;
      }
      // end
      // end
      // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
      // modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
      if ((!liveSnapshot || verifyMount) && unit.sourceLines) lineMaps[file] = unit.sourceLines;
      // end
      modules['kf/' + file] = linkImports(unit.code, file, available, modules, source);
      // end
      styles.push(...unit.styles);
    } catch (error) {
      issues.push(diagnostic(file, error));
    }
  }
  if (!modules['kf/src/main.js']) issues.push(diagnostic('src/main.js', '工程缺少可预览的入口。'));
  if (issues.length) return { issues };
  // modified by jinlong.feng at 2026-12-02 智能客户端默认组件库
  if (Object.hasOwn(modules, themeModule)) styles.unshift(elementPlusStyles);
  // end
  const point = bindings.pressure || {};
  const snapshot = liveSnapshot ?? {
    // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
    name: '工程预览', appId: 'preview', releaseId: String(buildId), mode: 'fixture',
    variables:Object.fromEntries((bindings.variables || []).map((p,i) => [p.alias,{value:42+i,unit:p.unit,quality:192,sourceTime:new Date().toISOString()}])),
    // end
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    point: { label: point.label, unit: point.unit, value: bindings.schema === 2 ? 42 : ({P_OUT:580, P_IN:312})[point.tag] ?? null, quality:192, sourceTime:new Date().toISOString() },
    // end
    events: [],
  };
  // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
  // Share samples by alias across both views, even when this edit reordered the bindings.
  if (comparison && !liveSnapshot) {
    snapshot.point.sourceTime = comparison.time;
    snapshot.releaseId = 'comparison';
    for (const [alias, variable] of Object.entries(snapshot.variables)) {
      if (!comparison.samples.has(alias)) comparison.samples.set(alias, 42 + comparison.samples.size);
      variable.value = comparison.samples.get(alias);
      variable.sourceTime = comparison.time;
    }
  }
  // end
  // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
  // Only substitute commands in a disposable fixture. Regular previews keep the original SDK.
  if (dutyReview) {
    if (verifyMount!==true || liveSnapshot || comparison || snapshot.mode!=='fixture')
      throw Error('岗位操作核对需要隔离模拟预览。');
    modules['kf-preview/fixture-sdk'] = variableSdk;
    modules['@kf/client'] = "export * from 'kf-preview/fixture-sdk';\n" +
      "export const {getSetpointPermission,writePoint,getAlarmPermission,ackAlarmCondition,acknowledgePointAlarm}=window.__KF_DUTY_API__;";
  }
  // end
  const payload = JSON.stringify({ modules, styles, buildId, snapshot, lineMaps }).replaceAll('<', '\\u003c');
  const boot = `const { modules, styles, buildId, snapshot, lineMaps } = ${payload};
    window.__KF_STUDIO_PREVIEW__ = { snapshot };
    // modified by jinlong.feng at 2026-12-14 智能客户端岗位操作验收
    ${dutyReview ? 'window.__KF_DUTY_API__=window.__KF_INIT_DUTY__(snapshot);' : ''}
    // end
    if (snapshot.mode === 'kf') window.addEventListener('message', event => {
      const next = event.data;
      if (event.source === parent && next?.channel === 'kf-live-snapshot' && next.buildId === buildId &&
          // modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
          next.snapshot?.mode === 'kf' && next.snapshot.appId === snapshot.appId &&
          (next.snapshot.releaseId === snapshot.releaseId || (next.draftRevision && next.draftRevision === next.snapshot.releaseId))) {
          // end
        // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
        window.__KF_STUDIO_PREVIEW__.snapshot = next.snapshot;
        window.dispatchEvent(new Event('kf-snapshot-change'));
        // end
      }
    });
    const notify = (event, data) => parent.postMessage({ channel: 'kf-vue-preview', buildId, event, data }, '*');
    // modified by jinlong.feng at 2026-12-02 预览原位最大化
    window.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !event.defaultPrevented) notify('escape');
    });
    let priorScroll = new Map();
    window.addEventListener('message', event => {
      if (event.source !== parent || event.data?.channel !== 'kf-preview-resize' || !event.ports[0]) return;
      const port = event.ports[0];
      const offsets = new Map();
      for (const el of document.querySelectorAll('*')) {
        const x = el.scrollLeft, y = el.scrollTop;
        if (x || y || priorScroll.has(el)) {
          const previous = priorScroll.get(el);
          const limitX = Math.max(0, el.scrollWidth - el.clientWidth);
          const limitY = Math.max(0, el.scrollHeight - el.clientHeight);
          offsets.set(el, {
            x:previous?.x > limitX && x >= limitX - 1 ? previous.x : x,
            y:previous?.y > limitY && y >= limitY - 1 ? previous.y : y,
          });
        }
      }
      priorScroll = event.data.expanding ? offsets : new Map();
      port.onmessage = () => {
        for (const [el, offset] of offsets) {
          if (el.isConnected) el.scrollTo({left:offset.x, top:offset.y, behavior:'instant'});
        }
        port.close();
      };
      port.postMessage('ready');
    });
    // end
    const map = document.createElement('script');
    map.type = 'importmap';
    const imports = Object.fromEntries(Object.entries(modules).map(([name, code]) =>
      [name, URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))]));
    map.textContent = JSON.stringify({ imports });
    function runtimeIssue(error) {
      const message = String(error?.message || error);
      for (const frame of String(error?.stack || '').split('\\n')) {
        for (const [name,url] of Object.entries(imports)) {
          if (!name.startsWith('kf/src/') || !frame.includes(url + ':')) continue;
          const line = Number.parseInt(frame.slice(frame.indexOf(url)+url.length+1),10);
          const file = name.slice(3);
          const original = lineMaps[file]?.[line-1] || (file.endsWith('.js') ? line : 0);
          // modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
          return {file,line:original || undefined,message};
          // end
        }
      }
      return {message};
    }
    document.head.append(map);
    const style = document.createElement('style'); style.dataset.kfComponents=''; style.textContent = styles.join('\\n'); document.head.append(style);
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
    document.addEventListener('kf-scene-pick', event => {
      const el = event.target;
      if (!el.dataset.kfStudioFile || !el.dataset.kfStudioId) return;
      notify('scene-part',{file:el.dataset.kfStudioFile,elementId:el.dataset.kfStudioId,part:event.detail});
    });
// end
    let pickEnabled = null;
    window.addEventListener('message', event => {
      const data = event.data;
      // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
      if (event.source !== parent || data?.channel !== 'kf-preview-inspect') return;
      // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
      if (data.action === 'assistant-visible-files' && event.ports[0]) {
        const files = new Set();
        const root = document.getElementById('app');
        for (const element of root.querySelectorAll('[data-kf-studio-root][data-kf-studio-file]')) {
          if (element.getClientRects().length && getComputedStyle(element).visibility === 'visible')
            files.add(element.dataset.kfStudioFile);
          if (files.size >= 100) break;
        }
        event.ports[0].postMessage([...files]);
        event.ports[0].close();
        return;
      }
      // end
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
      if (data.action === 'apply-scene-bindings' && Array.isArray(data.rows)) {
        for (const el of document.querySelectorAll('[data-kf-studio-id]')) {
          if (el.dataset.kfStudioFile === data.file && el.dataset.kfStudioId === data.elementId)
            el.dispatchEvent(new CustomEvent('kf-scene-bindings',{detail:data.rows}));
        }
        return;
      }
// end
      if (data.action === 'conversation-snapshot' && event.ports[0]) {
        const elements = [];
        const root = document.getElementById('app');
        for (const element of root.querySelectorAll('h1,h2,h3,[role=heading],header,footer,nav,[role=navigation],[role=tablist],[role=tab],button,a[href],[role=button]')) {
          const box = element.getBoundingClientRect();
          if (!box.width || !box.height || box.bottom <= 0 || box.top >= innerHeight ||
              box.right <= 0 || box.left >= innerWidth || getComputedStyle(element).visibility !== 'visible' || element.checkVisibility?.({visibilityProperty:true,opacityProperty:true}) === false) continue;
          const label = (element.getAttribute('aria-label') || element.innerText || element.title || '').trim().slice(0,100);
          if (label) elements.push({role:element.getAttribute('role') || element.tagName.toLowerCase(),
            label,top:Math.round(box.top),bottom:Math.round(box.bottom)});
          if (elements.length >= 36) break;
        }
        const text = [];
        const walker = document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
        for (let seen=0; seen<1000 && text.length<32 && walker.nextNode(); seen++) {
          const node = walker.currentNode, parent = node.parentElement;
          const value = node.textContent.trim();
          if (!value || !parent || parent.closest('script,style,textarea,input,select,[contenteditable]') ||
              getComputedStyle(parent).visibility !== 'visible' || parent.checkVisibility?.({opacityProperty:true}) === false) continue;
          const range = document.createRange();
          range.selectNodeContents(node);
          const box = range.getBoundingClientRect();
          if (box.width && box.height && box.top < innerHeight && box.bottom > 0 && box.left < innerWidth && box.right > 0)
            text.push(value.slice(0,80));
        }
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        const selected = [...root.querySelectorAll('[data-kf-scene-selection]')].filter(el => el.getClientRects().length)
          .sort((a,b) => Number(b.dataset.kfScenePickTime) - Number(a.dataset.kfScenePickTime))[0];
        let sceneSelection;
        if (selected) {
          try { sceneSelection = {...JSON.parse(selected.dataset.kfSceneSelection),file:selected.closest('[data-kf-studio-file]')?.dataset.kfStudioFile}; }
          catch { /* Ignore invalid project-authored attributes. */ }
        }
        event.ports[0].postMessage({width:innerWidth,height:innerHeight,elements,text,sceneSelection});
// end
// end
        event.ports[0].close();
        return;
      }
      // end
      // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
      if (data.action === 'pick') {
        pickEnabled = data.enabled == null ? null : data.enabled === true;
        if (pickEnabled === null) showSelectionFrame({});
        return;
      }
      if (data.action === 'selection-frame') {
        showSelectionFrame(data);
        return;
      }
      // end
      // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
      if (data.action === 'locate') locatePreviewChange(data);
      // end
    });

// end
    // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    ${previewSelection}
    // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
    ${comparison && !liveSnapshot ? comparisonScroll : ''}
    // end
    // end
    document.addEventListener('click', e => {
      // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-03 智能客户端工作台配置抽屉
      if (pickEnabled === false) return;
      if (pickEnabled === true) { e.preventDefault(); e.stopImmediatePropagation(); }
      const target = e.target.closest('[data-kf-studio-id]');
// end
      if (target) {
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        if (e.target.tagName === 'CANVAS' && target.dataset.kfSceneSelection) {
          notify('select',{file:target.dataset.kfStudioFile,scenePart:true});
          return;
        }
        const selectedInstance = selectedPreviewInstance(target);
// end
        notify('select', {file:selectedInstance.file,id:selectedInstance.elementId,label:selectedInstance.label,selectedInstance});
        // end
        return;
      }
      const element = e.target.closest('[data-kf-file],[data-kf-edit-id]');
      // end
      if (element) notify('select', { file: element.dataset.kfFile || 'src/App.vue', label: element.dataset.kfLabel || element.dataset.kfEditId });
    }, true);
    // modified by jinlong.feng at 2026-12-11 智能客户端改稿同轮自修复
    if (${verifyMount}) {
      window.addEventListener('error', event => {
        if (event.error) notify('error', runtimeIssue(event.error));
      });
      window.addEventListener('unhandledrejection', event => notify('error', runtimeIssue(event.reason)));
    }
    // end
    import('kf/src/main.js').then(() => notify('ready')).catch(error => notify('error', runtimeIssue(error)));`;
// modified by jinlong.feng at 2026-12-04 智能客户端节点直连与全屏运行
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  const scenePolicy = modules['@kf/scene3d'] ? 'connect-src blob: data:; ' : '';
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  return { issues, html: '<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' blob:; style-src \'unsafe-inline\'; img-src data: blob:; ' + scenePolicy + 'form-action \'none\'; base-uri \'none\'"><style>*{box-sizing:border-box}body{margin:0;font:14px/1.5 system-ui,sans-serif;color:#192743}</style><div id="app"></div><script>' + boot + '<' + '/script></html>' };
// end
// end
// end
}
// end
