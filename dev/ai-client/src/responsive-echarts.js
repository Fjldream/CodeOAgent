// modified by jinlong.feng at 2026-12-03 智能客户端 Vue 页面生成规范
import { init as initECharts } from '@kf-internal/echarts-core';
export * from '@kf-internal/echarts-core';

const observed = new WeakSet();

export function init(container, theme, options) {
  const chart = initECharts(container, theme, options);
  if (!container || options?.ssr || observed.has(chart)) return chart;

  const observer = new ResizeObserver(() => {
    if (!chart.isDisposed() && container.clientWidth && container.clientHeight) chart.resize();
  });
  observer.observe(container);
  observed.add(chart);

  const dispose = chart.dispose;
  chart.dispose = function () {
    observer.disconnect();
    observed.delete(chart);
    return dispose.call(chart);
  };
  return chart;
}
// end
