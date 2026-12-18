# modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy运行环境与权限
"""Isolated, offline WorkBuddy installation check for Kylin x86-64.

Only a trusted service chooses these five paths. Supply a verified, root-owned
Node 24 copy and release tree, one trusted probe and two fresh private folders.
Run as a dedicated non-root user in a unit with MemoryMax and TasksMax. This
launcher has no account mounts, network mode or fallback to an ordinary exec.
"""
import ctypes as c
import errno
import os
from pathlib import Path
import resource
import signal
import stat
import sys


class Argument(c.Structure):
    _fields_ = [('arg', c.c_uint), ('op', c.c_int), ('value', c.c_uint64), ('match', c.c_uint64)]


def syscall_filter(libc):
    sec = c.CDLL('libseccomp.so.2')
    sec.seccomp_init.restype = c.c_void_p
    sec.seccomp_rule_add_array.argtypes = [c.c_void_p, c.c_uint32, c.c_int, c.c_uint, c.POINTER(Argument)]
    sec.seccomp_export_bpf.argtypes = [c.c_void_p, c.c_int]
    sec.seccomp_release.argtypes = [c.c_void_p]
    allow, deny = 0x7fff0000, 0x00050000
    policy = sec.seccomp_init(deny | errno.EPERM)
    if not policy:
        raise RuntimeError('cannot initialize seccomp')

    def rule(name, action=allow, arg=None):
        number = sec.seccomp_syscall_resolve_name(name.encode('ascii'))
        constraint = c.byref(arg) if arg is not None else None
        if number < 0 or sec.seccomp_rule_add_array(policy, action, number, int(arg is not None), constraint):
            raise RuntimeError('cannot register syscall: ' + name)

    # This policy is deliberately independent of the single-process simulator.
    # No socket/connect, namespace operations, tracing, memfd or io_uring.
    for name in """
        read write readv writev pread64 pwrite64 preadv pwritev lseek close open openat
        fstat stat lstat newfstatat statx statfs fstatfs access faccessat readlink readlinkat
        getcwd chdir fchdir getdents64 truncate ftruncate fallocate fsync fdatasync
        mkdir mkdirat rmdir unlink unlinkat rename renameat renameat2 symlink symlinkat
        chmod fchmod fchmodat utimensat umask fcntl ioctl dup dup2 dup3 pipe pipe2
        copy_file_range sendfile madvise mmap munmap mremap mprotect brk arch_prctl
        futex set_tid_address set_robust_list rseq sched_yield sched_getaffinity getcpu
        getrandom getpid getppid gettid getuid geteuid getgid getegid getgroups
        sysinfo uname getrusage getrlimit prlimit64 clock_gettime gettimeofday
        clock_nanosleep nanosleep time rt_sigaction rt_sigprocmask rt_sigreturn sigaltstack
        epoll_create1 epoll_ctl epoll_wait epoll_pwait poll ppoll select pselect6 eventfd2
        getsockname getpeername getsockopt setsockopt shutdown execve wait4 waitid exit exit_group
    """.split():
        rule(name)
    # libuv uses unnamed AF_UNIX pairs to connect the two Node processes.
    # Exact flags cover glibc pthread_create and fork, never CLONE_NEW*.
    equal = 4
    rule('socketpair', allow, Argument(0, equal, 1, 0))
    for flags in (0x003d0f00, 0x01200000 | signal.SIGCHLD):
        rule('clone', allow, Argument(0, equal, flags, 0))
    rule('clone3', deny | errno.ENOSYS)
    descriptor = libc.memfd_create(b'kf-offline-policy', 0)
    if descriptor < 0 or sec.seccomp_export_bpf(policy, descriptor):
        raise RuntimeError('cannot export seccomp filter')
    sec.seccomp_release(policy)
    os.lseek(descriptor, 0, os.SEEK_SET)
    os.set_inheritable(descriptor, True)
    return descriptor


def probe_files(probe):
    companions = [probe.with_name(name) for name in ('permissions.mjs', 'protocol.mjs')]
    files = [probe]
    if any(os.path.lexists(path) for path in companions):
        files.extend(companions)
    for path in files:
        info = path.lstat()
        if not stat.S_ISREG(info.st_mode) or path.suffix != '.mjs' or info.st_uid not in (0, os.getuid()) or (
                info.st_mode & 0o133 or info.st_nlink != 1):
            raise ValueError('invalid probe module')
    return files


def validate(paths):
    if len(paths) != 5 or any(not path.is_absolute() or path.is_symlink() for path in paths):
        raise ValueError('expected five independent absolute paths')
    resolved = [path.resolve(strict=True) for path in paths]
    node, modules, probe, work, home = resolved
    if len(set(resolved)) != 5 or any(set(path.parents).intersection(resolved) for path in resolved):
        raise ValueError('overlapping sandbox paths')
    if not node.is_file() or not os.access(node, os.X_OK) or modules.name != 'node_modules' or not modules.is_dir():
        raise ValueError('invalid runtime paths')
    for path in (node, modules):
        if any(item.stat().st_uid or item.stat().st_mode & 0o022 for item in (path, *path.parents)):
            raise ValueError('the runtime must be protected by root')
    scripts = probe_files(probe)
    for path in (work, home):
        info = path.stat()
        if not stat.S_ISDIR(info.st_mode) or info.st_uid != os.getuid() or (
                stat.S_IMODE(info.st_mode) != 0o700 or any(path.iterdir())):
            raise ValueError('expected two empty private directories')
    return str(node), str(modules), scripts, str(work), str(home)


