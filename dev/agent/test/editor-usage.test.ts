// modified by jinlong.feng at 2026-12-01 二维控件通用配置指导
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {editorUsage} from '../src/editor-usage.ts';
const panel={type:'ElementUI_Input',name:'Input42',control:'sample',rows:[{group:'属性',name:'placeholder'},{group:'属性',name:'readonly'}]};
test('配置步骤使用当前可编辑行，保留用户文字，模型只选择原生字段',async()=>{
  const fake=async(_instruction:string,data:any)=>{
    assert.doesNotMatch(JSON.stringify(data),/私有说明|Input42/u);
    return {applicable:true,items:[{id:data.fields[0][0],value:'〈值1〉'}]};
  };
  const result=await editorUsage('Input42 怎么设置提示文字“私有说明”？',panel,fake);
  assert.match(result!.answer,/属性 → placeholder[\s\S]+输入 「私有说明」[\s\S]+Enter/u);
  const next=await editorUsage('改成“新说明”',panel,undefined,result!.fields);
  assert.match(next!.answer,/placeholder[\s\S]+新说明/u);
  assert.equal(await editorUsage('另一个控件怎么配',panel,fake),undefined);
  assert.equal(await editorUsage('Input73怎么配',panel,fake),undefined);
  assert.equal(await editorUsage('怎样调整？',panel,async()=>({applicable:true,items:[{id:-5}]})),undefined);
  assert.equal(await editorUsage('怎样调整？',panel,async(_i,d:any)=>({applicable:true,items:[{id:d.fields[1][0],value:'invented'}]})),undefined);
  assert.match((await editorUsage('这个控件怎么用？',panel))!.answer,/属性 → readonly[\s\S]+下拉框/u);
});
test('模型没有足够依据时交还原流程，不把用户的值当模板或脚本',async()=>{
  assert.equal(await editorUsage('写个脚本给我',panel,()=>{throw Error('unexpected')}),undefined);
  assert.equal(await editorUsage('怎么配置联动',panel,async()=>({applicable:false})),undefined);
  assert.equal(await editorUsage('怎么更换提示文字',panel,async(_i,d:any)=>({applicable:true,items:[{id:d.fields[0][0],value:'未提供'}]})),undefined);
});
test('明确给出的唯一数值随字段交付，宽泛问法可从用途选操作',async()=>{
  const numeric={...panel,rows:[{group:'属性',name:'maxlength'}]};
  const pick=async(_prompt:string,data:any)=>({applicable:true,items:[{id:data.fields[0][0]}]});
  assert.match((await editorUsage('最多能填 26 个字符，该怎么设置？',numeric,pick))!.answer,/maxlength[\s\S]+26/u);
  const overview=await editorUsage('这个控件怎么用？',panel,async(_text,d:any)=>({applicable:true,items:[{id:d.fields[0][0],value:'请输入编号'}]}));
  const chart={...panel,type:'XY曲线',rows:[{group:'绘图区',name:'绘图区数量'}]};
  const areas=await editorUsage('绘图区应该怎么设？',chart,async(_i,d:any)=>({applicable:true,items:[{id:d.fields[0][0],value:'4'}]}));
  assert.match(areas!.answer,/4,0,0,0/u);
  assert.match(overview!.answer,/初次使用[\s\S]+placeholder[\s\S]+请输入编号/u);
});
test('模型只返回原话片段编号也能填回所引用的值',async()=>{
  const answer=await editorUsage('提示内容改为“扫码登记”，怎么配？',panel,async(_i,d:any)=>({
    applicable:true,items:[{id:d.fields[0][0],value:'值1'}]
  }));
  assert.match(answer!.answer,/placeholder[\s\S]+扫码登记/u);
  let attempts=0;
  const repaired=await editorUsage('空白时显示“待录”，怎么设？',panel,async(_i,d:any)=>({
    applicable:true,items:++attempts===1?[{id:d.fields[1][0],value:'true'}]:[{id:d.fields[0][0],value:'值1'}]
  }));
  assert.equal(attempts,2);assert.match(repaired!.answer,/placeholder[\s\S]+待录/u);
});
test('原生资源选择器使用省略号和确认按钮',async()=>{
  const resource={...panel,type:'实时事件窗',rows:[{group:'数据',name:'数据源配置'}]};
  const chosen=await editorUsage('在哪里配置数据源？',resource,async(_text,d:any)=>({applicable:true,items:[{id:d.fields[0][0]}]}));
  assert.match(chosen!.answer,/数据 → 数据源配置[\s\S]+\.\.\.[\s\S]+\*\*确认\*\*/u);
});
// end
