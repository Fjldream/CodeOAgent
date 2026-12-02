// modified by jinlong.feng at 2026-12-02 智能客户端空工程开发
import { createHash } from 'node:crypto';
// modified by jinlong.feng at 2026-12-02 智能客户端工程变量
import { fieldReader } from './field-data.mjs';
import { createVariableDirectory } from './project-variables.mjs';
// end
import { ClientError } from '../src/project-store.mjs';

export const emptyBindings = () => ({schema:2, pressure:null, alarm:null});

export function createBindingCatalog(settings, WebSocket, call) {
  const profiles = settings.bindingSources ?? [{sources:settings.sources, bindings:settings.defaultBindings}];
  const byKind = {pressure:new Map(), alarm:new Map()};
  for (const {sources,bindings} of profiles) {
    const reader = fieldReader({...settings,sources},WebSocket,call);
    for (const kind of ['pressure','alarm']) {
      const specs = Array.isArray(bindings[kind]) ? bindings[kind] : [bindings[kind]];
      const targets = kind === 'pressure' ? [sources.point] : [sources.alarm,sources.events];
      for (const binding of specs.filter(Boolean)) {
        const identity = [kind, targets.map(t => [t.projectId,t.appId]),binding.source || binding.serverId,binding.tag,binding.tagId];
        const ref = createHash('sha256').update(JSON.stringify(identity)).digest('hex');
        const meta = {ref, label:binding.label || binding.tag, tag:binding.tag, unit:binding.unit || '',
          source:targets[0].name, projectId:targets[0].projectId, appId:targets[0].appId};
        byKind[kind].set(ref,{meta,binding:{...binding,ref},targets,reader});
      }
    }
  }
  async function candidates(actor) {
    const result = {pressure:[], alarm:[]};
    const checked = new Map();
    for (const [kind, entries] of Object.entries(byKind)) {
      for (const item of entries.values()) {
        const key = JSON.stringify(item.targets);
        if (!checked.has(key)) {
          try { await item.reader.permit(actor.token,item.targets); checked.set(key,true); }
          catch (error) {
            if (!(error instanceof ClientError) || ![403,409].includes(error.status)) throw error;
            checked.set(key,false);
          }
        }
        if (checked.get(key)) result[kind].push(item.meta);
      }
    }
    return result;
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
  const variables = createVariableDirectory(settings,call);
  async function resolve(actor, refs, includeVariables = true) {
  // end
    if (refs?.schema !== 2) throw new ClientError(400,'绑定版本无效。');
    const bindings = emptyBindings(), items = {};
    for (const kind of ['pressure','alarm']) {
      if (refs[kind] === null) continue;
      const item = byKind[kind].get(refs[kind]?.ref);
      if (!item) throw new ClientError(409,'所选来源已变化，请重新选择。');
      await item.reader.permit(actor.token,item.targets);
      bindings[kind] = item.binding;
      items[kind] = item;
    }
    // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
    if (includeVariables && Object.hasOwn(refs,'variables')) bindings.variables = await variables.resolve(actor,refs.variables);
    return {bindings,items};
    // end
  }
  async function read(actor, refs) {
    // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
    const {bindings,items} = await resolve(actor,refs,false);
    const result = {point:null,events:[]};
    if (refs.variables?.length) result.variables = await variables.read(actor,refs.variables);
    // end
    if (items.pressure) {
      try { result.point = await items.pressure.reader.pointValue(actor.token,bindings.pressure); }
      catch { result.pointError = '所选 KF 点暂不可读。'; }
    } else result.pointError = '尚未绑定点位。';
    if (items.alarm) Object.assign(result,items.alarm.reader.alarmEvents(actor.token,bindings.alarm));
    else result.alarmError = '尚未绑定报警。';
    return result;
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端工程变量
  // modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
  return {candidates,resolve,read,history:variables.history,variableDirectory:variables.directory,additionalVariables:variables.resolve};
  // end
  // end
}
// end
