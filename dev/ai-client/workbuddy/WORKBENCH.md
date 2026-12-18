<!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy工作台接入 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性 -->
# P9 · WorkBuddy 工作台试用
<!-- end -->
<!-- end -->

## 从 5176 进入

1. 在[开发中心](http://127.0.0.1:5176/#/main/client-ai-workbench?group=default)登录，用有开发权限的 KF 账号打开智能客户端的 Vue 工程。新建的模板 2 工程可直接试用。已开的页面先保留未保存的编辑，再重新打开。无需设置查询参数。
<!-- modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
2. 在「AI 开发」的输入框下方打开模型选择器。选择个人 WorkBuddy 账号下的可用模型，未绑定时按原提示完成授权。输入框下显示「按实际用量计费」。已有的对话、工程记忆、话题和账号管理都在这里。
<!-- end -->
3. 输入要求，核对外发范围，再点「确认并发送」。WorkBuddy 按个人账号计费。先用不含敏感信息的模拟数据试用。执行时可停止，也可点「发送补充」。补充留在当前页面，本轮正常结束且用量已核实后还需确认发送。停止、刷新和取消不会自动派发。
<!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性 -->
4. 看回复下方的任务状态和累计积分。需要澄清时在同一个对话里选答或补充说明。用同一账号和模型继续当前话题时，工作台优先恢复原生会话。切换模型后从编辑区开始新任务。刷新时工作台只查状态，标题旁的时钟可查找「最近任务」。
5. 右侧可看工作稿预览，点「返回草稿」可查看原编辑区。点「查看最新改动」核对文件和变量，按需对比，点「应用到编辑区」后再保存草稿。应用最新业务工作稿后即可继续输入要求，下一轮使用当前编辑区为基础。发布需单独操作。
<!-- end -->
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy会话连续性 -->
## 会话续接与构建反馈

- 应用最新业务工作稿后，工作台保存本话题对应的任务、轮次、工作稿版本和编辑区内容哈希。浏览器刷新时重新核对状态。旧版应用后没有选中任务时，只有末轮记录和编辑区源码都匹配才自动接回。未保存的编辑可能在刷新后丢失，仍需核对原工作稿。
- 发送续改时，Center 在任务锁内核对原轮次、源版本、当前草稿版本和编辑区哈希。账户绑定、原生会话和用量核对仍走原流程。保存草稿可以改变草稿版本号。编辑区有手工变化时，Center 以新编辑区作为本轮比较基准，提示新增、修改和删除的路径，超长列表省略尾部。工作目录仍按最新快照重建。工作进程自主决定何时查看源码。
- 新话题独立开发。主动从编辑区开始新任务、改用其他模型、登录页提案和历史版本另行处理。会话已失效或工作稿发生冲突时，请先核对保留的内容。系统不会自动发送替代请求。
- 首次开发或同步了不同源码时，Center 对起始版本启动本地编译，派发前最多等待 1.2 秒。未变更的工作稿沿用同版本结果。首条请求优先附上当前编译错误，慢编译仍可通过工具回执和 `inspect_preview` 查询。编辑区构建、浏览器启动和服务端编译分开标注。浏览器只提供与当前版本对应的错误类别、文件和位置，不转发堆栈。
- [两轮回放数据](../test/fixtures/p9-session-events.json)来自 2026-12-18 14:15:57、14:21:34 的同一工程。数组项依次是相对毫秒、操作和可选匿名文件序号。第一轮 27 次、第二轮 20 次读取，均涉及同一组 20 个文件。第二轮起始源码与第一轮末稿一致，原记录为两个不同会话。回放用合成源码、模拟 SDK 和模拟编译器重现工具操作，验证原会话续接和读取权限。固定输入无法估算真实模型节省的积分。

在仓库根目录执行离线回归，浏览器脚本使用临时账号和拦截后的本地接口。将 `KF_AI_CHROME` 指向 Chromium，确保本地 5176 已启动，输出名每次取新值。

```sh
node --test --test-concurrency=1 dev/ai-client/test/{run-studio-bridge,run-feedback,studio-build-feedback,studio-run-chat}.test.mjs
node dev/ai-client/test/p7-unified-workbench.mjs verify-p9 assistant p9-vite
```
<!-- end -->

## 执行过程

<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
原对话优先显示 WorkBuddy 主动发出的公开说明和时间。没有可展示的消息时「KF 进度」按实际事件归纳。「KF 编译反馈」显示问题个数和首条位置，WorkBuddy 可从工具结果获取建议，自行决定修复时机。默认展示最近三条操作，点击「执行过程」可展开本轮最多 128 条记录，优先保留最近六条原生说明。文件操作先显示授权通过的读取、查找、开始写入或开始编辑。工作稿成功保存后显示实际新增、修改或删除的文件。编译、启动、交互检查均以各自回执为准。编译通过时仍需验证业务效果。
<!-- end -->

「最近活动」只按有记录的开发事件计时。超过一分钟没有新动作会显示提示。浏览器失联会提示重新获取进度，恢复时按任务和轮次重新读取，未确认的发送不自动重试。旧任务不会补造缺失的历史。详情见[执行过程和离线回放](../DEVELOPMENT_ACTIVITY.md)。

## 积分和可用范围
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话 -->
- 新 WorkBuddy 任务由 P6 执行，模型来自原账号目录。服务端校验签名、账号归属、任务和模型版本，控制工作目录、工具、用量与进程清理。其他模型沿用各自的入口。
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限 -->
- 工作台 WorkBuddy 默认按实际用量累计，取消原有 10 积分上限及 9 积分预停。可以手动停止，在途调用仍可能产生费用，个人余额及供应商限制有效。统一工作台不设开发总时长上限。建立会话、提交新工作稿或收到有效用量更新会刷新空闲计时。连续 2 分钟无此类进展仍会触发空闲保护，单轮输出受 4 MiB 限制。仅有读取、查找或进度查询不会重置空闲计时。
<!-- end -->
- 之前因默认积分上限暂停的任务不会自动重发。已有回执结清，原进程清理完成且原会话可用时，可在原任务提交新的续改要求。服务端明确配置的其他预算仍按原规则执行。
<!-- end -->
- 停止、断流或异常退出后，如果额度未核实或进程未确认清理，仍可查看已登记的工作稿。系统不会自动派发相同指令。核账约定见 [P6 第三阶段](../DEVELOPMENT_CONSISTENCY.md)。没有可信回执时不能把未知费用填写成零。版本变化、账号重新授权、策略变化或原会话不可确认时，禁止静默切换账号与会话。
<!-- modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话 -->
- 可从草稿点选组件、使用工程原图和三维资源。参考图理解需要选择支持图片的模型。登录页外观走只读提案，静态编译器校验模板后才能应用。工作稿编译预览使用模拟数据，需另行确认业务效果。
- 工作进程可查 KF 公开能力和示例，按需查询授权范围内的点表元数据并提出绑定。应用前由工作台按当前工程再次核对。账号凭据、现场点值和内部数据源编号不进入点表工具的模型答复。模拟任务不需要查询真实点位。
<!-- end -->

## 运行结构

[Center](../center/start.mjs) 显式配置 `KF_AI_RUN_MODE=workbuddy` 后，在模板 2 的工程详情提供 `capabilities.developmentRuns`，引擎列表只有 `workbuddy`。运行接口仍为 `/api/ai-client/projects/<工程编号>/runs`。5176 使用原来的开发中心代理，工程服务由 `KF_DEV_BACKEND_ORIGIN` 指向 3.32。模型设置仍用 `/api/ai-client/model-catalog/workbuddy/*?entry=studio`。

[服务端](../src/run-studio.mjs)在任务锁内核实 KF 登录、开发权、租户策略、槽位和签名。每次续改核对绑定指纹与私有会话索引。未分配槽位或不具备权限时，预检拒绝请求。登录令牌和账号 HOME 均不写入任务回执。活跃任务持续检查工程状态并定期复核授权。单个账号已有工作时，新请求不能抢占。

[账号工作进程](worker.mjs)使用现有独立 Unix 套接字和个人目录。收到中心服务派发后，在该账号的私有目录下重建当前工作稿，使用固定的任务路径供 CLI 续接。旧调用和新开发任务共用占用锁。工作进程按序回传会话、文件增量、累计用量和预览查询，Center 落账并确认当前版本后才允许继续。服务端取消按账号、任务和轮次定位，收尾必须拿到进程回收凭据。激活时保留已有个人绑定。SDK 调用没有自动重试或额外模型复核。

实际推理需要连接供应商。网络访问沿用 3.32 个人账号工作进程所在环境。Node 文件权限、工具钩子、禁用子命令和独立系统用户限制了本地操作。匿名预检另用专门的无外网临时单元，只验证初始化、回环就绪和进程退出。

## 安装、核对和回退

从仓库根目录准备全新暂存目录。两类程序各自独立部署。别把工作进程或其 SDK 复制到 Vue 工程目录。

```sh
stage=$(mktemp -d)
node dev/ai-client/center/install-development.mjs "$stage/center"
node dev/ai-client/workbuddy/stage-studio.mjs "$stage/worker" > "$stage/worker.sha256"
(cd "$stage/worker" && shasum -a 256 -c ../worker.sha256)
```

<!-- modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
1. Center 包包含 `src/run-activity.mjs`、`src/run-feedback.mjs`、`src/run-scheduler.mjs`、`src/run-studio.mjs`、`src/run-studio-tools.mjs` 和 `workbuddy/{permissions,protocol,studio-access}.mjs`。现场通用改稿提供程序和改稿版本清单保持不动。按[源码合并手册](../../../docs/KF_SOURCE_SYNC_AND_MERGE.md)核对现场差异和开发中心的配套源文件。保留既有入口及构建模式。部署静态文件时先配置依赖资源，后切换索引。
<!-- end -->
<!-- end -->
<!-- end -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
2. 将账号工作进程的 20 个模块放在独立的版本目录，核对两端 `src/run-feedback.mjs` 的哈希一致。锁定并核对 [P4 依赖](PREFLIGHT.md)，包括受信 Node 24、SDK 0.3.313、CLI 2.191.1。模块解析应能读到该版本的受保护依赖。保持 root 管理且工作进程无写入权。单元沿用原有 `DynamicUser`、`StateDirectory`、`PrivateTmp` 和授权套接字配置。
<!-- end -->
<!-- end -->
<!-- end -->
<!-- end -->
3. 只在无活动对话、开发任务、账号授权及待处理请求时切换。为 `kf-workbuddy@.service` 的独立版本设置 `KF_WORKBUDDY_STUDIO=1`，入口为受信 Node 和新版本的 `workbuddy/worker.mjs`。为 `kf-smart-client.service` 设置 `KF_AI_RUN_MODE=workbuddy`，保留原槽位数量和模型目录。切换前备份已有单元、源码、入口索引和相关文件。仅使相应服务及其关联槽位重新加载。核对静态入口、未认证接口、任务预检和空闲槽位。
<!-- modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
4. 回退前再次确认无活动任务。还原此前的入口、服务文件与开关，重新加载服务并核对健康状态。保留个人账号目录、任务历史、绑定及用户工作稿。3.32 的改动与回退点见[编译反馈与自然语言进度部署记录](../../../outputs/ai-client-core-p8b-20261218/README.md)、[执行过程部署记录](../../../outputs/ai-client-core-p8-20261218/README.md)及[取消开发总时限记录](../../../outputs/ai-client-workbuddy-duration-20261218/README.md)。
<!-- end -->
<!-- end -->
<!-- end -->
<!-- end -->

## 离线复验

```sh
node --test --test-concurrency=1 dev/ai-client/test/run-studio-bridge.test.mjs \
  dev/ai-client/test/workbuddy-studio{,-sdk,-worker}.test.mjs
```

<!-- modified by jinlong.feng at 2026-12-18 智能客户端统一AI开发对话 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
安装前端依赖的环境还可执行 `node --test dev/ai-client/test/studio-run-chat.test.mjs`。把 `KF_AI_CHROME` 指向本机浏览器，`KF_STUDIO_RUN_DIST` 指向待验证的前端构建目录，执行 `node dev/ai-client/test/p7-unified-workbench.mjs <独立输出名> <assistant或native> p8b`。脚本以合成账号、回环服务和模拟引擎检查对话、个人模型选择、原入口、工作稿和手工保存。匿名初始化脚本 `test/workbuddy-studio-initialize.mjs` 仅在临时空 HOME、网络与现场文件隔离的测试单元内运行。不要对已绑定的账号执行初始化试验。
<!-- end -->
<!-- end -->
<!-- end -->
<!-- end -->
