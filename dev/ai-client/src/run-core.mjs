// modified by jinlong.feng at 2026-12-17 智能客户端开发执行核心重写
import {ClientError} from './project-store.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
import {createRunActivity} from './run-activity.mjs';
// end
// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
import {assetType,newApplicationFile,validSourcePath} from './project-assets.mjs';
// end
// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
import {engineRegistry, totalUsage} from './run-engine.mjs';
import {incompleteUsage,runPolicy} from './run-budget.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
// modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
import {admission,ReceiptConflict,reconciledLedger,requireDispatch,taskLimits} from './run-control.mjs';
// end
// end
// end
import {digest, newId, ordered, requireId, runStore} from './run-store.mjs';
import {validateRunFiles} from './run-workspace.mjs';
import {pendingChecks, runAttempt} from './run-scheduler.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
import {recoverable,runOutcome} from './run-outcome.mjs';
// end

function insist(condition, message, status = 409) {
  if (!condition) throw new ClientError(status,message);
}
// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
function workingCopy(project, revision, edits = {}, editorImports = false) {
  // end
  insist(project.template === 2,'仅支持 Vue 运行态工程。',422);
  insist(project.revision === revision,'草稿版本已变化，请重新读取工程。');
  insist(edits && typeof edits === 'object' && !Array.isArray(edits),'编辑内容无效。',400);
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  // The editor can import images and GLBs before saving. Their bytes become
  // read-only inputs to the engine, never an additional patch permission.
  const base = {...project.files};
  const files = {...base};
  for (const [path,value] of Object.entries(edits)) {
    const asset = editorImports && validSourcePath(path) && assetType(path);
    insist((asset || newApplicationFile(path)) && (value === null || typeof value === 'string'),
      editorImports ? '编辑内容包含不可修改的文件。' : '只允许修改业务源码。',422);
    if (asset) {
      if (value === null) delete base[path];
      else base[path] = value;
    }
    if (value === null) delete files[path];
    else files[path] = value;
  }
  return validateRunFiles(files,base);
  // end
}

function changesBetween(base, files) {
  const changes = {};
  for (const path of new Set([...Object.keys(base),...Object.keys(files)])) {
    if (base[path] !== files[path]) changes[path] = files[path] ?? null;
  }
  return changes;
}

// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
// Compare complete validated trees. Never put a client-supplied change list,
// file contents or an earlier round's context into the continuation notice.
function sourceContext(before, after) {
  const paths = Object.keys(changesBetween(before,after)).sort();
  if (!paths.length) return '本轮源码与上一轮最后保存的工作稿一致。';
  const lines = ['相对上轮工作稿，编辑区有 '+paths.length+' 个文件发生变化。以本轮工作目录为准。'];
  let remaining = 1500;
  for (const path of paths) {
    const kind = !Object.hasOwn(after,path) ? '删除' : Object.hasOwn(before,path) ? '修改' : '新增';
    const entry = kind+' '+path;
    remaining -= Buffer.byteLength(entry)+1;
    if (remaining<0) {
      lines.push('其余变化未列出。');
      break;
    }
    lines.push(entry);
  }
  return lines.join('\n');
}

async function syncEditor(store,current,project,revision,editor,priorFiles) {
  insist(editor && typeof editor==='object' && !Array.isArray(editor) &&
    Object.keys(editor).length===2 && Object.hasOwn(editor,'edits') &&
    typeof editor.digest==='string' && /^[a-f0-9]{64}$/.test(editor.digest),'编辑区快照无效。',400);
  const files = workingCopy(project,revision,editor.edits,true);
  const version = digest(ordered(files));
  insist(version===editor.digest,'编辑区与服务器草稿不一致，请核对当前工程。');
  // The old immutable files remain accessible in history. Future changes
  // and review conflicts are relative to the newly synchronized editor.
  const patch = {base:version,revision:version,draftRevision:revision,bindingPlan:undefined,
    sourceContext:sourceContext(priorFiles,files)};
  if (version!==current.revision) {
    await store.snapshot(files);
    Object.assign(patch,pendingChecks(version),{compiledDocument:undefined,runnableDocument:undefined});
  }
  return patch;
}
// end

// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
function describe(head,after = 0,mode,sessionSupport) {
  // end
  const {runId,attempt,engine,state,execution,seq,createdAt,updatedAt,reason,draftRevision,base,revision,
    build,runtime,verification,events,ledger,compiledDocument,runnableDocument} = head;
  insist(Number.isSafeInteger(after) && after >= 0 && after <= seq,'事件位置无效。',400);
  return {runId,attempt,engine,state,execution,seq,createdAt,updatedAt,reason,draftRevision,base,revision,
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    ...(Array.isArray(head.activity) && {activity:head.activity,activityAsOf:Date.now()}),
    // end
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    ...(mode === 'provider' && engine === 'workbuddy' && head.engineBinding?.model &&
      {modelName:head.engineBinding.model,...(state === 'completed' && {
        ...(head.reply && {reply:head.reply}),
        ...(head.clarification && {clarification:head.clarification}),
        ...(head.bindingPlan?.length && {bindingPlan:head.bindingPlan}),
      })}),
    // end
    changed:base !== revision,build,runtime,verification,usage:totalUsage(ledger),
    // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
    // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
    ...runOutcome(head,mode,sessionSupport),
    // end
    // end
    lastCompiled:compiledDocument?.revision ?? null,lastRunnable:runnableDocument?.revision ?? null,
    reset:after < events[0].seq - 1,events:events.filter(event => event.seq > after)};
}

