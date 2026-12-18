// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
import {computed,onBeforeUnmount,reactive,ref,shallowRef,watch} from 'vue';
import {assetType,newApplicationFile,validSourcePath} from '../../../dev/ai-client/src/project-assets.mjs';
import {sourceDigest} from './v2-studio-digest.js';
import {assertUnchanged} from './v2-studio-review.js';
import {elementRange} from './element-locations.js';
import {loginPagePath,loginPageSource} from '../../../dev/ai-client/src/login-page.mjs';
import {previewLoginPage} from './login-page.js';
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
import {activityForTurn} from './studio-run-activity.js';
// end

const runIdPattern = /^[a-f0-9]{32}$/;
const newRunId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
  byte => byte.toString(16).padStart(2,'0')).join('');
const byteLength = text => new TextEncoder().encode(text).length;
const reasonText = {
  'usage-unknown':'用量待核实，暂不能继续开发。核实后请刷新状态。',
  cleanup:'任务进程退出状态待确认，请稍后刷新状态。',
  attempts:'任务已达到执行轮数上限。',budget:'任务已达到用量限制。',
  login:'请在模型选择器中重新连接 WorkBuddy。',model:'当前账号无法使用此模型，请重新选择。',
  credits:'个人 WorkBuddy 积分不足，请核实余额。',selection:'账号或模型已变化，请在模型选择器中核对。',
  session:'无法确认原会话，未重复发送。',busy:'个人 WorkBuddy 正在处理其他任务。',
  storage:'工作稿保存异常，请先核对已记录的版本。',usage:'用量回执未核实，请先刷新状态。',
  'output-limit':'本轮输出已达到上限。',duration:'本轮已到时限。',idle:'长时间无进展，已暂停。',
  engine:'WorkBuddy 执行中断，请核对用量和工作稿。',timeout:'执行超时，请核对工作稿。',
  tool:'工具操作未通过，请核对工作稿。','owner-exited':'服务中断，已保留最近一次工作稿。',
};
export function studioReceipt(run) {
  const running = run.state === 'running';
  const status = run.settling ? '正在收尾' : running ? run.execution === 'running' ?
    '开发中' : '正在检查预览' : ({completed:'本轮结束',failed:'执行中断',paused:'已暂停',
      interrupted:'服务已中断',stopped:'已停止'})[run.state] || '待核对';
  const meter = run.billing?.status === 'settled' ? '用量已核实' : '用量待核实';
  const total = run.usage?.credits;
  const stop = run.billing?.stopAtCredits;
  const issue = run.reason === 'budget' && stop != null && total != null && total >= stop ?
    '已到积分预停线。' : reasonText[run.reason] || reasonText[run.controls?.blocked] || '';
  const delivery = !run.changed ? '' : run.lastRunnable === run.revision ? '可运行' :
    run.lastCompiled === run.revision ? '已编译' : run.build?.status === 'failed' ? '编译未通过' : '已有源码';
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  const activity = activityForTurn(run);
  const clockOffset = Number.isSafeInteger(run.activityAsOf) ? run.activityAsOf-Date.now() : 0;
  return {id:run.runId,attempt:run.attempt,modelName:run.modelName,status,meter,credits:total,
    ...(activity.length && {activity,...(running && {clockOffset})}),
    issue,delivery,revision:run.revision,seq:run.seq};
  // end
}

function editorInput(state) {
  if (!state) throw Error('编辑区尚未就绪。');
  const {current,base,revision} = state;
  const edits = {};
  for (const path of new Set([...Object.keys(current.files),...Object.keys(base.files)])) {
    if (current.files[path] === base.files[path]) continue;
    if (!newApplicationFile(path) && !(validSourcePath(path) && assetType(path)))
      throw Error('请先保存登录页或宿主文件的更改。');
    edits[path] = current.files[path] ?? null;
  }
  return {edits,revision};
}

// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
function fileDigest(files) {
  return sourceDigest(Object.fromEntries(Object.keys(files).sort().map(path=>[path,files[path]])));
}

