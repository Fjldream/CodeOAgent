// modified by jinlong.feng at 2026-11-20 KF助手浮动对话窗
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, watchEffect } from 'vue';

export function useAssistantWindow(props, owner, emit) {
  const surface = ref(null);
  const handle = ref(null);
  const dock = ref(null);
  const frame = props.embedded ? window.frameElement : null;
  const host = frame ? window.parent : window;
  const opener = document.activeElement;
  const viewport = ref({ width: host.innerWidth, height: host.innerHeight });
  // modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗
  const placement = ref(null);
  const maximized = ref(false);
  let gesture = null;
  const storageKey = () => 'kf.assistant.position.' + (frame ? 'editor.' : 'center.') + owner.value;
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));
  const bounds = computed(() => {
    const { width, height } = viewport.value;
    const margin = width < 560 || height < 450 ? 6 : 20;
    const maxW = Math.max(1, width - 2 * margin);
    const maxH = Math.max(1, height - 2 * margin);
    return { margin, maxW, maxH, minW: Math.min(360, maxW), minH: Math.min(340, maxH) };
  });
  const windowRect = computed(() => {
    const { width, height } = viewport.value;
    const { margin, minW, maxW, minH, maxH } = bounds.value;
    if (maximized.value) return { x: margin, y: margin, w: maxW, h: maxH };
    const saved = placement.value;
    // modified by jinlong.feng at 2026-12-12 智能客户端与开发助手工作台设计还原
    const w = clamp(saved?.w ?? clamp(Math.round(width * 0.735), 930, 1380), minW, maxW);
    const h = clamp(saved?.h ?? clamp(Math.round(height * 0.69), 560, 860), minH, maxH);
    const x = saved?.x ?? Math.round((width - w) * 0.58);
    const y = saved?.y ?? Math.round((height - h) * 0.76);
    return { x: clamp(x, margin, width - margin - w), y: clamp(y, margin, height - margin - h), w, h };
    // end
  });
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
// modified by jinlong.feng at 2026-11-27 KF助手小窗尺寸记忆
  const miniSize = ref({});
  const miniSizeKey = () => 'kf.assistant.mini-size.' + owner.value;
  const miniWidth = (value) => clamp(value, Math.min(300, bounds.value.maxW), bounds.value.maxW);
  const miniHeight = (value) => clamp(value, Math.min(240, bounds.value.maxH), bounds.value.maxH);
  function readMiniSize() {
    if (!owner.value) return;
    try {
      const saved = JSON.parse(localStorage.getItem(miniSizeKey()));
      miniSize.value = {
        w: Number.isFinite(saved?.w) && saved.w > 0 ? saved.w : undefined,
        h: Number.isFinite(saved?.h) && saved.h > 0 ? saved.h : undefined,
      };
    } catch { /* Keep the in-memory size if storage is unavailable. */ }
  }
  function rememberMiniSize() {
    if (!owner.value) return;
    try {
      localStorage.setItem(miniSizeKey(), JSON.stringify(miniSize.value));
    } catch { /* The current window can still restore its in-memory size. */ }
  }
  watch(owner, () => { miniSize.value = {}; readMiniSize(); });

// end
  const miniRect = computed(() => {
    const { width, height } = viewport.value;
// modified by jinlong.feng at 2026-11-27 KF助手小窗尺寸记忆
    const { margin } = bounds.value;
    const w = miniWidth(miniSize.value.w ?? 380);
    const h = miniHeight(miniSize.value.h ?? clamp(Math.round(height * 0.46), 300, 408));
// end
    return { x: width - margin - w, y: height - margin - h, w, h };
  });
// end
  const dockRect = computed(() => {
    const { width, height } = viewport.value;
    const gap = bounds.value.margin;
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
    const size = Math.min(44, bounds.value.maxW, bounds.value.maxH);
    return { x: width - size - gap, y: height - size - gap, w: size, h: size };
// end
  });
