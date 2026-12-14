// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
export const imageTypes = Object.freeze({
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
});
export const maxImageBytes = 2 * 1024 * 1024;
export const maxProjectImageBytes = 6 * 1024 * 1024;
// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
export const loginAppearancePath = 'src/login/appearance.json';
// end
export function imageType(path) {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  return Object.hasOwn(imageTypes, ext) ? imageTypes[ext] : undefined;
}
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
export function validSourcePath(path) {
  // modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
  if (path === loginAppearancePath) return true;
  // end
  if (isModel(path)) return path.length <= 180 &&
    /^src\/(?:[\p{L}0-9_-]+\/){0,6}[\p{L}0-9_-][\p{L}\p{M}0-9._ -]*\.glb$/u.test(path);
  return typeof path === 'string' && path.length <= 180 &&
    /^src\/(?:[\p{L}0-9_-]+\/){0,6}[\p{L}0-9_-]+\.(?:vue|js|css|png|jpe?g|gif|webp|svg|ico)$/u.test(path);
}
// end
export function imagePrefix(path) { return 'data:' + imageType(path) + ';base64,'; }
// end

// modified by jinlong.feng at 2026-12-03 智能客户端多页工程
export function applicationModule(path) {
  return validSourcePath(path) && /^src\/(?:router|composables|styles)\/.+\.(?:js|css)$/.test(path);
}
export function newApplicationFile(path) {
  return applicationModule(path) || (validSourcePath(path) && /^src\/(?:views|pages|layouts|components)\/.+\.vue$/.test(path));
}
// end

// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { isModel } from './glb-model.mjs';
export function assetType(path) { return isModel(path) ? 'model/gltf-binary' : imageType(path); }
export function assetPrefix(path) { return 'data:' + assetType(path) + ';base64,'; }
// end

// modified by jinlong.feng at 2026-12-12 智能客户端改稿成果保护
// Use actual UTF-8 bytes of the resulting tree. JSON escaping is transport overhead.
export const draftLimits = Object.freeze({files:48, source:128000, total:420000});
export function draftCapacityIssue(files) {
  const paths = Object.keys(files);
  if (paths.length > draftLimits.files) return '工程文件共 '+paths.length+' 个，超过 48 个上限。请减少文件数量。';
  const encoder = new TextEncoder();
  let total = 0, images = 0;
  for (const path of paths) {
    const source = files[path];
    // Source-only requests omit some binary resources. Save validates the full payload.
    if (typeof source !== 'string' || isModel(path)) continue;
    if (imageType(path)) {
      const size = Math.floor((source.length-imagePrefix(path).length)*3/4) - (source.endsWith('==') ? 2 : source.endsWith('=') ? 1 : 0);
      if (size > maxImageBytes) return path+' 超过单张图片 2 MiB 上限。';
      images += size;
    } else {
      const size = encoder.encode(source).length;
      if (size > draftLimits.source) return path+' 超过单文件 128 KB 上限。';
      total += size;
    }
  }
  if (total > draftLimits.total) return '工程源码超过 420 KB 上限，请至少减少 '+(total-draftLimits.total)+' 字节。';
  if (images > maxProjectImageBytes) return '工程图片总量超过 6 MiB。';
  return '';
}
// end
