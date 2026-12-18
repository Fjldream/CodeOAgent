// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy多页面自主开发验证
import {readdir, realpath} from 'node:fs/promises';
import {basename, isAbsolute, join, relative, resolve, sep} from 'node:path';

export const pagesLimits = Object.freeze({
  attempts:1, credits:5, concurrency:1, durationMs:210000, idleMs:75000,
  previewMs:30000, maxOutputBytes:4194304,
});

const tools = ['Read','Write','Edit','Glob'];

// Only classify an absent optional root document. Never open a requested
// path or tell the model what else was found in the directory.
async function missingDocument(cwd, path) {
  const name = basename(path);
  if (!/^[a-z0-9][a-z0-9_.-]{0,120}\.(?:md|json)$/i.test(name) ||
      ![name, './'+name, join(cwd,name)].includes(path)) return false;
  if (await realpath(cwd) !== cwd) return false;
  const entries = await readdir(cwd,{withFileTypes:true});
  return entries.length === 1 && entries[0].name === 'src' && entries[0].isDirectory();
}

function scopeGuard(cwd, signal, authorize, metrics) {
  return async (event, id) => {
    let missing = false;
    try {
      const {tool_name:name, tool_input:input} = event;
      const glob = name === 'Glob';
      const path = glob ? input.path ?? '' : input.file_path;
      if (!signal.aborted && tools.includes(name) && event.cwd === cwd &&
          event.hook_event_name === 'PreToolUse' && typeof event.tool_use_id === 'string' &&
          event.tool_use_id && (id === undefined || id === event.tool_use_id) &&
          typeof path === 'string' && !path.split('/').includes('..') &&
          (glob ? input.file_path == null : input.path == null)) {
        const local = relative(cwd,resolve(cwd,path));
        if ((glob && !local) || local.startsWith('src'+sep) || (glob && local === 'src')) {
          // Keep the original event and ID. The engine checks the active
          // session, host files, file types, links and recursive Glob scope.
          const result = await authorize(event,id);
          if (!signal.aborted && result && !result.decision &&
              result.hookSpecificOutput?.permissionDecision !== 'deny') {
            metrics.tools.push(name);
            return result;
          }
        } else if (name === 'Read') {
          missing = await missingDocument(cwd,path);
        }
      }
    } catch { /* A failed guard denies this tool without exposing its error. */ }
    const key = missing ? 'missingReads' : 'denied';
    metrics[key] = (metrics[key] ?? 0) + 1;
    const reason = missing ? '空工程根目录只有 src，所查文件不存在。' :
      '仅可在工作区内查找文件、读取源码及编辑 src 下的业务 Vue、JS 和 CSS。';
    return {decision:'block',reason,hookSpecificOutput:{
      hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:reason}};
  };
}

export function pagesOptions(options, metrics) {
  const {cwd, abortController, hooks, systemPrompt} = options ?? {};
  const guards = hooks?.PreToolUse;
  const authorize = guards?.[0]?.hooks?.[0];
  if (typeof cwd !== 'string' || !isAbsolute(cwd) || cwd === sep || resolve(cwd) !== cwd ||
      !abortController?.signal || abortController.signal.aborted || !Array.isArray(metrics?.tools) ||
      options.resume != null || options.continue || options.sessionId != null || options.forkSession ||
      guards?.length !== 1 || guards[0].hooks?.length !== 1 || typeof authorize !== 'function')
    throw Error('无效的多页面开发配置。');
  const guard = scopeGuard(cwd,abortController.signal,authorize,metrics);
  return {
    cwd, abortController, environment:'internal', systemPrompt,
    // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
    // The scheduler bounds time, dispatches, output and usage independently of SDK turns.
    model:'deepseek-v4.1-flash', persistSession:false,
    // end
    tools:[...tools], allowedTools:[...tools], hooks:{PreToolUse:[{hooks:[guard]}]},
    settingSources:[], permissionMode:'dontAsk', strictMcpConfig:true, mcpServers:{},
    thinking:{type:'disabled'}, stderr:() => {},
    env:{CODEBUDDY_MAX_RETRIES:'0', CODEBUDDY_MODEL_401_MAX_RETRIES:'0',
      CODEBUDDY_RETRY_WATCHDOG:'0', CODEBUDDY_DISABLE_AUTO_MEMORY:'1', DISABLE_AUTOUPDATER:'1'},
  };
}
// end
