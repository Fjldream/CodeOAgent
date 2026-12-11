// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
import { defineComponent, h, ref, watch, onMounted, onBeforeUnmount } from 'vue';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
import { useSceneSnapshot, isGoodQuality } from '@kf/client';
// end
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
import { computed, getCurrentInstance, onUpdated } from 'vue';
// end
const shapes = {
  box: () => new THREE.BoxGeometry(),
  sphere: () => new THREE.SphereGeometry(.5, 32, 20),
  cylinder: () => new THREE.CylinderGeometry(.5, .5, 1, 32),
  cone: () => new THREE.ConeGeometry(.5, 1, 32),
};
function triple(value, fallback) {
  if (value == null) return fallback;
  if (Array.isArray(value) && value.length === 3 && value.every(Number.isFinite)) return value;
  throw Error('位置、尺寸和旋转需要三个有限数值。');
}

function disposeObject(root) {
  const resources = new Set(), bitmaps = new Set();
  root.traverse(child => {
    if (child.geometry) resources.add(child.geometry);
    if (child.skeleton) resources.add(child.skeleton);
    for (const material of [].concat(child.material || [])) {
      resources.add(material);
      for (const value of Object.values(material)) {
        if (!value?.isTexture) continue;
        resources.add(value);
        if (value.source?.data?.close) bitmaps.add(value.source.data);
      }
    }
  });
  for (const resource of resources) resource.dispose();
  for (const bitmap of bitmaps) bitmap.close();
}

