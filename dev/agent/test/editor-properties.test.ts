// modified by jinlong.feng at 2026-12-01 二维选区属性问答
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import vm from 'node:vm';
import {asksPropertyList, parsePropertyPanel} from '../src/editor-properties.ts';
import {readContext} from '../src/shared.ts';
import {readNativePage, readPropertyPanel, snapshotContext} from '../../../devFront/src/assistant/editor-context.js';
// modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
// modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
import {availableStylePresets, editorStyleGuide, selectedPresetGuide, styleContinuation} from '../src/editor-style-guide.ts';
// end
import {propertyAnswer} from '../src/editor-properties.ts';
import {editorFieldLabel} from '../src/editor-field-labels.ts';
// end

const page = {kind:'page', projectId:'demo', object:'AA', dirty:false};
const button = {guid:'button-guid', name:'Button1', showUiExtendType:'ElementUI_Button', uiModelType:35};
const screenshotQuestion = '这个button都有哪些属性？';

// modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
test('工具箱中文名、内部类型、原型和实例名各自指向当前选区', () => {
  const examples = [
    ['Silder','Slider','滑块'], ['ElementUI_Timepicker','timepicker','时间选择器'],
    ['Tree','Tree','树结构'], ['ElementUI_Tree','Tree','树'], ['实时事件窗','EventWindow','事件窗'],
    ['CustomCharts','CustomCharts','自定义图表组件'],
  ];
  for (const [type,prototype,title] of examples) {
    for (const target of [type,prototype,title,'ElementUI_Custom123'])
      assert.ok(asksPropertyList('请列出'+target+'的属性清单','ElementUI_Custom123',type,prototype),target);
  }
  assert.ok(asksPropertyList('Element UI 的树控件支持哪些属性？','Tree1','ElementUI_Tree','Tree'));
  assert.equal(asksPropertyList('这个EasyUI的树结构有哪些属性？','Tree1','ElementUI_Tree','Tree'),false);
  assert.equal(asksPropertyList('另外一个树结构有哪些属性？','Tree1','Tree','Tree'),false);
  assert.equal(asksPropertyList('输入框有哪些属性，再给我写点击脚本','Input1','ElementUI_Input'),false);
});

test('自定义图表经名称接口核对面板，缺少类型行时保留原型；按本次实际分组答全', async () => {
  const item={getName:()=>'Chart1',guid:'chart-id',prototypeName:'CustomCharts'};
  const rows=[{name:'名称',value:'Chart1',group:'基本'},{name:'placeholder',value:'private',group:'编辑'},
    {name:'客户新增字段',value:'private',group:'扩展'}];
  const ctx=await requestContext([item],rows);
  const panel=parsePropertyPanel(readContext(ctx),ctx.propertyPanel);
  assert.equal(panel?.type,'CustomCharts');
  assert.match(propertyAnswer(readContext(ctx),panel),/自定义图表组件[\s\S]*placeholder（占位提示文字）[\s\S]*客户新增字段/);
  assert.equal((await requestContext([item],[{...rows[0],value:'别的图表'}])).propertyPanel,undefined);
  assert.equal(editorFieldLabel('ElementUI_Button','badgeValue'),'角标内容');
  assert.equal(editorFieldLabel('ElementUI_Table','constructor'),undefined);
});
// end

