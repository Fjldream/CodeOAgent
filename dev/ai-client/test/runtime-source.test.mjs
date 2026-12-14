// modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {generatedSource} from '../src/runtime-source.mjs';
import {createStore} from '../src/project-store.mjs';
import {isDefaultLoginPage,loginPagePath,loginPageSource} from '../src/login-page.mjs';
import {editLoginAppearance} from '../src/login-appearance-edit.mjs';
import {generateWorkspaceEdit} from '../src/workspace-edit.mjs';

const heading = 'modified by jinlong.feng at 2026-12-14 修复主按钮文字对比度';
const mark = '/* '+heading+' */';
const html = text=>'<!-- '+heading+' -->\n'+text+'\n<!-- end -->';
const file = 'src/App.vue';

test('新建业务工程、旧模板和独立登录页均无作者标记',t=>{
  const directory=mkdtempSync(join(tmpdir(),'kf-runtime-source-'));
  t.after(()=>rmSync(directory,{recursive:true,force:true}));
  const store=createStore(directory);
  for (const version of [1,2]) {
    const id='sample'+version;
    store.create('tenant',id,'测试工程',version===2 ? {schema:2,pressure:null,alarm:null} : {
      pressure:{source:'water',tag:'p',alias:'p',unit:'kPa',label:'压力'},
      alarm:{tag:'a',tagId:'a',serverId:'1',alias:'a'}
    },'default','user',version);
    const {files}=store.read('tenant',id);
    const index=readFileSync(join(store.open('tenant',id).draftPath,'index.html'),'utf8');
    for (const source of [...Object.values(files),index])
      assert.doesNotMatch(source,/modified by jinlong\.feng|<!-- end -->|\/\/ end\b|\/\* end \*\//);
    if (version===2) assert.equal(files[loginPagePath],loginPageSource());
  }
});

test('默认登录页兼容已保存的旧模板，改稿保留认证说明',async()=>{
  const source=loginPageSource();
  const old='<!-- modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页 -->\n'+source+'<!-- end -->\n';
  assert.ok(isDefaultLoginPage(source) && isDefaultLoginPage(old));
  assert.ok(!isDefaultLoginPage(old.replace('KingFusion','园区')));
  const changed=source.replace('KingFusion','园区');
  const project={name:'园区',template:2,files:{[file]:'<template><main>园区</main></template>'}};
  const result=await editLoginAppearance(async()=>({message:'改名称',source:html(changed)}),
    {message:'改品牌名称',source,file:loginPagePath,paths:[file]},project);
  assert.equal(result.source,changed);
  assert.match(changed,/保留一个 KfLoginForm/);
});

test('只去除新增签名和对应结束标记，保留业务注释、旧标记、字符串和原换行',()=>{
  const css='.btn {color:#fff;}';
  const script='const label = "'+mark+'";';
  const template='<template><a>写邮件</a><!-- 业务说明 --></template>';
  const source='<script setup>\n'+script+'\n</script>\n'+template+'\n<style scoped>\n'+css+'\n</style>';
  const generated=html(source.replace(script,'// '+heading+'\n'+script+'\n// end')
    .replace(css,mark+'\n'+css+'\n/* end */').replace('<a>写邮件</a>','<!-- '+heading+' --><a>写邮件</a><!-- end -->'));
  assert.equal(generatedSource(file,generated),source);
  assert.equal(generatedSource(file,generated,generated),generated);
  assert.equal(generatedSource('theme.css',mark+'\r\n'+css+'\r\n/* end */\r\n'),css+'\r\n');
  assert.equal(generatedSource('theme.css',mark+'\n'+css),css);
  assert.equal(generatedSource('user.js','const example = \x60\n'+mark+'\n\x60;'), 'const example = \x60\n'+mark+'\n\x60;');
  assert.equal(generatedSource('theme.css','.x:after{content:"'+mark+'"}'),'.x:after{content:"'+mark+'"}');
  assert.equal(generatedSource('main.js','// end\n// '+heading+'\n'+script),'// end\n'+script);
  assert.equal(generatedSource(file,html('<a>写邮件</a>'),'',true),'<a>写邮件</a>');
});

test('按原文定位后再处理新注释，其他行和旧工程标记保持原样',async()=>{
  const source='<!-- modified by jinlong.feng at 2026-12-01 旧模板 -->\n<template><button>写邮件</button></template>\n<style>\nbutton{color:black}\n</style>\n<!-- end -->';
  const project={template:2,name:'按钮',files:{[file]:source},bindings:{variables:[]}};
  const input={file,source,paths:[file],history:[],message:'将文字改为白色',
    workspace:{outline:[{file,labels:[],uses:[],points:[]}],overrides:{}}};
  const stages=[];
  const edit=await generateWorkspaceEdit(async req=>{
    stages.push(req.stage);
    if (req.stage==='plan') return {intent:'edit',message:'修复文字',tasks:[{file,kind:'patch',data:'none',instruction:input.message}]};
    return {changes:[{before:'button{color:black}',after:mark+'\nbutton{color:white}\n/* end */'}]};
  },input,project);
  assert.deepEqual(stages,['plan','patch']);
  assert.equal(edit.updated[file],source.replace('color:black','color:white'));
  assert.equal(project.files[file],source);
});
// end
