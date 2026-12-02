// modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
import type { Context } from './shared.ts';

export type AppObservation = {
  appId: string;
  nodeId: string;
  name: string;
  // modified by jinlong.feng at 2026-11-23 KF发布与运行页面版本核对
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
  nodeLabels?:string[];
// end
  configuredVersion?: string;
  deployed: string;
  // end
  process: string;
};
// modified by jinlong.feng at 2026-11-21 KF单节点运行画面核对
export function permittedInstances(data: any, context: Context, type: number) {
  const result: Pick<AppObservation, 'appId' | 'nodeId' | 'name' | 'nodeLabels'>[] = [];
  if (!Array.isArray(data?.nodeProApp) || !Array.isArray(data?.appResource)) return result;
  for (const app of data.appResource) {
    if (app?.projectId !== context.projectId || app.projectType !== type || app.canOperate !== true) continue;
    const nodes = data.nodeProApp.filter((n: any) => n.appPros?.some((p: any) => p.appId === app.appId));
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
    if(nodes.length!==1)continue;
    const nodeId=nodes[0].nodeId;
    const info=Array.isArray(data.nodeResource)?data.nodeResource.filter((n:any)=>n.nodeId===nodeId):[];
    const labels=info.length===1?[info[0].nodeName,info[0].address].filter(v=>typeof v==='string' && v):[];
    result.push({appId:app.appId,nodeId,name:app.appName,...(labels.length && {nodeLabels:labels})});
// end

  }
  return result;
}
export function appObservations(data: any, status: any[], context: Context, type: number): AppObservation[] {
  const observations: AppObservation[] = [];
  if (!Array.isArray(status)) return observations;
  for (const app of permittedInstances(data, context, type)) {
    const states = status.filter((row) => row.appId === app.appId);
    if (states.length !== 1) continue;
    // modified by jinlong.feng at 2026-11-23 KF发布与运行页面版本核对
    const state = states[0];
    const matching = data.appResource.filter(
      (item: any) =>
        item.appId === app.appId &&
        item.projectId === context.projectId &&
        item.projectType === type &&
        item.canOperate === true,
    );
    const version = matching.length === 1 ? matching[0].projectVersion : null;
    // end
    if (state.nodeId != null && state.nodeId !== app.nodeId) continue;
    observations.push({
      // modified by jinlong.feng at 2026-11-23 KF发布与运行页面版本核对
      ...app,
      ...(typeof version === 'string' &&
        version.trim() &&
        version.length <= 128 && { configuredVersion: version }),
      // end
      // end
      deployed: state.appDeployStatus === 1 ? '已部署' : state.appDeployStatus === 0 ? '未部署' : '未知',
      process:
        state.appStatus === 'running'
          ? '运行中'
          : [0, '0', 'stopped', 'stop', 'idle'].includes(state.appStatus)
            ? '未运行'
            : '未知',
    });
  }
  return observations;
}
// end
// modified by jinlong.feng at 2026-12-01 对象核对与交付验收
export type AppTarget={app:string;node?:string};
export function appTarget(words:string,raw?:unknown):AppTarget|undefined {
  const stated=(v:unknown):v is string=>typeof v==='string' && v.length>0 && v.length<=180 && words.includes(v);
  const target=raw as Partial<AppTarget>|undefined;
  // Literal names following App are also retained when intent extraction omits the identifier.
  const quoted=words.match(/(?:App|实例)\s*(?:名(?:称)?为|名为|[：:])?\s*[「“"]([^」”"\n]{1,80})[」”"]/iu)?.[1];
  const literal=words.match(/(?:\bApp\b|实例)\s*(?:名(?:称)?为|名为|[：:])?\s*[「“"`]?([A-Za-z0-9_][\w.-]*)/iu)?.[1];
  const before=words.match(/([A-Za-z0-9_][\w.-]*)\s*(?:这个|那个|这套|该)\s*(?:App|实例)/iu)?.[1];
  const app=stated(target?.app)?target.app:quoted??literal??before;
  if(!app && !target)return;
  const node=target?.node??words.match(/节点\s*[「“"`]?([A-Za-z0-9_][\w.-]*)/u)?.[1];
  return {app:app??'',...(node && {node:stated(node)?node:''})};
}
export function matchApp(target:AppTarget,visible:Pick<AppObservation,'appId'|'nodeId'|'name'|'nodeLabels'>[]) {
  const matches=visible.filter(row=>(row.name===target.app || row.appId===target.app) &&
    (target.node===undefined || target.node===row.nodeId || row.nodeLabels?.includes(target.node)));
  const selected=matches.length===1?matches[0]:undefined;
  const message='指定 App「'+(target.app||'名称待核对')+'」尚未核实。'+(matches.length>1?
    '请选择可见实例：'+matches.map(row=>row.name+'（节点 '+row.nodeId+'，App 标识 '+row.appId+'）').join('、')+'。':'请核对工程、App 名称或标识及节点。');
  return {matches,selected,message};
}
// end
