// modified by jinlong.feng at 2026-12-01 二维控件通用配置指导
import {controlInputs, detailPresets, nativeInputs, type InputContract} from './editor-input-contracts.ts';
import {nativeControlKind} from './editor-control-catalog.ts';
import {editorFieldLabel} from './editor-field-labels.ts';
import type {PropertyPanel} from './editor-properties.ts';

type Select = (instruction:string,input:object)=>Promise<any>;
type Choice = {field:number; value?:string};
type Guide = {answer:string; fields:string[]};
const fieldKey=(id:number)=>JSON.stringify(nativeInputs[id].slice(0,2));
const common = new Set(['基本','位置','大小','其他','尺寸策略','安全策略']);
const path = (group:string,name:string)=>'**'+[group,name].filter(Boolean).join(' → ')+'**';
const shortQuote = (value:string)=>'「'+value+'」';

function currentInputs(panel:PropertyPanel) {
  if (!Object.hasOwn(controlInputs,panel.type)) return [];
  return controlInputs[panel.type].filter(id=>{
    const [group,name]=nativeInputs[id];
    return panel.rows.some(r=>r.group===group && r.name===name);
  });
}
function safePresets(panel:PropertyPanel) {
  return panel.rows.some(r=>r.name==='详细配置') && Object.hasOwn(detailPresets,panel.type) ? detailPresets[panel.type] : [];
}
function editorHint([group,name,kind,options]:InputContract,value?:string) {
  const location=path(group,name);
  if (name==='绘图区数量') {
    return '先查看 '+location+' 的原值。每项是该列的绘图区数，列与列用英文逗号分隔。'+
      (value?'若从默认的一个绘图区开始，可填写 `'+value+'`。':'例如 `1,1,0,0` 表示横向两列、每列一个绘图区。')+
      '按 Enter 确认。这个操作会重建绘图区，已有曲线或系列的页面请先保留副本。';
  }
  if (kind==='textBoxButton'||kind==='textButton') return '单击 '+location+' 的值栏，再点 **...** 打开 **文本编辑器**。在“输入文本”中'+(value?'填写 '+shortQuote(value):'填写要显示的文字')+'，点击 **确定**。';
  if (kind==='resourcePicker') return '单击 '+location+' 的值栏，再点 **...** 打开数据源列表。选择工程内已有的数据源，点击窗口底部的 **确认**。事件窗需要兼容的 KS4.0 数据源。列表为空时，先在工程中配置相应数据源，再回到该行选择。';
  if (kind==='dialog' && name==='瓦片图配置') return '在 '+location+' 点击 **配置**。在“主瓦片图加载”右侧点 **...** 选择工程已有的瓦片图，再核对中心点和默认图层，点击 **确认**。';
  if (kind==='dialog') return '在 '+location+' 点击 **配置**，打开'+name+'窗口。';
  if (kind==='combobox') {
    return '单击 '+location+' 右侧的值，展开下拉框'+(value?'，选择 '+shortQuote(value):
      '，从 '+(options||[]).slice(0,10).map(shortQuote).join('、')+' 中选择所需项')+'，再点另一行确认。';
  }
  return '单击 '+location+' 的值栏，'+(value?'输入 '+shortQuote(value):kind==='numberbox'?'输入所需数值':'填写所需内容')+'，按 Enter 确认。';
}
function render(panel:PropertyPanel,items:Choice[],presets:string[]=[],overview=false):Guide {
  const lines=['选中 **'+panel.name+'**，打开右侧的 **属性** 面板。'];
  if (overview) {
    const first=items[0] && nativeInputs[items[0].field];
    const topic=presets[0] || (first && (editorFieldLabel(panel.type,first[1])||first[1]));
    if(topic) lines.push('初次使用，可以先试 **'+topic+'**。');
  }
  for(const {field,value} of items){
    const input=nativeInputs[field], meaning=editorFieldLabel(panel.type,input[1]);
    let step=(meaning?'**'+meaning+'**。':'')+editorHint(input,value);
    if(overview && input[1]==='绘图区数量') step+=' 可比较两种排布：一列两区填 `2,0,0,0`，两列各一区填 `1,1,0,0`。';
    const other=overview && value && input[3]?.find(v=>v!==value);
    if(other) step+=' 要比较效果，也可以在同一行改选 '+shortQuote(other)+'。';
    lines.push(step);
  }
  const config=panel.rows.find(r=>r.name==='详细配置');
  if(config && presets.length) lines.push('打开 '+path(config.group,config.name)+'，点 **配置**。在 **预置模板** 中选择 '+
    presets.map(shortQuote).join('、')+'。新控件可以先用模板中的示例，在窗口点击 **保存** 查看效果，再改成自己的内容。已有配置时，先核对模板插入的位置。');
  if(items.length || presets.length) lines.push('重新选中控件，核对属性值或画布效果。确认后保存页面。需要验证点击或输入行为时，在预览中操作一次。');
  return {answer:lines.join('\n\n'),fields:items.map(i=>fieldKey(i.field))};
}
const questionPattern=/怎么|如何|怎样|在哪|哪里|可不可以|能不能|能否|配置|设置|设成|设为|调成|改成|改为|我想|希望|教我|想让|想要|设到|改到|让它|换成|每按|默认|能配|怎么用/u;
export function usageFollowup(text:string) {
  return /^(?:那(?:就)?|还是|那我)?\s*(?:把它)?(?:改成|改为|设成|设为|换成|调成)\s*[^。？！?]{1,80}[。？！?]?$/u.test(text.trim());
}
export async function editorUsage(question:string,panel:PropertyPanel|undefined,select?:Select,previous:string[]=[],privateNames:string[]=[]):Promise<Guide|undefined> {
  if(!panel || !questionPattern.test(question) || /脚本|接口|查(?:找|询)|找出|哪些属性|哪些控件|提供代码|生成代码|写代码|部署|报警规则|数据库|SQL|另一(?:个|张)|别的(?:页面|控件)/iu.test(question)) return;
  const ids=currentInputs(panel);if(!ids.length) return;
  const explicitIds=question.replace(/[「“"][^」”"]*[」”"]/gu,'').match(/\b[a-z_][\w]*\d+\b/giu)||[];
  if(explicitIds.some(n=>n.toLowerCase()!==panel.name.toLowerCase() && !/^\d/u.test(n) && !ids.some(i=>nativeInputs[i][3]?.includes(n)))) return;
  const templates=safePresets(panel);
  let subject=question.replace(/[\s?？。！!]/gu,'').toLowerCase();
  const aliases=[panel.name,panel.type,nativeControlKind(panel.type,panel.prototypeName)?.title]
    .filter((name): name is string=>!!name).map(name=>name.toLowerCase()).sort((a,b)=>b.length-a.length);
  const alias=aliases.find(name=>subject.includes(name));
  if(alias) subject=subject.replace(alias,'');
  const overview=/^(?:请问|请教我|请|教我)?(?:这个|当前选中的|选中的|该|它)?(?:控件|组件)?(?:应该|要|可以)?(?:怎么|如何|怎样)(?:配置|用|使用|设置)(?:和使用|、怎么用|才好)?$/u.test(subject);
  const overviewFallback=()=>{
    const usable=ids.filter(id=>!['基本','安全策略'].includes(nativeInputs[id][0]));
    const priority=(id:number)=>{
      const [group,name,kind]=nativeInputs[id];
      if(['dialog','resourcePicker'].includes(kind) || name==='绘图区数量') return 0;
      if(kind!=='combobox') return 6;
      if(!common.has(group) && !/边框|颜色|样式/u.test(name)) return 1;
      if(group==='尺寸策略') return 2;
      return 4;
    };
    usable.sort((a,b)=>priority(a)-priority(b));
    const field=usable[0];
    if(field===undefined)return;
    const input=nativeInputs[field], starter=templates.find(name=>/数据配置|初始化数据/u.test(name));
    return render(panel,[{field,value:input[3]?.[0]}],starter?[starter]:[],true);
  };
  // Keep all instance names and quoted user text out of the model's field catalogue and selection query.
  const literals:string[]=[];
  let words=question.replace(/[「“"]([^」”"\r\n]{1,150})[」”"]/gu,(_,value)=>{literals.push(value);return '〈值'+literals.length+'〉';});
  for(const key of [panel.name,...privateNames].filter(Boolean).sort((a,b)=>b.length-a.length))
    words=words.replaceAll(key,'当前对象');
  const previousId=previous.length===1 && usageFollowup(question) ? ids.find(id=>fieldKey(id)===previous[0]) : undefined;
  const literalValue=(id:number):string|undefined=>{
    const [,name,kind,options]=nativeInputs[id];
    if(kind==='combobox') return options?.find(v=>literals.includes(v)||words.replace(/〈值\d+〉/gu,'').match(/[\w-]+|[\u3400-\u9fff]+/gu)?.includes(v));
    if(literals.length===1) return literals[0];
    if(kind==='numberbox'||kind==='text') return question.match(/(?<![\w.])-?\d+(?:\.\d+)?(?![\w.])/u)?.[0];
  };
  if(previousId!==undefined) {
    const v=literalValue(previousId);
    if(v && nativeInputs[previousId][1]!=='绘图区数量') return render(panel,[{field:previousId,value:v}]);
  }
  // A native group that exposes a single structured input is sufficient to explain its format,
  // even if the model declines to supply a literal. Never use a single-field fallback for compound requests.
  const formatFallback=()=>{
    if(/并且|以及|同时|然后|绑定|联动|每(?:行|列)|横向|纵向|竖直/u.test(question))return;
    const mentioned=ids.filter(id=>{const [group,name]=nativeInputs[id];return question.includes(name) || group && question.includes(group);});
    if(mentioned.length!==1 || nativeInputs[mentioned[0]][1]!=='绘图区数量')return;
    const units:Record<string,number>={一:1,两:2,二:2,三:3,四:4,五:5,六:6,七:7,八:8,九:9,十:10};
    const match=question.match(/(\d+|[一二两三四五六七八九十])\s*个/u);
    if(!match)return;
    const count=Number(match[1])||units[match[1]],relative=/增加|添加|新增|多加/u.test(question);
    const total=relative?count+1:count;
    if(total<1||total>16)return;
    let remaining=total;
    const cols=Array.from({length:4},(_,i)=>{
      const cells=Math.ceil(remaining/(4-i));
      remaining-=cells;return cells;
    });
    const guide=render(panel,[{field:mentioned[0],value:cols.join(',')}]);
    if(relative)guide.answer+='\n\n如果原值已有多个绘图区，按实际总数再增加 '+count+' 个。';
    return guide;
  };
  if(!select) return overview ? overviewFallback() : formatFallback();
  const rows=ids.map(id=>{
    const [group,name,kind,values]=nativeInputs[id];
    // Native calendar weekday numbering and the shared chart-base value grammar.
    const format=name==='firstDay'?'一周起始日，0 到 6 对应周日至周六':
      name==='绘图区数量'?'四个英文逗号分隔的列计数，每个有效列含 1 至 4 区，尾部空列填 0。各列计数之和是绘图区总数。默认一列一区。':'';
    return [id,group,name,editorFieldLabel(panel.type,name)||'',kind,values,...(format ? [format] : [])];
  });
  const task=overview
    ? '用户没有给定目标。选一个最能演示该控件主要用途的入门任务，只交付完成这个例子必需的 1 至 2 项。文本或数字字段必须给一个具体、合法、能直接试的示例值。不要用占位符。需要构造示例数据时优先选择当前控件的原生模板。'
    : '按用户的具体目标选出全部必需项。文本引用原话或已有的〈值N〉，数字照原话。没有给值时留空。';
  const instruction=task+' 从 fields 的 [编号,面板分组,字段名,含义,编辑器,合法选项,可选格式说明] 选字段，从 presets 选匹配的详细配置模板。输出 {applicable:true,items:[{id:编号,value:"值"}],presets:[]}。布尔开关按字段正反语义选合法项。格式化字段遵从原生格式说明。配置已有工程资源时选 resourcePicker。只请求打开专用窗口时选相应的窗口行。样式CSS、脚本、不同对象、非编辑器配置或无法回答全部需求时返回 {applicable:false}。不臆造外部资源、工程连接或页面名称。上轮字段仅用于同对象续问。';
  const input={question:words,control:nativeControlKind(panel.type,panel.prototypeName)?.title,fields:rows,presets:templates,
    ...(previousId!==undefined&&{previousField:previousId})};
  let picked=await select(instruction,input);
  function readSelection():Guide|undefined {
    if(picked?.applicable!==true||!Array.isArray(picked.items)||picked.items.length>12) return;
    const items:Choice[]=[];
    for(const item of picked.items) {
      if(!ids.includes(item?.id)||items.some(c=>c.field===item.id)) return;
      const id=item.id,[,name,kind,options]=nativeInputs[id];
      let value=typeof item.value==='string'||typeof item.value==='number'||typeof item.value==='boolean'?String(item.value).trim():'';
      if(!value && !overview && picked.items.length===1 && kind!=='combobox' && name!=='绘图区数量') value=literalValue(id) ?? '';
      const ref=value.match(/^(?:〈值(\d+)〉|值(\d+))$/u);
      if(ref) {
        const literal=literals[Number(ref[1] ?? ref[2])-1];
        if(literal!==undefined) value=literal;
        else if(overview) value='';
        else if(!question.includes(value)) return;
      }
      if(kind==='combobox'&&value&&!options?.includes(value)) return;
      if(name==='绘图区数量' && value){
        const parts=value.split(/[,，]/u).map(part=>part.trim());
        if(parts.length>4 || !/^[1-4]+0*$/u.test(parts.join('')) || parts.some(part=>part.length!==1)) return;
        value=[...parts,...Array(4-parts.length).fill('0')].join(',');
      }
      if(kind==='numberbox' && value && (!/^-?\d+(?:\.\d+)?$/u.test(value)||
        !(overview||question.includes(value)||name==='firstDay'&&/星[期]|周/u.test(question)))) return;
      if(overview && kind==='numberbox' && value) value=String(Math.round(Number(value)));
      if(['text','textBoxButton','textButton'].includes(kind) && name!=='绘图区数量' && value && !question.includes(value)) {
        if(!overview) return;
        if(!/^[\p{L}\p{N} _.,%+-]{1,40}$/u.test(value)) value='';
      }
      items.push({field:id,value});
    }
    const chosen=picked.presets??[];
    if(!Array.isArray(chosen)||chosen.length>3||chosen.some((s:unknown)=>typeof s!=='string'||!templates.includes(s))||(!items.length&&!chosen.length))return;
    if(overview){
      const concrete=items.filter(item=>item.value || ['dialog','resourcePicker','combobox'].includes(nativeInputs[item.field][2]) || nativeInputs[item.field][1]==='绘图区数量');
      const useful=concrete.filter(item=>!['基本','位置','大小','其他','安全策略'].includes(nativeInputs[item.field][0]));
      const pickedItems=(useful.length?useful:concrete).slice(0,2);
      if(!pickedItems.length && !chosen.length)return;
      return render(panel,pickedItems,chosen.slice(0,1),true);
    }
    if(items.length===1 && !chosen.length && nativeInputs[items[0].field][1]==='绘图区数量') {
      const formatted=formatFallback();
      if(formatted)return formatted;
    }
    return render(panel,items,chosen);
  }
  let guide=readSelection();
  // A control can be enabled correctly while still omitting the user's requested text.
  // Validate the requested literals before delivery. One grounded repair reuses the same field projection.
  const values=literals.filter(text=>text!==panel.name && !templates.includes(text) &&
    !ids.some(id=>nativeInputs[id][0]===text || nativeInputs[id][1]===text || editorFieldLabel(panel.type,nativeInputs[id][1])===text));
  if(!overview && values.length && !values.every(text=>guide?.answer.includes(shortQuote(text)))){
    picked=await select(instruction+' 上次选择没有完整使用用户给定的文字。把每个〈值N〉分别赋给能实现原意的字段，单独切换布尔状态不能交付显示文字。',input);
    guide=readSelection();
    if(!values.every(text=>guide?.answer.includes(shortQuote(text))))guide=undefined;
  }
  return guide ?? (overview ? overviewFallback() : formatFallback());
}
// end
