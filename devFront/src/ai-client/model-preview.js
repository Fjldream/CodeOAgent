// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
export async function buildModelPreview(path, encoded) {
  const {buildPreviewDocument} = await import('./preview-build.js');
  const entry = [
    "import {createApp,h,ref} from 'vue'",
    "import {Scene3D} from '@kf/scene3d'",
    'import src from ' + JSON.stringify('/' + path),
    "const selected = ref(null)",
    "createApp({setup:()=>()=>h('main',[h(Scene3D,{style:{height:'90vh'},label:'模型预览',objects:[{id:'model',type:'model',src}],onSelect:part=>selected.value=part}),selected.value && h('p', selected.value.name || selected.value.id)])}).mount('#app')"
  ].join('\n');
  const built = buildPreviewDocument({[path]:encoded,'src/main.js':entry},'asset');
  if (built.issues.length) throw Error(built.issues[0].message);
  return built.html;
}
// end
