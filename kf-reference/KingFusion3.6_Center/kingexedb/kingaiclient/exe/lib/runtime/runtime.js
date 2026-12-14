// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
import {followPointStream} from './point-stream.js';
// end
import {receiveHistory} from './history-bridge.js';

const form = document.querySelector('form');
// modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
const loginView = document.querySelector('#login-view');
const runningView = document.querySelector('#running');
const feedback = document.querySelector('#login-message');
const reveal = document.querySelector('#reveal');
const submit = form.querySelector('[type=submit]');

function setPasswordVisible(visible) {
  form.elements.password.type = visible ? 'text' : 'password';
// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
  reveal.dataset.visible = String(visible);
  if (!reveal.querySelector('svg')) reveal.textContent = visible ? '隐藏' : '显示';
// end
  reveal.setAttribute('aria-label', visible ? '隐藏密码' : '显示密码');
}
reveal.addEventListener('click', () => setPasswordVisible(form.elements.password.type === 'password'));
// end
const exit = document.querySelector('#exit');
// modified by jinlong.feng at 2026-12-04 智能客户端节点直连与全屏运行
// A running process may still serve its cached login document. Reuse its logout control.
const menu = document.createElement('details');
menu.className = 'runtime-menu';
const toggle = document.createElement('summary');
toggle.textContent = '⋯';
toggle.setAttribute('aria-label', '运行菜单');
toggle.title = '运行菜单';
menu.append(toggle, exit);
runningView.querySelector('header')?.remove();
runningView.prepend(menu);
const menuStyle = document.createElement('style');
menuStyle.textContent = `
  .runtime-menu { position:fixed; z-index:2; top:max(8px,env(safe-area-inset-top)); right:max(8px,env(safe-area-inset-right)); }
  .runtime-menu summary { list-style:none; cursor:pointer; border:1px solid #74869a; border-radius:6px; background:#213448; color:white;
    width:32px; height:32px; display:grid; place-content:center; margin-left:auto; font:600 20px/1 system-ui; }
  .runtime-menu summary::-webkit-details-marker { display:none; }
  .runtime-menu summary:focus-visible { outline:3px solid #67aaff; outline-offset:2px; }
  .runtime-menu #exit { margin-top:4px; padding:8px 18px; border:1px solid #b8c4d1; border-radius:5px; background:white; color:#203247; }
`;
document.head.append(menuStyle);
menu.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.open) { menu.open = false; toggle.focus(); }
});
window.addEventListener('blur', () => { menu.open = false; });
document.addEventListener('pointerdown', event => { if (!menu.contains(event.target)) menu.open = false; });

