// modified by jinlong.feng at 2026-12-04 智能客户端失败续改与逐次诊断
import {createHash, randomUUID} from 'node:crypto';
import {mkdir, readFile, rename, unlink, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ClientError} from './project-store.mjs';

const digest = value => createHash('sha256').update(value).digest('hex');

// modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
const running = new Map();

export function workspaceTaskId(input) {
  const id = input?.workspace?.taskId;
  if (id === undefined) return;
  if (typeof id !== 'string' || !/^[a-f0-9]{32}$/.test(id) || input.workspace.retainCompleted !== true ||
      input.selection || input.range || input.workspace.repairFile) throw new ClientError(400,'工程改稿任务编号或范围无效。');
  return id;
}

async function replaceRecord(folder, name, content) {
  await mkdir(folder,{recursive:true,mode:0o700});
  const temporary = join(folder,randomUUID());
  try {
    await writeFile(temporary,content,{flag:'wx',mode:0o600});
    await rename(temporary,join(folder,name));
  } finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
}

// Authorization and editBase are checked for every attachment, including completed tasks.
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
function latestRequirements(current, incoming) {
  const shared = Math.min(current.length, incoming.length);
  if (current.slice(0, shared).some((text, index) => text !== incoming[index]))
    throw new ClientError(409,'任务补充要求已发生变化，请接回当前进度。');
  return incoming.length > shared ? incoming : current;
}

async function observeTask(folder, id, base, receive, signal, generate, requested = [], stopAmendment = false) {
// end

  const name = 'task-'+id;
  const key = join(folder,name);
  signal?.throwIfAborted();
  let task = running.get(key);
  if (task && task.base !== base) throw new ClientError(409,'工程草稿或本轮需求已有变化，请重新发起改稿。');
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
  if (task && stopAmendment) throw new ClientError(409,'补充问题已在处理，请查看最新进度。');
  if (task && latestRequirements(task.supplements, requested).length > task.supplements.length) {
    task.superseded = true;
    task.controller.abort(new ClientError(409,'已收到补充，正在按已有文件继续。'));
    await task.done.catch(() => {});
    return observeTask(folder,id,base,receive,signal,generate,requested);
  }
  if (!task) {
    task = {base, supplements:requested, controller:new AbortController(), listeners:new Set(), replay:new Map()};
    running.set(key,task);
// end

    const publish = (delta,stage) => {
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      if (['edit-announcement','plan','files-completed'].includes(stage?.activity)) task.replay.set(stage.activity,stage);
      // end
      // modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
      if (stage?.file && stage.operation && !stage.activity) task.replay.set('file',stage);
      // end
      for (const listener of task.listeners) listener(delta,stage);
    };
    task.done = (async () => {
      let saved;
      try { saved = JSON.parse(await readFile(key,'utf8')); }
      catch (error) { if (error.code !== 'ENOENT') throw error; }
      if (saved && saved.base !== base) throw new ClientError(409,'工程草稿或本轮需求已有变化，请重新发起改稿。');
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      task.supplements = latestRequirements(saved?.supplements || [], requested);
      const amended = task.supplements.length > (saved?.appliedSupplements || 0);
      const newRequest = task.supplements.length > (saved?.supplements || []).length;
      if (saved?.failure?.stopped && !newRequest)
        throw Object.assign(new ClientError(saved.failure.status,saved.failure.message),saved.failure);
      if (stopAmendment) {
        if (saved?.result?.amendmentStopped && !newRequest) return saved.result;
        if (saved?.waitingAt !== requested.length || !saved?.result?.clarification?.incremental || newRequest)
          throw new ClientError(409,'补充问题已处理，请查看最新进度。');
        const result = {message:'已停止本次任务。',dialogueReply:true,amendmentStopped:true};
        await replaceRecord(folder,name,JSON.stringify({...saved,base,result,waitingAt:undefined,
          appliedSupplements:task.supplements.length}));
        return result;
      }
      if (saved?.result?.clarification?.incremental && saved.waitingAt === task.supplements.length)
        return saved.result;
      // An announcement from the superseded plan is not a receipt for the new requirement.
      if (!amended && saved?.editAnnouncement && !saved?.result?.amendmentStopped)
        publish('',{activity:'edit-announcement',message:saved.editAnnouncement});
      // Older completed tasks stored the delivered files and discarded their original plan.
      if (amended && !saved?.plan && saved?.result?.workspaceResult) {
        const result = saved.result;
        const tasks = [];
        const completed = {};
        for (const [kind,files] of [['patch',result.updated],['create',result.files]]) {
          for (const [file,source] of Object.entries(files || {})) {
            completed[file] = source;
            tasks.push({kind,file,data:'none',instruction:'保留此前已交付的候选文件。'});
          }
        }
        if (tasks.length) saved = {...saved,completed,plan:{intent:'edit',message:'继续已有改稿。',tasks}};
      }
      if (saved?.result && !amended) {
// end

      // end
        // modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
        if (saved.planMessage && !saved.result.amendmentStopped) publish('',{activity:'plan',message:saved.planMessage});
        if (saved.total && !saved.result.amendmentStopped) publish('',{activity:'files-completed',count:saved.total,total:saved.total});
        // end
        return saved.result;
      }
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
      // Legacy records with an immutable checkpoint can also restart at their saved plan.
      if (saved?.failure && !amended && !saved.plan && [401,403,409].includes(saved.failure.status))
        throw Object.assign(new ClientError(saved.failure.status,saved.failure.message),saved.failure);
      const write = async record => {
        const updated = {...record, supplements:task.supplements};
        if (task.supplements.length && record.appliedSupplements === task.supplements.length && record.plan?.message)
          updated.editAnnouncement = record.plan.message;
        await replaceRecord(folder,name,JSON.stringify({base,...updated}));
        saved = updated;
      };
      if (!saved || newRequest) await write({...saved,failure:undefined});
      let result;
      try {
        result = await generate(publish,task.controller.signal,saved,write,task.supplements);
        task.controller.signal.throwIfAborted();
      }
      catch (error) {
        const {message,repairExhausted,checkpoint,attempts} = error;
        // modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复
        const stopped = task.controller.signal.aborted && !task.superseded && !error.taskPause;
        if (error.taskPause) {
          await write({...saved,failure:{status:error.status,message,checkpoint,taskPause:error.taskPause}});
          throw error;
        }
        // end
        if (stopped || (!task.controller.signal.aborted && !error.code))
          await write({...saved,failure:{status:error.status || (stopped ? 409 : 502),message,repairExhausted,checkpoint,attempts,stopped}});
        throw error;
      }
      const waiting = result.clarification?.incremental === true;
      if (saved?.editAnnouncement && !waiting) result = {...result,editAnnouncement:saved.editAnnouncement};
      await write({...saved,result,appliedSupplements:waiting ? (saved.appliedSupplements || 0) : task.supplements.length,
        waitingAt:waiting ? task.supplements.length : undefined,failure:undefined,
        planMessage:saved?.plan?.message,total:saved?.plan?.tasks?.length});

// end
      return result;
    })().finally(() => running.delete(key));
  }
  const stop = () => task.controller.abort(signal.reason);
  signal?.addEventListener('abort',stop,{once:true});
  if (receive) {
    task.listeners.add(receive);
    for (const stage of task.replay.values()) receive('',stage);
  }
  try { return await task.done; }
  finally { task.listeners.delete(receive); signal?.removeEventListener('abort',stop); }
}
// end

