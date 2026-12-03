// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
const maxBytes = 720 * 1024;
function canvasFor(bitmap, width, height) {
  const canvas = document.createElement('canvas');
  canvas.width = width; canvas.height = height;
  const context = canvas.getContext('2d', {alpha:false});
  context.fillStyle = '#fff'; context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas;
}

export async function prepareReference(file) {
  if (!file || !['image/png','image/jpeg','image/webp'].includes(file.type)) throw Error('请选择 PNG、JPG 或 WebP 图片。');
  if (file.size > 16 * 1024 * 1024) throw Error('参考图超过 16 MB，请缩小后再添加。');
  let bitmap;
  try { bitmap = await createImageBitmap(file); } catch { throw Error('无法读取这张图片，请重新选择。'); }
  try {
    const ratio = Math.min(1, 4096 / Math.max(bitmap.width,bitmap.height), Math.sqrt(12000000 / (bitmap.width * bitmap.height)));
    let width = Math.max(1, Math.round(bitmap.width * ratio)), height = Math.max(1, Math.round(bitmap.height * ratio));
    for (;;) {
      const canvas = canvasFor(bitmap, width, height);
      for (const quality of [.91,.78,.66]) {
        const url = canvas.toDataURL('image/jpeg', quality);
        if (!url.startsWith('data:image/jpeg;')) throw Error('浏览器无法处理此参考图。');
        if (url.length - 23 > Math.ceil(maxBytes / 3) * 4) continue;
        const small = Math.min(1, 300 / Math.max(width,height));
        const thumbnail = canvasFor(canvas,Math.max(1,Math.round(width*small)),Math.max(1,Math.round(height*small))).toDataURL('image/jpeg',.72);
        return {name:(file.name || '粘贴的参考图').slice(0,150),width,height,thumbnail,url};
      }
      width = Math.max(1, Math.floor(width * .8)); height = Math.max(1, Math.floor(height * .8));
    }
  } finally { bitmap.close(); }
}
// end
