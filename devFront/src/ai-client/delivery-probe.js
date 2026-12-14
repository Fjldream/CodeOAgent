// modified by jinlong.feng at 2026-12-03 智能客户端首轮规划与交稿核验
// Loaded only in the disposable candidate iframe. The normal preview and release never import this module.
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const fileOf = el => el?.closest('[data-kf-studio-file]')?.dataset.kfStudioFile || 'src/App.vue';
const report = (id, findings, notes) => parent.postMessage({channel:'kf-delivery-review',id,findings,notes},'*');

// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
// Queries can complete before the Vue ready event, including queries in child setup().
const queries = new Map();
window.addEventListener('message', event => {
  const packet=event.data;
  if (event.source===parent && packet?.channel==='kf-review-history-samples' && Array.isArray(packet.points)) {
    const batches=queries.get(packet.id) || [];
    batches.push(packet.points);
    queries.set(packet.id,batches);
  }
});

function plottedSamples(model) {
  const data=model.getRawData();
  const x=data.mapDimension('x'), y=data.mapDimension('y');
  const axis=model.coordinateSystem?.getAxis('x');
  return Array.from({length:data.count()},(_,index)=>{
    const coordinate=data.get(x,index);
    const time=axis?.type==='category' ? Date.parse(axis.scale.getLabel({value:coordinate})) : coordinate;
    return {time,value:data.get(y,index)};
  });
}

function matchesSamples(rows,points) {
  let index=0, previous=-Infinity;
  for (const row of rows) {
    if (!Number.isFinite(row.time) || row.time < previous) return false;
    previous=row.time;
    const point=points[index];
    const gap=row.value==null || Number.isNaN(row.value);
    if (point && row.time===Date.parse(point.time)) {
      if ((point.quality===0 || point.value==null) ? !gap : row.value!==point.value) return false;
      index++;
    } else if (!gap || index===0 || index===points.length || row.time===Date.parse(points[index-1].time)) return false;
  }
  return index===points.length;
}
// end

// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
async function checkAlarmLayout(request, findCard, sdk, add) {
  const selected = request.selectedCard;
  const wantsLive = selected.reads.includes('liveAlarm');
  const wantsArchive = selected.reads.includes('alarmHistory');
  const seen = {live:false, archive:false};
  const original = sdk.snapshot;
  const visible = el => !!(el?.getClientRects().length && el.getBoundingClientRect().height && getComputedStyle(el).visibility !== 'hidden');
  const controls = root => [...root.querySelectorAll('button,[role="tab"],[role="menuitem"],a[href^="#"]')]
    .filter(el => visible(el) && !el.disabled && el.getAttribute('aria-disabled') !== 'true' && !el.closest('form'));
  const caption = button => (button.getAttribute('aria-label') || button.innerText || '').replace(/\s+/g,'').trim();
  const alarmView = button => /^(?:(?:实时|当前|历史|归档|活动|全部|查看|查看全部)?(?:报警|告警)(?:中心|列表|记录|事件|摘要|明细)?|(?:实时|历史|归档)(?:记录)?|activealarms?|alarmhistory|alarms?)$/i.test(caption(button));
  const queryButton = button => /^(?:刷新|查询|加载|查询历史|查询近一小时|刷新报警|查询历史(?:报警|告警)|refresh|search)$/i.test(caption(button));
  const message = '报警数据填充后超出 390 像素窄屏。保留既有外层布局，在选区内部给网格或伸缩子项设 min-width:0，长字段允许换行，明细表可放入宽度受限的局部滚动容器。';
  const reported = new Set();
  function observe(card, events) {
    if (!visible(card)) return;
    const text = card.innerText;
    seen.live ||= /LiveSensor\d+/.test(text) || (events.length > 0 && new RegExp('(?:^|[^0-9])'+events.length+'\\s*(?:条|项|个)(?:实时|当前|活动)?(?:报警|告警)|(?:实时|当前|活动)(?:报警|告警)\\s*[:：]?\\s*'+events.length+'(?:[^0-9]|$)').test(text));
    seen.archive ||= /ArchiveValve\d+/.test(text) || /(?:历史|归档)(?:报警|告警)(?:记录)?\s*[:：]?\s*18(?:[^0-9]|$)|18\s*(?:条|项)(?:历史|归档)(?:报警|告警)/.test(text);
    const viewport = document.documentElement.clientWidth;
    // Descendants of a contained scroller may extend beyond the visible table viewport.
    const escaped = [card,...card.querySelectorAll('*')].some(el => {
      if (!visible(el) || el.closest('[aria-hidden="true"]')) return false;
      const box = el.getBoundingClientRect();
      if (box.left >= -2 && box.right <= viewport+2) return false;
      for (let node=el.parentElement; node && node!==card.parentElement; node=node.parentElement) {
        const bounds=node.getBoundingClientRect();
        if (/(auto|scroll)/.test(getComputedStyle(node).overflowX) && node.clientWidth < node.scrollWidth &&
            bounds.left>=-2 && bounds.right<=viewport+2) return false;
      }
      return true;
    });
    const width = document.documentElement.scrollWidth;
    const scope = escaped ? '点选的报警区' : '页面';
    if ((width>viewport+2 || escaped) && !reported.has(scope)) {
      reported.add(scope);
      add(selected.file,scope+'宽度异常（页面 '+width+'px，可用 '+viewport+'px）。'+message);
    }
  }
  async function phase(partial) {
    const {port1,port2}=new MessageChannel();
    const received=new Promise(resolve=>{port1.onmessage=({data})=>{port1.close();resolve(data)}});
    parent.postMessage({channel:'kf-review-alarm-phase',id:request.id,partial},'*',[port2]);
    const data=await received;
    sdk.snapshot={...original,events:data.events,alarmSourceErrors:data.sourceErrors};
    window.dispatchEvent(new Event('kf-snapshot-change'));
    await pause(110);
    const visited = new Set();
    async function inspect(card) {
      if (!visible(card)) return;
      observe(card,data.events);
      if (wantsArchive) {
        const query = controls(card).find(queryButton);
        if (query) {
          query.click();
          const until=performance.now()+600;
          do {
            await pause(65);
            card=findCard();
            observe(card,data.events);
          } while (visible(card) && !seen.archive && performance.now()<until);
        }
      }
    }
    async function visit(card) {
      await inspect(card);
      for(let i=0; i<5 && visible(card); i++){
        const next=controls(card).find(button=>alarmView(button) && !visited.has(caption(button)));
        if(!next)break;
        visited.add(caption(next)); next.click(); await pause(115);
        card=findCard(); await inspect(card);
      }
    }
    let card=findCard();
    if(visible(card))await visit(card);
    if (!visible(card) || (wantsLive && !seen.live) || (wantsArchive && !seen.archive)) {
      const navigation=[...document.querySelectorAll('nav,[role="navigation"],[role="tablist"]')];
      for (const button of navigation.flatMap(controls).filter(alarmView).slice(0,5)) {
        if (!button.isConnected || !visible(button) || card?.contains(button)) continue;
        button.click(); await pause(115);
        card=findCard(); if(visible(card))await visit(card);
        if ((!wantsLive || seen.live) && (!wantsArchive || seen.archive)) break;
      }
    }
  }
  try { await phase(false); await phase(true); }
  finally { sdk.snapshot=original; window.dispatchEvent(new Event('kf-snapshot-change')); }
  if(wantsLive && !seen.live) add(selected.file,'点选区域未显示实际载入的实时报警样本，请核对当前实例与报警视图。');
  if(wantsArchive && !seen.archive) add(selected.file,'点选区域未显示实际载入的历史报警样本，请核对归档查询及可切换的明细视图。');
  return !reported.size && (!wantsLive || seen.live) && (!wantsArchive || seen.archive);
}
// end

