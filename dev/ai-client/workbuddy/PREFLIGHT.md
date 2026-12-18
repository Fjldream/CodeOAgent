<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy运行环境与权限 -->
# P4 智能客户端 WorkBuddy 离线预检

这个运维入口用于核对 Linux 运行时、SDK 与 CLI 的启动条件，检查工作区和账号权限规则。它不注册工作台引擎，没有请求内容、模型参数、在线模式或 HTTP 路由。[既有个人账号工作进程](README.md)和 [P3 模拟进程](../DEVELOPMENT_ISOLATION.md)继续使用各自的运行方式。

## 在麒麟 x86-64 测试机上复验

先核对 `/opt/kf-workbuddy/studio-p4/current` 指向本目录的已核验版本。以系统管理员身份启动一次性单元，由 systemd 分配临时非特权身份。不要直接用 root 执行探针。也不要点击工作台的「刷新状态」，旧工作进程首次查询状态可能发起在线检查。

```sh
systemd-run --quiet --pipe --wait --collect --service-type=exec \
  --working-directory=/opt/kf-workbuddy/studio-p4/current \
  --property=DynamicUser=yes --property=NoNewPrivileges=yes --property=ProtectSystem=strict \
  --property=ProtectHome=yes --property=PrivateTmp=yes --property=PrivateDevices=yes \
  --property=PrivateNetwork=yes --property=RestrictSUIDSGID=yes --property=CapabilityBoundingSet= \
  --property=UMask=0077 --property=RuntimeMaxSec=110 --property=TasksMax=64 \
  --property=MemoryMax=1G --property=CPUQuota=150% --property=LimitCORE=0 \
  '--property=InaccessiblePaths=-/opt/KingFusion3.6_Center -/opt/KingFusion3.6_Node -/var/lib/private -/opt/kf-development-assistant -/opt/kf-workbuddy/releases' \
  /usr/bin/env -i /usr/bin/python3 -I -S -B /opt/kf-workbuddy/studio-p4/current/preflight.py
```

只有退出码为 0、`ok=true`、`executable=false` 和 `modelCalls=0` 同时出现，才算通过预检。`node`、`sdk`、`cli` 分别应为 `24.12.0`、`0.3.313`、`2.191.1`。失败仅返回检查阶段，不转发 SDK 日志或凭据。禁止改成普通进程重试。

| 失败阶段 | 排查方向 |
| --- | --- |
| platform / arguments / identity / location | Python 隔离参数、Linux x64、临时用户和发布路径 |
| ownership / node / lock / dependencies / manifest / installation | 文件归属、链接、附加权限、锁文件、完整性和缺件 |
| sandbox / environment / network / timeout | 非特权命名空间、bubblewrap、libseccomp、工作目录和单元资源上限 |
| permissions / sdk / cli / receipt | 合成授权样例、SDK 接口、捆绑 CLI 版本和输出格式 |

[入口](preflight.py)在运行前核对全量摘要。[隔离程序](offline-sandbox.py)将 Node、SDK、固定探针和必要动态库挂为只读，独立挂载临时 HOME、暂存区和工作区，阻断宿主机账号目录、套接字与网络。允许 Node 创建线程和派生子进程，通过管道交换数据。临时目录和模块目录禁止直接执行文件。当前只运行可信的[固定检查程序](probe.mjs)，不要把用户脚本、业务工程或任意命令传给隔离程序。

探针核对 SDK 导出，使用同一个 Node 运行随 SDK 附带的 CLI，唯一业务参数为 `--version`。不调用 `query`、`connect`、`accountInfo`、`supportedModels`、登录或刷新接口。子进程版本检查限时 5 秒，父进程等待隔离程序 20 秒，超时回收进程组。单元最长 110 秒，全组最多 64 个任务、1 GiB 内存。

## 安装与更新