// modified by jinlong.feng at 2026-11-27 KF助手窗口切换动效
  const mode = computed(() => props.minimized ? 'icon' : props.mini ? 'mini' : 'expanded');
  const targetRect = computed(() => props.minimized ? dockRect.value : props.mini ? miniRect.value : windowRect.value);
  function rectStyle({ x, y, w, h }) {
    return { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' };
  }
  const geometry = computed(() => rectStyle(targetRect.value));
  const reducedMotion = host.matchMedia('(prefers-reduced-motion: reduce)');
  let outline;
  let reveal;
  function stopTransition() {
    outline?.remove();
    outline = null;
    reveal?.cancel();
    reveal = null;
  }
  watch([mode, targetRect], ([nextMode, to], [previousMode, previousRect]) => {
    if (nextMode === previousMode) return;
    const element = frame || surface.value;
    if (!element?.animate || reducedMotion.matches) return;

    // Keep the real hit area at its destination so KF can accept the next click during a collapse.
    const box = outline?.getBoundingClientRect();
    const from = box ? { x: box.x, y: box.y, w: box.width, h: box.height } : previousRect;
    const startRadius = outline ? host.getComputedStyle(outline).borderRadius : previousMode === 'icon' ? '22px' : '12px';
    const opacity = reveal ? host.getComputedStyle(element).opacity : '0.58';
    stopTransition();
    const trace = host.document.createElement('div');
    trace.setAttribute('aria-hidden', 'true');
    Object.assign(trace.style, rectStyle(to), {
      position: 'fixed', pointerEvents: 'none', boxSizing: 'border-box', contain: 'strict',
      zIndex: host.getComputedStyle(element).zIndex, border: '1px solid rgba(86, 111, 153, .48)',
      background: 'rgba(226, 234, 248, .14)', borderRadius: nextMode === 'icon' ? '22px' : '12px',
    });
    host.document.body.append(trace);
    outline = trace;
    const duration = to.w * to.h < from.w * from.h ? 180 : 210;
    const timing = { duration, easing: 'cubic-bezier(.2,.75,.2,1)' };
    const motion = trace.animate([
      { ...rectStyle(from), borderRadius: startRadius, opacity: 1 },
      { ...rectStyle(to), borderRadius: trace.style.borderRadius, opacity: 0 },
    ], timing);
    reveal = element.animate([{ opacity }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
    motion.onfinish = () => {
      if (outline === trace) stopTransition();
    };
  });
// end
  watchEffect(() => {
    if (frame)
      Object.assign(frame.style, geometry.value, { borderRadius: props.minimized ? '24px' : '12px' });
  });
  watch(owner, (account) => {
    placement.value = null;
    maximized.value = false;
    if (!account) return;
    try {
      const saved = JSON.parse(sessionStorage.getItem(storageKey()));
      if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y)) {
        const restored = { x: saved.x, y: saved.y };
        if (Number.isFinite(saved.w) && Number.isFinite(saved.h))
          Object.assign(restored, { w: saved.w, h: saved.h });
        placement.value = restored;
        maximized.value = saved.maximized === true;
      }
    } catch {
      /* Ignore invalid or unavailable preferences. */
    }
  });
  function remember() {
    if (!owner.value) return;
    try {
      sessionStorage.setItem(
        storageKey(),
        JSON.stringify({ ...placement.value, maximized: maximized.value }),
      );
    } catch {
      /* Storage may be unavailable. */
    }
  }
  function toggleMaximized() {
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
    if (props.mini) { emit('expand'); return; }
// end
    if (!maximized.value) placement.value = { ...windowRect.value };
    maximized.value = !maximized.value;
    remember();
  }
  function pointerPosition(event) {
    const box = frame?.getBoundingClientRect();
    return { x: event.clientX + (box?.left || 0), y: event.clientY + (box?.top || 0) };
  }
  function startDrag(event, edge = '') {
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
// modified by jinlong.feng at 2026-11-27 KF助手小窗尺寸记忆
    if (event.button !== 0 || !event.isPrimary || props.minimized) return;
    if (props.mini ? !['n', 'w', 'nw'].includes(edge) : maximized.value) return;
// modified by jinlong.feng at 2026-11-27 KF助手窗口切换动效
    stopTransition();
// end
    gesture = { id: event.pointerId, edge, mini: props.mini, initialSize: { ...miniSize.value }, start: pointerPosition(event),
      rect: props.mini ? miniRect.value : windowRect.value };
// end
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function moveDrag(event) {
    if (gesture?.id !== event.pointerId) return;
    const { start, rect, edge } = gesture;
    const { margin, maxW, maxH, minW, minH } = bounds.value;
    const point = pointerPosition(event);
    const dx = point.x - start.x;
    const dy = point.y - start.y;
// modified by jinlong.feng at 2026-11-27 KF助手小窗尺寸记忆
    if (gesture.mini) {
      if (edge.includes('w')) miniSize.value.w = dx ? miniWidth(rect.w - dx) : gesture.initialSize.w;
      if (edge.includes('n')) miniSize.value.h = dy ? miniHeight(rect.h - dy) : gesture.initialSize.h;
      return;
    }
// end
    if (!edge) {
      placement.value = {
        ...rect,
        x: clamp(rect.x + dx, margin, margin + maxW - rect.w),
        y: clamp(rect.y + dy, margin, margin + maxH - rect.h),
      };
      return;
    }
    let { x, y, w, h } = rect;
    const right = x + w;
    const bottom = y + h;
    if (edge.includes('w')) {
      x = clamp(x + dx, margin, right - minW);
      w = right - x;
    }
    if (edge.includes('e')) w = clamp(w + dx, minW, margin + maxW - x);
    if (edge.includes('n')) {
      y = clamp(y + dy, margin, bottom - minH);
      h = bottom - y;
    }
    if (edge.includes('s')) h = clamp(h + dy, minH, margin + maxH - y);
    placement.value = { x, y, w, h };
  }
  function endDrag(event) {
    if (gesture?.id !== event.pointerId) return;
// modified by jinlong.feng at 2026-11-27 KF助手小窗尺寸记忆
    if (gesture.mini) rememberMiniSize();
    else remember();
// end
    gesture = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId))
      event.currentTarget.releasePointerCapture(event.pointerId);
  }
  function moveByKey(event) {
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
    if (props.mini || maximized.value) return;
// end
    const offset = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key];
    if (!offset) return;
    event.preventDefault();
    event.stopPropagation();
    const { margin, maxW, maxH, minW, minH } = bounds.value;
    let { x, y, w, h } = windowRect.value;
    if (event.shiftKey) {
      w = clamp(w + offset[0] * 24, minW, maxW);
      h = clamp(h + offset[1] * 24, minH, maxH);
    } else {
      x += offset[0] * 24;
      y += offset[1] * 24;
    }
    placement.value = {
      x: clamp(x, margin, margin + maxW - w),
      y: clamp(y, margin, margin + maxH - h),
      w,
      h,
    };
    remember();
  }
  // end
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
  function minimize() {
    if (!props.minimized) emit('minimize');
  }
  function outsideClick(event) {
    if (props.minimized || props.mini || gesture) return;
    if (event.composedPath().includes(frame || surface.value)) return;
    emit('shrink');
  }
  watch(() => props.minimized, async (minimized) => {
    await nextTick();
    if (minimized) dock.value?.focus({ preventScroll: true });
    else handle.value?.focus({ preventScroll: true });
  });
