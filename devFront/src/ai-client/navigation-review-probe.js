// modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
// Runs only inside the disposable, sandboxed mock preview.
(() => {
  const landmarks = 'nav,[role="navigation"],[role="tablist"],[role="menu"],.el-menu,.app-nav,.bottom-nav,.bottom-navigation,.bottom-tabs,.tabbar,.tab-bar,.nav-bar';
  const actionable = 'button,a[href],[role="link"],[role="button"],[role="tab"],[role="menuitem"],[tabindex],.el-menu-item,[data-page-id]';
  const normalize = text => (text || '').trim().replace(/\s+/gu, ' ');
  const fileOf = element => element?.closest('[data-kf-studio-file]')?.dataset.kfStudioFile;
  const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

  function visible(element) {
    if (!element || !element.getClientRects().length) return false;
    const box = element.getBoundingClientRect();
    return box.width > 0 && box.height > 0 &&
      (element.checkVisibility ? element.checkVisibility({opacityProperty:true, visibilityProperty:true})
                               : getComputedStyle(element).visibility === 'visible');
  }

  function accessibleLabel(element) {
    const referenced = (element.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
    const labels = referenced.map(id => document.getElementById(id)?.textContent || '').join(' ');
    const aria = normalize(labels || element.getAttribute('aria-label'));
    if (aria) return aria;
    let text = element.innerText;
    if (element.querySelector('svg,[aria-hidden="true"]')) {
      const copy = element.cloneNode(true);
      copy.querySelectorAll('svg,[aria-hidden="true"]').forEach(node => node.remove());
      text = copy.textContent;
    }
    return normalize(text) || normalize(element.getAttribute('title'));
  }

  function atBottom(group) {
    const box = group.getBoundingClientRect();
    return box.height > 0 && box.height <= innerHeight / 4 && box.bottom >= innerHeight - 52 &&
      box.bottom <= innerHeight + 2 && box.top >= innerHeight / 2;
  }

  function availableControls(group) {
    let controls = [...group.querySelectorAll(actionable)].filter(visible);
    if (!controls.length) controls = [...group.querySelectorAll('li,.nav-item,.tab-item,[data-kf-studio-id]')]
      .filter(el => visible(el) && (el.matches('li,.nav-item,.tab-item') || getComputedStyle(el).cursor === 'pointer'))
      .filter((el,i,nodes) => !nodes.some(other => other !== el && other.contains(el)));
    if (!controls.length) controls = [...group.children].filter(visible);
    return controls;
  }

  function locate(page, spec) {
    const all = [...document.querySelectorAll(landmarks)].filter(visible);
    // Custom layouts occasionally group navigation buttons without an HTML nav landmark.
    if (!all.length) {
      const titles = new Set(spec.pages.map(item => normalize(item.title)));
      for (const element of document.querySelectorAll(actionable)) {
        if (!visible(element) || !titles.has(accessibleLabel(element))) continue;
        const group = element.parentElement;
        if (group && group.id !== 'app' && !all.includes(group) &&
            availableControls(group).filter(el => titles.has(accessibleLabel(el))).length > 1) all.push(group);
      }
    }
    const groups = spec.bottom && all.some(atBottom) ? all.filter(atBottom) : all;
    const matching = new Map();
    for (const group of groups) {
      for (const element of availableControls(group)) {
        if (accessibleLabel(element) === normalize(page.title) && !matching.has(element))
          matching.set(element, {group:element.closest(landmarks) || group, element});
      }
    }
    let entries = [...matching.values()];
    if (entries.length > 1 || spec.pages.filter(p => normalize(p.title) === normalize(page.title)).length > 1) {
      entries = entries.filter(({element}) => element.dataset.pageId === page.id ||
        ['#' + page.id, '#/' + page.id].includes(element.getAttribute('href')));
      if (entries.length !== 1) return {message:'有同名导航入口，无法唯一定位「' + page.title + '」。请为对应入口标明具体页面。',file:fileOf(groups[0])};
    }
    return entries.length ? entries[0] : {message:'预览中找不到可见的「' + page.title + '」导航入口。',file:fileOf(groups[0])};
  }

  function hitControl(element) {
    if (!visible(element) || element.closest('[inert],[aria-disabled="true"],:disabled')) return false;
    const box = element.getBoundingClientRect();
    const x = (Math.max(0, box.left) + Math.min(innerWidth, box.right)) / 2;
    const y = (Math.max(0, box.top) + Math.min(innerHeight, box.bottom)) / 2;
    return x >= 0 && x < innerWidth && y >= 0 && y < innerHeight && element.contains(document.elementFromPoint(x,y));
  }

  function safelyClickable(element) {
    const link = element.closest('a');
    if (link && (link.hasAttribute('download') || (link.target && link.target !== '_self') ||
        (link.hasAttribute('href') && !/^(?:#|\/(?![\/\\]))/u.test(link.getAttribute('href'))))) return false;
    return !element.closest('form') || element.matches('button[type="button"],[role="tab"]');
  }

  // Local SPA links may use a click handler with a slash URL. Only hash navigation may
  // use the browser default; the sandbox must never load a server URL during inspection.
  document.addEventListener('click', event => {
    const anchor = event.target.closest?.('a[href]');
    if (anchor && !anchor.getAttribute('href').startsWith('#')) event.preventDefault();
  }, true);

  function selected(group, element, pages) {
    const titles = new Set(pages.map(p => normalize(p.title)));
    const peers = availableControls(group).filter(el => titles.has(accessibleLabel(el)));
    const state = el => el.closest('[role="tab"],[role="menuitem"],li')?.closest(landmarks) === group ?
      [...new Set([el,el.closest('[role="tab"],[role="menuitem"],li')])] : [el];
    const ariaState = nodes => nodes.some(el => el.matches('[aria-current],[aria-pressed],[aria-selected]'));
    const hasSemanticState = peers.some(el => ariaState(state(el)));
    const markers = [
      el => (el.hasAttribute('aria-current') && !['false',''].includes(el.getAttribute('aria-current'))) ||
        el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-pressed') === 'true',
      el => /(?:^|\s|--|__)(?:active|selected|current|is-active|is-selected|router-link-exact-active)(?:\s|$)/.test(el.className) ||
        ['active','selected','current'].includes(el.dataset.state),
    ];
    // Element Plus uses its primary modifier for the selected navigation button.
    if (peers.some(el => !el.classList.contains('el-button--primary')))
      markers.push(el => el.classList.contains('el-button--primary'));
    let confirmed = false;
    for (const marker of markers) {
      const marked = peers.filter(el => state(el).some(marker));
      if (!marked.length) {
        if (marker === markers[0] && hasSemanticState) return false;
        continue;
      }
      if (marked.length !== 1 || marked[0] !== element) return false;
      confirmed = true;
    }
    return confirmed;
  }

  function activePages(pages) {
    const files = new Set([...document.querySelectorAll('#app [data-kf-studio-root][data-kf-studio-file]')]
      .filter(el => {
        if (!visible(el)) return false;
        const box = el.getBoundingClientRect();
        return box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
      }).map(el => el.dataset.kfStudioFile));
    return pages.filter(page => files.has(page.file));
  }

  async function visit(page, spec) {
    const link = locate(page, spec);
    if (link.message) return {...link,file:link.file || spec.ownerFile,signature:'navigation/' + page.id + '/entry'};
    const {group,element} = link;
    const file = fileOf(element) || fileOf(group) || spec.ownerFile;
    if (spec.bottom && !atBottom(group)) return {file,signature:'navigation/' + page.id + '/bottom',message:'「' + page.title + '」入口所在导航栏没有显示在当前视口底部。'};
    if (!safelyClickable(element)) return {file,signature:'navigation/' + page.id + '/action',message:'「' + page.title + '」入口会离开模拟预览或提交表单，无法在导航验收中实点。'};
    if (!hitControl(element)) return {file,signature:'navigation/' + page.id + '/click',message:'「' + page.title + '」导航入口不可点击，请检查遮挡、位置和禁用状态。'};
    element.click();
    const until = performance.now() + 2000;
    let problem, condition;
    do {
      // Vue updates DOM and active classes asynchronously. Re-locate both after each render.
      await pause(40);
      const actual = activePages(spec.pages);
      const current = locate(page, spec);
      if (actual.length !== 1 || actual[0].id !== page.id) {
        const seen = actual.map(p => '「' + p.title + '」').join('、') || '无法识别的页面';
        condition = 'destination';
        problem = '点击「' + page.title + '」后应显示「' + page.title + '」，实际显示' + seen + '。';
      } else if (!current.element || !hitControl(current.element) || !selected(current.group,current.element,spec.pages)) {
        condition = 'selection';
        problem = '已进入「' + page.title + '」，对应的可见导航入口没有成为唯一选中项。';
      } else if (spec.bottom && !atBottom(current.group)) {
        condition = 'bottom';
        problem = '进入「' + page.title + '」后导航栏没有保留在视口底部。';
      } else return;
    } while (performance.now() < until);
    return {file:condition === 'destination' ? spec.handlerFile || file : file,
      signature:'navigation/' + page.id + '/' + condition,message:problem};
  }

  window.addEventListener('message', async event => {
    if (event.source !== parent || event.data?.channel !== 'kf-start-navigation-review' || !event.ports[0]) return;
    const {spec} = event.data;
    const port = event.ports[0];
    try {
      const checked = [];
      if (!spec.targets.length) {
        const finding = await visit(spec.home,spec);
        if (finding) { port.postMessage({finding}); return; }
      }
      for (const target of spec.targets) {
        const finding = await visit(target,spec) || await visit(spec.home,spec);
        if (finding) {
          port.postMessage({finding});
          return;
        }
        checked.push(target.id);
      }
      port.postMessage({checked});
    } catch (error) {
      port.postMessage({finding:{signature:'navigation/probe',message:'导航实点失败：' + String(error.message || error)}});
    } finally { port.close(); }
  });
})();
// end