1. 在干净目录只放本目录的两个 npm 清单。使用已有可信缓存和 npm 10.9.2 执行 `npm ci --offline --ignore-scripts --omit=optional --no-bin-links --no-audit --no-fund`。不要复用原工作进程的依赖目录。保留 `node_modules/.package-lock.json`，禁用 macOS AppleDouble 元数据，校验所有 98 个包的版本和完整性。
2. 从 [Node 24.12.0 官方发行目录](https://nodejs.org/dist/v24.12.0/) 获取 Linux x64 归档及签名校验文件，按 [Node 发布密钥](https://github.com/nodejs/release-keys) 校验签名和归档摘要，再核对 `bin/node`。归档摘要和单个二进制的摘要不同。不要修改共用运行时的文件或权限。
3. 在 `/opt/kf-workbuddy/studio-p4/releases/` 下新建独立版本目录。安装 `bin/node`、上述 `node_modules`、`package-lock.json`、`preflight.py`、`offline-sandbox.py`、`probe.mjs`、`permissions.mjs` 和 `protocol.mjs`。逐项对照已审核源码。目录及 Node 设置为 0755，其他文件 0644，均归 root 所有。目录链禁止普通用户写入，版本内禁止链接、额外 ACL、文件能力、特殊文件或其他可执行文件。
4. 在新版本目录内以 root 执行下列一次性封装。该操作只检查安装内容并独占创建 `manifest.json`，不启动 Node。校验失败时检查来源，在另一个空目录重新准备。升级运行时或依赖时，重新审核 CLI 版本分支、更新固定摘要并复跑离线测试。
5. 用临时单元先检查新版本的绝对路径。成功后仅将 `studio-p4/current` 指向本目录的 `releases/<版本>`，再按上文复验。保留原版本，回退只涉及这个独立指针。首次安装没有旧版本时，可停用此检查入口。保持 `/opt/kf-workbuddy/current`、账号 HOME、工作台开关和旧工作进程不变。

```sh
/usr/bin/env -i /usr/bin/python3 -I -S -B "$PWD/preflight.py" --seal \
  16143bdaa79716e871d3d9b2f50ce680bca293eba7f0c3fc1d004ed2258fc839
```

## KF 授权核对

[权限模块](permissions.mjs)只接受可信服务生成的快照。工程状态取自 `store.open`，合并 `state.project` 和 `state.deleted`。开发权来自 [工程服务](../src/services.mjs) 的即时开发权限检查。模型选择和版本按 [KF 模型目录](../src/workbuddy-provider.mjs) 的签名方法核对。浏览器不得提交权限、签名函数、槽位或账号绑定快照。

- `studio` 入口、租户授权、模板 2、有效工程、可开发权限、槽位所有人、绑定版本和模型必须一致。工作进程已知忙碌、登录失效或模型被移除时拒绝通过。
- 结果包含槽位、模型、绑定版本和不可逆的校验值。服务端保存结果，接回时将其作为 `previous` 与最新状态一起复核。换工程、换账号、换槽位、换模型和重新授权都会使旧校验失效。不要把校验值当作登录凭据或执行许可。
- 本阶段用合成数据做授权联调，未读真实绑定。真实接入时仍需通过可信工作进程与旧流程互斥占槽，保持个人 HOME 仅对该进程可见。在账号所属进程内实时核实 SDK 身份与可用模型，发送提示词前再次核对工程权限。受控联网、远端中止和实际用量回执需另行验证。

## 本机回归

在仓库根目录执行以下离线回归。Linux 专项隔离测试 [workbuddy-offline-sandbox](../test/workbuddy-offline-sandbox.test.mjs) 另需在上述受限单元中运行，测试脚本相邻上级目录下须有 `workbuddy/` 和锁定的 `node_modules/`，运行时必须为受保护的 Node 24。

```sh
python3 -I -S -B dev/ai-client/test/test_workbuddy_preflight.py -v
KF_AGENT_ENABLE_MODEL=false KF_AI_ENABLE_CHAT=false node --test --test-concurrency=1 \
  dev/ai-client/test/{workbuddy-permissions,workbuddy-preflight-catalog,workbuddy,workbuddy-login,run-workbuddy}.test.mjs
```

Apple Silicon 上可使用 [macOS 单独测试](../test/workbuddy-offline-macos.test.mjs)。将上文的干净依赖树置于 `/private/tmp` 中独立临时目录，设置 `KF_WORKBUDDY_OFFLINE_MODULES` 指向该 `node_modules` 的绝对路径，用本仓库工具链的 Node 24.19.0 执行。仅允许由原生 `sandbox-exec` 启动探针。
<!-- end -->
