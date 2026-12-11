// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
function printRows(frame,{title,rows},port) {
  const sheet = document.createElement('iframe');
  sheet.title = title;
  sheet.setAttribute('aria-hidden','true');
  Object.assign(sheet.style,{position:'fixed',width:'1px',height:'1px',border:'0',right:'0',bottom:'0'});
  document.body.append(sheet);
  try {
    const page = sheet.contentDocument;
    page.documentElement.lang = 'zh-CN';
    page.title = title;
    const style = page.createElement('style');
    style.textContent = 'body{font:12pt sans-serif;color:#111}h1{font-size:17pt}table{width:100%;border-collapse:collapse}td,th{border:1px solid #bbb;text-align:left;padding:4pt;white-space:pre-wrap;overflow-wrap:anywhere}tr{break-inside:avoid}thead{display:table-header-group}';
    page.head.append(style);
    const heading = page.createElement('h1');
    heading.textContent = title;
    const table = page.createElement('table');
    const head = table.createTHead(), body = table.createTBody();
    for (const [index,cells] of rows.entries()) {
      const row = (index === 0 ? head : body).insertRow();
      for (const value of cells) {
        const cell = page.createElement(index === 0 ? 'th' : 'td');
        cell.textContent = value == null ? '' : String(value);
        row.append(cell);
      }
    }
    page.body.append(heading,table);
    if (!frame.isConnected) throw Error('页面已关闭。');
    const timer = setTimeout(()=>sheet.remove(),120000);
    sheet.contentWindow.addEventListener('afterprint',()=>{clearTimeout(timer);sheet.remove()},{once:true});
    sheet.contentWindow.print();
    port.postMessage({result:{dialogOpened:true}});
  } catch (error) { sheet.remove(); throw error; }
}
// end
export function receiveHistory(getHost) {
  let pending = 0;
  return async function receive(event) {
    // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    if (event.data?.channel === 'kf-public-operation') {
      const host = getHost();
      if (!host?.frame || event.source !== host.frame.contentWindow || event.ports.length !== 1) return;
      const port = event.ports[0];
      const {operation, source, args, revision, appId} = event.data;
      let acquired = false;
      try {
        if (!host.invoke || !revision || revision !== host.revision || appId !== host.appId)
          throw Error('工程版本已变化，请重新打开。');
        if (pending >= 6) throw Error('KF 请求正在进行，请稍后重试。');
        pending++;
        acquired = true;
        if (operation === 'hostAccountCredential') throw Error('此操作仅能在 KF 运行宿主内发起。');
        if (operation === 'accountDialog') {
          if (!host.accountDialog) throw Error('请在已部署的 App 中打开账号操作。');
          const {action,id,name,groupId}=args || {};
          const result=await host.accountDialog({action,id,name,groupId});
          port.postMessage({result:{completed:result===true}});
          return;
        }
        if (operation === 'logout') {
          if (!host.logout) throw Error('退出当前运行账号请在已部署的 App 中操作。');
          if (!window.confirm('退出当前运行账号并返回登录页？')) throw Error('已取消退出。');
          await host.logout();
          port.postMessage({result:{loggedOut:true}});
          return;
        }
        // modified by jinlong.feng at 2026-12-11 专用数据源与终端能力
        if (operation === 'terminalSend' &&
            !window.confirm('向工程用户 '+String(args?.recipientId ?? '').slice(0,64)+' 发送消息？\n'+String(args?.text ?? '').slice(0,1000)))
          throw Error('已取消发送。');
        // end
        const controls = {updateAlarmField:'修改报警字段',manageDirectory:'修改 KF 管理目录',changeRedis:'修改一个 Redis 键',changeMongo:'修改一条 MongoDB 文档',appendHistory:'向 KH 补录历史记录',changeMqttDevice:'修改 MQTT 设备',ackAlarmCondition:'确认当前报警条件',deleteAlarmCondition:'删除当前报警条件的实时记录',changeSqlRow:'修改一条数据库记录',writePoint:'写入点值',writeField:'修改变量域',acknowledgePointAlarm:'按点确认当前报警'};
        const real = Object.hasOwn(controls,operation) && args?.apply === true;
        if (real) {
          const target = String(args.aliases?.[0] ?? '').slice(0,128);
          const detail = operation === 'acknowledgePointAlarm' ? String(args.remark || '') :
            (operation === 'writeField' ? String(args.field)+' = ' : '') + String(args.value);
          // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
          const conditionControl = operation === 'ackAlarmCondition' || operation === 'deleteAlarmCondition';
          let ackPrompt;
          if (operation==='ackAlarmCondition') {
            const {value} = await host.invoke({operation:'alarmPermission',source,args:{},revision});
            const scope = value?.scope==='point' ? '确认此点的所有当前报警？' : '确认选中的报警条件？';
            ackPrompt = scope+'\n来源 '+source+'\n事件 '+String(args.eventId || '').slice(0,600)+'\n备注 '+String(args.remark || '');
          }
          // end
          const prompt = operation==='updateAlarmField'
            ? '修改报警工程字段？\n来源 '+source+'\n点名 '+args.tag+' · '+args.field+'\n原值 '+args.expected+' → 新值 '+args.value
            : operation==='manageDirectory' ? '确认修改 KF 的'+(args.kind==='groups'?'用户组':'用户')+'？\n'+JSON.stringify(args) :
            operation==='changeRedis' || operation==='changeMongo' ? controls[operation]+'？\n来源 '+source+'\n'+JSON.stringify(args) :
            operation === 'appendHistory' ? '向 KH 补录 '+args.records.length+' 条记录？\n来源 '+source+'\n工程变量 '+target+'\n'+JSON.stringify(args.records) :
            operation === 'changeMqttDevice' ? '设备操作 '+args.action+'？\n来源 '+source+'\n'+JSON.stringify(args.input) :
            conditionControl ? controls[operation]+'？\n来源 '+source+'\n事件 '+String(args.eventId).slice(0,600)+'\n'+String(args.remark || '') :
            operation === 'changeSqlRow'
            ? '确认'+({insert:'新增',update:'更新',delete:'删除'}[args.action] || '')+'一条数据库记录？\n来源 '+source+'\n表 '+args.table+'\n条件 '+JSON.stringify(args.where)+'\n字段 '+JSON.stringify(args.values)
            : controls[operation]+'？\n来源 '+source+'\n工程变量 '+target+'\n'+detail.slice(0,300);
          // modified by jinlong.feng at 2026-12-11 岗位报警确认授权
          if (!window.confirm(ackPrompt || prompt))
          // end
            throw Error('已取消，本次没有向 KF 发送操作。');
        }
        const download = operation === 'downloadTable' || operation === 'downloadProjectFile';
        if (operation === 'printTable' && !window.confirm('打开此报表的系统打印窗口？')) throw Error('已取消打印。');
        if (download && !window.confirm('下载文件 '+String(args?.filename || args?.path || '').slice(0,90)+'？'))
          throw Error('已取消下载。');
        const reply = await host.invoke({operation, source, args, revision,...(real && {confirmed:true})});
        const current = getHost();
        if (!current || current.frame !== host.frame || current.revision !== revision ||
            current.appId !== appId || reply.appId !== appId || reply.revision !== revision)
          throw Error('调用期间工程已切换。');
        if (operation === 'printTable') printRows(host.frame,reply.value,port);
        else if (download) {
          const {filename,base64} = reply.value;
          const binary = atob(base64);
          const type=operation==='downloadProjectFile' ? reply.value.mime || 'application/octet-stream' : filename.endsWith('.xlsx') ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : filename.endsWith('.csv') ? 'text/csv;charset=utf-8' : 'text/plain;charset=utf-8';
          const url=URL.createObjectURL(new Blob([Uint8Array.from(binary,ch=>ch.charCodeAt(0))],{type}));
          const link=document.createElement('a');
          link.download=filename;link.href=url;document.body.append(link);link.click();link.remove();
          setTimeout(()=>URL.revokeObjectURL(url),10000);
          port.postMessage({result:{filename,bytes:binary.length}});
        } else port.postMessage({result:reply.value});
      } catch (error) {
        port.postMessage({error:error.message || 'KF 调用失败。'});
      } finally {
        if (acquired) pending--;
        port.close();
      }
      return;
    }
// end
    const archive = event.data?.channel === 'kf-alarm-history';
    if ((!archive && event.data?.channel !== 'kf-variable-history') || event.ports.length !== 1) return;
    // end
    const host = getHost();
    if (!host?.frame || event.source !== host.frame.contentWindow) return;
    const port = event.ports[0];
    let counted = false;
    try {
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      const {alias,start,end,revision,appId,sourceId} = event.data;
      if (sourceId !== undefined && (typeof sourceId !== 'string' || !sourceId.trim() || sourceId.length > 128)) {
        throw Error('历史查询的来源标识无效。');
      }
// end
      if (revision !== host.revision || appId !== host.appId || !revision) throw Error('历史查询与当前工程版本不符。');
      // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
      if ((!archive && (typeof alias !== 'string' || !alias || alias.length > 128)) ||
          [start,end].some(time => typeof time !== 'string' || time.length > 32)) throw Error('历史查询参数无效。');
      // end
      if (pending >= 6) throw Error('历史查询正在进行，请稍后重试。');
      pending++;
      counted = true;
      // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-02 智能客户端多数据源管理
      const range = {start,end,revision};
      if (sourceId !== undefined) range.sourceId = sourceId;
      const result = archive ? await host.readAlarms(range) : await host.read({alias,...range});
// end
      // end
      const active = getHost();
      if (!active || active.frame !== host.frame || active.revision !== revision || active.appId !== appId ||
          // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
          result.appId !== appId || result.revision !== revision || (!archive && result.alias !== alias)) throw Error('读取期间工程已切换。');
          // end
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
