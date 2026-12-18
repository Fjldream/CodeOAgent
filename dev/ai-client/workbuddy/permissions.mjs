// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy运行环境与权限
import {timingSafeEqual} from 'node:crypto';
import {validModelId} from './protocol.mjs';

const resource = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/.test(value);
const revision = value => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,127}$/.test(value);
const digest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const matches = (value, expected) => digest(value) && timingSafeEqual(Buffer.from(value), Buffer.from(expected));
const record = value => value !== null && typeof value === 'object' &&
  [null, Object.prototype].includes(Object.getPrototypeOf(value)) &&
  Object.values(Object.getOwnPropertyDescriptors(value)).every(field => Object.hasOwn(field, 'value'));

class PermissionError extends Error {
  constructor(code) {
    super('WorkBuddy 离线权限核对未通过。');
    this.code = code;
  }
}

function requireCheck(condition, code) {
  if (!condition) throw new PermissionError(code);
}

function inspect(input) {
  requireCheck(record(input) && typeof input.sign === 'function', 'input');
  const {actor, project, canDevelop, entry, policy, selection, slot, slotCount, slotOwner, binding, sign} = input;
  const signature = fields => {
    const value = sign(fields);
    requireCheck(digest(value), 'input');
    return value;
  };

  requireCheck(record(actor) && resource(actor.userId) && resource(actor.tenant) &&
    record(project) && project.tenant === actor.tenant && resource(project.projectId) &&
    project.template === 2 && project.deleted === false && canDevelop === true, 'project');
  requireCheck(entry === 'studio' && record(policy) && policy.installed === true &&
    policy.studio === true && (Object.hasOwn(policy, 'accountModels') ? policy.accountModels : policy.flash) === true &&
    revision(policy.revision) && (policy.tenant === undefined || policy.tenant === actor.tenant), 'policy');

  // Mirror the KF catalogue signatures. The slot owner identifies the KF user.
  // The worker's subject is already the digest of the SDK account identifier.
  const owner = signature(['workbuddy', actor.tenant, actor.userId]);
  requireCheck(Number.isInteger(slotCount) && slotCount >= 1 && slotCount <= 64 &&
    Number.isInteger(slot) && slot >= 1 && slot <= slotCount && matches(slotOwner, owner), 'slot');
  requireCheck(record(binding) && matches(binding.owner, owner) && digest(binding.subject) &&
    revision(binding.revision) && (binding.slot === undefined || binding.slot === slot), 'binding');
  requireCheck(['busy', 'pending'].every(key => !Object.hasOwn(binding, key) || binding[key] === false), 'busy');
  requireCheck(['loginRequired', 'revoked', 'expired'].every(key => !Object.hasOwn(binding, key) || binding[key] === false) &&
    ['connected', 'verified'].every(key => !Object.hasOwn(binding, key) || binding[key] === true) &&
    (!Object.hasOwn(binding, 'problem') || binding.problem === '') && !Object.hasOwn(binding, 'error'), 'binding');

  // Older proxies only preserve id/version/effort. Always verify the studio
  // signature, even if optional display fields have been stripped.
  requireCheck(record(selection) && typeof selection.id === 'string' && /^wb_[a-f0-9]{24}$/.test(selection.id) &&
    (selection.provider === undefined || selection.provider === 'workbuddy') &&
    (selection.effort === undefined || selection.effort === '') &&
    (selection.image === undefined || selection.image === false) &&
    (input.image === undefined || input.image === false), 'selection');
  requireCheck(Array.isArray(binding.models), 'binding');
  const ids = new Set();
  let model;
  for (const row of binding.models) {
    requireCheck(record(row) && validModelId(row.id) && typeof row.name === 'string' &&
      row.name.trim() && !ids.has(row.id), 'binding');
    ids.add(row.id);
    if (selection.id === 'wb_' + signature([owner, row.id]).slice(0, 24)) {
      requireCheck(!model, 'selection');
      model = row.id;
    }
  }
  requireCheck(model && (selection.modelId === undefined || selection.modelId === model) &&
    matches(selection.version, signature([owner, model, binding.revision, policy.revision, entry])), 'selection');

  const fingerprint = signature(['workbuddy-studio-preflight', owner, project.projectId, slot,
    binding.subject, model, binding.revision, policy.revision]);
  if (Object.hasOwn(input, 'previous')) {
    const {previous} = input;
    requireCheck(record(previous) && previous.executable === false && previous.slot === slot &&
      previous.model === model && previous.revision === binding.revision &&
      matches(previous.fingerprint, fingerprint), 'changed');
  }
  return Object.freeze({slot, model, revision:binding.revision, fingerprint, executable:false});
}

// Server-only snapshots. Supply a fresh project guard result on every check
// and the saved previous result on resume. Offline checks cannot acquire the
// worker lock or establish that the SDK is still logged into this account.
export function preflightWorkBuddy(input) {
  try {
    return inspect(input);
  } catch (error) {
    if (error instanceof PermissionError) throw error;
    throw new PermissionError('input');
  }
}
// end
