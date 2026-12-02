// modified by jinlong.feng at 2026-11-24 KF函数依赖语义核对
export type FunctionDecision = {use:'required'|'excluded'|'unspecified'; quote:string};
export const functionDecisionSchema = {
  type:'object', additionalProperties:false, required:['use','quote'],
  properties:{
    use:{type:'string',enum:['required','excluded','unspecified']},
    quote:{type:'string',maxLength:450},
  },
  description:'根据当前提问和上次确认的口径判断对已登记工程函数的要求。required 表示明确要求调用，excluded 表示排除，unspecified 表示让你按业务选择。新要求取代旧要求。前两种逐字摘录当前匿名问题里的完整相关短句，保留否定和限定语；仅沿用时可复制上次的判定和引文；未指定时 quote 留空。KC 内置函数与工程函数分别判断。'
};
export function readFunctionDecision(value:unknown):FunctionDecision|undefined {
  if(!value || typeof value!=='object')return undefined;
  const {use,quote}=value as Partial<FunctionDecision>;
  if(!['required','excluded','unspecified'].includes(use??'') || typeof quote!=='string' || quote.length>450)return undefined;
  return {use:use!,quote:quote.trim()};
}
export function decisionDiagnostics(decision:FunctionDecision|undefined, question:string,
    prior:FunctionDecision|undefined, functions:string[], missing:string):string[] {
  if(!decision)return ['提交 functionDecision，依据本轮原话及沿用口径说明是否需要工程函数。'];
  if(decision.use==='unspecified'){
    return decision.quote ? ['未指定时 quote 留空；若原话明确要求或排除调用，请按其含义填写。'] : [];
  }
  if(!decision.quote || !(question.includes(decision.quote) || (prior?.use===decision.use && prior.quote===decision.quote)))
    return ['functionDecision.quote 需逐字引用本轮脱敏原话，或原样沿用上一份同义决定及其引文。'];
  if(decision.use==='excluded' && functions.length)return ['清单的函数决定为排除调用，但 functions 列有工程函数。请对照引文和已选引用核对。'];
  if(decision.use==='required' && !functions.length && !missing)return ['清单的函数决定为要求调用，但未选已登记函数或说明缺失的引用。'];
  return [];
}
export function reviewGate() {
  const seen=new Set<string>();
  let previous:string[]=[];
  return (issues:string[], quote:string, conflict?:string)=>{
    const key=JSON.stringify([...new Set(issues)].sort());
    if((conflict && previous.length) || (issues.length && seen.has(key))){
      const diagnostics=conflict?previous:issues;
      return {status:'conflict',diagnostics,reason:'清单核对已停止。'+(quote?'需求依据：“'+quote+'”。':'')+
        '工具反馈：'+diagnostics.join('；')+'。'+(conflict?'模型指出的冲突：'+conflict:'同一诊断再次出现，继续提交无法确认这份清单。')};
    }
    if(!issues.length)return undefined;
    seen.add(key);
    previous=issues;
    return {status:'revise',diagnostics:issues,instruction:'按工程事实修订一次。如诊断与原话矛盾，提交 conflictReason 说明矛盾并保留原话依据。'};
  };
}
// end
