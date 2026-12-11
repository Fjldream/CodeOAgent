// modified by jinlong.feng at 2026-12-02 智能客户端现场接入
const projectId = location.pathname.split('/').at(-2);
const base = '/api/ai-client/projects/' + encodeURIComponent(projectId);
const form = document.querySelector('form'), frame = document.querySelector('iframe'), status = document.querySelector('#status');
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
import {followPointStream} from './point-stream.js';
let token, version, latest, subscription;
// end
// modified by jinlong.feng at 2026-12-02 智能客户端历史趋势
import {receiveHistory} from './history-bridge.js';
window.addEventListener('message',receiveHistory(() => token && !frame.hidden && ({
  // modified by jinlong.feng at 2026-12-02 智能客户端历史报警查询
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  invoke:params => query('/operation','POST',params),
// end
  readAlarms:params => query('/alarm-history','POST',params),
  // end
  frame,appId:projectId,revision:version,read:params => query('/history','POST',params),
})));
async function query(path, method, body) {
  const response = await fetch(base + path, {method,cache:'no-store',headers:{Authorization:'Bearer '+token,
    ...(body && {'Content-Type':'application/json'})},body:body && JSON.stringify(body)});
// end
  const value = await response.json();
  if (!response.ok) throw Error(value.error || '工程服务不可用。');
  return value;
}
function deliver() {
  if (latest) frame.contentWindow.postMessage({channel:'kf-live-snapshot',buildId:version,snapshot:latest},'*');
}
// modified by jinlong.feng at 2026-12-11 实时点位按点订阅
function refresh() {
  subscription?.abort();
  subscription = new AbortController();
  void followPointStream(base+'/snapshot',token,{},subscription.signal,data=>{
    if (data.mode !== 'kf' || data.appId !== projectId || data.releaseId !== version)
      throw Object.assign(Error('运行版本已变化，请重新打开。'),{status:409});
    latest = data; deliver();
    status.textContent = data.pointConnection || data.name;
  },()=>{ status.textContent = '显示上次数据，实时连接中断，正在重连。'; }).catch(failed);
}
// end
function failed(error) {
  subscription?.abort(); latest = null; token = ''; frame.hidden = true; frame.removeAttribute('srcdoc');
  status.textContent = error.message; form.hidden = false;
}
async function connect(value) {
  token = value; form.hidden = true;
  try {
    const active = await query('/installed','GET');
    if (active.appId !== projectId || !active.releaseId || !active.html) throw Error('运行包与目标工程不匹配。');
    version = active.releaseId; frame.srcdoc = active.html; frame.hidden = false; await refresh();
  } catch (error) { failed(error); }
}
frame.addEventListener('load',deliver);
async function identityRequest(path, body) {
  const response = await fetch('/api/user/' + path, {
    method:body ? 'POST' : 'GET', headers:{'Content-Type':'application/json'}, cache:'no-store',
    body:body && JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok || result.errorCode !== 0) throw Error('KF 登录失败，请核对账号和密码。');
  return result.data;
}
form.addEventListener('submit',async e => {
  e.preventDefault();
  const username = form.elements.username.value.trim(), password = form.elements.password.value;
  form.elements.password.value = ''; const submit = form.querySelector('button'); submit.disabled = true;
  try {
    const key = await identityRequest('getPublicKey');
    const encoded = key.publicKey.replace(/-----[A-Z ]+-----|\s/g,'');
    const bytes = Uint8Array.from(atob(encoded),c => c.charCodeAt(0));
    const publicKey = await crypto.subtle.importKey('spki',bytes,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
    const encrypted = await crypto.subtle.encrypt({name:'RSA-OAEP'},publicKey,new TextEncoder().encode(password));
    const login = await identityRequest('login',{username,uuid:key.uuid,password:btoa(String.fromCharCode(...new Uint8Array(encrypted)))});
    if (!login.access_token) throw Error('KF 未返回有效登录。');
    await connect(login.access_token);
  } catch (error) { failed(error); }
  finally { submit.disabled = false; }
});
window.addEventListener('pagehide',() => {subscription?.abort();token='';});
let existing;
try { existing = JSON.parse(sessionStorage.getItem('userStore'))?.loginInfo?.access_token; } catch {}
if (existing) connect(existing);
else { status.textContent = '请使用有权访问该工程及数据源的 KF 账号。'; form.hidden = false; }
// end
