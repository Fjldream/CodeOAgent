// modified by jinlong.feng at 2026-11-25 逐轮意图与答复依据校验
import assert from 'node:assert/strict';
import test from 'node:test';
import { readTurnDecision, referencedPoint, relevantTurns } from '../src/authoring-intent.ts';
import { customAlarmScript, customAlarmQuery } from '../src/custom-alarm-script.ts';
import { allowsTool } from '../src/turn-policy.ts';
import { resolveModelAnswer } from '../src/model-answer.ts';
import { monitoredValue, sourceStatus } from '../src/turn-evidence.ts';
import { Store } from '../src/store.ts';
import { installHandoff } from '../src/plan-handoff.ts';
import { HttpError } from '../src/shared.ts';
// modified by jinlong.feng at 2026-11-25 按本轮问题选择工程资料
import { topicGuide } from '../src/skills.ts';
// modified by jinlong.feng at 2026-11-26 接口问答按项取证
import {readGuideTopic} from '../src/skills.ts';

test('内置接口按本轮所问投影到正文，菜单或前一轮的交付不能覆盖参数与结果',()=>{
  const answer=(symbol:string,aspect:string,position?:number)=>{
    const guide=readGuideTopic({module:'calculation',sections:['functions'],symbol,inquiry:{aspect,position}})!;
    assert.equal(guide.sections,undefined);
    return topicGuide(guide).steps.join('\n');
  };
  const all=answer('SqlQuery','parameters');
  assert.match(all,/SQLQuery\(alias, sql, rows, timeoutMs = 3000\)/);
  assert.match(all,/第 4 个参数.*可省略.*3000/);
  assert.doesNotMatch(all,/自定义函数|新建|代码示例/);
  assert.match(answer('SQLQuery','parameter',3),/第 3 个参数.*新数组/);
  assert.doesNotMatch(answer('SQLQuery','parameter',3),/第 [124] 个参数|超时/);
  assert.match(answer('SQLQuery','returns'),/状态码.*第三个参数/);
  assert.match(answer('redisGet','returns'),/直接返回该键/);
  assert.match(answer('redisHget','parameter',3),/哈希键内的字段/);
  assert.match(answer('AsynSQLQuery','returns'),/callback\(code, rows\)/);
  assert.match(answer('redisGet','parameter',3),/共 2 个参数/);
  assert.match(answer('PI','parameters'),/无需传参/);
  assert.match(answer('OtherCustomFunction','returns'),/未匹配/);
  assert.match(answer('redisGet','demo'),/const key = .*\nconst result = await redisGet\("PlantCache", key\)/);
});

test('显式切换内置接口后同名问题使用新对象，通用做法保留原有菜单指导',async t=>{
  const previous=readGuideTopic({module:'calculation',symbol:'SQLQuery',inquiry:{aspect:'parameters'}})!;
  const current={module:'calculation',symbol:'SQLQuery',inquiry:{aspect:'returns'}};
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify({outputs:[
    {result:'回答这次的返回类型',guide:current}]})}}]}));
  const outputs=await requestedOutputs({url:'http://localhost/test',model:'fixture',key:''},new AbortController().signal,
    '改成 redisGet，拿到的是什么？',[{question:'SQLQuery 的参数',guide:previous}]);
  const projected=coverRequestedOutputs({kind:'concept',usesSelection:true,guide:previous},outputs,'alarm');
  assert.equal(projected.guide.symbol,'redisGet');
  assert.equal(projected.guide.inquiry.aspect,'returns');
  assert.equal(projected.usesSelection,false);
  assert.match(topicGuide({module:'calculation',section:'dataAccess',symbol:'SQLQuery'}).steps.join('\n'),/新建/);
});
// end
// modified by jinlong.feng at 2026-11-25 多项交付与接口补查
import {requestedOutputs,coverRequestedOutputs,lookupAdviceTopic,extractMemory} from '../src/task-memory.ts';
import {invokeQueryTool,type ModelRun} from '../src/opencode.ts';

