// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {spawn,execFile} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {promisify} from 'node:util';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join,resolve,extname} from 'node:path';

export const digest=value=>createHash('sha256').update(value).digest('hex');
export const directory=fileURLToPath(new URL('.',import.meta.url));
const run=promisify(execFile);
// modified by jinlong.feng at 2026-12-14 开发助手与智能客户端源码同步
const host=process.env.KF_EVAL_HOST || 'kf-eval.example.test';
assert.match(host,/^[a-zA-Z0-9][a-zA-Z0-9.-]*$/);
// end
const remote=process.env.KF_EVAL_STAGE;
export const live=!!remote;
const adapter=process.env.KF_EVAL_INTERFACE;
const ssh=['-C','-o','BatchMode=yes','-o','ConnectTimeout=8',...(adapter?['-B',adapter]:[]),'root@'+host];
if (remote) assert.match(remote,/^\/opt\/patch_workspace\/kf-gate-\d{8}\.[\w]+(?:\/[a-z0-9-]+)?$/);
const node='/opt/kf-development-assistant/runtime/bin/node';
const server='/opt/KingFusion3.6_Center/kingdevopscenter/kingaiclient/exe/src';
const assistant='/opt/kf-development-assistant/current/dev/ai-client/src';
const runtime='/opt/KingFusion3.6_Node/kingexedb/kingaiclient/exe/lib/runtime';
export const url=entry=>'https://'+host+(entry==='native'?'/smart-client-dev/':'/kf-development-assistant/');
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.ico':'image/x-icon',
  '.woff2':'font/woff2','.woff':'font/woff','.png':'image/png','.svg':'image/svg+xml','.wasm':'application/wasm'};
const cache=new Map();
export function staticAsset(entry,target) {
  const uri=new URL(target), root=url(entry);
  assert.ok(uri.href.startsWith(root),'只允许读取当前版本的静态文件');
  const relative=uri.pathname.slice(new URL(root).pathname.length) || 'index.html';
  assert.ok(!relative.includes('..') && !relative.includes('api/') && /^[\w@.\-/+]+$/.test(relative),relative);
  const key=root+relative;
  if (!cache.has(key)) cache.set(key,(async()=>{
    const body=live ? (await run('/usr/bin/curl',[...(adapter?['--interface',adapter]:[]),'--noproxy','*',
      '-kfSs','--max-time','28','--retry','1',uri.href],{encoding:'buffer',maxBuffer:36e6})).stdout :
      await readFile(join(process.env.KF_EVAL_UI+'-'+entry,relative));
    return {body,contentType:types[extname(relative)] || 'application/octet-stream'};
  })());
  return cache.get(key);
}
export async function connect() {
  const command=live ? ['ssh',...ssh,'nice','-n','10',node,remote+'/worker.mjs',server,assistant,runtime] :
    [process.execPath,join(directory,'worker.mjs'),resolve(process.env.KF_EVAL_SRC),
      resolve('dev/ai-client/src'),resolve('dev/ai-client/runtime')];
  const child=spawn(command[0],command.slice(1),{stdio:['pipe','pipe','inherit']});
  const done=once(child,'close');
  const pending=new Map();
  let serial=0;
  function wait(id) {
    const response=Promise.withResolvers();
    const timer=setTimeout(()=>response.reject(Error('隔离进程超时')),65000);
    pending.set(id,response);
    return response.promise.finally(()=>{clearTimeout(timer);pending.delete(id);});
  }
  const started=wait(0);
  createInterface({input:child.stdout}).on('line',line=>{
    if(!line.startsWith('{'))return;
    const msg=JSON.parse(line);
    const request=pending.get(msg.ready?0:msg.id);
    if (msg.error) request?.reject(Error(msg.error));else request?.resolve(msg.result);
  });
  child.on('close',()=>{for(const waiter of pending.values()) waiter.reject(Error('隔离进程已关闭'));});
  await started;
  return {
    call(command,...args) {
      const id=++serial;
      const response=wait(id);
      child.stdin.write(JSON.stringify({command,id,args})+'\n');
      return response;
    },
    async end() {child.stdin.end();assert.equal((await done)[0],0);},
  };
}
// end
