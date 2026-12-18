// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
import {createHmac} from 'node:crypto';
import {realpath} from 'node:fs/promises';
import {assertModelAvailable, validModelId} from './protocol.mjs';
import {lookupWorkBuddySession} from './session.mjs';

const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);

function snapshot(state, problem) {
  if (!state || state.loginRequired || problem || !digest(state.owner) || !digest(state.subject) ||
      typeof state.revision !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(state.revision))
    throw Error('login');
  if (!Array.isArray(state.models) || !state.models.length ||
      state.models.some(row => !validModelId(row?.id))) throw Error('catalog');
  // Bind a change detector to this KF owner and authorization. The personal
  // account digest and account HOME never cross the worker socket.
  const bindingTag = createHmac('sha256', state.subject)
    .update(JSON.stringify(['studio-binding', state.owner, state.revision])).digest('hex');
  return {bindingTag, revision:state.revision, models:state.models.map(({id}) => ({id, name:id}))};
}

// Runs inside the worker's existing exclusive section. A cold worker can check
// the saved binding without triggering status(), login or a model request.
export async function inspectStudioSlot({job, state, problem, home, signal, inspect}) {
  const {command, owner, bindingTag, revision, model, runId, fingerprint, sessionId} = job;
  if (!digest(owner) || owner !== state?.owner) throw Error('owner');
  const keys = command === 'studio-snapshot' ? ['command', 'owner'] :
    ['command', 'owner', 'bindingTag', 'revision', 'model', 'runId', 'fingerprint', 'sessionId'];
  if (Object.keys(job).some(key => !keys.includes(key))) throw Error('input');
  signal.throwIfAborted();
  const saved = snapshot(state, problem);
  if (command === 'studio-snapshot') return saved;
  if (command !== 'studio-check' || !digest(fingerprint) || typeof runId !== 'string' ||
      !/^[a-f0-9]{32}$/.test(runId) || (sessionId !== null && (typeof sessionId !== 'string' ||
        !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(sessionId)))) throw Error('input');
  if (bindingTag !== saved.bindingTag || revision !== saved.revision) throw Error('selection');
  assertModelAvailable(saved.models, model);
  let session = 'none';
  if (sessionId !== null) {
    // systemd may expose the worker's StateDirectory through a private alias.
    // Only resolve the service-owned HOME here, never a path supplied by KF.
    const present = await lookupWorkBuddySession({home:await realpath(home), sessionId, runId,
      preflight:{fingerprint, executable:false}});
    signal.throwIfAborted();
    if (present !== true && present !== false) throw Error('selection');
    session = present ? 'present' : 'missing';
  }
  // A passive check must not set the old worker's verified flag. A transport
  // can be injected only at construction, never by an HTTP or socket request.
  if (inspect) {
    const current = await inspect(signal);
    signal.throwIfAborted();
    if (current?.subject !== state.subject || current.problem) throw Error('login');
    assertModelAvailable(current.models, model);
  }
  return {version:1, bindingTag, revision, model, fingerprint, runId, session,
    identity:inspect ? 'matched' : 'stored', executable:false};
}
// end
