// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
import { imageType } from '../../../dev/ai-client/src/project-assets.mjs';

// Keep CSS comments and quoted text intact while locating local URL tokens.
const cssToken = /\/\*[\s\S]*?\*\/|@import\s+(?:url\(\s*)?(?:"([^"]+)"|'([^']+)'|([^\s)'";]+))\s*\)?([^;]*);|url\(\s*(?:"([^"]*)"|'([^']*)'|([^\s)]+))\s*\)|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/gi;
export function mapCssReferences(css, transform) {
  return css.replace(cssToken, (whole, i1,i2,i3, media,u1,u2,u3, index) => {
    const value = i1 ?? i2 ?? i3 ?? u1 ?? u2 ?? u3;
    if (!value || /^(?:[a-z][\w+.-]*:|\/\/|#)/i.test(value)) return whole;
    return transform({whole,value,index,media:media?.trim(),isImport:media !== undefined});
  });
}
export function resolveResource(file, specifier, files) {
  let path;
  try {
    path = decodeURIComponent(new URL(specifier.replace(/^@\//, '/src/'), 'https://project.invalid/'+file).pathname.slice(1));
  } catch { /* Report the original reference in the editor. */ }
  if (!path || !Object.hasOwn(files,path)) throw Error('找不到资源 ' + specifier);
  return path;
}
export function projectCss(css, file, files, visited = new Set([file])) {
  return mapCssReferences(css, ({value, index, media, isImport}) => {
    try {
      const path = resolveResource(file,value,files);
      if (isImport) {
        if (!path.endsWith('.css') || visited.has(path)) throw Error('无效或循环的样式引用 ' + value);
        const result = projectCss(files[path], path, files, new Set([...visited,path]));
        return media ? '@media ' + media + '{' + result + '}' : result;
      }
      if (!imageType(path)) throw Error('需要图片资源 ' + value);
      const hash = value.indexOf('#');
      return 'url(' + JSON.stringify(files[path] + (hash < 0 ? '' : value.slice(hash))) + ')';
    } catch (error) {
      error.file ??= file;
      error.line ??= css.slice(0,index).split('\n').length;
      throw error;
    }
  });
}
// end
