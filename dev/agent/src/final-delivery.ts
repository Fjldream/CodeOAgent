// modified by jinlong.feng at 2026-11-27 统一出口逐项交付复核
import type {AnswerSource} from './model-answer.ts';

type Output = {answer:string;source:AnswerSource};
type Format = 'command'|'script'|'parameter'|'answer';
export type ExitItem = {
  quote:string; reply:number; format:Format; language?:string; previousRequest?:boolean; symbol?:string; position?:number;
  route?:any; matches:boolean;
};
export type ExitCheck = {quote:string;format:Format;status:'delivered'|'repaired'|'limited'|'missing'};
const formats = new Set(['command','script','parameter','answer']);

function blocks(answer:string) {
  return [...answer.matchAll(/^```([^\s`]*)[^\n]*\n([\s\S]*?)^```[ \t]*$/gm)].map(m=>({language:m[1].toLowerCase(),body:m[2].trim()}));
}

// Full saved scripts, database rows, runtime values and unpublished project details stay local.
const segmenter=new Intl.Segmenter('zh',{granularity:'word'});
const commonWords=new Set('参数 必填 可选 默认 返回 结果 数组 写入 设置 读取 查询 实测 实例 工程 脚本 接口 回包 命令 确认 发生 恢复 已保存 待配置 待验证 周期 配置 初始化 之前 之后 触发 选中 权限 原因 示例 下一步 地址 端口'.split(' '));
function visibleWording(answer:string,userWords:string) {
  const allowed=new Set(commonWords);
  for(const word of segmenter.segment(userWords))if(word.isWordLike)allowed.add(word.segment.toLowerCase());
  // Show actual prose in display order, restricted to words the user supplied or public vocabulary.
  return answer.replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm,'').split(/\n+/).slice(0,30)
    .map(line=>[...segmenter.segment(line)].filter(w=>w.isWordLike && allowed.has(w.segment.toLowerCase())).map(w=>w.segment).slice(0,48).join(' ')).filter(Boolean);
}
export function deliveryProfile(output:Output,userWords='') {
  const {answer,source}=output;
  return {wording:visibleWording(answer,userWords),delivery:source.delivery,guide:source.guide,receipt:source.receipt?.kind,workspace:source.workspaceAction,
    basis:source.basis,kind:source.kind,chars:answer.length,languages:blocks(answer).map(b=>b.language),
    checkedScript:source.deliveryReview?.complete,parameterPositions:[...answer.matchAll(/第\s*(\d+)\s*个参数/g)].map(m=>Number(m[1])),
    limited:source.kind==='system'||/(?:待确认|请确认|未找到|请先|无法|缺少|请核对|请提供|待配置|尚未)/u.test(answer)};
}

function hasArtifact(item:ExitItem,output:Output) {
  const {source,answer}=output;
  if(source.kind==='system')return false;
  const code=blocks(answer);
  const language=item.language?.toLowerCase();
  if(item.format==='command'){
    return code.some(b=>{
      if(language==='cmd') return ['cmd','bat','batch'].includes(b.language) && /^\s*(?:curl(?:\.exe)?|powershell(?:\.exe)?|[\w.\\-]+\.exe)\s+\S/im.test(b.body);
      if(language==='powershell') return ['ps1','powershell'].includes(b.language) && /\b(?:Invoke-[\w-]+|curl(?:\.exe)?)\s+\S/i.test(b.body);
      return !!b.body && (!language || b.language===language);
    });
  }
  if(item.format==='script'){
    if(item.route?.kind==='custom-alarm' && (source.receipt?.kind!=='draft'||!source.basis?.includes('prepare_custom_alarm'))) return false;
    if(item.route?.kind==='script' && !source.deliveryReview?.complete && !source.basis?.includes('check_script_drafts'))return false;
    if(source.deliveryReview?.complete===false) return false;
    return code.some(b=>!!b.body && (!language || b.language===language || (['js','javascript'].includes(language)&&['js','javascript'].includes(b.language))));
  }
  if(item.format==='parameter'){
    const inquiry=source.guide?.inquiry;
    return source.basis?.includes('lookup_reference') && inquiry?.aspect==='parameter' &&
      (!item.symbol || source.guide?.symbol?.toLowerCase()===item.symbol.toLowerCase()) &&
      (!item.position || (inquiry.position===item.position && deliveryProfile(output).parameterPositions.every(p=>p===item.position))) && !!answer.trim();
  }
  return !!answer.trim() || !!source.workspaceAction;
}

export const exitInstruction='核对本轮客户最终要拿到的每一个交付。原话优先，recent 只解指代，expected 是已有意图提示。逐项将所需成品与 candidates 中的答复结构及依据比对。'+
  '返回 {"items":[{"quote":"本轮原话中的连续子句","reply":1,"format":"command|script|parameter|answer","matches":true,"language":"cmd","route":{"kind":"concept","turns":[]}}]}。若仅一个交付就把整句作为 quote；多个则用覆盖全句的相邻完整子句，限定条件归入相应项。reply 是对应候选的一基下标；完全没有对应候选填 0。独立要求逐项核对，即便同一子句也能有多种成品。'+
  '要调用本会话刚交付的请求式脚本且 hasPreviousRequest 为 true 时，填 previousRequest:true，其他来源为 false。要可运行的终端调用命令用 command，常规 HTTP 报文不能替代；要程序正文用 script，填写明确的代码语言；只问某个内置接口参数用 parameter，给 symbol 和 position（从 1 起，如已知）；其他问答、配置回读、运行证据或方案行为用 answer。不能用签名、配置清单或查询依据代替用户要的命令或脚本。'+
  'matches 表示候选确实交付所问内容或执行指定方案操作。没有材料只追问不算已交付。不要因为本地隐去实际代码或事实值而否定相符的合同。'+
  'route 指明若需补交应走的现有助手意图（kind、turns、point、guide 或 scriptDelivery）。生成报警工程布尔脚本用 custom-alarm；查已存报警规则用 alarm-rule。参数问题给 concept、usesSelection:false、guide:{module:"calculation",symbol,inquiry:{aspect:"parameter",position}}。'+
  '脚本与调用示例若客户只要其中一项就只列一项。勿把“写一个……命令”算作另要服务端脚本。方案写入只可核对其准备状态。禁止自行新增操作。';

export function readExitItems(packet:any,question:string,count:number,expected:string[]) {
  const items:ExitItem[]=packet?.items;
  if(!Array.isArray(items)||!items.length||items.length>24||items.some(i=>!i||typeof i.quote!=='string'||!i.quote.trim()||!question.includes(i.quote)||
    !Number.isInteger(i.reply)||i.reply<0||i.reply>count||!formats.has(i.format)||typeof i.matches!=='boolean'||
    (i.language!=null&&typeof i.language!=='string')||(i.symbol!=null&&typeof i.symbol!=='string')||
    (i.position!=null&&(!Number.isInteger(i.position)||i.position<1)))) throw Error('交付项未与本轮原话对应。');
  let uncovered=question;
  for(const quote of [...new Set(items.map(i=>i.quote))].sort((a,b)=>b.length-a.length))uncovered=uncovered.replaceAll(quote,' ');
  if(!/^(?:[\s\p{P}]|再|然后|以及|同时|顺便|并且|并|还要|也|和|另外|请分别|分别)*$/u.test(uncovered))throw Error('交付子句未覆盖整轮原话。');
  if(expected.some(q=>!items.some(i=>q.includes(i.quote)||i.quote.includes(q)))) throw Error('交付清单遗漏本轮事项。');
  return items;
}

export async function reviewDeliveries<T extends Output>(original:T[],items:ExitItem[],repair:(item:ExitItem,old?:T)=>Promise<T|undefined>,notice:(text:string,quote:string)=>T) {
  const replies=[...original],checks:ExitCheck[]=[];
  const replacements=new Map<number,T[]>();
  for(const item of items){
    const index=item.reply-1, old=original[index];
    let status:ExitCheck['status']='delivered';
    if(!old || !item.matches || !hasArtifact(item,old)){
      const protectedReply=old && ('commit' in old && !!old.commit || old.source.workspaceAction || old.source.tools?.includes('visibleProjects'));
      const candidate=protectedReply ? undefined : await repair(item,old);
      if(candidate && hasArtifact(item,candidate) && candidate.source.kind!=='system'){
        status='repaired';
        if(!replacements.has(index))replacements.set(index,[]);
        replacements.get(index)!.push(candidate);
      }else{
        const limitation=candidate && deliveryProfile(candidate).limited ? candidate : old && (old.source.kind==='system' || old.source.delivery===item.route?.kind && deliveryProfile(old).limited) ? old : undefined;
        status=limitation || protectedReply?'limited':'missing';
        if(!protectedReply){
          if(!replacements.has(index))replacements.set(index,[]);
          replacements.get(index)!.push(limitation??notice('「'+item.quote+'」还缺少可核对的交付内容，本轮未完成这一项。',item.quote));
        }
      }
    }
    checks.push({quote:item.quote,format:item.format,status});
  }
  // Keep a shared candidate if it independently satisfies another item, and preserve every original commit exactly once.
  for(const [index,added] of [...replacements].sort((a,b)=>b[0]-a[0])){
    if(index<0){replies.push(...added);continue;}
    const keep=items.some((item,n)=>item.reply===index+1 && checks[n].status==='delivered');
    if(keep) replies.splice(index+1,0,...added.filter(row=>row!==original[index]));
    else replies.splice(index,1,...added);
  }
  const used=new Set(items.map(i=>original[i.reply-1]));
  return {replies:replies.filter(r=>!original.includes(r) || used.has(r) || r.source.workspaceAction || 'commit' in r && !!r.commit || r.source.kind==='system'),checks};
}
// end
