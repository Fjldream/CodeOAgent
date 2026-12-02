// modified by jinlong.feng at 2026-11-27 调用续问按本轮交付
import {deliveredCallGuide,requestParameters} from './request-guide.ts';

type Packet=(instruction:string,data:unknown)=>Promise<any>;
const block=(language:string,code:string)=>'```'+language+'\n'+code+'\n```';

// The caller selects a representation. Serialize the same KF envelope for the selected client.
export function callMaterials(body:string,sample?:{value:unknown;response:unknown}) {
  const fields=requestParameters(body);
  if (!fields) throw Error('上一轮的请求式正文无法核对。');
  const envelope={RequestType:'normal',RequestID:1001,InParam:Object.fromEntries(fields.inputs.map(name=>[name,'SAMPLE_VALUE']))};
  const json=JSON.stringify(envelope);
  // cmd expands percent and delayed expansion even inside quotes. Keep arbitrary data in a file.
  const fileBody=/[^A-Za-z0-9_{}":,. -]/u.test(json);
  const cmdData=fileBody?'"@kf-request.json"':'"'+json.replaceAll('"','\\"')+'"';
  const cmd=block('cmd','curl.exe -X POST "%KF_URL%" -H "Content-Type: application/json" -H "Authorization: Bearer %KF_TOKEN%" --data-binary '+cmdData)+
    (fileBody?'\n\n将以下请求体保存为当前目录的 `kf-request.json`。\n\n'+block('json',JSON.stringify(envelope,null,2)):'');
  const powershell=block('powershell',"Invoke-RestMethod -Method Post -Uri $env:KF_URL -Headers @{ Authorization = \"Bearer $env:KF_TOKEN\" } -ContentType 'application/json' -Body '"+json.replaceAll("'","''")+"'");
  return {fields,envelope,sample,blocks:{cmd,powershell,http:deliveredCallGuide(body,sample),body:block('json',JSON.stringify(envelope,null,2))}};
}

export async function priorCallAnswer(question:string,previous:string[],body:string,sample:{value:unknown;response:unknown}|undefined,ask:Packet) {
  const intent=await ask('判断当前交付对象和形式。客户要了解或实际调用之前刚交付的请求式脚本（包括“换个写法”“只给命令”“换成某客户端”）时 previous=true。查当前实例、另写服务端脚本、其他接口或其他任务选 false。'+
    '输出 {"previous":true或false,"forms":["cmd"|"powershell"|"http"|"body"|"other"],"request":"本轮要拿到什么"}。Windows cmd 和 PowerShell 分开；指定 python、bash、其他语言、只解释字段、响应或只问一个值均选 other 并具体描述交付；http 仅用于直接要通用 HTTP 调用示例。一个客户端就只选一项，明确要求多项则保留各项。可借上文解指代，形式以本轮为准。',{question,previous});
  if (intent.previous!==true) return;
  const contract=callMaterials(body,sample);
  const forms=Array.isArray(intent.forms)?[...new Set<string>(intent.forms.filter((s:unknown)=>typeof s==='string' && (s==='other'||Object.hasOwn(contract.blocks,s))))]:[];
  const required=forms.filter((s):s is keyof typeof contract.blocks=>Object.hasOwn(contract.blocks,s));
  const markers=required.map(s=>'[[KF_'+s.toUpperCase()+']]');
  const namedInputs=contract.fields.inputs.length>0;
  const fixedEmpty=!namedInputs && !contract.fields.dynamic;
  const inputGuidance=fixedEmpty?'脚本无需任何业务入参，InParam 为空对象。':namedInputs?'示例中已有的 SAMPLE_VALUE 需要按各字段的实际业务类型替换。':'脚本含动态访问，实际入参需由调用方核对。';
  let issue='';
  for (let i=0;i<2;i++) {
    const response=await ask('按用户当前问题撰写最终中文答复。仅返回 {"answer":"Markdown 正文"}。以当前指定的调用客户端、代码语言、操作或解释为主。'+
      'markers 是已核对的完整代码块，每项在正文独占一行原样使用一次，不另套围栏，不重复代码。cmd/powershell 块从环境变量 KF_URL（已发布请求脚本的完整 URL）和 KF_TOKEN（有权令牌）读值，只需简短说明如何在当前终端设置。CMD 设置用 set \"名称=值\" 形式。'+
      'other 没有固定模板，直接写客户指定的客户端代码、命令或简短解释，保留 POST、鉴权、Content-Type 及本次请求体语义。'+
      '只需交付本轮所问。仅以随附的 inputGuidance 和 envelope 为准。不要在说明中另写请求体、添加字段或讲解未询问的回包。请求示例的 RequestID 在实际调用时每次更新。不要虚构实际节点、端口、脚本名称、令牌或 App 实测。只有用户问回包才展开解释回包。',{question,request:intent.request,forms,markers,inputGuidance,contract:{fields:contract.fields,envelope:contract.envelope,sample},issue});
    const text=typeof response.answer==='string'?response.answer.trim():'';
    if (fixedEmpty && (/SAMPLE_VALUE/i.test(text) || /["']?InParam["']?\s*[:=]\s*\{\s*[^}\s]/i.test(text))) {
      issue='刚才的文字引入了脚本不存在的业务入参。保留已核对代码块，删除额外入参和重复请求体。';
      continue;
    }
    if (!text || text.length>15000 || markers.some(m=>text.split(m).length!==2) ||
        (text.match(/\[\[KF_[A-Z_]+\]\]/g)??[]).some(m=>!markers.includes(m))) {issue='请交付所要求的内容并完整使用指定的代码块标记。';continue;}
    return required.reduce((answer,kind,index)=>answer.replace(markers[index],()=>contract.blocks[kind]),text);
  }
  throw Error('调用示例尚未完整生成，请重试本轮。');
}
// end
