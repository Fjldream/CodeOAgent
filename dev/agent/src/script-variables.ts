// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
import {dictionaryRef} from './script-authoring.ts';
import {runBusinessProbe} from './business-probe.ts';

export type ScriptVariable={name:string;ref:string;type:string};
export function resolveScriptVariables(project:string,rows:Record<string,any>[],mentions:string[]) {
  const variables:ScriptVariable[]=[];
  for (const name of new Set(mentions)) {
    const exact=rows.filter(r=>r.name===name);
    const matches=exact.length?exact:rows.filter(r=>typeof r.name==='string' && r.name.toLowerCase()===name.toLowerCase());
    if (matches.length!==1) throw Error(matches.length?'词典里有多个名称与 '+name+' 匹配，请给出准确的变量名。':'当前计算工程的数据词典没有回读到 '+name+'，请核对变量名和保存状态。');
    const row=matches[0];
    variables.push({name:row.name,ref:dictionaryRef(project,row),type:String(row.type)});
  }
  return variables;
}
export function probeValues(type:string) {
  if (/boolean|bool|布尔/i.test(type)) return [false,true];
  if (/string|text|字符/i.test(type)) return ['sample-A','sample-B'];
  if (/number|float|double|int|long|short|byte|数值|整数|浮点/i.test(type)) return [17,29];
  throw Error('该词典类型尚缺少双方可核对的测试值。');
}
export async function verifyVariableReturn(code:string,variable:ScriptVariable,field:string) {
  const samples=probeValues(variable.type);
  const replies:unknown[]=[];
  const errors=await runBusinessProbe({host:'request',clauses:{},digest:'',samples:samples.map(value=>({
    kind:'normal' as const,covers:[],input:{},initial:{[variable.ref]:value},response:{[field]:value},writes:[],
  }))},code,[{kind:'variable',ref:variable.ref,read:true,write:false}],new Map([[variable.ref,variable]]),
  {requestId:1001,onResponse:value=>replies.push(value)});
  if (errors.length || replies.length!==samples.length) throw Error('回包必须随已保存变量的当前值变化。'+(errors[0]??'未收齐回包。'));
  return samples.map((value,i)=>({value,response:replies[i]}));
}
// end
