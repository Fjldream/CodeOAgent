// modified by jinlong.feng at 2026-11-30 工程对象续问与验证
import assert from 'node:assert/strict';
import test from 'node:test';
import { engineeringQuery, runtimeConclusion } from '../src/engineering-query.ts';
import { availableDatasets, matchingWords, renderViews, selectViews, sameWorkScope, type Workset } from '../src/engineering-view.ts';
// modified by jinlong.feng at 2026-11-30 工程清单范围续用
import { HttpError, readContext, type Context } from '../src/shared.ts';
// end

const client: Context = {kind:'client', projectId:'one', object:'', dirty:false};
const variables = ['C3','A1','B2','A2','A3',...Array.from({length:14},(_,i)=>'R'+i)];
function fixture() {
  const reads: string[] = [];
  let allowed = true;
  const reader = {
    require: async () => { if (!allowed) throw new HttpError(403,'权限变化'); },
    allowed: async () => allowed,
    call: async (_: string, path: string) => {
      reads.push(path);
      if (path === '/client/getVariableList') return {message:[{table:{Variables:variables.map(name=>({name,isMap:false}))}}]};
      if (path === '/collect/variables') return [
        {tagName:'LevelA',deviceName:'北库',description:'罐内液位',regAddress:0},
        {tagName:'LevelB',deviceName:'南库',description:'罐内液位',regAddress:8}];
      if (path === '/alarm/group') return [{groupId:'g'}];
      if (path === '/alarm/tags') return [{ID:'af',Name:'Seal',Comment:'封口异常',groupId:'g'}];
      if (path === '/client/getPages') return {message:{Pages:[{name:'overview'}]}};
      if (path === '/client/batchGetPageFile') return {success:[{pageProperty:{name:'overview'},
        objects:[{guid:'g1',name:'ViewA',text:'东线'},{guid:'g2',name:'ViewB',text:'西线'}]}]};
      throw Error(path);
    },
    runtime: async () => {
      reads.push('runtime');
      return {id:'r',source:'test',at:'t',publications:['v3'],publishedVersions:['v3'],apps:[],gaps:[],screen:undefined};
    },
  };
  const run = (context:Context,request:unknown,words:string,previous?:Workset) =>
    engineeringQuery(reader as any,'token',context,request,previous,words,()=>{},async()=>null);
  // modified by jinlong.feng at 2026-11-30 工程清单范围续用
  return {reads,run,reader,revoke:()=>{allowed=false;}};
  // end
}
const condition = (field:string,op:string,value:string) => ({field,op,value});

test('完整清单、或条件、排序、续用子集和交接口径使用同一份工程回读', async () => {
  const f = fixture();
  const all = await f.run(client,{dataset:'variables',action:'list',template:'{{1.count}} 项 {{1.names}}'},'列全');
  assert.match(all.answer,/19 项.*R13/);
  const subset = await f.run(client,{dataset:'variables',from:'previous',action:'list',
    views:[{any:[condition('name','starts','A'),condition('name','ends','2')],sort:'asc'}],
    template:'{{1.names}}，共 {{1.count}} 个'},'以 A 开头或以 2 结尾',all.state);
  assert.equal(subset.answer,'A1、A2、A3、B2、R12、R2，共 6 个');
  const trim = condition('name','ends','2');
  const handoff = await f.run(client,{dataset:'variables',from:'previous',action:'list',views:[{none:[trim]},{all:[trim]}],
    keep:[1],template:'交接 {{1.names}} 共 {{1.count}} 个，暂缓 {{2.names}}。'},'排除 2',subset.state);
  assert.equal(handoff.answer,'交接 A1、A3 共 2 个，暂缓 A2、B2、R12、R2。');
  assert.equal(f.reads.length,1);
  f.revoke();
  await assert.rejects(f.run(client,{dataset:'variables',action:'list',from:'previous'},'继续',handoff.state),/权限变化/);
});

