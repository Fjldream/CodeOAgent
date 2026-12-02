// modified by jinlong.feng at 2026-11-24 KF自定义报警脚本与对话收尾
import { parse } from 'acorn';
import type { Center } from './center.ts';
import { HttpError, type Context } from './shared.ts';

const editor = '报警工程 → 自定义报警 → 对应分组；双击报警项打开脚本编辑器。';
const nativeName = /^\$?[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*$/u;
export const customAlarmSchema = {
  type: 'object', additionalProperties: false,
  properties: {
    scope: {type:'string',enum:['current','previous','choose'],description:'已确认目标为当前报警工程选 current；用户指前面讨论的报警工程选 previous；目标工程仍有歧义选 choose。'},
    points: {type: 'array', maxItems: 12, items: {type: 'string'}, description: '用户本轮或已确认任务明确指定的完整词典点名。不要猜。'},
    item: {type:'string', description:'仅当用户要求读取已保存脚本时填写其指明的自定义报警项名。'},
// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
    condition: {type:'string', description:'逐字复制本轮或已指明历史中完整的判断条件，保留数字、空格及比较关系。只有单一阈值时条件变假即恢复，用户无需另给恢复条件。只有点名而没有条件时留空。'},
// end
    expression: {type:'string', description:'根据原话编写单个 JS 布尔表达式，可组合比较、算术和布尔逻辑，以 $Alarm.点名 直接读取。比较为假即恢复。不同恢复阈值、保持状态或延时不能伪装为单个比较。'},
    needsState: {type:'boolean', description:'客户要求依赖之前报警状态的滞回、计时或序列检测时填 true。'},
  },
};
export function customAlarmQuery(raw: unknown) {
  const input = (raw ?? {}) as Record<string, unknown>;
  if (typeof input !== 'object' || Array.isArray(input) ||
      Object.keys(input).some(k => !Object.hasOwn(customAlarmSchema.properties,k)))
    throw new HttpError(400,'自定义报警参数无效。');
  const scope = input.scope;
  if (scope !== undefined && !['current','previous','choose'].includes(String(scope))) throw new HttpError(400,'报警工程目标无效。');
  const points = input.points ?? [];
  if (!Array.isArray(points) || points.length > 12 || points.some(p => typeof p !== 'string' || !p.trim() || p.length > 160))
    throw new HttpError(400,'请提供完整词典点名。');
  if (input.needsState !== undefined && typeof input.needsState !== 'boolean') throw new HttpError(400,'报警状态参数无效。');
  function field(k: string, limit: number) {
    const v = input[k] ?? '';
    if (typeof v !== 'string' || v.length > limit) throw new HttpError(400,'报警脚本参数过长或无效。');
    return v.trim();
  }
  return {scope,points:[...new Set<string>(points)],item:field('item',160),condition:field('condition',600),
    expression:field('expression',900),needsState:input.needsState === true};
}

// The native dependency index only observes literal $Alarm.name references. Walk a
// restricted expression tree without running model code or exposing the native request API.
export function alarmPredicate(expression: string, points: string[], condition: string) {
  const tree = parse('(' + expression + '\n)',{ecmaVersion:2022,onComment:() => { throw Error('表达式中不应包含注释。'); }});
  const statement = tree.body[0];
  if (tree.body.length !== 1 || statement.type !== 'ExpressionStatement') throw Error('需要单个判断表达式。');
  const seen = new Set<string>();
  function visit(node: any): 'value'|'boolean' {
    if (node.type === 'MemberExpression' && !node.computed && !node.optional && node.object.type === 'Identifier' &&
        node.object.name === '$Alarm' && node.property.type === 'Identifier' && points.includes(node.property.name)) {
      seen.add(node.property.name);
      return 'value';
    }
    if (node.type === 'Literal') {
      if (typeof node.value === 'boolean') return 'boolean';
      if (typeof node.value === 'number' && Number.isFinite(node.value) &&
          condition.match(/\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)?.some(n => Number(n) === node.value)) return 'value';
      if (typeof node.value === 'string' && node.value && condition.includes(node.value)) return 'value';
    }
    if (node.type === 'UnaryExpression') {
      const kind = visit(node.argument);
      if (node.operator === '!' && kind === 'boolean') return 'boolean';
      if (['-','+'].includes(node.operator) && kind === 'value') return 'value';
    }
    if (node.type === 'BinaryExpression' || node.type === 'LogicalExpression') {
      const left = visit(node.left), right = visit(node.right);
      if (['&&','||'].includes(node.operator) && left === 'boolean' && right === 'boolean') return 'boolean';
      if (['===','!==','>','>=','<','<='].includes(node.operator)) return 'boolean';
      if (['+','-','*','/','%'].includes(node.operator) && left === 'value' && right === 'value') return 'value';
    }
    throw Error('表达式仅支持已核对点位和已说明条件的布尔判断。');
  }
  if (visit(statement.expression) !== 'boolean' || points.some(p => !seen.has(p))) throw Error('脚本须根据全部指定点返回布尔值。');
  // Reproduce the native dependency extraction, including its exact dot notation.
  const deps = new Set([...expression.matchAll(/\$Alarm\.(\$?[A-Za-z_\u4e00-\u9fa5][\w\u4e00-\u9fa5]*)/g)].map(m=>m[1]));
  if (deps.size !== seen.size || [...seen].some(p => !deps.has(p))) throw Error('点名写法无法在 KF 注册变化触发。');
  return 'return (' + expression + ');';
}

export function alarmScriptTarget(entry:Context, history:ReadonlyMap<string,Context>, scope:unknown) {
  if (scope === 'choose') return undefined;
  if (entry.kind === 'alarm' && scope !== 'previous') return entry;
  // A log page and other non-alarm editors have no current alarm target of their own.
  // Continue the single authorized alarm project already attached to the conversation.
  return history.size === 1 ? history.values().next().value : undefined;
}

// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
// A single literal comparison has an exact native equivalent. Accept only a complete user
// condition; compound predicates, delayed alarms and separate recovery conditions use the normal validator.
function directThreshold(words: string[], point: string) {
  const operators: Record<string,string> = {超过:'>',高于:'>',大于:'>',低于:'<',小于:'<',达到:'>=',至少:'>=',不低于:'>=',不超过:'<=',至多:'<=',不高于:'<=',大于等于:'>=',小于等于:'<='};
  for (const message of words.slice().reverse()) {
    if (/^(?:那|这个|那这个)?脚本(?:该|要)?(?:怎么|如何)写[？?。]*$/.test(message.trim())) continue;
    const clauses = message.trim().split(/[，,。！？!?；;]/).map(s=>s.trim()).filter(Boolean);
// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
    // A false predicate restores a stateless KF alarm. Only an explicit complement can be
    // discarded here; hysteresis, delay and additional conditions still need full validation.
    if (/^(?:否则|其余情况|其他情况|条件不成立时)(?:就|则)?(?:自动)?恢复(?:正常)?$/.test(clauses.at(-1)??'')) clauses.pop();
    const condition=clauses.pop();
// end

// modified by jinlong.feng at 2026-11-25 方案层逐轮意图与取证
    // Allow a separate request for the script before the literal predicate. A preceding
    // predicate, timing qualifier or state requirement must remain part of the model's full expression.
    const isScriptRequest = (s:string) => /(?:新增|新建|创建|写|添加).*自定义报警/.test(s) &&
      !/(?:当|如果|只有|持续|延时|延迟|恢复|平均|变化|或者|并且|同时|前提|仅在|超过|低于|小于|大于|[<>!=&|])/.test(s);
    if (!condition || !clauses.every(isScriptRequest)) return;
// end
    const match = /^(?:如果|当)?\s*(.*?)\s*(大于等于|小于等于|不低于|不超过|不高于|超过|高于|大于|低于|小于|达到|至少|至多)\s*(-?(?:0|[1-9]\d*)(?:\.\d+)?)(?:时)?\s*(?:就|则|便|会)?(?:(?:触发|产生|发生)(?:报警|告警)?|报警|告警)$/.exec(condition);
    if (!match || !Number.isFinite(Number(match[3]))) return;
    const operand = match[1].trim();
    if (operand && operand!==point && operand!=='$Alarm.'+point) return;
    if (!operand && !message.includes(point) && words.length===1) return;
    return {expression:'$Alarm.'+point+' '+operators[match[2]]+' '+match[3],condition:message};
  }
}
// end
export async function customAlarmScript(
  reader: Pick<Center,'require'|'call'>, token: string, ctx: Context | undefined,
  args: ReturnType<typeof customAlarmQuery>, userWords: string[],
) {
  function reply(status: string, text: string) { return {status,text}; }
  if (!ctx || ctx.kind !== 'alarm') return reply('target','已确定要在报警工程编写自定义报警。请打开目标报警工程并继续同一段对话，以便核对该工程的词典点和脚本。');
  await reader.require(token,ctx);
  const guid = ctx.projectId;
  const stated = (value: string) => !!value && userWords.some(q => q.includes(value));
  if (args.item) {
    if (!stated(args.item)) return reply('item','要回读哪个自定义报警项的脚本？请给出报警项名称。');
    const rows = await reader.call(token,'/alarm/customConfig',{guid, groupId:'alarmRoot'});
    if (!Array.isArray(rows)) throw new HttpError(502,'自定义报警项列表未能回读。');
    const matches = rows.filter(r => r?.name === args.item && typeof r.id === 'string');
    if (matches.length !== 1) return reply('item','当前工程没有唯一匹配的自定义报警项「'+args.item+'」。请核对名称。');
    const body = await reader.call(token,'/alarm/customScript',{guid,alarmItemId:matches[0].id});
    if (typeof body !== 'string') throw new HttpError(502,'自定义报警脚本正文未能回读。');
    return reply('saved',body.trim() ? '已从 KF 回读自定义报警项「'+args.item+'」的脚本。\n\n```javascript\n'+body+'\n```\n\n目标 App 运行待验证。' : '已找到自定义报警项「'+args.item+'」，脚本正文为空，待配置。');
  }
  const rows = await reader.call(token,'/alarm/allTags',{guid});
  if (!Array.isArray(rows)) throw new HttpError(502,'自定义报警编辑器的词典点列表未能回读。');
  // Match complete identifiers only, so e.g. PRESS never selects PRESS_A.
  const latest = userWords.at(-1) ?? '';
  const mentioned = new Set(latest.match(/\$?[A-Za-z_][\w]*/g) ?? []);
  const points = args.points.length ? args.points : [...new Set<string>(rows.map(r=>r?.Name).filter(p=>mentioned.has(p)))];
  if (!points.length) return reply('point',editor+'\n要监测哪个词典点，什么情况下报警和恢复？');
  for (const p of points) {
    const exact = /^[A-Za-z_$][\w$]*$/.test(p)
      ? userWords.some(q => (q.match(/\$?[A-Za-z_][\w$]*/g) ?? []).includes(p))
      : stated(p);
    if (!exact) return reply('point','请确认要引用的词典点名，再核对报警条件。');
    const matches = rows.filter(r => r?.Name === p);
    if (!matches.length) return reply('missing','当前报警工程的词典里未找到「'+p+'」。请先核对词典点名和数据源映射。');
    if (matches.length > 1 || !nativeName.test(p)) return reply('ambiguous','「'+p+'」无法唯一映射为自定义报警脚本的点引用，请核对词典名称。');
  }
  const refs = points.map(p=>'$Alarm.'+p);
  const head = '已核对当前报警工程词典，脚本可读取 '+refs.map(r=>'`'+r+'`').join('、')+'。';
  if (args.needsState) return reply('state',head+'\n该宿主每次按当前点值返回真假，独立触发和恢复阈值之间需要保留状态。请确认是否有可读取的状态点；延时也可在报警项配置中设置。');
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
  const predicate = points.length===1 ? directThreshold(userWords,points[0]) : undefined;
  const expression = predicate?.expression ?? args.expression;
  const condition = predicate?.condition ?? args.condition;
  if (!expression || !stated(condition)) return reply('condition',head+'\n'+points.join('、')+' 在什么条件下触发报警，又在什么条件下恢复？');
  let code: string;
  try { code = alarmPredicate(expression,points,condition); }
// end
  catch { return reply('unsupported',head+'\n当前条件尚未得到可验证的布尔表达式。请确认点值类型和具体触发、恢复关系。'); }
// modified by jinlong.feng at 2026-11-25 自定义报警任务分流与精简答复
  return reply('draft','```javascript\n'+code+'\n```\n\n条件为真时触发，为假时恢复。\n\n在「报警工程 → 自定义报警」选择分组，新建或双击已有报警项，打开脚本编辑器后粘贴并保存。目标 App 运行待实测。');
// end
}
// end
