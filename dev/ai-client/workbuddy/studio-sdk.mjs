// modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入
import {createRequire} from 'node:module';
import {dirname,join} from 'node:path';
import {lstat,readFile,readdir,readlink,realpath} from 'node:fs/promises';
import {setTimeout as delay} from 'node:timers/promises';
import {hash} from '../src/run-store.mjs';

const fixed = {
  'lib/index.js':'8dd189847fae061393359c3da25936c9c40e559ac5be28d246c1885f1d940c2a',
  'lib/query.js':'f557e5a5d69d5fde60b92ede99a40aadf8c590344f5de77c878357a56d548b22',
  'lib/transport/process-transport.js':'757a2d4120c51a060a57ffdb140f6ff7261318053925b3232e25f2d3ba6ecd60',
  'cli/dist/codebuddy-headless.js':'80be834c98ef7f813bc37de0502622aad5438b725b55b20609f7b0657c60d018',
};
const requireCheck = ok => { if (!ok) throw Error('failed'); };
const live = child => child && child.exitCode == null && child.signalCode == null;

// The CLI's admission endpoint is local to the new process. Checking the
// namespace's TCP table alone could mistake an unrelated service for it.
async function loopback(child,signal) {
  requireCheck(Number.isSafeInteger(child?.pid) && child.pid > 0);
  const root = '/proc/'+child.pid;
  for (let step=0;step<30 && live(child);step++) {
    signal.throwIfAborted();
    const ids = new Set();
    for (const fd of await readdir(join(root,'fd'))) {
      try {
        const file = await readlink(join(root,'fd',fd));
        const match = /^socket:\[(\d+)\]$/.exec(file);
        if (match) ids.add(match[1]);
      } catch (error) { if (error.code !== 'ENOENT') throw error; }
    }
    const text = await readFile(join(root,'net/tcp'),'utf8');
    const listeners = text.trim().split('\n').map(line => line.trim().split(/\s+/))
      .filter(row => row[3] === '0A' && ids.has(row[9]));
    if (listeners.length) return listeners.every(row => /^0100007F:[0-9A-F]{4}$/.test(row[1]));
    await delay(100,undefined,{signal});
  }
  return false;
}

async function secureFile(path) {
  requireCheck(await realpath(path) === path);
  for (let item = path;item !== '/';item = dirname(item)) {
    const info = await lstat(item);
    requireCheck(info.uid === 0 && !(info.mode & 0o022) && (item === path ? info.isFile() : info.isDirectory()));
  }
}

// Keep the worker's existing SDK location and personal configuration. The
// CLI never inherits arbitrary service variables or child-process permission.
export function studioLaunch({home,alias,cwd,temp,root}) {
  const roots = [join(cwd,'src'),temp];
  for (const prefix of new Set([home,alias]))
    for (const name of ['.codebuddy','.workbuddy','.config','.cache','.local'])
      roots.push(join(prefix,name));
  const readOnly = [cwd,dirname(dirname(root)),process.execPath,'/etc/machine-id','/var/lib/dbus/machine-id'];
  const env = Object.fromEntries(Object.keys(process.env).map(key => [key,undefined]));
  return {
    pathToCodebuddyCode:join(root,'cli/dist/codebuddy-headless.js'),
    executable:process.execPath,
    executableArgs:['--no-addons','--no-global-search-paths','--openssl-config=/dev/null','--permission',
      ...readOnly.map(path => '--allow-fs-read='+path),
      ...roots.flatMap(path => ['--allow-fs-read='+path,'--allow-fs-write='+path])],
    env:{...env,HOME:alias,PATH:dirname(process.execPath),TMPDIR:temp,LANG:'C.UTF-8',
      XDG_CONFIG_HOME:join(alias,'.config'),XDG_CACHE_HOME:join(alias,'.cache'),
      XDG_DATA_HOME:join(alias,'.local/share'),XDG_STATE_HOME:join(alias,'.local/state')},
  };
}

