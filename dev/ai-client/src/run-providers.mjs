// modified by jinlong.feng at 2026-12-17 智能客户端工作台与开发引擎接入
import {createRunCore} from './run-core.mjs';
import {createOpenCodeEngine} from './run-opencode.mjs';
import {createWorkBuddyEngine} from './run-workbuddy.mjs';

// Only the service can bind transports. There is deliberately no implicit
// transport, credential lookup, provider fallback or process launch here.
export function createProviderRuns({openCode,workBuddy,preview,limits,onError},simulation = false) {
  const engines = {};
  if (openCode) engines.opencode = createOpenCodeEngine(openCode);
  if (workBuddy) engines.workbuddy = createWorkBuddyEngine(workBuddy);
  if (!Object.keys(engines).length) throw new TypeError('尚未配置开发引擎传输。');
  // modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
  // Allow large, multi-page edits without per-page approvals. These ceilings
  // apply to the whole task or invocation, independent of the page count.
  const policy = {concurrency:4,attempts:128,requests:1024,idleMs:180000,
    durationMs:1800000,maxOutputBytes:4194304,...limits};
  const core = createRunCore({engines,preview,limits:policy,onError});
  // end
  const mode = simulation ? 'simulation' : 'provider';
  return {project:scope => core.project({...scope,runMode:mode}),
    capabilities:Object.freeze({engines:Object.freeze(Object.keys(engines)),simulation,mode})};
}
// end
