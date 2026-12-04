// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
'use strict';

// Accept one projection over a table or view. Rebuild the query from identifiers
// including read-only joins and aggregates, and bind every value with the target driver's parameter API.
class QueryInputError extends Error {}

function prepareSelect(driver, sql, params, databaseName) {
  if (typeof sql !== 'string' || sql.length > 12000 || !Array.isArray(params) || params.length > 128 ||
      params.some(value => value !== null && !(typeof value === 'string' && value.length <= 8000) &&
        typeof value !== 'boolean' && !Number.isFinite(value))) throw new QueryInputError('SQL 或绑定参数无效。');
  const token = /\s+|[\p{L}_][\p{L}\p{N}_]*|<>|!=|<=|>=|[?*,.()=<>;]/guy;
  const words = [];
  let offset = 0;
  while (offset < sql.length) {
    const match = token.exec(sql);
    if (!match) throw new QueryInputError('请使用单条 SELECT，并通过 ? 传入条件值。');
    if (match[0].trim()) words.push(match[0]);
    offset = token.lastIndex;
  }
  let index = 0;
  let bound = 0;
  const peek = () => words[index]?.toUpperCase();
  const take = word => peek() === word && Boolean(++index);
  function requireWord(word) {
    if (!take(word)) throw new QueryInputError('查询需要 ' + word + '。');
  }
  function name() {
    const value = words[index++];
    if (!value || !/^[\p{L}_][\p{L}\p{N}_]{0,127}$/u.test(value)) throw new QueryInputError('查询字段或表名无效。');
    if (driver === 'mysql') return '`' + value + '`';
    if (driver === 'sqlserver') return '[' + value + ']';
    const folded = driver === 'postgresql' ? value.toLowerCase() : driver === 'oracle' || driver === 'dm' ? value.toUpperCase() : value;
    return '"' + folded + '"';
  }
  function qualified() {
    const first = name();
    return take('.') ? first + '.' + name() : first;
  }
  const aggregates = new Set(['COUNT','AVG','SUM','MIN','MAX']);
  function expression() {
    const aggregate = peek();
    if (!(aggregates.has(aggregate) && words[index+1] === '(')) return qualified();
    index += 2;
    const field = aggregate === 'COUNT' && take('*') ? '*' : qualified();
    requireWord(')');
    return aggregate+'('+field+')';
  }
  function table() {
    const qualifier = words[index];
    const id = qualified();
    if (driver === 'mysql' && id.includes('.') && qualifier !== databaseName)
      throw new QueryInputError('请使用本数据源配置的数据库。');
    return take('AS') ? id + (driver === 'oracle' ? ' ' : ' AS ') + name() : id;
  }
  requireWord('SELECT');
  const distinct = take('DISTINCT') ? 'DISTINCT ' : '';
  const fields = [];
  if (take('*')) fields.push('*');
  else do {
    const field = expression();
    fields.push(take('AS') ? field + ' AS ' + name() : field);
  } while (take(','));
  requireWord('FROM');
  let statement = 'SELECT ' + distinct + (driver === 'sqlserver' ? 'TOP (2001) ' : '') +
    fields.join(', ') + ' FROM ' + table();
  for (let joins = 0; ['JOIN','INNER','LEFT'].includes(peek()); joins++) {
    if (joins >= 3) throw new QueryInputError('每次查询最多连接四张表。');
    let kind = ' INNER JOIN ';
    if (take('LEFT')) kind = ' LEFT JOIN ';
    else take('INNER');
    requireWord('JOIN');
    const related = table();
    requireWord('ON');
    const left = qualified();
    requireWord('=');
    statement += kind + related + ' ON ' + left + ' = ' + qualified();
  }
  if (take('WHERE')) {
    const conditions = [];
    do {
      const field = qualified();
      if (take('IS')) {
        const negative = take('NOT');
        requireWord('NULL');
        conditions.push(field + (negative ? ' IS NOT NULL' : ' IS NULL'));
      } else {
        const op = words[index++]?.toUpperCase();
        if (!['=', '<>', '!=', '<', '>', '<=', '>=', 'LIKE'].includes(op)) throw new QueryInputError('不支持此比较。');
        requireWord('?');
        const marker = driver === 'mysql' ? '?' : driver === 'postgresql' ? '$' + (bound + 1) : driver === 'sqlserver' ? '@p' + bound : ':' + (bound + 1);
        conditions.push(field + ' ' + op + ' ' + marker);
        bound++;
      }
    } while (take('AND'));
    statement += ' WHERE ' + conditions.join(' AND ');
  }
  if (take('GROUP')) {
    requireWord('BY');
    const group = [];
    do { group.push(qualified()); } while (take(','));
    statement += ' GROUP BY ' + group.join(', ');
  }
  if (take('ORDER')) {
    requireWord('BY');
    const order = [];
    do {
      const field = qualified();
      order.push(field + (take('DESC') ? ' DESC' : take('ASC') ? ' ASC' : ''));
    } while (take(','));
    statement += ' ORDER BY ' + order.join(', ');
  }
  take(';');
  if (index !== words.length || params.length !== bound) throw new QueryInputError('查询语法或绑定参数数量不匹配。');
  if (driver === 'mysql' || driver === 'postgresql') statement += ' LIMIT 2001';
  if (driver === 'dm' || driver === 'oracle') statement += ' FETCH FIRST 2001 ROWS ONLY';
  return statement;
}