// Exercise the versioned KF control's own propertyToJson and Chinese resource labels.
function nativeButtonRows() {
  const root = new URL('../../../kf-reference/KingFusion3.6_Center/kingdevopscenter/kingclient/exe/public/javascripts/',import.meta.url);
  const sandbox = vm.createContext({KMUIElementBase:class {}, document:{getElementsByTagName:()=>[]}, propertyNameSet:{}, buttonTypeArray:[],
    KMRoleManager:{getInstance:()=>({currentAuth:true})}});
  for (const file of ['Common/Global/kmui_zh_resource.js','Common/Graphic/ElementUI/kmui_elementui_button.js'])
    vm.runInContext(readFileSync(new URL(file,root),'utf8'),sandbox);
  const addRow = (name:string,value:unknown,group:string) => ({group,name,value});
  sandbox.editor = {propertyObj:{addTextRow:addRow,addComboxRow:addRow,addNumberRow:addRow,configComboboxItems:()=>[]}};
  sandbox.item = {...button, comment:'private-description', leftTopPt:{x:10,y:20}, convertBoolToString:String,
    getHorizontalSizePolicy:()=>0, getVerticalSizePolicy:()=>0,
    getProperty:(name:string)=>['type','text','icon'].includes(name)?'private-value':false};
  return Array.from(vm.runInContext('KMElementUIButton.prototype.propertyToJson.call(item,editor)',sandbox)) as any[];
}
function editorHost(items:any[],rows:any[]) {
  return {pageEditor:{propertyObj:{id:'#properties'},graphicViewObj:{curPageOrModeName:'AA',
    selectMng:{selectObj:items},page:{getObjects:()=>items}}},
    $:(id:string)=>({propertygrid:(method:string)=>{
      assert.equal(id,'#properties'); assert.equal(method,'getRows'); return rows;
    }})};
}
async function requestContext(items:any[],rows:any[]) {
  const host=editorHost(items,rows);
  return snapshotContext({readSelection(include:boolean) {
    const selected=readNativePage(host,page);
    return {...selected,propertyPanel:include?readPropertyPanel(host,selected):undefined};
  }},true);
}

// modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
test('样式解答按实际选区、组件模板、局部和状态取规则，保留已有样式', () => {
  const panel={control:'id',name:'Button1',type:'ElementUI_Button',rows:[{group:'配置',name:'样式配置'}]};
  const guide=(q:string,type=panel.type)=>editorStyleGuide(q,{...panel,type})?.answer ?? '';
  assert.match(guide('这个button 我想换个底色怎么办?'),/配置 → 样式配置[\s\S]+按钮背景色[\s\S]+#domId button \{\s+background: #167C80;/u);
  assert.match(guide('鼠标移入时底色换成绿色'),/#domId :hover \{\s+background: #008000/u);
  assert.doesNotMatch(guide('字体颜色换成蓝色'),/font-size:/u);
  assert.match(guide('怎么把字号调成18px'),/font-size: 18px/u);
  assert.match(guide('表头背景色怎么改','ElementUI_Table'),/#domId \.el-table__header th, #domId \.el-table__header tr/u);
  assert.match(guide('输入框边框颜色怎么改','ElementUI_Input'),/#domId input \{\s+border-color: #167C80 !important/u);
  assert.match(guide('输入框边框颜色怎么改','ElementUI_Input'),/#domId textarea/u);
  for(const question of ['Button2的底色怎么改','底色怎么随变量变化','把按钮底色改成红色然后发请求','背景色是几号','底色换成#112233ZZ'])
    assert.equal(guide(question),'',question);
  assert.equal(editorStyleGuide('背景色怎么调',{...panel,rows:[]}),undefined);
  assert.equal(editorStyleGuide('换成绿色',panel),undefined);
  assert.equal(styleContinuation('换成绿色'),true);
  assert.ok(availableStylePresets(panel).includes('添加背景图片'));
  assert.match(selectedPresetGuide(panel,'鼠标挪过去我希望变成橙色','鼠标移入背景色','background','橙色') ?? '',/#domId :hover[\s\S]+#FFA500/u);
  assert.equal(selectedPresetGuide(panel,'文字旋转','旋转文字','transform','15px'),undefined);
  assert.doesNotMatch(selectedPresetGuide(panel,'鼠标移入时怎么调','鼠标移入背景色','background','蓝色') ?? '',/#0000FF/u);
  const titleOnly={control:'id',name:'Label1',type:'Label',rows:[{group:'文本样式',name:'背景色'}]};
  assert.match(editorStyleGuide('换个底色',titleOnly)?.answer ?? '',/文本样式 → 背景色/u);
  assert.doesNotMatch(editorStyleGuide('换个底色',titleOnly)?.answer ?? '',/#domId|预置模板/u);
});
// end

test('读取当前面板的分组和字段，丢弃值、旧选区和多个选区', async () => {
  const rows=nativeButtonRows();
  const current=await requestContext([button],rows);
  const panel=parsePropertyPanel(readContext(current),current.propertyPanel)!;
  assert.equal(panel.name,'Button1');
  assert.deepEqual(panel.rows.map(row=>row.name),rows.map(row=>row.name.trim()));
  assert.doesNotMatch(JSON.stringify(current),/private-value|private-description/);
  assert.equal(parsePropertyPanel(readContext(current),{...panel,control:'different'}),undefined);
  const other={...button,guid:'second',name:'Button2'};
  assert.equal((await requestContext([other],rows)).propertyPanel,undefined);
  assert.equal((await requestContext([other,button],rows)).propertyPanel,undefined);
  assert.equal(asksPropertyList('列出 Button2 的属性','Button1','ElementUI_Button'),false);
  assert.equal(asksPropertyList('这个按钮有哪些属性？再教我设置点击事件','Button1','ElementUI_Button'),false);
});

test('普通聊天入口直接回答截图原问、补报名称及切换选区，并沿用工程权限', async t => {
  let permitted=true;
  const center=createServer((req,res)=>{
    const data=req.url?.startsWith('/api/user/userInfo') ? {tenantId:1,userId:21} :
      {items:[{projectId:'demo',projectType:1,hasProjectPermission:permitted}]};
    res.setHeader('content-type','application/json');
    res.end(JSON.stringify({errorCode:0,data}));
  });
  center.listen(0,'127.0.0.1'); await once(center,'listening');
  const directory=mkdtempSync(join(tmpdir(),'kf-control-properties-'));
  const service=spawn(process.execPath,[fileURLToPath(new URL('../src/server.ts',import.meta.url))],{
    env:{...process.env,KF_AGENT_PORT:'0',KF_CENTER_ORIGIN:'http://127.0.0.1:'+(center.address() as {port:number}).port,
      KF_AGENT_ENABLE_MODEL:'false',KF_AGENT_DATA_DIR:directory},stdio:['ignore','pipe','ignore']});
  t.after(async()=>{
    const exit=once(service,'exit'); service.kill(); await exit;
    center.closeAllConnections(); center.close(); rmSync(directory,{recursive:true,force:true});
  });
  const [line]=await once(service.stdout,'data');
  const endpoint=String(line).match(/http:\/\/127\.0\.0\.1:\d+/)![0]+'/api/assistant/';
  const api=(path:string,data?:object)=>fetch(endpoint+path,{method:data?'POST':'GET',
    headers:{authorization:'Bearer test','content-type':'application/json'},body:data && JSON.stringify(data)});
  const {chatId}=await (await api('plans',{title:'面板查询'})).json();
  async function ask(question:string,context:any) {
    const requestId=randomUUID();
    const response=await api('chats/'+chatId+'/turns',{requestId,question,context,intent:'ask'});
    assert.equal(response.status,202);
    await (await api('runs/'+requestId+'/events')).text();
    return (await (await api('chats/'+chatId)).json()).turns.at(-1);
  }
  const current=await requestContext([button],nativeButtonRows());
  const first=await ask(screenshotQuestion,current);
  assert.equal(first.status,'done');
  assert.match(first.answer,/AA \/ Button1/);
  for(const field of ['disabled','plain','round','circle','loading','type','text','icon','titleShow','宽度','高度'])
    assert.ok(first.answer.includes(field),field);
  assert.doesNotMatch(first.answer,/private-|工具超出|提供所用编辑器/);
  assert.equal((await ask('Button1',current)).answer,first.answer);
  const slider={name:'Slider2',guid:'slider-id',showUiExtendType:'Slider'};
  const next=await requestContext([slider],[{group:'基本',name:'名称',value:'Slider2'},
    {group:'基本',name:'类型',value:'Slider'},{group:'数据',name:'步长',value:10}]);
  const switched=await ask('当前控件有哪些属性？',next);
  assert.match(switched.answer,/Slider2[\s\S]+步长/);
  assert.doesNotMatch(switched.answer,/Button1|Caption|titleShow/);
  // modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
  const styling=await ask('这个button 我想换个底色怎么办?',current);
  assert.equal(styling.status,'done');
  assert.match(styling.answer,/按钮背景色[\s\S]+#domId button[\s\S]+保存/u);
  assert.match((await ask('那就换成绿色',current)).answer,/background: #008000/u);
  assert.doesNotMatch((await ask('换成红色',next)).answer,/按钮背景色|#domId button/u);
  // end
  permitted=false;
  assert.equal((await api('chats/'+chatId+'/turns',{requestId:randomUUID(),question:screenshotQuestion,context:current})).status,403);
});
// end