// end
  function updateViewport() {
// modified by jinlong.feng at 2026-11-27 KF助手窗口切换动效
    stopTransition();
// end
    viewport.value = { width: host.innerWidth, height: host.innerHeight };
  }
  onMounted(() => {
// modified by jinlong.feng at 2026-11-27 KF助手窗口切换动效
    reducedMotion.addEventListener('change', stopTransition);
// end
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
    host.document.addEventListener('click', outsideClick, true);
// end
    host.addEventListener('resize', updateViewport);
    handle.value?.focus({ preventScroll: true });
  });
  onBeforeUnmount(() => {
// modified by jinlong.feng at 2026-11-27 KF助手窗口切换动效
    stopTransition();
    reducedMotion.removeEventListener('change', stopTransition);
// end
// modified by jinlong.feng at 2026-11-27 KF助手三态会话窗口
    host.document.removeEventListener('click', outsideClick, true);
// end
    host.removeEventListener('resize', updateViewport);
    if (!frame && opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
  });
  // modified by jinlong.feng at 2026-11-23 KF开发助手双栏代码浮窗
  return {
    surface,
    handle,
    dock,
    geometry,
    windowRect,
    maximized,
    toggleMaximized,
    startDrag,
    moveDrag,
    endDrag,
    moveByKey,
    minimize,
  };
  // end
}
// end