async function readTable(connection, sql, params) {
  const driver = {DatasourceMysql:'mysql',DatasourceSQLServer:'sqlserver',DatasourceDM:'dm',DatasourcePG:'postgresql',DatasourceOracle:'oracle'}[connection?.constructor.name];
  if (!driver || !connection.getConnStatus?.()) throw new QueryInputError('查询需要已连接的 MySQL、PostgreSQL、Oracle、SQL Server 或达梦数据源。');
  const statement = prepareSelect(driver,sql,params,connection.connectionInfo?.dbName);
  const pool = connection.connectionHandle;
  let rows, columns;
  if (driver === 'mysql') {
    const [records, fields] = await pool.promise().execute(statement,params);
    rows = records;
    columns = fields.map(field => field.name);
  } else if (driver === 'postgresql') {
    const result = await pool.query(statement,params);
    columns = result.fields.map(field=>field.name);
    rows = result.rows;
  } else if (driver === 'sqlserver') {
    const request = pool.request();
    params.forEach((value,index) => request.input('p'+index,value));
    const result = await request.query(statement);
    columns = Object.keys(result.recordset.columns);
    rows = Array.from(result.recordset);
  } else {
    const client = await pool.getConnection();
    try {
      const result = await client.execute(statement,params);
      columns = result.metaData.map(field => field.name);
      rows = result.rows.map(row => Array.isArray(row) ? Object.fromEntries(columns.map((key,i)=>[key,row[i]])) : row);
    } finally {
      if (driver === 'oracle') await client.close();
      else await client.release();
    }
  }
  if (rows.length > 2000) throw new QueryInputError('结果超过 2000 行，请缩小查询范围。');
  if (new Set(columns).size !== columns.length) throw new QueryInputError('结果列名重复，请使用 AS 指定不同列名。');
  return {columns,rows};
}