test('逐项覆盖独立于初判，单个配置的多个字段仍可一次交付',async t=>{
  const first='核对油温寄存器',second='再查它的实时值',question=first+'，'+second;
  const settings={url:'http://localhost/model',key:'',model:'test'};
  const signal=new AbortController().signal;
  let items:unknown[]=[{quote:first,result:'设备寄存器'},{quote:second,result:'当前值'}];
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify({outputs:items})}}]}));
  const outputs=await requestedOutputs(settings,signal,question,[]);
  const partial={kind:'collection-point',quote:question};
  assert.throws(()=>coverRequestedOutputs(partial,outputs),/2 项/);
  const raw=coverRequestedOutputs({parts:[{kind:'collection-point',output:1},{kind:'point-value',output:2,fromPart:1}]},outputs);
  assert.deepEqual(readTurnDecision(raw,question,[],s=>s).parts?.map(p=>p.decision.kind),['collection-point','point-value']);
  items=[{result:'按已给的端口和库名填写配置'}];
  const one=await requestedOutputs(settings,signal,'MySQL 端口 3310，库名 inventory',[]);
  assert.equal(coverRequestedOutputs({kind:'source-setup'},one).parts,undefined);
  const projected=coverRequestedOutputs({providerQuote:'Redis',parts:[
    {output:1,kind:'source-setup'},{output:2,kind:'concept'}]},[
    {quote:'建一个 Redis 连接',result:'创建连接',example:false},
    {quote:'给我一个读缓存的例子',result:'读取示例',example:true,guide:{module:'calculation',symbol:'redisGet'}}]);
  assert.equal(projected.parts[0].providerQuote,'Redis');
  assert.equal(projected.parts[1].exampleRequested,true);
  assert.equal(projected.parts[1].guide.symbol,'redisGet');
  const external=coverRequestedOutputs({kind:'script',usesSelection:true,project:{}},
    [{quote:'用周期性脚本读缓存',result:'计算脚本正文',example:false,guide:{module:'calculation',sections:['periods']}}],'alarm');
  assert.equal(external.kind,'concept');
  assert.equal(external.usesSelection,false);
  assert.equal(external.exampleRequested,true);
  assert.equal(coverRequestedOutputs({kind:'script',project:{kind:'calculation',name:'MixCalc'}},
    [{quote:'给 MixCalc 写一个周期性脚本',result:'工程草稿',example:false,guide:{module:'calculation'}}],'alarm').kind,'script');
  items=[{quote:first,result:'寄存器'},{quote:'并查询无关数据',result:'其他'}];
  await assert.rejects(requestedOutputs(settings,signal,question,[]),/逐字/);
});

test('两次合并判断漏项时独立核对原话中的每项，保留已确定的类型与调用',async t=>{
  const first='配置 Redis 源',second='再写一个周期读取例子',question=first+'，'+second;
  const outputs=[{quote:first,result:'配置连接',example:false},
    {quote:second,result:'调用接口',example:true,guide:{module:'calculation' as const,sections:['periods'],symbol:'redisGet'}}];
  t.mock.method(globalThis,'fetch',async(_url,init)=>{
    const input=JSON.parse(JSON.parse(String(init?.body)).messages[1].content);
    const delivery=input.output ? input.question===first ? {kind:'source-setup',providerQuote:'Redis'} :
      {kind:'concept',usesSelection:false,guide:outputs[1].guide} : {kind:'source-setup',quote:question};
    return Response.json({choices:[{message:{content:JSON.stringify({delivery,clauses:[],focus:[]})}}]});
  });
  const result=await extractMemory({url:'http://localhost/test',key:'',model:'fixture'},new AbortController().signal,
    question,[],undefined,undefined,s=>s,false,[],undefined,s=>s,{entry:'alarm',history:[],outputs});
  assert.equal(result.delivery?.parts?.[0].decision.sourceEdit?.providerQuote,'Redis');
  assert.equal(result.delivery?.parts?.[1].decision.guide?.symbol,'redisGet');
});

