<!-- modified by jinlong.feng at 2026-12-17 智能客户端WorkBuddy账号与执行环境衔接 -->
# P4 第二阶段 · WorkBuddy 账号与执行环境

本阶段提供智能客户端新执行核心的内部核对方法和独立联调版本。模型请求保持关闭。浏览器没有新按钮或可调用的预检接口。原个人账号服务仍按[既有方式](README.md)工作。旧工作进程的 `status` 或 `refresh` 可能触发在线检查，不能用这两个操作代替离线核对。

## 账号与槽位

[模型目录](../src/workbuddy-provider.mjs)新增服务端方法 `inspectStudio({readScope, selection, runId, sessionId, previous, signal})`。由可信服务提供 `readScope`，每次按当前 KF 会话重新解析 `actor`、`project` 和 `canDevelop`。从工程存储合并工程属性及删除状态，按开发权限核对模板 2 工程。选择和版本来自目录签名。接回时从服务端取上次保存的 `preflight`，作为 `previous` 传入。浏览器不能指定槽位、程序、路径、身份、权限或网络。

1. [目录侧](studio-access.mjs)读取已分配的槽位。映射文件必须归服务身份所有、0600、唯一且无链接。无分配、重复分配、策略关闭或无开发权限时拒绝。不会分配新槽位或刷新在线模型缓存。
2. [工作进程](worker.mjs)处理 `studio-snapshot` 和 `studio-check`。两条命令与旧登录、刷新、运行和退出使用同一 `active` 标志，读取及校验各自占用槽位。两次调用之间允许旧请求进入，第二次会重查绑定和忙碌状态。旧子进程回执已到而管道仍在关闭时，新检查暂不进入。
3. [槽位核对](studio-slot.mjs)仅返回特定 KF 所有者和授权版本下的绑定标记，个人账号摘要和 HOME 留在工作进程内。[权限核对](permissions.mjs)使用此标记生成复查指纹。工程开发权、租户策略和槽位映射在取得快照后及返回前再次检查。
4. `identity=stored` 表示只比对已存绑定。`identity=matched` 表示另行注入的控制通道核对了身份摘要和模型。联调用例的通道使用合成身份。两种结果都返回 `executable=false`，不会将旧工作进程的登录状态改成已验证。

`studio-check` 的超时信号为 30 秒。取消时保留正在关闭的占用。[控制通道](studio-control.mjs)先发送中断，再等待隔离进程管理器的 `close()` 明确确认退出。无法确认时保持占用，需由运维核实进程已回收。不会根据旧任务记录中的 PID 杀进程。后续真实执行需将占用保持至整轮结束，不能把本次检查结果当作未来执行的锁。

## 会话和原生工具

[私有索引](session.mjs)仅保存会话位置和校验值，绑定任务、预检指纹、会话编号、私有目录与文件身份。拒绝链接、扩大权限、文件替换和跨任务认领。只核对指定历史文件的元信息，不读取历史正文，也不扫描其他工程。索引仅由账号工作进程维护，禁止挂入用户工作区。

- 注入 `workBuddySessionHooks({home, preflight, runId})` 后，[执行适配器](../src/run-workbuddy.mjs)在首次工具落盘回执后尝试登记，完成时补验。索引写入失败仍处理本轮用量。恢复前核对任务和会话两者。
- `present` 表示已确认原会话文件，`missing` 仅适用于可信原目录下确认文件不存在。索引丢失、换号、目录被替换、文件为空均视为状态不明，阻止重发。无会话的首次检查返回 `none`。
- CLI 2.191.1 默认按工作目录查找会话。每次可以使用不同宿主工作副本，实际 CLI 所见的绝对目录应固定，例如将各次新副本挂到独立沙箱的 `/work`。索引能确认历史所在，真实 CLI 跨轮恢复仍需实测。
- 绑定账号的文件工具必须在身份、模型和会话确认后使用，钩子需包含匹配的会话、工作目录、工具调用标识和输入。允许业务源码读写与嵌套目录、常用搜索和只读预览。阻止宿主文件写入、工作目录替换、外部路径、链接、伪装成命令选项的搜索参数以及终态后回调。实际搜索工具还取决于沙箱是否提供受控搜索程序。