// Each change targets a single row. A failed or multi-row change rolls back.
function rowChangeSpec(driver,{action,table,values={},where={}}) {
  const name = value=>{
    if (typeof value !== 'string' || !/^[\p{L}_][\p{L}\p{N}_]{0,127}$/u.test(value)) throw new QueryInputError('表或字段名称无效。');
    return driver === 'mysql' ? '`'+value+'`' : driver === 'sqlserver' ? '['+value+']' :
      '"'+(driver === 'postgresql' ? value.toLowerCase() : value.toUpperCase())+'"';
  };
  const fields = object=>{
    if (!object || Object.getPrototypeOf(object) !== Object.prototype || Object.keys(object).length>32)
      throw new QueryInputError('字段或条件需要普通对象，最多 32 项。');
    return Object.entries(object).map(([field,value])=>{
      if (!(value === null || typeof value === 'boolean' || Number.isFinite(value) || typeof value === 'string' && value.length<=8000))
        throw new QueryInputError('字段值必须为文本、布尔值、数字或空值。');
      return [name(field),value];
    });
  };
  const entries = fields(values), match = fields(where), params=[];
  const bind = value=>{
    params.push(value);
    return driver === 'mysql' ? '?' : driver === 'postgresql' ? '$'+params.length :
      driver === 'sqlserver' ? '@p'+(params.length-1) : ':'+params.length;
  };
  const target=name(table);
  if (action === 'insert' && entries.length && !match.length)
    return {sql:'INSERT INTO '+target+' ('+entries.map(([key])=>key).join(', ')+') VALUES ('+entries.map(([,value])=>bind(value)).join(', ')+')',params};
  if (!(action === 'update' && entries.length || action === 'delete' && !entries.length) || !match.length)
    throw new QueryInputError('更新或删除必须指定匹配条件。');
  const prefix = action === 'delete' ? 'DELETE FROM '+target : 'UPDATE '+target+' SET '+
    entries.map(([key,value])=>key+' = '+bind(value)).join(', ');
  const clause=match.map(([key,value])=>value === null ? key+' IS NULL' : key+' = '+bind(value)).join(' AND ');
  return {sql:prefix+' WHERE '+clause,params};
}

async function changeRow(connection,args) {
  const driver={DatasourceMysql:'mysql',DatasourceSQLServer:'sqlserver',DatasourceDM:'dm',DatasourcePG:'postgresql',DatasourceOracle:'oracle'}[connection?.constructor.name];
  if (!driver || !connection.getConnStatus?.()) throw new QueryInputError('关系数据库尚未连接。');
  const {sql,params}=rowChangeSpec(driver,args);
  const pool=connection.connectionHandle;
  let commit, rollback, release, execute;
  if (driver === 'sqlserver') {
    const tx=pool.transaction();
    await tx.begin();
    commit=()=>tx.commit(); rollback=()=>tx.rollback();
    execute=async()=>{
      const request=tx.request();
      params.forEach((value,index)=>request.input('p'+index,value));
      const reply=await request.query(sql);
      return reply.rowsAffected.length === 1 ? reply.rowsAffected[0] : NaN;
    };
  } else {
    const pg=driver === 'postgresql', mysql=driver === 'mysql';
    const handle=pg ? await pool.connect() : mysql ? await pool.promise().getConnection() : await pool.getConnection();
    release=()=>driver === 'oracle' ? handle.close() : handle.release();
    try {
      if (pg) await handle.query('BEGIN');
      else if (mysql) await handle.beginTransaction();
      else if (driver==='dm' && typeof handle.commit!=='function') throw new QueryInputError('当前达梦驱动未提供显式事务。');
    } catch(error) {await release();throw error;}
    commit=()=>pg ? handle.query('COMMIT') : handle.commit();
    rollback=()=>pg ? handle.query('ROLLBACK') : handle.rollback();
    execute=async()=>{
      if (pg) return (await handle.query(sql,params)).rowCount;
      if (mysql) return (await handle.execute(sql,params))[0].affectedRows;
      return (await handle.execute(sql,params,{autoCommit:false})).rowsAffected;
    };
  }
  try {
    const affected=await execute();
    if (affected!==1) throw new QueryInputError('匹配行数不等于一，已取消本次修改。');
    try { await commit(); } catch { throw new QueryInputError('事务提交回执缺失，请先回读记录。'); }
    return {affectedRows:affected};
  } catch (error) {
    try {await rollback();} catch {throw new QueryInputError('事务结果无法确认，请先回读记录。');}
    throw error;
  } finally {if (release) await release();}
}

