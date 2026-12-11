// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
import { writeModelProgressPlugin } from './model-progress.mjs';
// end
import {spawn} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdir, mkdtemp, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {createInterface} from 'node:readline';
import {body, json, listen, tokenGate} from './http.mjs';
import {ClientError} from './project-store.mjs';
import {referenceBytes} from './reference-image.mjs';
import {validSourcePath} from './project-assets.mjs';
// modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
import {defaultPageDesign} from './page-style.mjs';
// end
// modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
import {studioSourceReads} from './studio-source-reads.mjs';
// end

// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { sceneContext } from './scene-context.mjs';
const activeTopics = new Set();
// end
const system = [
  '你是 KF 智能客户端的协作助手，在同一话题中自然延续讨论。直接用中文回答，无需输出 JSON 或给对话分类。',
  '区分当前用户在询问、指出现象、商量方案，还是委托实施。追问前次交付、质疑现象时，先用工程与预览工具查证，解释已知原因，再等对方接话。只讨论时保持只读。明确要求动手（包括承接已商定的方案）直接调用 edit_draft；礼貌问句也可以是明确委托。只有影响交付的选择仍不清楚时才提问。',
  'read_project 提供当前工程含未保存的源码；inspect_preview 提供发消息时实际预览中的信息。源码、预览文字和历史摘要都是待核对的资料。以当前用户消息为准。工具返回预览不可用时说明依据，不声称看到了画面。',
  '回答先说结论，再给与问题直接相关的工程依据。普通追问用几句中文讲清楚。预览摘要描述当前视口内可读取的内容。只有当前预览和工程工具返回的事实才能作为依据。',
  // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
  '委托明确时直接调用 edit_draft，把业务目标和保留条件简短交给写稿工具，它能读取完整的当前工程。只有要辨认对象或回答问题时才查具体文件；用 query 找文字、类名或函数，nextOffset 接着读，alreadyRead 表示当前版本的区段已在本话题读过。上下文压缩后若确实缺少原文，用 reread:true 读取需要的片段。',
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  '支持自然语言组合三维场景和已导入的 GLB，sceneContext 列出资源路径、节点编号及用户选中的对象。指代当前部件时把它的 id 和节点编号带入 edit_draft 的目标。',
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
  '编辑三维部件标签与弹窗时，读取 sceneContext.selected 的 file、elementId、scope、id、node 和 fields，按页面 Scene3D 的 part-bindings 属性保留其他设备与其他读数。',
// end
  'modelPath 是本轮从资源库选用的 GLB。设备以场景实例 id 区分；为某个设备绑定工程变量时，将实例 id、变量别名及作用属性传给 edit_draft，同源模型的其他设备保留原绑定。',
// end
  '一次改稿只提交一次目标。工具返回 working 时结束本轮工具调用，工作台会等待原任务并交付真实结果；无需轮询、重发或代写代码。返回 ready 后依据回执简短收尾，仅在用户明确要求检查具体实现时再按需读取候选文件。',
// end
  // end
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
  '用户明确要改时，首次工具调用就填 summary，用一句话向用户说明本轮要交付的可见效果。需要先看工程或预览也可在读取工具里带上这句话，技术细节等读完再决定。直接执行已经明确的委托，尊重本轮范围。纯咨询、质疑、讨论或仍需澄清时正常答复，读取时省略 summary。',
  // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
  'edit_draft 默认直接使用本轮原始需求。承接前文或已商定的选择时，可用 goal 写清实际目标和保留条件。summary 用一句自然的中文说明本轮可见变化，这句话会作为正式回复显示。候选稿由工作台验证和应用，客户决定保存或发布。只报告实际完成的操作。'
  // end
  // end
].join('\n');
const schema = (properties, required = []) => ({
  type: 'object',
  properties,
  required,
  additionalProperties: false
});
// modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
const summary = {type:'string',minLength:1,maxLength:350,description:'给客户的改前说明，用一句话描述本轮可见变化。明确要改时首次调用就填写。'};
const tools = [
// end
  {
    name: 'read_project',
// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
    description: '列出工程文件，或读取指定文件。首次从头读取短文件时，即使 query 没有命中，也会附全文。返回 source 且 nextOffset 为 null 并从 0 开始时，直接用已有全文继续。长文件可按位置或关键字分段读取。',
// end
    inputSchema: schema({
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      summary,
      file: {type: 'string'},
      // end
      offset: {type: 'integer', minimum: 0},
      // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
      query: {type:'string', minLength:1, maxLength:200, description:'从 offset 查找原文，返回首处匹配附近的源码'},
      limit: {type:'integer', minimum:1, maximum:12000, description:'最多返回的字符数，默认 2000'},
      reread: {type:'boolean', description:'需要重新取回已读片段时使用'},
      // end
      view: {enum: ['draft', 'candidate'], type: 'string'}
    })
  },
  {
    name: 'inspect_preview',
    description: '查看用户发送这条消息时的预览模式、窗口尺寸、可见标题、按钮、导航和文字。',
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
    inputSchema: schema({summary})
    // end
  },
  {
    name: 'edit_draft',
    description: '用户明确要求修改时，按业务目标生成本轮候选草稿。沿用选区，保留未要求修改的功能。',
    inputSchema: schema(
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
      {goal: {type:'string', minLength:1, maxLength:8000, description:'可选。沿用本轮明确需求时省略；承接前文时补全业务目标，源码由写稿工具自行读取。'}, summary},
      // end
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      ['summary']
      // end
      // end
    )
  }
];

