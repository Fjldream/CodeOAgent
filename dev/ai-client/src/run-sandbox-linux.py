# modified by jinlong.feng at 2026-12-17 智能客户端引擎隔离恢复与用量控制
"""Linux x86-64 launcher for the fixed, offline Node worker. No shell or fallback."""
import ctypes as c
import errno
import os
import signal
import sys


class Argument(c.Structure):
    _fields_ = [('arg', c.c_uint), ('op', c.c_int), ('value', c.c_uint64), ('match', c.c_uint64)]


def syscall_filter(libc):
    sec = c.CDLL('libseccomp.so.2')
    sec.seccomp_init.restype = c.c_void_p
    sec.seccomp_rule_add_array.argtypes = [c.c_void_p, c.c_uint32, c.c_int, c.c_uint, c.POINTER(Argument)]
    sec.seccomp_export_bpf.argtypes = [c.c_void_p, c.c_int]
    sec.seccomp_release.argtypes = [c.c_void_p]
    allow = 0x7fff0000
    deny = 0x00050000
    policy = sec.seccomp_init(deny | errno.EPERM)
    if not policy:
        raise RuntimeError('seccomp initialization failed')

    def rule(name, action=allow, arg=None):
        number = sec.seccomp_syscall_resolve_name(name.encode('ascii'))
        constraint = c.byref(arg) if arg is not None else None
        if number < 0 or sec.seccomp_rule_add_array(policy, action, number, int(arg is not None), constraint):
            raise RuntimeError('cannot register syscall: ' + name)

    # Only thread creation is allowed. There is no fork, socket, mount,
    # namespace transition, tracing, io_uring or process management API.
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
    clone_thread = 0x10000
    masked_equal = 7
    rule('clone', allow, Argument(0, masked_equal, clone_thread, clone_thread))
    rule('clone3', deny | errno.ENOSYS)  # libc must use clone with visible flags.
    descriptor = libc.memfd_create(b'kf-worker-policy', 0)
    if descriptor < 0 or sec.seccomp_export_bpf(policy, descriptor):
        raise RuntimeError('seccomp export failed')
    sec.seccomp_release(policy)
    os.lseek(descriptor, 0, os.SEEK_SET)
    os.set_inheritable(descriptor, True)
    return descriptor


def launch(parent, node, entry, work, home):
    libc = c.CDLL(None)
    if os.uname().machine != 'x86_64' or libc.prctl(1, signal.SIGKILL, 0, 0, 0) or os.getppid() != int(parent):
        raise RuntimeError('unsupported platform or supervisor gone')
    if libc.prctl(38, 1, 0, 0, 0):
        raise RuntimeError('cannot set no_new_privs')
    policy = syscall_filter(libc)
    args = ['/usr/bin/bwrap', '--die-with-parent', '--unshare-user', '--unshare-pid',
            '--unshare-net', '--unshare-ipc', '--unshare-uts', '--cap-drop', 'ALL']
    # The Center ships the upstream Node distribution on Kylin. Bind its
    # exact dynamic loader and library names, never a complete host tree.
    libraries = ['libdl.so.2', 'libstdc++.so.6', 'libm.so.6', 'libgcc_s.so.1',
                 'libpthread.so.0', 'libc.so.6']
    for path in ['/usr/lib64/' + name for name in libraries] + ['/lib64/ld-linux-x86-64.so.2']:
        args.extend(['--ro-bind', os.path.realpath(path), path])
    args.extend(['--ro-bind', node, '/node', '--ro-bind', entry, '/entry.mjs',
                 '--dev-bind', '/dev/null', '/dev/null', '--bind', work, '/work',
                 '--bind', home, '/home', '--remount-ro', '/', '--chdir', '/work',
                 '--seccomp', str(policy), '--', '/node', '--no-addons',
                 '--no-global-search-paths', '--openssl-config=/dev/null', '/entry.mjs'])
    os.execve(args[0], args, {'HOME':'/home', 'TMPDIR':'/home', 'LANG':'C', 'TZ':'UTC'})


if __name__ == '__main__':
    launch(*sys.argv[1:])
# end
