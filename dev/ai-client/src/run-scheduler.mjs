// modified by jinlong.feng at 2026-12-17 智能客户端开发执行核心重写
import {ClientError} from './project-store.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
import {budgetExceeded, cancellable, executeEngine, recordUsage, SessionUnavailable, totalUsage} from './run-engine.mjs';
// end
import {digest, ordered} from './run-store.mjs';
import {createRunWorkspace} from './run-workspace.mjs';
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
import {studioDispatchPrompt} from './run-feedback.mjs';
// end
// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
import {EngineProcessError} from './run-process.mjs';
import {incompleteUsage} from './run-budget.mjs';
import {metered} from './run-control.mjs';
// end

// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
// Allow the process supervisor's five-second kill deadline to elapse first.
// A missing cleanup acknowledgment fences this task even after a restart.
async function cleanupFailed(children) {
  if (!children.length) return false;
  let timer;
  try {
    const outcomes = await Promise.race([Promise.allSettled(children),
      new Promise(resolve => { timer = setTimeout(() => resolve(null),6500); })]);
    return !outcomes || outcomes.some(row => row.status === 'rejected' ||
      row.value === undefined || row.value === 'cleanup');
  } finally { clearTimeout(timer); }
}
// end

export function pendingChecks(revision) {
  return {
    build:{revision,status:'pending',issues:[]},
    runtime:{revision,status:'unchecked',errors:[]},
    verification:{revision,status:'unchecked'},
  };
}

// Keep a single compiler busy with the most recent complete tree. Publishing a
// checkpoint never waits for compilation, a browser or an engine's final reply.
function previewQueue({preview, timeoutMs, signal, publish}) {
  let pending, active, failure;
  async function render({revision,files}) {
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const timeout = setTimeout(cancel, timeoutMs);
    signal.addEventListener('abort',cancel,{once:true});
    try {
      return await cancellable(() => preview({revision,files,signal:controller.signal}),controller.signal);
    } catch {
      return {issues:[{message:controller.signal.aborted ? '预览超时。' : '预览执行失败。'}]};
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener('abort',cancel);
    }
  }
  async function pump() {
    while (pending && !signal.aborted) {
      const job = pending;
      pending = null;
      const result = await render(job);
      if (!signal.aborted) await publish(job.revision,result);
    }
  }
  return {
    schedule(revision,files) {
      pending = {revision,files};
      if (!active) {
        active = pump().catch(error => { failure = error; }).finally(() => {
          active = null;
          if (pending && !signal.aborted && !failure) this.schedule(pending.revision,pending.files);
        });
      }
    },
    async flush() {
      while (active) await active;
      if (failure) throw failure;
    },
  };
}

// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
// modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
export async function runAttempt({store,initial,engine,preview,controller,limits,guard,simulation,provider,activity}) {
  let committedFiles;
  // end
  // end
  let idleTimer,cleanupUnconfirmed = false;
  const children = [];
  const lifecycle = {
    track(completion) {
      if (!accepting || controller.signal.aborted) throw new ClientError(409,'当前执行已结束。');
      // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
      children.push(Promise.resolve(completion).catch(() => 'cleanup'));
      // end
    },
  };
  // end
  const {signal} = controller;
  let head = initial;
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  const studio = provider && initial.engine==='workbuddy' && initial.engineBinding?.modelSelected===true;
  // end
  let accepting = true;
  let tail = Promise.resolve();
  const serialize = work => {
    const result = tail.then(work);
    tail = result.catch(() => {});
    return result;
  };
  // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
  // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
  const update = async (patch,event,delta) => {
    if (activity) patch = activity.checkpoint(head,patch,event,delta);
    // end
    // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
    try {
      head = await store.commit(head,patch,event,visible => { head = visible; });
    } catch (error) {
      // Fence producers even if a transport ignores the callback rejection.
      // Serialized cleanup continues from the exact record readers observed.
      controller.abort('storage');
      throw error;
    }
    // end
    if (accepting && ['checkpoint','session','usage'].includes(event)) idleTimer?.refresh();
  };
  // end
  const fromEngine = work => {
    if (!accepting) return Promise.reject(new ClientError(409,'本轮执行已结束。'));
    return serialize(async () => {
      signal.throwIfAborted();
      return work();
    });
  };
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  const createQueue = (signal,timeoutMs) => previewQueue({
    preview,signal,timeoutMs,
    // end
    publish:(revision,result) => serialize(async () => {
      if (signal.aborted) return;
      const issues = result?.issues?.length ? result.issues :
        typeof result?.html === 'string' && result.html.trim() ? [] : [{message:'未生成预览。'}];
      const compiled = !issues.length;
      const errors = result?.errors || [];
      const mounted = compiled && result.mounted === true && !errors.length;
      const patch = {};
      if (compiled) {
        const document = {revision,key:await store.put(result.html),compilerVersion:result.compilerVersion};
        patch.compiledDocument = document;
        if (mounted) patch.runnableDocument = document;
      }
      // A slower earlier success is still a useful fallback. It cannot turn
      // the latest broken source into a green build.
      if (revision === head.revision) {
        patch.build = {revision,status:compiled ? 'compiled' : 'failed',issues,compilerVersion:result?.compilerVersion};
        patch.runtime = {revision,status:errors.length ? 'failed' : mounted ? 'passed' : 'unchecked',errors};
      }
      if (Object.keys(patch).length && !signal.aborted) await update(patch,'preview');
    }),
  });
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  const queue = createQueue(signal,limits.previewMs);
  async function checkpoint(files,recovering = false) {
    if (!recovering) signal.throwIfAborted();
    if (digest(ordered(files)) === head.revision) return head.revision;
    const revision = await store.snapshot(files);
    if (!recovering) signal.throwIfAborted();
    const checks = pendingChecks(revision);
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    if (!studio && revision === head.base) checks.build.status = 'idle';
    // end
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    await update({revision,...checks},'checkpoint',{before:committedFiles,after:files});
    committedFiles = files;
    // end
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    if (!recovering && checks.build.status==='pending') queue.schedule(revision,files);
    // end
    return revision;
  }
  // A cancelled engine cannot publish callbacks. Only the scheduler may
  // inspect its directory, after every registered writer confirmed exit.
  async function preserveAfterStop(workspace) {
    // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
    if (cleanupUnconfirmed || !['budget','duration','idle','stopped','usage-unknown','storage'].includes(signal.reason)) return;
    await queue.flush();
    if (children.length && signal.reason !== 'storage') {
      // end
      try {
        const files = await workspace.read();
        await checkpoint(files,true);
      } catch {
        await update({},'snapshot-rejected');
      }
    }
    // Keep the cancellation fence on the original queue. This one bounded
    // local build reads immutable sources only and has no engine access.
    if (head.build.status !== 'pending') return;
    const recovery = createQueue(new AbortController().signal,Math.min(5000,limits.previewMs));
    recovery.schedule(head.revision,await store.sources(head.revision));
    await recovery.flush();
  }
  // end

  let polling = false;
  const watch = setInterval(async () => {
    if (polling || signal.aborted) return;
    polling = true;
    // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
    try {
      if (await store.stopped(initial.attempt)) controller.abort('stopped');
    } catch { controller.abort('storage'); }
    try { if (!signal.aborted) await guard?.(); }
    catch { controller.abort('access'); }
    finally { polling = false; }
    // end
  },250);
  watch.unref();
  const timeout = limits.durationMs && setTimeout(() => controller.abort('duration'),limits.durationMs);
  // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
  async function checkDispatch() {
    try { if (guard) await cancellable(guard,signal); }
    catch { controller.abort('access'); }
    if (await store.stopped(initial.attempt)) controller.abort('stopped');
    signal.throwIfAborted();
  }
  // end
  let failure;
  async function develop(files) {
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    let reply;
    // end
    const workspace = await createRunWorkspace(store.workspace(initial.attempt),files);
    // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
    const previousRequests = new Set(Object.keys(head.ledger));
    // end
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    // Stop closes all mutation tools immediately. While the original
    // provider lease is draining, persist only its in-flight receipts.
    // They cannot settle a cancelled or interrupted attempt by themselves.
    let receivingUsage = provider && limits.requireCreditReceipt === true;
    const fromUsage = work => receivingUsage && head.unsettledAttempt === initial.attempt
      ? serialize(work) : fromEngine(work);
    // end
    const diagnostics = () => structuredClone({build:head.build,runtime:head.runtime,verification:head.verification});
    const context = {
      // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
      lifecycle,maxOutputBytes:limits.maxOutputBytes,
      // end
      cwd:workspace.cwd,signal,runId:head.runId,attempt:head.attempt,sessionId:head.sessionId,
      // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
      sessionOnly:head.sessionOnly === true,simulation,
      // end
      prompt:head.prompt,revision:head.revision,diagnostics:diagnostics(),inspect:diagnostics,
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      activity:entry => {
        if (accepting && !signal.aborted) activity?.observe(entry);
      },
      // end
      // modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
      // A reader may see an atomic rename before its writer completes fsync.
      // Queue native inspection behind that publication to observe the same version.
      // modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度
      // Wait outside the serial writer. Publishing a checkpoint, cancelling
      // and other engine activity must never wait for the compiler to finish.
      inspectLatest:async (graceMs=0) => {
        const latest = await fromEngine(diagnostics);
        if (!graceMs || latest.build.status!=='pending') return latest;
        let timer;
        try {
          await cancellable(() => Promise.race([
            queue.flush().catch(()=>{}),
            new Promise(resolve=>{ timer=setTimeout(resolve,graceMs); }),
          ]),signal);
        } finally { clearTimeout(timer); }
        return fromEngine(diagnostics);
      },
      // end
      // end
      // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
      ...(provider && {reply:(text,{clarification,bindingPlan} = {}) => fromEngine(() => {
        if (typeof text !== 'string' || text.length > 8192 || reply !== undefined)
          throw new ClientError(400,'无效的引擎答复。');
        reply = {...(text && {reply:text}),...(clarification && {clarification}),
          ...(bindingPlan?.length && {bindingPlan})};
      })}),
      // end
      session:id => fromEngine(async () => {
        // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
        if (head.sessionOnly && id !== head.sessionId)
          throw new ClientError(409,'续改期间不能切换原会话。');
        // end
        if (id !== null && (typeof id !== 'string' || !id || id.length > 1024))
          throw new ClientError(400,'无效的引擎会话。');
        // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
        if (id !== head.sessionId) await update({sessionId:id},'session');
        // end
      }),
      apply:changes => fromEngine(async () => checkpoint(await workspace.apply(changes))),
      checkpoint:() => fromEngine(async () => checkpoint(await workspace.read())),
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      usage:sample => fromUsage(async () => {
        // end
        const ledger = recordUsage(head.ledger,sample);
        const usage = totalUsage(ledger);
        // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
        // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
        const key = 'request-'+sample.requestId;
        if (previousRequests.has(key)) {
          await update({receiptKeys:[...head.receiptKeys,key]},'receipt-conflict');
          controller.abort('usage-unknown');
          signal.throwIfAborted();
        }
        if (ledger !== head.ledger) await update({ledger,
          receiptKeys:head.receiptKeys.includes(key) ? head.receiptKeys : [...head.receiptKeys,key]},'usage');
        // end
        // end
        if (budgetExceeded(usage,limits)) controller.abort('budget');
        return usage;
      }),
      verify:({revision,passed}) => fromEngine(async () => {
        if (head.revision !== revision || typeof passed !== 'boolean')
          throw new ClientError(409,'交互验证结果与当前版本不符。');
        await update({verification:{revision,status:passed ? 'passed' : 'failed'}},'verification');
      }),
    };
    // For native writers without a file-batch notification, save only after
    // two matching scans. A temporary editor file must not terminate the run.
    let previousScan,scanning = false;
    const scan = engine.workspacePollMs && setInterval(async () => {
      if (scanning || !accepting || signal.aborted) return;
      scanning = true;
      try {
        await fromEngine(async () => {
          const current = await workspace.read();
          const revision = digest(ordered(current));
          if (revision === previousScan && revision !== head.revision) await checkpoint(current);
          previousScan = revision;
        });
      } catch { previousScan = null; }
      finally { scanning = false; }
    },engine.workspacePollMs);
    // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
    function beforeDispatch() {
      return fromEngine(async () => {
        await checkDispatch();
        // Publish intent before a transport can accept work. If the owner dies
        // now, metered requests remain uncertain until the backend reconciles them.
        // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
        const prior = {engineAttempts:head.engineAttempts ?? 0,confirmedNoRequest:head.confirmedNoRequest,
          receiptKeys:head.receiptKeys,lastPromptDigest:head.lastPromptDigest,
          requestsAtDispatch:head.requestsAtDispatch,cleanupUnconfirmed:head.cleanupUnconfirmed};
        // end
        // modified by jinlong.feng at 2026-12-18 智能客户端执行一致性修复
        try {
          await update({engineAttempts:prior.engineAttempts+1,cleanupUnconfirmed:!!provider,
            confirmedNoRequest:false,receiptKeys:[],lastPromptDigest:digest(head.prompt.trim()),
            requestsAtDispatch:Object.keys(head.ledger).length,
            unsettledAttempt:!simulation && metered(limits) ? initial.attempt : null},'dispatch');
          await checkDispatch();
        } catch (error) {
          if (head.engineAttempts === prior.engineAttempts+1)
            await update({...prior,unsettledAttempt:null},'not-dispatched');
          throw error;
        }
        // end
      });
    }
    try {
      // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
      // Keep the bounded first check outside both the writer and the
      // metered dispatch. A slower preview still arrives on tool receipts.
      if (studio) {
        context.diagnostics = await context.inspectLatest(1200);
        context.prompt = studioDispatchPrompt(initial,context.diagnostics.build,files);
      }
      // end
      await checkDispatch();
      if (limits.idleMs) idleTimer = setTimeout(() => controller.abort('idle'),limits.idleMs);
      await cancellable(() => executeEngine(engine,context,beforeDispatch),signal);
    } catch (error) {
      // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
      failure = error instanceof EngineProcessError ? error.reason :
        error instanceof SessionUnavailable ? 'session' : 'engine';
      // end
    } finally {
      accepting = false;
      clearTimeout(idleTimer);
      clearInterval(scan);
      // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
      cleanupUnconfirmed = await cleanupFailed(children);
      // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
      receivingUsage = false;
      // end
      await serialize(async () => {
        if (!!head.cleanupUnconfirmed !== cleanupUnconfirmed)
          await update({cleanupUnconfirmed},cleanupUnconfirmed ? 'cleanup-unknown' : 'cleanup-confirmed');
      });
      // end
    }
    // end
    // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
    if (signal.aborted) {
      await tail;
      await preserveAfterStop(workspace);
      return;
    }
    // Native tools may write to cwd and then fail before reporting their last batch.
    await serialize(async () => {
      if (signal.aborted) return;
      if (!cleanupUnconfirmed) await checkpoint(await workspace.read());
      // end
      // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
      const uncertain = head.unsettledAttempt && (failure || cleanupUnconfirmed ||
        Object.keys(head.ledger).length <= head.requestsAtDispatch || incompleteUsage(head.ledger,limits));
      await update({execution:failure ? 'failed' : 'completed',
        // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
        ...(!failure && !uncertain && !cleanupUnconfirmed && reply),
        // end
        unsettledAttempt:uncertain ? initial.attempt : null},'engine-ended');
      if (uncertain && !failure) failure = 'usage-unknown';
      // end
    });
  }
  try {
    const files = await store.sources(initial.revision);
    // modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程
    committedFiles = files;
    // end
    // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
    await checkDispatch();
    // end
    if (initial.build.status === 'pending') queue.schedule(initial.revision,files);
    // Recovery after the engine has returned can finish a pending preview
    // without requesting the same generation a second time.
    if (initial.execution !== 'completed') await develop(files);
  } catch {
    failure = 'workspace';
  } finally {
    accepting = false;
    try {
      await tail;
      await queue.flush();
    } catch { failure = 'preview-storage'; }
    clearInterval(watch);
    clearTimeout(timeout);
  }
  // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
  const reason = cleanupUnconfirmed ? 'cleanup' : signal.aborted ? signal.reason :
    await store.stopped(initial.attempt) ? 'stopped' : failure;
  const state = reason === 'stopped' ? 'stopped' :
    ['budget','duration','idle','usage-unknown','output-limit'].includes(reason) ? 'paused' :
    reason ? 'failed' : 'completed';
  const execution = head.execution === 'running' ? state : head.execution;
  await update({state,execution,reason:reason || null,cleanupUnconfirmed},state);
  // end
}
// end