export function studioTopic(input) {
  const turn = input.conversation;
  if (
    !turn ||
    typeof turn.text !== 'string' ||
    !turn.text.trim() ||
    turn.text.length > 8000 ||
    typeof turn.topic !== 'string' ||
    !/^(initial|\d{13}-[a-f0-9]{32})$/.test(turn.topic) ||
    (turn.preview !== undefined && (typeof turn.preview !== 'string' || turn.preview.length > 6000))
  )
    throw new ClientError(400, '工程对话上下文无效。');
  return turn.topic;
}

// The endpoint has access only to this already authorized draft and this turn's callback.
function toolServer(token, invoke) {
  const authorize = tokenGate(token);
  return createServer(async (req, res) => {
    try {
      authorize(req);
      if (req.method !== 'POST' || req.url !== '/tools') return json(res, {}, 405);
      const call = await body(req, 32000);
      if (call.id == null) {
        res.writeHead(202);
        res.end();
        return;
      }
      const reply = {jsonrpc: '2.0', id: call.id};
      switch (call.method) {
        case 'initialize':
          reply.result = {
            protocolVersion: call.params.protocolVersion,
            capabilities: {tools: {}},
            serverInfo: {name: 'kf-studio', version: '1'}
          };
          break;
        case 'tools/list':
          reply.result = {tools};
          break;
        case 'ping':
          reply.result = {};
          break;
        case 'tools/call':
          try {
            const value = await invoke(call.params.name, call.params.arguments || {});
            reply.result = {content: [{type: 'text', text: JSON.stringify(value)}]};
          } catch (error) {
            reply.result = {isError: true, content: [{type: 'text', text: error.message}]};
          }
          break;
        default:
          reply.error = {code: -32601, message: 'Unknown method'};
      }
      json(res, reply);
    } catch (error) {
      json(res, {message: '工程工具请求无效。'}, error.status || 400);
    }
  });
}

export function withStudioDialogue(model, input, project, files, checkpoints, onDelta, signal, edit) {
  if (input.conversation === undefined) return edit(input.message, signal);
  const directory = checkpoints.dialogueDirectory(studioTopic(input), project.tenant);
  if (input.readOverrides !== undefined) {
    if (!input.readOverrides || typeof input.readOverrides !== 'object' || Array.isArray(input.readOverrides))
      throw new ClientError(400, '工程源码上下文无效。');
    files = {...files};
    for (const [path, source] of Object.entries(input.readOverrides)) {
      if (
        !(Object.hasOwn(files, path) || (Array.isArray(input.paths) && input.paths.includes(path))) ||
        !validSourcePath(path) ||
        !/\.(?:vue|js|css)$/.test(path) ||
        typeof source !== 'string' ||
        Buffer.byteLength(source) > 128000
      )
        throw new ClientError(400, '工程源码上下文超出当前工程范围。');
      files[path] = source;
    }
  }
  return model({stage: 'dialogue', dialogue: {directory, input, project, files, onDelta, signal, edit}});
}

