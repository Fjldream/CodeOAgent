// modified by jinlong.feng at 2026-12-12 智能客户端模型入口与部署版本统一
import {fileURLToPath} from 'node:url';
import {HttpError} from './shared.ts';
import type {Center} from './center.ts';
import {ClientError} from '../../ai-client/src/project-store.mjs';
// modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
// Admission and replay checks are shared with the native entry in runProjectEdit.
import {configuredEditModel} from '../../ai-client/src/chat.mjs';
import {runProjectEdit,validateEditRequest} from '../../ai-client/src/edit-engine.mjs';

type EditRequest = {
  taskMeter?:{id:string;continueFrom?:string};
  planEvents?:boolean; decisions?:unknown;
  conversation?:{topic:string;text:string;preview?:string};
  file:string; source:string; selection:string; revision:string; message:string; workspace?:unknown;
  history:{ role:string; text:string }[]; range?:{ start:number; end:number }; paths?:string[]; referenceId?:string;
};
type ModelEdit = (input:Record<string,unknown>) => Promise<{message:string; file?:string; source?:string; files?:Record<string,string>}>;
// end

export async function editSmartClient(center:Center, token:string, owner:string, projectId:string, input:EditRequest,
  model:string|undefined, generate?:ModelEdit, onDelta?:(text:string)=>void, signal?:AbortSignal,
  connection?:{url:string;key:string;deepseek?:boolean;effort?:string;maxOutputTokens?:number|null}) {
  if (!model) throw new HttpError(503,'此开发助手尚未启用模型。');
  try {
    validateEditRequest(input);
    // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
    const path = '/ai-client/projects/'+encodeURIComponent(projectId);
    const directory = process.env.KF_AGENT_DATA_DIR || fileURLToPath(new URL('../.state/',import.meta.url));
    const getGenerator = () => generate || configuredEditModel({
      PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,
      KF_OPENCODE_BINARY:process.env.KF_OPENCODE_BINARY ||
        fileURLToPath(new URL('../node_modules/opencode-ai/bin/opencode.exe',import.meta.url)),
    },{
      baseURL:connection ? connection.url.replace(/\/chat\/completions$/,'') : process.env.KF_MODEL_BASE_URL,
      key:connection ? connection.key : process.env.KF_MODEL_API_KEY,model,
      deepseek:connection?.deepseek,effort:connection?.effort,maxOutputTokens:connection?.maxOutputTokens,
    });
    const edit = await runProjectEdit({
      projectId,input,directory,scope:[owner,projectId],onDelta,signal,getGenerator,getModelName:()=>model,
      readProject:()=>center.call(token,path,{view:'source'}),
      loadReference:(id:string)=>center.call(token,path+'/reference-image',{id}),
      findPoints:(requests:unknown)=>center.call(token,path+'/point-bindings',{},{revision:input.revision,requests}),
      requirePointCapability:true,
    });
    return {...edit,model};
    // end
  } catch (error) {
    if (error instanceof HttpError) throw error;
    if (error instanceof ClientError || (error instanceof Error && 'checkpoint' in error))
      throw Object.assign(new HttpError(error instanceof ClientError ? error.status : 502,error.message), {
        repairExhausted:'repairExhausted' in error && error.repairExhausted === true,
        checkpoint:'checkpoint' in error ? error.checkpoint : undefined,
        attempts:'attempts' in error ? error.attempts : undefined,
        // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
        usage:'usage' in error ? error.usage : undefined,
        taskPause:'taskPause' in error ? error.taskPause : undefined,
        // end
      });
    throw new HttpError(502,'OpenCode 未能完成智能客户端改稿，请重试。');
  }
}
// end
