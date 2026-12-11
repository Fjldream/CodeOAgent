<!-- modified by jinlong.feng at 2026-12-11 三维部件变量与跟随标注 -->
<script setup>
import {ref, watch} from 'vue';
const props = defineProps({part:Object, row:Object, variables:Array, busy:Boolean, problem:String});
const emit = defineEmits(['apply','ask','close']);
const fields = ref([]);
const title = ref('');
watch(() => [props.row,props.part], () => {
  fields.value = (props.row?.fields || []).map(f=>({...f}));
  title.value = props.row?.title || '';
}, {immediate:true});
function pickVariable(field,alias) {
  const variable = props.variables.find(v=>v.alias===alias);
  Object.assign(field,{alias,label:variable?.alias || '',unit:variable?.unit || ''});
  if (alias) delete field.demo;
  else field.demo = '';
}
function apply() {
  emit('apply',{title:title.value.trim(), fields:fields.value.map(f=>({...f,label:f.label.trim()}))});
}
</script>
<template>
  <form class="part-inspector" @submit.prevent="apply">
    <header><strong>{{ part.name || part.label }}</strong><button type="button" aria-label="关闭部件配置" @click="emit('close')">×</button></header>
    <p v-if="problem" role="alert">{{problem}}</p>
    <template v-else>
      <label>显示名称<input v-model="title" maxlength="64" :placeholder="part.name || part.label"></label>
      <p v-if="!fields.length">这个部件还没有绑定变量。</p>
      <fieldset v-for="(field,i) in fields" :key="i">
        <legend>读数 {{i+1}}</legend>
        <label>工程变量<select :value="field.alias" @change="pickVariable(field,$event.target.value)">
          <option value="">仅模拟预览</option>
          <option v-if="field.alias && !variables.some(v=>v.alias===field.alias)" :value="field.alias">{{field.alias}}（待接入）</option>
          <option v-for="v in variables" :key="v.alias" :value="v.alias">{{v.alias}}</option>
        </select></label>
        <label>名称<input v-model="field.label" maxlength="64" required></label>
        <div v-if="!field.alias" class="sample"><label>演示值<input v-model="field.demo" maxlength="32" required></label><label>单位<input v-model="field.unit" maxlength="16"></label></div>
        <div class="effects"><label><input v-model="field.tag" type="checkbox">顶部标签</label><label><input v-model="field.detail" type="checkbox">点击详情</label><button type="button" @click="fields.splice(i,1)">移除</button></div>
      </fieldset>
      <button type="button" @click="fields.push({alias:'',label:'',demo:'',unit:'',tag:!fields.length,detail:true})">＋ 添加读数</button>
    </template>
    <footer><button type="button" @click="emit('ask')">让 AI 改</button><button v-if="!problem" type="submit" class="apply" :disabled="busy">应用到草稿</button></footer>
  </form>
</template>
<style scoped>
.part-inspector{position:absolute;z-index:12;right:12px;top:52px;width:min(320px,calc(100% - 24px));max-height:calc(100% - 70px);overflow:auto;box-sizing:border-box;background:white;color:#25384f;border:1px solid #c3d3e4;border-radius:9px;box-shadow:0 8px 24px #102a432b;padding:14px;display:grid;gap:9px;font:13px/1.4 system-ui}
header,footer,.effects,.sample{display:flex;align-items:center;justify-content:space-between;gap:6px}fieldset{border:1px solid #d8e1ec;border-radius:6px;min-width:0;display:grid;gap:6px;margin:0;padding:8px}label{display:flex;align-items:center;gap:5px}input:not([type=checkbox]),select{flex:1;width:0;min-width:0;padding:5px;color:inherit;border:1px solid #c9d4df;border-radius:4px}.sample label{flex:1}button{font:inherit;cursor:pointer;border:1px solid #c4d2e1;border-radius:5px;padding:4px 9px;color:#21508a;background:white}.apply{background:#155cce;color:white}.effects{font-size:12px}p{margin:0;color:#586d84}
</style>
<!-- end -->
