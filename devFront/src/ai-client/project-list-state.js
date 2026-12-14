// modified by jinlong.feng at 2026-12-11 智能客户端工程列表状态与运行入口
export function recentProjectTime(row) {
  const value = row.modifiedTime ?? row.createTime;
  if (value == null || value === '') return null;
  const time = Number.isFinite(Number(value)) ? Number(value) : Date.parse(value);
  return Number.isFinite(time) ? time : null;
}

// modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
function runtimeLink(instance, protocol) {
// end
  if (instance.runtimeUrl) {
    try {
      const url = new URL(instance.runtimeUrl, location.origin);
      if (['http:','https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch { /* Invalid installation address. */ }
    return '';
  }
  const host = instance.address, port = Number(instance.port);
  if (!['http','https'].includes(protocol) || !host || !/^[a-f\d:.]+$/i.test(host) ||
      !Number.isInteger(port) || port < 1 || port > 65535) return '';
  try { return new URL(protocol+'://'+(host.includes(':')?'['+host+']':host)+':'+port+'/').href; }
  catch { return ''; }
}

export function projectListState(row, protocol = 'http') {
  const draft = row.status==='unUpdated' ? '有未发布修改' : row.status==='unPublished' ? '开发中' :
    ['published','updated'].includes(row.status) ? '已发布' : '待核对';
  const result = {draft, runtime:'待核对', tone:'neutral', detail:'', links:[]};
  if (!row.hasProjectPermission) return {...result,runtime:'无查看权限'};
  if (!Array.isArray(row.runtimeInstances)) return {...result,detail:'未取得节点回报'};
  const instances = row.runtimeInstances;
  if (!instances.length) return {...result,runtime:'未上线',detail:draft==='开发中'?'':'暂无可见部署'};
  const running = instances.filter(app=>app.online && app.status==='running');
  if (!running.length) {
    const stopped = instances.every(app=>app.online && ['stopped','stop'].includes(app.status));
    return {...result,runtime:stopped?'已停止':'待核对',detail:stopped?'':'节点或实例状态未确认'};
  }
  const links = running.map(app=>({...app,url:runtimeLink(app,protocol)})).filter(app=>app.url);
  const detail = [];
  if (running.length!==instances.length || running.length>1) detail.push(running.length+'/'+instances.length+' 个实例运行中');
  if (row.publishedReleaseId && running.some(app=>app.releaseId && app.releaseId!==row.publishedReleaseId))
    detail.push('运行旧版');
  if (!links.length) detail.push('无可用运行入口');
  return {...result,runtime:'已上线',tone:'online',detail:detail.join(' · '),links};
}
// end
