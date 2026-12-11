// modified by jinlong.feng at 2026-12-02 智能客户端复用开发助手模型
// modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
import {withStudioDialogue} from '../../ai-client/src/studio-dialogue.mjs';
import {editCheckpoints} from '../../ai-client/src/edit-checkpoints.mjs';
// end
import { generatePointEdit } from '../../ai-client/src/point-edit.mjs';
// end
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
import { randomUUID } from 'node:crypto';
import {referenceKey} from '../../ai-client/src/reference-image.mjs';
// end
import { fileURLToPath } from 'node:url';
import { HttpError } from './shared.ts';
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import type { Center } from './center.ts';
// modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
import { ClientError } from '../../ai-client/src/project-store.mjs';
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
import {validSourcePath as sourcePath} from '../../ai-client/src/project-assets.mjs';
// end
// end
// end
// modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
import { readFile } from 'node:fs/promises';
const localFormFiles = ['src/KfLocalForm.vue','src/local-form.js'];
// end

type EditRequest = {
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
  // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
  planEvents?:boolean; decisions?:unknown;
  conversation?:{topic:string;text:string;preview?:string};
  // end
  // end
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
  file:string; source:string; selection:string; revision:string; message:string; workspace?:unknown;
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
  history:{ role:string; text:string }[]; range?:{ start:number; end:number }; paths?:string[]; referenceId?:string;
// end
  // end
};
// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
type ModelEdit = (input:Record<string,unknown>) => Promise<{message:string; file?:string; source?:string; files?:Record<string,string>}>;
// end
// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
import {workspaceTaskId} from '../../ai-client/src/edit-checkpoints.mjs';
const inProgress = new Map<string,{projectId:string, taskId?:string, connections:number}>();
// end

// modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
export async function editSmartClient(center:Center, token:string, owner:string, projectId:string, input:EditRequest,
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
  model:string|undefined, generate?:ModelEdit, onDelta?:(text:string)=>void, signal?:AbortSignal,
  connection?:{url:string;key:string;deepseek?:boolean;effort?:string}) {
  // end
  // end
// end
  if (!model) throw new HttpError(503,'此开发助手尚未启用模型。');
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  if (!input || typeof input.file !== 'string' || typeof input.source !== 'string' || Buffer.byteLength(input.source)>128000 ||
// end
      typeof input.message !== 'string' || !input.message.trim() || input.message.length>8000 ||
      typeof input.revision !== 'string' || !/^[a-f0-9]{32}$/.test(input.revision) ||
      typeof input.selection !== 'string' || input.selection.length>80 ||
      !Array.isArray(input.history) || input.history.length>6 ||
      input.history.some(t=>!['user','assistant'].includes(t?.role)||typeof t.text!=='string'||t.text.length>4000)) {
    throw new HttpError(400,'改稿文件、消息或版本无效。');
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
  const { range }=input;
  if (input.paths !== undefined && (!Array.isArray(input.paths) || input.paths.length>48 || input.paths.some(p=>!sourcePath(p)))) {
    throw new HttpError(400,'工程文件清单无效。');
  }
  // end
  if (range !== undefined && (!range || !input.selection || !Number.isSafeInteger(range.start) ||
      !Number.isSafeInteger(range.end) || range.start<0 || range.end<=range.start || range.end>input.source.length)) {
    throw new HttpError(400,'改稿选区无效。');
  }
  async function verify() {
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    const project = await center.call(token,'/ai-client/projects/'+encodeURIComponent(projectId),{view:'source'});
// end
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    const pendingFile = project?.template === 2 && sourcePath(input.file) && input.paths?.includes(input.file);
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
    if (project?.projectId!==projectId || !project.files || !/\.(vue|js|css)$/.test(input.file) || !(Object.hasOwn(project.files,input.file) || pendingFile)) {
// end
    // end
      throw new HttpError(404,'当前账号无可改稿的目标文件。');
    }
    if (project.revision!==input.revision) throw new HttpError(409,'草稿版本已更新，请重新打开工程。');
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    return project;
    // end
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
  const project = await verify();
  // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
  signal?.throwIfAborted();
  // end
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  const taskId = workspaceTaskId(input);
  const current = inProgress.get(owner);
  if (current ? !taskId || current.taskId !== taskId || current.projectId !== projectId : inProgress.size >= 4)
    throw new HttpError(429,'智能客户端改稿正在进行，请稍后重试。');
  const active = current || {projectId,taskId,connections:0};
  active.connections++;
  inProgress.set(owner,active);
  // end
  try {
    if (!generate) {
      const { configuredChat } = await import('../../ai-client/src/chat.mjs');
      generate = configuredChat({
        PATH:process.env.PATH, SystemRoot:process.env.SystemRoot, KF_AI_ENABLE_CHAT:'true',
        // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
        KF_MODEL_BASE_URL:connection ? connection.url.replace(/\/chat\/completions$/,'') : process.env.KF_MODEL_BASE_URL,
        KF_MODEL_ID:model, KF_MODEL_API_KEY:connection ? connection.key : process.env.KF_MODEL_API_KEY,
        KF_MODEL_INTERLEAVED:connection?.deepseek && connection.effort ? 'true' : 'false',
        // end
        KF_OPENCODE_BINARY:process.env.KF_OPENCODE_BINARY || fileURLToPath(new URL('../node_modules/opencode-ai/bin/opencode.exe',import.meta.url)),
      });
    }
    if (!generate) throw new HttpError(503,'智能客户端改稿未启用。');
// modified by jinlong.feng at 2026-12-02 智能客户端按意图分文件改稿
// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
    if (input.referenceId !== undefined) {
      const id = referenceKey(input.referenceId);
      const image = await center.call(token, '/ai-client/projects/'+encodeURIComponent(projectId)+'/reference-image', {id});
      if (typeof image?.encoded !== 'string') throw new HttpError(502,'未能读取本轮参考图。');
      signal?.throwIfAborted();
      const editModel = generate;
      generate = args => editModel({...args, referenceImage:image.encoded});
    }
    // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
    const directory = process.env.KF_AGENT_DATA_DIR || fileURLToPath(new URL('../.state/',import.meta.url));
    const checkpoints = editCheckpoints(directory,[owner,projectId]);
    if (input.workspace !== undefined) {
    // end
// end
      const { generateWorkspaceEdit } = await import('../../ai-client/src/workspace-edit.mjs');
      // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断

      // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
      const edit = await generateWorkspaceEdit(generate,input,project,onDelta,signal,checkpoints);
      // end
      // end
      await verify();
      signal?.throwIfAborted();
      return {...edit,projectId,revision:input.revision,model,requestId:randomUUID()};
    }
    const source = range ? input.source.slice(range.start,range.end) : input.source;
// end
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    const projectMode = project.template === 2 && input.file === 'src/App.vue' && !input.selection;
    const paths = [...new Set([...Object.keys(project.files), ...(input.paths || [])])];
    // modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
    const missingFormFiles = localFormFiles.filter(path => !paths.includes(path));
    const canAddForm = projectMode && missingFormFiles.length > 0 && missingFormFiles.every(missing =>
      !paths.some(existing => existing.toLowerCase() === missing.toLowerCase()));
    const availablePaths = canAddForm ? [...paths,...missingFormFiles] : paths;
    // modified by jinlong.feng at 2026-12-02 智能客户端流式改稿
    // modified by jinlong.feng at 2026-12-02 智能客户端按工程变量生成实时读数
    // modified by jinlong.feng at 2026-12-02 智能客户端改稿停止与无进展超时
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
    const edit = await withStudioDialogue(generate,input,project,{...project.files,[input.file]:input.source},
      checkpoints,onDelta,signal,(goal,editSignal) => generatePointEdit(generate, {
        name:project.name,message:goal,file:input.file,source,selection:input.selection,history:input.history,
        fragment:!!range,projectMode,paths:availablePaths,onDelta,signal:editSignal,
        planEvents:input.planEvents === true,decisions:input.decisions
      },project,input.source,range));
    // end
    // end
    signal?.throwIfAborted();
    // end
    // end
    // end
    // end
    // end
    await verify();
    // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
    const receipt = {projectId,revision:input.revision,model,requestId:randomUUID(),message:edit.message,...(edit.editAnnouncement && {editAnnouncement:edit.editAnnouncement}),...(edit.dialogueReply && {dialogueReply:true})};
    // end
    // end
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿对话反馈
    if (edit.source===undefined) return {...receipt,...(edit.clarification && {clarification:edit.clarification})};
    // end
    if (edit.file!==input.file || typeof edit.source!=='string' || !edit.source.trim()) throw new HttpError(502,'模型未返回所选文件的有效源码。');
    const updated = range ? input.source.slice(0,range.start)+edit.source+input.source.slice(range.end) : edit.source;
    if (Buffer.byteLength(updated)>128000) throw new HttpError(422,'模型改稿超过单个文件大小限制。');
    // modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
    // modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
    const generatedSources = [updated,...Object.values(edit.files || {})];
    const usesProvidedForm = canAddForm && generatedSources.some(content =>
      typeof content === 'string' && /\bfrom\s*['"](?:\.{1,2}\/|@\/)(?:\.\.\/)*KfLocalForm\.vue['"]/.test(content));
    if (edit.files !== undefined || usesProvidedForm) {
      if (usesProvidedForm && edit.files === undefined) edit.files = {};
      // end
      if (!projectMode || !edit.files || typeof edit.files !== 'object' || Array.isArray(edit.files)) throw new HttpError(422,'改稿文件清单无效。');
      const additions = Object.entries(edit.files);
      const existing = new Set(paths.map(p=>p.normalize('NFC').toLowerCase()));
      for (const [path, content] of additions) {
        const key = path.normalize('NFC').toLowerCase();
        if (!sourcePath(path) || !/^src\/(components|pages)\/.+\.vue$/.test(path) || existing.has(key) ||
            typeof content !== 'string' || !content.trim() || Buffer.byteLength(content)>128000) {
          throw new HttpError(422,'生成结果包含重名或无效的组件文件。');
        }
        existing.add(key);
      }
      // modified by jinlong.feng at 2026-12-02 智能客户端本地表单保存
      if (usesProvidedForm) {
        edit.files = { ...edit.files };
        for (const path of missingFormFiles) {
          edit.files[path] = await readFile(new URL('../../ai-client/blank/'+path,import.meta.url),'utf8');
          existing.add(path.toLowerCase());
        }
      }
      if (existing.size > 48 || Buffer.byteLength(JSON.stringify(edit.files))+Buffer.byteLength(updated)>420000) throw new HttpError(422,'生成结果超出工程大小。');
      // end
      return {...receipt,file:input.file,source:updated,files:edit.files};
    }
    return {...receipt,file:input.file,source:updated};
    // end
  } catch (error) {
    if (error instanceof HttpError) throw error;
    // modified by jinlong.feng at 2026-12-02 智能客户端历史曲线改稿
// modified by jinlong.feng at 2026-12-04 智能客户端改稿自动修正
    // modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
    if (error instanceof ClientError || (error instanceof Error && 'checkpoint' in error))
      throw Object.assign(new HttpError(error instanceof ClientError ? error.status : 502,error.message), {
        repairExhausted:'repairExhausted' in error && error.repairExhausted === true,
        checkpoint:'checkpoint' in error ? error.checkpoint : undefined,
        attempts:'attempts' in error ? error.attempts : undefined,
      });
    // end
// end
    // end
    throw new HttpError(502,'OpenCode 未能完成智能客户端改稿，请重试。');
  // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
  } finally { if (--active.connections === 0) inProgress.delete(owner); }
  // end
}
// end
