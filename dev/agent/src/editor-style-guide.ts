// modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
import {nativeControlKind} from './editor-control-catalog.ts';
import type {PropertyPanel} from './editor-properties.ts';
import {nativeStylePresets, type StyleRule} from './editor-style-presets.ts';

const appearance = {
  background: {terms:/背景的?颜色|背景色|底色|背景|填充色/u, css:['background-color','background'], title:/背景|底色|透明|进度条颜色/u},
  foreground: {terms:/文字的?颜色|字体的?颜色|文本的?颜色|字的颜色|字色|前景色/u, css:['color'], title:/字体|文字|文本|前景|title颜色/iu},
  border: {terms:/边框的?颜色|边框色|边线颜色/u, css:['border-color'], title:/边框/u},
  size: {terms:/字体大小|文字大小|字号/u, css:['font-size'], title:/字体|文字|文本/u},
  radius: {terms:/边框圆角|圆角/u, css:['border-radius'], title:/圆角|直角/u},
} as const;
type Appearance = keyof typeof appearance;
export type StyleTopic = {field: Appearance; state: string; part: string};

const qualifiers = [
  {id:'off', words:/关闭(?:状态)?|关掉/u, source:/inactive-color|关闭/u},
  {id:'on', words:/开启(?:状态)?|打开状态/u, source:/^active-color$|开启/u},
  {id:'hover', words:/鼠标(?:移上去|移上来|移入|移到上面|放上去|悬浮|悬停|经过)|悬浮|悬停|hover/iu, source:/鼠标移入|移入移出|悬浮|悬停|:hover/iu},
  {id:'focus', words:/获得焦点|获取焦点|聚焦|focus/iu, source:/聚焦|焦点|:focus/iu},
  {id:'selected', words:/选中(?:状态)?|勾选/u, source:/选中|勾选|is-checked/u},
];
const parts = [
  {id:'timeline', words:/时间轴/u, source:/时间轴/u},
  {id:'taskaxis', words:/任务轴/u, source:/任务轴/u},
  {id:'head', words:/表头|表格头|列头|header/iu, source:/表格头|表头|header/iu},
  {id:'cell', words:/单元格|表格内容|数据行/u, source:/单元格|内容背景|数据边框/u},
  {id:'node', words:/节点/u, source:/节点/u},
  {id:'title', words:/标题/u, source:/标题|title/iu},
];
const colors: Record<string,string> = {红:'#FF0000',橙:'#FFA500',黄:'#FFFF00',绿:'#008000',青:'#00FFFF',
  蓝:'#0000FF',紫:'#800080',粉:'#FFC0CB',白:'#FFFFFF',黑:'#000000',灰:'#808080',透明:'transparent'};
const normalize = (text: string) => text.trim().toLowerCase().replace(/\s+/gu,'');
const trimPhrases = (text: string) => text.replace(/如何操作|怎么操作|怎么设置|怎么办|怎么做|怎么弄|请问|麻烦|请|教我|我想要?|我希望|帮我|能不能|可不可以|可以|应该|如何|怎么|怎样|当前选中的?|选中的这个|当前的?|这个|这块|该|它|控件|组件|也?改为|换为|调为|设置为|改成|换成|调成|设置成|设成|调整|设置|修改|更换|改一下|换一下|换个|换|改|调|把|让|更|的|时|那就|那|呢|吗|呀|一下|[?？!！。]/gu,'');
function takeValue(text: string) {
  const match = text.match(/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\da-f])|\d+(?:\.\d+)?px|透明|[红橙黄绿青蓝紫粉白黑灰]色/iu);
  if (!match) return {text,value:''};
  const token=match[0];
  return {text:text.replace(token,''), value:colors[token.replace(/色$/u,'')] ?? token};
}

export function styleContinuation(question: string) {
  const {text,value}=takeValue(normalize(question));
  return !!value && trimPhrases(text)==='';
}

