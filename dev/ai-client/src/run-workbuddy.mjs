// modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
import { lstat, realpath } from 'node:fs/promises';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { accountModels, assertModelAvailable, validModelId } from '../workbuddy/protocol.mjs';
import { newApplicationFile, validSourcePath } from './project-assets.mjs';
import { ClientError } from './project-store.mjs';
import { previewImports } from './runtime-capabilities.mjs';
// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
import { cancellable, recordUsage, totalUsage } from './run-engine.mjs';
// end
import { hash } from './run-store.mjs';

const tools = ['Read', 'Write', 'Edit', 'Glob', 'Grep'];
const inspectTool = 'mcp__kf__inspect_preview';
const guidance = [
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
  '在本轮工作目录中直接开发 KF 智能客户端。延续已有会话信息，以当前工作稿为准，结合本轮需求、文件变化和诊断按需查看相关源码。',
  // end
  '只改业务 Vue、JS 和 CSS。保留宿主入口、认证及登录页，业务文件不加作者或日期注释。',
  '使用 Vue 3 和静态相对导入。内置模块包括 ' + previewImports.join('、') + '。',
  '宿主运行在隔离 iframe 中。不得访问父页面或外部服务。编译及挂载成功不能代替业务验收。',
].join('\n');

function sessionName(value) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,1024}$/.test(value))
    throw new ClientError(502, 'WorkBuddy 返回了无效的会话编号。');
  return value;
}