## 受控联网

[网络通道](egress.mjs)只在显式注入可信配置时创建。每轮使用独立的回环端口和临时代理凭证。CONNECT 目标、Host 与 TLS ClientHello 中的 SNI 必须与服务端精确域名清单一致，端口固定 443。检查全部 IPv4 解析结果后仅向可信拨号器传递固定数字地址。拒绝私网、重绑定、混合地址、IPv6 和加密 SNI。通道不提供默认 DNS、公网拨号或供应商白名单。

SDK 可能存在直连路径。真实接入前须在专用网络命名空间中禁止直连，借助受控转发服务注入解析和拨号，确认授权及模型服务实际所需域名。代理环境变量本身不能保证隔离。当前只用测试域名、回环监听和内存上游做 TLS 加密往返。

## 部署和复验

第二阶段独立目录为 `/opt/kf-workbuddy/studio-p4b/releases/<版本>`，独立指针为 `studio-p4b/current`。只按本次版本清单安装审核过的源码、离线用例及其必要依赖。复用[第一阶段](PREFLIGHT.md)的固定 Node 24 和 SDK 摘要。版本目录归 root 所有，仅授予普通用户读取和目录遍历权限。旧服务、各账号 HOME、工作台开关和第一阶段指针无需改变。回退只停用第二阶段独立入口或切回同目录的已验证版本。

在仓库根目录运行不依赖 SDK 的回归。使用 Node 24，允许本地 Unix 套接字和回环通信。

```sh
KF_AGENT_ENABLE_MODEL=false KF_AI_ENABLE_CHAT=false node --no-addons --no-global-search-paths \
  --test --test-concurrency=1 dev/ai-client/test/workbuddy-{studio,session,egress,native-guard,permissions,preflight-catalog,login}.test.mjs \
  dev/ai-client/test/run-workbuddy.test.mjs
```

现场使用两个一次性非特权单元，分别提供全新的私有临时目录和空 HOME。设置 `PrivateNetwork=yes`、`ProtectSystem=strict`、`ProtectHome=yes`、`NoNewPrivileges=yes`，隐藏原账号目录、旧工作进程、实际套接字和客户工程。限制内存 1 GiB、任务数 64、总时长 125 秒。

- 单元一屏蔽 SDK，执行上述用例。包含[互斥与接回](../test/workbuddy-studio.test.mjs)、[私有索引](../test/workbuddy-session.test.mjs)、[原生工具](../test/workbuddy-native-guard.test.mjs)和[网络通道](../test/workbuddy-egress.test.mjs)。
- 单元二额外禁用 IPv4 和 IPv6 套接字，并隐藏真实 CLI。使用清空后的环境，仅保留受控的 HOME、TMPDIR、LANG、TZ、PATH 和指向已核验 SDK 入口的 `KF_WB_OFFLINE_SDK`。执行 [SDK 控制测试](../test/workbuddy-sdk-control.mjs)，指定[本地模拟子进程](../test/workbuddy-control-peer.mjs)。只接受三个 initialize 和一个 interrupt，不发送用户帧，不迭代模型消息。锁定版 SDK 的 `return()` 仅发送中断。测试通过关闭标准输入并等待子进程退出验证清理。
- 两个单元均须退出成功、无残留子进程。此版本不包含 `request.mjs`，不得替换原工作进程的发布目录。

后续接入需同时发布目录侧 `src/workbuddy-provider.mjs`、`workbuddy/studio-access.mjs`、`permissions.mjs`、`protocol.mjs`，执行侧 `src/run-workbuddy.mjs`，以及工作进程侧 `worker.mjs`、`studio-slot.mjs`、`session.mjs`、`studio-control.mjs`、`egress.mjs` 与原有在线依赖。只有经过独立验证的账号进程可接触其个人凭据。实际联网登录、跨轮续接、远端中止和计费回执在本次范围之外。
<!-- end -->
