// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
import {createHash, randomUUID} from 'node:crypto';
import {mkdir, readFile, rename, unlink, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {ClientError} from './project-store.mjs';

const maxBytes = 720 * 1024;
export function referenceKey(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{64}$/.test(id)) throw new ClientError(400, '参考图编号无效。');
  return id;
}

// The browser rasterizes the reference. Accept bounded JPEGs only, including on direct API calls.
export function referenceBytes(encoded) {
  if (typeof encoded !== 'string' || !encoded.length || encoded.length > Math.ceil(maxBytes / 3) * 4 ||
      !/^[A-Za-z0-9+/]+=*$/.test(encoded)) throw new ClientError(400, '参考图格式或大小无效。');
  const bytes = Buffer.from(encoded, 'base64');
  if (bytes.toString('base64') !== encoded || bytes[0] !== 255 || bytes[1] !== 216 ||
      bytes.at(-2) !== 255 || bytes.at(-1) !== 217) throw new ClientError(400, '参考图必须是完整的 JPEG 图片。');
  let offset = 2;
  while (offset + 9 < bytes.length && bytes[offset] === 255) {
    const marker = bytes[offset + 1], size = bytes.readUInt16BE(offset + 2);
    if (size < 2 || offset + 2 + size > bytes.length || marker === 218) break;
    if ([192,193,194].includes(marker) && size >= 8) {
      const width = bytes.readUInt16BE(offset + 7), height = bytes.readUInt16BE(offset + 5);
      if (width && height && Math.max(width,height) <= 4096 && width * height <= 12000000) return bytes;
      break;
    }
    offset += 2 + size;
  }
  throw new ClientError(400, '参考图尺寸无效。');
}

export function referenceImages(directory, userId) {
  if (typeof userId !== 'string' || !userId) throw new ClientError(401, '缺少用户身份。');
  const folder = join(directory, 'conversations', createHash('sha256').update(userId).digest('hex'), 'images');
  return {
    async put(encoded) {
      const bytes = referenceBytes(encoded), id = createHash('sha256').update(bytes).digest('hex');
      await mkdir(folder, {recursive:true, mode:0o700});
      const temporary = join(folder, randomUUID());
      try {
        await writeFile(temporary, bytes, {flag:'wx', mode:0o600});
        await rename(temporary, join(folder, id));
      } finally { await unlink(temporary).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
      return {id};
    },
    async get(id) {
      const file = join(folder, referenceKey(id));
      try { return {encoded:(await readFile(file)).toString('base64')}; }
      catch (error) { if (error.code === 'ENOENT') throw new ClientError(404, '当前工程的个人对话中找不到这张参考图。'); throw error; }
    }
  };
}
// end
