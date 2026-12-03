// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as wait} from 'node:timers/promises';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const {readDocument,changeDocument}=require('../connector/public-read-table.cjs');

test('真实 Redis 单键增改删、缺键及哈希字段', {skip:!process.env.KF_TEST_REDIS_BIN},async t=>{
  const root=await mkdtemp(join(tmpdir(),'kf-redis-'));
  const socket=join(root,'redis.sock');
  const server=spawn(process.env.KF_TEST_REDIS_BIN,['--port','0','--unixsocket',socket,'--unixsocketperm','700','--dir',root,'--save','','--appendonly','no'],{stdio:'ignore'});
  const exit=once(server,'exit');
  t.after(async()=>{if(server.exitCode===null){server.kill('SIGTERM');await exit;}await rm(root,{recursive:true,force:true});});
  const Redis=createRequire(new URL('../../../KingFusion3.6_Node/package.json',import.meta.url))('ioredis');
  const client=new Redis({path:socket,lazyConnect:true,retryStrategy:n=>n<10?30:null});
  client.on('error',()=>{});
  t.after(()=>client.disconnect());
  await wait(80);await client.connect();
  class DatasourceIORedis {getConStatus(){return true} connectionHandle=client}
  const connection=new DatasourceIORedis();
  const write=(command,args)=>changeDocument(connection,'redis',{command,arguments:args});
  const read=(command,keys)=>readDocument(connection,'redis',{command,keys});
  assert.deepEqual(await write('SET',['pump','0']),{reply:'OK'});
  assert.deepEqual(await read('MGET',['pump','missing']),['0',null]);
  await write('HSET',['info','status','offline']);
  assert.equal(await read('HGET',['info','status']),'offline');
  await write('HDEL',['info','status']);
  assert.deepEqual(await write('DEL',['pump']),{reply:1});
  assert.equal(await read('GET',['pump']),null);
  await assert.rejects(write('DEL',['a','b']));
});

test('MongoDB 使用当前实例登记的数据库与唯一文档主键',async()=>{
  const docs=new Map();
  const collection={
    insertOne:async row=>{docs.set(row._id,{...row});return {acknowledged:true,insertedId:row._id}},
    updateOne:async({_id},{$set},opts)=>{assert.equal(opts.upsert,false);if(!docs.has(_id))return {matchedCount:0};Object.assign(docs.get(_id),$set);return {matchedCount:1}},
    deleteOne:async({_id})=>({deletedCount:Number(docs.delete(_id))}),
  };
  const conn={getConStatus:()=>true,connectionInfo:{dbName:'unit'},connectionHandle:{db(name){
    assert.equal(name,'unit');return {collection(key){assert.equal(key,'records');return collection;}};
  }}};
  const change=(action,values={},id='T-01')=>changeDocument(conn,'mongo',{action,id,values,collection:'records'});
  await change('insert',{value:0});await change('update',{value:null});
  assert.equal(docs.get('T-01').value,null);
  await assert.rejects(change('update',{value:1},'T-02'));
  await assert.rejects(change('update',{_id:'T-02'}));
  await change('delete');assert.equal(docs.size,0);
});
// end
