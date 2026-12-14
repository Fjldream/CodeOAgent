<!-- modified by jinlong.feng at 2026-12-02 开发助手与智能客户端源码入库 -->
# KF 智能客户端

<!-- modified by jinlong.feng at 2026-12-12 智能客户端业务交互验收 -->

[Agent 上线实施计划和验收范围](AGENT_RELEASE_PLAN.md)包含交付顺序、测试范围和未覆盖项。
<!-- end -->

智能客户端的用户入口在 KF 开发中心左侧的「智能客户端 → 默认工程组」。双击工程打开开发对话和运行预览，在「代码编辑」中使用 CodinGame 工作台的文件树、分栏编辑器和问题面板。启用本地 `devFront` 的 `VITE_KF_AI_CLIENT_ENABLED=true`，工程请求经同源 `/api/ai-client/` 发送到 Vite 配置的 KF 后端，沿用当前 KF 登录态。

<!-- modified by jinlong.feng at 2026-12-04 开发系统与运维中心源码同步 -->
## 原生工程从开发到运行

KF 用工程类型 `7` 标识智能客户端。开发中心维护 Vue 源码、工程变量和运行授权，文件服务登记发布版本，运维中心把发布版本部署为节点上的 App。下图按当前工作区实现绘制。

```mermaid
flowchart LR
  A[开发中心工程组] --> B[Vue 工作台]
  M[工程模型或开发助手] -->|候选改稿| B
  %% modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口
  B -->|构建草稿| P[模拟数据或草稿联调]
  %% end
  B -->|保存| C[Center 工程草稿 revision]
  C -->|发布| D[文件服务登记 releaseId]
  D -->|运维选择节点与 App| E[节点代理部署]
  E --> F[运行宿主 appId]
  F -->|运行账号登录| G[已部署的 Vue 页面]
  G -->|通过宿主读绑定| H[KF 数据源与报警实例]
```

| 环节 | 维护时从哪里查 |
| --- | --- |
| 工程入口与权限 | 在开发中心启用智能客户端后，从「智能客户端 → 工程组」打开工程。`/api/projectGroup` 提供分组，`/api/ai-client/projects` 提供列表与详情。工程组可见的账号能看到列表摘要。打开源码和协作编辑要求创建者或共享成员权限。创建者管理共享和运行人员。[正式工作台入口](../../devFront/src/ai-client/SmartClientWorkbench.vue) · [工程权限](center/project-access.mjs) |
| 手写与 AI 改稿 | 两种编辑方式共用当前内存中的工程文件。新空工程从 `src/main.js` 挂载应用，首页为 `src/views/home/HomePage.vue`。已有工程按实际引用定位。<!-- modified by jinlong.feng at 2026-12-04 智能客户端连续对话与工程工具 -->同一话题延续 OpenCode 会话。工程与预览工具可回答追问，改草稿工具接收明确的修改委托，支持文字、整页参考图和点选片段。<!-- end -->需要修改时校验工程、草稿和选区，候选稿通过编译和相应的运行检查后进入编辑区。个人对话与图片按工程和用户存储。[工作台编排](../../devFront/src/ai-client/ClientProjectStudio.vue) · [代码编辑器](workbench/README.md) · [空工程骨架](blank/application) · [改稿规划](src/workspace-edit.mjs) |
| 工程数据与预览 | 在「数据源管理」登记可访问的 KF 运行实例，在「工程变量」将页面别名绑定到实例和原始点名。Vue 通过 `@kf/client` 使用变量、趋势、报警等能力。<!-- modified by jinlong.feng at 2026-12-12 移除工作台真实KF入口 -->「模拟数据」检查草稿界面，「草稿联调」通过 Center 以开发账号读取草稿绑定，「运行登录页」预览工程的登录外观。<!-- end -->预览和正式发布共用 Vue 编译入口。[来源解析](center/binding-catalog.mjs) · [工程变量](center/project-variables.mjs) · [草稿联调](../../devFront/src/ai-client/LiveSnapshot.vue) · [发布编译入口](center/compiler-entry.js) |
| 草稿与发布 | 新原生工程的当前版本在 `sdb/<tenant>/kingaiclient/<projectId>/development/head.json`，对应源码与绑定在 `drafts/<revision>/`。保存校验前一版。首次发布经 `/api/ops/publish`，列表中的更新、撤销还校验预期发布版本。发布包冻结站点、工程描述、绑定、运行角色、来源身份和文件哈希，再由文件服务登记。[工程读写](src/project-store.mjs) · [发布与撤销](center/native-publication.mjs) |
| 运维与节点部署 | 在运维中心选择节点及 App，部署或重新部署均取该工程最近一次成功登记的发布。节点代理下载到暂存目录，核对租户、工程、版本和哈希，再切换实例目录。原先运行的 App 重新启动，停止的 App 保持停止。撤销发布后草稿和已部署实例仍可用。原生后端分别查 Center 的 `kingopsserver/exe/lib/services/ai_client_release.js` 和 Node 的 `kingopsagent/exe/lib/services/deploy/aiClient.js`。[运维节点界面](../../front/src/views/Main/RunningNodesManagerView/RunningNodesManagerEngineer.vue) · [运维选版回归](test/native-deployment-release.test.mjs) |
| 运行登录与取数 | 运维单选有操作权限、已部署且运行中的 App，通过节点 IP 和 App 端口打开。宿主校验发布包，使用 KF 登录、席位和该版本的运行查看授权。Vue 在沙箱中由宿主提供快照、历史、报警与公共操作。宿主使用运行账号做服务发现，按冻结的实例身份取数。实时值、质量和源时间来自同一条 KF 样本。部署后的页面独立于开发工作台和模型服务运行。[实例入口](runtime/host.mjs) · [运行身份](runtime/native-identity.mjs) · [来源与读取](runtime/data.mjs) · [公共能力及现场覆盖](PUBLIC_RUNTIME_PARITY.md) |

