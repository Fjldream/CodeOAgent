// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
import { projectSources } from '../../../dev/ai-client/src/project-sources.mjs';

export function registeredPointChoices(bindings, directory) {
  const kinds = Array.isArray(bindings.dataSources)
    ? ['point'] : ['point', 'history', 'liveAlarm', 'alarmArchive'];
  const refs = new Set(projectSources(bindings).flatMap(row => kinds.map(kind => row[kind]?.ref)).filter(Boolean));
  return directory.filter(row => refs.has(row.id));
}

function sourceName(item) {
  return item.projectName && item.projectName !== item.name ? item.projectName + ' / ' + item.name : item.name;
}

export function sourceOptionLabel(item, options) {
  const name = sourceName(item);
  return options.some(other => other.id !== item.id && sourceName(other) === name)
    ? name + ' · ' + (item.appId || item.id) : name;
}

export function sourceBindingsForSave(bindings, dataSources, replaceLegacyAlarm) {
  if (!Array.isArray(bindings.dataSources) && bindings.alarm) {
    if (replaceLegacyAlarm !== true) throw Error('请先确认原预置报警绑定的切换。');
    return {...bindings, alarm:null, dataSources};
  }
  return {...bindings, dataSources};
}

export function sourceVariables(bindings, source) {
  return (bindings.variables || []).filter(variable =>
    variable.appId === source.appId || (source.point?.ref && variable.sourceId === source.point.ref));
}

export function mergeSavedSourceBindings(working, beforeSave, confirmed) {
  const merged = {...confirmed};
  for (const key of new Set([...Object.keys(beforeSave), ...Object.keys(working)])) {
    if (key === 'dataSources' || JSON.stringify(beforeSave[key]) === JSON.stringify(working[key])) continue;
    if (Object.hasOwn(working, key)) merged[key] = working[key];
    else delete merged[key];
  }
  return merged;
}
// end
