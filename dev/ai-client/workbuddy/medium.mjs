// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy中型业务自主开发验证
import {pagesLimits, pagesOptions} from './pages.mjs';

// modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
// Keep the same tool scope and one dispatch, with more time for related pages.
// end
export const mediumLimits = Object.freeze({
  ...pagesLimits, credits:8, durationMs:330000, idleMs:90000,
});

export function mediumOptions(options, metrics) {
  // modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构
  return pagesOptions(options,metrics);
  // end
}
// end