test('业务说明可定位，同名候选须区分；空集可以换关键词；更换工程或选区不复用',async()=>{
  const f=fixture(), context:Context={...client,kind:'collection'};
  const first=await f.run(context,{dataset:'points',action:'locate',views:[{all:[condition('any','contains','液位')]}]},'找到液位');
  assert.match(first.answer,/2 个候选/);
  const pick=await f.run(context,{dataset:'points',action:'locate',from:'previous',
    views:[{all:[condition('device','equals','北库')]}]},'北库那个',first.state);
  assert.match(pick.answer,/LevelA.*北库.*0/);
  assert.doesNotMatch(pick.answer,/LevelB/);
  const empty=await f.run(context,{dataset:'points',action:'locate',views:[{all:[condition('any','contains','压力')]}]},'压力');
  assert.match(empty.answer,/没有符合/);
  assert.equal(empty.state?.kept.length,2);
  assert.equal(sameWorkScope(context,{...context,projectId:'two'}),false);
  assert.equal(sameWorkScope(context,{...context,control:'other'}),false);
  assert.equal(availableDatasets(client).includes('alarms'),false);
});

test('报警说明、已选页面控件、缺少实例回执与下一步均有可核对的结果',async()=>{
  const f=fixture(),alarm:Context={...client,kind:'alarm'};
  const found=await f.run(alarm,{action:'locate',dataset:'alarms',views:[{all:[condition('description','contains','封口')]}]},'封口');
  assert.match(found.answer,/Seal/);
  const page:Context={...client,kind:'page',object:'overview',control:'g2'};
  const chosen=await f.run(page,{dataset:'controls',from:'selected',action:'locate'},'选中的');
  assert.match(chosen.answer,/ViewB/);
  const status=await f.run(page,{dataset:'controls',from:'previous',action:'verify'},'进度',chosen.state);
  assert.match(status.answer,/已保存对象 · ViewB[\s\S]+v3[\s\S]+未取得[\s\S]+下一步/);
  assert.equal(f.reads.at(-1),'runtime');
  await assert.rejects(f.run(client,{dataset:'alarms',action:'list'},'查报警'),/不支持/);
  await assert.rejects(f.run(alarm,{dataset:'alarms',action:'list',template:'{{1.unknown}}'},'查询'),/字段不存在/);
});

test('清单的列标题不能把数据源名称冒充报警文本',()=>{
  const rows=[{key:'a',name:'a',source:'private-source'}];
  assert.throws(()=>renderViews('{{1.table}}',[[0]],rows,'alarms',
    [{columns:['source'],headers:['提示原话']}],'提示原话'),/列标题与字段含义/);
});

test('逐行投影保留字段关联，CSV 引号、换行、零值及空结果均可复制',()=>{
  const rows=[{key:'a',name:'A',description:'行一,有"引号"\n行二',defaultValue:'0'}];
  const view={format:'csv',columns:['name','description','defaultValue'],headers:['编号','注释','初始值']};
  assert.equal(renderViews('{{1.table}}',[[0]],rows,'variables',[view],'编号 注释 初始值'),
    '编号,注释,初始值\nA,"行一,有""引号""\n行二",0');
  assert.equal(renderViews('{{1.table}}',[[]],rows,'variables',[view],'编号 注释 初始值'),'编号,注释,初始值');
  const hints=matchingWords({rows,kept:[0],dataset:'variables',at:'t'},'有引号的那个');
  assert.deepEqual(hints,[{word:'引号',field:'description'}]);
});

test('只依据完整且可比的时间报告先后，实例状态无法证明具体配置已生效',()=>{
  const receipt={publications:['v5 · 发布时间 2025-03-04 10:20:00'],apps:[],at:'t'} as any;
  const result=runtimeConclusion(receipt,'已保存对象 R','2025-03-04 10:21:00',true);
  assert.match(result,/早于/); assert.match(result,/已知输入核对现场输出/);
  receipt.publications.push('v6');
  assert.doesNotMatch(runtimeConclusion(receipt,'已保存对象 R','2025-03-04 10:21:00',true),/早于/);
});

test('可见发布但无版本标识、没有实例、可实测的进程是三种不同依据',()=>{
  const receipt={publications:[],publishedResourceVisible:true,apps:[],at:'t'} as any;
  const answer=runtimeConclusion(receipt,undefined,undefined,true);
  assert.match(answer,/已有可见的发布资源，版本号待核对/);
  assert.match(answer,/尚未取得目标实例回执/);
  assert.match(answer,/部署并启动/);
  assert.doesNotMatch(answer,/已部署|已启动/);
});