test('接口示例使用已核对的宿主和契约，允许一次不同资料的补查，拒绝未登记调用',async t=>{
  const settings={url:'http://localhost/model',key:'',model:'test'}, signal=new AbortController().signal;
  let symbol='redisGet';
  t.mock.method(globalThis,'fetch',async()=>Response.json({choices:[{message:{content:JSON.stringify({guide:{
    module:'calculation',sections:['periods','dataAccess'],symbol}})}}]}));
  const topic=await lookupAdviceTopic('沿用刚才的缓存，给我演示一下',['按周期读缓存'],undefined,settings,signal);
  assert.equal(topic?.symbol,'redisGet');
  const guide=topicGuide(topic!,{},true);
  assert.match(guide.steps[0],/^```js[\s\S]*redisGet\("PlantCache"/);
  symbol='undocumentedCall';
  assert.equal(await lookupAdviceTopic('查缓存',[],undefined,settings,signal),undefined);
  const run={delivery:'concept',contextKind:'general',referenceOnly:true,observations:{},tools:0,
    inspect:async()=>guide} as unknown as ModelRun;
  await invokeQueryTool(run,'lookup_reference',{});
  await assert.rejects(invokeQueryTool(run,'lookup_reference',{}),/范围/);
  run.refreshGuide=true;
  await invokeQueryTool(run,'lookup_reference',{});
  await assert.rejects(invokeQueryTool(run,'lookup_reference',{}),/范围/);
  assert.equal(run.trace?.length,2);
});
// end

test('自由咨询已有本轮操作资料时，方案步骤不能混入答复', async () => {
  const sql='在计算工程引用连接，用 SQLQuery 读取关系库。';
  const reviewed=await resolveModelAnswer('{"kind":"step","step":"datasource"}',{lookup_reference:sql},
    'test',['lookup_reference'],true,async(_,options)=>{
      assert.deepEqual(options,['lookup_reference']);
      return JSON.stringify({select:['lookup_reference']});
    },undefined,{kind:'concept',entry:'general',referenceOnly:true});
  assert.equal(reviewed.answer,sql);
  assert.deepEqual(reviewed.source.basis,['lookup_reference']);
});

test('首次自由提问可直接建立个人对话，重复请求和同名方案保持账号隔离', () => {
  const store = new Store(':memory:');
  try {
    const named = store.createPlan('a','个人对话');
    const own = store.createPlan('a','个人对话',true);
    assert.notEqual(own.id,named.id);
    assert.deepEqual(store.createPlan('a','个人对话',true),own);
    assert.notEqual(store.createPlan('b','个人对话',true).chatId,own.chatId);
    assert.throws(()=>store.chat('b',own.chatId));
    assert.equal(store.db.prepare('SELECT count(*) AS n FROM plan_tasks').get()?.n,0);
  } finally { store.db.close(); }
});

test('查跨模块用法可引用上轮对象，另问独立问题或当前选中项分别保留本轮范围', () => {
  const question = '如何在计算工程里用刚才的源查询关系库？';
  const history = [{question:'想建关系库连接',entry:'alarm' as const,projectId:'old',basis:['lookup_reference']}];
  const decision = readTurnDecision({kind:'concept',quote:question,turns:[1],
    guide:{module:'calculation',section:'dataAccess',symbol:'SQLQuery'}},question,history,s=>s);
  assert.equal(decision.usesSelection,false);
  assert.deepEqual(relevantTurns(decision,history),history);
  const reference = topicGuide(decision.guide!);
  assert.equal(reference.title,'数据源管理');
  // modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
  assert.match(reference.steps.join('\n'), /SQLQuery\("PlantDB", "SELECT/);
  assert.match(reference.steps.join('\n'), /「名称」填 `PlantDB`/);
  // end
  assert.doesNotMatch(reference.steps.join('\n'),/方案与续做/);
  const compare='数据变化脚本和周期性脚本分别如何触发？';
  const both=readTurnDecision({kind:'concept',quote:compare,turns:[],
    guide:{module:'calculation',section:'dataChanges'}},compare,[],s=>s);
  assert.match(topicGuide(both.guide!).title,/周期性脚本/);
  assert.match(topicGuide(both.guide!).title,/数据变化脚本/);
  const masked='请查采集点 @point:p123 的地址';
  const readback=readTurnDecision({kind:'collection-point',quote:masked,turns:[],point:'p123'},masked,[],
    s=>s==='@point:p123'?'OVEN_TEMP':s);
  assert.equal(readback.point,'OVEN_TEMP');
  for (const usesSelection of [true,false]) {
    const value = readTurnDecision({kind:'concept',quote:question,usesSelection,turns:[]},question,history,s=>s);
    assert.equal(value.usesSelection,usesSelection);
    assert.deepEqual(relevantTurns(value,history),[]);
  }
  assert.equal(readTurnDecision({kind:'concept',quote:question,turns:[],project:{kind:'alarm',name:'Unmentioned'}},
    question,history,s=>s).project,undefined);
});
// end

// modified by jinlong.feng at 2026-11-25 脚本示例工程内连接名
test('示例只承接用户指定的工程内连接名，SQL 与缓存使用同一套界面指引', () => {
  const question = '用刚才的连接怎么读缓存？';
  const history = [{question:'名称填 车间缓存_2',entry:'alarm' as const,projectId:'alarm',basis:[]}];
  const intent = {kind:'concept',quote:question,turns:[1],guide:{module:'calculation',symbol:'redisGet'},
    connection:{role:'alias',name:'车间缓存_2'}};
  const decision = readTurnDecision(intent, question, history, value=>value);
  assert.equal(decision.connection?.name,'车间缓存_2');
  const text = topicGuide(decision.guide!, {connection:{origin:'user',name:decision.connection!.name}}).steps.join('\n');
  assert.match(text, /「数据源管理 → 新建」.*「名称」填 `车间缓存_2`/);
  assert.match(text, /redisGet\("车间缓存_2", key\)/);
  assert.doesNotMatch(text, /\balias\b|PlantCache|已保存的「名称」/);
  for (const bad of [{...intent, turns:[]},{...intent,connection:{role:'alias',name:'MadeUp'}}]) {
    assert.equal(readTurnDecision(bad,question,history,value=>value).connection,undefined);
  }
  assert.match(topicGuide({module:'calculation',symbol:'AsynSQLQuery'}).steps.join('\n'), /脚本第一个参数.*PlantDB/);
  assert.doesNotMatch(topicGuide({module:'calculation',symbol:'Average'}).steps.join('\n'), /PlantDB|连接名/);
  const recent=[{...history[0], guide:decision.guide}];
  const continued={...intent, kind:'script', guide:undefined};
  assert.throws(()=>readTurnDecision(continued,question,recent,v=>v),/修改调用示例/);
  const demo=readTurnDecision({...continued,scriptPurpose:'example'},question,recent,v=>v);
  assert.equal(demo.kind,'concept');
  assert.equal(demo.guide?.symbol,'redisGet');
  assert.equal(demo.connection?.name,'车间缓存_2');
  assert.equal(readTurnDecision({...continued,scriptPurpose:'project'},question,recent,v=>v).kind,'script');
});
// end

test('同轮实际调用保存配置和脚本追问时，主答只交付所问规则，审计保留两次调用', async () => {
  for (const [object, limit] of [
    ['ValveRise', 51],
    ['室温', 32],
  ]) {
    const expected = object + ' 已保存高限 ' + limit;
    const tools = ['prepare_custom_alarm', 'inspect_alarm_rule'];
    const reply = await resolveModelAnswer(
      '[[prepare_custom_alarm]]',
      { prepare_custom_alarm: '请提供阈值', inspect_alarm_rule: expected },
      'test',
      tools,
      true,
      async () => assert.fail('已取得当前规则'),
      undefined,
      { kind: 'alarm-rule', entry: 'alarm' },
    );
    assert.equal(reply.answer, expected);
    assert.deepEqual(reply.source.tools, tools);
    assert.deepEqual(reply.source.basis, ['inspect_alarm_rule']);
    assert.equal(allowsTool('alarm-rule', 'alarm', 'prepare_custom_alarm'), false);
    await assert.rejects(
      resolveModelAnswer(
        '',
        { 'history:inspect_alarm_rule': expected, prepare_custom_alarm: '重写脚本' },
        'test',
        tools,
        true,
        async () => '{}',
        undefined,
        { kind: 'alarm-rule', entry: 'alarm' },
      ),
      /未取得/,
    );
  }
});

test('同一消息分项以原话覆盖，第二项可指代第一项，捏造对象及未覆盖请求不能进入查询', () => {
  const text = '查 BlowerHz 的配置，然后查它最近的值。';
  const parts = [
    { kind: 'collection-point', quote: '查 BlowerHz 的配置', point: 'BlowerHz' },
    { kind: 'point-value', quote: '查它最近的值', fromPart: 1, point: '无关对象' },
  ];
  const result = readTurnDecision({ parts }, text, [], (s) => s);
  assert.equal(result.parts?.[1].fromPart, 1);
  assert.equal(result.parts?.[1].decision.point, undefined);
  assert.throws(() => readTurnDecision({ parts }, text + '再写脚本', [], (s) => s), /覆盖/);
  assert.throws(
    () => readTurnDecision({ parts: [{ ...parts[0], fromPart: 1 }] }, parts[0].quote, [], (s) => s),
    /前项/,
  );
  const history = [
    {
      question: '旧工程',
      entry: 'alarm' as const,
      projectId: 'old',
      basis: [],
      receipt: { kind: 'configuration' as const, projectId: 'old', point: 'ValveRise' },
    },
  ];
  const decision = readTurnDecision(
    { kind: 'alarm-events', quote: '它呢', turns: [1], point: '额外点' },
    '它呢',
    history,
    (s) => s,
  );
  assert.equal(referencedPoint(decision, relevantTurns(decision, history, 'other')), undefined);
});

test('配置、概念、实测和作者工具各自按本轮交付授权', () => {
  for (const kind of [
    'concept',
    'saved-config',
    'runtime',
    'focused',
    'variables',
    'plan-progress',
  ] as const) {
    assert.equal(allowsTool(kind, 'alarm', 'prepare_custom_alarm'), false);
    assert.equal(allowsTool(kind, 'calculation', 'check_script_drafts'), false);
  }
  assert.equal(allowsTool('runtime', 'calculation', 'inspect_calc_config'), false);
  assert.equal(allowsTool('saved-config', 'alarm', 'read_alarm_events'), false);
  assert.equal(allowsTool('script', 'calculation', 'check_script_drafts'), true);
  assert.equal(allowsTool('source-subscription', 'datasource', 'read_source_binding'), false);
});

test('点监视按方案、工程、点和当前有权实例过滤；节点变化时拒绝旧样本', async () => {
  const store = new Store(':memory:');
  installHandoff(store.db);
  const { id } = store.createPlan('account', 'p'),
    ctx = { kind: 'collection' as const, projectId: 'io', object: '', dirty: false };
  let node = 'nodeA',
    visible = true;
  const center = {
    async require() {},
    async runtimeAccess() {
      return visible ? [{ name: 'FanApp', appId: 'app', nodeId: node }] : [];
    },
    async monitorPoint() {
      return { nodeId: node };
    },
  };
  store.db
    .prepare(
      'INSERT INTO handoff_observations(plan,step,signature,at,context,dependencies,receipt) VALUES(?,?,?,?,?,?,?)',
    )
    .run(
      id,
      'monitor',
      'sample',
      '2026-11-01T00:00:00Z',
      JSON.stringify(ctx),
      JSON.stringify([{ ...ctx, runtimeApp: 'app', runtimeNode: 'nodeA' }]),
      JSON.stringify({ project: 'io', point: 'RPM', detail: 'RPM 值 183' }),
    );
  const get = (point: string, permit = true) =>
    monitoredValue(center as any, store, 'ordinary', id, ctx, point, '它呢', async () => permit);
  assert.match((await get('RPM')).text, /最近一次.*183/);
  assert.doesNotMatch((await get('Other')).text, /183/);
  assert.doesNotMatch((await get('RPM', false)).text, /183/);
  node = 'nodeB';
  assert.doesNotMatch((await get('RPM')).text, /183/);
  visible = false;
  assert.match((await get('RPM')).text, /缺少有权读取的数采 App/);
  store.db.close();
});

test('撤回数采工程权限时不向数据源入口披露目标', async () => {
  const store = new Store(':memory:'),
    ctx = { kind: 'datasource' as const, projectId: 'source', dirty: false, object: '' };
  const center = {
    async require() {},
    async allowed() {
      return false;
    },
    async call(_token: string, path: string) {
      if (path === '/projectGroup') return [];
      if (path === '/dataSource/getAllDataSource')
        return [
          { guid: 'source', name: 'visible', type: 'KingIOServer', config: { engineeringId: 'secret-io' } },
        ];
      throw new HttpError(404, '不可读');
    },
  };
  const reply = await sourceStatus(
    center as any,
    store,
    {} as any,
    'ordinary',
    'one',
    'plan',
    ctx,
    true,
    async () => false,
  );
  assert.match(reply.text, /读取权限/);
  assert.doesNotMatch(reply.text, /secret/);
  assert.equal(reply.receipt, undefined);
  store.db.close();
});
test('不同点与不同符号下，明确的条件变假恢复直接交付，滞回和延时仍待核对', async () => {
  const reader = {
    async require() {},
    async call() {
      return [{ Name: 'LevelTest' }];
    },
  };
  const target = { kind: 'alarm' as const, projectId: 'test', object: '', dirty: false };
  const args = customAlarmQuery({ points: ['LevelTest'] });
  const words = ['LevelTest', '为前一项写自定义报警，低于12触发，其他情况恢复正常。'];
  const result = await customAlarmScript(reader as any, 'ordinary', target, args, words);
  assert.match(result.text, /\$Alarm\.LevelTest < 12/);
  for (const extra of ['持续5秒才触发', '超过20才恢复']) {
    const compound = await customAlarmScript(reader as any, 'ordinary', target, args, [
      'LevelTest',
      '为它写自定义报警，低于12触发，' + extra,
    ]);
    assert.notEqual(compound.status, 'draft');
  }
});
// end
