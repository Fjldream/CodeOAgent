// modified by jinlong.feng at 2026-11-24 KF半成品方案接手
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import type { BusinessPlan } from './business-probe.ts';
import type { Store } from './store.ts';
import { optionalRead, type Member, type Reader } from './handoff-catalog.ts';
import { calcList } from './calc-config.ts';
import { captureRoute } from './calc-result.ts';
import type { Center } from './center.ts';
import type { Context } from './shared.ts';

const sections = {
  period: 'periods',
  request: 'APIs',
  system: 'systemScripts',
  condition: 'conditions',
  customFunction: 'functions',
  dataChange: 'dataChanges',
} as const;
type Host = keyof typeof sections;
const digest = (code: string) =>
  createHash('sha256').update(code.replace(/\r\n?/g, '\n').replace(/\n+$/, '')).digest('hex');
// modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
export type DeliveredBody = { host: Host; hashes: (string | null)[] };
// end
export function deliveredBodies(
  results: { host: string; code?: string; phaseBodies?: string[] }[],
): DeliveredBody[] {
  // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
  return results.map(r => ({host: r.host as Host, hashes: (r.phaseBodies ?? [r.code!])
    .map(code => r.host === 'system' && !code ? null : digest(code))}));
  // end
}
export async function scriptProgress(
  reader: Reader,
  store: Store,
  plan: string,
  token: string,
  calc: Member | undefined,
  app: { kind: string; appId: string; nodeId: string } | undefined,
  permitted: (row: any) => Promise<boolean>,
  bridgeKey: string,
) {
  const status = { delivery: '待交付', saved: '待完成', runtime: '待实测', receipts: [] as string[] };
  if (!calc) return status;
// modified by jinlong.feng at 2026-11-26 KF方案与对话管理
  const row = store.db
    .prepare(
      `SELECT r.* FROM runs r JOIN visible_chats c ON c.id=r.chat
    JOIN runs a ON a.id=json_extract(r.evidence,'$.solutionScript.anchor') AND a.chat=r.chat
    WHERE c.plan=? AND r.status='done' AND json_extract(a.evidence,'$.handoffKey') IS NOT NULL
    AND json_extract(r.evidence,'$.solutionScript.target')=? AND json_extract(r.evidence,'$.solutionScript.phase')='delivered'
    ORDER BY r.rowid DESC LIMIT 1`,
    )
    .get(plan, calc.projectId);
// end
  if (!row || !(await permitted(row))) return status;
  status.delivery = 'JS 已交付';
  status.receipts.push('交付轮次 ' + row.id + ' · ' + row.created);
  const checkpoint = JSON.parse(String(row.evidence)).solutionScript;
  const anchor = store.db.prepare('SELECT evidence FROM runs WHERE id=?').get(checkpoint.anchor);
  const sameScope = anchor && JSON.parse(String(anchor.evidence))?.handoffKey === bridgeKey;
  if (!sameScope) status.delivery = '前次 JS 已交付，当前读写目标待复核';
  const bodies = checkpoint.deliveredBodies as DeliveredBody[] | undefined;
  if (!bodies?.length) return status;
  const read = (path: string, params: Record<string, string>) =>
    reader.call(token, path, { ...params, projectId: calc.projectId });
  const saved = new Map<string, string>();
  let complete = true;
  for (const body of bodies) {
    const section = sections[body.host];
    const list = await optionalRead(() => calcList(read, section, '-1'));
    if (!list || list.items.length > 96) {
      complete = false;
      continue;
    }
    const matched: string[][] = [];
    for (const registration of list.items) {
      const scriptId = registration.GUID;
      if (typeof scriptId !== 'string') continue;
      const data = await optionalRead(() => read('/calculation/scriptData', { type: section, scriptId }));
      const phases =
        body.host === 'condition' ? ['in', 'exist', 'out'].map((k) => data?.context?.[k]) : [data?.context];
      if (!phases.every((p) => typeof p === 'string')) continue;
      const hashes = phases.map(digest);
      if (body.host === 'system') {
        // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
        const index = ['应用程序启动时', '应用程序关闭时'].indexOf(String(registration.name).replace(/^系统_/, ''));
        // end
        if (index >= 0 && hashes[0] === body.hashes[index]) matched.push([String(index), scriptId]);
      } else if (JSON.stringify(hashes) === JSON.stringify(body.hashes)) matched.push([body.host, scriptId]);
    }
    const verified =
      body.host === 'system'
        // modified by jinlong.feng at 2026-11-24 KC脚本续写与事件交付
        ? matched.length > 0 && matched.length === body.hashes.filter(Boolean).length && new Set(matched.map(p => p[0])).size === matched.length
        // end
        : matched.length === 1;
    if (!verified) {
      complete = false;
      continue;
    }
    for (const [, id] of matched) status.receipts.push('KF 正文回读 ' + section + ' / ' + id);
    if (body.host === 'period' || body.host === 'request') saved.set(body.host, matched[0][1]);
  }
  if (complete) status.saved = 'KF 已保存';
  const verified = new Set<string>();
  let examinedTarget = false;
  const captures = store.db
    .prepare(
      `SELECT r.* FROM calc_captures r JOIN chats c ON c.id=r.chat
    WHERE c.plan=? AND r.project=? ORDER BY r.rowid DESC LIMIT 64`,
    )
    .all(plan, calc.projectId);
  for (const capture of captures) {
    if (!(await permitted(capture))) continue;
    const proof = JSON.parse(String(capture.result)),
      deps = JSON.parse(String(capture.dependencies));
    const target = deps.find((d: any) => d.projectId === calc.projectId && d.runtimeApp);
    const ctx: Context = JSON.parse(String(capture.context));
// modified by jinlong.feng at 2026-11-26 方案续接与调用样例一致性
    if (!sameScope && app?.kind==='calculation' && target?.runtimeApp===app.appId && target.runtimeNode===app.nodeId &&
        saved.get(String(capture.kind))===capture.script && proof.qualified)
      status.runtime='待复核（读写目标已变化，旧 App 回执仅供追溯）';
    let current = false;
// end
    if (
      !examinedTarget &&
      sameScope &&
      app?.kind === 'calculation' &&
      target?.runtimeApp === app.appId &&
      target.runtimeNode === app.nodeId &&
      capture.kind === 'request' &&
      saved.get('request') === capture.script &&
      proof.qualified &&
      proof.routeSignature &&
      Date.parse(proof.at) >= Date.parse(String(row.created))
    ) {
      examinedTarget = true;
      const route = await optionalRead(() => captureRoute(reader as Center, token, ctx, app.appId));
      const suite: BusinessPlan | undefined = checkpoint.businessSuites?.find(
        (s: BusinessPlan) => s.host === 'request',
      );
      const sample = suite?.samples.find(
        (s) =>
          s.kind === 'normal' &&
          !s.fault &&
          !s.writes.length &&
          isDeepStrictEqual(s.input, proof.observedBusiness?.input) &&
          isDeepStrictEqual(s.response, proof.observedBusiness?.response),
      );
      current = !!sample && route?.signature === proof.routeSignature && route?.digest === proof.digest;
    }
    if (current) verified.add(String(capture.kind));
    status.receipts.push(
      (current ? '目标 App 回包' : '已有采样或历史回执') +
        ' · ' +
        proof.appName +
        ' · ' +
        proof.at +
        ' · ' +
        capture.id,
    );
  }
  if (complete && verified.size === bodies.length) status.runtime = '目标 App 已验证';
  return status;
}
// end