function parseTopic(question: string, panel: PropertyPanel, previous?: StyleTopic) {
  const kind=nativeControlKind(panel.type,panel.prototypeName);
  let text=normalize(question);
  // Strip a selected object only in subject position; a request naming another object keeps its own route.
  const names=[panel.name,panel.type,panel.type.split('_').at(-1),kind?.title,panel.prototypeName]
    .filter((name): name is string => !!name).map(normalize).sort((a,b)=>b.length-a.length);
  text=text.replace(/^(?:(?:请问|麻烦|请|我想要?|帮我|如何|怎么|把|将|给|让|当前选中的?|选中的|当前的?|这个|该|它的?)*)/u,'');
  const name=names.find(name=>text.startsWith(name));
  if (name) text=text.slice(name.length);
  const field=(Object.keys(appearance) as Appearance[]).find(key=>appearance[key].terms.test(text));
  if (!field && !(previous && styleContinuation(question))) return;
  const selected=field ?? previous!.field;
  if (field) text=text.replace(appearance[field].terms,'');
  const state=qualifiers.find(item=>item.words.test(text));
  if (state) text=text.replace(state.words,'');
  const part=parts.find(item=>item.words.test(text));
  if (part) text=text.replace(part.words,'');
  const {text:rest,value}=takeValue(text);
  if (trimPhrases(rest) || (value && /px$/iu.test(value)!==['size','radius'].includes(selected))) return;
  return {topic:{field:selected,state:state?.id ?? (!field ? previous!.state : ''),
    part:part?.id ?? (!field ? previous!.part : '')}, value};
}

export function editorStyleGuide(question: string, panel?: PropertyPanel, previous?: StyleTopic) {
  if (!panel) return;
  const request=parseTopic(question,panel,previous);
  if (!request) return;
  const {topic,value}=request, field=appearance[topic.field];
  const state=qualifiers.find(item=>item.id===topic.state), part=parts.find(item=>item.id===topic.part);
  const directNames: Record<Appearance, RegExp>={
    background:/^(?:background-color|背景色|active-color|inactive-color)$/u,
    foreground:/^(?:text-color|active-text-color|文本颜色|(?:时间轴|任务轴)字体颜色)$/u,
    border:/^(?:边框颜色|border-color)$/u, size:/^(?:(?:时间轴|任务轴)字体大小|字号)$/u, radius:/^边框圆角$/u,
  };
  const direct=panel.rows.filter(row=>{
    if (!directNames[topic.field].test(row.name) && !(topic.field==='border' && row.group==='边框' && row.name==='颜色')) return false;
    if (topic.state==='selected') return row.name==='active-text-color';
    if (state) return state.source.test(row.name) && (!part || part.source.test(row.name));
    if (part) return part.source.test(row.name);
    return !/^(?:in)?active-/u.test(row.name);
  });
  if (!direct.length && topic.field==='background' && !topic.state && !topic.part) {
    const on=panel.rows.find(row=>row.name==='active-color');
    const off=panel.rows.find(row=>row.name==='inactive-color');
    if (on && off) {
      const path=(row: typeof on)=>'**'+[row.group,row.name].filter(Boolean).join(' → ')+'**';
      return {topic,answer:'选中 **'+panel.name+'**。开启时的底色在 '+path(on)+'，关闭时的底色在 '+path(off)+
        '。在要更改的那一行设置'+(value?'为 `'+value+'`':'颜色')+'，切换开关核对两种状态后保存页面。'};
    }
  }
  const example=value || (topic.field==='size'?'18px':topic.field==='radius'?'8px':'#167C80');
  if (direct.length) {
    const paths=direct.map(row=>'**'+[row.group,row.name].filter(Boolean).join(' → ')+'**');
    return {topic,answer:'选中 **'+panel.name+'**，在右侧属性面板'+(direct.length===1?'找到':'按要改的位置选择')+
      paths.join(' 或 ')+(topic.field==='size'?'，在值栏调整字号'+(value?'（目标 `'+value+'`）':''):'，在值栏设置'+(value?'为 `'+value+'`':'目标值'))+'。在画布上查看效果，确认后保存页面。'};
  }
  const styleRow=panel.rows.find(row=>row.name==='样式配置');
  if (!styleRow || !Object.hasOwn(nativeStylePresets,panel.type)) return;
  const presets=nativeStylePresets[panel.type];
  const candidates=Object.entries(presets).flatMap(([name,rules])=>{
    if (/图片|图标|自适应/u.test(name) || (part && !part.source.test(name))) return [];
    const eligible: StyleRule[]=rules.filter(([selector])=>{
      const target=name+' '+selector;
      return state ? state.source.test(target) : !qualifiers.some(item=>item.source.test(target));
    });
    const matching=eligible.flatMap(([selector,properties])=>{
      const property=properties.find(property=>(field.css as readonly string[]).includes(property.replace('!','')));
      return property ? [{selector,property}] : [];
    });
    if (!matching.length || !(field.title.test(name) || (state && state.source.test(name)))) return [];
    return [{name,matching}];
  });
  const path=(styleRow.group ? styleRow.group+' → ' : '')+styleRow.name;
  const opening='选中 **'+panel.name+'**，在右侧属性面板打开 **'+path+'**，点击该行的 **配置**。';
  if (candidates.length!==1) {
    const names=candidates.length ? candidates.map(item=>item.name) : Object.keys(presets);
    const answer=candidates.length ? opening+' 在“预置模板”中按要改的位置选择：'+names.map(name=>'“'+name+'”').join('、')+'。'
      : opening+' 这个控件的预置模板里没有可核对的对应规则。可查看的模板有'+names.map(name=>'“'+name+'”').join('、')+'。';
    return {topic,answer};
  }
  const {name,matching}=candidates[0];
  return {topic,answer:renderRules(opening,name,matching,example,!!value,topic.state)};
}

