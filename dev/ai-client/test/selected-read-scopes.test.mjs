// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import assert from 'node:assert/strict';
import test from 'node:test';
import {unexpectedSelectedReads as diff} from '../../../devFront/src/ai-client/data-read-diff.js';
const blank='<article>记录</article>';
const context={script:'',setup:`import * as sdk from '@kf/client';
import {queryHistory as trace,queryAlarmHistory as archive} from '@kf/client'
const trendRows = {value:[]}
async function trend(){const result = await trace('alias',0,1);trendRows.value = result.points;return result}
function wrapper(){return trend()}
const sessionData=await trace('alias',0,1)
`};
const mode=['alarmHistory'];
function check(title, expected, setup, template=blank, options={}){
 test(title,()=>{
   const unexpected=diff(options.context||context,options.before||blank,template,setup,options.allowed||mode);
   assert.deepEqual(unexpected.sort(),[...expected].sort());
 });
}
check('局部同名结果不混淆',[],'async function alarm(){const result=await archive(0,1);return result.events}', '<button @click="alarm()">载入</button>');
check('局部同名形参遮蔽顶层历史',[],'function alarm(sessionData){return sessionData};','<button @click="alarm(1)"/>');
check('方法同名形参掩盖 SDK 命名与命名空间导入',[],'function alarm(trace,sdk){return trace()+sdk.queryHistory()}', '<button @click="alarm(()=>1,{})"/>');
check('普通对象属性名',[],'const options={sessionData:3,trend:1}; function alarm(){return options.sessionData+options.trend}', '<button @click="alarm()"/>');
check('同作用域额外真实查询',['history'],'async function alarm(){return [await archive(0,1),await trace("x",0,1)]}','<button @click="alarm()"/>');
check('复用现有模板读取',['history'],'','<p>{{sessionData.points.length}}</p>');
check('复用嵌套帮助函数读取',['history'],'function alarm(){return wrapper()}', '<button @click="alarm()"/>');
check('真实闭包读取和参数默认值',['history'],'const query = () => sessionData; function alarm(){return query()}', '<button @click="alarm()"/>');
check('命名空间静态导入别名直接查史',['history'],'function extra(){return sdk["queryHistory"]("x",0,1)}','<button @click="extra()"/>');
check('computed key 仍真实读取',['history'],'const options={};const x=options[sessionData]','<p>{{x}}</p>');
check('解构改名局部遮蔽',[],'function alarm({data:sessionData}){return sessionData.rows}', '<button @click="alarm({data:{}})"/>');
check('解构继承真实读取',['history'],'const { points: rows }=sessionData','<p>{{rows}}</p>');
check('模板 v-for 限定别名',[], 'const alarms=[{value:1}]','<section><p v-for="(sessionData,i) in alarms" :key="i">{{sessionData.value}}</p></section>');
check('模板 v-for 的源仍读取',['history'],'','<div v-for="sessionData in sessionData.points">{{sessionData}}</div>');
check('循环外同名仍可读取',['history'],'const alarms=[]','<section><p v-for="sessionData in alarms">{{sessionData}}</p><p>{{sessionData.points}}</p></section>');
check('插槽和嵌套解构局部',[],'','<el-table><template #default="{row:sessionData}">{{sessionData.name}}</template></el-table>');
check('箭头函数参数局部',[],'const plain=[]','<div>{{plain.map(sessionData=>sessionData.value)}}</div>');
check('同一选区旧历史允许保留',[],'async function alarm(){const result=await archive(0,1);return result.events}','<p>{{sessionData}}</p><button @click="alarm()"/>',{before:'<p>{{sessionData}}</p>'});
check('默认 legacy 客户端读取直接调用',['liveAlarm'],'const {events: alarms}=model()','<p>{{alarms}}</p>',{context:{script:'',setup:"import {useClientData as model} from './client-data.js'"},allowed:['history']});
check('默认 legacy 名被局部普通参数覆盖',[],'function job(model){const {events: alarms}=model();return alarms}','<p>{{job(()=>({}))}}</p>',{context:{script:'',setup:"import {useClientData as model} from './client-data.js'"},allowed:['history']});
check('真实读取被函数默认参数捕获',['history'],'function alarm(value=sessionData){return value}', '<button @click="alarm()"/>');
check('模板作用域默认值仍引用历史',['history'],'const inputs=[{}]', '<p v-for="({reading=sessionData},i) in inputs">{{reading}}</p>');
check('普通 script 和 setup 两个局部互不污染',[],'async function archiveAlarm(){const result=await hist(0,1);return result.events}', '<button @click="archiveAlarm()"/>',{context:{script:"import {queryHistory} from '@kf/client'; async function trend(){ const result=await queryHistory('a',0,1);return result}",setup:"import {queryAlarmHistory as hist} from '@kf/client'"}});
check('setup 中的局部覆盖普通 script 顶层',[],'', '<p>{{status.value}}</p>',{context:{script:"import {queryHistory} from '@kf/client'; const status=await queryHistory('a',0,1);",setup:"const status = {value:1}"}});
check('模板事件参数遮蔽相同 SDK 读取',[],'','<button @click="((trace)=>trace())(()=>1)"/>');
check('块中暂时遮蔽，离开仍保持历史',['history'],'function alarm(){ {const sessionData={points:[]}; if(sessionData.points.length)return 0} return sessionData.points.length}', '<button @click="alarm()"/>');
check('嵌套函数内局部同名加归档',[],'function alarm(){ async function nested(){const result=await archive(0,1);return result.events}return nested()}', '<button @click="alarm()"/>');
// end
