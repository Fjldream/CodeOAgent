// modified by jinlong.feng at 2026-12-02 智能客户端原生工程与运行接入
import {createHash,randomBytes} from 'node:crypto';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {ClientError} from '../src/project-store.mjs';

const denied = () => new ClientError(403,'当前 KF 运行用户没有此页面的访问权限。');
const loginRequired = () => new ClientError(401,'请重新登录该 KF 运行实例。');
const invoke = (service,method,...args) => new Promise((resolve,reject)=>{
  Promise.resolve(service[method](...args,(error,value)=>error ? reject(error) : resolve(value))).catch(reject);
});
const principal = req => ({clientIp:req.socket.remoteAddress,userAgent:String(req.headers['user-agent'] || '').slice(0,1024)});

// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
export async function initializeIdentity(instance, root, renewCredential) {
// end
  const native = join(root,'kingexedb','kingclient','exe');
  const require = createRequire(join(native,'index.js'));
  global.__DIR = native;
  global.commonDir = join(root,'common');
  global.projectInfo = instance.project;
  global.projectBasePath = instance.directory;
  global.externalConfig = instance.config;
  global.tenantId = instance.tenant;
  global.externalConfigPath = join(instance.directory,'externalconfig.json');
  global.KingOS = process.platform === 'win32' ? 'win64' : 'linux_'+process.arch;
  const commonOptions = require(join(root,'config/common.json'));
  global.language = commonOptions.language;
  global.kp_sqlCrypty = commonOptions.sqlCrypty;
  global.logger = require(join(root,'common/log-utils')).getInstance();
  global.logger.init(join(instance.appRoot,'logs'),{level:'info'});
  const nativeOptions = require('./config/config_server.json');
  const cache = require('./core/cache');
  const credentials = instance.config.redis;
  const redis = credentials && new URL('redis://'+credentials.host);
  cache.init(nativeOptions.cacheType,redis && {host:redis.hostname,port:redis.port,pwd:credentials.pwd});
  const checker = require(join(root,'common/authorization-utils'));
  await checker.init(require('./core/enums').common.enum_ProductId.CLIENT,global.externalConfigPath);
  require('./lib/services/authorizationMng').getInstance().authorizationChecker = checker;
  const {LiveHeart} = require(join(root,'common/heartbeat-utils'));
  new LiveHeart({host:'http://'+instance.config.opsProxy.host,APPName:instance.config.APPName,interval:1000},checker).init();

  // Native userMng.login performs credential verification, demo limits, and seat accounting.
  // Its init() also clears every pre-existing kprun:* address in Redis. Initialize only
  // the new process' OAuth client and RSA key, leaving other running instances' seats intact.
  const OAuth = require(join(root,'common/oauth-utils-exedb'));
  const oauth = new OAuth({host:instance.config.kingGateWay.host});
  const users = require('./lib/services/userMng').getInstance();
  const cryptico = require('./core/utils/cryptico');
  cryptico.Init();
  users.oauthClient = oauth;
  users.rsaKey = cryptico.generateRSAKey(randomBytes(40).toString('hex'),1024);
  const seats = require('./lib/services/userMng/userLoginAddressCache').getInstance();
  const roles = require('./lib/services/projectMng/projectRole');
  roles.projectRoleList.set(instance.projectId,instance.policy);
  const permissions = require('./lib/services/projectMng');
  const loginAudit = require('./lib/services/sqliteMng').getInstance();
  const sqlite = require('sqlite3').verbose();
  const audit = await new Promise((resolve,reject)=>{
    const db = new sqlite.Database(join(instance.appRoot,'runtime-login.db'),error=>error ? reject(error) : resolve(db));
  });
  await new Promise((resolve,reject)=>audit.run('CREATE TABLE IF NOT EXISTS login_record (session TEXT PRIMARY KEY, user_id TEXT, login_ip TEXT, login_time TEXT, logoff_time TEXT)',error=>error ? reject(error) : resolve()));
  const fingerprint = value => createHash('sha256').update(value).digest('hex');
  loginAudit.recordLogin = (row,done)=>audit.run('INSERT OR REPLACE INTO login_record(session,user_id,login_ip,login_time) VALUES(?,?,?,?)',
    [fingerprint(row.token_name),row.userId,row.login_ip,row.login_time],done);
  loginAudit.recordLoginOff = (row,done)=>audit.run('UPDATE login_record SET logoff_time=? WHERE session=?',
    [row.logoff_time,fingerprint(row.token_name)],done);
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
  const history = (userId,limit)=>new Promise((resolve,reject)=>audit.all(
    'SELECT login_time AS loginTime, logoff_time AS logoutTime FROM login_record WHERE user_id=? ORDER BY rowid DESC LIMIT ?',
    [String(userId),limit],(error,rows)=>error ? reject(error) : resolve(rows)));
  const appHistory=(actor,limit)=>{
    if (!['01','02'].includes(actor?.userType)) throw new ClientError(403,'查询整个 App 的登录记录需要管理员权限。');
    return new Promise((resolve,reject)=>audit.all(
      'SELECT user_id AS userId, login_time AS loginTime, logoff_time AS logoutTime FROM login_record ORDER BY rowid DESC LIMIT ?',
      [limit],(error,rows)=>error ? reject(error) : resolve(rows)));
  };
  const onlineCount = async token=>{
    const reply = await invoke(users,'getClientNumOnline',token);
    if (reply?.errorCode !== 0 || reply.data?.status !== true || !Number.isSafeInteger(reply.data.clientNum))
      throw new ClientError(403,'KF 未允许读取在线数量。');
    return reply.data.clientNum;
  };
  const directory = (actor,kind)=>readIdentityDirectory(actor,kind,operation=>invoke(users,operation,actor.token));
  const manageDirectory = (actor,query)=>manageIdentityDirectory(actor,query,directory,(method,options)=>invoke(users,method,options,actor.token));
  const credential = (actor,input)=>accountCredential(actor,input,directory,(method,params)=>invoke(users,method,params,actor.token));
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
  // The native login audit row is keyed by the original credential, even after rotation.
  const finishAudit = (auditKey) => new Promise((resolve,reject)=>audit.run(
    "UPDATE login_record SET logoff_time=datetime('now','localtime') WHERE session=?",
    [auditKey],error=>error ? reject(error) : resolve()));
  return {credential,appHistory,manageDirectory,directory,onlineCount,...runtimeSessions(instance,{oauth,users,seats,checker,permissions,
    renewCredential,finishAudit,browserCrypto:join(native,'public/javascripts/ThirdParty/cryptico-master')}),history};
// end
// end
}

// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
export async function readIdentityDirectory(actor,kind,read) {
  if (!['01','02'].includes(actor?.userType)) throw new ClientError(403,'读取 KF 管理目录需要管理员权限。');
  const definitions = new Map([
    ['users',['getUserList','userId','userName']],['groups',['getGroupList','groupId','groupName']],
    ['roles',['getRoleList','roleId','roleName']],
  ]);
  const spec=definitions.get(kind);
  if (!spec) throw new ClientError(400,'未知的管理目录。');
  const [method,id,name]=spec;
  const reply=await read(method);
  if (reply?.errorCode!==0) throw new ClientError(403,'KF 拒绝当前账号读取此目录。');
  if (!Array.isArray(reply.data)) throw new ClientError(502,'KF 目录回包格式无效。');
  return reply.data.map(item=>{
    if (item==null || !['number','string'].includes(typeof item[id]) || typeof item[name]!=='string')
      throw new ClientError(502,'KF 目录条目缺少标识或名称。');
    return {id:String(item[id]),name:item[name]};
  });
}
// end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
export async function manageIdentityDirectory(actor,query,directory,submit) {
  if (!['01','02'].includes(actor?.userType)) throw new ClientError(403,'管理 KF 用户和组需要管理员权限。');
  const args=query.args || {};
  const {kind,action,id,name,expectedName,description,parentId,apply=false}=args;
  const group=kind==='groups';
  if (!(group ? ['create','update','delete'].includes(action) : kind==='users' && ['update','delete'].includes(action)))
    throw new ClientError(400,'不支持此目录操作。');
  const label=value=>typeof value==='string' && value.trim() && value.length<=128 && !/[\u0000-\u001f]/.test(value);
  if (description!==undefined && (typeof description!=='string' || description.length>512) ||
      name!==undefined && !label(name) || action==='create' && (!label(name) || id!==undefined) ||
      action==='update' && name===undefined && description===undefined && parentId===undefined ||
      action==='delete' && (name!==undefined || description!==undefined || parentId!==undefined) || !group && (parentId!==undefined || name!==undefined))
    throw new ClientError(400,'请核对目录修改字段。');
  const rows=await directory(actor,kind);
  if (action!=='create' && (!label(expectedName) || !rows.some(row=>row.id===String(id) && row.name===expectedName)))
    throw new ClientError(409,'目录对象已变化，请重新读取当前对象。');
  if (parentId!==undefined && String(parentId)!=='-1' && (String(id)===String(parentId) || !rows.some(row=>row.id===String(parentId))))
    throw new ClientError(409,'目标父组无效，请重新选择。');
  if (!apply) return {simulated:true,kind,action};
  if (apply!==true || query.confirmed!==true) throw new ClientError(403,'目录变更需要本次明确确认。');
  const method=group ? {create:'createGroup',update:'changeGroup',delete:'deleteGroup'}[action] : action==='delete' ? 'deleteUser' : 'changeUser';
  const body=group ? {
    ...(action!=='create' && {groupId:id}), ...(name!==undefined && {groupName:name}),
    ...(parentId!==undefined || action==='create' ? {parentGroupId:parentId ?? -1} : {}),
  } : {userId:id};
  if (description!==undefined) body.description=description;
  const reply=await submit(method,body);
  if (reply?.errorCode!==0) throw new ClientError(403,'KF 未确认目录变更，请重新读取核对。');
  return {simulated:false,kind,action,accepted:true};
}
// end
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
export async function accountCredential(actor,input,directory,send) {
  const {action,phase,name,id,groupId=-1}=input || {};
  if (!['password','create','reset'].includes(action) || !['check','apply'].includes(phase))
    throw new ClientError(400,'无效的账号操作。');
  if (action!=='password' && !['01','02'].includes(actor.userType)) throw new ClientError(403,'需要 KF 管理员权限。');
  let target=actor.userName;
  if (action!=='password') {
    if (typeof name!=='string' || !name.trim() || name.length>128 || /[\x00-\x1f]/.test(name)) throw new ClientError(400,'请指定有效账号名。');
    const rows=await directory(actor,'users');
    if (action==='create') {
      if (rows.some(row=>row.name===name)) throw new ClientError(409,'该账号已存在。');
      if (String(groupId)!=='-1' && !(await directory(actor,'groups')).some(row=>row.id===String(groupId)))
        throw new ClientError(409,'目标用户组不存在。');
    } else if (!rows.some(row=>row.id===String(id) && row.name===name)) throw new ClientError(409,'目标账号已变化，请重新选择。');
    target=name;
  }
  if (phase==='check') return {target,action};
  if (input.confirmed!==true) throw new ClientError(403,'账号操作需要在运行宿主中确认。');
  const valid=value=>typeof value==='string' && value.length>0 && value.length<=512 && /^[A-Za-z0-9+/]+={0,2}$/.test(value) &&
    Buffer.from(value,'base64').toString('base64')===value;
  let method,params;
  if (action==='password') {
    if (!valid(input.previous) || !valid(input.next) || input.previous===input.next)
      throw new ClientError(400,'请核对当前密码和新密码。');
    method='changePassword'; params={userId:actor.userId,oldPassword:input.previous,newPassword:input.next};
  } else if (action==='create') {
    if (!valid(input.next)) throw new ClientError(400,'新账号需要初始密码。');
    method='createUser';params={userName:name,nickName:name,password:input.next,description:'',groupId,userType:'03',
      extendField:{},isMultiLogin:false,isSSO:false,roles:'[]',passwordValidTime:'0'};
  } else {method='resetPassword';params={userId:id};}
  const reply=await send(method,params);
  if (reply?.errorCode!==0) throw new ClientError(400,'KF 未确认账号操作，请核对当前密码、账号策略和执行权限。');
  if (action==='reset') {
    if (typeof reply.data?.password!=='string' || !reply.data.password) throw new ClientError(502,'未取得 KF 重置回执，请先核对账号状态。');
    return {completed:true,temporaryPassword:reply.data.password};
  }
  return {completed:true};
}
// end
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
export function runtimeSessions(instance,{oauth,users,seats,checker,permissions,browserCrypto,renewCredential,finishAudit}) {
  function renewAt(credential) {
    const lifetime = Number(credential.expires_in);
    return Date.now() + Math.min(1800000, lifetime > 0 ? lifetime * 800 : 1800000);
  }
  async function currentToken(session) {
    if (renewCredential && session.refreshToken && Date.now() >= session.renewAt) {
      session.renewing ??= Promise.resolve().then(async () => {
        const fresh = await renewCredential(session.token,session.refreshToken);
        const user = await userFor(fresh.access_token);
        if (user.userId !== session.userId) throw denied();
        session.token = fresh.access_token;
        session.refreshToken = fresh.refresh_token || session.refreshToken;
        session.renewAt = renewAt(fresh);
      }).finally(()=>{session.renewing = undefined;});
      await session.renewing;
    }
    return session.token;
  }
// end
  const sessions = new Map();
  // Earlier KF versions expose address-specific logout without epochs or a mutation queue.
  // Serialize seat-changing requests on this instance so an older logout cannot evict a new login.
  let seatChanges = Promise.resolve();
  const changeSeat = action => {
    const pending = seatChanges.then(action);
    seatChanges = pending.catch(()=>{});
    return pending;
  };
  function sessionKey(req) {
    return /^Bearer ([a-f0-9]{64})$/.exec(req.headers.authorization || '')?.[1];
  }
  async function userFor(token) {
    const reply = await oauth.getUserInfoByToken(token);
    const user = reply?.data;
    if (reply?.errorCode !== 0 || !user?.userId) throw loginRequired();
    return user;
  }
  async function permit(user, location) {
    if (String(user.tenantId) !== instance.tenant && !(user.userType === '01' && user.tenantId === '11111111-1111-1111-1111-111111111111')) throw denied();
    if (!checker.requestPermission || (checker.demoMode && user.userName !== 'admin001')) throw new ClientError(403,'KF 客户端运行许可当前不可用。');
    if (!seats.loginInfoIsExist(location.clientIp,location.userAgent,await seats.getUserLoginAddress(user.userId))) throw loginRequired();
    // These are the same fields that oauth-utils-exedb places in the native request session.
    const result = await invoke(permissions,'authResource',{kp_projectGUID:instance.projectId,userInfo:{userType:user.userType,userID:user.userId}});
    if (result !== 'admin' && !(Array.isArray(result) && result.includes(instance.projectId+'v'))) throw denied();
  }
  async function releaseSession(key,session) {
    if (sessions.get(key) !== session) return;
    sessions.delete(key);
    clearTimeout(session.timer);
    const {userId,clientIp,userAgent,epoch} = session;
    const stillOpen = () => [...sessions.values()].some(other=>other.userId === userId && other.clientIp === clientIp && other.userAgent === userAgent);
    if (typeof seats.deleteClosedLoginAddress === 'function') {
      await seats.deleteClosedLoginAddress(userId,clientIp,userAgent,epoch,stillOpen);
    } else if (!stillOpen()) {
      await seats.delUserLoginAddress(userId,clientIp,userAgent);
    }
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
    if (finishAudit) await finishAudit(session.auditKey);
    else await invoke(users,'logoff',{token:session.token}).catch(()=>{});
// end
  }
  function touch(key,session) {
    clearTimeout(session.timer);
    session.timer = setTimeout(()=>changeSeat(()=>releaseSession(key,session)).catch(()=>{}),180000);
    session.timer.unref();
  }
  return {
    browserCrypto,
    publicKey:()=>invoke(users,'getPublicKey'),
    login:(req,body)=>changeSeat(async()=>{
      if (typeof body.username !== 'string' || !body.username.trim() || body.username.length > 128 ||
          typeof body.password !== 'string' || !body.password.length || body.password.length > 6144) throw new ClientError(400,'KF 登录参数无效。');
      if (sessions.size >= 2048) throw new ClientError(503,'当前运行会话已满。');
      const location = principal(req);
      let credential;
      try { credential = JSON.parse(await invoke(users,'login',{username:body.username.trim(),password:body.password,...location,city:''})); }
      catch { throw new ClientError(401,'KF 运行登录未通过，请核对账号、密码和运行许可。'); }
      if (!credential.access_token) throw loginRequired();
      const user = await userFor(credential.access_token);
      const key = randomBytes(32).toString('hex');
      const epoch = seats.ensureLoginAddressEpoch?.(user.userId,location.clientIp,location.userAgent);
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
      const session = {...location,token:credential.access_token,userId:user.userId,epoch,
        refreshToken:credential.refresh_token,renewAt:renewAt(credential),
        auditKey:createHash('sha256').update(credential.access_token+'_'+body.username.trim()).digest('hex')};
// end
      sessions.set(key,session);
      try {
        if (credential.passwordValidTime > 0 && credential.expiredTime >= credential.passwordValidTime) throw new ClientError(403,'KF 密码已过期，请更新密码后重新登录。');
        await permit(user,location);
        touch(key,session);
        return {token:key,appId:instance.appId};
      } catch (error) {
        await releaseSession(key,session);
        throw error;
      }
    }),
    async authorize(req) {
      const key = sessionKey(req), session = sessions.get(key), location = principal(req);
      if (!session || session.clientIp !== location.clientIp || session.userAgent !== location.userAgent) throw loginRequired();
// modified by jinlong.feng at 2026-12-11 节点更新与运行会话恢复
      const user = await userFor(await currentToken(session));
// end
      if (user.userId !== session.userId) throw denied();
      await permit(user,location);
      if (sessions.get(key) !== session) throw loginRequired();
      touch(key,session);
// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
      return {token:session.token,userId:user.userId,userName:user.userName || '',userType:user.userType};
// end
    },
    async logout(req) {
      const key = sessionKey(req), session = sessions.get(key);
      if (session) await changeSeat(()=>releaseSession(key,session));
      return {ok:true};
    },
  };
}
// end
