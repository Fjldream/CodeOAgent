// modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
import {babelParse, parse} from '@vue/compiler-sfc/dist/compiler-sfc.esm-browser.js';
import {mountedVueFiles, projectPageLayout} from './variable-usage.js';

const navigationWord = /导航|底栏|底部栏|菜单入口|侧栏入口|tab\s*bar|\bnavigat(?:e|ion)\b/iu;
const bottomWord = /(?:底部|底端|下方|底边|下边)(?:的)?(?:导航(?:栏)?|菜单|标签栏)|底栏|bottom\s*(?:nav(?:igation)?|bar)|tab\s*bar/iu;
const relocate = /(?:改[为到成]|移[至到]|挪[至到]|换[成到]|放[到在])(?:页面|屏幕)?(?:顶部|上方|侧边|左侧|右侧)/u;
const remove = /(?:去掉|删[掉除]|移除|取消|隐藏|无需|不需要|不保留|不用|不要)(?!改|动|删|移|拆|隐藏)/u;
const navigationAction = /(?:添加|新增|增加|补上|补齐|设置|固定|吸底|调整|接入|接上|登记|切换|跳转|导向|保留|保持|改[为成到]|移[至到]|放[在到]|留[在着下]|去掉|删除|移除|修复|修好|可[以点]|能点|remove|retain|keep|switch|link|add)/iu;
const deepOnly = /仅(?:能|可|在|从|通过)|只(?:能|可|在|从|通过)|不(?:放|进|加|出现在|显示在|加入|放入)(?:到)?(?:主|底部|公共)?(?:导航|菜单)|详情页[^，。；]{0,12}内部(?:跳转|打开)/u;
const preserve = /保留|保持|不动|不改|维持|留在原位|keep|retain/iu;
const appearance = /颜色|配色|字号|字体|圆角|阴影|文案|color|font|palette/iu;
const wordBreak = /[。；;，,\n]/u;

function navigationRequest(goal, supplements) {
  const messages = [goal, ...supplements.map(item => typeof item === 'string' ? item : item?.text)].filter(Boolean);
  let bottom = false;
  function readClause(clause) {
    if (bottomWord.test(clause)) bottom = !remove.test(clause) && !relocate.test(clause);
    else if (bottom && navigationWord.test(clause) && relocate.test(clause)) bottom = false;
  }
  for (const text of messages) for (const clause of text.split(wordBreak)) readClause(clause);
  const clauses = messages.flatMap(text=>text.split(wordBreak));
  const publicRequest = clauses.some(clause=>navigationWord.test(clause) && navigationAction.test(clause) && !appearance.test(clause) && !deepOnly.test(clause));
  const latestMenuChange = clauses.filter(clause=>navigationWord.test(clause) && !preserve.test(clause) && !appearance.test(clause)).at(-1);
  const removeOnly = clauses.filter(clause=>navigationWord.test(clause)).at(-1);
  const changeRequested = clauses.some(clause=>navigationWord.test(clause) && navigationAction.test(clause) && !preserve.test(clause) && !appearance.test(clause) && !deepOnly.test(clause));
  return {bottom,publicRequest,changeRequested:changeRequested || Boolean(bottom && latestMenuChange && remove.test(latestMenuChange)),clauses,removing:removeOnly && remove.test(removeOnly) && !bottom};
}

function landmark(node) {
  const attrs = node.props || [];
  const attr = key=>attrs.find(prop=>prop.type === 6 && prop.name === key)?.value?.content || '';
  return node.tag === 'nav' || /^(navigation|tablist|menubar)$/u.test(attr('role')) ||
    /(?:^|[\s_-])(?:nav|tab[-_]?bar|navbar|navigation)(?:$|[\s_-])/iu.test(attr('class'));
}