async function permits(context, name, input) {
  if (!tools.includes(name) || !input || typeof input !== 'object' || Array.isArray(input)) return false;
  if (await realpath(context.cwd) !== context.cwd) return false;
  const search = name === 'Glob' || name === 'Grep';
  const target = search ? input.path ?? '' : input.file_path;
  // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
  if (typeof target !== 'string' || /[\\:\x00-\x1f\x7f]/.test(target) || target.split('/').includes('..') ||
      (search ? input.file_path != null : input.path != null)) return false;
  // end
  const local = relative(context.cwd, resolve(context.cwd, target));
  const parts = local ? local.split(sep) : [];
  if (isAbsolute(local) || (parts.length && parts[0] !== 'src')) return false;
  if (search) {
    const pattern = name === 'Glob' ? input.pattern : input.glob ?? '';
    // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
    // Grep may invoke a native command. Its positional expression must not
    // become an option. Keep common patterns such as src/**/*.{vue,js,css}.
    if (typeof pattern !== 'string' || (name === 'Glob' && !pattern.trim()) ||
        /(?:^|[\s,{(|])[/~-]|\\|\.\.|:|[\x00-\x1f\x7f]/.test(pattern)) return false;
    if (name === 'Grep' && (typeof input.pattern !== 'string' || !input.pattern ||
        /^-|\0/.test(input.pattern) || (input.type != null && (typeof input.type !== 'string' ||
          !/^[a-zA-Z0-9][a-zA-Z0-9_+-]*$/.test(input.type))))) return false;
    // end
    // A recursive search also needs to reject links below the requested folder.
    await context.checkpoint();
    return true;
  }
  const file = parts.join('/');
  if (!(name === 'Read' ? validSourcePath(file) : newApplicationFile(file))) return false;
  let path = context.cwd;
  for (const [index, part] of parts.entries()) {
    path = join(path, part);
    let entry;
    try { entry = await lstat(path); }
    catch (error) { return error.code === 'ENOENT' && name === 'Write'; }
    if (index + 1 === parts.length) return entry.isFile() && entry.nlink === 1;
    if (!entry.isDirectory()) return false;
  }
  return false;
}

// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
function queryOptions(transport, context, resume, model, abortController, active, root) {
// end
  const {cwd} = context;
  const inspect = transport.tool && transport.createSdkMcpServer && context.inspect;
  const mcpServers = {};
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  const enabled = [];
  // end
  if (inspect) {
    const tool = transport.tool('inspect_preview', '读取当前源码版本的编译和挂载状态。', {}, async () => {
      if (!active()) throw new Error('当前执行已结束。');
      const revision = await context.checkpoint();
      const {build, runtime} = await (context.inspectLatest || context.inspect)();
      const stale = build.revision !== revision || runtime.revision !== revision;
      return {content:[{type:'text', text:JSON.stringify({revision, stale, build, runtime})}]};
    });
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    enabled.push(inspectTool);
    const registered = [tool];
    for (const {name,description,schema,invoke} of context.studioTools?.definitions ?? []) {
      enabled.push('mcp__kf__'+name);
      registered.push(transport.tool(name,description,schema,async args => {
        if (!active()) throw new Error('当前执行已结束。');
        return invoke(args);
      }));
    }
    mcpServers.kf = transport.createSdkMcpServer({name:'kf', version:'1.0.0', tools:registered});
    // end
  }
  // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
  const authorize = async (event, toolUseId) => {
    // end
    try {
      // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
      if (!active(event) || (event.cwd != null && event.cwd !== cwd) ||
          (toolUseId !== undefined && toolUseId !== event.tool_use_id)) throw Error('inactive');
      const location = await lstat(cwd);
      if (location.isDirectory() && location.dev === root.dev && location.ino === root.ino &&
          // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
          (enabled.includes(event.tool_name) || await permits(context, event.tool_name, event.tool_input)) &&
          // end
          active(event)) return {};
      // end
    } catch { /* Invalid or changing workspaces must not grant access. */ }
    const reason = '仅允许本轮工作区内的业务源码编辑、工程文件读取及隔离预览检查。';
    return {decision:'block', reason, hookSpecificOutput:{
      hookEventName:'PreToolUse', permissionDecision:'deny', permissionDecisionReason:reason,
    }};
  };
  return {
    cwd, abortController, environment:'internal', persistSession:true,
    ...(resume && {resume}), ...(model && {model}),
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    tools:[...tools], allowedTools:[...tools,...enabled],
    // end
    strictMcpConfig:true, mcpServers, settingSources:[], permissionMode:'dontAsk',
    hooks:{PreToolUse:[{hooks:[authorize]}]}, thinking:{type:'disabled'}, stderr:() => {},
    // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性
    systemPrompt:{append:guidance + (inspect ? '\n可按需用 inspect_preview 核对最新版本，待检查时不要宣称通过。' : '') +
      (context.studioTools?.guide || '')},
    // end
    // end
  };
}

// modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
function tokensOf(usage = {}) {
  if (!usage || typeof usage !== 'object' || Array.isArray(usage))
    throw new ClientError(502, 'WorkBuddy 返回了无效的用量。');
  const parts = [usage.input_tokens, usage.output_tokens, usage.cache_read_input_tokens,
    usage.cache_creation_input_tokens].filter(value => value != null);
  if ([...parts,usage.totalTokens ?? 0].some(value => !Number.isSafeInteger(value) || value < 0))
    throw new ClientError(502, 'WorkBuddy 返回了无效的用量。');
  const sum = parts.reduce((sum, value) => sum + value, 0);
  if (!Number.isSafeInteger(sum)) throw new ClientError(502, 'WorkBuddy 用量合计超出范围。');
  const tokens = parts.length || usage.totalTokens != null ? Math.max(sum, usage.totalTokens ?? 0) : null;
  const incomplete = usage.totalTokens == null && (usage.input_tokens == null || usage.output_tokens == null);
  return {tokens, tokenStatus:usage.tokenStatus ?? (tokens == null ? 'unknown' : incomplete ? 'partial' : 'known')};
}

// The SDK may deliver the same turn receipt on a message and again after
// result. The run ledger merges cumulative updates by provider request ID.
function receipts(context) {
  let ledger = {}, total, fallback;
  return {
    async observe(item) {
      if (item.type === 'result') {
        total = tokensOf(item.usage ?? {});
        fallback = item._requestId || item.uuid || context.attempt || item.session_id;
      }
      const sample = item._meta?.['codebuddy.ai/turnUsage'] ||
        (item.type === 'usage_update' && item.scope === 'turn' ? item : null);
      if (!sample) return;
      const id = sample.requestId || item._requestId;
      if (typeof id !== 'string' || !id.trim()) throw new ClientError(502, 'WorkBuddy 用量缺少请求编号。');
      const row = sample.total ?? {};
      const receipt = {requestId:hash(id), ...tokensOf(row), credits:row.credits ?? null,
        creditStatus:row.creditStatus ?? 'unknown'};
      ledger = recordUsage(ledger, receipt);
      await context.usage(receipt);
    },
    async finish(success) {
      if (!total) return;
      const keys = Object.keys(ledger);
      if (!keys.length) {
        if (success || total.tokens != null) await context.usage({requestId:hash(fallback), ...total});
        return;
      }
      // A query aggregate can complete one missing counter. If several are
      // absent, keep the aggregate but never claim a full per-request split.
      if (total.tokens == null || total.tokenStatus === 'unknown') return;
      const reported = totalUsage(ledger).tokens ?? 0;
      const missing = keys.filter(key => ledger[key].tokenStatus !== 'known');
      const remainder = total.tokens - reported;
      if (remainder < 0 || (!remainder && missing.length !== 1)) return;
      const key = missing.at(-1) ?? keys.at(-1);
      await context.usage({requestId:key.slice('request-'.length), tokens:(ledger[key].tokens ?? 0) + remainder,
        tokenStatus:missing.length > 1 ? 'partial' : total.tokenStatus});
    },
  };
}
// end

async function run({transport, model, expectedAccountDigest}, context, resume) {
  const {signal, prompt, cwd} = context;
  signal.throwIfAborted();
  // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
  if (transport.rememberSession && (context.runId !== transport.sessionRunId ||
      (resume && await transport.hasSession(resume,signal) !== true)))
    throw new ClientError(409, 'WorkBuddy 会话与当前任务不匹配。');
  signal.throwIfAborted();
  // end
  const controller = new AbortController();
  const usage = receipts(context);
  let client, stream, session = resume, failure, result, replyModel;
  // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
  let indexed = Boolean(resume);
  async function rememberSession() {
    if (!indexed && session && transport.rememberSession) {
      // The worker owns the index. A missing or late transcript must not
      // truncate the event stream or make the scheduler replay the prompt.
      try {
        indexed = await transport.rememberSession({runId:context.runId,sessionId:session,cwd,signal}) === true;
      } catch { indexed = false; }
    }
  }
  // end
  let accepting = true;
  // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
  let ready = false;
  const active = event => ready && accepting && !failure && !result && !signal.aborted &&
    (!expectedAccountDigest || !event || (session && event.session_id === session && event.cwd === cwd &&
      event.hook_event_name === 'PreToolUse' && typeof event.transcript_path === 'string' &&
      event.tool_input && typeof event.tool_input === 'object' && !Array.isArray(event.tool_input) &&
      typeof event.tool_use_id === 'string' && /^[^\s\x00-\x1f\x7f]+$/.test(event.tool_use_id))) &&
    (!event?.session_id || !session || event.session_id === session);
  // end
  const stop = () => {
    controller.abort(signal.reason);
    void Promise.resolve().then(() => client?.interrupt?.()).catch(() => {});
  };
  signal.addEventListener('abort', stop, {once:true});
  try {
    // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
    const root = await lstat(cwd);
    if (!root.isDirectory() || await realpath(cwd) !== cwd)
      throw new ClientError(409, 'WorkBuddy 工作目录已变化。');
    signal.throwIfAborted();
    const options = queryOptions(transport, context, resume, model, controller, active, root);
    // end
    // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
    client = transport.query({prompt, options,
      ...(context.lifecycle != null && {lifecycle:context.lifecycle}),
      ...(context.maxOutputBytes != null && {maxOutputBytes:context.maxOutputBytes})});
    // end
    await cancellable(async () => {
      await client.connect?.();
      signal.throwIfAborted();
      if (expectedAccountDigest) {
        const account = await client.accountInfo();
        signal.throwIfAborted();
        if (!account?.userId || hash(String(account.userId)) !== expectedAccountDigest)
          throw new ClientError(403, 'WorkBuddy 登录身份已变化。');
      }
      if (model) assertModelAvailable(accountModels(await client.supportedModels()), model);
      signal.throwIfAborted();
      // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
      ready = true;
      // end
      stream = client[Symbol.asyncIterator]();
      while (true) {
        const {value:item, done} = await stream.next();
        signal.throwIfAborted();
        if (done) break;
        if (item.isReplay) continue;
        if (result && (item.type === 'user' || item.type === 'assistant')) failure = true;
        if (item.session_id != null) {
          const id = sessionName(item.session_id);
          if (session && id !== session) throw new ClientError(502, 'WorkBuddy 会话与当前执行不符。');
          if (!session) {
            await context.session(id);
            session = id;
          }
        }
        if (item.type === 'system' && item.subtype === 'init' && item.cwd && item.cwd !== cwd)
          throw new ClientError(502, 'WorkBuddy 工作目录与当前执行不符。');
        if (item.type === 'assistant' && item.message?.model) {
          replyModel = item.message.model;
          if (model && replyModel !== model) failure = true;
        }
        if (item.type === 'error' || item.error) failure = true;
        if (item.type === 'result') {
          if (result || item.subtype !== 'success' || item.is_error) failure = true;
          result = true;
        }
        // Only trust bytes on disk. A tool argument, response or model reply
        // is never a patch or a proof that an interaction was verified.
        if (item.type === 'user' || item.type === 'result') await context.checkpoint();
        await usage.observe(item);
        // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
        if (!failure && item.type === 'user') await rememberSession();
        // end
        signal.throwIfAborted();
      }
      // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
      await usage.finish(!failure && session && result);
      // end
      signal.throwIfAborted();
      if (failure || !session || !result || (model && !replyModel))
        throw new ClientError(502, 'WorkBuddy 未正常完成或缺少最终回执。');
      // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
      await rememberSession();
      signal.throwIfAborted();
      if (transport.rememberSession && !indexed)
        throw new ClientError(409, 'WorkBuddy 会话归属未确认，已保留工作稿。');
      // end
    }, signal);
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof ClientError) throw error;
    throw new ClientError(502, 'WorkBuddy 连接或执行失败。');
  } finally {
    accepting = false;
    signal.removeEventListener('abort', stop);
    const close = Promise.resolve().then(() => client?.return ? client.return() : stream?.return?.()).catch(() => {});
    if (!signal.aborted) await close;
  }
}

// Inject a trusted, account-scoped SDK transport. It owns the isolated session
// store and process sandbox. This adapter never imports the SDK or starts a CLI.
export function createWorkBuddyEngine({transport, model, expectedAccountDigest}) {
  if (typeof transport?.query !== 'function' ||
      (transport.hasSession != null && typeof transport.hasSession !== 'function') ||
      // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
      (transport.rememberSession != null && (typeof transport.rememberSession !== 'function' ||
        !transport.hasSession || !model || !expectedAccountDigest ||
        typeof transport.sessionRunId !== 'string' || !/^[a-f0-9]{32}$/.test(transport.sessionRunId))) ||
      // end
      (model != null && !validModelId(model)) ||
      (expectedAccountDigest != null && !/^[a-f0-9]{64}$/.test(expectedAccountDigest)))
    throw new TypeError('需要提供有效的 WorkBuddy 传输和账号配置。');
  const config = {transport, model, expectedAccountDigest};
  return {
    workspacePollMs:750,
    start:context => run(config, context, null),
    resume:context => run(config, context, sessionName(context.sessionId)),
    ...(transport.hasSession && {hasSession:(id, signal) => transport.hasSession(sessionName(id), signal)}),
  };
}
// end