### 从现场现象追到源码

- **预览正确，运行页还是旧内容**。依次对照工程 `projectId`、已保存的 `revision`、文件服务登记的 `releaseId` 和目标 `appId` 返回的 `/installed` 版本。保存、发布、重新部署各产生一处可以核实的结果。
- **开发态有数，运行页缺数**。先查已部署包的 `bindings.json` 和 `runtime-sources.json`，再用运行账号核对来源工程、App、点名或历史区间。对照相同源时间的值与质量。多源场景逐个看来源错误。权限、坏质量、空记录和有效零值在页面上分别处理。
- **改稿中断或选错范围**。先看本轮走工程服务的 `/chat` 还是共享助手的 `/edit`，再核对发起时的 `revision`、当前文件、选区及未保存内容。生成、候选稿运行检查、用户保存分别有自己的结果。[共享模型接入](../agent/src/smart-client-edit.ts) · [候选稿检查](../../devFront/src/ai-client/delivery-review.js)
- **早期工程和本机测试台**。遇到旧工程按已有草稿位置和生命周期排查。独立测试台从 `local/start.mjs` 启动。同机试点使用节点工作进程和套接字。原生工程由 KF 节点代理及 PM2 管理实例。根目录的 `agent-app/` 属于早期工程生成项目。
<!-- end -->

## 本机运行

使用与 `devFront/node_modules` 安装架构匹配的 Node。在仓库根目录执行：

```sh
export KF_AI_LOCAL_ROOT="$(mktemp -d /tmp/kf-ai-client.XXXXXX)"
export KF_AI_DEV_TOKEN="$(openssl rand -hex 16)"
export KF_AI_RUN_TOKEN="$(openssl rand -hex 16)"
node dev/ai-client/local/start.mjs
```

本机开发台默认监听 `http://127.0.0.1:43360`。可用 `KF_AI_DEV_PORT` 更改开发台端口，或用 `0` 让系统分配。运行节点单独启动，默认使用系统分配的回环端口，可用 `KF_AI_NODE_PORT` 更改。保留 `KF_AI_LOCAL_ROOT` 并重新启动即可回读工程和部署版本。模拟数据源的内存读数与事件随进程重新开始。

1. 以开发令牌打开开发台，新建供水站工程。编辑运行页标题，保存后重新打开该工程。草稿版本和点、报警绑定可回读，源码的保存 API 同时支持模板内的 Vue 和 JS 文件。
2. 构建并发布，部署到本机测试节点，打开运行 App。运行页使用独立的运行令牌。

<!-- modified by jinlong.feng at 2026-12-03 智能客户端开发态与运行态源码同步 -->
## KF 原生开发态

