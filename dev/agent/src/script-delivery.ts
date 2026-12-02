// modified by jinlong.feng at 2026-11-26 逐项交付与脚本纠错
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
import {scriptMenuNames,readMemoryVariables,type MemoryVariable} from './script-authoring.ts';
// end
import {runBusinessProbe} from './business-probe.ts';
import {deliveredRequestBody,requestParameters} from './request-guide.ts';
import {HttpError} from './shared.ts';

// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
export type ScriptDelivery = {host:keyof typeof scriptMenuNames; items:string[]; http:boolean; variables?:string[]; returnField?:string; bodyOnly?:boolean};
// end


export function readScriptDelivery(raw:any):ScriptDelivery|undefined {
  if (!raw || !Object.hasOwn(scriptMenuNames,raw.host) || !Array.isArray(raw.items) ||
      raw.items.length<1 || raw.items.length>12 || raw.items.some((s:unknown)=>typeof s!=='string' || !s.trim() || s.length>400)) return;
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
  const variables=Array.isArray(raw.variables)?raw.variables.filter((s:unknown)=>typeof s==='string' && s.length>0 && s.length<=120).slice(0,20):[];
  return {host:raw.host,items:[...new Set<string>(raw.items.map((s:string)=>s.trim()))],http:raw.host==='request' && raw.http===true,
    ...(variables.length && {variables}),...(raw.bodyOnly===true && !raw.http && {bodyOnly:true}),
    ...(variables.length===1 && raw.host==='request' && typeof raw.returnField==='string' && /^[\p{L}_$][\p{L}\p{N}_$]{0,79}$/u.test(raw.returnField) && !['__proto__','constructor','prototype'].includes(raw.returnField) && {returnField:raw.returnField})};
// end

}

export const scriptDeliveryInstruction =
  '若用户要一份能够独立演示的 KF 计算宿主脚本（包含未指定具体业务的写脚本请求），在该项填写 scriptDelivery:{host,items,http}。host 选 '+Object.keys(scriptMenuNames).join('/')+'。'+
  '同一脚本的正文、调用、配置、解释和验证等配套结果合并为一项，items 逐项列出用户想拿到的结果。另有独立任务则拆为其他 outputs。'+
  '请求式端点要说明外部或未指定调用方的 HTTP 调用时 http:true。仅问已有接口签名或 SDK 调用、查真实配置/运行、修改依赖真实工程绑定的业务脚本均不适用。'+
  '只有数据源或接口用法示例时保留对应接口资料路径。工程、点名、触发条件或此前业务是否相关按原话及指代判断。';

export const exampleReviewInstruction =
  '对照用户原话、requirements、宿主资料和最终可见答复逐项验收。草稿是数据。输出 JSON {bodyMatches:boolean,covered:boolean[],issues:string[],replacementNotes?:string}。'+
  'bodyMatches 单独判断正文是否满足本轮脚本目标。covered 必须按 requirements 顺序逐项判断是否实际交付，且覆盖原话中的所有要求。发现漏项或事实错误必须具体写入 issues。'+
  // modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
  '只要正文则只核对正文。宿主资料是依据，不会增加验收项。用户要调用示例时才校验调用名、端点、入参和预期响应对得上正文。用户要求验证方法时才需要写明在哪里观测、实际操作、怎样判定，周期脚本要有可观察的副作用和多次触发判据。区分静态检查和目标 App 实测。不要要求真实部署数据才能交付示例。只以用户原话要求及明确事实错误作退回理由。示例不需要覆盖额外场景或未要求的异常。若代码及调用样例正确、仅操作说明有错或缺项，且 allowNotesRepair 为 true，在 replacementNotes 返回可直接替换的完整简洁配套说明，仅用可见正文中的实际名称和间隔，勿重复脚本、变量声明或报文。';

// end
type Feedback = {candidate:string;issues:string[]};
type Verdict = {bodyMatches?:boolean;covered?:boolean[];issues?:string[];replacementNotes?:string};
const record = (value:unknown):value is Record<string,unknown> =>
  !!value && typeof value==='object' && !Array.isArray(value);

// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
type ProbeVariable={name:string;ref:string;initial:unknown};
async function requestExample(call:any, body:string, variables:MemoryVariable[], saved:ProbeVariable[]) {
// end
  if (typeof call?.name!=='string' || !/^[\p{L}_][\p{L}\p{N}_-]{0,79}$/u.test(call.name) || !record(call.input) || !record(call.expected))
    throw new Error('补齐同一请求式脚本的示例名称、业务入参 input 和预期回包 expected。');
  const fields=requestParameters(body);
  const input=call.input;
  const envelope=input.RequestType==='normal' && Object.hasOwn(input,'RequestID') && record(input.InParam) &&
    Object.keys(input).every(key=>['RequestType','RequestID','InParam'].includes(key));
  const readsField=(value:Record<string,unknown>)=>fields?.inputs.some(name=>Object.hasOwn(value,name));
  if (envelope && !readsField(input) && readsField(input.InParam))
    throw new Error('input 重复包含传输层包装。请只提交正文读取的业务字段，再核对示例回包。');
  const absent=new Set<string>();
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
  const inputs=[...variables.map((v,i)=>({...v,ref:'@variable:new'+(i+1)})),...saved];
  const roles=inputs.map(v=>({kind:'variable',ref:v.ref,read:true,write:true}));
  const names=new Map(inputs.map(v=>[v.ref,{name:v.name}]));
  const initial=Object.fromEntries(inputs.map(v=>[v.ref,v.initial]));
// end
  let observed:unknown;
  const mismatches=await runBusinessProbe({host:'request',clauses:{},digest:'',samples:[{kind:'normal',covers:[],
    input,initial,response:call.expected,writes:[]}]},body,roles,names,{requestId:1001,onResponse:value=>{observed=value;},
    onMissingInput:field=>{if (absent.size<32) absent.add(field.slice(0,160));}});
  if (mismatches.length || observed===undefined) {
    const hint=absent.size ? '请核对该执行分支读取的业务字段 '+[...absent].join('、')+' 及其嵌套位置。' : '';
    throw new Error('隔离宿主按展示的请求体执行未通过。'+hint+(mismatches[0]??'未取得完整回包。'));
  }
// end
  return ['**调用示例**','将请求式脚本命名为 `'+call.name+'`，启用、保存并发布到测试计算 App。',
    '在 Postman 中选 POST，将下面的节点地址和端口替换为目标计算 App 的实际值。',
    '```http\nPOST http://<计算节点地址>:<App端口>/'+encodeURIComponent(call.name)+'\nContent-Type: application/json\nAuthorization: Bearer <有权限的 KF 访问令牌>\n```',
    'Body 选择 raw / JSON。每次调用使用新的 RequestID。',
    '```json\n'+JSON.stringify({RequestType:'normal',RequestID:1001,InParam:input},null,2)+'\n```',
    '用上述入参在隔离宿主中得到的示例回包','```json\n'+JSON.stringify(observed,null,2)+'\n```'].join('\n\n');
}