function matchesCopy(copy,run) {
  return !!copy && copy.attempt===run.attempt && copy.revision===run.revision &&
    typeof copy.digest==='string' && /^[a-f0-9]{64}$/.test(copy.digest);
}

function scopedPrompt({goal,file,selection,instance,label,modelPath,part,memory,history,source,login,feedback}) {
// end
  const lines = [goal,'【工作台上下文】\n用户仅提问、讨论或要求方案时只答复，不要修改任何文件。'];
  if (selection) {
    const target = {file,selection,label};
    if (instance) {
      const {instanceIndex,instanceCount,identity,instanceLabel,regionElementId} = instance;
      target.instance = {instanceIndex,instanceCount,identity,instanceLabel,regionElementId};
    }
    const range = elementRange(file,source,instance?.regionElementId || selection);
    if (range) {
      target.range = range;
      target.fragment = source.slice(range.start,Math.min(range.end,range.start + 1600));
    }
    lines.push('点选改稿仅限所选区域，保留其它组件、数据范围及交互。请先核对当前文件，再按以下定位修改。',
      JSON.stringify(target));
  }
  if (login) {
    // The authenticated host is always read-only in the worker. Limit
    // proposed appearance changes to the existing static login compiler.
    lines.push('只处理运行登录页外观。不要直接写入任何文件或修改业务页面。需要改稿时，请在答复中给出一个完整的 vue 代码块。仅允许静态 template 和普通 CSS style，保留唯一的 KfLoginForm，不加脚本、事件、动态指令和外部资源。当前登录页如下。\n'+login);
  }
  if (modelPath) lines.push('选用的工程三维模型 '+modelPath);
  if (part) lines.push('选中的场景部件 '+JSON.stringify(part));
  const add = entry => {
    if (byteLength([...lines,entry].join('\n\n')) <= 64000) lines.push(entry);
  };
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  if (!login && feedback) add(feedback);
  // end
  if (memory) {
    for (const [name,rows] of [['工程要求',memory.requirements],['待办',memory.todos],
      ['工程变量和数据绑定',memory.bindings],['工程页面',memory.pages]]) {
      if (rows?.length) add(name+'\n'+rows.join('\n'));
    }
  }
  if (history?.length) add('同一话题的历史对话，仅作背景，以当前要求和当前源码为准。\n'+JSON.stringify(history));
  const text = lines.join('\n\n');
  if (byteLength(text)>64000) throw Error('本次要求与选区信息超过 64 KB，请精简内容后发送。');
  return text;
}

function resultText(run,receipt) {
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  if (run.state === 'running') return receipt.activity?.length ? '' : '正在获取本轮执行进度…';
  // end
  if (run.clarification) return run.clarification.title || run.clarification.key;
  if (run.bindingPlan?.length && !run.changed && !run.reply) return '已准备工程变量绑定，请核对后应用。';
  if (run.state === 'completed' && run.reply?.trim()) return run.reply.trim();
  if (!run.changed) return '本轮未修改工程文件。';
  return run.lastCompiled===run.revision ? '工作稿已编译，可以查看预览。' : '已保留工作稿，可查看文件改动。';
}