// The pinned SDK starts connecting in the Query constructor. Its return()
// sends an interrupt but does not wait for process exit. Retain the real
// child handle and never allow a transport action to start a replacement.
export function createStudioSdk(sdk,launch,ready = loopback) {
  const {tool,createSdkMcpServer} = sdk;
  return {tool,createSdkMcpServer,query({prompt,options,lifecycle,maxOutputBytes,abort}) {
    const {signal} = options.abortController;
    signal.throwIfAborted();
    let complete,client,child,ended,closing,stopping = false,bytes = 0;
    let connected = false,identity = false,catalog = false,armed = false,sent = false;
    lifecycle.track(new Promise(resolve => { complete = resolve; }));
    function watch() {
      const current = client.transport.process;
      if (child || !current) return;
      child = current;
      ended = new Promise(resolve => child.once('close',() => resolve(true)));
      const count = chunk => {
        bytes += chunk.length;
        if (bytes > maxOutputBytes && !stopping) {
          abort('limit');
          void close();
        }
      };
      child.stdout.on('data',count);
      child.stderr.on('data',count);
    }
    async function finish() {
      stopping = true;
      if (child) {
        child.stdin?.end();
        for (const signal of [null,'SIGTERM','SIGKILL']) {
          if (signal && live(child)) child.kill(signal);
          if (await Promise.race([ended,delay(1200,false,{ref:false})])) break;
        }
        if (!await Promise.race([ended,Promise.resolve(false)])) return false;
      }
      client?.cleanup();
      return !!client;
    }
    function close() {
      return closing ??= finish().then(ok => complete(ok ? 'closed' : 'cleanup'),() => complete('cleanup'));
    }
    try {
      client = sdk.query({prompt,options:{...options,...launch,env:{...launch.env,...options.env}}});
      const transport = client.transport;
      watch();
      const start = transport.start.bind(transport);
      transport.start = () => {
        requireCheck(!signal.aborted && !stopping && !transport.closed &&
          (!child || (transport.process === child && live(child))));
        start();
        watch();
      };
      const send = transport.sendUserMessage.bind(transport);
      transport.sendUserMessage = (message,...args) => {
        requireCheck(!sent && armed && message === prompt && !stopping && !signal.aborted && live(child));
        sent = true;
        return send(message,...args);
      };
      signal.addEventListener('abort',close,{once:true});
      return {
        async connect() {
          await client.connect();
          requireCheck(await ready(child,signal) === true && live(child));
          connected = true;
        },
        async accountInfo() {
          const account = await client.accountInfo();
          identity = !!account?.userId;
          return account;
        },
        async supportedModels() {
          const models = await client.supportedModels();
          catalog = true;
          return models;
        },
        interrupt:close,return:close,
        async *[Symbol.asyncIterator]() {
          // The adapter binds the actual subject and requested model before
          // it starts iteration. Reconnecting or replaying input is forbidden.
          requireCheck(!armed && connected && identity && catalog && !stopping);
          armed = true;
          try {
            for await (const row of client) yield row;
          } catch (error) {
            const message = String(error?.message ?? '');
            if (/积分不足|余额不足|insufficient|quota|credit.*(limit|exhaust)|402\b/i.test(message)) abort('credits');
            else if (/登录|unauthorized|unauthenticated|401\b/i.test(message)) abort('login');
            throw Error('failed');
          } finally { await close(); }
        },
      };
    } catch {
      void close();
      throw Error('failed');
    }
  }};
}

// Only the explicit service switch installs this factory. No request field
// supplies an SDK, executable, command line, profile or filesystem root.
export async function openStudioSdk({home,cwd,temp}) {
  const alias = process.env.HOME;
  requireCheck(process.platform === 'linux' && process.getuid() > 0 && process.getuid() === process.geteuid() &&
    ['24.12.0','24.19.0'].includes(process.versions.node) && process.umask() === 0o077 &&
    await realpath(alias) === home && await realpath(cwd) === cwd && await realpath(temp) === temp);
  const load = createRequire(import.meta.url);
  const entry = load.resolve('@tencent-ai/agent-sdk');
  const root = dirname(dirname(entry));
  requireCheck(root.endsWith('/node_modules/@tencent-ai/agent-sdk') && entry === join(root,'lib/index.js'));
  await secureFile(process.execPath);
  for (const [name,sha] of Object.entries(fixed)) {
    const path = join(root,name);
    await secureFile(path);
    requireCheck(hash(await readFile(path)) === sha);
  }
  // modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话
  // Use the pinned SDK's own Zod dependency for MCP tool definitions.
  const resolveSdk = createRequire(entry);
  const schema = resolveSdk.resolve('zod');
  requireCheck(schema === join(dirname(dirname(root)),'zod/index.cjs'));
  await secureFile(schema);
  requireCheck(hash(await readFile(schema)) === 'd93a8730d52c0fedab13619c8bc971cc99934c13d8dce7c97ee4d03a98d4096e');
  return {...createStudioSdk(load(entry),studioLaunch({home,cwd,temp,root,alias})),z:resolveSdk(schema).z};
  // end
}
// end