const missing = '设备暂时无法创建 WebGL 三维视图，请检查浏览器图形加速。';
export const Scene3D = defineComponent({
  name:'Scene3D',
  props:{
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
    objects:{type:Array, required:true},
    deviceStates:{type:Object, default:() => ({})},
// end
    label:{type:String, default:'三维场景'},
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
    partBindings: {type:[String, Array], default:'[]'},
// end
    background:{type:String, default:'#edf2f8'},
  },
  emits:['select','error'],
  setup(props, {emit}) {
    const ready = ref(false), host = ref(null), error = ref(''), status = ref(''), picked = ref(null);
    const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .01, 10000);
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
    const snapshot = useSceneSnapshot();
    const instance = getCurrentInstance();
    const keyPath = [];
    for (let component = instance; component; component = component.parent) {
      const key = component.vnode.key;
      if (typeof key === 'string' || typeof key === 'number') keyPath.unshift(key);
    }
    const scope = keyPath.length ? JSON.stringify(keyPath) : '';

    const override = ref(null);
    const annotations = computed(() => {
      const value = override.value ?? props.partBindings;
      try {
        const rows = typeof value === 'string' ? JSON.parse(value) : value;
        if (!Array.isArray(rows)) return [];
        const matched = new Map();
        for (const row of rows) {
          if (!row || typeof row.id !== 'string' || !Array.isArray(row.fields) || (row.scope && row.scope !== scope)) continue;
          const key = bindingKey(row);
          if (row.scope || !matched.has(key)) matched.set(key,row);
        }
        return [...matched.values()];
      } catch { return []; }
    });
    const popup = ref(false);
    const overlay = ref(null);
    function fieldReading(field) {
      if (!field.alias) return snapshot.value?.mode === 'fixture' && field.demo != null
        ? String(field.demo) + (field.unit || '') + '（演示）' : '未接点';
      const values = snapshot.value?.variables;
      const point = values && Object.hasOwn(values, field.alias) && values[field.alias];
      if (point?.value == null || point.error) return '无数据';
      if (!isGoodQuality(point.quality)) return '质量异常';
      return String(point.value) + (point.unit || field.unit || '');
    }
    const panelStyle = {position:'absolute', boxSizing:'border-box', background:'#0b253bef', color:'#ecfaff',
      border:'1px solid #42c7d8', borderRadius:'6px', font:'13px/1.4 system-ui', pointerEvents:'auto', zIndex:3};
    function bindingKey(row) { return JSON.stringify([row.id,row.node ?? null]); }
    function choose(part) {
      picked.value = part;
      popup.value = Boolean(part);
      emit('select',part);
      host.value?.dispatchEvent(new CustomEvent('kf-scene-pick',{bubbles:true,detail:part && {...part,scope}}));
      draw();
    }
    function anchorFor(entry, row) {
      const node = row.node ?? null;
      const target = node === null ? entry.group : entry.nodes?.get(node);
      if (!target || !entry.group.visible || (row.name && node !== null && entry.nodeNames.get(node) !== row.name)) return;
      if (!entry.anchors.has(node)) {
        const box = new THREE.Box3().setFromObject(target);
        if (box.isEmpty()) return;
        const top = box.getCenter(new THREE.Vector3());
        top.y = box.max.y;
        entry.anchors.set(node, target.worldToLocal(top));
      }
      return target.localToWorld(entry.anchors.get(node).clone());
    }
    function positionOverlays() {
      if (!overlay.value || !renderer) return;
      const hostRect = overlay.value.getBoundingClientRect(), canvas = renderer.domElement.getBoundingClientRect();
      if (!hostRect.width || !hostRect.height) return;
      const sx = overlay.value.clientWidth / hostRect.width, sy = overlay.value.clientHeight / hostRect.height;
      for (const el of overlay.value.children) {
        if (el.dataset.wire !== undefined) continue;
        const row = annotations.value[Number(el.dataset.row)];
        const entry = row && objects.get(row.id);
        const anchor = entry && anchorFor(entry,row)?.project(camera);
        const x = anchor && (canvas.left - hostRect.left + (anchor.x+1)*canvas.width/2)*sx;
        const y = anchor && (canvas.top - hostRect.top + (1-anchor.y)*canvas.height/2)*sy;
        const width = overlay.value.clientWidth, height = overlay.value.clientHeight;
        const visible = anchor && Math.abs(anchor.z)<=1 && x>=0 && x<=width && y>=0 && y<=height;
        el.style.visibility = visible ? 'visible' : 'hidden';
        const card = el.dataset.popup === 'true';
        const wire = card ? el.previousElementSibling : null;
        if (wire) wire.style.visibility = el.style.visibility;
        if (!visible) continue;
        const left = card ? (x+18+el.offsetWidth<=width ? x+18 : x-el.offsetWidth-18) : x-el.offsetWidth/2;
        const top = card ? (y >= el.offsetHeight+48 ? y-el.offsetHeight-44 : y+18) : y-el.offsetHeight-6;
        const px = Math.max(2,Math.min(width-el.offsetWidth-2,left));
        const py = Math.max(2,Math.min(height-el.offsetHeight-2,top));
        el.style.left = px+'px';
        el.style.top = py+'px';
        if (wire) {
          const dx = THREE.MathUtils.clamp(x,px,px+el.offsetWidth)-x;
          const dy = THREE.MathUtils.clamp(y,py,py+el.offsetHeight)-y;
          Object.assign(wire.style,{left:x+'px',top:y+'px',width:Math.hypot(dx,dy)+'px',transform:'rotate('+Math.atan2(dy,dx)+'rad)'});
        }
      }
    }
    function renderAnnotations() {
      const children = [];
      annotations.value.forEach((row,index) => {
        const fields = row.fields.filter(f => f && (typeof f.alias === 'string' || f.demo != null));
        const key = bindingKey(row), name = row.title || row.name || row.id;
        const current = picked.value && bindingKey(picked.value) === key;
        const tags = fields.filter(f=>f.tag);
        if (tags.length) children.push(h('button',{key:key+'tag',type:'button','data-row':index,
          style:{...panelStyle,right:'auto',bottom:'auto',padding:'3px 8px',maxWidth:'95%',cursor:'pointer',visibility:'hidden'},
          onClick:()=>choose({id:row.id,label:objects.get(row.id)?.spec.label || row.id,node:row.node,name:row.name})},
          [name,...tags.map(f=>(tags.length>1?(f.label || f.alias)+' ':'')+fieldReading(f))].join(' · ')));
        const details = fields.filter(f=>f.detail);
        if (current && popup.value && details.length) children.push(
          h('i',{key:key+'wire','data-wire':'','aria-hidden':'true',style:'position:absolute;visibility:hidden;pointer-events:none;height:1px;background:#50dce9;transform-origin:left center;z-index:2'}),
          h('aside',{key:key+'popup','data-row':index,'data-popup':'true',
          'aria-label':name+'详情',style:{...panelStyle,width:'190px',maxWidth:'96%',maxHeight:'90%',overflow:'auto',padding:'10px',visibility:'hidden'}},[
          h('div',{style:'display:flex;align-items:center;justify-content:space-between;margin-bottom:6px'},[
            h('strong',name),h('button',{type:'button','aria-label':'关闭部件详情',style:'position:static;background:none;border:0;color:inherit;cursor:pointer',onClick:()=>{popup.value=false;}},'×')]),
          ...details.map(f=>h('div',{style:'display:flex;justify-content:space-between;gap:8px;padding:3px 0'},[h('span',f.label||f.alias),h('b',fieldReading(f))]))]));
      });
      return h('div',{ref:overlay,style:'position:absolute;inset:0;pointer-events:none;overflow:hidden'},children);
    }
    function previewBindings(event) { override.value=event.detail; }
    onUpdated(()=>{ if (renderer && mounted) positionOverlays(); });
    watch(()=>props.partBindings,()=>{override.value=null;});

// end
    const objects = new Map();
    const loader = new GLTFLoader();
    const manager = loader.manager = new THREE.LoadingManager();
    manager.setURLModifier(url => {
      if (!/^(blob:|data:)/.test(url)) throw Error('请使用内嵌资源的 GLB 模型。');
      return url;
    });
    let renderer, controls, observer, frame, mounted = false, pointer, needsFit = true;
    const report = cause => { error.value = cause.message || String(cause); emit('error', error.value); };
    function draw() {
      if (!renderer || !mounted || frame != null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
        camera.updateMatrixWorld();
        positionOverlays();
// end
        renderer.render(scene, camera);
      });
    }
    function fit() {
      if (!renderer || !host.value.clientWidth || !host.value.clientHeight) return;
      const bounds = new THREE.Box3();
      for (const entry of objects.values()) bounds.expandByObject(entry.group);
      if (bounds.isEmpty()) return;
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      const radius = Math.max(sphere.radius, .01);
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const distance = 1.12 * radius / Math.sin(Math.min(halfFov, Math.atan(Math.tan(halfFov) * camera.aspect)));
      controls.target.copy(sphere.center);
      camera.position.copy(sphere.center).addScaledVector(new THREE.Vector3(1,.68,1.65).normalize(), distance);
      camera.near = radius / 1000;
      camera.far = distance + radius * 300;
      camera.updateProjectionMatrix();
      controls.update();
      needsFit = false;
      draw();
    }
    function resize() {
      const {clientWidth:w, clientHeight:t} = host.value;
      if (!w || !t) return;
      renderer.setSize(w,t,false);
      const halfFov = THREE.MathUtils.degToRad(camera.fov / 2);
      const aperture = aspect => Math.sin(Math.min(halfFov, Math.atan(Math.tan(halfFov) * aspect)));
      const aspect = w / t;
      if (!needsFit && aspect !== camera.aspect) {
        camera.position.sub(controls.target).multiplyScalar(aperture(camera.aspect) / aperture(aspect)).add(controls.target);
        controls.update();
      }
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      if (needsFit) fit();
      draw();
    }
    function remove(entry) {
      scene.remove(entry.group);
      objects.delete(entry.id);
      if (picked.value?.id === entry.id) picked.value = null;
      disposeObject(entry.group);
    }
    function style(entry, spec) {
      entry.spec = spec;
      entry.group.position.fromArray(triple(spec.position,[0,0,0]));
      entry.group.rotation.set(...triple(spec.rotation,[0,0,0]));
      entry.group.scale.fromArray(triple(spec.size,[1,1,1]));
      entry.group.visible = spec.visible !== false;
      // Anchor a partial primitive at the bottom of its full-height box.
      if (entry.primitive) {
        const fraction = spec.fill === undefined ? 1 : THREE.MathUtils.clamp(spec.fill, 0, 1);
        entry.primitive.visible = (spec.fill === undefined || Number.isFinite(spec.fill)) && fraction > 0;
        entry.primitive.scale.y = Number.isFinite(fraction) ? fraction : 1;
        entry.primitive.position.y = (entry.primitive.scale.y - 1) / 2;
      }
      for (const item of entry.surfaces) {
        const overrides = item.ancestors.map(i => spec.parts?.[i]).filter(Boolean);
        const tint = overrides.find(part => part.color != null)?.color ?? spec.color;
        if (item.material.color) {
          item.material.color.copy(item.color);
          if (tint != null) item.material.color.set(tint);
        }
        const alpha = overrides.find(part => part.opacity != null)?.opacity ?? spec.opacity ?? item.opacity;
        item.material.opacity = THREE.MathUtils.clamp(alpha,0,1);
        const blend = item.transparent || item.material.opacity < 1;
        if (item.material.transparent !== blend) { item.material.transparent = blend; item.material.needsUpdate = true; }
        item.material.depthWrite = blend ? false : item.depthWrite;
      }
    }
    function register(entry, root, gltf) {
      const replacements = new Map();
      const originals = new Set();
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
      entry.nodes = new Map();
      entry.nodeNames = new Map();
      root.traverse(object => {
        const index = gltf?.parser.associations.get(object)?.nodes;
        if (index !== undefined) {
          entry.nodes.set(index,object);
          entry.nodeNames.set(index,gltf.parser.json.nodes[index].name || '节点 ' + index);
        }
      });
// end
      root.traverse(child => {
        if (!child.material) return;
        const ancestors = [];
        for (let object = child; object; object = object.parent) {
          const index = gltf?.parser.associations.get(object)?.nodes;
          if (index !== undefined) ancestors.push(index);
        }
        const index = ancestors[0];
        child.userData.kfPart = {id:entry.id, ...(index !== undefined && {node:index, name:gltf.parser.json.nodes[index].name || '节点 ' + index})};
        function local(material) {
          // glTF may share one material between independently selectable parts.
          let result = material;
          if (gltf) {
            originals.add(material);
            let byNode = replacements.get(material);
            if (!byNode) replacements.set(material, byNode = new Map());
            if (byNode.has(index)) return byNode.get(index);
            result = material.clone();
            byNode.set(index, result);
          }
          entry.surfaces.push({material:result, ancestors, color:result.color?.clone(), opacity:result.opacity,
            transparent:result.transparent, depthWrite:result.depthWrite});
          return result;
        }
        child.material = Array.isArray(child.material) ? child.material.map(local) : local(child.material);
      });
      for (const material of originals) material.dispose();
      entry.group.add(root);
    }
    async function loadModel(entry) {
      try {
        const prefix = 'data:model/gltf-binary;base64,';
        if (typeof entry.src !== 'string' || !entry.src.startsWith(prefix)) throw Error('请通过工程内的 .glb 文件导入模型。');
        const bytes = Uint8Array.from(atob(entry.src.slice(prefix.length)), c => c.charCodeAt(0));
        const gltf = await loader.parseAsync(bytes.buffer, '');
        if (!mounted || objects.get(entry.id) !== entry) { disposeObject(gltf.scene); return; }
        register(entry, gltf.scene, gltf);
        style(entry, entry.spec);
        fit();
      } catch (cause) {
        if (mounted && objects.get(entry.id) === entry) { entry.error = '模型加载失败：' + (cause.message || cause); report(Error(entry.error)); }
      } finally {
        entry.loading = false;
        if (mounted) status.value = [...objects.values()].some(item => item.loading) ? '正在加载模型…' : '';
        draw();
      }
    }
    function sync() {
      if (!renderer || !mounted) return;
      try {
        const wanted = new Set();
        for (const spec of props.objects) {
          if (typeof spec?.id !== 'string' || !spec.id.trim() || wanted.has(spec.id)) throw Error('每个三维对象都需要唯一的 id。');
          if (spec.type !== 'model' && !Object.hasOwn(shapes,spec.type)) throw Error('不支持的三维形状：' + spec.type);
          wanted.add(spec.id);
          let entry = objects.get(spec.id);
          if (entry && (entry.type !== spec.type || entry.src !== spec.src)) { remove(entry); entry = null; }
          if (!entry) {
            const group = new THREE.Group();
            entry = {id:spec.id, type:spec.type, src:spec.src, group, spec, surfaces:[]};
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
            entry.anchors = new Map();
// end
            objects.set(spec.id,entry);
            scene.add(group);
            needsFit = true;
            if (spec.type === 'model') {
              entry.loading = true;
              status.value = '正在加载模型…';
              void loadModel(entry);
            } else {
              entry.primitive = new THREE.Mesh(shapes[spec.type](), new THREE.MeshStandardMaterial({color:'#6793b9',roughness:.65}));
              register(entry,entry.primitive);
            }
          }
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
          const state = Object.hasOwn(props.deviceStates,spec.id) && props.deviceStates[spec.id];
          if (state) {
            const styled = {...spec};
            for (const key of ['fill','color','opacity','visible']) {
              if (Object.hasOwn(state,key)) styled[key] = state[key];
            }
            if (state.parts) {
              styled.parts = {...spec.parts};
              for (const [node,values] of Object.entries(state.parts)) {
                styled.parts[node] = {...spec.parts?.[node],...values};
              }
            }
            style(entry,styled);
          } else style(entry,spec);
// end
        }
        for (const entry of objects.values()) if (!wanted.has(entry.id)) { remove(entry); needsFit = true; }
        if (picked.value && !wanted.has(picked.value.id)) picked.value = null;
        error.value = [...objects.values()].find(item => item.error)?.error || '';
        scene.background = new THREE.Color(props.background);
        if (needsFit) fit();
        draw();
      } catch (cause) { report(cause); }
    }
    function select(event) {
      if (!pointer || pointer.id !== event.pointerId || Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y) > 5) return;
      pointer = null;
      const rect = renderer.domElement.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2), camera);
      const hits = ray.intersectObjects([...objects.values()].map(item => item.group), true);
      const hit = hits.find(({object}) => {
        if (!object.userData.kfPart) return false;
        for (let child = object; child; child = child.parent) if (!child.visible) return false;
        return true;
      });
      // modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
      if (!hit) { choose(null); return; }
      // end
      const part = hit.object.userData.kfPart;
      host.value.dataset.kfScenePickTime = String(performance.now());
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
      choose({...part, label:objects.get(part.id).spec.label || part.id});
      // end
    }
    onMounted(() => {
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
      host.value.addEventListener('kf-scene-bindings',previewBindings);
// end
      mounted = true;
      try {
        renderer = new THREE.WebGLRenderer({antialias:true});
        renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
        renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none';
        host.value.prepend(renderer.domElement);
        ready.value = true;
        controls = new OrbitControls(camera,renderer.domElement);
        controls.addEventListener('change',draw);
        scene.add(new THREE.HemisphereLight(0xffffff,0xa3afc4,2));
        const light = new THREE.DirectionalLight(0xffffff,2);
        light.position.set(4,7,5);
        scene.add(light);
        observer = new ResizeObserver(resize);
        observer.observe(host.value);
        resize();
        sync();
      } catch (cause) { report(Error(renderer ? cause.message : missing)); }
    });
