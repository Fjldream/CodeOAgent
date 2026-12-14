// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
// Only user text supplies expected data. A value supplied by a live point, an
// ambiguous quantity or an unsupported formula must not become a fixed sample.
const number = /[+-]?(?:\d+(?:\.\d+)?|\.\d+)/gu;
const unitPrefix = /^(?:[%‰℃℉°](?:C|F)?|[a-zA-ZμµΩ°]{1,9}(?:[²³23])?(?:[·/][a-zA-ZμµΩ°]{1,8}[²³23]?)?(?![a-zA-Z])|千瓦时|千瓦|千克|公斤|毫克|克|毫升|升|(?:立方|平方|千|厘|毫)?米(?:每小时|每秒)?|万元|元|万度|度|吨|件|个|台|人|辆|箱|袋|瓶|包|套|只|册|笔|单|张|批|根|次|组|桶|卷|双|份|块|枚|颗|支|条|叶|盘|座|棵|席|道|幅|盏|小时|分钟|秒|天|日|项|层|页|行|列|位|像素)/u;
const layout = /^(?:px|em|rem|pt|vh|vw|fr|rpx|ms|像素|行|列|页|层|位|日|组|项|D)$/iu;
const uiText = /导航|页面|按钮|字体|字号|间距|宽度|宽屏|高度|颜色|圆角|边距|屏幕|布局|占宽|列宽|字重|图标|分页|每页|尺寸|分辨率|内边|透明度|卡片|刷新|窗口|手机|桌面|标题|样式|版本|屏宽|占屏|字数|行数|列数|滚动|(?:^|最大|最小|面板|进度条|内容|屏)[宽高]$/u;
const totalName = /合计|总计|汇总|总量|总额|总和|总数|小计|^共计|^总/u;
const precision = /(?:保留|保有|精确到|固定|显示为?|统一为|用|为)?\s*([0-9]|[零一二两三四五六七八九])\s*位小数|小数(?:点)?后\s*([0-9]|[零一二两三四五六七八九])\s*位|不保留小数|显示整数/u;
const update = /改为|改成|更正为|调整为|更新为|修正为|替换成|换成|改到|应该是|实际是|改回/u;
const comparator = /(>=|<=|!=|≥|≤|≠|不超过|不高于|不大于|不低于|不小于|不少于|大于等于|小于等于|高于或等于|低于或等于|不等于|达到|至少|至多|超过|大于|高于|低于|小于|少于|等于|不足|超出|超|满|>|<|=|为)\s*([+-]?\d+(?:\.\d+)?)/u;
const prompt = /(?:显示|提示|标为|标注为?|标记为?|标红为|写上|加上|注明|给出|出现|带上|提醒|加)[：:\s]*(?:[“「『‘"']([^”」』’"']{1,25})[”」』’"']|([\p{L}]{1,12}))/u;
const quote = /[“「『‘"']([^”」』’"']{1,36})[”」』’"']/u;

function readUnit(suffix) {
  return suffix.trimStart().match(unitPrefix)?.[0];
}