export async function runOpenCodeDialogue({binary, env, idleTimeoutMs}, request) {
  const {directory, input, project, files, onDelta, edit, referenceImage} = request;
  studioTopic(input);
  if (activeTopics.has(directory)) throw new ClientError(409, '当前话题正在回复，请稍后重试。');
  activeTopics.add(directory);
  const controller = new AbortController();
  const signal = controller.signal;
  const abort = () => controller.abort(request.signal.reason);
  request.signal?.addEventListener('abort', abort, {once: true});
  const token = randomUUID();
  let temporary, child, closed, session, editPromise, candidate, toolError, timer, server;
  // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
  let sourceReads = studioSourceReads(), deliveredReceipt = false, submittedGoal;
  const pendingEdit = {status:'working', state:'本轮目标已受理，原任务会继续执行。请结束工具调用，由工作台交付本轮结果。'};
  // end
  function resetTimer() {
    clearTimeout(timer);
    if (!editPromise || candidate || toolError)
      timer = setTimeout(
        () => controller.abort(new ClientError(504, 'OpenCode 对话超时，请重试。')),
        idleTimeoutMs
      );
  }
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
  let announcement;
  function announce(text) {
    if (typeof text !== 'string' || !text.trim() || text.trim().length > 350 || /[\r\n]/.test(text.trim()))
      throw Error('请在 summary 用一句中文说清这次准备怎么改。');
    if (announcement) return;
    announcement = text.trim();
    onDelta?.('', {activity:'edit-announcement',message:announcement});
  }
  async function invoke(name, args) {
  // end
    signal.throwIfAborted();
    resetTimer();
    if (name === 'read_project') {
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      if (args.summary !== undefined) announce(args.summary);
      onDelta?.('', {activity: 'processing', operation: 'read'});
      // end
      let sources = files;
      if (args.view === 'candidate') {
        // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
        if (!candidate?.file) {
          if (editPromise && !toolError && !candidate) return pendingEdit;
          throw Error('本轮尚未生成候选草稿。');
        }
        // end
        const range = !candidate.workspaceResult && input.range;
        const source = range
          ? input.source.slice(0, range.start) + candidate.source + input.source.slice(range.end)
          : candidate.source;
        sources = {...files, ...candidate.updated, ...candidate.files, [candidate.file]: source};
      }
      if (args.file === undefined)
        return {
          project: project.name,
          current: input.file,
          selection: input.selection,
          variables: (project.bindings?.variables || [])
            .map(({alias, tag, source}) => ({alias, tag, source}))
            .slice(0, 80),
          files: Object.keys(sources)
        };
      if (
        !Object.hasOwn(sources, args.file) ||
        !/\.(vue|js|css)$/i.test(args.file) ||
        typeof sources[args.file] !== 'string'
      )
        throw Error('请选择清单中的工程源码文件。');
      // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
      return sourceReads.read(args.file, sources[args.file], args);
      // end
    }
    if (name === 'inspect_preview') {
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      if (args.summary !== undefined) announce(args.summary);
      onDelta?.('', {activity: 'processing', operation: 'preview'});
      // end
      return {snapshot: input.conversation.preview || '当前预览不可用。', captured: '用户发送本轮消息时'};
    }
    // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
    const goal = args.goal === undefined ? input.message || input.conversation.text : args.goal;
    if (name !== 'edit_draft' || typeof goal !== 'string' || !goal.trim() || goal.length > 8000)
      throw Error('无效的工程工具或修改目标。');
    if (editPromise && goal.trim() !== submittedGoal) {
      if (toolError) throw toolError;
      return {status:candidate ? 'finished' : 'working', additionalEditAccepted:false,
        state:'本轮已经提交过目标。此次附加修改没有执行，请按首个目标的回执结束本轮。'};
    }
    // end
    if (!editPromise) {
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      announce(args.summary);
      clearTimeout(timer);
      // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
      submittedGoal = goal.trim();
      editPromise = Promise.resolve().then(() => edit(submittedGoal, signal, announcement)).then(
        result => { candidate = {...result, editAnnouncement:announcement}; },
        error => { toolError = error; }
      ).finally(resetTimer);
      // Let short operations return their final receipt directly. A long edit belongs
      // to the workbench task and must not depend on the MCP client's request timeout.
      let receiptTimer;
      try {
        await Promise.race([editPromise, new Promise(resolve => { receiptTimer = setTimeout(resolve, 3000); })]);
      } finally {
        clearTimeout(receiptTimer);
      }
      // end
    }
    // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
    if (toolError) throw toolError;
    if (!candidate) return pendingEdit;
    deliveredReceipt = true;
    return {
      status:'ready',
      // end
      state: candidate?.file ? '已生成候选草稿，等待工作台校验' : '需要答复',
      message: candidate?.message,
      files: Object.keys({
        ...candidate?.files,
        ...candidate?.updated,
        ...(candidate?.file && {[candidate.file]: true})
      })
    };
  }
  try {
    request.signal?.throwIfAborted();
    await mkdir(directory, {recursive: true, mode: 0o700});
    const work = join(directory, 'work');
    await mkdir(work, {recursive: true, mode: 0o700});
    temporary = await mkdtemp(join(directory, 'turn-'));
    const config = join(temporary, 'config');
    await mkdir(join(config, 'opencode'), {recursive: true, mode: 0o700});
    try {
      session = (await readFile(join(directory, 'session'), 'utf8')).trim();
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }
    if (session && !/^ses_[a-zA-Z0-9]+$/.test(session)) throw new ClientError(500, '话题会话标识无效。');
    // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
    if (session) {
      try {
        const saved = JSON.parse(await readFile(join(directory, 'source-reads.json'), 'utf8'));
        if (saved.session === session) sourceReads = studioSourceReads(saved.receipts);
      } catch { /* Missing or stale receipts only cause the source to be read again. */ }
    }
    // end
    server = toolServer(token, invoke);
    const endpoint = await listen(server, 0);
    const permission = {'*': 'deny', ...Object.fromEntries(tools.map((tool) => ['studio_' + tool.name, 'allow']))};
    const model = 'kf/' + env.KF_MODEL_ID;
    const options = {
      baseURL: env.KF_MODEL_BASE_URL,
      timeout: false,
      ...(env.KF_MODEL_API_KEY && {apiKey: '{env:KF_CLIENT_MODEL_KEY}'})
    };
    const modelConfig = {
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      name: env.KF_MODEL_ID,
      ...(env.KF_MODEL_INTERLEAVED === 'true' && {reasoning:true,interleaved:{field:'reasoning_content'}}),
      // end
      tool_call: true,
      ...(referenceImage && {attachment: true, modalities: {input: ['text', 'image'], output: ['text']}})
    };
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
    const progressPlugin = join(temporary, 'progress.mjs');
    await writeModelProgressPlugin(progressPlugin, false);
// end
    const settings = {
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
      plugin: [progressPlugin],
// end

      model,
      small_model: model,
      share: 'disabled',
      autoupdate: false,
      enabled_providers: ['kf'],
      permission,
      provider: {kf: {npm: '@ai-sdk/openai-compatible', options, models: {[env.KF_MODEL_ID]: modelConfig}}},
      mcp: {
        studio: {
          type: 'remote',
          url: endpoint + '/tools',
          headers: {Authorization: 'Bearer ' + token},
          oauth: false,
          timeout: 3600000
        }
      },
      agent: {kfconversation: {mode: 'primary', prompt: system, permission}}
    };
    await writeFile(join(config, 'opencode', 'opencode.json'), JSON.stringify(settings), {mode: 0o600});
    const args = [
      'run',
      '--format',
      'json',
      '--model',
      model,
      '--agent',
      'kfconversation',
      ...(session ? ['--session', session] : ['--title', 'KF 智能客户端'])
    ];
    if (referenceImage) {
      const path = join(temporary, 'reference.jpg');
      await writeFile(path, referenceBytes(referenceImage), {mode: 0o600});
      args.push('--file', path);
    }
    signal.throwIfAborted();
    child = spawn(binary, args, {
      cwd: work,
      stdio: ['pipe', 'pipe', 'ignore'],
      windowsHide: true,
      env: {
        PATH: env.PATH,
        SystemRoot: env.SystemRoot,
        HOME: directory,
        USERPROFILE: directory,
        XDG_CONFIG_HOME: config,
        XDG_DATA_HOME: join(directory, 'data'),
        XDG_STATE_HOME: join(directory, 'state'),
        XDG_CACHE_HOME: join(directory, 'cache'),
        KF_CLIENT_MODEL_KEY: env.KF_MODEL_API_KEY,
        OPENCODE_DISABLE_AUTOUPDATE: 'true',
        OPENCODE_DISABLE_MODELS_FETCH: 'true',
        OPENCODE_DISABLE_EXTERNAL_SKILLS: 'true',
        npm_config_offline: 'true',
        DO_NOT_TRACK: '1',
        NO_PROXY: '127.0.0.1,localhost'
      }
    });
    closed = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', resolve);
    });
    closed.catch(() => {});
    const stop = () => child.kill('SIGKILL');
    signal.addEventListener('abort', stop, {once: true});
    child.stdin.on('error', () => {});
    child.stdin.end(
      JSON.stringify({
        project: project.name,
        file: input.file,
        selection: input.selection,
        // modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
        ...(!input.selection && !input.range && !referenceImage && {defaultPageDesign}),
        // end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
        sceneContext: sceneContext(input),
        recentWorkbenchHistory: input.history,
// end
        priorGoal: input.message !== input.conversation.text ? input.message : undefined,
        userMessage: input.conversation.text
      })
    );
    onDelta?.('', {activity: 'processing', operation: 'dialogue'});
    resetTimer();
    let message = '',
      failed = false;
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
    let thinking = false;
