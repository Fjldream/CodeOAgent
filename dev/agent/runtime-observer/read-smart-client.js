// modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
// Execute in the user-paired App tab. The runtime session stays within this tab.
// modified by jinlong.feng at 2026-12-12 开发助手上线准备
export async function readSmartClient(target, selection = {}) {
// end
  if (location.origin !== target.origin || !['/', '/index.html'].includes(location.pathname)) return null;
  const session = sessionStorage.getItem('kf.runtime.instance-session');
  if (!/^[a-f0-9]{64}$/.test(session ?? '')) return null;
  const signal = AbortSignal.timeout(9500);
  async function request(path, payload) {
    const response = await fetch(new URL('/' + path, location.origin), {
      method: payload ? 'POST' : 'GET',
      redirect: 'error',
      cache: 'no-store',
      credentials: 'omit',
      signal,
      headers: {
        Authorization: 'Bearer ' + session,
        'X-KF-App-Id': target.appId,
        ...(payload && { 'Content-Type': 'application/json' }),
      },
      body: payload && JSON.stringify(payload),
    });
    if (!response.ok) return null;
    return response.json();
  }
  const belongsToApp = result => result?.appId === target.appId && result?.projectId === target.projectId;
  const installed = await request('installed');
  if (!belongsToApp(installed) || !/^[A-Za-z0-9_-]{1,128}$/.test(installed.releaseId ?? '')) return null;
  const releaseId = installed.releaseId;
  const [user, snapshot] = await Promise.all([
    request('operation', { operation: 'currentUser', revision: releaseId }),
    request('snapshot', {}).catch(() => null),
  ]);
  if (user?.appId !== target.appId || user?.revision !== releaseId ||
      typeof user.value?.id !== 'string' || !/^[A-Za-z0-9_-]{1,128}$/.test(user.value.id) ||
      sessionStorage.getItem('kf.runtime.instance-session') !== session) return null;

  const text = (value, size = 160) => typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f]/g, ' ').slice(0, size) : undefined;
  const scalar = value => value == null || ['number', 'boolean'].includes(typeof value) ? value : text(value);
  let business;
  if (snapshot?.mode === 'kf' && belongsToApp(snapshot) && snapshot.releaseId === releaseId) {
    const registered = Object.entries(snapshot.variables ?? {});
    // modified by jinlong.feng at 2026-12-12 开发助手上线准备
    const page = Number.isSafeInteger(selection?.page) && selection.page > 0 && selection.page <= 100000 ? selection.page : 1;
    const term = typeof selection?.term === 'string' ? selection.term.trim() : '';
    const rank = (names) => {
      const priority = new Map();
      for (const name of [term, ...(Array.isArray(names) ? names.slice(0, 512) : [])])
        if (typeof name === 'string' && name && !priority.has(name)) priority.set(name, priority.size);
      return priority;
    };
    const aliasOrder = rank(selection?.aliases), pointOrder = rank(selection?.points);
    const pick = (items, order, key, size) => {
      const selected = term ? items.filter(item => order.has(key(item))) : items.slice();
      selected.sort((a,b) => (order.get(key(a)) ?? Infinity) - (order.get(key(b)) ?? Infinity));
      return {total:selected.length, rows:selected.slice((page-1)*size, page*size)};
    };
    const variables = pick(registered.length ? registered : snapshot.point ? [['默认点位', snapshot.point]] : [],
      aliasOrder, item => item[0], 12);
    const alarms = pick(Array.isArray(snapshot.events) ? snapshot.events : [], pointOrder, item => item?.point, 8);
    // end
    business = {
      mode: 'kf',
      projectId: target.projectId,
      appId: target.appId,
      releaseId,
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      pagination: {page, variables:variables.total, alarms:alarms.total},
      variables: variables.rows.map(([alias, point]) => ({
      // end
        alias: text(alias), value: scalar(point?.value), quality: scalar(point?.quality),
        sourceTime: scalar(point?.sourceTime), unit: text(point?.unit, 32), error: text(point?.error, 200),
      })),
      // modified by jinlong.feng at 2026-12-12 开发助手上线准备
      events: alarms.rows.map(event => ({
        point: text(event?.point), onset: text(event?.onset), recovery: text(event?.recovery), source: text(event?.source),
      })),
      // end
      pointError: text(snapshot.pointError, 200),
      alarmError: text(snapshot.alarmError, 200),
    };
  }
  return {
    projectId: target.projectId,
    appId: target.appId,
    nodeId: target.nodeId,
    origin: target.origin,
    at: Date.now(),
    accountId: user.value.id,
    releaseId,
    ...(business && { snapshot: business }),
  };
}
// end
