// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import {receiveHistory} from './history-bridge.js';

const form = document.querySelector('form');
// modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
const loginView = document.querySelector('#login-view');
const runningView = document.querySelector('#running');
const feedback = document.querySelector('#login-message');
const status = document.querySelector('#runtime-status');
const reveal = document.querySelector('#reveal');
const submit = form.querySelector('[type=submit]');

function setPasswordVisible(visible) {
  form.elements.password.type = visible ? 'text' : 'password';
  reveal.textContent = visible ? '隐藏' : '显示';
  reveal.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
}
reveal.addEventListener('click', () => setPasswordVisible(form.elements.password.type === 'password'));
// end
const exit = document.querySelector('#exit');
const frame = document.querySelector('iframe');
let session = '', active, latest, timer, generation = 0;
async function query(path, method = 'GET', payload) {
  const response = await fetch('./'+path,{method,redirect:'error',cache:'no-store',credentials:'omit',
    headers:{...(session && {Authorization:'Bearer '+session}),...(payload && {'Content-Type':'application/json'})},
    body:payload && JSON.stringify(payload)});
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  let result;
  try { result = await response.json(); }
  catch { throw Object.assign(Error('KF 运行网关返回 HTTP '+response.status+'，请核对运行接口版本。'),{status:response.status}); }
  if (!response.ok) throw Object.assign(Error(result.error || '运行服务不可用。'),{status:response.status});
// end
  return result;
}
// modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
function clear(message, kind = 'error') {
  generation++;
  clearTimeout(timer);
  session = ''; active = latest = undefined;
  frame.hidden = true; frame.removeAttribute('srcdoc'); exit.hidden = true; form.hidden = false;
  runningView.hidden = true;
  loginView.hidden = false;
  form.elements.password.value = '';
  setPasswordVisible(false);
  status.textContent = '';
  feedback.dataset.kind = kind;
  feedback.textContent = message;
}
// end
function deliver() {
  // Frozen Vue bundles identify their SDK bridge by project ID. The authenticated host endpoints
  // identify the physical App separately, so two deployments can safely consume the same bundle.
  if (active && latest) frame.contentWindow.postMessage({channel:'kf-live-snapshot',buildId:active.releaseId,
    snapshot:{...latest,instanceId:active.appId,appId:active.projectId}},'*');
}
async function refresh(current) {
  try {
    const result = await query('snapshot','POST');
    if (generation !== current) return;
    if (result.appId !== active.appId || result.projectId !== active.projectId || result.releaseId !== active.releaseId) {
      throw Object.assign(Error('运行实例或版本已变化，请重新登录。'),{status:409});
    }
    latest = result; deliver();
    const failedVariables = Object.entries(result.variables || {}).filter(([,sample])=>sample?.error);
    const first = failedVariables[0];
    const message = first ? first[0]+' · '+first[1].error : result.pointError || result.alarmError;
    status.textContent = [result.name,message].filter(Boolean).join(' · ');
  } catch (error) {
    if (generation !== current) return;
    if ([401,403,404,409].includes(error.status)) { clear(error.message); return; }
    latest = {appId:active.appId,releaseId:active.releaseId,mode:'kf',point:null,variables:{},events:[],pointError:'运行数据暂不可读。'};
    deliver();
    status.textContent = '运行数据暂不可读，正在重试。';
  }
  timer = setTimeout(()=>refresh(current),2000);
}
window.addEventListener('message',receiveHistory(()=>{
  if (!active || frame.hidden || !session) return;
  const version = active;
  async function history(endpoint,params) {
    const result = await query(endpoint,'POST',params);
    if (active !== version || result.appId !== version.appId) throw Error('运行实例已变化。');
    return {...result,appId:version.projectId};
  }
  return {frame,appId:version.projectId,revision:version.releaseId,
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
    invoke:params => history('operation', params),
    logout:async ()=>{
      await query('logout','POST');
      if (active === version) clear('已退出运行 App。','info');
    },
// end
    read:params=>history('history',params),readAlarms:params=>history('alarm-history',params)};
}));
frame.addEventListener('load',deliver);
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if (submit.disabled) return;
  // modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
  feedback.textContent = '';
  form.setAttribute('aria-busy','true');
  submit.textContent = '正在登录…';
  // end
  submit.disabled = true;
  const password = form.elements.password.value;
  form.elements.password.value = '';
  try {
    const {publicKey} = await query('getpublickeystring');
    const encrypted = window.cryptico.encrypt(password,publicKey);
    if (encrypted.status !== 'success') throw Error('KF 凭据加密失败。');
    const result = await query('login','POST',{username:form.elements.username.value.trim(),password:encrypted.cipher});
    session = result.token;
    active = await query('installed');
    // modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
    setPasswordVisible(false);
    form.hidden = true; loginView.hidden = true; runningView.hidden = false;
    exit.hidden = false; frame.srcdoc = active.html; frame.hidden = false;
    // end
    await refresh(++generation);
  // modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
  } catch (error) {
    if (session) await query('logout','POST').catch(()=>{});
    clear(error.message);
    form.elements.password.focus();
  } finally {
    submit.disabled = false;
    submit.textContent = '登录';
    form.removeAttribute('aria-busy');
  }
  // end
});
// modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
exit.addEventListener('click',async()=>{
  if (exit.disabled) return;
  exit.disabled = true;
  try {
    await query('logout','POST');
    clear('已退出运行 App。','info');
  } catch (error) {
    clear(error.message);
  } finally {
    exit.disabled = false;
    form.elements.username.focus();
  }
});
// end
window.addEventListener('pagehide',()=>{
  if (session) fetch('./logout',{method:'POST',credentials:'omit',keepalive:true,headers:{Authorization:'Bearer '+session}}).catch(()=>{});
  // modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
  clear('','info');
  // end
});
// end
