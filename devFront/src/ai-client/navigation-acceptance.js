// modified by jinlong.feng at 2026-12-12 智能客户端导航交互验收
import {navigationReviewScope} from './navigation-scope.js';

export function createNavigationAcceptance({original, goal, supplements, tasks, previous}) {
  let expected = previous;
  let notes = [];
  const repairFiles = new Set();

  async function inspect(files, changed, bindings, signal, step) {
    notes = [];
    repairFiles.clear();
    const scope = navigationReviewScope({files, original, changed, goal, supplements, tasks, force:Boolean(expected)});
    if (!scope && !expected) return [];

    // A repair must not pass by dropping a failed destination from the registry.
    if (!expected && scope.home && (scope.targets.length || scope.bottom) && !scope.findings.length) {
      expected = {home:scope.home, targets:scope.targets, bottom:scope.bottom, registryFile:scope.registryFile};
    }
    const spec = expected ? {...scope, ...expected} : scope;
    const findings = [...(scope?.findings || [])];
    for (const page of expected ? [expected.home, ...expected.targets] : []) {
      if (!scope?.pages?.some(current => current.id === page.id && current.file === page.file)) {
        findings.push({file:expected.registryFile, signature:'navigation/' + page.id + '/registry',
          message:'导航复核时找不到原定页面「' + page.title + '」的登记，请恢复对应入口。'});
        break;
      }
    }
    notes = [...(scope?.notes || [])];
    if (!findings.length && (spec.targets.length || spec.bottom) && spec.home) {
      const entries = spec.targets.length ? spec.targets : [spec.home];
      step('实点预览导航', entries.map(page => page.title).join('、'), 'running', 'preview');
      const {reviewNavigation} = await import('./navigation-review.js');
      const result = await reviewNavigation(files, bindings, spec, signal);
      signal.throwIfAborted();
      findings.push(...result.findings);
      notes = [...new Set([...notes, ...result.notes])];
    }
    for (const issue of findings) {
      if (issue.file && Object.hasOwn(files, issue.file) && /\.(?:vue|js|css)$/.test(issue.file))
        repairFiles.add(issue.file);
    }
    if (findings.length) step('导航验收未通过', findings.map(issue => issue.message).join('\n'), 'failed', 'preview');
    else if (notes.length) step('导航验收结果', notes.join('\n'), 'done', 'preview');
    return findings;
  }

  return {inspect, canRepair:file => repairFiles.has(file), get expected() {return expected;}, get notes() {return notes;}};
}
// end