在 [开发中心工作台](../../devFront/src/ai-client/) 中创建类型为 `7` 的工程。工作台经同源 KF 网关 `/api/ai-client/` 读写工程和保存草稿，经 `/api/ops/publish` 发布选定版本。[开发服务](center/) 包含工程权限、草稿存储、编译和原生发布入口。先按锁文件安装 `devFront` 的依赖，再从仓库根目录运行：

```sh
node dev/ai-client/center/install-development.mjs "$STAGING/KingFusion3.6_Center/kingdevopscenter/kingaiclient/exe"
```

将 `STAGING` 设为本地独立暂存目录。安装脚本从源码生成编译器及点位使用分析模块。KF 开发服务由 `exe/index.js <开发配置路径>` 启动。新工程的草稿位于 Center 的 `sdb/<租户>/kingaiclient/<工程ID>/development/drafts/`。部署者在本机配置工程目录、KF 原生发布文件服务和工程权限。

## KF 独立运行态

[节点运行宿主](runtime/) 包含实例启动、KF 登录与权限校验、已发布页面加载和数据桥接。Center 本机运行与独立 Node 使用同一份宿主源码。按目标节点分别在全新的暂存目录组装：

```sh
node dev/ai-client/runtime/prepare.mjs "$STAGING/KingFusion3.6_Center/kingexedb/kingaiclient/exe"
node dev/ai-client/runtime/prepare.mjs "$STAGING/KingFusion3.6_Node/kingexedb/kingaiclient/exe"
```

<!-- modified by jinlong.feng at 2026-12-04 开发系统与运维中心源码同步 -->
运维中心部署和重新部署时，按工程选用文件服务最近一次成功登记的发布版本。KF 节点代理下载、校验后切换实例。用户从运维中心打开运行中的 App，浏览器直连节点地址与 App 端口，使用该发布版本允许的 KF 账号登录。数据源、报表及运行权限见 [运行态能力对照](PUBLIC_RUNTIME_PARITY.md)。

配套原生服务按原始目录保存在 [Center 快照](../../kf-reference/KingFusion3.6_Center/) 和 [Node 快照](../../kf-reference/KingFusion3.6_Node/)。KF 站点需提供同版网关、权限、许可、运维、文件服务与节点依赖。原生模式下，工程接口 `/api/ai-client/` 转发到 KF 网关，应关闭该接口的请求和响应缓冲。
<!-- end -->

本地回归命令为 `node --test dev/ai-client/test/*.test.mjs`。各浏览器用例的启用条件见测试文件。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-04 智能客户端通用KF默认视觉 -->
对话上下文、改稿规划和页面生成共用 [KF 默认风格](src/page-style.mjs)。新界面按业务决定首屏内容，突出一个高频操作，让列表或待办尽早可见。手机使用连续白色工作面，桌面可用蓝灰背景；KF 蓝（`#0348dd`）主要用于操作、选中态及关键数据。默认风格随生成请求传入。客户指定的设计、参考图和已有工程的样式优先，点选改稿只作用于选区。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-02 智能客户端默认运行登录页 -->
### 智能客户端默认运行登录页

从运维中心打开已部署的智能客户端 App，会先看到该实例的 KF 账号登录页。取得当前工程运行权限的账号登录后，页面打开这个实例上部署的 Vue 版本。账号缺少运行权限时，表单下方会显示原因，可在原页换账号重试。运行页右上角的「退出」会返回登录页。

<!-- modified by jinlong.feng at 2026-12-12 智能客户端通用运行登录页 -->
<!-- modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页 -->
新建 Vue 工程自带 `src/views/login/LoginPage.vue`。在「AI 开发 → 运行登录页」描述修改要求，或点「编辑登录页源码」直接改文件。预览中的账号和密码框只读，可以切换等待、登录中、凭据错误和无权限四种模拟状态。保存草稿后发布，已有运行实例需要更新到该版本。

已有工程未定制时继续使用 KF 默认页。旧版 `src/login/appearance.json` 仍然生效。首次点击「生成登录页源码」或通过对话改稿时，工作台沿用已有布局、图片、颜色和文案。保存自定义 Vue 文件后，运行端优先使用此页面。登录页独立于业务路由，不需要从 App.vue 导入。

