// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {alarmTags, ruleSnapshot, savedLines} from './alarm-rule.ts';
import {visibleProjects} from './solution-start.ts';
import {HttpError, type Context} from './shared.ts';
import type {Center} from './center.ts';

export async function savedAlarmProject(center:Center, token:string, entry:Context, name:string|undefined, includeLinks:boolean, question='') {
  let target=entry;
  if (name) {
    const matches=await visibleProjects(center,token,'alarm',new Set([name]));
    if (matches.length!==1) throw new HttpError(409,'请核对可访问的报警工程名称或标识。');
    target=matches[0].context;
  }
  if (!name && target.kind!=='alarm' && question) {
    const quoted=[...question.matchAll(/[「“《]([^」”》]{1,160})[」”》]/g)].map(m=>m[1]);
    const projects=await visibleProjects(center,token,'alarm',quoted.length ? new Set(quoted) : undefined);
    const matches=projects.filter(p=>question.includes(p.name) || question.includes(p.context.projectId));
    if (matches.length===1) target=matches[0].context;
  }
  if (target.kind!=='alarm') throw new HttpError(409,'请提供要核对的报警工程名称，或从该工程打开助手。');
  const project={...target,group:undefined,object:''};
  const tags=await alarmTags(center,token,project);
  const dependencies=[project];
  const lines=['已回读报警词典，共 '+tags.length+' 个词条。'];
  if (includeLinks) {
    const links=await center.call(token,'/alarm/dataSource',{guid:project.projectId});
    if (!links || typeof links!=='object') throw new HttpError(502,'报警工程的连接清单未能回读。');
    for (const link of Object.values(links) as Record<string,unknown>[]) {
      const ctx:Context={kind:'datasource',projectId:String(link.dm_guid || ''),object:'',dirty:false};
      if (!ctx.projectId || !await center.allowed(token,ctx)) {lines.push('有一条连接的目标尚无法核对。');continue;}
      dependencies.push(ctx);
      lines.push('已保存连接 '+String(link.name)+' → '+String(link.dm_name || ctx.projectId)+'。');
    }
    if (!Object.keys(links).length) lines.push('尚无已保存的数据源连接。');
    lines.push('目标 App 的运行结果待实测。');
  }
  for (const row of tags.slice(0,40)) lines.push(savedLines(ruleSnapshot(project.projectId,row)).join('\n'));
  if (tags.length>40) lines.push('本次展示前 40 个词条，可指定点名继续核对。');
  return {answer:lines.join('\n\n'),dependencies,points:tags.slice(0,40).map(row=>String(row.Name))};
}
// end
