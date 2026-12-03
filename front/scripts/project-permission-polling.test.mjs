// modified by jinlong.feng at 2026-11-09 运维中心权限改造
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {getPollableAppIds,getVisibleApps} from '../src/utils/projectPermissionUtils.js';

test('status/performance polling includes every visible application independently of operation grants',()=>{
  assert.deepEqual(getPollableAppIds([
    {appId:'denied',canOperate:false}, {appId:'pending'}, {appId:'granted',canOperate:true},
    {appId:'granted',canOperate:true}, {appId:'',canOperate:true}
  ]),['denied','pending','granted']);
  assert.deepEqual(getPollableAppIds(undefined),[]);
});

async function runPolling(apps, refreshedApps=apps, refreshCode=0, userType='02') {
  const calls=[],timers=[],mounted=[];
  const store={currentNodeId:'n',nodeResourceData:[{nodeId:'n',apps}],setNodeResourceData(){},setBalancerResourceData(){},updateAppListStatus(){}};
  const module={exports:{}};
  const source=readFileSync(new URL('../src/composables/useOpsResource.js',import.meta.url),'utf8')
    .replace(/^import .*;\s*$/gm,'').replace(/export const /g,'const ');
  vm.runInNewContext(source+'\nmodule.exports=useUpdateOpsResourcStatus;',{
    module,getPollableAppIds,getVisibleApps,useOpsResourceStore:()=>store,
    useMainLeftMenus:()=>({addNodeInfo(){}}),useUserStore:()=>({permissions:{userType},refreshProjectAvailability(){}}),
    opsResourceData:async()=>({code:refreshCode,data:{appResource:refreshedApps}}),
    getPerformance:async body=>{calls.push({kind:'performance',ids:[...body.appIds]});return {code:0,data:[]};},
    getDisplayAppListStatus:async body=>{calls.push({kind:'status',ids:[...body.appIds]});return {code:0,data:[]};},
    ref:value=>({value}),onMounted:fn=>mounted.push(fn),onUnmounted(){},AbortController,
    setTimeout:fn=>timers.push(fn),clearTimeout(){}
  });
  module.exports();mounted.forEach(fn=>fn());await timers.shift()();
  return {calls,timers};
}

test('administrator polls every visible application independently of operation grants',async()=>{
  const result=await runPolling([{appId:'denied',canOperate:false},{appId:'notLoaded'}]);
  assert.deepEqual(result.calls,[{kind:'performance',ids:['denied','notLoaded']},{kind:'status',ids:['denied','notLoaded']}]);assert.equal(result.timers.length,1);
});

test('mixed and revoked operation grants do not prevent status/performance polling',async()=>{
  const result=await runPolling([{appId:'a',canOperate:true},{appId:'b',canOperate:false}]);
  assert.deepEqual(result.calls,[{kind:'performance',ids:['a','b']},{kind:'status',ids:['a','b']}]);
  const revoked=await runPolling([{appId:'a',canOperate:true}],[{appId:'a',canOperate:false}]);
  assert.deepEqual(revoked.calls,[{kind:'performance',ids:['a']},{kind:'status',ids:['a']}]);
});

test('failed resource refresh never falls back to previously granted IDs',async()=>{
  const result=await runPolling([{appId:'a',canOperate:true}],[],503);
  assert.deepEqual(result.calls,[]);assert.equal(result.timers.length,1);
});
// end

// modified by jinlong.feng at 2026-11-09 运维中心权限改造
test('ordinary view contains granted applications only; managers retain all applications',()=>{
 const apps=[{appId:'own',canOperate:true},{appId:'shared',canOperate:true},{appId:'denied',canOperate:false},{appId:'pending'}];
 assert.deepEqual(getVisibleApps(apps,'03').map(a=>a.appId),['own','shared']);
 for(const type of ['02','05'])assert.equal(getVisibleApps(apps,type),apps);
 assert.deepEqual(getVisibleApps(apps,undefined),[]);
 assert.deepEqual(getVisibleApps(undefined,'03'),[]);
 assert.equal(apps.length,4);
});
test('ordinary polling excludes hidden apps and follows revoked and newly granted permissions',async()=>{
 const apps=[{appId:'a',canOperate:true},{appId:'b',canOperate:false}];
 const initial=await runPolling(apps,apps,0,'03');
 assert.deepEqual(initial.calls,[{kind:'performance',ids:['a']},{kind:'status',ids:['a']}]);
 const changed=await runPolling(apps,[{appId:'a',canOperate:false},{appId:'b',canOperate:true}],0,'03');
 assert.deepEqual(changed.calls,[{kind:'performance',ids:['b']},{kind:'status',ids:['b']}]);
 const none=await runPolling(apps,[{appId:'a',canOperate:false},{appId:'b',canOperate:false}],0,'03');
 assert.deepEqual(none.calls,[]);assert.equal(none.timers.length,1);
});
// end
