// modified by jinlong.feng at 2026-11-26 方案背景与草稿确认
import {parse} from 'acorn';
import {getQuickJS} from 'quickjs-emscripten';
import {planningJson} from './task-memory.ts';
import {HttpError} from './shared.ts';
// modified by jinlong.feng at 2026-12-01 二维选区属性问答
import type {Context} from './shared.ts';
import {propertyAnswer, type PropertyPanel} from './editor-properties.ts';
// end

type Settings=Parameters<typeof planningJson>[0];
// KF KingClient Common/Graphic/ElementUI/kmui_elementui_input.js implements these methods.
// The developer snapshot views/demo/KP/自定义登录页面.json calls them on named controls in an event.
const clientMethods={
  GetInputValue:{parameters:'无参数',returns:'当前输入框的值。文本输入框读取当前文本，包括尚未提交的输入。',call:'()'},
  SetInputValue:{parameters:'一个参数，新输入值',returns:'更新当前控件的输入值。',call:'("示例文本")'},
};
// The 2D editor's kmui_2Dflowchart_view exposes IDS_MOUSE_QUICK_LINK and IDS_LEFT_CLICK.
// Its script editor uses JavaScript. Keep editor instructions separate from control methods.
const buttonSteps='以「客户端管理」的二维画面为例：\n1. 打开客户端工程中的目标画面，从画面工具栏放置一个按钮，选中它。\n2. 在该对象的鼠标动作连接中选择左键单击。\n3. 打开这一动作的脚本编辑框，填写 JavaScript，确定后保存画面。在客户端预览该画面并单击按钮。';
async function localEventExample(question:string,settings:Settings,signal:AbortSignal,inputLabels:string[]) {
  let diagnostics='';
  for (let i=0;i<3;i++) {
    const sample=await planningJson(settings,signal,'给 KF 画面按钮点击事件编写可直接粘贴的纯 JavaScript 正文。仅返回 {"code":"完整正文","result":"结果数组的变量名"}。每个样例必须执行同一套业务逻辑，结果数组每一项为 {input:此次输入,result:实际计算结果}。覆盖 inputLabels 的每项和原话所有输入与边界。只使用本地数据与标准 JavaScript。不得依赖 DOM、Node、console 或未查证的 KF 方法。',{question,inputLabels,diagnostics});
    const vm=(await getQuickJS()).newContext();
    try {
      if (typeof sample.code!=='string' || !sample.code.trim() || sample.code.length>16000 ||
          typeof sample.result!=='string' || !/^[A-Za-z_$][\w$]*$/.test(sample.result)) throw Error('需要局部结果变量和完整正文。');
      parse(sample.code,{ecmaVersion:'latest'});
      const deadline=Date.now()+500;
      vm.runtime.setMemoryLimit(8*1024*1024);vm.runtime.setMaxStackSize(256*1024);
      vm.runtime.setInterruptHandler(()=>Date.now()>deadline);
      const handle=vm.unwrapResult(vm.evalCode(sample.code+'\n;JSON.stringify('+sample.result+')'));
      let value;
      try {value=vm.dump(handle);} finally {handle.dispose();}
      if (typeof value!=='string' || value.length>8000 || value==='null') throw Error('示例没有返回可展示的结果。');
      const cases=JSON.parse(value);
      if (!Array.isArray(cases) || !cases.length || cases.length<inputLabels.length || cases.some(row=>!row || !Object.hasOwn(row,'input') || !Object.hasOwn(row,'result')))
        throw Error('必须将每一个指定输入及其执行所得 result 一起放入数组。');
      return '```js\n'+sample.code.trim()+'\n```\n\n脚本中的 `'+sample.result+'` 保存试算结果。按示例输入在隔离 JavaScript 环境中执行得到\n\n```json\n'+JSON.stringify(cases,null,2)+'\n```';
    } catch(error) {diagnostics=error instanceof Error?error.message:'示例未能执行';} finally {vm.dispose();}
  }
  throw new HttpError(502,'按钮事件示例仍缺少可验证的结果。'+diagnostics);
}
// modified by jinlong.feng at 2026-12-01 二维选区属性问答
// modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
import {nativeControlKind} from './editor-control-catalog.ts';
import {availableStylePresets, selectedPresetGuide} from './editor-style-guide.ts';
// end
export async function answerStandalone(host:'node'|'client',question:string,settings:Settings,signal:AbortSignal, context?:Context, panel?:PropertyPanel) {
// end
  if (host==='client') {
    // modified by jinlong.feng at 2026-12-01 二维选区属性问答
    // modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
    const presets=availableStylePresets(panel);
    const styleInstruction=presets.length ? '当用户要调整当前选中控件的静态外观，从 presets 选取直接匹配的预置模板名，填入 stylePreset。额外返回 cssProperty（只填该调整涉及的一个 CSS 属性名）和 valueQuote（用户给出的色值或尺寸原文）。无对应项、提到另一对象、动态变色或询问当前值时省略样式选择。' : '';
    const selected=await planningJson(settings,signal,'判断 KF 客户端本轮要交付哪些内容。返回 {"propertyList":用户是否要列出当前选中控件的面板属性，点名其他对象时填false,"popup":是否要求打开另一张画面,"target":"仅填原话明确命名的目标画面名","steps":是否问按钮事件编辑步骤,"localScript":是否要用局部输入试跑的点击事件JS,"inputLabels":["逐个列出原话要求展示结果的输入，不包含固定基准和阈值"],"method":"仅在询问读写输入框值时填精确方法名，否则为null","object":"原话给的标识符，如字段名、控件名，不得另选"}。仅需要标准 JS 的算法无需控件接口。'+styleInstruction,{question,methods:clientMethods,...(presets.length ? {presets} : {}),hasEditorSelection:context?.kind==='page' && !!context.control});
    // end
    // end
    const method=selected.method as keyof typeof clientMethods;
    const sections:string[]=selected.steps===true?[buttonSteps]:[];
    const tools=['lookup_client_contract'];
    // modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
    const object=typeof selected.object==='string' ? selected.object.trim() : '';
    const current=[panel?.name,panel?.type,panel?.prototypeName,panel?.type.split('_').at(-1),nativeControlKind(panel?.type,panel?.prototypeName)?.title].some(name=>name && name.toLowerCase()===object.toLowerCase());
    if (!object || current || !question.includes(object)) {
      const guide=selectedPresetGuide(panel,question,selected.stylePreset,selected.cssProperty,selected.valueQuote);
      if (guide) { sections.push(guide); tools.push('guide_editor_style'); }
    }
    // end
    // modified by jinlong.feng at 2026-12-01 二维选区属性问答
    if (context?.kind === 'page' && selected.propertyList === true &&
        (!selected.object || selected.object === panel?.name || selected.object === context.buttonName || !question.includes(selected.object))) {
      sections.unshift(propertyAnswer(context, panel));
      if (panel) tools.push('read_editor_properties');
    }
    // end
    // KingClient demo 查KH渲染报表.json uses ShowPage(page,2,{width,height}) inside onClick.
    if (selected.popup===true) {
      const name=typeof selected.target==='string' && selected.target.trim() && question.includes(selected.target)?selected.target:'目标画面名称';
      if (!sections.length) sections.push(buttonSteps);
      sections.push('在左键单击的脚本框中写入以下调用。第一个参数填工程内已保存的目标画面名称，第二个参数 2 打开弹出画面，宽高按目标画面调整。\n\n```js\nShowPage('+JSON.stringify(name)+', 2, {width: 640, height: 480});\n```');
    }
    if (selected.localScript===true) {sections.push(await localEventExample(question,settings,signal,Array.isArray(selected.inputLabels)?selected.inputLabels:[]));tools.push('check_client_event_sample');}
    // modified by jinlong.feng at 2026-12-01 二维选区属性问答
    if (!Object.hasOwn(clientMethods,method)) {
      const object = panel?.name ?? context?.buttonName;
      const fallback = context?.kind === 'page' && context.control ?
        '当前是二维页面「' + context.object + '」' + (object ? '的控件「' + object + '」' : '的选中控件') +
          '。现有接口资料还不能核对所问的操作。' :
        '现有接口资料还不能核对该控件的操作。请提供所用编辑器与控件的实际名称。';
      return {answer:sections.join('\n\n') || fallback,tools};
    }
    // end
    const provided=typeof selected.object==='string' && /^[a-zA-Z_$][\w$]*$/.test(selected.object) && question.includes(selected.object);
    const explicit=question.match(/(?:字段|控件|输入框)(?:名称|名字|名)?\s*(?:叫做?|名为|为|是)\s*[`「“]?([A-Za-z_$][\w$]*)/u)?.[1];
    const name=provided ? selected.object : explicit || 'Input1';
    const spec=clientMethods[method];
    const code=(method==='GetInputValue'?'const value = ':'')+name+'.'+method+spec.call+';';
    sections.push('在 KF 二维客户端的按钮事件中，按**输入控件的对象名**调用 `'+method+'`。'+
      (provided || explicit?'如果 `'+name+'` 是业务字段名，请核对输入控件的「名称」是否也为 `'+name+'`。':'例如，把输入控件的「名称」设为 `'+name+'`。')+
      '\n\n```js\n'+code+'\n```\n\n'+spec.parameters+'。'+spec.returns+' 如果用的是另一种 Web 表单编辑器，请提供编辑器名称，以便核对对应接口。');
    return {answer:sections.join('\n\n'),tools};
  }
  let diagnostics='';
  for (let i=0;i<3;i++) {
    const result=await planningJson(settings,signal,
      '编写可直接以 Node.js 运行的完整独立 JavaScript 文件，仅返回 {"code":"...","callable":"用户明确指定的函数名或空串","demo":true或false}。'+
      '严格保留用户指定的函数名、入参和示例输入。如果用户要演示，文件内要有实际调用并输出结果。不要插入 KF 宿主变量、模块外 return 或未请求的工程配置。依用户要求处理输入边界。',{question,diagnostics});
    try {
      if (typeof result.code!=='string' || result.code.length>20000 || !result.code.trim()) throw Error('需要完整 JS 文件。');
      const ast=parse(result.code,{ecmaVersion:'latest',sourceType:'script'});
      const nodes:any[]=[];
      function visit(n:any) {if (!n || typeof n!=='object') return;if (n.type) nodes.push(n);for (const value of Object.values(n)) if (typeof value==='object') visit(value);}
      visit(ast);
      if (result.callable && question.includes(result.callable) && !nodes.some(n=>
        (n.type==='FunctionDeclaration' || n.type==='VariableDeclarator') && n.id?.name===result.callable)) throw Error('缺少指定的函数声明。');
      if (result.demo===true && result.callable && !nodes.some(n=>n.type==='CallExpression' && n.callee?.name===result.callable)) throw Error('缺少示例调用。');
      if (nodes.some(n=>n.type==='Identifier' && ['InParam','OutParam','RequestID','endResponse'].includes(n.name)) && !question.includes('InParam'))
        throw Error('独立 Node 文件没有 KF 计算 App 宿主。');
      return {answer:'```js\n'+result.code.trim()+'\n```',tools:['check_standalone_js']};
    } catch(e) {diagnostics=e instanceof Error?e.message:'脚本语法未通过。';}
  }
  throw new HttpError(502,'独立脚本校验未完成。'+diagnostics);
}

export async function calculateFunctionCases(body:string,parameters:string[],cases:number[][]) {
  const vm=(await getQuickJS()).newContext();
  const deadline=Date.now()+500;
  vm.runtime.setMemoryLimit(8*1024*1024);vm.runtime.setMaxStackSize(256*1024);vm.runtime.setInterruptHandler(()=>Date.now()>deadline);
  try {
    if (body.length>32000 || !parameters.every(p=>/^[a-zA-Z_$][\w$]*$/.test(p)) || !cases.length || cases.length>16 ||
        !cases.every(row=>Array.isArray(row) && row.length===parameters.length && row.every(Number.isFinite))) throw Error('样例需要与有序形参一致的数值。');
    const handle=vm.unwrapResult(vm.evalCode('JSON.stringify('+JSON.stringify(cases)+'.map(args=>(function('+parameters.join(',')+'){\n'+body+'\n})(...args)))'));
    try {
      const values=JSON.parse(vm.dump(handle));
      if (!Array.isArray(values) || values.some(v=>v===null || typeof v==='object')) throw Error('未读到示例的标量返回值。');
      return cases.map((args,i)=>'输入 '+args.join('、')+'，返回 '+JSON.stringify(values[i])).join('\n');
    } finally {handle.dispose();}
  } finally {vm.dispose();}
}
// end