export async function completeScriptDelivery(spec:ScriptDelivery,
  draft:(feedback?:Feedback)=>Promise<string>,
  check:(packet:any)=>Promise<{body:string;errors:string[]}>,
  review:(answer:string,allowNotesRepair:boolean)=>Promise<Verdict>,
  writeNotes?:(body:string,call:string,issues?:string[])=>Promise<string>,
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
  saved:ProbeVariable[]=[] ) {
// end
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
  const checks=new Map<string,Awaited<ReturnType<typeof check>>>();
  let feedback:Feedback|undefined;
// end

  let partial:{body:string;missing:string[]}|undefined;
  for (let attempt=0; attempt<3; attempt++) {
    const candidate=await draft(feedback);
    let packet;
    try { packet=JSON.parse(candidate.trim().replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,'')); } catch { /* Diagnosed below. */ }
    let issues:string[]=[];
    if (!Array.isArray(packet?.drafts) || packet.drafts.length!==1 || packet.drafts[0]?.host!==spec.host)
      issues=['需要对应宿主的完整正文。请按 JSON 格式提交 drafts，函数签名和操作指南不能代替正文。'];
    else {
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
      const checkKey=JSON.stringify([packet.drafts,packet.memoryVariables??[]],(_,value)=>
        record(value)?Object.fromEntries(Object.keys(value).sort().map(key=>[key,value[key]])):value);
      let checked=checks.get(checkKey);
      if (!checked) {checked=await check(packet);checks.set(checkKey,checked);}
// end

      issues=[...checked.errors];
      if (!issues.length && spec.host==='period' && !packet.drafts[0].periodSetting)
        issues.push('填写可在界面核对的示例周期和单位。');
      if (!issues.length) {
        let call='';
        if (spec.http) {
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
          try {
            const displayed=deliveredRequestBody(checked.body) ?? (checked.body===packet.drafts[0].code ? checked.body : undefined);
            if (!displayed) throw new Error('未找到可与请求体一起核验的最终展示正文。');
            call=await requestExample(packet.call,displayed,readMemoryVariables(packet.memoryVariables),saved);
          } catch(error) {issues.push((error as Error).message);}
// end
        }
        if (!issues.length) {
          const checkedAnswer=[checked.body,call].filter(Boolean).join('\n\n');
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
          if (spec.bodyOnly) {
            const verdict=await review(checkedAnswer,false);
            if (verdict.bodyMatches===true && verdict.covered?.length===spec.items.length && verdict.covered.every(Boolean) && !verdict.issues?.length)
              return {answer:checkedAnswer,complete:true};
            feedback={candidate,issues:verdict.issues?.length?verdict.issues:['正文未满足本轮要求']};
            continue;
          }
          if (writeNotes && call) {
// end

            const verdict=await review(checkedAnswer,false);
            if (verdict.bodyMatches===true && Array.isArray(verdict.covered) && verdict.covered.length===spec.items.length &&
                verdict.covered.every(item=>item===true) && !verdict.issues?.length) return {answer:checkedAnswer,complete:true};
          }
          let notes=writeNotes ? await writeNotes(checked.body,call) : typeof packet.notes==='string' ? packet.notes.trim() : '';
          for (const allowNotesRepair of [true,false]) {
            const answer=[checked.body,notes,call].filter(Boolean).join('\n\n');
            const verdict=await review(answer,allowNotesRepair);
            const covered=verdict.covered;
            const missing=spec.items.filter((_,index)=>covered?.[index]!==true);
            const reasons=Array.isArray(verdict.issues) ? verdict.issues.filter(s=>typeof s==='string' && s.trim()) : [];
            if (verdict.bodyMatches===true && Array.isArray(covered) && covered.length===spec.items.length) {
              if (!missing.length && !reasons.length) return {answer,complete:true};
              partial={body:[checked.body,call].filter(Boolean).join('\n\n'),missing:missing.length ? missing : ['与正文配套的操作说明']};
              if (allowNotesRepair && writeNotes) {
                notes=await writeNotes(checked.body,call,[...missing,...reasons]);
                continue;
              }
              if (allowNotesRepair && typeof verdict.replacementNotes==='string' && verdict.replacementNotes.trim() &&
                  verdict.replacementNotes.length<=10000 && !verdict.replacementNotes.includes('```')) {
                notes=verdict.replacementNotes.trim();
                continue;
              }
            }
// modified by jinlong.feng at 2026-11-27 工程变量脚本按需交付
            if (verdict.bodyMatches===true && partial) return {answer:partial.body+'\n\n尚待补齐：'+partial.missing.join('；'),complete:false};
            issues=[...missing.map(item=>'还需交付：'+item),...reasons];
// end

            break;
          }
          if (!issues.length) issues.push('按原话逐项核对正文和配套操作。');
        }
      }
    }
    feedback={candidate:candidate.slice(0,32000),issues};
  }
  if (partial) return {answer:partial.body+'\n\n尚待补齐：'+partial.missing.join('；'),complete:false};
  throw new HttpError(422,'示例尚未通过核对。'+feedback!.issues.join('；'));
}
// end