function labelFor(raw) {
  let name = raw.trim().replace(/^[（(＋+\s]+/u,'')
    .replace(/(?:的)?(?:数值|读数)?(?:改成|改为|更正为|调整为|更新为|修正为|换成|替换成|改到|改回|应该是|实际是|仍然是|保持为|保持|显示为?|设置为|应为|仍为|为|是|等于|共|[:：=])?\s*$/u,'')
    .trim();
  const quoted = name.match(/[“「『‘"']([^”」』’"']{1,36})[”」』’"']$/u);
  if (quoted) return quoted[1].trim();
  name = name.split(/[“「『‘"']/u).at(-1);
  name = name.split(/[:：]|(?:显示|展示|列出|突出|写明|记录|列明|给出|标明|增加|新增|列为|数据[为是]|依次[为是]|分别[为是]|按顺序[为是]|包含|其中|包括|明细[为是]|设置|填入|再把|把|修改|保留|改成|改为)/u).at(-1).trim()
    .replace(/^(?:请|将|主指标[为是]?|主读数[为是]?|分项[为是]?|明细[为是]?|总计为|首页的?|看板的?|每行的?|按顺序|依次|以及|和|及|与|在|模拟数据|数据为|模拟|要求|提示|且|仅|只在|只有|当(?!前|日|天|班|月|年|周|季)|若|如果)+/u,'').trim()
    .replace(/(?:的)?(?:单位|数值|读数|数据|小数|统一|都|全部|各自|应|要|需|必须|一定|为|是|的|在|值为|从|由)+$/u,'').trim();
  if (!name || name.length>32 || !/[\p{L}]/u.test(name) || uiText.test(name) ||
      /[<>#+=/{}[\]，。]|(?:实际|实时|绑定|订阅|示例|至少|不超过|大于|超过|低于|高于|不要|无需|不得|不改|例如|假如|各项|所有|名为|做一|创建|生成|设计|项目|工程|第$)/u.test(name)) return '';
  return name;
}

function operator(word) {
  if (/^(?:>=|≥|不低于|不少于|不小于|大于等于|高于或等于|达到|至少|满)$/u.test(word)) return '>=';
  if (/^(?:<=|≤|不超过|不高于|不大于|小于等于|低于或等于|至多)$/u.test(word)) return '<=';
  if (/^(?:>|大于|高于|超过|超出|超)$/u.test(word)) return '>';
  if (/^(?:<|小于|少于|低于|不足)$/u.test(word)) return '<';
  if (/^(?:!=|≠|不等于)$/u.test(word)) return '!=';
  return '=';
}

function namesIn(text,items) {
  // Match the longest name at each position (泵 and 1号泵 can coexist).
  const names = items.map(item=>item.label).sort((a,b)=>b.length-a.length);
  const found = [];
  for (let offset=0;offset<text.length;offset++) {
    const match = names.find(name=>text.startsWith(name,offset));
    if (match) {
      if (!found.includes(match)) found.push(match);
      offset+=match.length-1;
    }
  }
  return found;
}

function parsePrecision(text) {
  const match = text.match(precision);
  if (!match) return;
  const token = match[1] || match[2] || '0';
  return {digits:/\d/u.test(token) ? Number(token) : '零一二三四五六七八九'.indexOf(token.replace('两','二')),
    prefix:text.slice(0,match.index).trim()};
}

function readThreshold(text,next) {
  const match = text.match(comparator);
  if (!match) return;
  const after = text.slice(match.index+match[0].length);
  const hintText = prompt.test(after) || quote.test(after) ? after : /^则?(?:提示|显示|标|加|提醒)/u.test(next) ? next : '';
  if (/^(?:=|等于|为)$/u.test(match[1]) && (!hintText || !/时|则|若|如果|当(?!前|日|天|班)/u.test(text))) return;
  const hint = hintText.match(prompt);
  const quoted = hintText.match(quote)?.[1];
  const title = quoted || hint?.[2]?.replace(/(?:标签|提示|字样)$/u,'');
  const unit = readUnit(after);
  if (uiText.test(text) && !quoted || unit && layout.test(unit)) return;
  const negative = /(?:不|别|无需)(?:显示|提示|标注)/u.test(hintText);
  return {prefix:text.slice(0,match.index),op:operator(match[1]),value:match[2],unit,
    hint:!negative && (quoted || !/颜色|红色|高亮/u.test(hintText)) ? title : ''};
}

export function extractDataRequirements(text) {
  const items = [], sums = [], thresholds = [], manual = [];
  const result = {items,sums,thresholds,manual};
  if (typeof text!=='string' || !text.trim()) return result;

  const note = message=>{ if (!manual.includes(message)) manual.push(message); };
  const clean = text.slice(0,12000).normalize('NFC').replace(/[０-９]/gu,d=>String(d.charCodeAt(0)-65296))
    .replace(/％/gu,'%').replace(/−/gu,'-').replace(/(?<=\d),(?=\d{3}(?:\D|$))/gu,'')
    .replace(/(?:从|由)\s*[-+]?\d+(?:\.\d+)?\s*[^,，。；、\n]{0,10}?(?=改为|改成|更正为|调整为|更新为|修正为|替换成|换成)/gu,'');
  // Preserve the named operands of a sum or condition such as 甲、乙之和.
  const clauses = clean.split(/[，,。；;！？?\n]+|!(?!=)/u).flatMap(fragment=>
    /(?:之和|相加)/u.test(fragment) || (/、/u.test(fragment) && comparator.test(fragment) &&
      !/\d\s*(?:[a-z]+|[℃%吨件个米])、/iu.test(fragment) && prompt.test(fragment)) ? [fragment] : fragment.split('、')
  ).map(s=>s.trim()).filter(Boolean);
  if (text.length>12000 || clauses.length>150) note('数据要求较多，请核对未纳入的部分。');
  const digitsRules = [], conditions = [], formulas = [], conflicts = new Set();
  const sample = /模拟数据|演示数据|样本|示例数据|样例|测试数据|模拟值/u.test(clean);
  function add(item,replace=false) {
    if (!item.label) return;
    const previous = items.find(other=>other.label===item.label);
    if (!previous && items.length>=36) {
      note('数据项超过检查范围，请核对其余明细。');
      return;
    }
    if (replace) conflicts.delete(item.label);
    if (previous && !replace && ['unit','value'].some(key=>item[key]!=null && previous[key]!=null && previous[key]!==item[key])) {
      conflicts.add(item.label);
      return;
    }
    if (previous) Object.assign(previous,item);
    else items.push(item);
  }

  for (let index=0;index<Math.min(150,clauses.length);index++) {
    const clause = clauses[index];
    if (clause.length>350) {
      if (/\d/u.test(clause)) note('长段落中的读数请手动核对。');
      continue;
    }
    if (/不改|不要修改|不要显示|不要改|删掉|去掉|移除|隐藏|无需显示|取消显示/u.test(clause)) continue;
    const rule = parsePrecision(clause);
    if (rule) digitsRules.push(rule);
    if (totalName.test(clause) || /(?:求和|之和|相加)|(?:=|等于).{1,48}[+＋]|[+＋].{1,48}(?:=|等于)/u.test(clause))
      formulas.push(clause);

    const condition = readThreshold(clause,clauses[index+1] || '');
    if (condition) {
      conditions.push(condition);
      continue;
    }
    const onlyUnit = clause.match(/^(.{1,48}?)的?单位\s*(?:从\s*\S+?\s*)?(?:调整为|换成|改为|改成|统一为|显示为|为|用|是|[:：])\s*(.{1,20})$/u);
    if (onlyUnit) {
      const label = labelFor(onlyUnit[1]), unit = readUnit(onlyUnit[2]);
      if (unit && label && !layout.test(unit)) add({label,unit},true);
      else if (!uiText.test(clause)) note('请核对单位及适用范围。');
      continue;
    }
    if (!/\d/u.test(clause)) continue;
    if (/分别为?\s*[-+]?\d/u.test(clause)) {
      note('请核对并列数据的名称和读数。');
      continue;
    }
    if (!sample && /真实|实时|绑定|订阅|点位|动态|来自接口|随数据/u.test(clause)) {
      note('实时值请结合现场数据核对。');
      continue;
    }
    let start = 0;
    for (const match of clause.matchAll(number)) {
      const raw = match[0], end = match.index+raw.length;
      const after = clause.slice(end);
      const before = clause.slice(start,match.index);
      const unit = readUnit(after);
      if (/^(?:[年月日号时点周季]|\s*[:：]\d|[-/]\d|\s*个?(?:字|页面|按钮|导航|卡片|窗口|栏目|数字|区块|图表|文件|组件|入口|选项|区域|选项卡|标签|模块|指标))/u.test(after) ||
          /(?:^|\d)[-/:：]$/u.test(before) || layout.test(unit || '') ||
          /(?:\d+[.:]|#|第|版本|\d{1,2}:\d{2}\s*(?:为|是)?)$/u.test(before)) continue;
      const label = labelFor(before);
      if (!label || !unit && !/^(?:\s*$|\s*(?:且|并|和|的|时|$))/u.test(after)) continue;
      if (!unit && !/(?:[:：=\s]|为|是|等于|改成|调整为|改回|量|数|耗|率|温|湿|电流|电压|负荷)$/u.test(before)) continue;
      if (/(?:约|大约|近|不到|以上|以下|上限|下限|范围|最多|最少|不少于|至少)$/u.test(before.trim()) ||
          /^(?:以上|以下|左右|以内|约|[~～]|至\d)/u.test(after.trimStart().slice(unit?.length || 0).trim())) continue;
      const value = raw.replace(/^\+/u,'').replace(/^(-?)\./u,'$10.');
      const fraction = value.split('.')[1];
      if (value.length>23 || fraction?.length>10) {
        note('超长读数请手动核对精度。');
        continue;
      }
      add({label,value,...(unit && {unit}),...(fraction?.endsWith('0') && {digits:fraction.length})},update.test(before));
      start = end+after.length-after.trimStart().length+(unit?.length || 0);
    }
  }

  if (conflicts.size) {
    note('同名数据存在不同读数或单位，请确认适用范围。');
    for (let i=items.length-1;i>=0;i--) if (conflicts.has(items[i].label)) items.splice(i,1);
  }
  let globalDigits;
  for (const {prefix,digits} of digitsRules) {
    const names = namesIn(prefix,items);
    const label = labelFor(prefix);
    const all = !prefix || /全部|所有|各项|^各$|统一|都|均|金额|重量|数字|数值|读数|结果|分项|小数/u.test(prefix);
    if (names.length) {
      for (const item of items) if (names.includes(item.label)) item.digits=digits;
    } else if (all && items.length) {
      globalDigits=digits;
      for (const item of items) item.digits=digits;
    } else if (label && !all && !conflicts.has(label)) add({label,digits});
    else note('请核对小数位数的适用范围。');
  }

  // A named equation is stronger than an inferred relation from a total and a list.
  const priority = text=>Number(/[+＋]|之和|相加/u.test(text));
  formulas.sort((a,b)=>priority(b)-priority(a));
  for (const formula of formulas) {
    const equation = formula.match(/^(.{1,40}?)(?:必须|应该|应)?(?:等于|为|是|由|[=＝])(.{1,88})$/u);
    if (equation && /[+＋]|之和|相加|求和/u.test(equation[1])) {
      [equation[1],equation[2]]=[equation[2],equation[1]];
    }
    const explicit = equation && /[+＋]|之和|相加|求和/u.test(equation[2]);
    let name = explicit ? labelFor(equation[1]) : items.find(item=>totalName.test(item.label) && formula.includes(item.label))?.label;
    const declared = items.filter(item=>totalName.test(item.label));
    if (explicit && /^(?:合计|总计|总量|汇总)$/u.test(name) && declared.length===1) name=declared[0].label;
    const total = items.find(item=>item.label===name);
    if (!name || conflicts.has(name) || sums.some(rule=>rule.label===name)) continue;
    let parts;
    if (explicit && /[+＋]/u.test(equation[2])) {
      parts=equation[2].split(/[+＋]/u).map(labelFor);
    } else if (explicit && !/分项|明细|各项|所有|各行/u.test(equation[2])) {
      parts=namesIn(equation[2],items).filter(label=>label!==name);
      if (!parts.length && /之和/u.test(equation[2])) parts=equation[2].split('之和')[0].split(/[、和与及]/u).map(labelFor);
    } else {
      parts=items.filter(item=>item!==total && !totalName.test(item.label)).map(item=>item.label);
    }
    if (parts.length<2 || parts.some(part=>!part || part===name) || parts.length>20 || new Set(parts).size!==parts.length) {
      if (explicit) note('请核对汇总公式和分项范围。');
      continue;
    }
    const units = new Set(items.filter(item=>item===total || parts.includes(item.label)).map(item=>item.unit).filter(Boolean));
    if (units.size>1 || !explicit && (items.some(item=>item!==total && totalName.test(item.label)) ||
          !/合计|总计|汇总|小计|总和|共计/u.test(formula) && !/分项|明细|分别|其中|包括/u.test(clean))) {
      if (explicit) note('汇总涉及多个单位或范围，请核对换算关系。');
      continue;
    }
    const digits = total?.digits ?? globalDigits;
    sums.push({label:name,parts,...(total?.unit && {unit:total.unit}),...(digits!=null && {digits})});
  }
  for (const condition of conditions) {
    const {prefix,op,value,unit,hint} = condition;
    const targets = namesIn(prefix,items);
    const name = labelFor(prefix);
    const measurable = items.filter(item=>item.unit && unit===item.unit);
    const generic = /分项|明细|所有|各项|每行|每个|任一|数量|数值|读数|单项|各行|逐行|数据/u.test(prefix) ||
      measurable.length>1 && /^(?:温度|功率|压力|液位|电量|金额|重量|库存|流量|湿度)$/u.test(name);
    const labels = targets.length ? targets : name && !generic ? [name] :
      items.filter(item=>!totalName.test(item.label) && (!item.unit || !unit || item.unit===unit)).map(item=>item.label);
    if (!hint || !labels.length || labels.some(label=>conflicts.has(label)) || thresholds.length>=12 || unit && layout.test(unit)) {
      note('请核对阈值、适用对象和提示内容。');
      continue;
    }
    thresholds.push({labels,op,value,...(unit && {unit}),hint});
  }
  return result;
}
// end