def private_mounts(libc, modules, work, home):
    # The site's bubblewrap 0.3.3 has no per-bind noexec option. Add noexec
    # in a private mount namespace before bubblewrap builds its empty root.
    uid, gid = os.getuid(), os.getgid()
    new_user, new_mount = 0x10000000, 0x00020000
    if libc.unshare(new_user | new_mount):
        raise OSError(c.get_errno(), 'cannot isolate mount policy')
    Path('/proc/self/setgroups').write_text('deny\n')
    for kind, identity in [('uid', uid), ('gid', gid)]:
        Path('/proc/self/' + kind + '_map').write_text('{} {} 1\n'.format(identity, identity))

    def mount(source, path, fs, flags, options=None):
        if libc.mount(source, os.fsencode(path), fs, c.c_ulong(flags), options):
            raise OSError(c.get_errno(), 'cannot enforce offline mount policy')

    readonly, nosuid, nodev, noexec, remount, bind = 1, 2, 4, 8, 32, 4096
    private, recursive = 1 << 18, 1 << 14
    mount(None, '/', None, private | recursive)
    safe = nosuid | nodev | noexec
    for path, extra in [(modules, readonly), (work, 0)]:
        mount(os.fsencode(path), path, None, bind)
        mount(None, path, None, bind | remount | safe | extra)
    mount(b'tmpfs', home, b'tmpfs', safe, b'mode=0700,size=64m')
    for path in (home, work, modules):
        if not os.statvfs(path).f_flag & os.ST_NOEXEC:
            raise RuntimeError('sandbox requires non-executable data mounts')
    os.mkdir(home + '/user', 0o700)
    os.mkdir(home + '/tmp', 0o700)


def launch(paths):
    parent = os.getppid()
    libc = c.CDLL(None, use_errno=True)
    if sys.platform != 'linux' or os.uname().machine != 'x86_64' or not sys.flags.isolated or (
            not sys.flags.no_site or not os.getuid()):
        raise RuntimeError('requires an isolated non-root Linux x86-64 process')
    if libc.prctl(1, signal.SIGKILL, 0, 0, 0) or os.getppid() != parent or libc.prctl(38, 1, 0, 0, 0):
        raise RuntimeError('cannot lock supervisor and privileges')
    node, modules, scripts, work, home = validate(paths)
    # Do not inherit any service descriptors other than its explicit stdio.
    for descriptor in map(int, os.listdir('/proc/self/fd')):
        if descriptor > 2:
            os.closerange(descriptor, descriptor + 1)
    os.umask(0o077)
    for key, maximum in [(resource.RLIMIT_NPROC, 64), (resource.RLIMIT_NOFILE, 512),
                         (resource.RLIMIT_CORE, 0), (resource.RLIMIT_AS, 3 << 30),
                         (resource.RLIMIT_CPU, 30), (resource.RLIMIT_FSIZE, 32 << 20)]:
        soft, hard = resource.getrlimit(key)
        bound = min(value for value in (soft, hard, maximum) if value != resource.RLIM_INFINITY)
        resource.setrlimit(key, (bound, bound))
    policy = syscall_filter(libc)
    private_mounts(libc, modules, work, home)
    args = ['/usr/bin/bwrap', '--die-with-parent', '--unshare-user', '--unshare-pid',
            '--unshare-net', '--unshare-ipc', '--unshare-uts', '--cap-drop', 'ALL']
    libraries = ['libdl.so.2', 'libstdc++.so.6', 'libm.so.6', 'libgcc_s.so.1',
                 'libpthread.so.0', 'libc.so.6']
    for path in ['/usr/lib64/' + name for name in libraries] + ['/lib64/ld-linux-x86-64.so.2']:
        args.extend(['--ro-bind', os.path.realpath(path), path])
    for script, name in zip(scripts, ('probe.mjs', 'permissions.mjs', 'protocol.mjs')):
        args.extend(['--ro-bind', str(script), '/' + name])
    args.extend(['--ro-bind', node, '/node', '--ro-bind', modules, '/node_modules',
                 '--dev-bind', '/dev/null', '/dev/null',
                 '--bind', work, '/work', '--bind', home + '/user', '/home',
                 '--bind', home + '/tmp', '/tmp', '--remount-ro', '/', '--chdir', '/work',
                 '--seccomp', str(policy), '--', '/node', '/probe.mjs'])
    options = ('--no-addons --no-global-search-paths --openssl-config=/dev/null '
               '--max-old-space-size=384 --disable-wasm-trap-handler')
    os.execve(args[0], args, {'HOME':'/home', 'TMPDIR':'/tmp', 'LANG':'C', 'TZ':'UTC',
                              'PATH':'/', 'NODE_OPTIONS':options})


if __name__ == '__main__':
    launch([Path(value) for value in sys.argv[1:]])
# end
