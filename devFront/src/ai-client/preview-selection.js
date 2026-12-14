// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
// Runs inside the preview iframe, where the rendered component instance is available.
function selectedPreviewInstance(target) {
  const file = target.dataset.kfStudioFile;
  const elementId = target.dataset.kfStudioId;
  const text = value => String(value || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  function title(element) {
    return text(element.dataset.kfLabel || element.getAttribute('aria-label') || element.textContent || element.tagName);
  }
  function isCard(element) {
    return element.matches('article,[role="group"],[role="region"]') ||
      [...element.classList].some(name => /(?:^|[-_])card$|Card$/.test(name));
  }
  let region = target;
  for (let element = target; element; element = element.parentElement) {
    if (element.dataset.kfStudioFile !== file) continue;
    if (element.hasAttribute('data-kf-studio-repeat') || isCard(element) ||
        element.hasAttribute('data-kf-studio-root') && file !== 'src/App.vue') {
      region = element;
      break;
    }
    if (element.hasAttribute('data-kf-studio-root')) break;
  }
  const elements = [...document.querySelectorAll('[data-kf-studio-id]')].filter(element =>
    element.dataset.kfStudioFile === file && element.dataset.kfStudioId === region.dataset.kfStudioId);
  const instanceIndex = elements.indexOf(region);
  // modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
  const keys = previewInstanceKeys(region);
  const unique = keys.length > 0 && elements.every(other => other === region ||
    JSON.stringify(previewInstanceKeys(other)) !== JSON.stringify(keys));
  // end
  const heading = region.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"],[data-kf-label]');
  const label = title(target);
  return {
    file, elementId, label,
    regionElementId:region.dataset.kfStudioId,
    instanceCount:elements.length, instanceIndex,
    instanceLabel:title(heading || region) || label,
    ...(unique && {identity:keys.at(-1)[1],
      guardExpression:keys.map(([path,value]) => path + ' === ' + JSON.stringify(value)).join(' && ')}),
  };
}
// end

// modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
// Only the preview sandbox receives this script. Keep the page tree and its styles intact.
let releaseSelectionFrame;
// modified by jinlong.feng at 2026-12-13 对话与预览交互优化
function showSelectionFrame({file, id, index, count, identity, anchorId}) {
  let previous = '';
  function updateAnchor(box) {
    if (!anchorId) return;
    const current = JSON.stringify(box);
    if (current === previous) return;
    previous = current;
    notify('selection-bounds',{anchorId,box});
  }
  // end
  releaseSelectionFrame?.();
  if (!file || !id) return;
  const candidates = [...document.querySelectorAll('[data-kf-studio-id],[data-kf-edit-id],[data-kf-file]')].filter(node => {
    const origin = node.dataset.kfStudioFile || node.dataset.kfFile || 'src/App.vue';
    return origin === file && (node.dataset.kfStudioId || node.dataset.kfLabel || node.dataset.kfEditId) === id;
  });
  const target = identity !== undefined
    ? candidates.find(node => selectedPreviewInstance(node).identity === identity)
    : candidates.length === (count || 1) ? candidates[index] : null;
  if (!target) return;
  const host = document.createElement('div');
  host.setAttribute('aria-hidden', 'true');
  host.setAttribute('data-kf-selection-frame', '');
  host.style.cssText = 'all:initial;position:fixed;inset:0;overflow:hidden;z-index:2147483647;pointer-events:none';
  const shadow = host.attachShadow({mode:'closed'});
  const frame = document.createElement('div');
  // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修
  frame.style.cssText = 'position:absolute;outline:2px solid #1465ff;outline-offset:-1px;z-index:1';
  // end
  const label = document.createElement('span');
  label.style.cssText = 'position:absolute;color:white;background:#105ef5;padding:2px 8px;font:500 13px/20px system-ui,sans-serif;white-space:nowrap;border-radius:5px 5px 0 0;max-width:90vw;overflow:hidden;text-overflow:ellipsis';
  label.textContent = file.split('/').pop();
  for (const left of [0,50,100]) {
    for (const top of [0,50,100]) {
      if (left === 50 && top === 50) continue;
      const handle = document.createElement('span');
      handle.style.cssText = 'position:absolute;background:white;border:1px solid #1f62e9;width:8px;height:8px;transform:translate(-50%,-50%)';
      // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修
      handle.style.left = 'clamp(var(--handle-left), ' + left + '%, var(--handle-right))';
      handle.style.top = 'clamp(var(--handle-top), ' + top + '%, var(--handle-bottom))';
      // end
      frame.append(handle);
    }
  }
  shadow.append(frame,label);
  document.body.append(host);
  let task;
  function position() {
    task = 0;
    if (!target.isConnected || (identity !== undefined && selectedPreviewInstance(target).identity !== identity)) {
      releaseSelectionFrame();
      return;
    }
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手视觉精修
    const rect = target.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    const height = document.documentElement.clientHeight;
    const visible = rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0 &&
      rect.top < height && rect.left < width;
    host.style.display = visible ? 'block' : 'none';
    // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
    if (!visible || target.checkVisibility?.({visibilityProperty:true}) === false) {
      host.style.display = 'none';
      updateAnchor(null);
      return;
    }
    // end

    // Clip the frame to the viewport, moving only the handles inward at the edges.
    const inset = 5;
    // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
    let left = Math.max(0, rect.left);
    let top = Math.max(0, rect.top);
    let right = Math.min(width, rect.right);
    let bottom = Math.min(height, rect.bottom);
    // Account for inner scrolling lists and clipped tab panels.
    for (let box = target.parentElement; box && box !== document.body; box = box.parentElement) {
      const {overflowX,overflowY} = getComputedStyle(box);
      if (overflowX === 'visible' && overflowY === 'visible') continue;
      const bounds = box.getBoundingClientRect();
      if (overflowX !== 'visible') {
        left = Math.max(left,bounds.left);
        right = Math.min(right,bounds.right);
      }
      if (overflowY !== 'visible') {
        top = Math.max(top,bounds.top);
        bottom = Math.min(bottom,bounds.bottom);
      }
    }
    if (left >= right || top >= bottom) {
      host.style.display = 'none';
      updateAnchor(null);
      return;
    }
    // end
    frame.style.setProperty('--handle-left', (inset - left) + 'px');
    frame.style.setProperty('--handle-top', (inset - top) + 'px');
    frame.style.setProperty('--handle-right', (width - left - inset) + 'px');
    frame.style.setProperty('--handle-bottom', (height - top - inset) + 'px');
    Object.assign(frame.style, {
      left: left + 'px', top: top + 'px',
      width: (right - left) + 'px', height: (bottom - top) + 'px',
    });

    // Keep the filename outside the selection. The composer chip remains available for full-bleed content.
    const labelWidth = Math.ceil(label.getBoundingClientRect().width);
    const labelHeight = label.offsetHeight;
    let x = Math.min(left, width - labelWidth);
    let y;
    if (top >= labelHeight) {
      y = top - labelHeight;
      label.style.borderRadius = '5px 5px 0 0';
    } else if (bottom + labelHeight <= height) {
      y = bottom;
      label.style.borderRadius = '0 0 5px 5px';
    } else if (right + labelWidth <= width || left >= labelWidth) {
      x = right + labelWidth <= width ? right : left - labelWidth;
      y = top + inset;
      label.style.borderRadius = '5px';
    }
    label.style.visibility = y === undefined ? 'hidden' : 'visible';
    if (y !== undefined) {
      label.style.left = x + 'px';
      label.style.top = y + 'px';
    }
    // end
    // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
    updateAnchor({left,top,right,bottom,label:y === undefined ? null :
      {left:x,top:y,right:x + labelWidth,bottom:y + labelHeight}});
    // end
  }
  function schedule() {
    if (!task) task = requestAnimationFrame(position);
  }
  const resize = new ResizeObserver(schedule);
  resize.observe(target);
  const mutation = new MutationObserver(schedule);
  const root = document.getElementById('app');
  if (root) mutation.observe(root, {childList:true, subtree:true, attributes:true, attributeFilter:['data-kf-studio-keys']});
  window.addEventListener('resize', schedule);
  document.addEventListener('scroll', schedule, true);
  releaseSelectionFrame = () => {
    releaseSelectionFrame = undefined;
    window.removeEventListener('resize', schedule);
    document.removeEventListener('scroll', schedule, true);
    cancelAnimationFrame(task);
    resize.disconnect();
    mutation.disconnect();
    // modified by jinlong.feng at 2026-12-13 对话与预览交互优化
    updateAnchor(null);
    // end
    host.remove();
  };
  position();
}
// end

// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
function previewInstanceKeys(element) {
  const file = element.dataset.kfStudioFile;
  const owner = element.closest('[data-kf-studio-keys]');
  if (!owner || owner.dataset.kfStudioFile !== file) return [];
  const paths = (owner.dataset.kfStudioKeyPaths || '').split(',');
  let values;
  try { values = JSON.parse(owner.dataset.kfStudioKeys); } catch { return []; }
  if (!Array.isArray(values)) return [];
  return paths.flatMap((path, index) => path && !(index === 0 && owner.closest('[data-kf-studio-positional]')) && (
    typeof values[index] === 'string' && values[index].length <= 120 || Number.isFinite(values[index])
  ) ? [[path,values[index]]] : []);
}
// end

// modified by jinlong.feng at 2026-12-12 智能客户端对话改稿与预览联动
// Keep navigation separate from editing: it never picks a component or changes the selection frame.
let locationMenu;
let locationSequence = 0;
let locationHighlight;

function previewFile(node) {
  return node?.dataset.kfStudioFile || node?.dataset.kfFile ||
    (node?.hasAttribute('data-kf-edit-id') ? 'src/App.vue' : undefined);
}

function canRevealPreviewNode(node) {
  const rect = node.getBoundingClientRect();
  if (!rect.width || !rect.height || node.closest('[hidden],[aria-hidden="true"]') ||
      getComputedStyle(node).visibility !== 'visible' ||
      node.checkVisibility?.({opacityProperty:true, visibilityProperty:true}) === false) return false;
  // Hide clipped pages of a tab set, while keeping off-screen content in a scrollable pane reachable.
  let x = rect, y = rect;
  for (let parent = node.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
    const style = getComputedStyle(parent);
    const clipsX = style.overflowX === 'clip' || style.overflowX === 'hidden';
    const clipsY = style.overflowY === 'clip' || style.overflowY === 'hidden';
    const scrollsX = !clipsX && style.overflowX !== 'visible' && parent.scrollWidth > parent.clientWidth;
    const scrollsY = !clipsY && style.overflowY !== 'visible' && parent.scrollHeight > parent.clientHeight;
    if (!clipsX && !clipsY && !scrollsX && !scrollsY) continue;
    const bounds = parent.getBoundingClientRect();
    if ((clipsX && (x.right <= bounds.left || x.left >= bounds.right)) ||
        (clipsY && (y.bottom <= bounds.top || y.top >= bounds.bottom))) return false;
    if (scrollsX) x = bounds;
    if (scrollsY) y = bounds;
  }
  return true;
}

function locationTitle(node) {
  const heading = node.querySelector('h1,h2,h3,h4,h5,h6,[role="heading"],[data-kf-label]');
  return (node.dataset.kfLabel || node.getAttribute('aria-label') || heading?.innerText ||
    node.innerText || node.tagName).trim().replace(/\s+/g, ' ').slice(0, 48);
}

function locatePreviewChange(request) {
  const previous = locationMenu;
  locationMenu = undefined;
  locationHighlight?.cancel();
  // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
  if (request.endReview) return;
  // end
  const choosing = request.index != null;
  const menu = choosing && previous?.id === request.locateId ? previous : null;
  const query = menu?.query || request;
  const files = new Set((Array.isArray(query.files) ? query.files : [query.file]).filter(file => typeof file === 'string'));
  const target = files.has(query.target?.file) ? query.target : null;
  const selector = '[data-kf-studio-file],[data-kf-file],[data-kf-edit-id]';
  const elements = [...document.querySelectorAll(selector)].filter(node => files.has(previewFile(node)));
  const matches = target?.id ? elements.filter(node => previewFile(node) === target.file &&
    (node.dataset.kfStudioId || node.dataset.kfLabel || node.dataset.kfEditId) === target.id) : [];
  // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
  const reviewing = !!request.reviewId;
  const isRoot = node => node.hasAttribute('data-kf-studio-root') ||
    previewFile(node.parentElement?.closest(selector)) !== previewFile(node);
  // A selected region replaces just its own file's root, not the other changed components.
  const roots = !matches.length ? elements.filter(isRoot) : reviewing
    ? [...matches, ...elements.filter(node => previewFile(node) !== target.file && isRoot(node))]
    : matches;
  // end
  const candidates = roots.filter(canRevealPreviewNode);
  let found;
  if (choosing) {
    // A live refresh can replace, reorder or rebind items while the user is reading the menu.
    const current = candidates[request.index];
    const saved = menu?.choices.get(current);
    if (saved && saved.index === request.index && saved.label === locationTitle(current) &&
        saved.keys === JSON.stringify(previewInstanceKeys(current))) found = current;
  } else if (matches.length && target.identity !== undefined) {
    const keyed = matches.filter(node => previewInstanceKeys(node).at(-1)?.[1] === target.identity);
    if (keyed.length === 1 && candidates.includes(keyed[0])) found = keyed[0];
  } else if (!target || (matches.length === 1 && (target.count ?? 1) === 1)) {
    if (candidates.length === 1) found = candidates[0];
  }

  // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
  if (reviewing && !choosing && !found) {
    if (!target) found = candidates[0];
    else if (matches.length === 1 && (target.count ?? 1) === 1 &&
        target.identity === undefined && candidates.includes(matches[0])) found = matches[0];
  }
  let reviewData;
  if (!found || reviewing) {
    // end
    const id = ++locationSequence;
    const choices = new WeakMap();
    const labels = candidates.map((node,index) => {
      const label = locationTitle(node);
      choices.set(node, {index, label, keys:JSON.stringify(previewInstanceKeys(node))});
      return files.size > 1 ? label + ' · ' + previewFile(node).split('/').pop() : label;
    });
    if (labels.length) locationMenu = {id,query,choices};
    // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
    if (reviewing) {
      const options = candidates.map(node => ({label:choices.get(node).label, file:previewFile(node)}));
      const data = {reviewId:request.reviewId, locateId:id, index:candidates.indexOf(found), options};
      if (!found) return notify('change-locations',data);
      // Resolve only the current instance. The comparison uses its stable identity, never a row index.
      const instance = found.dataset.kfStudioId ? selectedPreviewInstance(found) : null;
      if (instance) options[data.index].target = {
        file:instance.file, id:instance.regionElementId, count:instance.instanceCount, identity:instance.identity,
      };
      // Only an explicit edit action turns the revalidated instance into an editor selection.
      if (request.edit) {
        data.selection = {file:previewFile(found), id:instance?.elementId || found.dataset.kfEditId,
          label:locationTitle(found), selectedInstance:instance};
        return notify('change-locations',data);
      }
      reviewData = data;
    } else {
      notify('locations', {file:query.file,files:[...files],labels,locateId:id});
      return;
    }
    // end
  }

  found.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
  const box = found.getBoundingClientRect();
  if (box.bottom <= 0 || box.top >= innerHeight || box.right <= 0 || box.left >= innerWidth) {
    // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
    if (reviewing) notify('change-locations',{reviewId:request.reviewId,options:[],index:-1});
    else notify('locations', {file:query.file,files:[...files],labels:[]});
    // end
    return;
  }
  const accent = {outline:'3px solid #3478f6',outlineOffset:'-3px'};
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
  if (reviewing) {
    notify('change-locations',reviewData);
    const steady = {outline:'2px solid #3478f6',outlineOffset:'-2px'};
    locationHighlight = found.animate([reduced ? steady : accent,steady],
      {duration:reduced ? 0 : 300,fill:'forwards'});
    return;
  }
  // end
  const highlight = found.animate([accent,{...accent,offset:0.5},
    {...accent,outlineColor:reduced ? '#3478f6' : 'transparent'}], {duration:1300});
  locationHighlight = highlight;
  highlight.onfinish = () => { if (locationHighlight === highlight) locationHighlight = null; };
}
// end
