// modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具
import assert from 'node:assert/strict';
import {mkdtemp, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import test from 'node:test';
import {configuredChat} from '../src/chat.mjs';
import {editCheckpoints} from '../src/edit-checkpoints.mjs';
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';
import {withStudioDialogue} from '../src/studio-dialogue.mjs';
// modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
import {studioSourceReads} from '../src/studio-source-reads.mjs';

test('源码回执复用已读区间，重叠只补缺段，手工改动和主动重读可立即取回正文', () => {
  const path = 'src/views/ledger/HomePage.vue';
  const source = 'a'.repeat(3900) + '最近流水' + 'b'.repeat(3000);
  const reader = studioSourceReads();
  assert.equal(reader.read(path,source,{}).source,source.slice(0,2000));
  const middle = reader.read(path,source,{offset:1500,limit:2000});
  assert.equal(middle.offset,2000);
  assert.equal(middle.source,source.slice(2000,3500));
  const resumed = studioSourceReads(reader.snapshot());
  assert.equal(resumed.read(path,source,{offset:100,limit:300}).source,undefined);
  const matching = resumed.read(path,source,{query:'最近流水',limit:600});
  assert.equal(matching.matchOffset,3900);
  assert.match(matching.source,/最近流水/);
  const updated = source.replace('最近流水','待办事项');
  assert.equal(resumed.read(path,updated,{query:'最近流水'}).found,false);
  assert.equal(resumed.read(path,updated,{offset:0,limit:100}).source,updated.slice(0,100));
  assert.equal(resumed.read(path,source,{offset:100,limit:300,reread:true}).source,source.slice(100,400));
  assert.equal(JSON.stringify(reader.snapshot()).includes('aaaaaa'),false);
});
// end

// modified by jinlong.feng at 2026-12-07 智能客户端短文件读取与进度展示
test('短文件首次搜索一次交付全文，保留命中位置、未命中和显式范围', () => {
  const path = 'src/Test.vue', source = 'x'.repeat(1200) + 'main';
  for (const query of ['main', 'background']) {
    const reader = studioSourceReads();
    const result = reader.read(path, source, {query});
    assert.equal(result.source, source);
    assert.equal(result.nextOffset, null);
    if (query === 'main') assert.equal(result.matchOffset, 1200);
    else assert.equal(result.found, false);
    assert.equal(reader.read(path, source, {}).alreadyRead, true);
  }
  assert.equal(studioSourceReads().read(path, source, {query:'background',limit:100}).source, undefined);
});
// end

const file = 'src/App.vue', secondary = 'src/views/Home.vue';
const project = {name:'账本',template:2,files:{[file]:'<main>首页</main>',[secondary]:'已保存'},bindings:{variables:[]}};
const input = {file,source:project.files[file],message:'为什么没有导航？',selection:'',paths:Object.keys(project.files),
  history:[],workspace:{overrides:{[secondary]:'手工编辑'},outline:[]},
  conversation:{topic:'initial',text:'为什么没有导航？',preview:'当前可见首页'}};

test('追问可直接读取草稿和预览，只有调用写工具时才校验改稿清单',async t => {
  const folder = await mkdtemp(join(tmpdir(),'kf-dialogue-workspace-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const checkpoints = editCheckpoints(folder,['租户','账号','工程']);
  const invalidOutline = {...input,workspace:{...input.workspace,outline:[{file:'src/Missing.vue'}]}};
  const stages = [];
  const result = await generateWorkspaceEdit(async ({stage,dialogue}) => {
    stages.push(stage);
    assert.equal(dialogue.files[secondary],'手工编辑');
    assert.equal(dialogue.input.conversation.preview,'当前可见首页');
    await assert.rejects(async()=>dialogue.edit('改稿',new AbortController().signal),/索引/);
    return {message:'当前预览只有首页。',dialogueReply:true};
  },invalidOutline,project,undefined,undefined,checkpoints);
  assert.deepEqual(stages,['dialogue']);
  assert.deepEqual(result,{message:'当前预览只有首页。',dialogueReply:true});
  assert.equal(project.files[secondary],'已保存');
  assert.notEqual(checkpoints.dialogueDirectory('initial'),editCheckpoints(folder,['租户','另一个账号','工程']).dialogueDirectory('initial'));
  assert.notEqual(checkpoints.dialogueDirectory('initial'),checkpoints.dialogueDirectory('另一个话题'));
  await assert.rejects(generateWorkspaceEdit(()=>assert.fail(),{...input,conversation:{...input.conversation,topic:'../别的工程'}},
    project,undefined,undefined,checkpoints),{status:400});
});

test('接回同一轮复用已完成的回复；同一任务不能被另一个话题或新消息占用',async t => {
  const folder = await mkdtemp(join(tmpdir(),'kf-dialogue-reattach-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const checkpoints = editCheckpoints(folder,['用户','工程']);
  const turn = {...input,workspace:{...input.workspace,taskId:'3'.repeat(32),retainCompleted:true}};
  let calls = 0;
  const model = async () => {calls++;return {message:'当前只有首页。',dialogueReply:true};};
  const post = request => generateWorkspaceEdit(model,request,project,undefined,undefined,checkpoints);
  assert.deepEqual(await post(turn),await post(turn));
  for (const replacement of [{text:'另一条消息'},{topic:'1700000000000-'+'c'.repeat(32)}])
    await assert.rejects(post({...turn,conversation:{...turn.conversation,...replacement}}),{status:409});
  assert.equal(calls,1);
});

// modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
test('改前说明先于写稿，接回正在执行和已落盘的任务时仍取回原句',async t => {
  const folder = await mkdtemp(join(tmpdir(),'kf-dialogue-announcement-'));
  t.after(()=>rm(folder,{recursive:true,force:true}));
  const checkpoints = editCheckpoints(folder,['用户','工程']);
  const workspace = {...input.workspace,retainCompleted:true,taskId:'7'.repeat(32),
    outline:Object.keys(project.files).map(file=>({file,labels:[],uses:[],points:[]}))};
  const turn = {...input,workspace};
  const message = '我会把首页标题改成「我的账本」。';
  const started = Promise.withResolvers(), finish = Promise.withResolvers();
  const stages = [];
  const generate = async request => {
    stages.push(request.stage);
    if (request.stage === 'dialogue') {
      request.dialogue.onDelta('',{activity:'edit-announcement',message});
      return request.dialogue.edit('把首页标题改成我的账本',request.dialogue.signal,message);
    }
    if (request.stage === 'plan') return {intent:'edit',message:'核对标题',tasks:[{
      file:secondary,kind:'patch',instruction:'只替换标题文字',data:'none',points:[]
    }]};
    assert.equal(request.stage,'patch');
    started.resolve();
    await finish.promise;
    return {changes:[{before:'手工编辑',after:'我的账本'}]};
  };
  function attach(events) {
    return generateWorkspaceEdit(generate,turn,project,(_,stage)=>{
      if (stage?.activity === 'edit-announcement') events.push(stage.message);
    },undefined,checkpoints);
  }
  const first = [], following = [], restored = [];
  const original = attach(first);
  await Promise.race([started.promise,original]);
  const live = attach(following);
  finish.resolve();
  for (const reply of await Promise.all([original,live])) assert.equal(reply.editAnnouncement,message);
  assert.equal((await attach(restored)).editAnnouncement,message);
  for (const events of [first,following,restored]) assert.deepEqual(events,[message]);
  assert.deepEqual(stages,['dialogue','plan','patch']);
});
// end

test('原生会话复用、当前草稿与候选区分、同轮重复写工具和新话题隔离', {
  skip:process.platform === 'win32' && '此子进程夹具使用 POSIX 可执行脚本'
},async t => {
  const directory = await mkdtemp(join(tmpdir(),'kf-native-dialogue-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const binary = join(directory,'model.cjs');
  await writeFile(binary,'#!'+process.execPath+'\n'+`
    const fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
    (async () => {
      const config=JSON.parse(fs.readFileSync(path.join(process.env.XDG_CONFIG_HOME,'opencode','opencode.json')));
      const {url,headers}=config.mcp.studio;
      const resumed=process.argv.includes('--session');
      if(resumed) assert.equal(process.argv[process.argv.indexOf('--session')+1],'ses_fixture');
      let raw=''; for await (const chunk of process.stdin) raw+=chunk;
      // modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉
      const {userMessage,defaultPageDesign}=JSON.parse(raw);
      assert.match(defaultPageDesign,/首屏优先展示用户最关心的内容/);
      // end
      assert.equal(resumed,userMessage==='执行');
      async function call(method,params) {
        const res=await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},
          body:JSON.stringify({jsonrpc:'2.0',id:2,method,params})});
        assert.equal(res.status,200);
        return (await res.json()).result;
      }
      async function tool(name,args={}) {
        const result=await call('tools/call',{name,arguments:args});
        assert.ok(!result.isError,result.content[0].text);
        return JSON.parse(result.content[0].text);
      }
      // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
      assert.deepEqual((await call('tools/list')).tools.map(t=>t.name),['ask_user','read_project','inspect_preview','edit_draft']);
      // end
      assert.equal(config.permission['*'],'deny');
      // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
      const home={file:'src/views/Home.vue'};
      const first=await tool('read_project',home);
      if (resumed) {
        assert.equal(first.alreadyRead,true);
        assert.equal(first.source,undefined);
      } else assert.equal(first.source,'未保存');
      const duplicate=await tool('read_project',home);
      assert.equal(duplicate.alreadyRead,true);
      assert.equal((await tool('read_project',{...home,query:'保存',reread:true})).source,'未保存');
      // end
      assert.equal((await tool('inspect_preview')).snapshot,'当前可见首页');
      if(resumed) {
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
        // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
        await tool('read_project',{file:'src/App.vue',summary:'我会在首页底部加入页面导航。'});
        const invalid = await call('tools/call',{name:'edit_draft',arguments:{goal:'新增导航'}});
        // end
        assert.ok(invalid.isError);
        const args={goal:'新增导航',summary:'我会接上页面切换。'};
        await Promise.all([tool('edit_draft',args),tool('edit_draft',args)]);
        // end
        assert.equal((await tool('read_project',{view:'candidate',file:'src/App.vue'})).source,'候选');
        // modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
        assert.equal((await tool('read_project',{file:'src/App.vue'})).alreadyRead,true);
        assert.equal((await tool('read_project',{file:'src/App.vue',reread:true})).source,'<main>首页</main>');
        assert.equal((await tool('edit_draft',{...args,goal:'再提交另一项修改'})).additionalEditAccepted,false);
        // end
      }
      console.log(JSON.stringify({type:'text',sessionID:'ses_fixture',part:{text:userMessage}}));
    })().catch(e=>{console.error(e);process.exitCode=1});
  `,{mode:0o700});
  const generate = configuredChat({KF_AI_ENABLE_CHAT:'true',KF_MODEL_ID:'fixture',KF_MODEL_BASE_URL:'http://localhost',KF_OPENCODE_BINARY:binary});
  const checkpoints = editCheckpoints(directory,['用户','工程']);
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
  let writes = 0;
  const events = [];
  // end
  function turn(text,topic='initial') {
    return withStudioDialogue(generate,{...input,readOverrides:{[secondary]:'未保存'},conversation:{...input.conversation,topic,text,questionPanel:true}},
      // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
      project,project.files,checkpoints,(_,stage)=>{
        if (stage.activity === 'edit-announcement') events.push(stage.message);
      },undefined,async goal => {
        assert.deepEqual(events,['我会在首页底部加入页面导航。']);
      // end
        assert.equal(goal,'新增导航'); writes++;
        return {file,source:'候选',message:'已生成候选'};
      });
  }
  assert.deepEqual(await turn('追问'),{message:'追问',dialogueReply:true});
  assert.equal(writes,0);
  assert.equal(await readFile(join(checkpoints.dialogueDirectory('initial'),'session'),'utf8'),'ses_fixture');
  // modified by jinlong.feng at 2026-12-04 智能客户端改稿说明保留在正文
  assert.deepEqual(await turn('执行'),{file,source:'候选',message:'执行',dialogueReply:true,editAnnouncement:'我会在首页底部加入页面导航。'});
  // end
  assert.equal(writes,1);
  assert.deepEqual(await turn('新话题','1700000000000-'+'a'.repeat(32)),{message:'新话题',dialogueReply:true});
  assert.equal(writes,1);
});
// end

// modified by jinlong.feng at 2026-12-04 智能客户端按需读取改稿上下文
test('长改稿先回受理，外层对话结束后仍以同一任务的真实结果或错误交付', {
  skip:process.platform === 'win32' && '夹具使用 POSIX 可执行脚本', timeout:30000
}, async t => {
  const directory = await mkdtemp(join(tmpdir(),'kf-edit-handoff-'));
  t.after(() => rm(directory,{recursive:true,force:true}));
  const binary = join(directory,'tool.cjs');
  await writeFile(binary,'#!'+process.execPath+'\n'+`
    const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
    (async () => {
      const config = JSON.parse(fs.readFileSync(path.join(process.env.XDG_CONFIG_HOME,'opencode','opencode.json')));
      const {url,headers} = config.mcp.studio;
      async function tool(name,args) {
        const reply = await fetch(url,{method:'POST',headers:{...headers,'Content-Type':'application/json'},
          body:JSON.stringify({jsonrpc:'2.0',id:1,method:'tools/call',params:{name,arguments:args}})});
        return JSON.parse((await reply.json()).result.content[0].text);
      }
      const args={summary:'我会调整首页。'};
      assert.equal((await tool('edit_draft',args)).status,'working');
      assert.equal((await tool('edit_draft',args)).status,'working');
      assert.equal((await tool('read_project',{view:'candidate'})).status,'working');
      await tool('inspect_preview',{});
      console.log(JSON.stringify({type:'text',part:{text:'仅受理回执'}}));
    })().catch(error => {console.error(error); process.exitCode=1;});
  `,{mode:0o700});
  const generate = configuredChat({KF_AI_ENABLE_CHAT:'true',KF_MODEL_ID:'fixture',KF_MODEL_BASE_URL:'http://localhost',KF_OPENCODE_BINARY:binary});
  const checkpoints = editCheckpoints(directory,['用户','工程']);
  for (const outcome of ['edit','clarify','failure']) {
    const accepted = Promise.withResolvers(), worker = Promise.withResolvers();
    let writes = 0;
    // modified by jinlong.feng at 2026-12-11 智能客户端会话确认面板
    const topic = '1700000000000-' + String(['edit','clarify','failure'].indexOf(outcome)).repeat(32);
    const explicit = {...input,message:'调整首页配色',conversation:{...input.conversation,topic,text:'调整首页配色'}};
    // end
    const turn = withStudioDialogue(generate,explicit,project,project.files,checkpoints,(_,event) => {
      if (event.operation === 'preview') accepted.resolve();
    },undefined,goal => {assert.equal(goal,explicit.message);writes++;return worker.promise;});
    await Promise.race([accepted.promise,turn]);
    assert.equal(writes,1);
    if (outcome === 'failure') {
      worker.reject(Error('实际写稿失败'));
      await assert.rejects(turn,/实际写稿失败/);
    } else if (outcome === 'clarify') {
      worker.resolve({message:'需要选择账本',clarification:{kind:'choice'}});
      assert.equal((await turn).message,'需要选择账本');
    } else {
      const edited = {file, source:'<main>新首页</main>', message:'调整了首页配色'};
      worker.resolve(edited);
      assert.deepEqual(await turn,{...edited,editAnnouncement:'我会调整首页。'});
    }
  }
});
// end
