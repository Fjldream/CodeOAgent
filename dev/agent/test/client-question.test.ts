// modified by jinlong.feng at 2026-12-12 开发助手上线准备
import test from 'node:test';
import assert from 'node:assert/strict';
import {clientRead} from '../src/client-question.ts';
import {readContext} from '../src/shared.ts';

const general=readContext({kind:'general'});
// modified by jinlong.feng at 2026-12-12 开发助手五项实机验收
test('选中原生控件的已保存绑定查询保留选区和刷新事件，不替代运行核对', () => {
  const page = readContext({kind:'page',projectId:'p',object:'screen',control:'label'});
  const question = '当前选中的控件已保存的绑定是哪个变量？刷新周期多长？';
  assert.equal(clientRead(question,page)?.kind, 'native-binding');
  assert.equal(clientRead(question,{...page,control:undefined}), undefined);
  assert.equal(clientRead('这个控件的显示应绑定哪个变量',page), undefined);
  for (const extra of ['以及运行画面的实际显示','帮我修改绑定','再查发布版本','再查计算脚本']) {
    assert.equal(clientRead(question + extra,page), undefined);
  }
});

test('原生变量映射说明不吞掉已选控件、实际读数或脚本请求', () => {
  const question = '原生二维工程里，工程变量和采集点名必须相同吗？';
  const guide = clientRead(question, general);
  assert.ok(guide?.kind === 'guide' && guide.module === 'page');
  assert.match(guide.lines.join(' '), /可以不同.*映射点名.*设备及点地址.*源时间/);
  assert.equal(clientRead('帮我查当前控件实际绑定，' + question, general), undefined);
  assert.equal(clientRead(question, readContext({kind:'page', projectId:'p', object:'home', control:'selected'})), undefined);
  const version = clientRead('不同节点上的同名 App 如何区分实际加载版本？', general);
  assert.ok(version?.kind === 'guide');
  assert.match(version.lines.join(' '), /节点 ID.*App ID.*原生工程.*智能客户端.*配对.*没有运行页观察/);
  assert.equal(clientRead('帮我查当前同名实例的实际加载版本，怎么区分？', general), undefined);
});
// end
test('已有采集点的新画面指导包含实时源和联调，完整解决方案继续由规划器处理',()=>{
  const guide=clientRead('怎么在新画面上第一次接入现场读数？',general);
  assert.ok(guide?.kind==='guide' && guide.module==='smart-client');
  assert.deepEqual(guide.sections,['start','data']);
  assert.match(guide.lines.join('\n'),/新建工程[\s\S]+工业实时数据源[\s\S]+工程变量[\s\S]+草稿联调/);
  assert.equal(clientRead('新建前端页面的数采和历史趋势方案如何做？',general),undefined);
});
const view=readContext({kind:'smart-client',projectId:'view1',smartClient:{revision:'rev1'}});
test('开发路线与业务事件、设备操作、历史检索不得互相替代',()=>{
  const guide=clientRead('智能客户端的目标节点版本怎样核对？',general);
  assert.ok(guide?.kind==='guide' && guide.module==='smart-client');
  assert.match(guide.lines.join('\n'),/最近发布[\s\S]*实际加载[\s\S]*源时间/);
  const legacy=clientRead('老的原生客户端已有画面，如何继续做？',general);
  assert.ok(legacy?.kind==='guide' && legacy.module==='page');
  assert.match(legacy.lines.join('\n'),/客户端管理[\s\S]*页面管理/);
  assert.doesNotMatch(legacy.lines.join('\n'),/智能客户端/);
  for (const question of ['智能客户端怎么查目标 App 的报警？','智能客户端和旧二维工程如何迁移到新方案？',
    '怎么修改原有二维控件的事件脚本？','列出所有变量并按设备分组','同时给出输入点和报警规则',
    '当前组件用了哪些变量？','帮我写个脚本读取输入点','当前页面所有变量有哪些？'])
    assert.equal(clientRead(question,view),undefined,question);
});

test('按权限和工程隔离变量追问，任意翻页延续原查询版本',()=>{
  const prior={context:view,inventory:{revision:'rev1',unreferenced:false,page:4}};
  assert.deepEqual(clientRead('继续下一页',view,prior),{kind:'inventory',revision:'rev1',unreferenced:false,page:5});
  assert.deepEqual(clientRead('其中哪些没被引用？',view,prior),{kind:'inventory',revision:'rev1',unreferenced:true,page:1});
  assert.equal(clientRead('继续下一页',{...view,projectId:'view2'},prior),undefined);
  assert.equal(clientRead('上一页',view),undefined);
  assert.equal(clientRead('全工程变量总数及引用位置',view)?.kind,'inventory');
  assert.equal(clientRead('哪段脚本写入结果，输入点是哪些？',view)?.kind,'trace');
  assert.equal(clientRead('质量良好就能判断脚本写回成功？',view)?.kind,'runtime');
});
// end