function inspectNavigation(source, path) {
  const result = {parts:[],wiring:[],labels:new Set(),references:new Set(),allPages:false};
  const handlers = new Set();
  if (!path.endsWith('.vue') || !source || !/nav|tablist|menubar|tab[-_]?bar/iu.test(source)) return result;
  const {descriptor} = parse(source,{filename:path});
  function visit(node, inside, restricted) {
    if (!node) return;
    const attrs = node.props || [];
    if (attrs.some(prop=>prop.name === 'if' && prop.exp?.content === 'false')) return;
    for (const prop of attrs) {
      if (prop.name !== 'on') continue;
      const event = prop.arg?.content;
      if (event !== 'navigate' && !(inside && ['click','change','select'].includes(event))) continue;
      const expression = prop.exp?.content || '';
      result.wiring.push(expression);
      const callee = /^\s*([\w$]+)(?:\s*\(|\s*$)/u.exec(expression)?.[1];
      if (callee) handlers.add(callee);
    }
    const isLandmark = landmark(node);
    const inNav = inside || isLandmark;
    if (inNav) {
      if (node.type === 2 && node.content.trim()) {
        result.labels.add(node.content.trim());
        result.parts.push(node.content.trim());
      }
      if (node.type === 1) result.parts.push(node.tag);
      restricted ||= attrs.some(prop=>['if','show'].includes(prop.name) && !/^(?:\w+\.)?pages\.length\s*(?:[><=]+\s*\d+)?$/u.test(prop.exp?.content?.trim() || ''));
      for (const prop of attrs) {
        const key = prop.arg?.content || prop.name;
        if (['on','for','if','show'].includes(prop.name) || /^(?:href|to|aria-label|aria-current|aria-selected|data-page-id|active|model-value)$/u.test(key) ||
            (prop.name === 'bind' && key === 'class' && /active|current|selected/i.test(prop.exp?.content))) {
          const expr = prop.exp?.content || prop.value?.content || '';
          result.parts.push(key+'='+expr);
          if (key === 'aria-label') result.labels.add(expr);
          for (const match of expr.matchAll(/['"]([\w/-]+)['"]/gu)) result.references.add(match[1]);
          if (prop.name === 'for' && !restricted && /\s+(?:in|of)\s+(?:\w+\.)?pages\s*$/u.test(expr)) {
            // Conditional children can hide individual entries even when the outer loop uses the full catalogue.
            if (!/(?:v-if|v-show)\s*=/u.test(node.innerLoc?.source || node.children?.map(child=>child.loc?.source || '').join('') || '')) result.allPages = true;
          }
        }
      }
    }
    for (const child of node.children || []) visit(child,inNav,restricted);
  }
  visit(descriptor.template?.ast,false,false);
  // Limit script comparisons to handlers actually bound in the navigation markup.
  for (const script of [descriptor.scriptSetup, descriptor.script]) {
    if (!script || !handlers.size) continue;
    try {
      for (const node of babelParse(script.content,{sourceType:'module',plugins:['typescript','jsx']}).program.body) {
        const declarations = node.type === 'VariableDeclaration' ? node.declarations : [node];
        for (const declaration of declarations) {
          if (handlers.has(declaration.id?.name)) result.wiring.push(script.content.slice(declaration.start,declaration.end));
        }
      }
    } catch { /* The build check reports syntax errors; only inspect valid handlers here. */ }
  }
  return result;
}

function navigationOwners(files, layout, changed) {
  const candidates = new Set([layout.entry,...mountedVueFiles(files,layout.entry)]);
  // The App can render a navigation component from its homepage while the router resolves dynamic views.
  if (layout.home !== layout.entry) for (const file of mountedVueFiles(files,layout.home)) candidates.add(file);
  const otherViews = new Set((layout.pages || []).filter(page=>page.id !== layout.defaultId).map(page=>page.file));
  return [...candidates].filter(file=>file.endsWith('.vue') && !otherViews.has(file) && typeof files[file] === 'string')
    .map(file=>({file,...(changed.get(file) || inspectNavigation(files[file],file))})).filter(owner=>owner.parts.length);
}

function exposesPage(owner, page) {
  return owner.allPages || owner.labels.has(page.title) || owner.references.has(page.id);
}

export function navigationReviewScope({files, original = {}, changed = [], goal = '', supplements = [], tasks = [], force = false}) {
  const request = navigationRequest(goal,supplements);
  const before = projectPageLayout(original);
  const layout = projectPageLayout(files);
  const currentNav = new Map(), previousNav = new Map(), navChanges = [], handlerChanges = [];
  for (const file of changed.filter(file=>file.endsWith('.js'))) {
    if (/\b(?:export\s+function|export\s+const)\s+providePageNavigation\b/u.test(original[file] || files[file] || '')) handlerChanges.push(file);
  }
  for (const file of changed.filter(file=>file.endsWith('.vue'))) {
    const next = inspectNavigation(files[file],file), prev = inspectNavigation(original[file],file);
    currentNav.set(file,next); previousNav.set(file,prev);
    if (JSON.stringify(next.parts) !== JSON.stringify(prev.parts)) navChanges.push(file);
    else if (JSON.stringify(next.wiring) !== JSON.stringify(prev.wiring)) handlerChanges.push(file);
  }

  const oldPages = before.pages || [], pages = layout.pages || [];
  const added = pages.filter(page=>!oldPages.some(old=>old.id === page.id));
  const registryFile = layout.registry || before.registry;
  const registryChanged = changed.includes(registryFile) && JSON.stringify(oldPages) !== JSON.stringify(pages);
  const newPageTasks = tasks.filter(task=>!Object.hasOwn(original,task.file) && Object.hasOwn(files,task.file) && task.role === 'page');
  if (!force && !added.length && !navChanges.length && !handlerChanges.length && !registryChanged && !request.changeRequested && !newPageTasks.length) return null;
  const home = pages.find(page=>page.id === layout.defaultId);
  const scope = {home,pages,targets:[],bottom:request.bottom,ownerFile:layout.entry,registryFile,findings:[],notes:[]};
  if (handlerChanges.length === 1) scope.handlerFile = handlerChanges[0];
  if (!home) {
    if (before.pages && (changed.includes(before.registry) || changed.includes(before.entry))) {
      const file = changed.includes(before.registry) ? before.registry : before.entry;
      scope.findings.push({file,message:'修改后的页面清单或默认页无法识别。请恢复已有页面登记及首页挂载。'});
    } else if (request.publicRequest) scope.notes.push('当前工程没有可识别的页面登记，导航目标需在预览中确认。');
    return scope.findings.length || scope.notes.length ? scope : null;
  }

  const owners = navigationOwners(files,layout,currentNav);
  const oldOwners = navigationOwners(original,before,previousNav);
  const navOwner = owners.find(owner=>navChanges.includes(owner.file)) || oldOwners.find(owner=>navChanges.includes(owner.file) && files[owner.file]) || owners[0] || oldOwners[0];
  if (navOwner && files[navOwner.file]) scope.ownerFile = navOwner.file;
  if (changed.includes(layout.entry) && navOwner && !navChanges.includes(navOwner.file) &&
      owners.every(owner=>owner.file !== navOwner.file)) scope.ownerFile = layout.entry;

  const missing = newPageTasks.filter(task=>!pages.some(page=>page.file === task.file));
  if (missing.length) scope.findings.push({file:registryFile,message:'新增页面尚未登记：'+missing.map(task=>task.file).join('、')+'。'});
  const oldById = new Map(oldPages.map(page=>[page.id,page]));
  const onlyAdded = added.length && !navChanges.length && !handlerChanges.length && oldPages.every(previous=>pages.some(page=>page.id === previous.id && page.file === previous.file && page.title === previous.title));
  const publicOwners = request.removing && owners.length ? owners : [...owners,...oldOwners];
  for (const page of pages) {
    if (page.id === home.id) continue;
    const relevantClauses = request.clauses.filter(text=>text.includes(page.title));
    const excluded = relevantClauses.some(text=>deepOnly.test(text));
    const publicPage = publicOwners.some(owner=>exposesPage(owner,page));
    const addedPage = !oldById.has(page.id);
    if (onlyAdded && !addedPage && !request.bottom && !relevantClauses.length) continue;
    if (!excluded && (publicPage || (request.publicRequest && (addedPage || relevantClauses.length)))) scope.targets.push(page);
  }
  if (!force && !scope.targets.length && !scope.findings.length) {
    if (!request.publicRequest || request.removing) return null;
    scope.notes.push('未识别到可从首页导航核对的其他页面入口。');
  }
  return scope;
}
// end
