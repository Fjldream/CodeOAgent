// modified by jinlong.feng at 2026-12-13 智能客户端独立评测与上线判断
import assert from 'node:assert/strict';
import {createInterface} from 'node:readline';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {start} from './service.mjs';
import {modelFor} from './simulator.mjs';

const [native,assistant,runtime] = process.argv.slice(2).map(value=>resolve(value));
const {alarmAccess} = await import(pathToFileURL(join(native,'alarm-source.mjs')));
let service,generate;
const reply = data => process.stdout.write(JSON.stringify(data)+'\n');
const active = new Set();
async function act(command,...args) {
  if (command==='open') {
    const [entry,item,project] = args;
    assert.ok(!service);
    assert.ok(['native','assistant'].includes(entry));
    generate=modelFor(item);
    if (/^F[0-9]{2}$/.test(item.id)) {
      const {faultyModel}=await import('./faults.mjs');
      generate=faultyModel(item,generate);
    }
    service=await start({entry,native,assistant,runtime,project,generate});
    if (item.kind==='alarm') {
      // Additional role and source checks use the installed KF policy independently of the UI.
      const source={projectId:project.projectId,appId:item.id,liveAlarm:{ref:'test-'+item.id,driver:'ks'}};
      const policy={runtimeUsers:['viewer','operator'],setpointAccess:{operators:['operator'],
        alarmSource:{appId:item.id,projectId:project.projectId,...source.liveAlarm}}};
      return {viewer:alarmAccess(policy,'viewer',source).allowed,operator:alarmAccess(policy,'operator',source).allowed,
        other:alarmAccess(policy,'operator',{...source,appId:item.id+'-other'}).allowed};
    }
    return {};
  }
  if (command==='close') {
    await service?.close();
    service=undefined;
    return generate?.calls || [];
  }
  assert.equal(command,'request');
  assert.ok(service);
  return service.request(...args);
}
reply({ready:true});
try {
  for await (const line of createInterface({input:process.stdin})) {
    const {id,command,args}=JSON.parse(line);
    const work=act(command,...args).then(result=>reply({id,result}),
      error=>reply({id,error:String(error.stack || error).slice(0,900)}));
    active.add(work);
    work.finally(()=>active.delete(work));
  }
} finally {
  await Promise.allSettled(active);
  await service?.close();
}
// end