const redisReadArgs = {GET:[1,1],MGET:[1,64],HGET:[2,2],HMGET:[2,65],TTL:[1,1],EXISTS:[1,64],TYPE:[1,1]};
async function readDocument(connection, operation, args) {
  if (!connection?.getConStatus?.()) throw new QueryInputError('非关系数据库尚未连接。');
  if (operation === 'redis') {
    const bounds = Object.hasOwn(redisReadArgs,args.command) && redisReadArgs[args.command];
    if (connection.constructor.name !== 'DatasourceIORedis' || !bounds || !Array.isArray(args.keys) ||
        args.keys.length < bounds[0] || args.keys.length > bounds[1] ||
        args.keys.some(k=>typeof k !== 'string' || !k || k.length>1024)) throw new QueryInputError('Redis 只读命令或参数无效。');
    return connection.connectionHandle.call(args.command,...args.keys);
  }
  const identifier = value=>typeof value === 'string' && /^[\p{L}_][\p{L}\p{N}_]{0,127}$/u.test(value);
  if (operation !== 'mongo' || typeof connection.connectionHandle?.db !== 'function' || !connection.connectionInfo?.dbName ||
      !identifier(args.collection) || !args.filter || Array.isArray(args.filter) || typeof args.filter !== 'object' ||
      !Number.isInteger(args.limit) || args.limit < 1 || args.limit > 500 || Object.keys(args.filter).length > 32)
    throw new QueryInputError('MongoDB 查询集合、筛选条件或行数无效。');
  const filter = Object.create(null);
  for (const [field,value] of Object.entries(args.filter)) {
    if (!identifier(field) || ['constructor','__proto__','prototype'].includes(field) ||
        !(value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)))
      throw new QueryInputError('MongoDB 筛选需要字段和标量值。');
    filter[field] = value;
  }
  return connection.connectionHandle.db(connection.connectionInfo.dbName).collection(args.collection)
    .find(filter,{maxTimeMS:8000}).limit(args.limit).toArray();
}
async function changeDocument(connection, operation, args) {
  if (!connection?.getConStatus?.() || !args || typeof args!=='object') throw new QueryInputError('数据库未连接或缺少参数。');
  if (operation==='redis') {
    const parameters={SET:2,HSET:3,DEL:1,HDEL:2};
    if (connection.constructor.name!=='DatasourceIORedis' || !Object.hasOwn(parameters,args.command) ||
        !Array.isArray(args.arguments) || args.arguments.length!==parameters[args.command] ||
        args.arguments.some(value=>typeof value!=='string' || value.length>8192) || !args.arguments[0])
      throw new QueryInputError('Redis 单键修改仅支持 SET、HSET、DEL 和 HDEL 及其规定参数。');
    return {reply:await connection.connectionHandle.call(args.command,...args.arguments)};
  }
  const field=name=>typeof name==='string' && /^[\p{L}_][\p{L}\p{N}_]{0,127}$/u.test(name) && !['constructor','__proto__','prototype'].includes(name);
  if (operation!=='mongo' || !connection.connectionInfo?.dbName || typeof connection.connectionHandle?.db !== 'function' ||
      !field(args.collection) || !['insert','update','delete'].includes(args.action) ||
      !(typeof args.id==='string' && args.id.length>0 && args.id.length<=256 || Number.isFinite(args.id)))
    throw new QueryInputError('请指定 MongoDB 集合和一个有效的文档主键。');
  let id=args.id;
  if (args.objectId===true) {
    if (typeof id!=='string' || !/^[a-f0-9]{24}$/i.test(id)) throw new QueryInputError('ObjectId 无效。');
    const bson=require('mongodb');
    id=new (bson.ObjectId || bson.ObjectID)(id);
  }
  const values=args.values ?? {};
  if (!values || Object.getPrototypeOf(values)!==Object.prototype || Object.keys(values).length>64 ||
      Object.entries(values).some(([name,value])=>name==='_id' || !field(name) ||
        !(value===null || Number.isFinite(value) || typeof value==='boolean' || typeof value==='string' && value.length<=8192)) ||
      (args.action==='delete' ? Object.keys(values).length!==0 : Object.keys(values).length===0))
    throw new QueryInputError('文档字段仅接受标量，主键在单独参数中传入。');
  const collection=connection.connectionHandle.db(connection.connectionInfo.dbName).collection(args.collection);
  let result;
  if (args.action==='insert') result=await collection.insertOne({...values,_id:id});
  else if (args.action==='update') result=await collection.updateOne({_id:id},{$set:values},{upsert:false});
  else result=await collection.deleteOne({_id:id});
  if (result.acknowledged===false || result.result?.ok===0) throw new QueryInputError('未获得文档操作回执，请先回读。');
  const count=args.action==='insert' ? result.insertedCount ?? (result.insertedId!=null ? 1 : undefined) :
    args.action==='update' ? result.matchedCount : result.deletedCount;
  if (count!==1) throw new QueryInputError('文档不存在或未获得单文档操作回执。');
  return {matched:count};
}

