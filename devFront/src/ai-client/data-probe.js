// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
// One read-only sample of an isolated preview. Never query the live data SDK.
(() => {
  const pause = ms => new Promise(resolve => setTimeout(resolve,ms));
  const clean = value => value.replace(/\s+/gu,' ').trim();
  const owner = element => element.closest('[data-kf-studio-file]')?.dataset.kfStudioFile;
  const ignored = 'script,style,noscript,template,canvas,svg,nav,select,textarea,button,[hidden],[inert],[aria-hidden="true"],[_echarts_instance_],[role="navigation"],[role="tablist"]';
  const boundary = 'article,li,main,tr,[role="row"],[role="listitem"],.el-card,.el-statistic,#app';
  const numeric = /^[+\-−]?(?:\d[\d,，]*(?:\.\d+)?|\.\d+)$/u;
  const valueStart = /[\d０-９]|--?|—|暂无数据|无数据|空值|N\/A/iu;
  const unitSuffix = /(?:[（(]([^()（）\s\d][^()（）\s]{0,11})[）)]|\s+\/\s*([\p{Letter}℃℉°%‰³²/·\d]+))$/u;
  const oversized = '画面内容过多，需人工核对数据。';

  // innerText can include opacity-zero or clipped elements. Keep text nodes with
  // painted bounds, including content in legitimately scrollable containers.
  function collect(root) {
    const ranges = new WeakMap(), parts = [];
    const range = document.createRange();
    let content = '', count = 0;
    function visit(element,depth,clip) {
      if (++count>6500 || depth>64) throw Error(oversized);
      if (element.matches(ignored)) return;
      const style = getComputedStyle(element);
      if (style.display==='none' || style.visibility!=='visible' || style.contentVisibility==='hidden' ||
          Number(style.opacity)===0 || style.clipPath==='inset(50%)') return;
      if (/hidden|clip/.test(style.overflowX+style.overflowY)) {
        const box = element.getBoundingClientRect();
        clip = {...clip};
        if (/hidden|clip/.test(style.overflowX)) {
          clip.left = Math.max(clip.left,box.left);
          clip.right = Math.min(clip.right,box.right);
        }
        if (/hidden|clip/.test(style.overflowY)) {
          clip.top = Math.max(clip.top,box.top);
          clip.bottom = Math.min(clip.bottom,box.bottom);
        }
      }
      const first = parts.length;
      for (const node of element.childNodes) {
        if (node.nodeType===Node.ELEMENT_NODE) visit(node,depth+1,clip);
        else if (node.nodeType===Node.TEXT_NODE && style.fontSize!=='0px') {
          if (node.length>65536) throw Error(oversized);
          const value = clean(node.nodeValue);
          if (!value) continue;
          range.selectNodeContents(node);
          if (![...range.getClientRects()].some(box=>box.width>0 && box.height>0 &&
              box.left<clip.right && box.right>clip.left && box.top<clip.bottom && box.bottom>clip.top)) continue;
          if (content) content+=' ';
          parts.push({start:content.length,element});
          content+=value;
          if (content.length>65536 || parts.length>4096) throw Error(oversized);
        }
      }
      if (parts.length>first) ranges.set(element,{start:parts[first].start,end:content.length});
    }
    visit(root,0,{left:0,right:Infinity,top:0,bottom:Infinity});
    function elementAt(position) {
      let low=0, high=parts.length;
      while (low+1<high) {
        const mid=(low+high)>>1;
        if (parts[mid].start<=position) low=mid;
        else high=mid;
      }
      return parts[low]?.element;
    }
    const text = element => {
      const bounds = ranges.get(element);
      return bounds ? content.slice(bounds.start,bounds.end) : '';
    };
    return {content,ranges,elementAt,text};
  }

  function matchesOf(content,labels) {
    // Match longer labels first and never match the suffix of another name.
    const patterns = labels.map(label=>[...label.replace(/\s/gu,'')]
      .map(c=>c.replace(/[.*+?^${}()|[\]\\]/gu,'\\$&')).join('\\s*'));
    const expression = new RegExp('(?:^|[\\s，,、；;。|/：:「“])('+patterns.join('|')+
      ')(?=$|[\\s\\d.,，。:：=（(）)％%+−—-]|为|是|达|约|」|”)','gu');
    const matches=[];
    for (const match of content.matchAll(expression)) {
      const plain = match[1].replace(/\s/gu,'');
      const label = labels.find(name=>name.replace(/\s/gu,'')===plain);
      const end = match.index+match[0].length;
      matches.push({label,start:end-match[1].length,end});
      if (matches.length>128) throw Error(oversized);
    }
    return matches;
  }

  // A unit printed in the column heading belongs to a plain numeric cell only.
  function tableUnit(snapshot,cell) {
    const table=cell.closest('table');
    if (!table || cell.colSpan!==1 || cell.rowSpan!==1 || !numeric.test(snapshot.text(cell))) return '';
    const header=table.tHead?.rows;
    if (header?.length!==1 || header[0].cells.length!==cell.parentElement.cells.length) return '';
    const heading=header[0].cells[cell.cellIndex];
    if (heading.colSpan!==1) return '';
    const unit=snapshot.text(heading).match(unitSuffix);
    return unit?.[1] || unit?.[2] || '';
  }

  function readRow(snapshot,match,previous,next) {
    const {content,elementAt,ranges}=snapshot;
    const labelElement=elementAt(match.start);
    if (labelElement.closest('thead')) return;
    const definition=labelElement.closest('dt')?.nextElementSibling;
    const stop=definition?.matches('dd') ? ranges.get(definition)?.end : undefined;
    let scope=labelElement, end=match.end;
    let reading;
    // Grow to include sibling values, units and status badges, but never the
    // next record. A second numeric sibling cannot supply this item's badge.
    while (scope && ranges.has(scope)) {
      const bounds=ranges.get(scope);
      const limit=Math.min(bounds.end,next?.start ?? Infinity,stop ?? Infinity);
      if (limit>=match.end) {
        const segment=content.slice(match.end,limit);
        if (reading && (previous?.end>bounds.start || next?.start<bounds.end ||
            /\d/u.test(content.slice(end,limit)) || /\d/u.test(content.slice(bounds.start,match.start)))) break;
        end=limit;
        const index=segment.search(valueStart);
        if (index>=0 && !reading) {
          const prefix=segment.slice(0,index).replace(/[（(][^()（）]{1,12}[）)]/gu,'').trim();
          // Do not take the first value under a heading from an unrelated card.
          if (scope.matches('main,section,#app,dl') && /[\p{Letter}]/u.test(prefix) &&
              !/^(?:当前值?|读数|数值|为|是|约|约为|合计|共计)[：:\s]*$/u.test(prefix)) return;
          reading=elementAt(match.end+index);
        }
      }
      if (scope.matches(boundary) || next?.start<bounds.end || scope.tagName==='DL') break;
      scope=scope.parentElement;
    }
    if (!reading) return;
    let text=content.slice(match.end,end).trim().replace(/[,，、；;|]+$/u,'').trim()
      .replace(/([+\-−])\s+(?=\d)/gu,'$1').replace(/(\d)\s*\.\s*(?=\d)/gu,'$1.');
    if (text.length>384) throw Error(oversized);
    const cell=reading.closest('td');
    if (cell) {
      const unit=tableUnit(snapshot,cell);
      if (unit) text=text.replace(snapshot.text(cell),value=>value+' '+unit);
    }
    const leadingUnit=text.match(/^[（(]([^()（）\s\d][^()（）\s]{0,11})[）)]\s*[:：]?\s*([+\-−]?[\d,，.]+)(?=\s|$)/u);
    if (leadingUnit) text=leadingUnit[2]+' '+leadingUnit[1]+text.slice(leadingUnit[0].length);
    return {label:match.label,text:match.label+' '+text,file:owner(reading) || owner(labelElement)};
  }

  function sample(labels) {
    const snapshot=collect(document.getElementById('app') || document.body);
    const matches=matchesOf(snapshot.content,labels);
    const rows=matches.map((match,index)=>readRow(snapshot,match,matches[index-1],matches[index+1])).filter(Boolean);
    return {rows};
  }

  async function start(event) {
    if (event.source!==parent || event.data?.channel!=='kf-data-review' || !event.ports[0]) return;
    window.removeEventListener('message',start);
    const port=event.ports[0];
    try {
      const names=event.data.labels;
      if (!Array.isArray(names) || !names.length || names.length>80 ||
          names.some(label=>typeof label!=='string' || label.length>100 || !clean(label))) throw Error(oversized);
      const labels=[...new Set(names)].sort((a,b)=>b.length-a.length);
      let previous,stable=0;
      for (let attempt=0;attempt<12;attempt++) {
        await pause(110);
        const result=sample(labels);
        const current=JSON.stringify(result);
        stable=current===previous ? stable+1 : 0;
        previous=current;
        if (stable>=2 && (result.rows.length || attempt>=6)) {
          port.postMessage(result);
          return;
        }
      }
      port.postMessage({rows:[],manual:'读数仍在变化，请待画面稳定后核对。'});
    } catch (error) {
      port.postMessage({rows:[],manual:error.message===oversized ? oversized : '无法读取画面数据，请手动核对。'});
    } finally { port.close(); }
  }
  window.addEventListener('message',start);
})();
// end
