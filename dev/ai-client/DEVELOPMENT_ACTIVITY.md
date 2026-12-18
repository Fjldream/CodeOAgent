<!-- modified by jinlong.feng at 2026-12-18 智能客户端实时执行过程 -->
<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
# P8 第二阶段 · WorkBuddy 编译反馈与开发进度
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
在[原 AI 开发对话](workbuddy/WORKBENCH.md)选择 WorkBuddy 并确认发送。执行期间默认显示最近三项，点「执行过程」可查看本轮最多 128 项。保留最近六条 WorkBuddy 说明的显示位置，其余位置按时间保留最近活动。向上查阅时自动跟随暂停，点「回到最新」可恢复。本轮结束后过程折叠，可再展开。刷新或接回任务时按原任务和轮次读取。没有记录的旧任务不补写步骤。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
## WorkBuddy 在开发时说了什么

优先显示当前会话主助手主动发出的公开文字，附上 WorkBuddy 名称和发送时间。只取正常的 assistant 文本块。文字和工具调用可能先后送达，确认同帧或随后有工具活动时才按中间消息显示。完整终稿仍按成功回执单独交付。重播、子任务、私密内容、工具参数和内部推理不进入进度。长消息显示最多 240 个字符。模型没有发出可显示的文字时，「KF 进度」根据实际操作说明当前状态。

「KF 编译反馈」单独展示当前已知的失败结果、问题总数及首个问题的位置和摘要。新一版通过编译后移除当前错误，展开后仍可查看过去的记录。旧版只有文件名的记录仍可读取。

## 模型如何获得编译结果

1. [Center](src/run-studio.mjs)把同版本的编译结果附在既有工具确认中。[调度器](src/run-scheduler.mjs)只在结果仍待定时给本次变更约 120 毫秒的等待窗口，主动查询 `inspect_preview` 约 1.2 秒。超出窗口继续返回待定，后续回执仍可更新。等待在提交队列外完成。
2. [账号进程](workbuddy/studio-run.mjs)先核对会话、序号和版本，再从 [run-feedback.mjs](src/run-feedback.mjs) 生成简短建议。每次最多提示三个新问题。缺失的相同模块会合并，匹配到唯一同名文件时提示相对路径。旧版本、编译待定和已经提示过的同一错误不会反复附加。修复后复发会重新提示。
3. 已有的 `PostToolUse` 钩子通过 `hookSpecificOutput.additionalContext` 把建议带入工具结果。WorkBuddy 决定何时修复、是否查询以及何时结束。KF 不修改模型生成的文件，不自动追加一轮，不要求回复固定格式，也不以编译通过作为下一次操作的条件。提示本身可能增加原请求的上下文用量。

## 如何解读
<!-- end -->

| 所见 | 依据 |
|---|---|
| 读取、查找、开始编辑或写入 | 账号进程本次允许的工具操作。单凭这些动作无法确认文件已改动。 |
| 已新建、修改或删除 | 工作稿提交成功，按本次提交前后的文件差异列出。应用到编辑区、保存、发布仍由用户决定。 |
| KF 工具调用 | 展示查询点表、核对绑定、请求澄清、查看预览等可识别操作。工具返回错误时单独提示。 |
| 编译、预览启动和交互检查 | 由不同回执分别确认。编译通过仍需核对画面与业务逻辑。 |
| 最近活动 | 以开发事件的时间计算，校正客户端与服务端的时间差。状态查询本身不会刷新活动时间。 |

连续一分钟没有新动作时只提示仍在查询。连接中断时保留已知状态并重新查询，恢复后继续显示同一轮结果。浏览器不根据安静时长推测完成比例、卡死原因或剩余时间，也不会自动重发开发指令。

## 执行和存储边界

