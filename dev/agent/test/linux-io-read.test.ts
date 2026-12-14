// modified by jinlong.feng at 2026-12-13 旧工程运行链路复验
import assert from 'node:assert/strict';
import {existsSync, readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const tag = 'private_tag';
const input = {
  dataChannel:'KingIOServerLinux', name:'test', restful_ip:'private.host', restful_port:2020,
};
const packet = {code:7, message:'success', data:[{tagName:tag, tagValue:0, quality:192, timeStamp:884}]};
const reset = {code:'ECONNRESET', message:'socket closed by private.host for private_tag'};
type Reply = (error: unknown, response?: {statusCode:number}, body?: unknown) => void;

function fixture(host:string) {
  const path = 'KingFusion3.6_' + host + '/kingexedb/kingdbconnector/exe/lib/daos/dao_uads_ioserver.js';
  const local = new URL('../../../' + path, import.meta.url);
  const source = existsSync(local) ? local : new URL('../../../kf-reference/' + path, import.meta.url);
  const calls: {options:any, reply:Reply, aborted:boolean}[] = [];
  const otherCalls:string[] = [];
  const results: {error:unknown, points:unknown}[] = [];
  const logs:string[] = [];
  let now = 0;
  const timers = new Set<{at:number, trigger:()=>void}>();
  function advance(ms:number) {
    const end = now + ms;
    while (timers.size) {
      const timer = [...timers].sort((a,b)=>a.at-b.at)[0];
      if (timer.at > end) break;
      timers.delete(timer);
      now = timer.at;
      timer.trigger();
    }
    now = end;
  }
  const dependencies: Record<string,unknown> = {
    'perf_hooks': {performance:{now:()=>now}},
    '../../config/config_app.json': {timeout:10},
    '../../core/enums': {common:{}},
    '../../core/utils': {kdb_util:{
      getNowDTStrMill: ()=>'now',
      httpPostAsync(url:string, _token:string, _data:unknown, reply:Reply) {
        otherCalls.push(url);
        reply(reset);
      },
    }},
    request(options:unknown, reply:Reply) {
      const call = {options, reply, aborted:false};
      calls.push(call);
      return {abort() {call.aborted = true;}};
    },
  };
  const module = {exports:{} as any};
  runInNewContext(readFileSync(source,'utf8'), {
    require:(name:string)=>dependencies[name] ?? {},
    module, global:{uadsToken:{test:'private-token'}},
    logger:{log:(_level:string, message:string)=>logs.push(message)},
    setTimeout(trigger:()=>void, ms:number) {
      const timer = {trigger, at:now + ms};
      timers.add(timer);
      return timer;
    },
    clearTimeout:(timer:any)=>timers.delete(timer),
  });
  const done = (error:unknown, points:unknown) => results.push({error,points});
  const read = (info=input) => module.exports.getRealDataRestful({curDataSourceInfo:info}, null, [tag], done);
  const write = () => module.exports.modifyTagsRestful({curDataSourceInfo:input}, null, [{N:tag,V:1}], done);
  return {read, write, advance, calls, results, logs, otherCalls};
}

for (const host of ['Center','Node']) {
  test(host + ' Linux 数采监听中断后仅补读一次，保留新返回的零值、质量和源时间', () => {
    const {read,advance,calls,results,logs} = fixture(host);
    read();
    advance(2000);
    calls[0].reply(reset);
    advance(249);
    assert.equal(calls.length,1);
    advance(1);
    assert.equal(calls.length,2);
    assert.equal(calls[1].options.timeout,500);
    assert.match(calls[1].options.url,/\/api\/v1\/realtimeVarInfo$/);
    assert.equal(calls[1].options.body.objs[0].N,tag);
    assert.equal(calls[1].options.headers.token,'private-token');
    calls[1].reply(null,{statusCode:200},packet);
    advance(5000);
    assert.deepEqual(JSON.parse(JSON.stringify(results)),[
      {error:null,points:[{N:tag,V:0,T:884,Q:192}]},
    ]);
    assert.match(logs.join(' '),/ECONNRESET.*recovered/);
    assert.doesNotMatch(logs.join(' '),/private|2020/);
  });

  test(host + ' 拒绝连接仅补读一次，连续失败和超时都不会沿用数据或重复回调', () => {
    const {read,advance,calls,results,logs} = fixture(host);
    read();
    calls[0].reply({code:'ECONNREFUSED'});
    advance(250);
    calls[1].reply(reset,undefined,packet);
    advance(4000);
    assert.equal(calls.length,2);
    assert.match(String(results[0].error),/ECONNRESET/);
    assert.equal(JSON.stringify(results[0].points),'[]');
    read();
    advance(2100);
    calls[2].reply(reset);
    advance(650);
    assert.equal(calls.length,4);
    assert.ok(calls[3].aborted);
    calls[3].reply(null,{statusCode:200},packet);
    assert.equal(results.length,2);
    assert.match(String(results[1].error),/ETIMEDOUT/);
    assert.doesNotMatch(logs.join(' '),/private|2020/);
  });

  test(host + ' 预算不足、权限、业务响应和其他传输异常均不补读', () => {
    for (const [elapsed, error, status, payload] of [
      [2500, reset, undefined, undefined],
      [1, null, 403, packet],
      [1, null, 200, {code:-1, message:'denied'}],
      [1, null, 200, {...packet,code:-1}],
      [1, null, 200, {...packet,errorCode:403}],
      [1, {code:'ENOTFOUND'}, undefined, undefined],
      [1, reset, 401, undefined],
    ] as const) {
      const {read,advance,calls,results} = fixture(host);
      read();
      advance(elapsed);
      calls[0].reply(error,status ? {statusCode:status} : undefined,payload);
      advance(5000);
      assert.equal(calls.length,1);
      assert.equal(results.length,1);
      assert.ok(results[0].error);
      assert.equal(JSON.stringify(results[0].points),'[]');
    }
  });

  test(host + ' 原有 Windows 读与 Linux 写继续走原通道且不重复发起', () => {
    const {read,write,advance,calls,otherCalls,results} = fixture(host);
    read({...input,dataChannel:'KingIOServerWindows3.8'});
    write();
    advance(5000);
    assert.equal(calls.length,0);
    assert.equal(otherCalls.length,2);
    assert.match(otherCalls[0],/\/batchrealvalue$/);
    assert.match(otherCalls[1],/\/realvariables$/);
    assert.equal(results.length,2);
    assert.ok(results.every(result=>result.error));
  });
}
// end
