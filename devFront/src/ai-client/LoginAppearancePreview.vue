<!-- modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制 -->
<script setup>
import {computed, ref} from 'vue';
import template from '../../../dev/ai-client/runtime/index.html?raw';
import artwork from '../../../dev/ai-client/runtime/login-fold.jpg?inline';
// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import {resolveLoginAppearance} from '../../../dev/ai-client/src/login-appearance.mjs';
import {loginPagePath, renderLoginPage} from '../../../dev/ai-client/src/login-page.mjs';
import {previewLoginPage} from './login-page.js';
// end

// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
// modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化
const props = defineProps({files:{type:Object,required:true},busy:Boolean,editing:Boolean,comparison:Boolean});
// end
defineEmits(['edit']);
// end
const state = ref('ready');
const errorMessages = {invalid:'KF 运行登录未通过，请核对账号、密码和运行许可。', denied:'当前账号没有此工程的运行权限。'};
const preview = computed(() => {
  try {
    // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
    const page = previewLoginPage(props.files);
    const markup = renderLoginPage(template,page ? undefined : resolveLoginAppearance(props.files),artwork,page);
    // end
    const doc = new DOMParser().parseFromString(markup,'text/html');
    doc.querySelectorAll('script,#running,.session-loading').forEach(element => element.remove());
    const policy = doc.createElement('meta');
    policy.httpEquiv = 'Content-Security-Policy';
    policy.content = "default-src 'none'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'";
    doc.head.prepend(policy);
    doc.getElementById('login-view').hidden = false;
    const form = doc.querySelector('form');
    const working = state.value === 'working';
    form.setAttribute('aria-busy',String(working));
    form.setAttribute('autocomplete','off');
    for (const input of form.querySelectorAll('input')) {
      input.readOnly = true;
      input.autocomplete = 'off';
      input.disabled = working;
      input.removeAttribute('name');
    }
    const submit = form.querySelector('.submit');
    submit.type = 'button';
    submit.disabled = working;
    if (working) submit.textContent = '正在登录…';
    doc.getElementById('login-message').textContent = errorMessages[state.value] || '';
    return {html:'<!doctype html>'+doc.documentElement.outerHTML};
  } catch (error) {
    return {error:error.message};
  }
});
</script>
<template>
  <section class="login-preview" aria-label="运行登录页外观">
    <!-- modified by jinlong.feng at 2026-12-13 本轮改稿审阅与对话阅读优化 -->
    <div v-if="!comparison" class="login-preview-controls">
    <!-- end -->
      <label for="login-preview-state">模拟状态</label>
      <select id="login-preview-state" v-model="state">
        <option value="ready">等待登录</option>
        <option value="working">正在登录</option>
        <option value="invalid">账号或密码错误</option>
        <option value="denied">无运行权限</option>
      </select>
      <!-- modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页 -->
      <el-button v-if="!editing" size="small" type="primary" plain :disabled="busy" @click="$emit('edit')">
        {{ Object.hasOwn(files, loginPagePath) ? '编辑登录页源码' : '生成登录页源码' }}
      </el-button>
      <!-- end -->
    </div>
    <p v-if="preview.error" role="alert" class="login-preview-error">{{ preview.error }}</p>
    <iframe v-else sandbox="" referrerpolicy="no-referrer" :srcdoc="preview.html" title="运行登录页模拟预览"></iframe>
  </section>
</template>
<style scoped>
/* modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页 */
.login-preview-controls { flex-wrap:wrap; }
.login-preview-controls .el-button { margin-left:auto; }
/* end */
.login-preview { display:flex; flex:1; flex-direction:column; min-width:0; min-height:0; overflow:hidden; background:white; }
.login-preview-controls { display:flex; align-items:center; gap:8px; padding:7px 12px; border-bottom:1px solid #e1e6ef; color:#526279; font-size:12px; }
.login-preview-controls select { border:1px solid #cbd4e1; border-radius:4px; background:white; color:#2f415a; font:inherit; padding:3px 6px; }
.login-preview iframe { display:block; width:100%; min-height:0; flex:1; border:0; }
.login-preview-error { margin:12px; color:#a33225; }
</style>
<!-- end -->