登录页支持静态 Vue 模板、普通 CSS、媒体查询、CSS 动画和工程图片，例如 `<img src="@/assets/logo.png" alt="公司标识" />`。保留一个 `<KfLoginForm title="账号登录" subtitle="请输入 KF 账号和密码" />`。可在父容器设置 `--action` 调整主色。KF 负责输入、加密提交、身份和工程权限校验、会话恢复及退出。登录页不运行项目脚本，不支持动态指令、事件、自建输入框或外部资源。发布时将校验后的页面结构、样式及所引用图片写入版本清单，登录前不会加载业务应用。
<!-- end -->
<!-- end -->
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-04 多模型 API 配置与会话切换 -->
### 在开发中心配置大模型 API

<!-- modified by jinlong.feng at 2026-12-04 局域网 Ollama 接入 -->
局域网内的 Ollama 可直接填写私有 IP 和端口，例如 `192.168.1.20:11434`。系统会保存为 `http://192.168.1.20:11434/v1`。反向代理使用其他路径时，填写完整的 OpenAI 兼容接口前缀。Ollama 需能从 Center 访问，模型 ID 填 `ollama list` 中带标签的名称。默认可留空 API Key，启用前会验证文本回复和流式工具调用。
<!-- end -->

用具有系统配置权限的 KF 账号打开「系统配置 → 大模型 API」。在「添加连接」填写接口地址、API Key 和一款或多款模型的显示名、模型 ID。可选图片输入和推理档位。点击「测试连接」，通过后启用、加入列表，指定新对话的默认模型，再点「确定」。同一租户的智能客户端和开发助手会读取这份配置。普通开发账号在对话输入框选择模型，切换从下一条消息生效；重新打开同一话题会恢复选择。

Center 自动读取工程服务已启用的 `KF_MODEL_BASE_URL`、`KF_MODEL_ID`、`KF_MODEL_API_KEY`。管理员首次打开模型管理时，开发助手也会通过已配置的可信 Center 导入自己的现有连接。相同地址、模型和凭据自动合并，已有的不同连接分别列出。现有官方 `deepseek-v4-flash` 显示为「DeepSeek Flash」，提供图片输入和低、高、最高档。启用后可在管理页更新凭据。多租户安装可用 `KF_MODEL_TENANT` 指定旧环境配置所属租户。

持久化目录为 Center 配置的 `projects/model-settings/`（本机独立模式为 `KF_AI_LOCAL_ROOT/model-settings/`）。连同签名文件按服务运行账号的私有权限备份。配置、用户选择和服务器调用凭据不进入工程发布物。现场升级使用同版的开发中心前端、智能客户端开发服务与开发助手服务，沿用既有同源代理。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景 -->
### 三维场景和自有模型

在「AI 开发」描述物体的形状、相对位置、点击行为和需要联动的工程变量。需要使用自有设备时，点输入框旁的「导入 GLB」，然后在对话里用文件名指明模型。「代码编辑 → 导入资源」也能上传，打开模型文件可单独预览和查看点中的部件。模型和页面通过右上角「保存草稿」一起保存。发布后，运行页从发布包加载引用的模型，可在离线网络环境下展示。

手写页面从 `@kf/scene3d` 导入 `Scene3D`，传入 `objects` 数组。每项使用唯一 `id`，`type` 支持 `box`、`cylinder`、`sphere`、`cone` 和 `model`。`position`、`rotation` 和 `size` 都是三个数，Y 轴向上，旋转采用弧度。基础形状的 `fill` 可绑定 0 到 1 的填充比例。GLB 使用相对路径静态导入，作为模型对象的 `src`。按 glTF 节点编号在 `parts` 中覆盖颜色或透明度，`@select` 给出对象 ID、部件编号和名称。点击空白区域清除选中；拖动旋转，滚轮或双指缩放，「复位视角」回到全景。

