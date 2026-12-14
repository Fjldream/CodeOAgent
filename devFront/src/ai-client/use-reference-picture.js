// modified by jinlong.feng at 2026-12-03 智能客户端整页参考图
import {onBeforeUnmount, ref} from 'vue';
import {ElMessage} from 'element-plus';
import {prepareReference} from './reference-picture.js';

export function useReferencePicture(api) {
  const picture = ref(null), busy = ref(false), viewer = ref(null), dragging = ref(false);
  let viewSequence = 0, active = true, dragDepth = 0;
  onBeforeUnmount(() => { active = false; viewSequence++; });
  async function add(files) {
    if (busy.value || !files.length) return;
    // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
    if (files.length !== 1) { ElMessage.warning('每轮可添加一张图片。'); return; }
    // end
    busy.value = true;
    // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
    try {
      const original = files[0];
      const image = await prepareReference(original);
      if (active) picture.value = {...image,original};
    }
    // end
    catch (error) { if (active) ElMessage.error(error.message); }
    finally { busy.value = false; }
  }
  async function upload() {
    const image = picture.value;
    if (!image) return;
    busy.value = true;
    try {
      const {id} = await api('/reference-image','POST',{encoded:image.url.split(',')[1]});
      if (!/^[a-f0-9]{64}$/.test(id)) throw Error('未取得参考图保存回执，请重试。');
      return {id, name:image.name, width:image.width, height:image.height, thumbnail:image.thumbnail};
    } finally { busy.value = false; }
  }
  function paste(event) {
    if (event.clipboardData?.files?.length) { event.preventDefault(); void add(event.clipboardData.files); }
  }
  function drag(event, phase) {
    if (!event.dataTransfer?.types.includes('Files')) return;
    event.preventDefault();
    if (phase === 'enter') dragging.value = ++dragDepth > 0;
    if (phase === 'leave') dragging.value = (dragDepth = Math.max(0,dragDepth-1)) > 0;
    if (phase === 'drop') { dragDepth = 0; dragging.value = false; void add(event.dataTransfer.files); }
  }
  async function open(image) {
    const sequence = ++viewSequence;
    try {
      const url = image.url || 'data:image/jpeg;base64,' + (await api('/reference-image?id='+encodeURIComponent(image.id),'GET')).encoded;
      if (sequence === viewSequence) viewer.value = {url,name:image.name};
    } catch (error) { if (active && sequence === viewSequence) ElMessage.error(error.message || '参考图读取失败。'); }
  }
  return {picture,busy,viewer,dragging,add,upload,paste,drag,open};
}
// end