// Earlier compiler output put this exact platform stylesheet ahead of the customer's Vue styles.
// Only normalize that wrapper, leaving authored CSS and the saved release untouched.
function customerDocument(source) {
  const legacy = '<style>*{box-sizing:border-box}body{margin:0;padding:12px;font:14px/1.5 system-ui,sans-serif;color:#192743}</style><div id="app">';
  const body = source.indexOf('<script>');
  const first = source.indexOf(legacy);
  if (first < 0 || (body >= 0 && first > body)) return source;
  return source.slice(0,first) + legacy.replace('padding:12px;', '') + source.slice(first + legacy.length);
}
// end
const frame = document.querySelector('iframe');
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
const pointStatus = document.querySelector('#point-status');
let session = '', active, latest, subscription, generation = 0;
// end
async function query(path, method = 'GET', payload) {
  const response = await fetch('./'+path,{method,redirect:'error',cache:'no-store',credentials:'omit',
    headers:{...(session && {Authorization:'Bearer '+session}),...(payload && {'Content-Type':'application/json'})},
    body:payload && JSON.stringify(payload)});
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  let result;
  try { result = await response.json(); }
  catch { throw Object.assign(Error('KF 运行服务返回 HTTP '+response.status+'，请核对运行接口版本。'),{status:response.status}); }
  if (!response.ok) throw Object.assign(Error(result.error || '运行服务不可用。'),{status:response.status});
// end
  return result;
}
// modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
const sessionStorageKey = 'kf.runtime.instance-session';
function rememberSession(value) {
  try {
    if (value) sessionStorage.setItem(sessionStorageKey,value);
    else sessionStorage.removeItem(sessionStorageKey);
  } catch { /* Storage can be disabled in a private browsing context. */ }
}
function clear(message, kind = 'error', forget = true) {
  if (forget) rememberSession('');

// end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  accountDialog?.close();
// end
  generation++;
  // modified by jinlong.feng at 2026-12-11 实时点位按点订阅
  subscription?.abort();
  pointStatus.hidden = true;
  // end
  session = ''; active = latest = undefined;
  frame.hidden = true; frame.removeAttribute('srcdoc'); exit.hidden = true; form.hidden = false;
  runningView.hidden = true;
  loginView.hidden = false;
  form.elements.password.value = '';
  setPasswordVisible(false);
// modified by jinlong.feng at 2026-12-04 智能客户端节点直连与全屏运行
  menu.open = false;
// end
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
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
function refresh(current) {
  subscription = new AbortController();
  function showStatus(message) {
    pointStatus.textContent = message || '';
    pointStatus.hidden = !message;
  }
  void followPointStream('./snapshot',session,{},subscription.signal,result=>{
    if (generation !== current) return;
    if (result.appId !== active.appId || result.projectId !== active.projectId || result.releaseId !== active.releaseId)
      throw Object.assign(Error('运行实例或版本已变化，请重新登录。'),{status:409});
    latest = result;
    showStatus(result.pointConnection);
    deliver();
  },()=>{
    showStatus('实时数据连接中断，正在重连。');
    const variables = Object.fromEntries(Object.entries(latest?.variables || {}).map(([alias,sample])=>
      [alias,{value:null,error:'连接中断',sourceTime:sample.sourceTime}]));
    latest = {...latest,mode:'kf',variables,point:null,events:[],pointError:'实时数据连接中断。',alarmError:'实时连接中断。'};
    deliver();
  }).catch(error=>{ if (generation === current) clear(error.message); });
}
// end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
let accountDialog;
function showAccountDialog({action,target},submitAction) {
  if (accountDialog) throw Error('已有账号操作正在进行。');
  return new Promise(resolve=>{
    const dialog=document.createElement('dialog'), panel=document.createElement('form');
    dialog.setAttribute('aria-label','KF 账号操作');accountDialog=dialog;
    Object.assign(dialog.style,{width:'min(360px,90vw)',border:'1px solid #b8c6d8',borderRadius:'8px',padding:'20px',color:'#1d293c'});
    Object.assign(panel.style,{display:'grid',gap:'12px'});
    const heading=document.createElement('h2');
    heading.textContent=({password:'修改我的密码',create:'创建普通账号',reset:'重置账号密码'})[action];
    heading.style.margin='0';
    const subject=document.createElement('p');subject.textContent='KF 账号 '+target;
    panel.append(heading,subject);
    function password(label,autocomplete) {
      const row=document.createElement('label'),input=document.createElement('input');
      row.textContent=label;row.style.display='grid';row.style.gap='4px';
      input.type='password';input.required=true;input.maxLength=256;input.autocomplete=autocomplete;row.append(input);panel.append(row);
      return input;
    }
    const previous=action==='password' ? password('当前密码','current-password') : null;
    const next=action!=='reset' ? password('新密码','new-password') : null;
    const repeat=next ? password('再次输入新密码','new-password') : null;
    const message=document.createElement('p');message.setAttribute('role','status');
    const footer=document.createElement('div'),cancel=document.createElement('button'),accept=document.createElement('button');
    footer.style.display='flex';footer.style.gap='8px';footer.style.justifyContent='flex-end';
    cancel.type='button';cancel.textContent='取消';accept.type='submit';accept.textContent='确认';
    footer.append(cancel,accept);panel.append(message,footer);dialog.append(panel);document.body.append(dialog);
    let completed=false,busy=false;
    cancel.onclick=()=>dialog.close();
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault()});
    dialog.addEventListener('close',()=>{
      panel.reset();message.textContent='';dialog.remove();accountDialog=null;resolve(completed);
    },{once:true});
    panel.onsubmit=async event=>{
      event.preventDefault();
      if (busy || completed) return;
      if (next && next.value!==repeat.value) {message.textContent='两次输入的新密码不同。';return;}
      busy=true;accept.disabled=true;cancel.disabled=true;message.textContent='正在提交…';
      try {
        const result=await submitAction({...previous && {previous:btoa(previous.value)},...next && {next:btoa(next.value)}});
        completed=result.completed===true;panel.reset();
        if (result.temporaryPassword) {
          message.textContent='临时密码 '+result.temporaryPassword;
          accept.hidden=true;cancel.textContent='完成';
        } else dialog.close();
      } catch (error) {message.textContent=error.name==='InvalidCharacterError'?'KF 当前密码编码不支持输入的字符。':error.message;}
      finally {busy=false;cancel.disabled=false;accept.disabled=false;}
    };
    dialog.showModal();
  });
}
// end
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
    accountDialog:async request=>{
      const invokeAccount=args=>history('operation',{operation:'hostAccountCredential',revision:version.releaseId,args});
      const checked=await invokeAccount({...request,phase:'check'});
      if (active!==version) throw Error('工程已切换。');
      return showAccountDialog(checked.value,async values=>{
        if (active!==version || !session) throw Error('登录状态已变化。');
        const response=await invokeAccount({...request,phase:'apply',confirmed:true,...values});
        return response.value;
      });
    },
    logout:async ()=>{
      await query('logout','POST');
      if (active === version) clear('已退出运行 App。','info');
    },
