// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy最小开发闭环
// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy自主改稿验证
import {readdir, realpath} from 'node:fs/promises';
import {basename, join, resolve} from 'node:path';

// Test budgets stay separate from workbench defaults.
// end
export const pilotLimits = Object.freeze({
  attempts:2, credits:6, concurrency:1, durationMs:120000, idleMs:75000,
  previewMs:30000, maxOutputBytes:2097152,
});

// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy自主改稿验证
// An isolated revision uses one new ledger. Never reset the parent task.
export const revisionLimits = Object.freeze({...pilotLimits, attempts:1, credits:1, durationMs:90000});

// A template-2 workspace contains only src. Distinguish a missing optional
// root document from an access violation without opening the requested path.
async function missingRootDocument(config,event,id,path) {
  if (event.tool_name !== 'Read' || typeof path !== 'string' || event.cwd !== config.cwd ||
      event.hook_event_name !== 'PreToolUse' || !event.tool_use_id ||
      (id !== undefined && id !== event.tool_use_id) || config.abortController.signal.aborted)
    return false;
  const name = basename(path);
  if (!/^[a-z0-9][a-z0-9_.-]{0,120}\.(?:json|md)$/i.test(name) ||
      (path !== name && path !== join(config.cwd,name))) return false;
  try {
    if (await realpath(config.cwd) !== config.cwd) return false;
    const root = await readdir(config.cwd,{withFileTypes:true});
    return root.length === 1 && root[0].name === 'src' && root[0].isDirectory();
  } catch { return false; }
}

// Keep authorization separate from audit counts and from model turns.
// The underlying adapter still checks active session, tool ID and disk paths.
export function pilotToolScope(config, file, metrics) {
  const authorize = config.hooks.PreToolUse[0].hooks[0];
  const target = join(config.cwd,file);
  const guard = async (event,id) => {
    const path = event.tool_input?.file_path;
    if (config.tools.includes(event.tool_name) && typeof path === 'string' &&
        resolve(config.cwd,path) === target) {
      const result = await authorize(event,id);
      if (!result.decision) {
        metrics.tools.push(event.tool_name);
        return result;
      }
    }
    const missing = await missingRootDocument(config,event,id,path);
    if (missing) metrics.missingReads = (metrics.missingReads ?? 0) + 1;
    else metrics.denied = true;
    const reason = missing ? '空工程根目录只有 src，所查文件不存在。' : '仅允许指定页面的读写。';
    return {decision:'block',reason,hookSpecificOutput:{
      hookEventName:'PreToolUse',permissionDecision:'deny',permissionDecisionReason:reason}};
  };
  return {PreToolUse:[{hooks:[guard]}]};
}
// end

export function canFollowUp(status, checkedRevision) {
  return status?.engine === 'workbuddy' && status.state === 'completed' &&
    status.execution === 'completed' && status.changed === true &&
    typeof checkedRevision === 'string' && /^[a-f0-9]{64}$/.test(checkedRevision) &&
    status.revision === checkedRevision && status.lastCompiled === checkedRevision &&
    status.build?.status === 'compiled' && status.build.revision === checkedRevision &&
    status.controls?.attempts === 1 && status.controls.unsettled === false &&
    status.controls.blocked === null && status.usage?.requests === 1 &&
    status.usage.pending === 0 && Number.isFinite(status.usage.credits) &&
    status.usage.credits >= 0 && status.usage.credits < pilotLimits.credits / 2;
}

export function pilotOptions(options, phase) {
  const resume = options?.resume;
  // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy自主改稿验证
  if (!options || (phase === 'first' || phase === 'revision' ? resume != null :
      phase !== 'second' || typeof resume !== 'string' ||
      !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(resume))) throw Error('phase');
  // end
  const tools = ['Read','Write','Edit'];
  // Use the internal SDK timeout. The bundled CLI rejects the forwarded flag.
  return {
    cwd:options.cwd, abortController:options.abortController, environment:'internal',
    // modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy自主改稿验证
    // Backstop for late usage reports. One turn may issue multiple tool calls.
    model:'deepseek-v4.1-flash', ...(resume && {resume}), maxTurns:8,
    // end
    tools, allowedTools:[...tools], hooks:options.hooks, settingSources:[],
    systemPrompt:options.systemPrompt, permissionMode:'dontAsk', strictMcpConfig:true,
    mcpServers:{}, persistSession:true, thinking:{type:'disabled'}, stderr:() => {},
    env:{CODEBUDDY_MAX_RETRIES:'0', CODEBUDDY_MODEL_401_MAX_RETRIES:'0',
      CODEBUDDY_DISABLE_AUTO_MEMORY:'1', DISABLE_AUTOUPDATER:'1'},
  };
}
// end
