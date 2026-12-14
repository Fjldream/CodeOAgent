// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
import test from 'node:test';
import assert from 'node:assert/strict';
import {extractDataRequirements} from '../../../devFront/src/ai-client/data-requirements.mjs';
import {validateReadings} from '../../../devFront/src/ai-client/data-validation.mjs';
import {verifyWithRepairs} from '../../../devFront/src/ai-client/candidate-repair.js';

const file='src/views/home/HomePage.vue';
const rows=values=>Object.entries(values).map(([label,text])=>({label,text:label+' '+text,file}));
const inspect=(text,values)=>validateReadings(extractDataRequirements(text),rows(values));

test('标签中的数字、负值、千位分组、复合单位和小数位按实际展示核对',()=>{
  const requirements={items:[
    {label:'A02',value:'-1003.20',unit:'m³/h',digits:2},
    {label:'流速',value:'0',unit:'m/s'},{label:'温度',value:'-5',unit:'℃'},
    {label:'效率',value:'96',unit:'%'}],manual:[],sums:[],thresholds:[]};
  const result=validateReadings(requirements,rows({A02:'−1,003.20 m³/h',流速:'0 m/s',温度:'-5 °C',效率:'96%'}));
  assert.equal(result.passed.length,9);
  assert.deepEqual(result.manual,[]);
  assert.deepEqual(result.findings,[]);
});
test('独立发现数值错误、错单位和有效精度不足，空值不等于零',()=>{
  const result=inspect('显示炉温 0 ℃，回收量 1.30 kg，利用率 88%。',{炉温:'—',回收量:'1.3 g',利用率:'82%'});
  assert.deepEqual(result.findings.map(f=>f.kind),['value','unit','precision','value']);
  assert.ok(result.findings.every(f=>f.file===file && f.message.includes(f.label)));
});
test('不依赖给定合计核算，十进制精确相加，分项错时不跟着改正确合计',()=>{
  const quantities={总量:'0.30 L',甲线:'0.10 L',乙线:'0.20 L'};
  const formula='总量 = 甲线 + 乙线';
  assert.equal(inspect(formula,quantities).passed.at(-1).check,'汇总');
  const wrong=inspect(formula,{...quantities,总量:'0.31 L'});
  assert.equal(wrong.findings[0].kind,'sum');
  assert.match(wrong.findings[0].message,/合计 0\.3，/);
  const input='合计 0.30 L，甲线 0.10 L，乙线 0.20 L。';
  assert.deepEqual(inspect(input,{...quantities,合计:'0.30 L',甲线:'1 L'}).findings.map(f=>f.label),['甲线','甲线']);
  const mismatch=inspect(input.replace('0.30','0.45'),{...quantities,合计:'0.3 L'});
  assert.ok(mismatch.manual.length && !mismatch.findings.length);
});
test('明确边界只对满足阈值的分项要求提示，错行和错误否定均检出',()=>{
  const input='北仓 30 kg，西仓 29 kg。各项达到 30 kg 时提示「补货」。';
  const wrong=inspect(input,{北仓:'30 kg 未补货',西仓:'29 kg 补货'});
  assert.deepEqual(wrong.findings.map(f=>f.kind),['threshold','threshold']);
  assert.equal(inspect(input,{北仓:'30 kg 补货',西仓:'29 kg'}).findings.length,0);
  assert.equal(inspect(input.replace('达到','超过'),{北仓:'30 kg',西仓:'29 kg'}).findings.length,0);
});
test('同名、多读数、单位不同和条件不明时不猜测',()=>{
  const rules=extractDataRequirements('总量=粗料+细料');
  for (const sample of [
    rows({总量:'0.3 kg',粗料:'0.2 kg',细料:'0.1 g'}),
    rows({总量:'0.3 kg',粗料:'0.2 kg  0.1 kg',细料:'0.1 kg'}),
    [...rows({总量:'0.3 kg',粗料:'0.2 kg',细料:'0.1 kg'}),...rows({总量:'4 kg'})]
  ]) {
    const result=validateReadings(rules,sample);
    assert.ok(result.manual.length && !result.findings.length);
  }
});
test('错误读数每轮变化仍是同一问题，三次未修复保留检查点',async()=>{
  let count=0,checkpoint;
  await assert.rejects(verifyWithRepairs({
    signal:new AbortController().signal,checkCurrent(){},canRepair:path=>path===file,
    inspect:async()=>inspect('生产量 250 件',{生产量:(count+1)+' 件'}).findings,
    checkpoint:async findings=>{checkpoint=findings;},
    repair:async()=>{count++;}
  }),/同一问题已尝试修复 3 次/);
  assert.equal(count,3);
  assert.ok(checkpoint[0].message.includes('实际值 4'));
});
test('动态点位样本不替换为写死的数值，仍检查显示单位和精度',()=>{
  const requirements=extractDataRequirements('展示压力 5.50 MPa。');
  const result=validateReadings(requirements,[{label:'压力',text:'压力 42 kPa',file,bound:true}]);
  assert.ok(result.manual.some(note=>note.includes('现场')));
  assert.deepEqual(result.findings.map(f=>f.kind),['unit','precision']);
});
test('带三次方、温度和百分比的边界，保留小数位并正确四舍五入',()=>{
  const result=inspect('水量 1.125 m³，水量保留两位小数。温度 -2.5 ℃，达标率 70%。达标率低于70%时标注“待查”。',
    {水量:'1.13 m³',温度:'-2.5 °C',达标率:'70%'});
  assert.deepEqual(result.manual,[]);
  assert.deepEqual(result.findings,[]);
  assert.equal(result.passed.length,8);
});
// end
