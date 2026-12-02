// modified by jinlong.feng at 2026-12-01 二维选区属性问答
import type {Context} from './shared.ts';
// modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
import {nativeControlKind} from './editor-control-catalog.ts';
import {editorFieldLabel} from './editor-field-labels.ts';
// end

type PropertyRow = {group: string; name: string};
// modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
export type PropertyPanel = {control: string; name: string; type: string; prototypeName?: string; rows: PropertyRow[]};
// end

function label(value: unknown, max: number): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= max && !/[\p{C}<>]/u.test(value);
}

export function parsePropertyPanel(context: Context, raw: any): PropertyPanel | undefined {
  if (context.kind !== 'page' || !context.control || raw?.control !== context.control ||
      !label(raw.name, 160) || (context.buttonName && context.buttonName !== raw.name) ||
      !(raw.type === '' || label(raw.type, 160)) || !Array.isArray(raw.rows) ||
      !raw.rows.length || raw.rows.length > 512) return;
  const rows: PropertyRow[] = [];
  for (const row of raw.rows) {
    if (!row || !label(row.name, 160) || !(row.group === '' || label(row.group, 160))) return;
    rows.push({group: row.group.trim(), name: row.name.trim()});
  }
  // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
  return {control: context.control, name: raw.name, type: raw.type, rows,
    ...(label(raw.prototypeName,160) && {prototypeName:raw.prototypeName})};
  // end
}

// The fast path handles a single inventory request. Compound questions keep normal turn planning.
// modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
export function asksPropertyList(question: string, name?: string, type?: string, prototype?: string) {
  const normalize = (value: string) => value.replace(/\s+/gu, '').toLowerCase();
  const kind = nativeControlKind(type, prototype);
  let subject = normalize(question).replace(/[?？。！!]+$/u, '')
    .replace(/^(?:请问|麻烦|请)?(?:帮我)?(?:列出|列一下|查看|看一下|看看)?/u, '')
    .replace(/^(?:当前选中的|当前选中|选中的|当前的|当前|这个|该|它的|它)/u, '');
  const aliases = [name, type, type?.split('_').at(-1), prototype, kind?.prototype, kind?.title];
  if (kind?.family) {
    for (const label of [kind.title, kind.prototype, type?.split('_').at(-1)].filter(Boolean)) {
      aliases.push(kind.family + label, kind.family + '的' + label);
    }
  }
  const target = aliases.filter((word): word is string => !!word).map(normalize)
    .sort((left,right) => right.length-left.length).find(word => subject.startsWith(word));
  if (target) subject = subject.slice(target.length);
  return /^(?:控件|组件)?的?(?:都)?(?:(?:有|支持|(?:可以|能|可)?(?:设置|配置|调整))?(?:哪些|什么)|全部|所有)?(?:可(?:配置|设置)的?)?属性(?:列表|清单)?(?:都?有哪些|是什么|有哪些|有什么)?$/u.test(subject);
}
// end
export function propertyAnswer(context: Context, panel?: PropertyPanel) {
  if (!context.control) return '请在二维画布中单选要查看的控件，再查询它的属性。';
  if (!panel) return '已定位到 ' + context.object + ' 的' +
    (context.buttonName ? '控件 ' + context.buttonName : '当前控件') +
    '。这次没有读到与选区一致的属性行。请在右侧打开属性面板，重新单选该控件后再问。';
  const groups = new Map<string, Set<string>>();
  for (const row of panel.rows) {
    const group = row.group || '其他';
    if (!groups.has(group)) groups.set(group, new Set());
    groups.get(group)!.add(row.name);
  }
  // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
  const title = nativeControlKind(panel.type, panel.prototypeName)?.title;
  const typeLabel = [...new Set([title, panel.type].filter(Boolean))].join(' · ');
  const lines = ['当前选中 **' + context.object + ' / ' + panel.name + '**' +
    (typeLabel ? '（' + typeLabel + '）' : '') + '。右侧属性面板列出了以下项目。', ''];
  // end
  for (const [group, names] of groups) {
    const fields = [...names].map(name => {
      // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
      const meaning = editorFieldLabel(panel.type, name);
      // end
      return name + (meaning ? '（' + meaning + '）' : '');
    });
    lines.push('- **' + group + '**　' + fields.join('、'));
  }
  return lines.join('\n');
}
// end