export function editBase(input, project, files) {
  const data = [project.revision, project.bindings, files, input.file, input.message, input.history,
    input.selection, input.range, input.referenceId, input.workspace.selectedInstance, input.workspace.decisions];
  // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  if (input.conversation?.modelPath) data.push(input.conversation.modelPath);
  if (input.workspace.sceneModels?.length || input.conversation?.sceneSelection) {
// end
    data.push(input.workspace.sceneModels, input.conversation?.sceneSelection);
  }
  if (input.modelSelection) data.push(input.modelSelection);
// end
  return digest(JSON.stringify(data, (_, value) => {
  // end
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key,value[key]]));
  }));
}

export function editCheckpoints(directory, scope) {
  const folder = join(directory, 'edit-checkpoints', digest(JSON.stringify(scope)));
  return {
    // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
    // modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
    dialogueDirectory:(topic,tenant) => join(directory,'studio-conversations',digest(JSON.stringify([tenant,...scope,topic]))),
// modified by jinlong.feng at 2026-12-12 智能客户端长任务增量续改
    observe:(id,base,receive,signal,generate,supplements,stopAmendment) => observeTask(folder,id,base,receive,signal,generate,supplements,stopAmendment),
// end

    // end
    // end
    async save(record) {
      // Immutable snapshots also allow concurrent resumes to finish in either order.
      const content = JSON.stringify(record);
      const id = digest(content);
      // modified by jinlong.feng at 2026-12-04 智能客户端长任务续跑
      await replaceRecord(folder,id,content);
      // end
      return id;
    },
    async load(id, base) {
      if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw new ClientError(400,'续改编号无效。');
      let content;
      try { content = await readFile(join(folder,id),'utf8'); }
      catch (error) {
        if (error.code === 'ENOENT') throw new ClientError(404,'当前账号的工程中找不到这次保留的文件。');
        throw error;
      }
      if (digest(content) !== id) throw new ClientError(409,'保留的文件未通过完整性检查。');
      const saved = JSON.parse(content);
      if (saved.base !== base) throw new ClientError(409,'工程草稿、未保存源码或本轮需求已有变化。请按当前工程重新发起改稿。');
      return saved;
    },
  };
}
// end
