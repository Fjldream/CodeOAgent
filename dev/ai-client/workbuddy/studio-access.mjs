// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接
import {constants, closeSync, fstatSync, openSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {preflightWorkBuddy} from './permissions.mjs';

function requireAccess(condition, code) {
  if (!condition) throw Object.assign(Error('WorkBuddy 开发环境核对未通过。'), {code});
}

// This read-only path never allocates a new slot or populates the online cache.
// A duplicate assignment or unreadable slot makes ownership ambiguous.
function existingSlot(directory, count, owner) {
  let slot;
  for (let index = 1; index <= count; index++) {
    let handle;
    try {
      handle = openSync(join(directory, 'wb-slot-' + index),
        constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
      const file = fstatSync(handle);
      requireAccess(file.isFile() && file.nlink === 1 && file.uid === process.getuid() &&
        (file.mode & 0o777) === 0o600 && file.size === 64, 'slot');
      const stored = readFileSync(handle, 'utf8');
      requireAccess(/^[0-9a-f]{64}$/.test(stored), 'slot');
      if (stored === owner) {
        requireAccess(!slot, 'slot');
        slot = index;
      }
    } catch (error) {
      if (error.code !== 'ENOENT' || handle !== undefined) requireAccess(false, 'slot');
    } finally {
      if (handle !== undefined) closeSync(handle);
    }
  }
  requireAccess(slot, 'slot');
  return slot;
}

// Only a service-provided scope reader can refresh the KF actor, project and
// live development rights. No HTTP endpoint accepts these capabilities.
// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
// modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
export async function inspectStudioAccess({directory, count, policy, sign, call}, request, dispatch) {
  // end
  // end
  const {readScope, selection, signal, runId, sessionId = null, previous} = request;
  requireAccess(typeof readScope === 'function' && Number.isInteger(count) && count >= 1 && count <= 64 &&
    typeof runId === 'string' && /^[a-f0-9]{32}$/.test(runId) &&
    (sessionId === null || (typeof sessionId === 'string' && previous)) &&
    Object.keys(request).every(key => ['readScope','selection','signal','runId','sessionId','previous'].includes(key)),
    'input');
  const checkScope = async () => {
    signal?.throwIfAborted();
    const {actor, project, canDevelop} = await readScope();
    signal?.throwIfAborted();
    requireAccess(canDevelop === true && project?.deleted === false && project.template === 2 &&
      actor?.tenant === project.tenant && [actor.tenant, actor.userId, project.projectId].every(value =>
        typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value)), 'project');
    const rules = policy(actor);
    requireAccess(rules.installed === true && rules.studio === true && rules.accountModels === true, 'policy');
    const owner = sign(['workbuddy', actor.tenant, actor.userId]);
    return {actor, project, canDevelop, policy:rules, slotOwner:owner, slot:existingSlot(directory, count, owner)};
  };
  const initial = await checkScope();
  const {slot, slotOwner:owner} = initial;
  const projectId = initial.project.projectId;
  const revision = initial.policy.revision;
  const saved = await call(slot, {command:'studio-snapshot', owner}, signal);
  requireAccess(saved && typeof saved.bindingTag === 'string' && Array.isArray(saved.models), 'binding');
  const binding = {owner, subject:saved.bindingTag, revision:saved.revision, models:saved.models};
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  // Only a legacy dispatch that did not send a model has a fixed choice.
  // Both the old and new choices pass the same live signature and scope checks.
  const fixedModel = selection === undefined && dispatch?.legacyModel;
  const chosen = fixedModel ? {
    id:'wb_' + sign([owner,fixedModel]).slice(0,24),
    version:sign([owner,fixedModel,saved.revision,revision,'studio']),
    provider:'workbuddy',modelId:fixedModel,
  } : selection;
  // end
  // end
  async function verify(last) {
    const current = await checkScope();
    requireAccess(current.slot === slot && current.slotOwner === owner && current.project.projectId === projectId &&
      current.policy.revision === revision, 'changed');
    // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
    return preflightWorkBuddy({...current, slotCount:count, sign, selection:chosen, entry:'studio',
      // end
      binding, ...(last !== undefined && {previous:last})});
  }
  const checked = await verify(previous);
  const reply = await call(slot, {command:'studio-check', owner, bindingTag:saved.bindingTag,
    revision:checked.revision, model:checked.model, fingerprint:checked.fingerprint, runId, sessionId}, signal);
  requireAccess(reply?.version === 1 && reply.executable === false && reply.bindingTag === saved.bindingTag &&
    reply.fingerprint === checked.fingerprint && reply.runId === runId && reply.model === checked.model &&
    reply.revision === checked.revision && ['stored','matched'].includes(reply.identity) &&
    (sessionId === null ? reply.session === 'none' : ['present','missing'].includes(reply.session)), 'receipt');
  const confirmed = await verify(checked);
  // modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  if (dispatch) {
    // end
    requireAccess(sessionId === null || reply.session === 'present','session');
    return {preflight:confirmed,owner,bindingTag:saved.bindingTag,recheck:() => verify(confirmed)};
  }
  // end
  return Object.freeze({preflight:confirmed, identity:reply.identity, session:reply.session, executable:false});
}
// end
