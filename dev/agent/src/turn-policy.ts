// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
import type { Delivery } from './authoring-intent.ts';
import type { QueryTool } from './query-tools.ts';

const direct: Partial<Record<Delivery, QueryTool>> = {
// modified by jinlong.feng at 2026-11-25 方案说明与任务进度分离
  'source-setup':'lookup_reference',
  'alarm-rule': 'inspect_alarm_rule',
// end

  'calc-trigger': 'inspect_calc_config',
  'collection-point': 'inspect_collection_setup',
  'point-value': 'read_point_value',
  'source-binding': 'read_source_binding',
  'source-subscription': 'read_source_subscription',
  'alarm-events': 'read_alarm_events',
};
export function primaryTool(kind: Delivery, entry: string) {
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  if (entry === 'smart-client') {
    // modified by jinlong.feng at 2026-12-12 开发助手上线准备
    if (['saved-config','source-binding','variables','collection-point','calc-trigger'].includes(kind)) return 'trace_refs';
    // end
    if (['runtime','point-value'].includes(kind)) return 'read_runtime';
  }
  // end
  if (kind === 'variables') {
    if (['period', 'request', 'calculation'].includes(entry)) return 'inspect_calc_config';
    if (['page', 'client'].includes(entry)) return 'read_client_variables';
    if (entry === 'alarm') return 'find_objects';
  }
  return direct[kind];
}
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
export function evidenceRoutes(entry:string) {
  return [...Object.keys(direct),'variables'].flatMap(kind=>{
    const delivery=kind as Delivery;
    const tool=primaryTool(delivery,entry);
    return tool && tool!=='lookup_reference' ? [{delivery,tool}] : [];
  });
}
// end
const authorTools = new Set<QueryTool>([
  'prepare_solution_script',
  'review_solution_script',
  'inspect_script_environment',
  'check_script_drafts',
  'clarify_calculation_contract',
  'compile_calculation_formula',
  'prepare_calculation',
  'clarify_script_purpose',
]);
const runtimeTools = new Set<QueryTool>([
  'read_alarm_events',
  'read_runtime',
  'read_alarm_samples',
  'inspect_calc_results',
  'read_point_value',
  'read_source_subscription',
]);
const overview: Partial<Record<QueryTool, Delivery>> = {
  plan_solution: 'plan-design',
  inspect_solution_overview: 'solution-overview',
  inspect_project_overview: 'project-overview',
};
const configTools = new Set<QueryTool>([
  'read_object',
  'find_objects',
  'trace_refs',
  'inspect_alarm_rule',
  'inspect_collection_setup',
  'read_source_binding',
  'inspect_calc_config',
  'inspect_control_binding',
  'read_client_variables',
  'inspect_report_dataset',
  'inspect_scene_binding',
  'explain_selected_script',
]);
export function primaryEvidence(kind: Delivery, tool: QueryTool) {
  if (kind === 'runtime')
    return runtimeTools.has(tool) || ['inspect_report_dataset', 'inspect_scene_binding'].includes(tool);
  if (kind === 'saved-config') return configTools.has(tool);
  return true;
}
export function allowsTool(kind: Delivery, entry: string, tool: QueryTool) {
  const primary = primaryTool(kind, entry);
  if (primary) return tool === primary;
  if (overview[tool]) return kind === overview[tool];
  if (tool === 'prepare_custom_alarm') return kind === 'custom-alarm';
  if (authorTools.has(tool)) return kind === 'script';
  if (kind === 'custom-alarm') return tool === 'get_context';
  if (kind === 'concept')
    return [
      'lookup_reference',
      'lookup_calc_runtime',
      'get_context',
      'explain_selected_script',
      'inspect_calc_config',
      'read_object',
    ].includes(tool);
  if (kind === 'saved-config') return configTools.has(tool) || tool === 'get_context';
  if (kind === 'runtime')
    return primaryEvidence(kind, tool) || ['get_context', 'find_objects', 'trace_refs'].includes(tool);
  if (kind === 'script' && runtimeTools.has(tool)) return false;
  return true;
}
// end