async function loadHead(store) {
  const head = await store.read();
  insist(head,'找不到开发任务。',404);
  if (head.state === 'running' && !(await store.alive())) {
    // The owner can finish between the two reads. Never replace its final state.
    const latest = await store.read();
    if (latest.seq !== head.seq) return latest;
    return {...head,state:'interrupted',reason:'owner-exited',
      execution:head.execution === 'running' ? 'interrupted' : head.execution};
  }
  return head;
}
function checkAttempt(head,attempt) {
  insist(head.attempt === requireId(attempt),'任务已进入下一轮，请刷新后重试。');
}
export function createRunCore({engines,preview,limits = {},onError = error => console.error(error)}) {
  const engineFor = engineRegistry(engines);
  if (typeof preview !== 'function') throw new TypeError('需要提供预览构建器。');
  // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
  const policy = runPolicy(limits);
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  // Only an installed engine can identify its obsolete persisted defaults.
  // Use the same effective limits for status, dispatch and reconciliation.
  const limitsFor = head => {
    const engine = head && engines[head.engine];
    return taskLimits(typeof engine?.savedLimits === 'function' ? engine.savedLimits(head) : head?.limits,policy);
  };
  // end
  const reserve = admission(policy.concurrency);
  // end
  const active = new Map();
  function project(scope) {
    const storage = runId => runStore(scope,runId);
    // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
    const sessionSupport = head => {
      const engine = engines[head.engine];
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
      if (engine?.forRun) return engine.supportsSessions === true;
      // end
      return typeof engine?.resume === 'function' &&
        (scope.runMode === 'simulation' || typeof engine.hasSession === 'function');
    };
    // end
    // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
    const status = async (runId,after) => {
      const store = storage(runId);
      const head = await loadHead(store);
      // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      const result = describe({...head,limits:limitsFor(head)},after,scope.runMode,sessionSupport(head));
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      const live = active.get(store.root);
      if (head.state==='running' && live?.attempt===head.attempt)
        result.activity = live.activity.list(head);
      // end
      // end
      // The atomic head can be visible before its final fsync, lock and slot
      // release. Do not offer a follow-up while that invocation is closing.
      // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
      // Another service instance may own the final write or a settlement.
      // A terminal record remains readable while those controls are fenced.
      if (head.state !== 'running' &&
          (active.get(store.root)?.attempt === head.attempt || await store.alive()))
        return {...result,state:'running',settling:true,
          controls:{...result.controls,canContinue:false,canResume:false}};
      // end
      // end
      return result;
    };
    // end

    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
    async function launch(store,runId,prepare) {
      // end
      // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
      const attempt = newId();
      const release = reserve();
      let owner,transferred = false;
      const finish = async () => {
        try { await owner?.release(); }
        finally { release(); }
      };
      try {
        owner = await store.claim(attempt);
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        const {previous,patch,selection} = await prepare(await store.read());
        if (previous?.reply) patch.reply = undefined;
        if (previous?.clarification) patch.clarification = undefined;
        // end
        // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
        let engine = engineFor(patch.engine);
        let guard = scope.guard;
        // end
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        const limits = limitsFor(previous);
        // end
        // end
        // modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
        const execution = previous?.execution === 'completed' && !patch.prompt ? 'completed' : 'running';
        // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
        if (execution === 'running' || previous?.unsettledAttempt || previous?.cleanupUnconfirmed)
          requireDispatch(previous,limits);
        // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
        // Resolve the caller's account under the task lock before publishing
        // a dispatch. Reading, stopping and local rebuilds never acquire it.
        if (engine.forRun && execution === 'running') {
          const revision = patch.revision ?? previous.revision;
          // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
          const prepared = await engine.forRun({scope,runId,previous,limits,selection,
            draftRevision:patch.draftRevision ?? previous?.draftRevision,
            // end
            files:await store.sources(revision),prompt:patch.prompt ?? previous.prompt});
          engine = prepared.engine;
          patch.engineBinding = prepared.binding;
          guard = prepared.guard ?? guard;
        }
        // end
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        const activity = createRunActivity();
        const initial = await store.commit(previous,{...patch,activity:[],attempt,state:'running',execution,reason:null,limits},
          !previous ? 'started' : patch.prompt ? 'followup' : 'resumed');
        // end
        // end
        // end
        const controller = new AbortController();
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        active.set(store.root,{controller,attempt,activity});
        // end
        // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
        // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        const work = () => runAttempt({store,initial,engine,preview,controller,limits,guard,activity,
          // end
          // end
          // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
          simulation:scope.runMode === 'simulation',provider:scope.runMode === 'provider'});
        // end
        // end
        const execute = async () => {
          try {
            if (scope.duringWork) await scope.duringWork(work);
            else await work();
          } finally {
            // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
            try { await finish(); }
            finally {
              if (active.get(store.root)?.attempt === attempt) active.delete(store.root);
            }
            // end
          }
        };
        transferred = true;
        void execute().catch(onError);
        // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
        return describe(initial,0,scope.runMode);
        // end
      } finally {
        // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
        if (!transferred) await finish();
        // end
      }
    }

    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    async function start({runId,engine,prompt,revision,edits = {},selection}) {
      // end
      const store = storage(runId);
      engineFor(engine);
      insist(typeof prompt === 'string' && prompt.trim(),'请输入开发需求。',400);
      insist(edits && typeof edits === 'object' && !Array.isArray(edits),'编辑内容无效。',400);
      // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
      // Retain the old digest for existing tabs. A different signed model
      // must never be mistaken for a duplicate of the original dispatch.
      insist(selection === undefined || (selection && typeof selection === 'object' && !Array.isArray(selection)),
        '开发模型选择无效。',400);
      const signature = digest([engine,prompt,revision,ordered(edits),
        ...(selection === undefined ? [] : [ordered(selection)])]);
      // end
      const existing = await store.read();
      if (existing) {
        insist(existing.signature === signature,'此执行编号已用于其他请求。');
        return status(runId);
      }
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
      return launch(store,runId,async current => {
        // end
        insist(!current,'此执行编号已存在，请查询进度。');
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        const files = workingCopy(await scope.readProject(),revision,edits,scope.runMode === 'provider');
        const base = await store.snapshot(files);
        return {selection,patch:{engine,prompt,signature,draftRevision:revision,base,revision:base,
          // end
          // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
          sessionId:null,ledger:{},createdAt:Date.now(),...pendingChecks(base),
          ...(scope.runMode==='provider' && engine==='workbuddy' && selection ? {} :
            {build:{revision:base,status:'idle',issues:[]}})}};
          // end
      });
    }

    // modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
    // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    async function continueRun({runId,attempt,revision,sourceRevision,prompt,selection,editor},followup) {
    // end
      // end
      const store = storage(runId);
      const head = await loadHead(store);
      checkAttempt(head,attempt);
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      const studio = followup && scope.runMode==='provider' && head.engine==='workbuddy' &&
        head.engineBinding?.modelSelected===true;
      const syncing = editor!==undefined;
      if (syncing) {
        insist(studio && selection && head.sessionId,'无法确认原工作台会话。');
        insist(sourceRevision===head.revision,'工作稿版本已变化，请重新查看。');
      }
      // end
      const interrupted = recoverable(head.state);
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      const limits = limitsFor(head);
      // end
      const {controls} = runOutcome({...head,limits},scope.runMode,sessionSupport(head));
      if (followup) {
        insist(typeof prompt === 'string' && prompt.trim(),'请输入后续要求。',400);
        if (interrupted || sourceRevision !== undefined)
          insist(sourceRevision === head.revision,'工作稿版本已变化，请重新查看。');
        requireDispatch(head,limits);
        insist(controls.canContinue,'当前任务不能续接，请先核实会话和工作稿。');
        if (interrupted) {
          const previousPrompt = head.lastPromptDigest ?? digest(head.prompt.trim());
          insist(digest(prompt.trim()) !== previousPrompt,'请明确输入新的续改要求。');
        }
      } else {
        insist(interrupted,'当前任务不需要恢复。');
        if (scope.runMode === 'provider' && !controls.canResume) {
          requireDispatch(head,limits);
          throw new ClientError(409,'已派发的任务需要新的续改要求，请先核对工作稿。');
        }
      }
      // end
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
      return launch(store,runId,async current => {
        // end
        checkAttempt(current,attempt);
        insist(current.seq === head.seq,'任务状态已更新。');
        // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
        // Resume can rebuild a pending preview without another engine call.
        // launch enforces the original limits before committing a new attempt.
        // end
        const project = await scope.readProject();
        // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
        insist((syncing || current.draftRevision===revision) && project.revision===revision,
          '草稿已变化，请先比对工作稿。');
        // end
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        const baseFiles = scope.runMode === 'provider' ? await store.sources(current.base) : project.files;
        // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
        const priorFiles = validateRunFiles(await store.sources(current.revision),baseFiles);
        const continuity = {};
        if (studio) {
          continuity.sourceContext = sourceContext(priorFiles,priorFiles);
          if (current.build.status==='idle') Object.assign(continuity,pendingChecks(current.revision));
          if (syncing) Object.assign(continuity,await syncEditor(store,current,project,revision,editor,priorFiles));
        }
        // end
        // end
        // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
        const previous = syncing ? {...current,bindingPlan:undefined} : current;
        return {previous,selection,patch:{engine:current.engine,...continuity,
          // end
          ...(followup ? {prompt,sessionOnly:interrupted || (studio && !!current.sessionId),
            lastPromptDigest:current.lastPromptDigest ?? digest(current.prompt.trim())} : {})}};
        // end
        // end
      });
    }
    const resume = input => continueRun(input,false);
    const followup = input => continueRun(input,true);
    // end

    async function stop({runId,attempt}) {
      const store = storage(runId);
      const head = await loadHead(store);
      checkAttempt(head,attempt);
      if (head.state === 'running') {
        await store.stop(attempt);
        const live = active.get(store.root);
        if (live?.attempt === attempt) live.controller.abort('stopped');
      }
      return status(runId);
    }

    async function artifact(runId,view,version) {
      const store = storage(runId);
      const head = await loadHead(store);
      if (view === 'preview' || view === 'compiled') {
        const document = view === 'preview' ? head.runnableDocument : head.compiledDocument;
        insist(document,'此任务还没有相应的预览。',404);
        insist(!version || version === document.revision,'预览版本已变化。');
        return {revision:document.revision,html:await store.get(document.key),compilerVersion:document.compilerVersion};
      }
      insist(view === 'files','未知的成果类型。',400);
      const revision = version || head.revision;
      insist(revision === head.revision || revision === head.runnableDocument?.revision ||
        revision === head.base || revision === head.compiledDocument?.revision ||
        head.events.some(event => event.revision === revision),'找不到对应的工作稿。',404);
      const files = await store.sources(revision);
      return {revision,files,changes:changesBetween(await store.sources(head.base),files)};
    }

    // Hand back a proposed diff only. A second editor can move independently
    // while a run is in progress, including uncommitted text or file deletions.
    async function review({runId,sourceRevision,revision,edits}) {
      insist(typeof sourceRevision === 'string' && sourceRevision,'请选择工作稿版本。',400);
      const store = storage(runId);
      const result = await artifact(runId,'files',sourceRevision);
      const base = await store.sources((await loadHead(store)).base);
      // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
      const editor = workingCopy(await scope.readProject(),revision,edits,scope.runMode === 'provider');
      const conflicts = [], changes = {};
      if (scope.runMode === 'provider') {
        for (const path of Object.keys(base))
          if (assetType(path) && editor[path] !== base[path]) conflicts.push(path);
      }
      // end
      for (const [path,value] of Object.entries(result.changes)) {
        if (editor[path] === result.files[path]) continue;
        if (editor[path] !== base[path]) conflicts.push(path);
        else changes[path] = value;
      }
      if (!conflicts.length) workingCopy({template:2,revision,files:editor},revision,changes);
      return {revision,sourceRevision,conflicts,changes:conflicts.length ? {} : changes};
    }
    // modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
    // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
    async function reconcile({runId,attempt,receipts,confirmedNoRequest}) {
      const store = storage(runId);
      const head = await loadHead(store);
      checkAttempt(head,attempt);
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      const limits = limitsFor(head);
      // end
      insist(head.state !== 'running' && (head.unsettledAttempt === attempt || incompleteUsage(head.ledger,limits)),
        '本轮无待核实用量。');
      const owner = await store.claim(newId());
      try {
        insist((await store.read()).seq === head.seq,'任务状态已更新。');
        // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
        if (confirmedNoRequest === true)
          insist(!(await store.hasConflict(attempt)),'本轮曾收到冲突回执，不能按零请求核账。');
        let ledger;
        try {
          ledger = reconciledLedger(head,receipts,limits,confirmedNoRequest);
        } catch (error) {
          if (error instanceof ReceiptConflict && head.unsettledAttempt === attempt &&
              Object.keys(head.ledger).length === head.requestsAtDispatch && !head.receiptKeys?.length)
            await store.flagConflict(attempt);
          throw error;
        }
        const completed = head.reason === 'usage-unknown' && head.execution === 'completed' &&
          !incompleteUsage(ledger,limits);
        // end
        // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
        return describe(await store.commit(head,{ledger,limits,unsettledAttempt:null,
          // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
          confirmedNoRequest:head.unsettledAttempt ? confirmedNoRequest === true : !!head.confirmedNoRequest,
          // end
          ...(completed && {state:'completed',reason:null})},confirmedNoRequest ? 'no-request' : 'reconciled'),
          0,scope.runMode,sessionSupport(head));
        // end
      } finally { await owner.release(); }
    }
    // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
    // Only an injected service-side supervisor may attest to process cleanup.
    // A billing receipt or a browser request cannot make this assertion.
    async function confirmCleanup({runId,attempt}) {
      const store = storage(runId);
      const head = await loadHead(store);
      checkAttempt(head,attempt);
      insist(head.state !== 'running' && head.cleanupUnconfirmed,'本轮没有待核实的进程。');
      const owner = await store.claim(newId());
      try {
        insist((await store.read()).seq === head.seq,'任务状态已更新。');
        insist(await scope.confirmRunCleanup?.({runId,attempt}) === true,'未确认本轮进程已退出。');
        // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
        const limits = limitsFor(head);
        // end
        return describe(await store.commit(head,{cleanupUnconfirmed:false,limits},'cleanup-confirmed'),
          0,scope.runMode,sessionSupport(head));
      } finally { await owner.release(); }
    }
    return {start,resume,followup,status,stop,artifact,review,reconcile,confirmCleanup};
    // end
    // end
    // end
  }
  return {project};
}
// end