// modified by jinlong.feng at 2026-12-10 智能客户端三维模型管理
    watch([() => props.objects, () => props.deviceStates, () => props.background], sync, {deep:true});
// end
    onBeforeUnmount(() => {
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
      host.value?.removeEventListener('kf-scene-bindings',previewBindings);
      host.value?.dispatchEvent(new CustomEvent('kf-scene-pick',{bubbles:true,detail:null}));
// end
      mounted = false;
      cancelAnimationFrame(frame);
      observer?.disconnect();
      controls?.dispose();
      for (const entry of objects.values()) remove(entry);
      renderer?.dispose();
      renderer?.forceContextLoss();
    });
    return () => h('section', {ref:host, role:'group', 'aria-label':props.label,
      'data-kf-scene-selection':picked.value ? JSON.stringify(picked.value) : undefined,
      style:{position:'relative',width:'100%',height:'clamp(240px,48vh,540px)',overflow:'hidden'},
      onPointerdown:e => { pointer = e.isPrimary && e.button === 0 ? {id:e.pointerId,x:e.clientX,y:e.clientY} : null; },
      onPointercancel:() => { pointer = null; }, onPointerup:e => { if (e.target === renderer?.domElement) select(e); }
    }, [
// modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注
      renderAnnotations(),
// end
      ready.value && h('button',{type:'button',onClick:fit,style:'position:absolute;right:8px;top:8px;z-index:1'},'复位视角'),
      (error.value || status.value) && h('span',{role:error.value ? 'alert' : 'status',
        style:'position:absolute;left:12px;bottom:10px;background:white;color:#263952;padding:4px 8px'},error.value || status.value)
    ]);
  }
});
// end
