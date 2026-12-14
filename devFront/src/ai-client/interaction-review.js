// modified by jinlong.feng at 2026-12-12 智能客户端业务交互验收
import {buildPreviewDocument} from './preview-build.js';
import probe from './interaction-probe.js?raw';
import {projectPageLayout,mountedVueFiles} from './variable-usage.js';
import {interactionNames,interactionLimit,normalizeInteraction} from '../../../dev/ai-client/src/interaction-checks.mjs';

// Open the owning page in an isolated copy, never switch the customer's active route.
function fixtureFiles(files,file,layout) {
  if (!layout.pages || layout.pages.length < 2) return files;
  const pages = layout.pages.filter(page=>page.file===file || mountedVueFiles(files,page.file).has(file));
  if (pages.length!==1) return;
  const [start,end] = layout.defaultRange, catalogue = files[layout.registry];
  return {...files,[layout.registry]:catalogue.slice(0,start)+JSON.stringify(pages[0].id)+catalogue.slice(end)};
}

async function exercise(files,bindings,check,signal) {
  const buildId = crypto.randomUUID?.() || [...crypto.getRandomValues(new Uint32Array(4))].join('-');
  // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
  const candidate = buildPreviewDocument(files,buildId,{...bindings,schema:2},undefined,true,check.destinationFile);
  // end
  if (candidate.issues.length) return {findings:candidate.issues};
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox','allow-scripts');
  frame.setAttribute('aria-hidden','true');
  frame.tabIndex = -1;
  // Chrome suspends Vue transition frames in offscreen cross-origin iframes.
  frame.style.cssText = 'position:fixed;left:0;top:0;opacity:0.001;z-index:-1;width:1024px;height:768px;border:0;pointer-events:none';
  return new Promise((resolve,reject)=>{
    const {port1,port2} = new MessageChannel();
    let started = false;
    function finish(result,error) {
      clearTimeout(deadline);
      window.removeEventListener('message',receive);
      signal.removeEventListener('abort',abort);
      port1.close();
      port2.close();
      frame.remove();
      if (error) reject(error); else resolve(result);
    }
    function receive(event) {
      const msg = event.data;
      if (event.source!==frame.contentWindow || msg?.channel!=='kf-vue-preview' || msg.buildId!==buildId) return;
      if (msg.event==='error') {
        finish({status:'failed',reason:'runtime',message:String(msg.data?.message || '页面运行失败。').slice(0,500)});
      } else if (!started && msg.event==='ready') {
        started = true;
        frame.contentWindow.postMessage({channel:'kf-interaction-review',check},'*',[port2]);
      }
    }
    port1.onmessage = ({data})=>{
      if (document.hidden && data?.status==='failed') {
        return finish({status:'manual',message:'工作台在后台，无法确认交互是否完成。'});
      }
      if (data?.status==='passed') return finish({status:'passed'});
      finish({status:data?.status==='manual'?'manual':'failed',reason:data?.reason || 'invalid',
        message:String(data?.message || '未收到有效的交互检查结果。').slice(0,500)});
    };
    const abort = ()=>finish(undefined,signal.reason || new DOMException('已取消交互验收','AbortError'));
    // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
    const timeout = ['drilldown','combined','linkage'].includes(check.kind) ? 30000 : 12000;
    const deadline = setTimeout(()=>finish({status:'manual',message:'模拟预览未在时限内返回可核对的结果。'}),timeout);
    // end
    window.addEventListener('message',receive);
    signal.addEventListener('abort',abort,{once:true});
    frame.srcdoc = candidate.html.replace('<div id="app">',()=>'<script>'+probe+'<'+'/script><div id="app">');
    document.body.append(frame);
  });
}

function receipt(check) {
  // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
  if (check.kind==='pagination') return '从「'+check.before+'」翻到「'+check.expect+'」并返回原页';
  if (check.kind==='drilldown') return '分别打开'+check.samples.map(item=>'「'+item.row+'」').join('、')+
    '，核对「'+check.destinationTitle+'」收到的 '+check.key+' 参数、详情内容和返回列表';
  if (check.kind==='combined') return '依次筛选'+check.conditions.map(item=>'「'+item.target+'='+item.value+'」').join('、')+
    '，核对交集并逐项撤销恢复';
  if (check.kind==='linkage') return '依次切换'+check.states.map(item=>'「'+(item.value || item.target)+'」').join('、')+
    '并切回，核对'+check.regions.map(item=>'「'+item+'」').join('、')+'同步变化';
  // end
  if (check.kind==='dialog') return '打开「'+check.target+'」，核对「'+check.expect+'」后关闭弹窗';
  if (check.kind==='filter') return '按「'+check.value+'」筛选，核对「'+check.expect+'」保留、「'+check.exclude+'」隐藏，清空后两项恢复';
  return '切换「'+check.target+'」'+(check.value?'至「'+check.value+'」':'')+'，核对「'+check.region+'」出现「'+check.expect+'」';
}

