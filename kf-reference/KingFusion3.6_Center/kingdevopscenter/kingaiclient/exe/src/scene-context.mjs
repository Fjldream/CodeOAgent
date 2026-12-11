// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { isModel } from './glb-model.mjs';
import { validSourcePath } from './project-assets.mjs';

// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
export const sceneGuide = '罐顶标签与跟随弹窗通过 Scene3D 的静态 part-bindings 属性配置。属性内容是 JSON 数组，每项 {id,node,name,title,fields:[{alias,label,unit,tag,detail}]}；id 是场景对象 id，node 和 name 是 GLB 的节点序号与原名；tag 表示顶部常驻，detail 表示点开显示。使用工程变量别名，仅模拟时可用无 alias 的 demo 值。编辑用户选中节点时只改对应行；选区带 scope 时按原值保存以区分复用实例。' +
'三维页面从 "@kf/scene3d" 导入 { Scene3D }，用 <Scene3D :objects="objects" label="场景名称" @select="selected = $event" />。objects 每项有稳定且唯一的 id、label、type（box/cylinder/sphere/cone/model），position、size、rotation 分别是三元数组，Y 向上，旋转用弧度。基础形状默认单位尺寸，可设置 color、opacity、visible；fill 为自底向上 0–1 的填充比例，null 隐藏填充。模型用相对路径 import asset from "./实际文件.glb"，对象写 {id,type:"model",src:asset}；parts:{节点编号:{color,opacity}} 可调整局部。select 返回 {id,label,node?,name?} 或 null。相机旋转、缩放、复位和拾取由组件提供。按需求组合任意场景，复用用户资源与现有变量绑定，使用 usePoint 和 isGoodQuality 映射状态，保留零值，缺值和坏质量标明。变量按场景设备 id 单独绑定，不写入模型资源。同一 GLB 可被多个设备复用。用 usePoint("实际别名") 分别读取各设备变量，在 computed 中按 id 生成 deviceStates，例如 {left:{fill:leftLevel},right:{fill:rightLevel},pump:{color:pumpColor}}，通过 <Scene3D :objects="objects" :device-states="deviceStates"/> 传入。modelPath 是用户本轮选中的模型，selected 是场景里选中的设备或部件。';
// end
// end

export function sceneContext(input) {
  const paths = new Set(input.paths || []);
  const models = [];
  let remainingParts = 96;
  for (const item of Array.isArray(input.workspace?.sceneModels) ? input.workspace.sceneModels.slice(0,48) : []) {
    if (!validSourcePath(item?.path) || !isModel(item.path) || !paths.has(item.path)) continue;
    const parts = (Array.isArray(item.parts) ? item.parts : []).slice(0,Math.min(32, remainingParts))
      .filter(p => Number.isSafeInteger(p?.index) && p.index >= 0 && typeof p.name === 'string')
      .map(p => ({index:p.index, name:p.name.slice(0,64)}));
    remainingParts -= parts.length;
    models.push({path:item.path, parts});
  }
  const raw = input.conversation?.sceneSelection;
  const selected = raw && typeof raw.id === 'string' && raw.id ? {
    id:raw.id.slice(0,96), label:String(raw.label || '').slice(0,96),
    ...(Number.isSafeInteger(raw.node) && raw.node >= 0 && {node:raw.node,name:String(raw.name || '').slice(0,64)}),
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
    ...(typeof raw.scope === 'string' && raw.scope && {scope:raw.scope.slice(0,256)}),
    ...(typeof raw.elementId === 'string' && {elementId:raw.elementId.slice(0,128)}),
    ...(Array.isArray(raw.fields) && {fields:raw.fields.slice(0,48).map(f=>({alias:String(f?.alias||'').slice(0,96),label:String(f?.label||'').slice(0,96),tag:!!f?.tag,detail:!!f?.detail}))}),
// end
    ...(validSourcePath(raw.file) && paths.has(raw.file) && {file:raw.file}),
  } : undefined;
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
  const path = input.conversation?.modelPath;
  const modelPath = validSourcePath(path) && isModel(path) && paths.has(path) ? path : undefined;
  return models.length || selected || modelPath ? {models,selected,...(modelPath && {modelPath})} : undefined;
// end
}
// end
