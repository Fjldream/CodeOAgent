// modified by jinlong.feng at 2026-11-09 运维中心权限改造
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
function store(request) {
 const source=readFileSync(new URL('../src/stores/userStore.js',import.meta.url),'utf8').replace(/^import .*;\s*$/gm,'').replace('export const useUserStore','const useUserStore');
 const module={exports:{}};
 vm.runInNewContext(source+'\nmodule.exports = useUserStore;', {module,defineStore:(name,setup)=>setup(),ref:value=>({value}),computed:get=>({get value(){return get();}}),sessionStorage:{},axiosRequest:{get:request}});
 return module.exports;
}
test('ordinary account gets no privileged capabilities and only authorized published projects enable add',async()=>{
 const user=store(async url=>url.endsWith('/permissions')?{code:0,data:{userType:'03',canOperateAllProjects:false}}:{code:0,data:{projectResource:[{projectList:[{canOperate:false},{canOperate:true}]}]}});
 user.setLoginInfo({access_token:'a',userId:7});await user.setRoles();
 assert.equal(user.canAddProject.value,true);assert.equal(user.canManageSystemConfig.value,false);assert.equal(user.canManageRedundancy.value,false);assert.equal(user.canDeleteNode.value,false);
 user.reset();assert.equal(user.canAddProject.value,false);assert.equal(user.permissions.value,null);
});
test('missing grants leave add disabled and unavailable capabilities fail closed',async()=>{
 const user=store(async url=>url.endsWith('/permissions')?{code:0,data:{userType:'03'}}:{code:0,data:{projectResource:[{projectList:[{canOperate:false}]}]}});
 user.setLoginInfo({access_token:'a'});await user.setRoles();assert.equal(user.canAddProject.value,false);
 const failed=store(async()=>({code:503}));failed.setLoginInfo({access_token:'a'});await assert.rejects(()=>failed.setRoles());assert.equal(failed.isRouteAdded.value,false);
});
test('late capability response cannot grant permissions to a newly signed-in account',async()=>{
 let resolve;const user=store(()=>new Promise(done=>{resolve=done;}));
 user.setLoginInfo({access_token:'old'});const pending=user.setRoles();
 user.setLoginInfo({access_token:'new'});resolve({code:0,data:{canOperateAllProjects:true,canManageSystemConfig:true}});
 await assert.rejects(()=>pending);assert.equal(user.permissions.value,null);assert.equal(user.canManageSystemConfig.value,false);
});
// end
