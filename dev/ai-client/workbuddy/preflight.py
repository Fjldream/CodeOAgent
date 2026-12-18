# modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy运行环境与权限
"""Verify a sealed KF WorkBuddy release. There is no online execution mode."""
import hashlib
import json
import os
from pathlib import Path
import signal
import stat
import subprocess
import sys
import tempfile

# Linux x64 v24.12.0 from the signed Node distribution. The dependency digest
# covers the offline npm ci tree, including its hidden lock and excluding .bin.
NODE_SHA = '16143bdaa79716e871d3d9b2f50ce680bca293eba7f0c3fc1d004ed2258fc839'
LOCK_SHA = 'b231e18a255cec79e402527d8f6b6a2ac7567f489d669e669346b2117758a852'
MODULES_SHA = '24b2f7d15cecb58a298700d84c96b467ff97988db477315845030fcc2dabf6d4'
FILES = ('preflight.py', 'offline-sandbox.py', 'probe.mjs', 'permissions.mjs',
         'protocol.mjs', 'package-lock.json', 'bin/node')
SUCCESS = dict(ok=True, node='24.12.0', sdk='0.3.313', cli='2.191.1', sdkLoaded=True,
               workspace=True, networkDenied=True, shellDenied=True, permissionsChecked=True,
               executable=False, modelCalls=0)


class Rejected(Exception):
    pass


def require(valid, stage):
    if not valid:
        raise Rejected(stage)


def protected(path, directory=False):
    info = path.lstat()
    kind = stat.S_ISDIR(info.st_mode) if directory else stat.S_ISREG(info.st_mode) and info.st_nlink == 1
    require(kind and info.st_uid == 0 and not info.st_mode & 0o6022, 'ownership')
    require(not {'system.posix_acl_access', 'system.posix_acl_default', 'security.capability'}
            .intersection(os.listxattr(path, follow_symlinks=False)), 'ownership')


def release_path(entry):
    require(entry.is_absolute() and '..' not in entry.parts, 'location')
    directory = entry.parent
    if directory.is_symlink():
        # Only the protected side-by-side release pointer may be indirect.
        require(directory == Path('/opt/kf-workbuddy/studio-p4/current') and
                directory.lstat().st_uid == 0, 'location')
        for parent in directory.parents:
            protected(parent, True)
        directory = directory.resolve(strict=True)
        require(directory.parent == entry.parent.parent / 'releases', 'location')
    for parent in (*directory.parents, directory):
        protected(parent, True)
    return directory


def file_digest(path):
    protected(path)
    digest = hashlib.sha256()
    with path.open('rb') as source:
        for block in iter(lambda: source.read(262144), b''):
            digest.update(block)
    return digest.hexdigest()


def tree_digest(directory):
    records = []

    def visit(folder):
        protected(folder, True)
        for child in folder.iterdir():
            require('\n' not in child.name, 'dependencies')
            if stat.S_ISDIR(child.lstat().st_mode):
                visit(child)
            else:
                records.append((str(child.relative_to(directory)), file_digest(child)))

    visit(directory / 'node_modules')
    digest = hashlib.sha256()
    for name, checksum in sorted(records):
        digest.update(('{}  {}\n'.format(checksum, name)).encode())
    return digest.hexdigest()


def inspect(directory):
    protected(directory / 'bin', True)
    files = {name: file_digest(directory / name) for name in FILES}
    require(files['bin/node'] == NODE_SHA and os.access(directory / 'bin/node', os.X_OK), 'node')
    require(files['package-lock.json'] == LOCK_SHA, 'lock')
    tree = tree_digest(directory)
    require(tree == MODULES_SHA, 'dependencies')
    expected = json.loads((directory / 'package-lock.json').read_bytes())['packages']
    installed = json.loads((directory / 'node_modules/.package-lock.json').read_bytes())['packages']
    expected.pop('')
    require(expected == installed, 'lock')
    return dict(schema=1, files=files, modules=tree, packages=len(installed))


def seal(directory, snapshot):
    # Exclusive creation. A partially written manifest can never pass verification.
    with (directory / 'manifest.json').open('x', encoding='ascii') as target:
        json.dump(snapshot, target, sort_keys=True)
        target.write('\n')
        os.fchmod(target.fileno(), 0o644)


def verify(directory, snapshot):
    manifest = directory / 'manifest.json'
    protected(manifest)
    require(manifest.stat().st_size <= 4096 and json.loads(manifest.read_bytes()) == snapshot, 'manifest')


def check_receipt(code, output):
    require(len(output) <= 2048, 'receipt')
    try:
        receipt = json.loads(output)
    except (UnicodeError, ValueError):
        raise Rejected('sandbox')
    require(isinstance(receipt, dict), 'receipt')
    if code:
        stage = receipt.get('stage')
        if stage in ('environment', 'network', 'permissions', 'sdk', 'cli'):
            raise Rejected(stage)
        raise Rejected('sandbox')
    # Strict types prevent truthy strings, false/zero confusion and extra output.
    require(json.dumps(receipt, sort_keys=True) == json.dumps(SUCCESS, sort_keys=True), 'receipt')
    return SUCCESS


def run_probe(directory):
    with tempfile.TemporaryDirectory(prefix='kf-wb-check-', dir='/tmp') as temporary:
        work, home = [Path(temporary) / name for name in ('work', 'home')]
        work.mkdir(mode=0o700)
        home.mkdir(mode=0o700)
        command = ['/usr/bin/python3', '-I', '-S', '-B', str(directory / 'offline-sandbox.py'),
                   str(directory / 'bin/node'), str(directory / 'node_modules'),
                   str(directory / 'probe.mjs'), str(work), str(home)]
        # Bound reads even when a child emits diagnostics. Never return raw output.
        with tempfile.TemporaryFile(dir=temporary) as output:
            process = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=output,
                                       stderr=subprocess.DEVNULL, start_new_session=True,
                                       cwd=temporary, env={})
            try:
                code = process.wait(timeout=20)
            except subprocess.TimeoutExpired:
                try:
                    os.killpg(process.pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                process.wait()
                raise Rejected('timeout')
            output.seek(0)
            return check_receipt(code, output.read(2049))


def main(args):
    require(sys.flags.isolated and sys.flags.no_site and sys.flags.dont_write_bytecode and
            sys.platform == 'linux' and os.uname().machine == 'x86_64', 'platform')
    require(not args or args == ['--seal', NODE_SHA], 'arguments')
    require((os.getuid() == os.geteuid()) and (os.getuid() == 0) == bool(args), 'identity')
    os.umask(0o077)
    directory = release_path(Path(__file__))
    snapshot = inspect(directory)
    if args:
        seal(directory, snapshot)
        return dict(ok=True, sealed=True, packages=snapshot['packages'], executable=False)
    verify(directory, snapshot)
    return run_probe(directory)


if __name__ == '__main__':
    try:
        print(json.dumps(main(sys.argv[1:]), sort_keys=True))
    except Exception as error:
        print(json.dumps(dict(ok=False, executable=False,
                              stage=str(error) if isinstance(error, Rejected) else 'installation')))
        sys.exit(1)
# end
