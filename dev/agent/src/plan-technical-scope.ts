// modified by jinlong.feng at 2026-11-27 技术问答按客户采用进入方案
import {draftPatch, type Draft, type Section} from './plan-background.ts';

export type TechnicalTurn = {question:string; answer:string};
type Packet = (instruction:string, input:unknown)=>Promise<any>;

// One malformed model envelope has no side effects. Retry the read before publishing.
export async function planPacket(packet:Packet,instruction:string,input:unknown) {
  try {return await packet(instruction,input);}
  catch(error) {
    if (!(error instanceof SyntaxError)) throw error;
    try {return await packet(instruction+' 上次 JSON 格式不完整。请使用简短文本，完整闭合对象和数组。',input);}
    catch(retry) {
      if (retry instanceof SyntaxError) throw Error('模型两次未返回完整的方案材料，本轮未写入方案。');
      throw retry;
    }
  }
}

// Resolve affirmative references in two stages. Ordinary planning never receives example bodies.
export async function technicalAdoptions(question:string, history:TechnicalTurn[], packet:Packet, restore:(s:string)=>string) {
  if (!history.length) return [];
  const gate=await packet('仅判断本轮原话有没有明确把之前技术问答的公式、算法、接口或脚本用于本方案。仅聊过、同名指标、采用阈值或业务目标、否定采用、要求沿用已定业务、出草稿都不算。返回 {"quotes":[]} 或摘录每个明确采用先前技术材料的完整肯定分句。本轮已经直接写出的新决定由其他流程处理。',{question});
  if (!Array.isArray(gate.quotes)) throw Error('无法核对是否采用了先前的技术示例。');
  const adopted:{quote:string;text:string}[]=[];
  for (const item of new Set<string>(gate.quotes)) {
    const quote=typeof item==='string'?restore(item).trim():'';
    if (!quote || !question.includes(quote)) throw Error('采用指令需要对应本轮原话。');
    const choices=history.flatMap(t=>{
      const blocks=Array.from(t.answer.matchAll(/```[^\n]*\n([\s\S]*?)```/gu),m=>m[1].trim());
      const sentences=t.answer.replace(/```[\s\S]*?```/gu,'').split(/[。\n]/u).map(s=>s.trim());
      const usableBlocks=blocks.filter(s=>s && s.length<=900);
      return [...new Set(usableBlocks.length ? usableBlocks : [t.question,...sentences])].filter(s=>s && s.length<=900)
        .map(text=>({question:t.question,text}));
    });
    const match=await packet('根据完整本轮原话和所选肯定分句，选出用户明确要纳入本方案的那个技术材料。choices 是带编号的原文片段；选能完整表达核心公式、脚本或规则的一段，优先可直接使用的正文。对象不唯一、没有合适材料则 id=0。只返回 {"id":1} 这样的编号，禁止重新撰写原文。',{question,quote,choices:choices.map((v,i)=>({id:i+1,...v}))});
    const index=Number(match.id);
    const chosen=Number.isSafeInteger(index)?choices[index-1]:undefined;
    if (!chosen) throw Error('请指明要纳入方案的那段公式或脚本，或贴出要采用的正文。');
    adopted.push({quote,text:quote+'（采用内容：'+chosen.text+'）'});
  }
  return adopted;
}

export async function reviewTechnicalScope(body:Draft, authority:unknown, packet:Packet, restore:(s:string)=>string):Promise<Draft> {
  const rows=Object.entries(body).flatMap(([section,lines])=>lines.map((text,index)=>({section:section as Section,index,text})));
  // Index and validate every edit against the exact displayed version. A reviewer may delete
  // unsupported material but cannot silently invent a new business requirement.
  let error='';
  for (let attempt=0;attempt<2;attempt++) {
    const result=await packet('审查方案各行有没有擅自安排、建议、验收或列为待定的具体公式、计算算法、技术脚本、函数、示例测试参数，或要求再确认某指标怎么算。只有客户明确采用该实现或明确要求把它列为待定时才可写。业务指标、业务阈值、边界、提示颜色、业务动作本身不授权也不依赖采用特定公式。保留业务要求、必要的工程路线和验证业务结果的方法，包括客户已明确的计算需求。为已采用的要求选择测试输入和观察预期结果，属于验收，不等于采用新算法。不因验收涉及核对显示值、边界、输入输出就删去整行。禁止用未获采用的技术问题填待确认栏。返回 {"edits":[{"row":从1开始,"keep":["该行保留的连续原文片段"]}]}。整行越界用空数组；混合行仅截去越界项，保留独立业务内容。无此问题返回空 edits。authority 为可用的客户授权材料，draft 为待审内容，草稿自身不能充当授权。',{authority,draft:rows.map((r,i)=>({row:i+1,text:r.text})),error});
    try {
      if (!Array.isArray(result.edits)) throw Error('缺少 edits 数组');
      const changes=new Map<number,string>();
      for (const edit of result.edits) {
        const row=rows[edit?.row-1];
        if (!Number.isInteger(edit?.row) || !row || changes.has(edit.row) || !Array.isArray(edit.keep)) throw Error('行号或保留片段无效');
        let offset=0;
        const parts:string[]=[];
        for (const raw of edit.keep) {
          const s=typeof raw==='string'?restore(raw).trim():'';
          const at=row.text.indexOf(s,offset);
          if (!s || at<0) throw Error('仅可保留按原顺序逐字摘录的文本');
          parts.push(s);offset=at+s.length;
        }
        changes.set(edit.row,parts.join(''));
      }
      const next:Draft={...body};
      for (const section of Object.keys(body) as Section[]) next[section]=[];
      rows.forEach((r,i)=>{const text=changes.get(i+1)??r.text;if(text)next[r.section].push(text);});
      return draftPatch(next);
    } catch(e) {error=String(e);}
  }
  throw Error('草稿的技术内容尚未核对，未保存本次草稿。');
}
// end