test('整表的数值比较、降序与逐行差值用实际数值，未指定列名时仍能本地展开',()=>{
  const rows=['4','19','11'].map((n,i)=>({key:String(i),name:'r'+i,defaultValue:n}));
  const view={all:[condition('defaultValue','gte','11')],sort:'desc',sortBy:'defaultValue',
    delta:{field:'defaultValue',base:8},columns:['name','defaultValue','difference']};
  const words='至少 11，比 8 多多少';
  const {selected}=selectViews({views:[view]},rows,'variables',words);
  assert.deepEqual(selected,[[1,2]]);
  assert.match(renderViews('{{1.table}}',selected,rows,'variables',[view],words),/r1.*差值 \+11\n.*r2.*差值 \+3/);
  assert.match(renderViews('{{1.table}}',[[0]],rows,'variables'),/名称 r0/);
  assert.throws(()=>selectViews({views:[{all:[condition('defaultValue','gt','999')]}]},rows,'variables',words),/用户给定/);
});

test('先读取授权资料再按列规划，模型仅收到与用户原话匹配的字词和字段含义',async()=>{
  const payload={message:[{台账:{Variables:[{name:'PrivateSignal',comment:'检修班负责',dataType:1,defaultValue:17,isMap:false}]}}]};
  const reader={call:async()=>payload,require:async()=>{}};
  const result=await engineeringQuery(reader as any,'token',client,{action:'list',dataset:'variables'},undefined,'检修班',
    ()=>{},async()=>null,async metadata=>{
      const packet=JSON.stringify(metadata);
      assert.doesNotMatch(packet,/PrivateSignal|负责|台账/);
      assert.match(packet,/检修班/);
      return {mode:'work',views:[{all:[condition('description','contains','检修班')]}],template:'{{1.names}}'};
    });
  assert.equal(result.answer,'PrivateSignal');
});
// end