export async function reviewInteractions(files,bindings,tasks,goal,signal,step=()=>{}) {
  signal.throwIfAborted();
  const queue = [], notes = [], checked = [];
  let incomplete = false;
  for (const task of tasks) {
    if (task.unverifiedInteraction) incomplete = true;
    if (task.checks===undefined) continue;
    if (!Array.isArray(task.checks) || !task.checks.length || !task.file?.endsWith('.vue') || !Object.hasOwn(files,task.file)) {
      incomplete = true;
      continue;
    }
    for (const item of task.checks) {
      if (queue.length>=interactionLimit) { incomplete=true; break; }
      const check = normalizeInteraction(item);
      if (check) queue.push({file:task.file,check});
      else incomplete = true;
    }
  }
  if (incomplete) notes.push('部分交互条件不完整或超出本轮检查范围，请手动核对。');
  // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
  const requested = {filter:/搜索|筛选|过滤/u,dialog:/弹窗|弹框|对话框/u,query:/条件查询|切换.{0,8}(范围|条件|日期|时段)/u,
    pagination:/分页|翻页|上一页|下一页/u,drilldown:/跨页.{0,5}传参|跳转.{0,8}传参|列表.{0,6}详情页/u,
    combined:/组合筛选|多条件筛选|联合筛选/u,linkage:/联动|同步切换/u};
  if (queue.some(item=>item.check.kind==='combined') || requested.combined.test(goal)) delete requested.filter;
  if (queue.some(item=>item.check.kind==='linkage')) delete requested.query;
  // end
  const omitted = Object.keys(requested).filter(kind=>requested[kind].test(goal) && !queue.some(item=>item.check.kind===kind));
  if (omitted.length) notes.push('未提供可验证的模拟条件，请手动核对'+omitted.map(kind=>interactionNames[kind]).join('、')+'。');
  const layout = queue.length && projectPageLayout(files);
  for (const [index,{file,check}] of queue.entries()) {
    signal.throwIfAborted();
    // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
    const subject = check.target || check.region || check.regions.join('、');
    const name = interactionNames[check.kind]+'「'+subject+'」';
    // end
    const label = '模拟验收 · '+name;
    // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
    let owner = file, receiver;
    if (check.kind==='drilldown') {
      const from = layout.pages?.find(page=>page.id===check.source);
      const to = layout.pages?.find(page=>page.id===check.destination);
      if (!from || !to || from.file===to.file) {
        const note = name+'待手动核对。无法唯一确定登记的来源页和详情页。';
        notes.push(note);
        step(label,note,'done','preview');
        continue;
      }
      owner=from.file;
      receiver=to.file;
      Object.assign(check,{sourceFile:owner,destinationFile:receiver,destinationTitle:to.title});
    }
    const fixture = fixtureFiles(files,owner,layout);
    // end
    step(label,file,'running','preview');
    const result = fixture ? await exercise(fixture,bindings,check,signal) :
      {status:'manual',message:'无法唯一确定交互所在的页面。'};
    if (result.findings) return {findings:result.findings,notes};
    if (result.status==='manual') {
      notes.push(name+'待手动核对。'+result.message);
      step(label,'待手动核对 · '+result.message,'done','preview');
    } else if (result.status==='passed') {
      checked.push(receipt(check));
      step(label,receipt(check),'done','preview');
    } else {
      const message = name+'检查未通过。'+result.message;
      step(label,message,'failed','preview');
      // modified by jinlong.feng at 2026-12-12 智能客户端多步交互验收
      // A wrong parameter belongs to the sender. Correct parameter + wrong view belongs to the receiver.
      // Use only registered files, never a path supplied by the sandbox. The studio still enforces edit scope.
      const target = receiver && ['detail','return'].includes(result.reason) ? receiver : file;
      return {findings:[{file:target,signature:'interaction/'+check.kind+'/'+index+'/'+result.reason,message}],notes};
      // end
    }
  }
  if (checked.length) notes.unshift('已在模拟预览中验证，'+checked.join('；')+'。');
  return {findings:[],notes};
}
// end
