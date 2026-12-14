// modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
import {createRequire} from 'node:module';
import {existsSync} from 'node:fs';
import {ClientError} from './project-store.mjs';
import {draftCapacityIssue} from './project-assets.mjs';
import {readSelectedInstance} from './selected-data-edit.mjs';

const frontend = createRequire(new URL('../../../devFront/package.json', import.meta.url));
const installed = new URL('../center/login-parser.cjs', import.meta.url);
const parseVue = () => existsSync(installed)
  ? createRequire(import.meta.url)('../center/login-parser.cjs').parse
  : frontend('@vue/compiler-dom').parse;

export function checkSelection(input, locate) {
  const {file, source, selection, range} = input;
  let exact;
  try { exact = locate(file,source,selection); } catch {}
  if (!exact || exact.start !== range?.start || exact.end !== range?.end)
    throw new ClientError(422,'选区与当前源码位置冲突，请重新点选后再修改。');
}

// Compare bytes outside the Vue node, just like the workbench. Do not absorb sibling nodes.
// Only unwrap a matching pair of generated annotations, never arbitrary surrounding markup.
export function selectedFragment(input, fragment, locate) {
  const {file, source, selection, range} = input;
  const before = source.slice(0,range.start), after = source.slice(range.end);
  const wrapper = /^<!--\s*modified by jinlong\.feng at \d{4}-\d{2}-\d{2} [^<>\r\n]+?-->\s*([\s\S]+?)\s*<!--\s*end\s*-->$/u;
  const trimmed = fragment.trim();
  const body = wrapper.exec(trimmed)?.[1] ?? trimmed;
  const candidate = before + body + after;
  let next;
  try { next = locate(file,candidate,selection); } catch {}
  if (!next || next.start !== before.length || next.end !== before.length + body.length)
    throw Error('改动超出了选中元素。只替换该元素，不在标签前后添加注释或其他节点。');
  if (body === source.slice(range.start,range.end)) throw Error('选中元素没有实际变化。');
  return body;
}

const colours = new Map([['白','#fff'],['黑','#000'],['红','#f00'],['蓝','#00f'],['绿','#008000']]);
const lengths = new Map([['字号','font-size'],['字体大小','font-size'],['内边距','padding'],
  ['外边距','margin'],['圆角','border-radius'],['字间距','letter-spacing']]);