// One history entry per submitted instruction. The task index holds only
// references. A lost POST response may trigger a read, never a second POST.
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
export function useStudioRunChat({options,api,snapshot,storageKey,conversation,modelChoice,verifyBindings,buildFeedback,
// end
    memory,visible,display,compare,apply,notify,blocking,otherBusy}) {
  const {turns,ready} = conversation;
  const selected = ref(''),recent = ref([]),warning = ref(''),notice = ref('');
  const current = shallowRef(null),review = shallowRef(null),sending = ref(false),loading = ref(false);
  const uncertain = ref(false);
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  const disconnected = ref(false);
  // end
  const chosen = computed(() => modelChoice.selection.value?.provider === 'workbuddy');
  const active = computed(() => current.value?.state==='running');
  const locked = computed(() => active.value || sending.value || loading.value || uncertain.value);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  const reference = computed(() => recent.value.find(item=>item.id===selected.value));
  const synchronized = computed(() => !!current.value &&
    matchesCopy(reference.value?.copy,current.value));
  const applied = computed(() => synchronized.value && !!(current.value.changed || current.value.bindingPlan?.length));
  // end
  const target = computed(() => {
    const run = current.value;
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    if (!run || synchronized.value) return null;
    // end
    return [run.lastRunnable,run.lastCompiled].includes(run.revision) ? run.revision : run.lastRunnable || run.lastCompiled;
  });
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  const fallback = computed(() => !synchronized.value && current.value?.lastRunnable && current.value.lastRunnable !== target.value ?
    current.value.lastRunnable : null);
  const focused = computed(() => selected.value && turns.value.findLast(turn =>
    turn.role==='assistant' && turn.developmentRun?.id===selected.value &&
    (!current.value || turn.developmentRun.attempt===current.value.attempt)));
  const loginTask = computed(() => !!(focused.value ? focused.value.developmentRun.login : reference.value?.login));
  // end
  const topic = () => turns.value.at(-1)?.topicId || 'initial';
  const post = data => api('/runs','POST',{...data,mode:'provider'});
  const get = (id,params={}) => api('/runs?'+new URLSearchParams({runId:id,...params}),'GET');
  let epoch = 0, timer, disposed = false, previewSeq = 0, shown, tracking, trackingRound, explicitSelection = false;
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  function persist() {
    try { localStorage.setItem(storageKey,JSON.stringify({topic:topic(),selected:selected.value,history:recent.value})); }
    catch { /* The conversation remains available even without localStorage. */ }
  }
  function rememberEditor(digest,bindingDigest) {
    const {attempt,revision} = current.value;
    reference.value.copy = {attempt,revision,digest,...(bindingDigest && {bindingDigest})};
    review.value = null;
    previewSeq++;
    shown = null;
    display(null);
    persist();
  }
  async function saved(files,bindings) {
    if (!synchronized.value) return;
    const copy = reference.value.copy,run = current.value;
    const digest = await fileDigest(files);
    if (run.base!==run.revision && digest===run.base && copy.digest!==digest) return;
    const bindingDigest = copy.bindingDigest && bindings && await sourceDigest(bindings);
    if (!disposed && reference.value?.copy===copy) {
      copy.digest = digest;
      if (bindingDigest) copy.bindingDigest = bindingDigest;
      persist();
    }
  }
  function undone(turn) {
    if (synchronized.value && turn?.developmentRun?.id===selected.value) {
      delete reference.value.copy;
      reset();
    }
  }
  // end
  function reset(id = '') {
    epoch++;
    clearTimeout(timer);
    tracking = trackingRound = undefined;
    explicitSelection = false;
    selected.value = id;
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    disconnected.value = false;
    // end
    current.value = review.value = shown = null;
    uncertain.value = loading.value = false;
    warning.value = notice.value = '';
    display(null);
    persist();
  }
  async function preview(revision = target.value,explicit = true) {
    const run = current.value;
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    if (!revision || !run || loginTask.value || synchronized.value || (!explicit && (shown===revision || !visible() || !chosen.value || !sameModel.value ||
        (active.value && run.revision!==revision)))) return;
    // end
    const request = ++previewSeq,stamp = epoch;
    shown = revision;
    try {
      const view = run.lastRunnable===revision ? 'preview' : 'compiled';
      const doc = await get(run.runId,{view,revision});
      if (stamp!==epoch || request!==previewSeq || disposed || !visible() ||
          ![target.value,fallback.value].includes(revision) || (!explicit && !chosen.value)) return;
      if (doc.revision!==revision || !doc.html) throw Error('预览版本不匹配，请刷新状态。');
      display({...doc,explicit,verified:view==='preview'});
    } catch (error) {
      if (stamp!==epoch || request!==previewSeq || disposed) return;
      if (error.status===409 && current.value===run && !loading.value) {
        // The compiler can move to a newer revision between polling and
        // retrieving the document. Refresh once and never replay a mutation.
        await refresh();
        if (target.value!==revision) return;
      }
      shown = null;
      warning.value = error.message;
    }
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  function receive(run,verifiedCopy) {
  // end
    if (disposed || run?.runId!==selected.value || run.engine!=='workbuddy' || !run.attempt)
      throw Error('工作稿与当前任务不符，请刷新状态。');
    const previous = current.value;
    if (previous && run.seq < previous.seq) return;
    if (tracking && run.attempt===tracking.prior) {
      warning.value = '尚未确认新要求是否送达，请刷新状态。未重复发送。';
      return;
    }
    if (previous?.attempt!==run.attempt || previous?.revision!==run.revision) review.value = null;
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    disconnected.value = false;
    current.value = run;
    // end
    uncertain.value = false;
    warning.value = '';
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    const item = {id:run.runId,engine:'workbuddy',time:run.createdAt,modelName:run.modelName,
      topic:tracking ? topic() : focused.value?.topicId || reference.value?.topic || topic(),
      login:tracking?.login ?? loginTask.value};
    // A read-only follow-up also has a known editor base. A new attempt
    // never inherits the previous attempt's applied flag.
    if (!item.login) {
      const copy = verifiedCopy || (previous && reference.value?.copy);
      if (matchesCopy(copy,run)) item.copy = copy;
      if (tracking?.editorBase && run.base===run.revision && !run.bindingPlan?.length)
        item.copy = {attempt:run.attempt,revision:run.revision,digest:run.revision};
      if (run.bindingPlan?.length && !run.changed && previous?.state==='running') delete item.copy;
    }
    // end
    recent.value = [item,...recent.value.filter(other => other.id!==item.id)].slice(0,20);
    persist();
    if (tracking) {
      const {round,userText,accepted,modelName,login} = tracking;
      tracking = undefined;
      const created = new Date().toISOString();
      turns.value.push({...round.meta,...round.userMeta,role:'user',text:userText},
        {...round.meta,role:'assistant',text:'',status:'active',created,steps:[],
          developmentRun:{id:run.runId,attempt:run.attempt,modelName}});
      accepted();
      const turn = focused.value;
      turn.developmentRun = {...studioReceipt(run),modelName:run.modelName || modelName,login};
      round.snapshot(turn);
      trackingRound = {round,attempt:run.attempt};
    }
    const turn = focused.value;
    if (turn && turn.developmentRun?.attempt===run.attempt) {
      const receipt = studioReceipt(run);
      receipt.modelName ||= turn.developmentRun.modelName;
      if (turn.developmentRun.login) receipt.login = true;
      turn.developmentRun = receipt;
      if (turn.status==='active' || turn.restoreDevelopment || trackingRound?.attempt===run.attempt) {
        turn.text = resultText(run,receipt);
        turn.status = active.value ? 'active' : run.state==='completed' ? 'completed' : 'interrupted';
        if (!active.value) {
          if (run.state==='completed' && run.clarification && run.controls?.canContinue) {
            turn.status = 'waiting';
            turn.clarification = {...run.clarification,revision:run.draftRevision,developmentId:run.runId};
          }
          turn.completedAt = Date.now();
          delete turn.restoreDevelopment;
          if (trackingRound?.attempt===run.attempt) trackingRound.round.snapshot(turn);
          else conversation.finishDevelopment(turn);
          trackingRound = undefined;
        }
      }
    }
    void preview(target.value,false);
    clearTimeout(timer);
    if (active.value) timer = setTimeout(refresh,700);
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  async function refresh(matchLast = false) {
  // end
    if (!selected.value || loading.value || disposed) return;
    const stamp = epoch;
    clearTimeout(timer);
    loading.value = true;
    try {
      const row = await get(selected.value,{after:String(current.value?.seq || 0)});
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      if (disposed || stamp!==epoch) return;
      let verifiedCopy;
      if (!current.value && !tracking) {
        const last = turns.value.at(-1);
        const sameTurn = last?.role==='assistant' && last.developmentRun?.id===row.runId &&
          last.developmentRun.attempt===row.attempt && last.developmentRun.revision===row.revision &&
          last.developmentRun.modelName===row.modelName;
        const savedCopy = reference.value?.copy;
        const state = snapshot();
        if (state && row.state!=='running' && !loginTask.value && (sameTurn || matchesCopy(savedCopy,row))) {
          const digest = await fileDigest(state.current.files);
          const bindingDigest = row.bindingPlan?.length && await sourceDigest(JSON.parse(state.current.bindings));
          if (disposed || stamp!==epoch) return;
          assertUnchanged(state,snapshot());
          if (matchesCopy(savedCopy,row) && savedCopy.digest===digest &&
              (!bindingDigest || bindingDigest===savedCopy.bindingDigest)) verifiedCopy = savedCopy;
          else if (sameTurn && !bindingDigest && digest===row.revision)
            verifiedCopy = {attempt:row.attempt,revision:row.revision,digest};
        }
        // Older workbenches cleared selection on apply. Only reconnect
        // their final round when the editor proves it contains that copy.
        if (matchLast && (!sameTurn || !verifiedCopy)) { reset(); return; }
      }
      receive(row,verifiedCopy);
      // end
    } catch (error) {
      if (stamp!==epoch || disposed) return;
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      if (matchLast) { reset(); return; }
      // end
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      disconnected.value = !!error.networkFailure || error.status>=500;
      warning.value = disconnected.value && current.value?.activity?.length ? '' : error.message;
      if (disconnected.value) timer = setTimeout(refresh,2500);
      // end
    } finally { if (stamp===epoch) loading.value = false; }
  }
  async function select(id,explicit = true) {
    if (active.value || sending.value || (id && !runIdPattern.test(id))) return;
    reset(id);
    explicitSelection = explicit;
    if (id) await refresh();
  }
  if (options) {
    watch(() => sending.value || active.value,value => { blocking.value = value; },{flush:'sync'});
    watch(ready,loaded => {
      if (!loaded || disposed) return;
      let stored;
      try { stored = JSON.parse(localStorage.getItem(storageKey) || '{}'); } catch { /* Optional. */ }
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      const rows = Array.isArray(stored?.history) ? stored.history.map(item=>({
        id:item?.id,engine:item?.engine,time:item?.time,modelName:item?.modelName,topic:item?.topic,
        login:item?.login===true,...(item?.copy && {copy:{attempt:item.copy.attempt,
          revision:item.copy.revision,digest:item.copy.digest,bindingDigest:item.copy.bindingDigest}}),
      })) : [];
      for (const turn of [...turns.value].reverse()) {
        if (turn.role==='assistant' && turn.developmentRun) rows.push({id:turn.developmentRun.id,
          engine:'workbuddy',time:Date.parse(turn.created),modelName:turn.developmentRun.modelName,topic:turn.topicId,
          login:!!turn.developmentRun.login});
      }
      // end
      const seen = new Set();
      recent.value = rows.filter(item => {
        if (!runIdPattern.test(item?.id) || item.engine!=='workbuddy' || seen.has(item.id)) return false;
        seen.add(item.id);
        return true;
      }).slice(0,20);
      const last = turns.value.at(-1);
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      if (last?.role==='topic') return;
      const latest = last?.role==='assistant' && last.developmentRun;
      const restore = stored?.selected;
      const sameTopic = stored?.topic===topic();
      if (restore && (restore===latest?.id || (sameTopic && !latest) ||
          (!stored.topic && rows.some(item=>item.id===restore && item.topic===topic()) && !latest))) {
        void select(restore,false);
      } else if (sameTopic && restore==='') {
        // Explicitly starting from the editor survives a page refresh.
        return;
      } else if (latest?.id && runIdPattern.test(latest.id)) {
        if (stored && restore==='' && !stored.topic) {
          if (latest.login || !latest.modelName) return;
          selected.value = latest.id;
          void refresh(true);
        } else void select(latest.id,false);
      }
      // end
    });
    watch(() => modelChoice.selection.value?.id,() => {
      if (!chosen.value || !sameModel.value) { previewSeq++; shown = null; display(null); }
      else if (current.value) void preview(target.value,false);
    });
    watch(topic,() => { if (ready.value && !active.value && !sending.value) reset(); },{flush:'sync'});
  }
  onBeforeUnmount(() => { disposed = true; epoch++; clearTimeout(timer); });

  const sameModel = computed(() => !current.value?.modelName || current.value.modelName===modelChoice.current.value?.modelId);
  const continuing = computed(() => !!selected.value && sameModel.value &&
    (explicitSelection || !focused.value || focused.value===turns.value.at(-1)));
  const canSend = computed(() => !chosen.value || (!locked.value && (!continuing.value ||
    current.value?.controls?.canContinue===true)));
  function validSelection(selection) {
    const now = modelChoice.selection.value;
    if (!modelChoice.ready.value || selection?.provider!=='workbuddy' || selection.id!==now?.id ||
        selection.version!==now?.version || !modelChoice.current.value?.modelId)
      throw Error('当前 WorkBuddy 模型已变化，请重新选择。');
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    const meteredOnly = options?.credits===null && options?.stopAtCredits===null;
    if (options?.modelSelection!==true || !options.engines?.includes('workbuddy') ||
        (!meteredOnly && !(options.stopAtCredits>0 && options.stopAtCredits<=options.credits)))
      throw Error('当前服务未提供 WorkBuddy 模型选择，请刷新工程后再试。');
    // end
  }
  const budget = computed(() => {
    const limits = continuing.value && current.value?.controls?.limits;
    const credits = limits?.credits ?? options?.credits;
    const threshold = continuing.value && current.value?.billing?.stopAtCredits || options?.stopAtCredits;
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    if (credits==null && threshold==null)
      return '按实际用量计费，本任务未设积分上限。可随时停止，在途请求仍可能产生费用。';
    // end
    return '任务预算 '+credits+' 积分，累计 '+threshold+' 积分预停，在途请求仍可能产生费用。';
  });
  async function submit({selection,userText,round,accepted,context}) {
    if (disposed || otherBusy() || !canSend.value || !chosen.value) return false;
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    const prior = continuing.value && !!context.login===loginTask.value ? current.value : null;
    // end
    const stamp = epoch;
    const state = snapshot();
    const modelName = modelChoice.current.value?.modelId;
    sending.value = true;
    warning.value = notice.value = '';
    try {
      validSelection(selection);
      const {revision,edits} = editorInput(state);
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      const digest = await fileDigest(state.current.files);
      let editor;
      if (prior) {
        if (!context.login && synchronized.value) {
          if (prior.base!==prior.revision && digest===prior.base && reference.value.copy.digest!==digest)
            throw Error('编辑区已恢复为改稿前版本，请核对工作稿或从编辑区开始新任务。');
          editor = {edits,digest};
        } else {
          if (prior.draftRevision!==revision)
            throw Error('工程草稿已变化，请从当前编辑区开始新任务。原工作稿已保留。');
          if (digest!==prior.base && digest!==prior.revision)
            throw Error('编辑区有本任务以外的改动。请核对工作稿，或从当前编辑区开始新任务。');
        }
      }
      const targetDigest = !prior || editor ? digest : prior.revision;
      // end
      if (memory.enabled) {
        if (!await memory.refresh()) throw Error(memory.error.value || '未能读取工程记忆，请稍后重试。');
        round.applyCutoff(memory.cutoff.value);
      }
      const prompt = scopedPrompt({...context,login:context.login && loginPageSource(state.current.files),
        // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
        feedback:!context.login && buildFeedback?.(targetDigest===digest ? state.current.files : null,targetDigest),
        // end
        source:state.current.files[context.file],memory:memory.context(),
        history:prior || explicitSelection ? [] : round.history});
      if (disposed || stamp!==epoch) return false;
      validSelection(selection);
      assertUnchanged(state,snapshot());
      const runId = prior?.runId || newRunId();
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      const payload = {runId,revision,prompt,selection,...(prior ?
        {action:'followup',attempt:prior.attempt,sourceRevision:prior.revision,...(editor && {editor})} :
        {action:'start',engine:'workbuddy',edits})};
      // end
      const old = selected.value;
      selected.value = runId;
      persist();
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      tracking = {round,userText,accepted,modelName,login:!!context.login,prior:prior?.attempt,editorBase:!prior || !!editor};
      // end
      let result;
      try {
        result = await post(payload);
      } catch (error) {
        if (disposed || stamp!==epoch) return false;
        if (error.status>=400 && error.status<500) {
          selected.value = old;
          persist();
          tracking = undefined;
          throw error;
        }
        if (!prior) current.value = review.value = null;
        uncertain.value = true;
        warning.value = '发送回执未收到，请刷新状态。不会重复发送。';
        void refresh();
        return false;
      }
      if (disposed || stamp!==epoch) return false;
      if (!prior) {
        current.value = review.value = shown = null;
        display(null);
      }
      explicitSelection = false;
      receive(result);
      return true;
    } catch (error) {
      if (!disposed) notify(error.message);
      return false;
    } finally { sending.value = false; }
  }
  async function control(action) {
    const run = current.value;
    if (!run || sending.value || disposed || (action==='stop' ? !active.value :
        action!=='resume' || !run.controls?.canResume || otherBusy())) return;
    const payload = {runId:run.runId,attempt:run.attempt,action};
    const stamp = epoch;
    sending.value = true;
    clearTimeout(timer);
    try {
      if (action==='resume') {
        payload.revision = snapshot().revision;
        if (run.execution!=='completed') {
          const selection = modelChoice.selection.value;
          validSelection(selection);
          if (!sameModel.value) throw Error('请先选择本任务的原模型。');
          if (!await modelChoice.confirmExternal(selection,budget.value+'\n接回原任务。',{renew:true})) return;
          validSelection(selection);
          payload.selection = selection;
        }
      }
      if (disposed || stamp!==epoch) return;
      if (action==='resume') {
        const userText = run.execution==='completed' ? '补做预览' : '接回任务';
        tracking = {round:conversation.begin(userText,undefined,true),userText,accepted() {},
          // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
          login:loginTask.value,modelName:run.modelName,prior:run.attempt};
          // end
      }
      const result = await post(payload);
      if (disposed || stamp!==epoch) return;
      review.value = null;
      receive(result);
    } catch (error) {
      if (!disposed && stamp===epoch) {
        if (action==='resume' && tracking) {
          if (error.status>=400 && error.status<500) tracking = undefined;
          else uncertain.value = true;
        }
        warning.value = error.message;
        if (action==='stop' || uncertain.value) timer = setTimeout(refresh,1200);
      }
    } finally { sending.value = false; }
  }
  const loginSource = computed(() => {
    if (!focused.value?.developmentRun?.login || !current.value?.reply || current.value.changed) return '';
    const blocks = [...current.value.reply.matchAll(/^```(?:vue|html)?[ \t]*\n([\s\S]*?)^```[ \t]*$/gmi)];
    return blocks.length===1 ? blocks[0][1] : '';
  });
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  const canReview = computed(() => !applied.value && (loginTask.value ?
    !!loginSource.value : !!(current.value?.changed || current.value?.bindingPlan?.length)));
  // end
  async function check(action,sourceRevision = current.value?.revision) {
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    if (!sourceRevision || applied.value || locked.value || otherBusy() || disposed) return;
    // end
    const run = current.value,stamp = epoch;
    sending.value = true;
    warning.value = notice.value = '';
    try {
      const state = snapshot();
      const {revision,edits} = editorInput(state);
      const result = await post({action:'review',runId:run.runId,sourceRevision,revision,edits});
      if (disposed || stamp!==epoch || !visible()) return;
      assertUnchanged(state,snapshot());
      if (result.revision!==revision || result.sourceRevision!==sourceRevision) throw Error('工作稿已变化，请重新查看。');
      if (result.conflicts.length) throw Error('保留了手工修改，请先解决冲突。'+result.conflicts.join('、'));
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      const login = loginTask.value;
      // end
      const plan = !login && sourceRevision===run.revision ? run.bindingPlan : null;
      const base = JSON.parse(state.current.bindings);
      const bindings = plan?.length ? await verifyBindings(plan,revision,base) : base;
      if (disposed || stamp!==epoch || !visible()) return;
      assertUnchanged(state,snapshot());
      const bindingChange = JSON.stringify(bindings)!==state.current.bindings;
      const paths = Object.keys(result.changes);
      if (login) {
        if (!loginSource.value || paths.length || run.draftRevision!==state.revision)
          throw Error('登录页草稿已变化或未返回完整的静态模板。');
        const next = {...state.current.files,[loginPagePath]:loginSource.value};
        previewLoginPage(next);
        if (state.current.files[loginPagePath]!==loginSource.value) paths.push(loginPagePath);
      }
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      if (!paths.length && !bindingChange) {
        if (!login && sourceRevision===run.revision && focused.value) {
          const digest = await fileDigest(state.current.files);
          const bindingDigest = plan?.length && await sourceDigest(bindings);
          if (disposed || stamp!==epoch || !visible()) return;
          assertUnchanged(state,snapshot());
          if (digest===sourceRevision) rememberEditor(digest,bindingDigest);
        }
        review.value = null;
        notice.value = '编辑区已包含这些修改。';
        return;
      }
      // end
      const signature = JSON.stringify([result.changes,loginSource.value,bindings]);
      if (action==='inspect') {
        review.value = {paths,sourceRevision,state,signature,points:bindingChange ? plan.map(row=>row.alias) : []};
        return;
      }
      assertUnchanged(review.value?.state,state);
      if (review.value.signature!==signature || review.value.sourceRevision!==sourceRevision || otherBusy())
        throw Error('编辑区已变化，请重新查看差异。');
      const files = {...state.current.files};
      for (const [path,source] of Object.entries(result.changes)) {
        if (!newApplicationFile(path)) throw Error('工作稿包含受保护文件，未应用。');
        if (source===null) delete files[path];
        else files[path] = source;
      }
      if (login) files[loginPagePath] = loginSource.value;
      const turn = focused.value;
      const resultEdit = {files,paths,runId:turn?.roundId || run.runId,turn,login,bindings,bindingChange};
      if (action==='compare') compare(resultEdit);
      if (action==='apply') {
        if (turn?.status==='waiting' && turn===turns.value.at(-1))
          throw Error('请先回答或停止当前提问，再应用工作稿。');
        // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
        const digest = !login && sourceRevision===run.revision && turn && await fileDigest(files);
        const bindingDigest = plan?.length && await sourceDigest(bindings);
        if (disposed || stamp!==epoch || !visible()) return;
        assertUnchanged(state,snapshot());
        apply(resultEdit);
        if (digest) rememberEditor(digest,bindingDigest);
        else reset();
        // end
        notify('已应用到编辑区，尚未保存草稿。');
      }
    } catch (error) {
      warning.value = error.message;
      review.value = null;
    } finally { sending.value = false; }
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  return reactive({current,chosen,sameModel,continuing,canSend,budget,locked,active,selected,recent,canReview,applied,saved,undone,
  // end
    focused,review,warning,notice,loading,sending,uncertain,target,fallback,preview,select,refresh,submit,check,
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    control,disconnected,receipt:computed(() => current.value && studioReceipt(current.value))});
    // end
}
// end
