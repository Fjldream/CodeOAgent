// modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy运行环境与权限
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createHmac} from 'node:crypto';
import {accessSync, constants, lstatSync, readFileSync, readdirSync, writeFileSync} from 'node:fs';
import {createServer} from 'node:net';
import {dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {preflightWorkBuddy} from './permissions.mjs';

// No caller-supplied options, credentials, SDK sessions or model requests.
// Exercise the launch boundary before loading any third-party module.
function environment() {
  const {HOME, TMPDIR} = process.env;
  assert.equal(process.argv.length, 2);
  assert.notEqual(process.getuid(), 0);
  assert.match(process.versions.node, /^24\./);
  assert.ok(Object.keys(process.env).every(key =>
    ['HOME', 'TMPDIR', 'LANG', 'TZ', 'PATH', 'PWD', 'NODE_OPTIONS'].includes(key)));
  if (process.platform === 'linux') {
    assert.deepEqual([process.execPath, process.argv[1], process.cwd(), HOME, TMPDIR, process.env.PATH],
      ['/node', '/probe.mjs', '/work', '/home', '/tmp', '/']);
  } else {
    assert.equal(process.platform, 'darwin');
  }
  assert.notEqual(process.cwd(), HOME);
  for (const path of new Set([process.cwd(), HOME, TMPDIR])) {
    const info = lstatSync(path);
    assert.ok(info.isDirectory() && info.uid === process.getuid() && (info.mode & 0o777) === 0o700);
    assert.deepEqual(readdirSync(path), []);
    const file = join(path, 'offline-check');
    writeFileSync(file, 'ok', {flag:'wx', mode:0o600});
    assert.equal(readFileSync(file, 'utf8'), 'ok');
  }
  for (const path of ['/etc/passwd', '/run/kf-workbuddy-1.sock', '/var/lib/kf-smart-client', '/proc/self/environ']) {
    assert.throws(() => accessSync(path), {code:/^(ENOENT|EPERM|EACCES)$/});
  }
  const shell = spawnSync('/bin/sh', ['-c', 'exit 0'], {timeout:2000, stdio:'ignore'});
  assert.match(shell.error?.code, /^(ENOENT|EPERM|EACCES)$/);
}

async function checkNetwork() {
  // Only attempt to bind loopback. Never dial an external address.
  const server = createServer();
  const status = await new Promise(resolve => {
    server.once('error', error => resolve(error.code));
    server.listen(0, '127.0.0.1', () => server.close(() => resolve('allowed')));
  });
  assert.match(status, /^(EPERM|EACCES)$/);
}

function checkPermissions() {
  const sign = row => createHmac('sha256', 'offline-fixture').update(JSON.stringify(row)).digest('hex');
  const actor = {tenant:'test', userId:'u1'};
  const owner = sign(['workbuddy', actor.tenant, actor.userId]);
  const id = 'offline-model';
  const binding = {owner, subject:'a'.repeat(64), revision:'r1', models:[{id, name:'Test'}]};
  const input = {
    actor, project:{tenant:actor.tenant, projectId:'p1', template:2, deleted:false},
    canDevelop:true, entry:'studio', policy:{installed:true, studio:true, accountModels:true, revision:'1'},
    selection:{id:'wb_' + sign([owner, id]).slice(0, 24), version:sign([owner, id, 'r1', '1', 'studio'])},
    slot:1, slotCount:1, slotOwner:owner, binding, sign,
  };
  const previous = preflightWorkBuddy(input);
  assert.equal(previous.executable, false);
  assert.deepEqual(preflightWorkBuddy({...input, previous}), previous);
  for (const [change, code] of [
    [{canDevelop:false}, 'project'], [{slotOwner:'b'.repeat(64)}, 'slot'],
    [{binding:{...binding, busy:true}}, 'busy'], [{binding:{...binding, subject:'b'.repeat(64)}}, 'changed'],
  ]) assert.throws(() => preflightWorkBuddy({...input, previous, ...change}), {code});
}

let stage = 'environment';
try {
  environment();
  stage = 'network';
  await checkNetwork();
  stage = 'permissions';
  checkPermissions();
  stage = 'sdk';
  const root = join(dirname(fileURLToPath(import.meta.url)), 'node_modules/@tencent-ai/agent-sdk');
  const entry = fileURLToPath(import.meta.resolve('@tencent-ai/agent-sdk'));
  assert.equal(entry, join(root, 'lib/index.js'));
  assert.throws(() => accessSync(entry, constants.W_OK), {code:/^(EPERM|EACCES|EROFS)$/});
  const sdk = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).version;
  assert.equal(sdk, '0.3.313');
  const api = await import('@tencent-ai/agent-sdk');
  for (const method of ['query', 'tool', 'createSdkMcpServer', 'unstable_v2_resumeSession']) {
    assert.equal(typeof api[method], 'function');
  }

  // This locked CLI handles --version before loading the application bundle.
  stage = 'cli';
  const result = spawnSync(process.execPath, ['--no-addons', '--no-global-search-paths',
    '--openssl-config=/dev/null', join(root, 'cli/bin/codebuddy'), '--version'], {
    shell:false, encoding:'utf8', timeout:5000, killSignal:'SIGKILL', maxBuffer:65536,
    env:{...process.env, CODEBUDDY_DISABLE_COMPILE_CACHE:'1'}, stdio:['ignore', 'pipe', 'pipe'],
  });
  assert.equal(result.status, 0);
  const cli = result.stdout.trim();
  assert.equal(cli, '2.191.1');
  console.log(JSON.stringify({ok:true, node:process.versions.node, sdk, cli, sdkLoaded:true,
    workspace:true, networkDenied:true, shellDenied:true, permissionsChecked:true, executable:false, modelCalls:0}));
} catch {
  // Do not echo exceptions, command output, account identifiers or host paths.
  console.log(JSON.stringify({ok:false, stage, executable:false}));
  process.exitCode = 1;
}
// end