// A whole utterance must describe one edit. Questions, qualifications and multiple targets go to dialogue.
function styleRequest(message) {
  const text = message.replace(/\s+/gu,'').replace(/^请调整选中组件的样式[，,]/u,'').replace(/[。！!]$/u,'')
    .replace(/^(?:请|帮我)?(?:把|将)?(?:这个|选中的|当前)?/u,'');
  const subject = /^(按钮|链接|标题)/u.exec(text)?.[1] || '';
  const value = text.slice(subject.length).replace(/^的/u,'');
  if (/^(?:文字|字体|字|文本)(?:看不见|看不到|不可见|不显示|看不清)[，,。]?(?:只有)?(?:鼠标)?(?:放上去|移上去|划上去|悬浮|悬停|移入|移到上面|hover)(?:时|后)?才(?:能)?(?:看到|看见|显示|可见|看清)$/iu.test(value))
    return {property:'color',subject,restore:true};
  const color = /^(文字|字体|字|文本|背景)(?:颜色|色)?(?:改成|调整为|改为|设为|设置为|换成|变成)(#[a-f0-9]{6}|#[a-f0-9]{3}|[白黑红蓝绿]色?)$/iu.exec(value);
  if (color) return {property:color[1]==='背景' ? 'background-color' : 'color',
    value:colours.get(color[2][0]) || color[2], subject};
  const length = /^(字号|字体大小|内边距|外边距|圆角|字间距)(?:改成|调整为|改为|设为|设置为|换成|变成)(\d{1,3})(?:px|像素)$/iu.exec(value);
  if (!length || +length[2]>200 || (lengths.get(length[1])==='font-size' && +length[2]<8)) return;
  return {property:lengths.get(length[1]),value:Number(length[2])+'px',subject};
}

function selectedNode(root, start, ancestors) {
  function find(node) {
    if (node.type!==1 || node.loc.start.offset>start || node.loc.end.offset<=start ||
        node.props.some(prop=>prop.type===7 && prop.name==='for')) return;
    if (node.loc.start.offset===start) return node;
    for (const child of node.children) {
      const found = find(child);
      if (found) {
        const names=node.props.find(p=>p.name==='class')?.value?.content;
        if (names) for (const name of names.split(/\s+/u)) ancestors.add('.'+name);
        return found;
      }
    }
  }
  const template = root.children.find(node=>node.tag==='template');
  if (template) return find(template);
}

// Recover a colour already authored for both the static class and its hover state.
// Only change the leaf declaration: shared selectors, state rules and unrelated links stay untouched.
function authoredColour(styles, classes, ancestors) {
  const normal = new Set(), hover = new Set();
  for (const sheet of styles) {
    for (const rule of sheet.nodes) {
      if (rule.type!=='rule') continue;
      for (const name of classes) {
        const primary = '.'+name;
        const parts = rule.selector.split(/\s+/u);
        const state = parts.pop()===primary+':hover' && (parts.length===0 ||
          (parts.length===1 && ancestors.has(parts[0])));
        if (rule.selector!==primary && !state) continue;
        for (const declaration of rule.nodes) {
          if (declaration.prop!=='color' || !/^#(?:[a-f\d]{3}|[a-f\d]{6})$/i.test(declaration.value)) continue;
          (state ? hover : normal).add(declaration.value.toLowerCase());
        }
      }
    }
  }
  const [color] = normal;
  return normal.size===1 && hover.size===1 && hover.has(color) ? color : undefined;
}

function changeDeclaration(input, request, usage) {
  const {source,range} = input;
  const root = parseVue()(source,{parseMode:'sfc'});
  const ancestors = new Set();
  const element = selectedNode(root,range.start,ancestors);
  if (!element || element.loc.end.offset!==range.end || element.tagType!==0 ||
      element.props.some(p=>p.type===7 && p.name==='bind' && (!p.arg?.isStatic || ['class','style'].includes(p.arg.content)))) return;
  const {tag,props,loc} = element;
  if (request.restore && element.children.some(child=>child.type===1)) return;
  if (request.subject==='按钮' && !['a','button'].includes(tag) ||
      request.subject==='链接' && tag!=='a' || request.subject==='标题' && !/^h[1-6]$/.test(tag)) return;
  const parseCss = usage.parseCss || frontend('postcss').parse;
  const styles = root.children.filter(node=>node.tag==='style').map(node=>{
    if (node.props.some(p=>['src','lang','module'].includes(p.name))) throw Error('unsupported style');
    return parseCss(node.children[0]?.content || '');
  });
  const {property} = request;
  const names = props.find(p=>p.name==='class')?.value?.content.split(/\s+/u) || [];
  const value = request.restore ? authoredColour(styles,names,ancestors) : request.value;
  if (!value) return;
  for (const style of styles) {
    let blocked = false;
    style.walkDecls(property,decl=>{ if (decl.important) blocked=true; });
    if (blocked) return;
  }
  const original = loc.source;
  const attribute = props.find(p=>p.type===6 && p.name==='style');
  if (!attribute) {
    const at = 1+tag.length;
    return original.slice(0,at)+' style="'+property+': '+value+';"'+original.slice(at);
  }
  const raw = attribute.value?.loc.source;
  if (!raw || !/^["']/.test(raw) || raw.slice(1,-1)!==attribute.value.content) return;
  const inline = parseCss('x{'+attribute.value.content+'}');
  if (inline.nodes.length!==1) return;
  const declarations = inline.first;
  if (!declarations.nodes.every(node=>node.type==='decl')) return;
  const matches = declarations.nodes.filter(decl=>decl.prop===property);
  if (matches.length>1 || matches[0]?.important || matches[0]?.value===value) return;
  if (matches.length) matches[0].value=value;
  else declarations.append({prop:property,value});
  const at = attribute.value.loc.start.offset - range.start + 1;
  return original.slice(0,at) + declarations.toString().slice(2,-1) + original.slice(at+raw.length-2);
}

export function localStyleEdit(input, files, usage, notify) {
  const {workspace,conversation,file,selection,message} = input;
  if (!workspace || !selection || !input.range || !file.endsWith('.vue') || input.referenceId ||
      input.decisions?.length || workspace.decisions?.length || workspace.supplements?.length ||
      workspace.pendingPoints?.length || workspace.repairFile || workspace.checkpoint || workspace.taskId ||
      conversation?.response || conversation?.sceneSelection || conversation?.modelPath ||
      (conversation && conversation.text.trim()!==message.trim())) return;
  const request = styleRequest(message);
  if (!request) return;
  let instance;
  try { instance=readSelectedInstance(workspace.selectedInstance,file,selection); }
  catch (error) { throw new ClientError(422,error.message); }
  if (instance && (instance.instanceCount!==1 || instance.guardExpression)) return;
  let fragment;
  try { fragment=changeDeclaration(input,request,usage); }
  catch { return; } // Unknown syntax must use the normal edit and review pipeline.
  if (!fragment) return;
  const body = selectedFragment(input,fragment,usage.selectedRegionRange);
  const source = input.source.slice(0,input.range.start)+body+input.source.slice(input.range.end);
  const problem = draftCapacityIssue({...files,[file]:source});
  if (problem) throw new ClientError(422,problem);
  const editAnnouncement = request.restore ? '恢复选中元素的常态文字颜色，保留悬停样式。' : '仅调整选中元素的样式。';
  notify?.('',{activity:'edit-announcement',message:editAnnouncement});
  notify?.('',{file,operation:'patch',progress:'调整选中元素样式'});
  notify?.('',{file,operation:'patch',activity:'validate',version:1});
  return {file,source,editAnnouncement,message:'已调整选中元素样式。',workspaceResult:true,
    updated:{[file]:source},files:{},review:[{file,data:'none',rawTrend:false}]};
}
// end
