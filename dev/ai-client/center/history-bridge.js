// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
export function receiveHistory(getHost) {
  let pending = 0;
  return async function receive(event) {
    if (event.data?.channel !== 'kf-variable-history' || event.ports.length !== 1) return;
    const host = getHost();
    if (!host?.frame || event.source !== host.frame.contentWindow) return;
    const port = event.ports[0];
    let counted = false;
    try {
      const {alias,start,end,revision,appId} = event.data;
      if (revision !== host.revision || appId !== host.appId || !revision) throw Error('历史查询与当前工程版本不符。');
      if (typeof alias !== 'string' || !alias || alias.length > 128 ||
          [start,end].some(time => typeof time !== 'string' || time.length > 32)) throw Error('历史查询参数无效。');
      if (pending >= 6) throw Error('历史查询正在进行，请稍后重试。');
      pending++;
      counted = true;
      const result = await host.read({alias,start,end,revision});
      const active = getHost();
      if (!active || active.frame !== host.frame || active.revision !== revision || active.appId !== appId ||
          result.appId !== appId || result.revision !== revision || result.alias !== alias) throw Error('读取期间工程已切换。');
      port.postMessage({result});
    } catch (error) {
      port.postMessage({error:error.message || '读取历史记录失败。'});
    } finally {
      if (counted) pending--;
      port.close();
    }
  };
}
// end
