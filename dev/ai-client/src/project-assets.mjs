// modified by jinlong.feng at 2026-12-02 智能客户端手动开发
export const imageTypes = Object.freeze({
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', svg: 'image/svg+xml', ico: 'image/x-icon',
});
export const maxImageBytes = 2 * 1024 * 1024;
export const maxProjectImageBytes = 6 * 1024 * 1024;
export function imageType(path) {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  return Object.hasOwn(imageTypes, ext) ? imageTypes[ext] : undefined;
}
export function validSourcePath(path) {
  return typeof path === 'string' && path.length <= 180 &&
    /^src\/(?:[\p{L}0-9_-]+\/){0,6}[\p{L}0-9_-]+\.(?:vue|js|css|png|jpe?g|gif|webp|svg|ico)$/u.test(path);
}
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