第一版接收自包含的 glTF 2.0 二进制模型，单个上限 8 MiB，工程模型总量上限 16 MiB。贴图请嵌入 GLB，导出时选择普通几何与 PNG/JPEG 贴图。依赖 Draco、Meshopt 或 KTX2 必需扩展的文件需要先转换。浏览器需要支持 WebGL。离线验收用例在 [scene3d.test.mjs](test/scene3d.test.mjs)，包括固定改稿回包、文件读回、发布编译及浏览器交互。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-11 智能客户端开发态与运行态源码同步 -->
### 工程配置与运行取数
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-10 工程资源列表与新建弹窗 -->
打开「工程配置 → 数据源」，点击「新建」，选择当前账号可用的数据源，添加到清单后保存到工程草稿。清单按运行实例区分同名来源，列出每个来源支持的点位、历史数据、实时报警和历史报警能力。「工程变量 → 快速添加」只枚举已加入工程且当前账号仍有权读点表的来源。分组选点、Excel 粘贴和变量换绑使用同一份清单。有变量引用的来源须先处理引用。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-10 移除工程公共能力面板 -->
实时报警和历史报警默认汇总清单中支持该能力的来源，事件携带来源名称及实例 ID。查询单个实例时，页面可以传入对应的来源 ID。部分来源故障时，页面仍可显示其他来源的记录和各源错误。趋势按工程变量的原始点名查历史，优先使用变量所属的历史源，其次使用唯一可用的历史源。有多个候选且变量来源不支持历史时，在该次查询选择来源。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-10 移除工程公共能力面板 -->
在「工程配置 → 工程变量」的变量行中，可以复制实时值引用或历史查询示例。有多个候选历史源时，可在复制查询前选择实例。工程变量行内引用和 AI 改稿共用 [Vue 公共能力清单](src/capability-catalog.mjs)。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-11 实时点位按点订阅 -->
草稿联调和节点运行页由宿主按来源及点名订阅 WebSocket，使用首包当前值和后续变化更新页面。浏览器经带身份校验的持续响应接收快照，沿用现有页面 SDK。断线显示状态，重连后重新取得首包。一次性查询仍可使用快照接口。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-13 智能客户端任务费用与故障恢复 -->
### 智能客户端改稿的用量与恢复

在「AI 开发」展开回复里的「任务累计」，可查看本轮结束时同一任务的累计输入、输出、推理、缓存读取和缓存写入，以及费用、模型调用数、执行阶段、文件和任务编号。接回前后的数字不相加。步骤重复推送只记一次。模型调用数含发起后被限流的尝试，计费用量只认回执。遇到超限可以追加一档或停止，限流倒计时结束后可继续。

工程服务和共享助手的改稿入口使用相同配置，分别由各自服务进程读取。多个实例不共用并发名额或本地账本。恢复任务需使用原入口、账号和工程，保留服务数据目录。

| 服务端环境变量 | 默认 | 含义 |
| --- | --- | --- |
| `KF_AI_TASK_CONCURRENCY` | 4 | 每个服务同时执行的任务数。同一账号在同一个服务最多运行一个任务，接回同一在途工程任务共用名额。 |
| `KF_AI_TASK_TOKEN_BUDGET` | 250000 | 每档总 token 数。收到用量后在模型步骤间检查，单次请求可能越过上限。追加时从已用量起增加一档。 |
| `KF_AI_TASK_COST_BUDGET` | 留空 | 可选的每档金额，单位与币种一致。启用后遇到费用缺失也会暂停核对。 |
| `KF_AI_TASK_CURRENCY` | USD | 可用 USD 或 CNY。已有任务不能更换币种继续累计。 |
| `KF_AI_TASK_PRICES` | 空对象 | 按上游模型 ID 配置每百万 tokens 的单价。input 和 output 必填。reasoning 缺省沿用 output，cacheRead 和 cacheWrite 缺省沿用 input。 |

以下仅演示格式，部署时应填实际合同价。

```sh
KF_AI_TASK_PRICES='{"example-model":{"input":2,"output":5,"reasoning":5,"cacheRead":0.2,"cacheWrite":2}}'
```

USD 优先采用 OpenCode 非零费用回执，缺失时按配置估算。CNY 只用配置单价，不做货币换算。没有可靠计价依据时标记「费用待核」，部分缺失时只显示已知金额。最终费用以供应商账单为准。

服务在数据目录的 `task-meters` 下按账号、工程与任务隔离账本。任务编号由工作台在首轮分配，断线、补充和修复沿用。工作台按累计快照更新显示。追加授权只对当前暂停有效。已完成文件从 `edit-checkpoints` 恢复。短期步骤回执有效期 7 天，同一账号再次访问该工程时清理过期回执，保留计量摘要和指纹。回执损坏或过期且仍需该步骤时拒绝静默重发。进程在拿到完整结果前退出时，先核对供应商账单再确认重试，未返回的上游用量无法通过本地去重推断。

本批回归用 `test/task-meter.test.mjs`、`test/meter-events.test.mjs` 和 `test/task-meter-ui.test.mjs`。工作台回归用 `test/task-meter-browser.mjs` 与 `test/task-meter-fixture.mjs`，只连接隔离的模拟任务。
<!-- end -->
