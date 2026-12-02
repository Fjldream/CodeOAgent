// modified by jinlong.feng at 2026-11-27 数采工具契约与跨轮复用
import { HttpError } from './shared.ts';

export const fieldLabels = {
// modified by jinlong.feng at 2026-11-27 通用对话续问与完整交付
  unit:'工程单位',
// end
  device: '设备', driver: '驱动', register: '寄存器', registerAddress: '点地址',
  registerType: '寄存器类型', conversionType: '点的数据类型（转换类型）', coefficient: '换算系数',
  deviation: '偏差', rawMin: '原始下限', rawMax: '原始上限', engineeringMin: '工程下限',
  engineeringMax: '工程上限', access: '读写方式', sampleValue:'样本值', quality:'样本质量', sourceTime:'样本源时间',
};
type Field = keyof typeof fieldLabels;
export type CollectionFields = Partial<Record<Field, string>>;
export type CollectionFact = {
  ref: string; point: string; projectId: string; at: string; fields: CollectionFields;
  runtimeApp?: string; runtimeNode?: string;
};
export const pointRefSchema = {
  type: 'string', pattern: '^p_[a-f0-9]{12}$', description: '本段对话中已核对点的本机引用。',
};
export function validPointRef(value: unknown): value is string {
  return typeof value === 'string' && /^p_[a-f0-9]{12}$/.test(value);
}
export const monitorSchema = {
  type: 'object', additionalProperties: false, properties: {
    tag: {type: 'string', maxLength: 160, description: '用户提供的完整点名，与 pointRef 二选一。'},
    pointRef: pointRefSchema,
    app: {type: 'string', maxLength: 160, description: '指定实例时填完整名称或标识。'},
  },
};
export type MonitorQuery = {tag?: string; pointRef?: string; app?: string};
export function readMonitorQuery(raw: unknown): MonitorQuery {
  const invalid = () => new HttpError(400, '请提供完整点名或本段点引用，并按需指定实例。');
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid();
  const query: MonitorQuery = {};
  for (const [key, value] of Object.entries(raw)) {
    if (key !== 'tag' && key !== 'pointRef' && key !== 'app') throw invalid();
    if (typeof value !== 'string' || !value.trim() || value.length > 160 || /[\x00-\x1f]/.test(value)) throw invalid();
    if (key === 'pointRef' && !validPointRef(value)) throw invalid();
    query[key] = value.trim();
  }
  if (query.tag && query.pointRef) throw invalid();
  return query;
}
export function publicFact(fact: CollectionFact) {
  return {pointRef: fact.ref, fields: Object.keys(fact.fields), source: fact.runtimeApp ? 'monitor_observation' : 'saved_configuration', readAt: fact.at, scope: fact.runtimeApp ? 'historical_sample' : 'saved_settings', provesCurrentState:false};
}

// end