// modified by jinlong.feng at 2026-11-30 工程清单范围续用
test('连续缩小后可以换范围，表格里的指代按交付顺序，原表只读一次',async()=>{
  const f=fixture(), context:Context={...client,kind:'collection'};
  const query=(previous:Workset|undefined, plan:Record<string,unknown>, inspect?:(meta:any)=>void)=>
    engineeringQuery(f.reader as any,'token',context,{action:'list',dataset:'points',from:previous?'previous':'saved'},
      previous,'液位',()=>{},async()=>null,async meta=>{inspect?.(meta);return {mode:'work',...plan};});
  const one=await query(undefined,{views:[{ids:[1]}],template:'{{1.names}}'});
  const same=await query(one.state,{scope:'previous',views:[{}],template:'{{1.names}}'});
  assert.equal(same.answer,'LevelA');
  const both=await query(same.state,{scope:'inventory',views:[{ids:[1,2]}],template:'{{r2.name}}｜{{r1.name}}'},meta=>{
    assert.deepEqual(meta.matchingRows.map((r:any)=>r.inPrevious),[true,false]);
    assert.doesNotMatch(JSON.stringify(meta),/LevelA|LevelB|南库/);
  });
  assert.equal(both.answer,'LevelB｜LevelA');
  const first=await query(both.state,{scope:'previous',views:[{position:1}],template:'{{1.names}}'});
  assert.equal(first.answer,'LevelB');
  await assert.rejects(query(first.state,{scope:'previous',views:[{ids:[1]}],template:'{{1.names}}'}),/超出/);
  await assert.rejects(query(first.state,{scope:'previous',views:[{}],template:'{{r1.name}}'}),/已选中/);
  assert.equal(f.reads.length,1);
});
test('历史截断清单重新核对，全表行号按对象身份衔接；明确重读可见新增行',async()=>{
  const f=fixture(), context:Context={...client,kind:'collection'};
  const initial=await f.run(context,{action:'locate',dataset:'points',views:[{ids:[2]}]},'南库');
  const legacy:Workset={dataset:'points',rows:[initial.state!.rows[1]],kept:[0],at:'old'};
  const matched=await engineeringQuery(f.reader as any,'token',context,{action:'list',dataset:'points',from:'previous'},
    legacy,'继续',()=>{},async()=>null,async (meta:any)=>{
      assert.deepEqual(meta.previousOrder,[2]);
      return {mode:'work',scope:'previous',views:[{}],template:'{{1.names}}'};
    });
  assert.equal(matched.answer,'LevelB');
  const refreshed=await engineeringQuery(f.reader as any,'token',context,{action:'list',dataset:'points',from:'saved'},
    matched.state,'重新查',()=>{},async()=>null,async()=>({mode:'work',scope:'inventory',views:[{}],template:'{{1.count}}'}));
  assert.equal(refreshed.answer,'2');
  assert.equal(f.reads.length,3);
});
test('编辑器选区的原清单只含选中控件，核验后也保持该范围',async()=>{
  const f=fixture(), page:Context={...client,kind:'page',object:'overview',control:'g2'};
  const chosen=await f.run(page,{action:'locate',dataset:'controls',from:'selected'},'选中控件');
  const verified=await f.run(page,{action:'verify',dataset:'controls',from:'previous'},'核对',chosen.state);
  const all=await engineeringQuery(f.reader as any,'token',page,{action:'list',dataset:'controls',from:'previous'},
    verified.state,'全部',()=>{},async()=>null,async(meta:any)=>{
      assert.equal(meta.origin,'selected'); assert.equal(meta.availableCount,1);
      return {mode:'work',scope:'inventory',views:[{}],template:'{{1.names}}'};
    });
  assert.equal(all.answer,'ViewB');
});
test('工程状态答复区分编辑器显式报告和缺失的状态',async()=>{
  const f=fixture(), request={dataset:'runtime',action:'verify',editorStatus:true,brief:true};
  assert.match((await f.run(readContext(client),request,'查状态')).answer,/报告没有待保存改动.*v3/);
  assert.match((await f.run(readContext({...client,dirty:undefined}),request,'查状态')).answer,/未取得编辑器的待保存状态/);
});
// end

// modified by jinlong.feng at 2026-11-30 工程清单范围续用
test('上轮新增行及标题可再用，模型只见交付模板和用户自己提及的数字',async()=>{
  const f=fixture(), context:Context={...client,kind:'collection'};
  const query=(previous:Workset|undefined, text:string, plan:Record<string,unknown>, inspect?:(meta:any)=>void)=>
    engineeringQuery(f.reader as any,'token',context,{action:'list',dataset:'points',from:previous?'previous':'saved'},
      previous,text,()=>{},async()=>null,async meta=>{inspect?.(meta);return {mode:'work',...plan};});
  const first=await query(undefined,'地址 0',{template:'盘点册\n{{r1.name}}'},meta=>{
    assert.deepEqual(meta.matchingRows[0].hits.address,['0']);
    assert.doesNotMatch(JSON.stringify(meta),/LevelA|LevelB|南库/);
  });
  const both=await query(first.state,'另一个也算',{scope:'inventory',template:'盘点册\n{{r1.name}}\n{{r2.name}}'});
  const last=await query(both.state,'新增的那个',{scope:'previous',template:'盘点册\n{{r2.address}}'},meta=>{
    assert.deepEqual(meta.addedLastTurn,[2]); assert.equal(meta.previousTemplates[0],'盘点册\n{{r1.name}}');
    assert.doesNotMatch(JSON.stringify(meta),/LevelA|LevelB|南库|北库/);
  });
  assert.equal(last.answer,'盘点册\n8');
  assert.deepEqual(last.state!.kept,[1]);
});
test('互斥条件造成空表反馈给模型核对，真实空集仍可正常交付',async()=>{
  const f=fixture(), context:Context={...client,kind:'collection'};
  const plan={mode:'work',views:[{all:[condition('device','contains','南库'),condition('device','contains','北库')]}],
    template:'{{1.count}} 项'};
  const run=(confirmed:boolean)=>engineeringQuery(f.reader as any,'token',context,{dataset:'points',action:'list'},
    undefined,'南库和北库',()=>{},async()=>null,async()=>({...plan,confirmEmpty:confirmed}));
  await assert.rejects(run(false),/零行/);
  assert.equal((await run(true)).answer,'0 项');
});
// end

