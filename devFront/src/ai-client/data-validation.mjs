// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
// Numbers are decimal strings throughout. Do not round with a binary float or infer unit conversions.
const compact = text => String(text ?? '').normalize('NFKC').replace(/[−﹣]/g,'-').trim();
const numberPattern = /[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/g;
const plainNumber = /^[+-]?\d{1,32}(?:\.\d{1,16})?$/;
function decimal(value) {
  const text = compact(value);
  if (!plainNumber.test(text)) return;
  const [whole,fraction=''] = text.split('.');
  return {raw:text, digits:fraction.length, scaled:BigInt(whole+fraction)*10n**BigInt(16-fraction.length)};
}

function rounded(value, digits=16) {
  const step=10n**BigInt(16-digits);
  const magnitude=value < 0n ? -value : value;
  const rounded=(magnitude+step/2n)/step*step;
  return value<0n ? -rounded : rounded;
}

function display(value) {
  const text=(value<0n ? -value : value).toString().padStart(17,'0');
  return (value<0n?'-':'')+text.slice(0,-16)+('.'+text.slice(-16)).replace(/\.?0+$/,'');
}

const unitText = text => compact(text).replace(/\s+/g,'').replace(/[·⋅]/g,'·');
function readUnit(suffix, expected) {
  const text=unitText(suffix.replace(/^[\s(（]+/,''));
  const token=text.match(/^(?:[%‰]|(?:[°μΩ¥￥$a-zA-Z]+[\d²³]*)(?:[·/][a-zA-ZμΩ\d]+)*)/)?.[0];
  if (token) return token;
  if (!expected && /^(?:正常|预警|超限|告警|到限|低于|达标)/.test(text)) return '';
  if (expected && text.startsWith(unitText(expected)) && !text.slice(unitText(expected).length).startsWith('/')) return unitText(expected);
  return text.match(/^[\p{Script=Han}]{1,5}/u)?.[0] || '';
}

function observe(row, unit) {
  const text=compact(row.text);
  const label=compact(row.label);
  // Remove the field name first. Equipment numbers in the label are not readings.
  const body=text.replace(label,' ').trim();
  const numbers=[...body.matchAll(numberPattern)].filter(match=>
    !(/^[23]$/.test(match[0]) && /[a-zA-Z]$/.test(body.slice(0,match.index))));
  if (numbers.length!==1 || /\d(?:[eE][+-]?\d|[.,]\d+[.,]\d)/.test(body.replace(/,\d{3}(?=[,.]|\b)/g,''))) {
    if (!numbers.length && /^(?:[:：\s]*)(?:--?|—|无数据|暂无数据|空值|N\/A)(?:\s*[^\d]*)?$/i.test(body))
      return {...row,missing:true};
    return;
  }
  const match=numbers[0];
  const amount=decimal(match[0].replaceAll(',',''));
  if (!amount) return;
  const suffix=body.slice(match.index+match[0].length);
  return {...row,amount,body,unit:readUnit(suffix,unit)};
}

function condition(value, op, boundary) {
  switch(op) {
    case '>': return value>boundary;
    case '>=': return value>=boundary;
    case '<': return value<boundary;
    case '<=': return value<=boundary;
    case '=': return value===boundary;
    case '!=': return value!==boundary;
  }
}

export function dataLabels(requirements) {
  return [...new Set([...requirements.items.map(item=>item.label),
    ...requirements.sums.flatMap(item=>[item.label,...item.parts]),
    ...requirements.thresholds.flatMap(item=>item.labels)])];
}

export function validateReadings(requirements, rows) {
  const {items,sums,thresholds}=requirements;
  const findings=[], passed=[], manual=new Set(requirements.manual);
  const sources=new Map(), rules=new Map(items.map(rule=>[rule.label,{...rule}]));
  const excluded=new Set();
  const ask=(label,reason)=>manual.add('「'+label+'」'+reason);
  const verified=(label,check)=>passed.push({label,check});
  const issue=(row,kind,message,key='')=>{
    findings.push({file:row.file,label:row.label,kind,
      signature:['data',row.label,kind,key].join('/'),
      message:'数据核对「'+row.label+'」'+message+'。保留数据来源与原有交互，修正显示或计算逻辑，不要隐藏、改名或硬编码动态结果。'});
  };
  for (const sum of sums) {
    const rule=rules.get(sum.label) || {label:sum.label};
    rules.set(sum.label,{...rule,unit:rule.unit || sum.unit,digits:rule.digits ?? sum.digits});
    const factors=sum.parts.map(name=>rules.get(name));
    const declared=factors.map(part=>decimal(part?.value));
    const units=new Set([sum.unit,rule.unit,...factors.map(part=>part?.unit)].filter(Boolean).map(unitText));
    if (units.size>1 || sum.parts.length<2 || new Set([sum.label,...sum.parts]).size!==sum.parts.length+1) {
      excluded.add(sum.label);
      ask(sum.label,'分项单位或汇总范围不明确');
    } else if (declared.every(Boolean) && decimal(rule.value) &&
      rounded(declared.reduce((total,part)=>total+part.scaled,0n),rule.digits ?? sum.digits)!==decimal(rule.value).scaled) {
      excluded.add(sum.label);
      ask(sum.label,'指定合计与分项之和有冲突');
    }
  }
  for (const label of dataLabels(requirements)) {
    if (excluded.has(label)) continue;
    const rule=rules.get(label) || {};
    const matches=rows.filter(row=>row.label===label);
    if (matches.length!==1) {
      ask(label,matches.length ? '有多个同名读数' : '未定位到可见读数');
      continue;
    }
    const hintUnit=thresholds.find(condition=>condition.labels.includes(label) && condition.unit)?.unit;
    const row=observe(matches[0],rule.unit || hintUnit);
    if (!row) {
      ask(label,'读数不唯一或格式不明确');
      continue;
    }
    // The fixture injects simulated point readings. Never make a live point
    // match a literal from the chat by overwriting its binding or its value.
    if (row.bound && rule.value!=null) ask(label,'实时值请结合现场数据确认');
    if (row.missing) {
      if (rule.value!=null && !row.bound) issue(row,'value','应显示 '+rule.value+(rule.unit || '')+'，实际为空');
      else ask(label,'暂无可核对的读数');
      continue;
    }
    sources.set(label,row);
    if (rule.value!=null && !row.bound) {
      const target=decimal(rule.value);
      if (!target) ask(label,'超出可核对的数值范围');
      else if (row.amount.scaled!==rounded(target.scaled,rule.digits))
        issue(row,'value','预期值 '+target.raw+'，实际值 '+row.amount.raw);
      else verified(label,'数值');
    }
    if (rule.unit) {
      if (row.unit!==unitText(rule.unit)) issue(row,'unit','应使用单位 '+rule.unit+'，实际'+(row.unit?'显示 '+row.unit:'缺少单位'));
      else verified(label,'单位');
    }
    if (rule.digits!=null) {
      if (row.amount.digits!==rule.digits)
        issue(row,'precision','应保留 '+rule.digits+' 位小数，实际显示 '+row.amount.raw);
      else verified(label,'小数位');
    }
  }
  for (const sum of sums) {
    if (excluded.has(sum.label)) continue;
    const target=sources.get(sum.label), parts=sum.parts.map(name=>sources.get(name));
    if (!target || parts.some(part=>!part)) {
      ask(sum.label,'汇总项未全部定位');
      continue;
    }
    if (findings.some(f=>sum.parts.includes(f.label) && ['unit','value'].includes(f.kind))) continue;
    const units=new Set([target,...parts].map(part=>part.unit));
    if (units.size>1) {
      ask(sum.label,'分项和合计的单位不一致');
      continue;
    }
    const expected=rounded(parts.reduce((total,part)=>total+part.amount.scaled,0n),rules.get(sum.label)?.digits);
    if (target.amount.scaled!==expected && (target.bound || parts.some(part=>part.bound))) {
      ask(sum.label,'模拟点值独立生成，请用同一时刻的实际数据复核合计');
      continue;
    }
    if (target.amount.scaled!==expected)
      issue(target,'sum','应为 '+sum.parts.join(' + ')+' 的合计 '+display(expected)+'，实际为 '+target.amount.raw);
    else verified(sum.label,'汇总');
  }
  for (const threshold of thresholds) {
    const {hint,op,value,unit}=threshold;
    const boundary=decimal(value);
    for (const label of threshold.labels) {
      const row=sources.get(label);
      if (!row || !boundary || !hint || (unit && unitText(unit)!==row.unit)) {
        ask(label,'阈值或单位无法核实');
        continue;
      }
      if (findings.some(f=>f.label===label && ['value','sum','unit'].includes(f.kind))) continue;
      const shouldShow=condition(row.amount.scaled,op,boundary.scaled);
      const text=compact(row.body).replace(/\s+/g,'');
      const marker=compact(hint).replace(/\s+/g,'');
      const position=text.indexOf(marker);
      const visible=position>=0 && !/(?:未|无|没有|并未|不)$/.test(text.slice(0,position));
      if (shouldShow===undefined || !marker) ask(label,'未明确提示条件');
      else if (visible!==shouldShow)
        issue(row,'threshold','当前值 '+row.amount.raw+'，按 '+op+value+(unit || '')+' 的条件'+
          (shouldShow?'应显示':'不应显示')+'「'+hint+'」',op+value+hint);
      else verified(label,'阈值提示');
    }
  }
  return {findings,passed,manual:[...manual]};
}
// end
