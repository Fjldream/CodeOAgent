// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
import {parseExpressionAt} from 'acorn';

type Scalar = string | number | boolean;
export type DialogueGroup = {
  key:string; kind:'saved'|'observation'|'derived'|'receipt'; question:string; tool:string;
  fields:Record<string,Scalar>; at?:string; fresh?:boolean; status?:string;
};
export type DialogueNote = {summary:string; derived:Record<string,Scalar>};
export type DialogueTurn = {question:string; previousReply?:string};
type Lookup = {onlyLookup?:boolean;tools:{name:string;purpose:string}[];
  select:(tool:string,groupKey?:string,target?:string)=>void};
type Ask = (instruction:string,input:unknown)=>Promise<any>;
type Cell = {label:string; value:Scalar; tool:string; group:string};
type Goal = {need:string; use:string[]};

export function quantityLiterals(text: string) {
  const literals = text.match(/(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?/gi) ?? [];
  const digits = '零一二三四五六七八九';
  const units: Record<string,number> = {十:10,百:100,千:1000};
  for (const match of text.matchAll(/[零〇一二两三四五六七八九十百千万]+(?:点[零〇一二两三四五六七八九]+)?/gu)) {
    const [integer,decimal] = match[0].replaceAll('两','二').replaceAll('〇','零').split('点');
    if (integer.length > 15 || (integer.match(/万/g)?.length ?? 0) > 1) continue;
    const section = (part:string) => {
      if (!/[十百千]/.test(part)) return Number([...part].map(c=>digits.indexOf(c)).join(''));
      let total=0, position=10000, digit=0;
      for (const char of part) {
        if (units[char]) {
          if (units[char] >= position) return NaN;
          total += (digit || 1) * units[char];
          position = units[char]; digit = 0;
        } else digit = digits.indexOf(char);
      }
      return total+digit;
    };
    const parts=integer.split('万');
    const value = parts.length===2 ? section(parts[0])*10000+section(parts[1]) : section(integer);
    if (Number.isSafeInteger(value)) literals.push(String(value)+(decimal ? '.'+[...decimal].map(c=>digits.indexOf(c)).join('') : ''));
  }
  return literals;
}

function evaluate(code:unknown,cells:Map<string,Cell>,literals:Set<number>) {
  if (typeof code!=='string' || !code.trim() || code.length>180) throw Error('算式长度无效');
  const input='('+code+')';
  const root=parseExpressionAt(input,0,{ecmaVersion:2022,preserveParens:true}) as any;
  if (root.end!==input.length || root.type!=='ParenthesizedExpression') throw Error('算式不完整');
  const refs=new Set<string>();
  const number=(value:Scalar) => {
    if (typeof value==='number') return value;
    if (typeof value==='string' && /^[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[-+]?\d+)?$/i.test(value.trim())) return Number(value);
    throw Error('所选字段不是数值');
  };
  const walk=(node:any):Scalar=>{
    if (node.type==='ParenthesizedExpression') return walk(node.expression);
    if (node.type==='Identifier' && cells.has(node.name)) {
      refs.add(node.name); return cells.get(node.name)!.value;
    }
    if (node.type==='Literal' && typeof node.value==='number' && literals.has(node.value)) return node.value;
    if (node.type==='UnaryExpression' && ['+','-'].includes(node.operator)) return (node.operator==='-'?-1:1)*number(walk(node.argument));
    if (node.type==='CallExpression' && node.callee.type==='Identifier' && node.arguments.length===1) {
      const functions:Record<string,(value:number)=>number>={floor:Math.floor,ceil:Math.ceil,round:Math.round,abs:Math.abs};
      if (Object.hasOwn(functions,node.callee.name)) return functions[node.callee.name](number(walk(node.arguments[0])));
    }
    if (node.type==='BinaryExpression') {
      const left=walk(node.left), right=walk(node.right);
      if (node.operator==='==' || node.operator==='!=') {
        const equal=String(left)===String(right);
        return node.operator==='==' ? equal : !equal;
      }
      const a=number(left), b=number(right);
      switch (node.operator) {
        case '+':return a+b; case '-':return a-b; case '*':return a*b;
        case '/':if(b!==0)return a/b; break; case '%':if(b!==0)return a%b; break;
        case '<':return a<b; case '>':return a>b; case '<=':return a<=b; case '>=':return a>=b;
      }
    }
    throw Error('请使用目录中的字段、用户已给的数字及支持的算符');
  };
  const raw=walk(root.expression);
  if(typeof raw==='number' && !Number.isFinite(raw))throw Error('计算结果无效');
  return {value:typeof raw==='number'?Number(raw.toPrecision(14)):raw,refs};
}

const planInstruction='你参与 KF 正式助手的通用对话。根据本轮原话、最近对话和目录判断本轮要交付什么。history 顺序从旧到新。用户只改一个条件时替换它，保留其余仍适用的条件。目录只显示本地字段的引用和含义，值由工具在本机代入。saved 是工程回读、observation 是采样时刻的观察、derived 是先前的推导或假设。不要将推导作为工程事实。'+
 '若需要查工程资料或记录（包括上次没取得、却是本次推算必需的输入），从 tools 按用途选真实读取，返回 {"mode":"lookup","tool":"登记的名称","group":已查对象组的数字编号}。查新对象时改填 target 为用户原话中的准确对象名。类别未知或确需进一步操作、教程、脚本、持久化、草稿变更则 {"mode":"defer"}。用户要你查并填写时优先查；用户想知道怎么操作时才给教程。普通续问、比较、改条件重算、整理答复、根据已知事实说明可否判断，用 answer。用户问最近记录时先真实取证；只是用刚看到的记录作判断则可直接办理。纯用户口径可以直接计算。'+
 '返回 {"mode":"answer","goals":[{"need":"用户需要看到的结论、必要上下文或证据边界","use":["f1","c1"]}],"calculations":[{"label":"业务结果名","expression":"f1+用户给定数"}]}。逐项覆盖整轮，包含随主问题要求沿用的字段、单位、格式和解释。use 仅列答复必须出现的字段/结果。表达式用 f 编号引用字段，以 c1、c2 顺序产生新结果，可引用前面的结果。支持四则、%、比较、floor/ceil/round/abs。需要从隐去的数值判断大小或相等必须计算布尔比较。所有计算在本地执行，不猜 f 的值。数词转换为十进制。可以回复材料支持的部分并准确说明其余部分缺什么。';
const writeInstruction='用自然简明的中文一次回答本轮全部问题。按最新条件承接，不重复问题，不附通用操作手册。你得到 goals、字段目录、已经执行的计算，以及布尔比较的结论。把真实字段和值写作 {{f1}}、{{c1}} 这类占位符，系统会原样展开；写计算过程可用这些占位符组成等式。布尔结论直接用人话表示。区分读回、用户假设、推导、历史和现状。不夸大证据，不声称执行过没有回执的操作。缺什么就具体说明。先独立检查 goals 和 computed 是否足以回答用户整句话。缺计算或遗漏子问题可返回 {"replan":"简要列出遗漏及应如何补全"} 让本机补算；必须再取证才有答案返回 {"lookup":true}。返回 {"parts":[{"goals":[1,2],"text":"可直接给用户的答复段落"}]}。编号从1起，可用一个自然段覆盖多项，各项都要覆盖。';

export async function composeDialogue(question:string,history:DialogueTurn[],groups:DialogueGroup[],ask:Ask,lookup?:Lookup) {
  const cells=new Map<string,Cell>();
  const visible=groups.filter(g=>Object.keys(g.fields).length).slice(-24);
  const catalog=visible.map((g,index)=>{
    const fields=Object.entries(g.fields).slice(0,32).map(([label,value])=>{
      const id='f'+(cells.size+1);
      cells.set(id,{label,value,tool:g.tool,group:g.key});
      return {id,label};
    });
    return {group:index+1,kind:g.kind,question:g.question,at:g.at,fresh:!!g.fresh,status:g.status,fields};
  });
  const context={question,history:history.slice(-6),catalog,tools:lookup?.tools??[]};
  const literals=new Set([0,1,100,...[question,...history.map(t=>t.question)].flatMap(quantityLiterals).map(Number)]);
  let issue='';
  for (let attempt=0;attempt<2;attempt++) {
    const packet=await ask(planInstruction,{...context,...(issue && {correction:issue})});
    if(packet?.mode==='lookup' && lookup?.tools.some(t=>t.name===packet.tool)){
      const group=Number.isInteger(packet.group) ? visible[packet.group-1] : undefined;
      const target=typeof packet.target==='string' && packet.target.length<=160 && question.includes(packet.target)
        ? packet.target.trim() : undefined;
      if ((packet.group==null || group) && (packet.target==null || target))lookup.select(packet.tool,group?.key,target);
    }
    if(packet?.mode!=='answer' || lookup?.onlyLookup)return;
    const available=new Map(cells);
    const derived:Record<string,Scalar>=Object.create(null);
    try {
      if (!Array.isArray(packet.goals) || !packet.goals.length || packet.goals.length>12) throw Error('需要本轮各项目标');
      const calculations=packet.calculations??[];
      if(!Array.isArray(calculations)||calculations.length>16)throw Error('计算项无效');
      const operands=new Map<string,Set<string>>();
      const computed=calculations.map((item:any,index:number)=>{
        if(typeof item?.label!=='string'||!item.label.trim()||item.label.length>80)throw Error('缺少计算意义');
        const {value,refs}=evaluate(item.expression,available,literals);
        const id='c'+(index+1);
        available.set(id,{label:item.label,value,tool:'dialogue_calculation',group:''});
        operands.set(id,refs);
        return {id,label:item.label,expression:item.expression,...(typeof value==='boolean' && {outcome:value})};
      });
      const goals:Goal[]=packet.goals;
      for(const g of goals)if(typeof g?.need!=='string'||!g.need.trim()||g.need.length>300||
        !Array.isArray(g.use)||g.use.some(k=>typeof k!=='string'||!available.has(k)))throw Error('目标引用未取得的字段');
      let feedback='';
      for(let draft=0;draft<2;draft++){
        const response=await ask(writeInstruction,{...context,goals,computed,...(feedback && {correction:feedback})});
        if(response?.lookup===true)return;
        if(typeof response?.replan==='string' && response.replan.trim())throw Error(response.replan.slice(0,400));
        const parts=response?.parts;
        let template=typeof response?.answer==='string' ? response.answer.trim() : '';
        let covered=Array.isArray(response?.coverage) && response.coverage.length===goals.length &&
          response.coverage.every((s:any)=>typeof s==='string' && s.trim() && template.includes(s));
        if(Array.isArray(parts) && parts.length>0 && parts.length<=12 && parts.every(p=>
          typeof p?.text==='string' && p.text.trim() && Array.isArray(p.goals) && p.goals.length &&
          p.goals.every((i:any)=>Number.isInteger(i) && i>0 && i<=goals.length))){
          template=parts.map(p=>p.text.trim()).join('\n\n');
          covered=new Set(parts.flatMap(p=>p.goals)).size===goals.length;
        }
        if(!template||template.length>8000||!covered){
          feedback='请将每项目标对应到完整答复中的原文。';continue;
        }
        const references=[...template.matchAll(/\{\{\s*([fc]\d+)\s*\}\}/g)].map(m=>m[1]);
        const remaining=template.replace(/\{\{\s*[fc]\d+\s*\}\}/g,'');
        if (/[{}]|\b[fc]\d+\b/.test(remaining)||references.some(k=>!available.has(k))) {
          feedback='存在未绑定的引用，请使用目录中双花括号形式的准确编号。';continue;
        }
        const used=new Set(references);
        for (const g of goals) for (const k of g.use) if(typeof available.get(k)?.value==='boolean')used.add(k);
        for(const [key,refs] of [...operands].reverse())if(used.has(key))for(const ref of refs)used.add(ref);
        const missing=goals.flatMap(g=>g.use).filter(k=>!used.has(k));
        if(missing.length){feedback='答复漏了必需的字段或计算结果 '+missing.join('、')+'。请补入完整答复。';continue;}
        if(computed.length && lookup){
          const verdict=await ask('作为独立复核者，按用户实际问题检查候选答复。先独立推导每个所求量的定义、基准与单位，检查计算表达式及呈现出的结论是否相符。用户只修正一项时，核对其他条件、起始观测、所求项目是否正确延续；不能拿中间量当另一项交付。用自然语言核对最终文字是否足以直接使用。引用为本地绑定，不必知道隐去的原值。若错误或漏项返回 {"correct":false,"fix":"指出哪一项和如何更正计算或表述"}，否则 {"correct":true}。',{...context,goals,computed,answer:template});
          if(verdict?.correct!==true)throw Error(typeof verdict?.fix==='string'?verdict.fix.slice(0,500):'重新核对所求量和已变更条件');
        }
        for(const row of computed)if(used.has(row.id))derived[row.label]=available.get(row.id)!.value;
        const expand=(labels:boolean)=>template.replace(/\{\{\s*([fc]\d+)\s*\}\}/g,(_:string,id:string)=>{
          const cell=available.get(id)!;return labels?'【'+cell.label+'】':String(cell.value);
        });
        return {answer:expand(false),note:{summary:expand(true),derived},goals:goals.map(g=>g.need),
          groups:[...new Set([...used].map(k=>available.get(k)!.group).filter(Boolean))],
          basis:[...new Set([...used].map(k=>available.get(k)!.tool))]};
      }
      return;
    } catch(error) { issue=error instanceof Error ? error.message : '引用或算式无效'; }
  }
}
// end
