// modified by jinlong.feng at 2026-12-13 智能客户端关键业务操作验收
// Only the customer's words can specify a required button result. Candidate code
// supplies controls to exercise, never its own expected answer.
const removed=/^(?:请|这次|本次|本页|此页|首页|列表页|页面|这里|暂时|先|暂)*(?:省去|省略|去除|移除|去掉|取消|删除|不需要|不显示|不要提供|无需|不做|不加|不带|不用|不设|不要添加|不提供)(?!清空|重置|删除|移除|去掉|丢失)/u;
const detail = /详情|详细信息|查看明细|钻取|下钻/u;
const back = /返回|回到列表|回到首页|退回列表|回列表|后退/u;
const filter = /筛选|过滤|搜索|检索|关键字|关键词/u;
const paging = /页码|分页|翻页|每页|下一页|上一页|第.{1,3}页/u;
const keep = /保留|保持|不丢|不变|记住|恢复|还原|维持|不要重置|不清空/u;
const quoted = /[「“‘『【"']([^」”’』】"'\n]{1,56})[」”’』】"']/gu;
const effect = /(?:显示|展示|可见|看到|出现|弹出|提示|变成|变为|更新为|呈现|返回结果|打开|给出|写着|写明|写出|弹窗说明|反馈)(?:出|为|文字|内容|文案|的|一个|一条|提示|了|是|[:：\s])*/u;
const trigger = /(?:点击|单击|按下|点选|点开|点一下|触发|轻触|[点按](?=\s*[「“‘『【"']|[^，。]{1,16}按钮))\s*(?:一下|页面上|页面的|名为)?\s*/u;

// Treat literal captions as atomic tokens. A button can itself contain “点”, “打开”
// or punctuation. No word inside a quoted caption is a verb in the surrounding request.
const differentAction=/跳转|导航|切到|进入|改名|重命名|前往|跳到|转到|而非|不要|不能|不应|不显示|隐藏|不出现|以及|或者|同时点击|再点/u;
function actionIn(clause,literals,captions) {
  const words=[...clause.matchAll(/「(\d+)」/gu)].map(word=>({index:word.index,length:word[0].length,value:literals[Number(word[1])]}));
  // Pair adjacent literals independently of verb order. These are hints only:
  // never create a missing-control diagnostic unless the action itself was clear.
  for (let index=1;index<words.length;index++) {
    const left=words[index-1], right=words[index];
    const link=clause.slice(left.index+left.length,right.index);
    if (differentAction.test(link) || !/[\p{L}]/u.test(link) ||
        /^(?:和|或|与|及|还有|、|以及|分别是|并列|改为|替换成)$/u.test(link.trim())) continue;
    if (effect.test(link) || trigger.test(link) || /后|文案|内容|结果|回执|提示|写|呈现|变为/u.test(link))
      captions.set(left.value.trim(),right.value.trim());
  }
  const start=trigger.exec(clause);
  const offset=start ? start.index+start[0].length : 0;
  const label=words.find(word=>word.index>=offset && !effect.test(clause.slice(offset,word.index)) &&
    (start || /按钮|按键/u.test(clause.slice(0,word.index+word.length+2)))) ||
    words.slice().reverse().find(word=>word.index<offset &&
      (/按钮|按键/u.test(clause.slice(word.index,offset)) ||
       start && /^[，,\s]*$/u.test(clause.slice(word.index+word.length,start.index))));
  const afterLabel=label ? Math.max(offset,label.index+label.length) : offset;
  const split=effect.exec(clause.slice(afterLabel));
  const stop=split ? afterLabel+split.index : clause.length;
  const head=clause.slice(0,stop);
  if (!start && !/按钮|按键/u.test(head)) return;
  // modified by jinlong.feng at 2026-12-14 智能客户端点选样式精确改稿
  // Seeing text on hover is a visibility symptom, not the result of a button click.
  if (!start && /(?:按钮|按键)(?:的)?(?:文字|字体|字色|字|文案|文本|标签)/u.test(clause) &&
      /看不(?:见|到|清)|不可见|不显示|没显示|同色|对比度|悬停|悬浮|移上去|放上去|hover/iu.test(clause)) return;
  // end
  const name=(label?.value || head.slice(offset).replace(/^[^，,]*[，,](?=.+按钮)/u,'').replace(/^(?:按钮|页面上|名为)/u,'')
    .replace(/(?:的?按钮|按键|时|之后|以后|应当|应该|需要|应|后|要|立即|会|能|可|[，,\s])+$/u,'')).trim();
  if (!name || name.length>32 || (!label && !split) || /每行|列表项|每条|详情|返回列表|^返回$|上一页|下一页/u.test(name)) return;
  const following=label ? words.filter(word=>word.index>label.index) : [];
  if (label && following.length===1 && (start || /按钮|按键/u.test(head))) {
    const between=clause.slice(label.index+label.length,following[0].index);
    const directive=between.replace(/^(?:按钮|按键)/u,'');
    // Two explicit captions in one action clause are stronger evidence than
    // a generic “something changed”. Do not pair two controls or a destination.
    if (differentAction.test(directive)) return;
    if (directive &&
        !/^(?:和|或|、|及|与|，|及其|还有)$/u.test(directive.trim()) &&
        (split || /点|按下|后|要|请|应|能|会|为|出|成|写|给|反馈|返回|呈|弹|提示|显|文案|见|载入|文字|内容|显示|结果/u.test(directive))) {
      return {name,expected:following[0].value.trim()};
    }
  }
  const result=words.find(word=>word.index>=stop);
  const tail = split ? clause.slice(stop+split[0].length).split(/[，,]/u)[0].trim() : '';
  // Do not turn an informal description such as “打开汇总弹窗” into literal UI text.
  const expected = split ? result?.value || (/^[^「“『【"']{1,34}$/u.test(tail) &&
    !/对应|相关|当前|弹窗|对话框|窗口|结果|状态|内容|明细|数据|详情|页面|列表|提示信息|数量/u.test(tail) ? tail : '') : '';
  if (!split && !/按钮|按键/u.test(head)) return;
  return {name,expected:expected?.trim() || ''};
}

export function operationIntent(goal='',supplements=[]) {
  const text=[goal,...supplements.map(note=>(typeof note==='string'?note:note?.text || '').split('客户答复：').at(-1))].join('\n');
  // A comma before “点击后显示…” joins a named control to its result.
  // A comma before another named action starts a separate requirement.
  const literals=[];
  const masked=text.replace(quoted,(_,value)=>'「'+(literals.push(value)-1)+'」');
  const active=masked.split(/[。；;！\n]/u).map(sentence=>sentence.split(/[，,]/u)
    .map(part=>part.trim()).filter(part=>part && !removed.test(part)).join('，')).filter(Boolean);
  const scope=active.join('\n').replace(/「(\d+)」/gu,(_,index)=>literals[Number(index)]);
  const required=[];
  if (detail.test(scope)) required.push('detail');
  if (back.test(scope)) required.push('return');
  if (filter.test(scope)) required.push('filter');
  if (paging.test(scope)) required.push('page');
  if (back.test(scope) && keep.test(scope)) {
    if (filter.test(scope)) required.push('keepFilter');
    if (paging.test(scope)) required.push('keepPage');
  }
  if (/再次进入|重新进入|再点开|再打开|再次打开/u.test(scope)) required.push('reenter');
  const buttons=new Map(),captions=new Map();
  for (const clause of active.flatMap(part=>part.split(/，(?=(?:再|然后|并|同时)?(?:点(?:击|按)?|单击|按下|轻触)(?:一下)?(?:\s*[「“‘『【"']|[^，]{1,18}按钮))/u))) {
    const action=actionIn(clause,literals,captions);
    if (action) buttons.set(action.name,action);
  }
  return {goal:text,required,buttons:[...buttons.values()],forControl(name) {
    const action=buttons.get(name);
    return action?.expected ? action : {name,expected:captions.get(name) || ''};
  }};
}
// end
