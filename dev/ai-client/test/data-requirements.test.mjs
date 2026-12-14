// modified by jinlong.feng at 2026-12-13 智能客户端数据正确性验收
import test from 'node:test';
import assert from 'node:assert/strict';
import {extractDataRequirements as extract} from '../../../devFront/src/ai-client/data-requirements.mjs';

test('提取分项、合计、全局精度和含等号的分项提示，不将合计视作明细行',()=>{
  const result = extract('首页展示总计 2,090.00 kg，已发货 1,100 kg、待发货 990 kg。重量都保留两位小数，只有大于等于1000kg的行提示“需复称”。');
  assert.deepEqual(result,{
    items:[
      {label:'总计',value:'2090.00',unit:'kg',digits:2},
      {label:'已发货',value:'1100',unit:'kg',digits:2},
      {label:'待发货',value:'990',unit:'kg',digits:2},
    ],
    sums:[{label:'总计',parts:['已发货','待发货'],unit:'kg',digits:2}],
    thresholds:[{labels:['已发货','待发货'],op:'>=',value:'1000',unit:'kg',hint:'需复称'}],
    manual:[],
  });
});

test('保留负值、零、百分号、无空格单位和设备编号',()=>{
  const result=extract('请显示1号炉 -3.5℃、2号炉 0℃，T02 3.1m³，进水 56.70m³/h，湿度 ８６％。温度低于 0℃ 提示“结冰”。');
  assert.deepEqual(result.items,[
    {label:'1号炉',value:'-3.5',unit:'℃'},
    {label:'2号炉',value:'0',unit:'℃'},
    {label:'T02',value:'3.1',unit:'m³'},
    {label:'进水',value:'56.70',unit:'m³/h',digits:2},
    {label:'湿度',value:'86',unit:'%'},
  ]);
  assert.deepEqual(result.thresholds,[{labels:['1号炉','2号炉'],op:'<',value:'0',unit:'℃',hint:'结冰'}]);
});

test('显式关系限定参与求和的字段和阈值对象，覆盖推断出的范围',()=>{
  const result=extract('甲 7 kg、乙 8 kg、丙 1 kg，合计15kg，合计是甲、乙之和。仅甲、乙超过7kg时标注“优先”。');
  assert.deepEqual(result.sums,[{label:'合计',parts:['甲','乙'],unit:'kg'}]);
  assert.deepEqual(result.thresholds,[{labels:['甲','乙'],op:'>',value:'7',unit:'kg',hint:'优先'}]);
  assert.deepEqual(extract('入库量 8件，分项为白班5件、夜班3件，分项之和应等于入库量。').sums,
    [{label:'入库量',parts:['白班','夜班'],unit:'件'}]);
  assert.deepEqual(extract('质量=容器+原料').sums,[{label:'质量',parts:['容器','原料']}]);
  assert.deepEqual(extract('当天产量 24.50t；原料A 12.00t，原料B 12.50t；当天产量=原料A+原料B').sums,
    [{label:'当天产量',parts:['原料A','原料B'],unit:'t',digits:2}]);
});

test('依据明确的追加要求改读数、单位或精度，不把原值当新值',()=>{
  assert.deepEqual(extract('把蒸汽压力从 1.5 MPa 改为 0.9 MPa，保留两位小数。').items,
    [{label:'蒸汽压力',value:'0.9',unit:'MPa',digits:2}]);
  assert.deepEqual(extract('出口温度的单位从 ℃ 改为 °F。').items,[{label:'出口温度',unit:'°F'}]);
  assert.deepEqual(extract('模拟数据：温度 23 ℃，湿度 46%。\n把温度改成 24 ℃，温度保留一位小数。').items,
    [{label:'温度',value:'24',unit:'℃',digits:1},{label:'湿度',value:'46',unit:'%'}]);
});

test('无固定值时允许校验阈值，区分严格和非严格边界',()=>{
  for(const [expr,op] of [['高于','>'],['达到','>='],['不低于','>='],['小于','<'],['不超过','<='],['等于','='],['!=','!=']]){
    const result=extract('当含水率'+expr+'10% 时，显示“需复检”。');
    assert.deepEqual(result.items,[]);
    assert.deepEqual(result.thresholds,[{labels:['含水率'],op,value:'10',unit:'%',hint:'需复检'}]);
  }
  assert.deepEqual(extract('库存为0时显示“售罄”').thresholds,[{labels:['库存'],op:'=',value:'0',hint:'售罄'}]);
});

test('布局、尺寸、日期和编号不产生改数要求或人工复核',()=>{
  const empty={items:[],thresholds:[],sums:[],manual:[]};
  for (const text of [
    '看板宽 1920px 高 1080px，窄屏 375 像素，按钮 2 个，标题“仓储 2026”，2026-12-13 更新，2列3行。',
    '做一个大屏，宽 100%，高 100%，最大宽度 1920 px，页边距 20px，3列。',
    '将表格调整为每页 10 条记录，超过20条的表格启用滚动。',
    '跟着 T01 储罐转，点显示液位和温度，P1 停泵时提示。',
    '项目2024年12月，打开工程“新仓 2026”，创建3个页面，4个卡片，字体14px。', '',
  ]) assert.deepEqual(extract(text),empty,text);
});

test('同名读数冲突、范围不明、混用单位和实时来源均不自动推断',()=>{
  const collision=extract('华东 12 kg，华东 7 kg。');
  assert.equal(collision.items.length,0);
  assert.ok(collision.manual.length);
  const mixed=extract('甲 8 kg、乙 9 t，合计=甲+乙。');
  assert.equal(mixed.sums.length,0);
  assert.ok(mixed.manual.length);
  const live=extract('绑定实时温度 25 ℃。');
  assert.deepEqual(live.items,[]);
  assert.ok(live.manual.length);
  const vague=extract('超过 45 kW 提示“超限”。');
  assert.equal(vague.thresholds.length,0);
  assert.ok(vague.manual.length);
  assert.equal(extract('冷库 2℃，温室 10℃，给水温度 12℃。').sums.length,0);
});

test('限制不可信输入的长度和条目数',()=>{
  const result=extract(Array.from({length:5000},(_,index)=>'库房'+index+' '+index+'件').join('，'));
  assert.equal(result.items.length,36);
  assert.ok(result.manual.length);
});
test('明细的连接词不进入标签，自动核对第一项和完整汇总范围',()=>{
  for (const clause of ['明细依次是','数据分别是','按顺序为','分项是']) {
    const result=extract('总计 36 件。'+clause+'清洗线 20 件、烘干线 16 件。');
    assert.deepEqual(result.items.map(item=>item.label),['总计','清洗线','烘干线']);
    assert.deepEqual(result.sums[0].parts,['清洗线','烘干线']);
  }
});
// end