function renderRules(opening: string, name: string, matching: {selector:string;property:string}[], example:string, explicit:boolean, state:string) {
  const css=matching.map(({selector,property})=>selector+' {\n  '+property.replace('!','')+': '+example+
    (property.endsWith('!')?' !important':'')+';\n}').join('\n');
  const answer=[opening,'“预置模板”里的 **'+name+'** 对应这个位置。'+
    (explicit?'按你给的值填写。':'下面用 `'+example+'` 举例，可换成你想要的值。'),
    '```css\n'+css+'\n```',
    '已有对应规则时，只改其中的值。首次设置可在样式末尾另起一行加入上面的规则，保留 `#domId`，它会指向当前控件。',
    '点击样式窗口的 **保存**，在画布上'+(state==='hover'?'把鼠标移入控件，查看效果':state==='focus'?'让控件获得焦点后查看效果':'查看效果')+'。确认后再保存页面。'].join('\n\n');
  return answer;
}

// Semantic selection reuses the existing planning call. Only native preset names are exposed to it.
export function availableStylePresets(panel?: PropertyPanel) {
  return panel?.rows.some(row=>row.name==='样式配置') && Object.hasOwn(nativeStylePresets,panel.type)
    ? Object.keys(nativeStylePresets[panel.type]) : [];
}

export function selectedPresetGuide(panel: PropertyPanel | undefined, question:string, preset:unknown, property:unknown, literal:unknown) {
  if (!panel || typeof preset!=='string' || !availableStylePresets(panel).includes(preset)) return;
  const row=panel.rows.find(row=>row.name==='样式配置')!;
  const path=[row.group,row.name].filter(Boolean).join(' → ');
  const opening='选中 **'+panel.name+'**，在右侧属性面板打开 **'+path+'**，点击该行的 **配置**。';
  const matching=nativeStylePresets[panel.type][preset].flatMap(([selector,fields])=>{
    const field=fields.find(field=>field.replace('!','')===property);
    return field ? [{selector,property:field}] : [];
  });
  const supplied=typeof literal==='string' && literal && question.includes(literal) ? takeValue(normalize(literal)) : undefined;
  const value=supplied && !supplied.text ? supplied.value : '';
  if (matching.length && value && (value.endsWith('px')===['font-size','border-radius'].includes(String(property))))
    return renderRules(opening,preset,matching,value,true,qualifiers.find(q=>q.source.test(preset))?.id ?? '');
  return opening+' 在 **预置模板** 中选择 **'+preset+'**。选择后，对应示例会插入样式编辑区。已配置过时可以直接编辑已有规则。'+
    '在示例中调整要改的值，点击样式窗口的 **保存**，在画布上核对效果后保存页面。';
}
// end
