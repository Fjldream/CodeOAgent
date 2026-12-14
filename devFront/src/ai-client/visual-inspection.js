// modified by jinlong.feng at 2026-12-12 智能客户端视觉质量验收与自动修复
// Injected into a disposable preview. All measurements use CSS pixels, including canvas surfaces.
export function inspectVisualLayout(root,pageFile) {
  const doc = root.ownerDocument;
  const viewport = doc.documentElement;
  const width = viewport.clientWidth, height = viewport.clientHeight;
  const findings = [];
  const styles = new Map(), boxes = new Map(), counts = new Map();
  const action = 'button,a[href],input:not([type=hidden]),select,textarea,[role=button],[role=tab],[role=link],[role=menuitem],[data-page-id]';
  const chart = '[_echarts_instance_],[data-echarts],[data-chart]';
  const media = 'img,canvas,svg,video,iframe';
  const overlay = '[aria-modal=true],dialog[open],[role=tooltip],.el-overlay,.el-popper,.el-message,.el-notification';
  const muted = 'script,style,template,[hidden],[inert],[aria-hidden=true],.sr-only,.visually-hidden,.el-sr-only,.el-carousel__item:not(.is-active)';
  const number = value => Number.parseFloat(value) || 0;
  const pixels = value => Math.round(value) + 'px';
  const size = box => Math.round(box.width) + '×' + Math.round(box.height) + 'px';
  const clips = value => value === 'hidden' || value === 'clip';
  const scrolls = value => value === 'auto' || value === 'scroll';
  const inView = box => box.right > 0 && box.bottom > 0 && box.top < height && box.left < width;
  // A page may render several roots, or forward entirely to a child component without its own marker.
  const pageRoots = pageFile ? [...root.querySelectorAll('[data-kf-studio-root]')]
    .filter(node => node.dataset.kfStudioFile === pageFile) : [];
  let content = false, pageContent = false;

  function style(element) {
    if (!styles.has(element)) styles.set(element,doc.defaultView.getComputedStyle(element));
    return styles.get(element);
  }

  function bounds(element) {
    if (!boxes.has(element)) boxes.set(element,element.getBoundingClientRect());
    return boxes.get(element);
  }

  function add(kind,element,message,related) {
    // One failed grid can repeat in hundreds of rows. Keep space for other defects.
    const count = counts.get(kind) || 0;
    if (count >= 4 || findings.some(item => item.kind === kind &&
      (item.element.contains(element) || (related && item.related === related)))) return;
    counts.set(kind,count+1);
    findings.push({kind,element,message,related});
  }

  function inspectChart(element) {
    const box = bounds(element), css = style(element);
    const compact = /sparkline|(?:mini|micro)[-_]?chart/i.test(element.className);
    if (box.width < (compact ? 4 : 48) || box.height < (compact ? 4 : 32)) {
      add('chart',element,'图表容器仅有 ' + size(box) + '，请设置可读的宽高并随布局重排。');
      return;
    }
    const surface = element.querySelector('canvas,svg');
    if (!surface) {
      if (element.hasAttribute('_echarts_instance_')) add('chart',element,'图表已初始化，容器内没有可显示的画布。');
      return;
    }
    if (surface.matches('canvas') && (!surface.width || !surface.height)) {
      add('chart',element,'图表画布的像素尺寸为 ' + size(surface) + '，请在容器可见后重新调整画布。',surface);
      return;
    }
    // ECharts measures the content box. Ignore backing-store pixels and devicePixelRatio.
    const inner = {
      width:(element.clientWidth-number(css.paddingLeft)-number(css.paddingRight))*box.width/(element.offsetWidth || box.width),
      height:(element.clientHeight-number(css.paddingTop)-number(css.paddingBottom))*box.height/(element.offsetHeight || box.height),
    };
    const drawn = bounds(surface);
    if (['width','height'].some(axis => drawn[axis] < 4 ||
        Math.abs(drawn[axis]-inner[axis]) > Math.max(8,inner[axis]*0.12))) {
      add('chart',element,'图表绘制区 ' + size(drawn) + ' 与容器内容区 ' + size(inner) +
        ' 不匹配，请在容器变化后调用 resize。',surface);
    }
  }

  function inspectEdges(element,box,isText) {
    let horizontal = true, vertical = true;
    for (let parent = isText ? element : element.parentElement; parent && parent !== viewport; parent=parent.parentElement) {
      const css = style(parent);
      if (parent !== element && css.position === 'fixed' && !inView(bounds(parent))) return;
      // Element Plus synchronizes its clipped header with the table body, and translates scrollable tabs.
      if (horizontal && parent.matches('.el-table--scrollable-x .el-table__header-wrapper,' +
          '.el-table--scrollable-x .el-table__footer-wrapper,.el-tabs__nav-wrap.is-scrollable .el-tabs__nav-scroll'))
        horizontal = false;
      const cropX = horizontal && clips(css.overflowX);
      const cropY = vertical && clips(css.overflowY);
      if (cropX || cropY) {
        const frame = bounds(parent);
        if ((cropX && (box.left < frame.left-4 || box.right > frame.right+4)) ||
            (cropY && (box.top < frame.top-4 || box.bottom > frame.bottom+4))) {
          if (css.textOverflow === 'ellipsis' || number(css.webkitLineClamp) > 0) return;
          add('overflow',element,(isText ? '文字' : '内容') + ' ' + size(box) +
            ' 被 ' + size(frame) + ' 的容器裁剪，请调整可用空间或换行。',parent);
          return;
        }
      }
      // A wide table or a long list inside its own scroller does not overflow the page.
      if (parent !== doc.body && parent !== root) {
        if (scrolls(css.overflowX) && parent.scrollWidth > parent.clientWidth) horizontal = false;
        if (scrolls(css.overflowY) && parent.scrollHeight > parent.clientHeight) vertical = false;
        if (!horizontal && !vertical) return;
      }
    }
    if (!horizontal) return;
    const excess = Math.max(-box.left,box.right-width);
    if (excess > 4) {
      add('overflow',element,'宽 ' + pixels(box.width) + ' 的' + (isText ? '文字' : '内容') +
        ' 超出视口' + (-box.left > box.right-width ? '左侧' : '右侧') + ' ' + pixels(excess) + '，请自适应可用宽度。');
    }
  }

  function hiddenByScroll(element,cover,box,x,y) {
    let floating = cover;
    while (floating && !['fixed','sticky'].includes(style(floating).position)) floating = floating.parentElement;
    for (let parent = element; parent; parent=parent.parentElement) {
      const css = style(parent);
      const limit = bounds(parent);
      if (parent !== viewport && parent !== doc.body &&
          ((css.overflowX !== 'visible' && (x < limit.left || x >= limit.right)) ||
           (css.overflowY !== 'visible' && (y < limit.top || y >= limit.bottom)))) return true;
      if (css.position === 'fixed') break;
      if (floating && !floating.contains(parent) && !clips(css.overflowY) &&
          (parent === viewport || scrolls(css.overflowY))) {
        const remaining = parent.scrollHeight - parent.clientHeight - parent.scrollTop;
        if ((remaining > 0 && box.bottom - remaining <= bounds(floating).top) ||
            (parent.scrollTop > 0 && box.top + parent.scrollTop >= bounds(floating).bottom)) return true;
      }
    }
    return false;
  }

  function inspectHit(element,box,control) {
    if (!inView(box) || box.width < 8 || box.height < 8 || style(element).pointerEvents === 'none') return;
    if (control && element.matches(':disabled,[aria-disabled=true]')) return;
    const y = box.top + box.height/2;
    if (y < 0 || y >= height) return;
    const hits = [];
    for (const ratio of [0.5,0.24,0.76]) {
      const x = box.left + box.width*ratio;
      if (x < 0 || x >= width) continue;
      const hit = doc.elementFromPoint(x,y);
      if (!hit || hit.contains(element) || element.contains(hit) || hit.closest(overlay)) continue;
      if (hit.closest('label')?.control === element) continue;
      // A fixed footer above a scrollable list is fine if the user can move this item clear of it.
      if (hiddenByScroll(element,hit,box,x,y)) continue;
      // Transparent layers still intercept clicks, but do not hide plain text.
      if (!control && !hit.textContent.trim() && !hit.matches(media) &&
          style(hit).backgroundColor === 'rgba(0, 0, 0, 0)' && style(hit).backgroundImage === 'none') continue;
      hits.push(hit);
    }
    if (hits.length < 2) return;
    add('occlusion',element,control ? '控件被其他图层挡住，多个点击位置无法命中，请检查层级和留白。' :
      '文字被其他元素遮挡，请调整定位和间距。',hits[0]);
  }

  // Compare peers only. Different height cards that share a top, centre or baseline are valid.
  const groups = new Map();
  function inspectPeers(element,box) {
    const parent = element.parentElement;
    if (!parent || box.width < 50 || box.height < 24 ||
        !['flex','inline-flex','grid','inline-grid'].includes(style(parent).display) ||
        ['absolute','fixed','sticky'].includes(style(element).position)) return;
    const siblings = groups.get(parent) || [];
    for (const sibling of siblings) {
      const other = bounds(sibling);
      const dx = Math.min(box.right,other.right)-Math.max(box.left,other.left);
      const dy = Math.min(box.bottom,other.bottom)-Math.max(box.top,other.top);
      if (dx > 8 && dy > 8 && dx*dy > 0.08*Math.min(box.width*box.height,other.width*other.height)) {
        add('alignment',element,'并排内容相互重叠 ' + pixels(dx) + ' × ' + pixels(dy) + '，请检查栅格、定位和外边距。',sibling);
        break;
      }
      if (element.tagName !== sibling.tagName || Math.abs(box.width-other.width) > 4 ||
          Math.abs(box.height-other.height) > 4) continue;
      const row = dx <= 0 && dy > 0.5*Math.min(box.height,other.height);
      const column = dy <= 0 && dx > 0.5*Math.min(box.width,other.width);
      if (!row && !column) continue;
      const offset = Math.abs(row ? box.top-other.top : box.left-other.left);
      if (offset >= 12) {
        add('alignment',element,(row ? '同排等高元素的顶部' : '同列等宽元素的左侧') +
          ' 相差 ' + pixels(offset) + '，请核对对齐方式与偏移。',sibling);
        break;
      }
    }
    if (siblings.length === 8) siblings.shift();
    siblings.push(element);
    groups.set(parent,siblings);
  }

  const range = doc.createRange();
  for (const element of [root,...root.querySelectorAll('*')]) {
    if (element.closest(muted) || element.parentElement?.closest(chart+',svg') || !element.getClientRects().length) continue;
    if (element.checkVisibility ? !element.checkVisibility({opacityProperty:true,visibilityProperty:true}) :
        style(element).visibility !== 'visible' || style(element).opacity === '0') continue;
    const box = bounds(element);
    if (style(element).position === 'fixed' && !inView(box)) continue;
    const control = element.matches(action), graph = element.matches(chart);
    if (graph) inspectChart(element);
    if (box.width <= 1 || box.height <= 1) continue;
    const visual = graph || control || element.matches(media) || style(element).backgroundImage.startsWith('url(');
    const text = [...element.childNodes].filter(node=>node.nodeType===3 && node.textContent.trim());
    if (inView(box) && (visual || text.length)) {
      content = true;
      if (!pageContent && (!element.closest('header,nav,aside,footer,[role=navigation],[role=banner]') ||
          pageRoots.some(node=>node.contains(element)))) pageContent = true;
    }
    if (element !== root && (visual || text.length || element.childElementCount)) {
      inspectPeers(element,box);
      if (visual || text.length || element.matches('main,section,article,header,footer,nav,table,[data-kf-studio-root]') ||
          (box.width > width+4 && element.textContent.trim()))
        inspectEdges(element,box,false);
    }
    if (control) inspectHit(element,box,true);
    if (graph || element.matches('textarea,select,option') || element.closest('[contenteditable=true]')) continue;
    for (const node of text) {
      range.selectNodeContents(node);
      const lines = range.getClientRects();
      if (!lines.length) continue;
      inspectEdges(element,range.getBoundingClientRect(),true);
      if (!element.closest(action)) inspectHit(element,lines[0],false);
    }
  }
  if ((!content || (pageRoots.length && !pageContent)) && !findings.length)
    add('blank',pageRoots[0] || root,'页面首屏未找到可见文字、控件或图形，请检查页面挂载、隐藏状态与布局高度。');
  return findings;
}
// end