class RequestError extends Error {
  constructor(status,message) { super(message); this.status = status; }
}

async function authorizeSourceRead(token, appName, port, sourceName, call, mode='read') {
  if (!token) throw new RequestError(401,'请登录 KF。');
  if (!appName || !Number.isInteger(port) || !sourceName) throw new RequestError(503,'数据源实例配置不完整。');
  const inventory = await call('/opscenter/api/v1/opsResourceData');
  const matches = (inventory.appResource || []).filter(app=>app.appName === appName && Number(app.projectType) === 3 &&
    Number(app.httpPort ?? app.port) === port && app.canOperate === true);
  if (matches.length !== 1) throw new RequestError(403,'无权使用此数据源实例。');
  const {projectId} = matches[0];
  const [projects,definitions] = await Promise.all([
    call('/api/project/permissions',{projects:[{projectId,projectType:3}]}),call('/api/dataSource/getAllDataSource'),
  ]);
  const permission = projects.items?.find(row=>row.projectId === projectId && Number(row.projectType) === 3 && row.hasProjectPermission === true);
  if (!permission || !Array.isArray(definitions) || !definitions.some(row=>row.guid === projectId && row.name === sourceName) ||
      mode === 'write' && permission.reason !== 'CREATOR') throw new RequestError(403,'当前账号无权操作此工程来源。');
}

let connection;
async function checkRequest(request, mode='read') {
  const token = /^Bearer ([^\s,]+)$/i.exec(request.get('authorization') || '')?.[1];
  if (!token) throw new RequestError(401,'请登录 KF。');
  const host = global.externalConfig?.kingGateWay?.host ?? global.externalConfig?.kingGateway?.host;
  if (!host) throw new RequestError(503,'数据源未配置 KF 网关。');
  const base = new URL(host);
  if (base.username || base.password || !['http:','https:'].includes(base.protocol)) throw new RequestError(503,'KF 网关配置无效。');
  if (!connection || connection.origin !== base.origin) {
    const {gatewayReader} = await import('./gateway-reader.mjs');
    const {resolve} = require('node:path');
    const {existsSync} = require('node:fs');
    const native = resolve(__dirname,'../..');
    const sibling = resolve(native,'../../kingaiclient/exe');
    connection = {origin:base.origin,read:gatewayReader(existsSync(resolve(native,'config/gateway-tls.json')) ? native : sibling,base)};
  }
  const call = async (path,body)=>{
    const response = await connection.read(new URL(path,base),token,body);
    if (!response.ok) throw new RequestError(response.status === 401 ? 401 : response.status === 403 ? 403 : 503,'KF 无法核对来源访问权限。');
    const reply = await response.json();
    if (reply.errorCode !== 0 || !reply.data) throw new RequestError(403,'KF 未授予来源访问权限。');
    return reply.data;
  };
  return authorizeSourceRead(token,global.externalConfig.APPName,request.socket.localPort,request.kdb_dataSourceName,call,mode);
}

function failureResponse(response,error) {
  // SQL and driver errors may contain connection details and user-supplied column values.
  const known = error instanceof RequestError || error instanceof QueryInputError;
  const status = error instanceof RequestError ? error.status : error instanceof QueryInputError ? 400 : 502;
  return response.status(status).json({errorCode:-1,message:known ? error.message : '数据源查询失败，请核对连接状态及表字段。'});
}
module.exports = {prepareSelect,readTable,readDocument,rowChangeSpec,changeRow,changeDocument,authorizeSourceRead,checkRequest,failureResponse};
// end
