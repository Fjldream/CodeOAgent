// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
export const glbPrefix = 'data:model/gltf-binary;base64,';
export const maxModelBytes = 8 * 1024 * 1024;
export const maxProjectModelBytes = 16 * 1024 * 1024;
export const isModel = path => typeof path === 'string' && path.endsWith('.glb');

export function readGlb(bytes) {
  const invalid = () => Error('请选择有效的 glTF 2.0 二进制模型（.glb）。');
  if (bytes.byteLength < 20 || bytes.byteLength > maxModelBytes) throw invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const uint = offset => view.getUint32(offset, true);
  if (uint(0) !== 0x46546c67 || uint(4) !== 2 || uint(8) !== bytes.length || uint(16) !== 0x4e4f534a) throw invalid();
  const jsonLength = uint(12);
  let binaryLength = 0;
  for (let offset = 12; offset < bytes.length;) {
    if (offset + 8 > bytes.length) throw invalid();
    const length = uint(offset);
    if (length % 4 || offset + 8 + length > bytes.length) throw invalid();
    if (uint(offset + 4) === 0x004e4942) binaryLength = length;
    offset += 8 + length;
  }
  let model;
  try { model = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength))); }
  catch { throw invalid(); }
  if (model?.asset?.version !== '2.0' || !Array.isArray(model.scenes) || !model.scenes.length) throw invalid();
  for (const key of ['buffers','images','nodes','meshes','extensionsRequired']) {
    if (model[key] !== undefined && !Array.isArray(model[key])) throw invalid();
  }
  const nodes = model.nodes || [];
  const validNode = index => Number.isInteger(index) && index >= 0 && index < nodes.length;
  if (model.scenes.some(scene => !scene || (scene.nodes !== undefined &&
      (!Array.isArray(scene.nodes) || !scene.nodes.every(validNode))))) throw invalid();
  if (nodes.some(node => !node || typeof node !== 'object' || (node.children !== undefined &&
      (!Array.isArray(node.children) || !node.children.every(validNode))))) throw invalid();
  for (const buffer of model.buffers || []) {
    if (!buffer || (!buffer.uri && (!Number.isSafeInteger(buffer.byteLength) || buffer.byteLength > binaryLength))) throw invalid();
  }
  for (const resource of [...model.buffers || [], ...model.images || []]) {
    if (!resource || typeof resource !== 'object') throw invalid();
    if (resource.uri !== undefined && !/^data:(?:image\/(?:png|jpeg|webp)|application\/(?:octet-stream|gltf-buffer));base64,/i.test(resource.uri))
      throw Error('模型引用了外部文件，请导出内嵌贴图和缓冲区的 GLB。');
  }
  const unsupported = (model.extensionsRequired || []).find(ext => ['KHR_draco_mesh_compression','EXT_meshopt_compression','KHR_texture_basisu'].includes(ext));
  if (unsupported) throw Error('请将模型导出为无需附加解码器的 GLB，当前文件使用了 ' + unsupported + '。');
  return model;
}

// The model catalog only needs the first GLB chunk, never its geometry or textures.
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
export function modelSummary(path, source, limit = 32) {
// end
  const start = glbPrefix.length;
  const header = atob(source.slice(start, start + 28));
  const length = new DataView(Uint8Array.from(header, c => c.charCodeAt(0)).buffer).getUint32(12, true);
  if (length > maxModelBytes || !source.startsWith(glbPrefix)) throw Error('模型资源无效。');
  const chunk = atob(source.slice(start, start + Math.ceil((20 + length) / 3) * 4));
  const bytes = Uint8Array.from(chunk, c => c.charCodeAt(0));
  const model = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)));
  const nodes = model.nodes || [];
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  return {path, nodeCount:nodes.length, parts:nodes.flatMap((node, index) =>
    node.mesh !== undefined || node.name ? [{index, name:String(node.name || '节点 ' + index).slice(0,64)}] : []).slice(0,limit)};
// end
}
// end
