<!-- modified by jinlong.feng at 2026-12-04 开发系统与运维中心源码同步 -->
# KF 源码推送与合并手册

每次推送从 [Fjldream/CodeOAgent 的 main 分支](https://github.com/Fjldream/CodeOAgent/tree/main) 起步。开发助手和智能客户端保留独立源码目录，开发系统和运维中心保留完整前端工程，KF 接入文件按 Center 或 Node 原始层级入库。收集范围先放宽到整条调用链，再逐项核对差异。入口调用的共享模块、配套资源、构建入口和回归样例都属于同批交付。

<!-- modified by jinlong.feng at 2026-12-12 开发助手上线准备 -->
助手试点构建与冷备工具位于 `dev/agent/ops/`。按[试点运行手册](KF_ASSISTANT_PILOT_OPERATIONS.md)核对 `devFront`、工作台、站点扩展、智能客户端模板及编译依赖。现场配置、发布目录与备份不进源码库。
<!-- end -->

## 服务和文件从哪里取

| 维护对象 | 源码范围 | 最容易遗漏的文件 |
| --- | --- | --- |
| 开发系统 | `devFront/` 整个前端工程 | `src/ai-client/` 工作台、`src/assistant/` 助手、原生客户端管理页、共享表格与对话框、路由、菜单、状态、API、语言包和静态资源。同步核对根目录 HTML、Vite 配置、依赖锁文件和 `scripts/prepare-workbench.mjs`。 |
| 运维中心 | `front/` 整个前端工程 | 从 `src/views/Main/RunningNodesManagerView/` 追到 `src/composables/runningNodesManagerMng/`、`src/utils/aiClientReleases.js`、API、状态、各语言包及 `scripts/` 测试。配套后端在 Center 的 `kingopsserver` 和 Node 的节点代理。 |
| 开发助手 | `dev/agent/` | `src/` 的服务路由、KF 接口、模型与 MCP、`smart-client-edit.ts`。同时核对 `test/`、`examples/`、`runtime-observer/`、依赖清单、锁文件、配置样例和运行说明。智能客户端复用模型时，工程端与助手端的请求结构要成对核对。 |
| 智能客户端开发态 | `dev/ai-client/center/`、`src/`、`blank/`、`template/`、`workbench/` | 工程读写、权限、改稿续跑、编译器入口、发布登记及重新部署。新建工程骨架的布局、导航、子页、样式和入口文件。编辑器工作台自身的依赖与锁文件。安装入口为 `center/install-development.mjs`。 |
| 智能客户端运行态与公用代码 | `dev/ai-client/runtime/`、`src/`、`connector/`、`center/` 中的共享桥接模块 | 登录页、授权、实例启动、文件与报表、数据源读取、SDK、连接器路由。安装入口为 `runtime/prepare.mjs`。检查它列出的全部文件以及每个新增相对导入。 |
| 本地回归与交接 | `dev/ai-client/local/`、`test/`、各服务测试目录、仓库 `scripts/` 与相关 `docs/` | 测试所引用的子组件、worker、合成数据、双端契约和新能力说明。保留测试可从仓库路径定位的参考源码。 |

当前工程、接口与测试入口见[智能客户端运行说明](../dev/ai-client/README.md)和[开发助手运行说明](../dev/agent/README.md)。前端工程根目录也属于范围，尤其留意新增的同级入口、共享组件和其他工程类型中复用的页面。

<!-- modified by jinlong.feng at 2026-12-07 模型配置与连续对话源码同步 -->
模型配置与会话切换要一起核对开发中心的 `src/components/ModelApiSettings.vue`、`ConversationModelPicker.vue`、`useConversationModel.js`，开发助手的 `src/model-connection.ts` 和智能客户端的 `src/model-catalog.mjs`、`src/model-provider.mjs`。沿 `dev/ai-client/center/start.mjs` 和 `local/start.mjs` 检查服务注册。连续改稿涉及工作台的话题上下文、助手的 `smart-client-edit.ts` 和工程服务的 `studio-dialogue.mjs`、`studio-source-reads.mjs`。将开发宿主副本与对应独立源码逐项核对。站点模型配置与凭据保存在现场的 `model-settings/`。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-07 助手与工作台实时状态源码同步 -->
核对实时处理状态时，从开发助手的 `dev/agent/src/query-activity.ts` 和智能客户端的 `dev/ai-client/src/model-progress.mjs` 分别追到两个前端入口 `devFront/src/assistant/AssistantPanel.vue`、`devFront/src/ai-client/ClientProjectStudio.vue`。两处共用 `devFront/src/assistant/QueryActivity.vue`。工作台的进度还经过 `studio-chat-progress.js` 和 `StudioChatHistory.vue`。检查 Center 开发宿主中是否包含同版 `model-progress.mjs`，并核对同轮改稿重试能否沿用已生成的候选文件。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-11 智能客户端开发态与运行态源码同步 -->
### 三维资源、订阅和运行岗位

- 三维场景要核对 `devFront/package.json` 及锁文件中的 Three.js、`src/ai-client/ProjectModels.vue` 和 `ScenePartInspector.vue`。从工作台继续追到 `dev/ai-client/workbench/image-editor.js`、`src/glb-model.mjs`、`src/scene3d.js`、`src/scene-context.mjs` 与 `dev/agent/src/smart-client-edit.ts`。客户上传的模型保存在客户工程。发布编译与浏览器离线验收见 [三维回归](../dev/ai-client/test/scene3d.test.mjs)。
- 点位订阅由 `dev/ai-client/src/point-stream.mjs` 和浏览器模块 `center/point-stream.js` 配合。核对 Center 开发服务与两处运行宿主的订阅接口、静态脚本路由和 `runtime/prepare.mjs` 文件清单。岗位设定值、报警确认和终端消息分别追到 `src/setpoint-access.mjs`、`src/alarm-source.mjs`、`src/terminal-inbox.mjs`，并检查 `runtime/host.mjs`、`runtime/data.mjs`、`src/public-operation.mjs` 与页面 SDK。
- 运维中心选择已发布工程时，从 `front/src/views/Main/RunningNodesManagerView/RunningNodesManagerDialogView/UpsertRunningNodesManagerDialog.vue` 核对工程类型映射。助手和智能客户端的调用关系见[架构图](diagrams/kf-agent-architecture.svg)和[技术调用图](diagrams/kf-agent-technical-architecture.svg)。
<!-- end -->

## KF 原目录与服务边界

下表中的路径从 KF 源码根算起。远端快照统一在路径前加 `kf-reference/`，合并回 KF 时去掉这一层。表内是查找起点。如果功能新增了服务或调用落到表外文件，把实际路径和引用关系一并补进来。

| KF 原始路径 | 取哪些文件，如何定位 |
| --- | --- |
| `KingFusion3.6_Center/kingdevopscenter/kingaiclient/exe/` | 开发宿主。由独立服务源码组装，`index.js` 的来源是 `dev/ai-client/center/entry.cjs`。保留 `center/`、`src/`、`runtime/`、`blank/` 和 `template/` 的所需源文件。 |
| `KingFusion3.6_Center/kingexedb/kingaiclient/exe/` 和 `KingFusion3.6_Node/kingexedb/kingaiclient/exe/` | 两处运行宿主。各自包含 `index.js` 及 `lib/`。入口来源是 `dev/ai-client/runtime/entry.cjs`。分别组装后按相对路径与文件哈希对照。 |
| `KingFusion3.6_Center/kingdevopscenter/gateway/` | 以实际接口前缀定位 `server/httpserver.js`、`lib/routers/`、校验规则与 `lib/services/`。工程开发代理、工程组与发布处理分属不同文件。改入口时查旧路由、注册点和处理器的删除。 |
| `KingFusion3.6_Center/kingdevopscenter/kingopsserver/exe/` | 部署与选版涉及 `lib/controllers/apps.js`、`lib/models/node_pro_app.js`、`lib/services/ai_client_release.js`、`lib/services/interface/project_service_interface.js` 及类型映射。沿调用追到文件服务的清单和版本查询。 |
| `KingFusion3.6_Center/common/` 和 `KingFusion3.6_Node/common/` | 核对 Center 的 `project-permissions/index.js` 和两端的 `projectClient/routes/projectUtil.js`。工程类型、租户、目录和共享权限的变化常跨多个服务。 |
| `KingFusion3.6_Node/kingopsproxy/exe/kingopsagent/exe/` | 节点收令、下载、校验、切换和进程启停。重点看 `lib/main_server.js`、`lib/services/commands/`、`deploy/aiClient.js`、`common/public.js` 和代理内的 `projectClient/common/projectUtil.js`。后三处均在 `lib/services/` 下。 |
| `KingFusion3.6_Center/kingexedb/kingdbconnector/exe/` 和 `KingFusion3.6_Node/kingexedb/kingdbconnector/exe/` | 成对核对 `lib/routers/api/v1/datasource_router_config.js`、`lib/controllers/controller_database.js`、`lib/services/public-read-table.js` 和 `gateway-reader.mjs`。对应的独立服务源码还包括 `dev/ai-client/connector/public-read-table.cjs`。 |
| 其他 KF 原生宿主 | 沿开发助手工具、网关路由和测试实际引用继续查 `kingclient`、`kingcalculation`、`kingioserver`、`kingalarm`、`kingdbmanager`、`kingoauth` 或文件服务。先确认属于开发态、Center 自带运行态还是 Node 运行态，再纳入实际新增、修改或删除的文件。 |

<!-- modified by jinlong.feng at 2026-12-12 计算执行回执与原生工程改造 -->
### 计算执行回执

Center 和 Node 下分别合并以下源码，保留服务原目录与现场日志通道差异。

| 目录 | 文件 |
| --- | --- |
| `KingFusion3.6_Center/kingexedb/kingcalculation/exe/lib/service/globalScriptMng/` | `scriptGuard.js`、`executionReceipt.js` |
| `KingFusion3.6_Node/kingexedb/kingcalculation/exe/lib/service/globalScriptMng/` | `scriptGuard.js`、`executionReceipt.js` |

先核对目标宿主的脚本入口、异步回调和现有日志实现，再合并调用与记录模块。同步核对 `dev/agent/src/calc-executions.ts`、`script-execution.ts`、原生页与智能客户端的追溯入口和对应测试。脱敏快照只用于比对。按 [试点运维手册](KF_ASSISTANT_PILOT_OPERATIONS.md) 逐 App 启用。实例目录、执行记录与备份留在现场。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-13 旧版数采点表兼容性核验 -->
### 旧版数采变量编辑

同时核对 `devFront/src/api/allRequest/collectionAPI.js` 和 `KingFusion3.6_Center/kingdevopscenter/kingioserver/exe/Routes/` 下的 `ProjectVarManage.js`、`RestfulManage.js`。开发服务要保留目标版本的设备缓存、分组与导入分支。合并时核对单点与批量路径，保留已有点标识和原有扩展属性。先更新数采开发服务，再切换试点前端，现场差异和验证见[兼容性记录](audits/旧版数采点表兼容性核验-20261213.md)。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-13 旧工程长测与验收归档 -->
### Linux 数采连接器与原生入口

分别检查 `KingFusion3.6_Center/` 和 `KingFusion3.6_Node/` 下的以下相对路径，按部署目标保留完整目录。

- `kingexedb/kingdbconnector/exe/lib/daos/dao_uads_ioserver.js` 涉及 Linux 实时读取的超时与单次重试。核对读写分支与两个宿主的回归。
- `kingexedb/kingclient/exe/public/extension/KingPortal_entrance.js` 各版本资源清单可能不同。试点现场移除了无对应文件的 `kmui_elementui_timepicker.js` 引用，本机原本没有该引用。先核对实际脚本响应和文件清单，保留其他入口与日期时间控件。

核对[试点现场摘要和回退范围](audits/旧工程长测与验收归档-20261213.md)。脱敏快照只用于查阅与溯源。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-14 开发助手与智能客户端源码同步 -->
### 智能客户端改稿、登录与验收

- 同步 `blank/`、`template/`、`src/login-*.mjs`、`runtime/login-fold.jpg`、工作台和两端安装脚本。默认背景是运行必需的源图片。对照新建工程的 Vue 文件、首页、布局和主题与 `src/workspace-edit.mjs` 中的出厂指纹，复验自定义样式保护。
- 在独立目录组装助手和开发宿主。用 `node dev/ai-client/src/edit-version.mjs <开发宿主目录> <助手发布目录>/dev/ai-client` 核对两个入口的改稿版本。编译生成的解析器、编译器和 `edit-version.json` 由安装流程生成。排除 `task-meters/`、`edit-checkpoints/`、现场地址、评测报告和工程记录。
- 两个工作台均需核对草稿恢复、工程记忆、计量、操作和数据验收。参见[客户端实施计划](../dev/ai-client/AGENT_RELEASE_PLAN.md)与[开发助手实施计划](KF_ASSISTANT_RELEASE_PLAN_20261212.md)。
- 旧版点表和原生登录测试使用匹配版本的完整安装目录。设置 `KF_CLIENT_INSTALL_ROOT` 指向同时包含 Center、Node 的父目录，执行 `node --test scripts/kf-collect*.test.mjs scripts/kf-client-runtime-scripts.test.mjs`。点表测试默认读取本仓库两份路由快照，驱动、模板、依赖和原生登录脚本从安装目录读取。
<!-- end -->

## 推送前怎样查全

1. **锁定比较基线。** 在开发工作区核对远端 URL，获取 `codeoagent/main`。在独立的 CodeOAgent 检出目录从该提交准备本批。记下基线 SHA 和本地取码时间。工作区自身的 `origin` 可能指向另一个仓库。
2. **先列全量候选。** 对四个产品目录，取目标分支的已收录文件与本地已跟踪、未跟踪源码的并集，逐文件比对。只有远端的一项可能是删除或改名。只有本地的一项可能是新入口、资源或依赖。单看 `git diff` 会漏掉未跟踪文件。
3. **沿业务走一遍。** 从开发中心打开工程，经过共享与授权、保存、发布、运维部署、节点启停，再到运行登录和读写。按这次功能追每一跳的路由、处理器、模型、公共模块、调用方和测试。用源码标注、发布记录和文件时间辅助发现。它们不能代替内容比对。
4. **复查被忽略的安装树。** 对目标分支已有的 KF 原路径逐项比较，并在本地 Center、Node 原树里查新增接口、工程类型和本轮修改标记。运行目录和开发目录要分别查。核对已有清单之外的新文件、被移除的旧入口，以及正式源码和宿主副本之间的对应关系。
5. **从本批源码重新组装。** 使用智能客户端说明里的开发态与两处运行态组装命令，目标指向新的暂存目录。把组装出的自有源码与来源文件做字节校验，再更新快照和[逐文件清单](../kf-reference/manifest.json)。开发编译器等可再生制品由脚本生成。实例配置、账号、业务工程、依赖目录和制品保存在现场。
6. **检查暂存内容与远端结果。** 逐条看新增、修改、删除、改名。对每个候选确认已收录、已有相同内容、已删除或所属其他任务。运行受影响服务的回归、两个前端的生产构建及源码索引检查。记录通过、跳过与失败。正常推送至 `main` 后回读远端 SHA，在该提交复核文件树和清单哈希。核对期间出现的相关新改动再做一次差异检查。

在开发工作区列出两个文件集合。下面的命令只读取文件清单。

```sh
git remote get-url codeoagent
git ls-tree -r --name-only codeoagent/main -- dev/agent dev/ai-client devFront front
git ls-files --cached --others --exclude-standard -- dev/agent dev/ai-client devFront front
```

## 合并回 KF 时如何逐文件落位

在 CodeOAgent 检出目录，用**上次已经合入 KF 的提交**与本次提交比较。下例中的两个变量由合并人填入实际 SHA。跨多个版本时，这个范围会包含中途增加后又改名的文件最终需要落地的变化。

```sh
git diff --find-renames --name-status "$KF_MERGED_SHA" "$KF_RELEASE_SHA" -- dev/agent dev/ai-client devFront front kf-reference
git ls-tree -r --name-only "$KF_RELEASE_SHA" -- dev/agent dev/ai-client devFront front kf-reference/KingFusion3.6_Center kf-reference/KingFusion3.6_Node
git show "${KF_RELEASE_SHA}:kf-reference/manifest.json"
```

- `devFront/` 与 `front/` 分别合入开发系统和运维中心的对应前端源码工程。独立服务保留 `dev/agent/`、`dev/ai-client/`。原生 KF 文件按快照记录的完整路径合入。
- 对新增文件创建对应目录。对修改文件同时比对上次合入版本、本次版本与 KF 目标分支的现有内容，保留双方各自的有效改动。对改名核对新旧两个路径。对删除从基线提交找旧文件，同时核对目标分支的路由、导入与构建引用。
- 清单的 `path` 是快照内的 KF 路径，`sha256` 是快照哈希。有来源记录的条目还给出 `sourcePath` 及 `sourceSha256`。早期条目只有快照哈希。哈希用于确认文件身份，合并基线取自上次实际合入的提交。
- 例如，节点直连取代网关运行代理时，同一批包含开发服务、运维打开入口、运行宿主、网关注册点和旧 `opsService/runtimeProxy.js` 的删除。只复制新文件会把旧代理留在 KF 源码里。

新增服务、移动安装路径或更换发布入口时，同批更新上面的映射。每次交接保留可回查的两个 SHA、文件差异和测试结果，下一次即可从已知基线继续。
<!-- end -->