// end
    read:params=>history('history',params),readAlarms:params=>history('alarm-history',params)};
}));
frame.addEventListener('load',deliver);
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
async function openRuntime(token) {
  session = token;
  active = await query('installed');
  rememberSession(token);
  setPasswordVisible(false);
  form.hidden = true;
  loginView.hidden = true;
  runningView.hidden = false;
  exit.hidden = false;
  frame.srcdoc = customerDocument(active.html);
  frame.hidden = false;
  refresh(++generation);
}

// end
form.addEventListener('submit',async event=>{
  event.preventDefault();
  if (submit.disabled) return;
  // modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
  feedback.textContent = '';
  form.setAttribute('aria-busy','true');
  submit.textContent = '正在登录…';
  // end
// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
  const loginControls = [form.elements.username, form.elements.password, reveal, submit];
  for (const control of loginControls) control.disabled = true;
// end
  const password = form.elements.password.value;
  form.elements.password.value = '';
  try {
    const {publicKey} = await query('getpublickeystring');
    const encrypted = window.cryptico.encrypt(password,publicKey);
    if (encrypted.status !== 'success') throw Error('KF 凭据加密失败。');
    const result = await query('login','POST',{username:form.elements.username.value.trim(),password:encrypted.cipher});
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
    await openRuntime(result.token);
// end
  // modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页
  } catch (error) {
    if (session) await query('logout','POST').catch(()=>{});
    clear(error.message);
  } finally {
// modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页
    for (const control of loginControls) control.disabled = false;
    if (!loginView.hidden) form.elements.password.focus();
// end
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
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
async function restoreSession() {
  let saved;
  try { saved = sessionStorage.getItem(sessionStorageKey); } catch {}
  // modified by jinlong.feng at 2026-12-11 运行会话恢复首屏
  loginView.hidden = Boolean(saved);
  if (!saved) return;
  // end
  submit.disabled = true;
  try { await openRuntime(saved); }
  catch (error) { clear(error.message, 'error', [401,403].includes(error.status)); }
  finally { submit.disabled = false; }
}
window.addEventListener('pagehide',()=>{
  generation++;
  subscription?.abort();
});
window.addEventListener('pageshow',event=>{
  if (event.persisted) {
    clear('', 'info', false);
    void restoreSession();
  }
});
void restoreSession();
// end
// end