window.addEventListener('message', async function review(event) {
  const request = event.data;
  if (event.source !== parent || request?.channel !== 'kf-start-delivery-review') return;
  window.removeEventListener('message', review);
  const findings = [], notes = [];
  const add = (file, message) => findings.push({file,message});
  try {
    await pause(120);
    const sdk = window.__KF_STUDIO_PREVIEW__;
    // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    const selected = request.selectedCard;
    // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    const findCard=() => {
      if(!selected)return;
      const candidates = [...document.querySelectorAll('[data-kf-studio-id]')].filter(el =>
        el.dataset.kfStudioFile === selected.file && el.dataset.kfStudioId === selected.elementId &&
        (!selected.guard || selectedPreviewInstance(el).guardExpression === selected.guard));
      if (candidates.length === 1) return candidates[0];
    };
    const card=findCard();
    const alarmLayout=selected?.reads.some(read=>read==='liveAlarm' || read==='alarmHistory');
    if(selected && !card && !alarmLayout) add(selected.file,'候选画面无法唯一定位原来点选的卡片，请保留卡片及实例标识。');
    // end
    // end
    const layoutIssue = () => {
      const bounds = document.documentElement.clientWidth;
      const visible = [...document.querySelectorAll('[data-kf-studio-file]')].filter(el => {
        const box = el.getBoundingClientRect();
        if (!box.width || !box.height || box.right <= bounds + 2 && box.left >= -2) return false;
        for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
          if (/(auto|scroll)/.test(getComputedStyle(p).overflowX) && p.clientWidth < p.scrollWidth) return false;
        }
        return true;
      });
      if (document.documentElement.scrollWidth > bounds + 2 || visible.some(el=>el.matches('button,input,canvas'))) {
        add(fileOf(visible.at(-1)), '390 像素窄预览出现横向溢出，请让卡片、图表和操作区按容器重排。');
      }
    };
    // modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
    if (!request.visualReview) layoutIssue();
    // end
    if (request.liveFiles.length) {
      const signature = file => {
        const marked = [...document.querySelectorAll('[data-kf-studio-file]')].filter(el =>
          el.dataset.kfStudioFile===file && el.getClientRects().length);
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        const roots = selected?.file === file ? (card ? [card] : []) :
          marked.filter(el=>!marked.some(parent=>parent!==el && parent.contains(el)));
        // end
        return roots.map(root=>[root.innerText, ...[root,...root.querySelectorAll('[aria-label],[title],[role="status"]')].map(el=>
          [el.getAttribute('aria-label'),el.getAttribute('title'),el.className].join(' '))].join(' ')).join('\n').trim();
      };
      const previous = sdk.snapshot;
      const good = request.liveFiles.map(file=>signature(file));
      const setPoints = patch => {
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        sdk.snapshot = {...previous,variables:Object.fromEntries(Object.entries(previous.variables).map(([key,p])=>
          [key, selected?.aliases?.length && !selected.aliases.includes(key) ? p : {...p,...patch}]))};
        // end
        window.dispatchEvent(new Event('kf-snapshot-change'));
      };
      // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
      if (card && selected.reads.includes('realtime')) {
        setPoints({value:173.25});
        await pause(100);
        const firstReading = signature(selected.file);
        setPoints({value:896.75});
        await pause(100);
        if (firstReading === signature(selected.file)) {
          add(selected.file,'选中卡片没有随所选工程变量的实时数值变化，请核对卡片实际展示的读数。');
        }
      }
      // end
      setPoints({quality:0});
      await pause(90);
      const bad = request.liveFiles.map(file=>signature(file));
      setPoints({value:null,quality:192});
      await pause(90);
      request.liveFiles.forEach((file,i)=>{
        if (!good[i]) return;
        if (good[i]===bad[i]) add(file,'良好质量与质量码 0 的试验读数显示完全相同。显示原始质量或明确的坏质量状态，保留有效零值。');
        if (good[i]===signature(file)) add(file,'有效零值与缺值的显示完全相同，请核对读数和缺值状态。');
      });
      sdk.snapshot = previous;
      window.dispatchEvent(new Event('kf-snapshot-change'));
    }
// modified by jinlong.feng at 2026-12-03 智能客户端生成与交付复核
    if (request.historyTasks?.length) {
      const library = JSON.parse(document.querySelector('script[type="importmap"]').textContent).imports.echarts;
      const charts = await import(library);
      const rawTasks=request.historyTasks.filter(t=>t.rawTrend);
      const observations=()=>[...document.querySelectorAll('[_echarts_instance_]')].flatMap(host=>{
        // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
        if (selected && !card?.contains(host)) return [];
        // end
        const instance=charts.getInstanceByDom(host);
        const files=new Set();
        for(let node=host;node;node=node.parentElement) if(node.dataset.kfStudioFile) files.add(node.dataset.kfStudioFile);
        return (instance?.getModel()?.getSeriesByType('line') || []).map(model=>({files,model,rows:plottedSamples(model)}));
      });
      const examine = () => {
        const batches=queries.get(request.id) || [];
        return observations().map(line=>({...line,related:batches.some(points=>line.rows.some(r=>r.value===points[0].value || r.value===points.at(-1).value)),
          valid:line.model.get('connectNulls')!==true && batches.some(points=>matchesSamples(line.rows,points))}));
      };
      const checked=(task,lines)=>{
        const candidates=lines.filter(line=>line.files.has(task.file) && line.related);
        return candidates.length>0 && candidates.every(line=>line.valid);
      };
      let lines=examine();
      if (rawTasks.length && !rawTasks.every(t=>checked(t,lines))) {
        if (!queries.has(request.id)) {
          // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
          const query=[...(card || document).querySelectorAll('button')].find(b=>!b.disabled && /^(?:查询|刷新|加载|查询历史|查询近一小时)$/.test(b.innerText.trim()));
          // end
          query?.click();
        }
        const until=performance.now()+3200;
        while (performance.now()<until && !rawTasks.every(t=>checked(t,lines))) { await pause(80); lines=examine(); }
        for (const task of rawTasks.filter(t=>!checked(t,lines))) {
          const hasSeries=lines.some(line=>line.related && line.files.has(task.file));
          add(task.file, hasSeries
            ? '原始折线与查询记录的源时间、零值或断线不符。保留原始时间，坏质量与缺值留空，关闭 connectNulls。'
            // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
            : '当前画面尚未取得可逐点比对的原始折线。请核对' + (selected ? '点选卡片、工程变量和要求的查询区间、' : '') + '默认查询、时间轴和曲线数据。');
            // end
        }
      }
      if (rawTasks.length && rawTasks.every(t=>checked(t,lines))) notes.push('已核对历史零值及断线');
    }
    // end
    // modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
    if (alarmLayout && await checkAlarmLayout(request,findCard,sdk,add)) notes.push('已加载报警数据核对点选区域窄屏布局');
    // end
    if (!findings.length) notes.unshift('已检查 390 像素窄预览');
  } catch (error) { add('src/App.vue','候选画面无法完成检查：'+String(error.message).slice(0,180)); }
  report(request.id,findings,notes);
});
// end