- [工作进程](workbuddy/worker.mjs)只在 Center 声明支持时向现有连接附加可选活动帧。单轮最多 128 KiB。连接拥塞或活动额度已满时跳过新活动帧，无需等待额外确认。工作进程仍通过原通道提交工作稿、会话、工具结果和用量。
<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
- [活动观察器](src/run-activity.mjs)只接收支持的操作类型、工具名、安全的工程相对路径、已过滤的公开进度和归纳后的编译诊断，附加轮内序号和时间。执行过程不记录搜索参数、文件内容、原始诊断、授权信息或模型内部推理。每次续改独立计数。
<!-- end -->
- [调度器](src/run-scheduler.mjs)与[执行核心](src/run-core.mjs)复用既有任务提交和状态查询。两次提交之间的动作先从内存显示，下一次正常提交时随快照保存。服务异常退出时最后一次提交后的临时活动可能丢失。活动不增加任务版本，不刷新执行时限，不改变工作稿或核账状态。
<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
- [对话组件](../../devFront/src/ai-client/StudioRunActivity.vue)和[回执映射](../../devFront/src/ai-client/studio-run-activity.js)保留本轮记录。沿用原状态查询，即使执行版本未变也能收到新活动。执行日志不进入下一轮提示词。WorkBuddy 保留原有工具、会话和决策权，可自然说明进度。新增提示不触发独立模型请求。
<!-- end -->

## 积分

<!-- modified by jinlong.feng at 2026-12-18 智能客户端取消开发总时限 -->
统一工作台的 WorkBuddy 默认按实际用量累计，取消 10 积分上限和 9 积分预停。仍要求积分回执，跨轮累计、重复回执去重、待核账阻断和手动停止保持有效。手动停止时已发出的请求仍可能计费。旧任务不会自动重开。符合原默认策略的旧任务在结清、清理完成且绑定仍有效后可手动续改。显式预算和供应商账户限制仍有效。[取消开发总时限](../../outputs/ai-client-workbuddy-duration-20261218/README.md)后，工作台服务和 WorkBuddy 账号进程均不再按累计运行时长停止任务。继续保留 2 分钟无进展和 4 MiB 输出保护。原任务在用户明确续改时采用新策略，仍需满足进程清理与用量核对要求。详见[用量验证](../../outputs/ai-client-core-p8-20261218/budget/README.md)。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-18 智能客户端编译反馈与开发进度 -->
## 离线验证

在仓库根目录使用 Node 22 和本地前端依赖运行。单元测试和模拟工作台无需真实账号或历史工程。

```sh
node --test --test-concurrency=1 dev/ai-client/test/{run-feedback,run-activity,run-studio-bridge,studio-run-chat}.test.mjs
```

浏览器使用合成账号与模拟引擎。设置 `KF_AI_CHROME` 指向 Chromium，静态构建另设 `KF_STUDIO_RUN_DIST` 指向对应目录。下列命令各使用新的输出名。`p8b-vite` 从本机 5176 读取开发资源，接口在隔离环境中处理。

```sh
node dev/ai-client/test/p7-unified-workbench.mjs verify-local assistant p8b-vite
node dev/ai-client/test/p7-unified-workbench.mjs verify-assistant assistant p8b
node dev/ai-client/test/p7-unified-workbench.mjs verify-native native p8b
node dev/ai-client/test/p7-unified-workbench.mjs verify-legacy assistant p8b-legacy
```

本阶段的[回放函数](test/p8-feedback-replay.mjs)接收经校验的文件树、文件内容、编译事件、公开文字与工具边界和同版编译器。它不直接读取任何账号目录、启动模型或执行页面。输入材料留在工作稿所在环境中，见[43 份工作稿和原生消息的回放结果](../../outputs/ai-client-core-p8b-20261218/README.md)。

前一阶段使用 `node dev/ai-client/test/p8-activity-replay.mjs` 读取本地 P5b 基线、P5c 两轮工作稿、日志和核账记录。[该次回放](../../outputs/ai-client-core-p8-20261218/replay/p5c.json)按每轮一次工作稿提交重建。原记录缺少逐操作路径、时间和供应商最终成功回执，第二轮的结束信号由模拟引擎补入。
<!-- end -->
<!-- end -->
