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
  function instanceKeys(element) {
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
  const elements = [...document.querySelectorAll('[data-kf-studio-id]')].filter(element =>
    element.dataset.kfStudioFile === file && element.dataset.kfStudioId === region.dataset.kfStudioId);
  const instanceIndex = elements.indexOf(region);
  const keys = instanceKeys(region);
  const unique = keys.length > 0 && elements.every(other => other === region ||
    JSON.stringify(instanceKeys(other)) !== JSON.stringify(keys));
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