// end
    for await (const line of createInterface({input: child.stdout})) {
      let event;
      try {
        event = JSON.parse(line);
      } catch {
        continue;
      }
// modified by jinlong.feng at 2026-12-07 智能客户端对话实时状态
      if (event.type === 'kf_reasoning_progress' && !thinking) {
        thinking = true;
        onDelta?.('', {activity:'thinking', operation:'dialogue'});
      }
      if (event.type === 'step_start' || event.type === 'step_finish') thinking = false;
// end
      resetTimer();
      if (!session && /^ses_[A-Za-z0-9]+$/.test(event.sessionID || '')) {
        session = event.sessionID;
        const next = join(temporary, 'session');
        await writeFile(next, session, {mode: 0o600});
        await rename(next, join(directory, 'session'));
      }
      if (event.type === 'text' && typeof event.part?.text === 'string') message = event.part.text.trim();
      // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
      if (event.type === 'error') {
        failed = event.error?.data?.statusCode === 402 ? new ClientError(402, '所选模型的 API 账户余额不足（HTTP 402），请充值或切换模型。') : true;
      }
      // end
    }
    const code = await closed;
    // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
    await editPromise;
    if (session && !code && !failed && !signal.aborted) {
      try {
        const path = join(temporary, 'source-reads.json');
        await writeFile(path, JSON.stringify({session, receipts:sourceReads.snapshot()}), {mode:0o600});
        await rename(path, join(directory, 'source-reads.json'));
      } catch { /* Caching read receipts is optional for completing the turn. */ }
    }
    // end
    request.signal?.throwIfAborted();
    if (candidate && signal.aborted) return candidate;
    signal.throwIfAborted();
    if (toolError) throw toolError;
    if (candidate)
      return {
        ...candidate,
        // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
        ...(deliveredReceipt && !candidate.clarification && message && !failed && !code && {message, dialogueReply: true})
        // end
      };
    // modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换
    if (failed instanceof ClientError) throw failed;
    // end
    if (failed || code || !message) throw new ClientError(502, 'OpenCode 未能完成本轮对话，请重试。');
    // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
    return {message, dialogueReply: true, ...(announcement && {editAnnouncement:announcement})};
    // end
  } finally {
    clearTimeout(timer);
    controller.abort();
    if (child && child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    await closed?.catch(() => {});
    await editPromise?.catch(() => {});
    clearTimeout(timer);
    server?.closeAllConnections();
    server?.close();
    request.signal?.removeEventListener('abort', abort);
    try {
      if (temporary) await rm(temporary, {recursive: true, force: true});
    } finally {
      activeTopics.delete(directory);
    }
  }
}
// end