// modified by jinlong.feng at 2026-11-30 工程清单范围续用
test('明确要求的投影位置无效时修正，不把工程全字段静默当成所需表格',async()=>{
  const f=fixture(), context:Context={...client,kind:'collection'};
  const run=(extra:Record<string,unknown>)=>engineeringQuery(f.reader as any,'token',context,{dataset:'points',action:'list'},
    undefined,'列清单',()=>{},async()=>null,async()=>({mode:'work',template:'{{1.table}}',views:[{ids:[1]}],...extra}));
  await assert.rejects(run({table:{columns:['name']}}),/顶层/);
  await assert.rejects(run({}),/真实字段/);
  assert.equal((await run({views:[{ids:[1],columns:['name']}]})).answer,'名称 LevelA');
});
// end

// modified by jinlong.feng at 2026-11-30 工程查询结果独立保留
test('模型排表前就保存工程回读，修复、下一轮换条件、显式刷新分别取对数据',async()=>{
  const f=fixture(), page:Context={...client,kind:'collection'};
  const saved:Workset[]=[], progress={question:'先查北库液位',save:async (snapshot:Workset)=>{saved.push(snapshot);}};
  const ask=(from:string,previous:Workset|undefined,prepare:(input:any)=>Promise<any>,session?:typeof progress)=>
    engineeringQuery(f.reader as any,'token',page,{dataset:'points',from,action:'list'},previous,'改查南库液位',
      ()=>{},async()=>null,prepare,undefined,session);
  const malformed=async()=>{assert.equal(saved[0]?.rows.length,2);throw Error('生成表格失败');};
  await assert.rejects(ask('saved',undefined,malformed,progress),/表格失败/);
  await assert.rejects(ask('saved',undefined,malformed,progress),/表格失败/);
  assert.equal(f.reads.length,1); assert.equal(saved.length,1);
  assert.equal(saved[0].pending?.stage,'read'); assert.deepEqual(saved[0].kept,[]);
  const picked=await ask('previous',saved[0],async meta=>{
    assert.deepEqual(meta.pending.questions,['先查北库液位']);
    assert.equal(meta.previousOrder,undefined);
    assert.doesNotMatch(JSON.stringify(meta),/LevelA|LevelB/);
    return {mode:'work',scope:'previous',views:[{ids:[2],columns:['name','device']}]};
  });
  assert.equal(picked.answer,'名称 LevelB · 设备 南库');
  assert.equal(picked.state?.pending,undefined); assert.equal(f.reads.length,1);
  await ask('saved',picked.state,async()=>({mode:'work',scope:'inventory',template:'{{r1.name}}'}));
  assert.equal(f.reads.length,2);
  f.revoke();
  await assert.rejects(ask('previous',saved[0],malformed),/权限变化/);
});
test('排版错误保留已经核对的子集，下一轮可继续缩小或扩大，不存作已发送模板',async()=>{
  const f=fixture(), page:Context={...client,kind:'collection'};
  const retained:Workset[]=[];
  await assert.rejects(engineeringQuery(f.reader as any,'token',page,{dataset:'points',action:'list'},undefined,'南库',
    ()=>{},async()=>null,async()=>({mode:'work',views:[{ids:[2]}],template:'{{1.bad}}'}),undefined,
    {question:'南库',save:async state=>{retained.push(state);}}),/字段不存在/);
  const last=retained.at(-1)!;
  assert.equal(last.pending?.stage,'filtered'); assert.deepEqual(last.kept,[1]); assert.deepEqual(last.deliveryTemplates,[]);
  for (const [scope,answer] of [['previous','1'],['inventory','2']]) {
    const now=await engineeringQuery(f.reader as any,'token',page,{dataset:'points',action:'list',from:'previous'},last,'再数一下',
      ()=>{},async()=>null,async()=>({mode:'work',scope,views:[{}],template:'{{1.count}}'}));
    assert.equal(now.answer,answer);
  }
  assert.equal(f.reads.length,1);
});
// end
