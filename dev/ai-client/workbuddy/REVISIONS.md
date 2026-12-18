<!-- modified by jinlong.feng at 2026-12-18 智能客户端WorkBuddy连续改稿验证 -->
# P5 第三阶段 · 连续改稿验证

<!-- modified by jinlong.feng at 2026-12-18 智能客户端开发执行稳定性重构 -->
下文保留 P5 第三阶段的试验过程与历史限制。当前源码已移除 24 回合限制，10 分预算默认在累计上报 9 分时触发预停。常规中断续改走 [P6 原任务核账与续接](../DEVELOPMENT_STABILITY.md)，历史个案的跨任务恢复流程只用于说明上次试验。
<!-- end -->

在[中型销售订单工程](PAGES.md#中型模拟业务验证)的最终确认稿上追加两次业务要求。用上一阶段验收通过的源码作为初始版本，首轮新建 WorkBuddy 会话，下一轮使用相同的私有工作区路径和 SDK 会话。真实试验只允许在本机单用户、独立模拟目录中运行，工作台没有开放该入口。

## 边界和用量

[改稿策略](revision.mjs)沿用原生文件守卫。两轮总停止阈值为 10 积分，每次最长 240 秒、连续 90 秒无进展时停止，单次最多 24 个模型回合。禁用自动重试。按提供方发送的用量回执触发停止，单次增量可能超过余额。没有最终回执时保留最近观测值和未结算标志。模型退出、正常终态、得到可用工作稿和交互验收是四个不同的判断。

- [开发入口](../test/workbuddy-sales-revise.mjs)只接受指定的六页源码摘要。目录内 `baseline/` 仅包含已核验的 src，`baseline.json` 保存该版浏览器回执，`stage/center/compiler.cjs` 需匹配原始编译器。目录权限、Node 版本和沙箱条件沿用[本机试验手册](PILOT.md)。
- [需求](../test/workbuddy-sales-requirements.mjs)先验证修改订单、取消与模拟收款，后验证客户详情和四天销售趋势。业务功能只在内存操作，不接入客户服务或支付接口。
- 常规续接由执行核心执行 followup，先核对首轮的正常终态、验收、账本和身份，再将当前版本还原到固定路径。每个阶段的派发意图只可写入一次。模型只接触本次模拟工程和明确要求，不能直接修改受保护的宿主源码。

## 本机离线复验

在仓库根目录执行。预演使用空白私有目录和上述已核验材料。新的模拟会话仅验证执行路径，不做业务推理。

```sh
node --test dev/ai-client/workbuddy/revision.test.mjs dev/ai-client/test/workbuddy-sales-accounting.test.mjs
node24 dev/ai-client/test/workbuddy-sales-revise.mjs --rehearse edit "$root"
node24 dev/ai-client/test/workbuddy-sales-revise.mjs --rehearse followup "$root"
```

上例中的 `node24` 代表本机 Node 24.19.0 可执行文件。浏览器验证需要与本机打包依赖架构一致的 Node。输入为冻结工程目录，输出为尚未创建的目录。首轮用 `--sales-edit`，次轮用 `--sales-followup`。真实模型只在另行授权的本机试验进程执行，已完成或已中断的试验不得由复验脚本自动重复派发。

```sh
node dev/ai-client/test/workbuddy-pages-preview.mjs "$root/live/edit" "$root/live/review-edit" --sales-edit
node dev/ai-client/test/workbuddy-pages-preview.mjs "$root/live/followup" "$root/live/review-followup" --sales-followup
```

[旧功能回归](../test/workbuddy-sales-preview.mjs)检查两个尺寸的列表、增删、详情、筛选、汇总和柱图。[改稿交互](../test/workbuddy-sales-edit.mjs)检查数据变动、单号保留、修改和收款取消、订单筛选、客户明细及订单跳转。[趋势检查](../test/workbuddy-sales-trend.mjs)读取同一预览里的 ECharts 实例、实际折线、日期、数值、缩放与释放。

## 中断结果的独立验收

本次首轮触发回合上限。[本机用量复核](../test/workbuddy-sales-accounting.mjs)只读取当前模拟任务精确对应的 SDK 会话文件，校对工作路径、请求摘要、连续步骤编号、模型、终止事件和累计积分，缺失或不符即停止。通过内部 reconcile 补全账本，保留失败状态。浏览器检查与人工复核通过后，单独授权的 `--accepted-edit` 入口才能基于该版本发起一次新的执行任务，续接原 SDK 会话，从总阈值扣除首轮已核实用量，不重放首轮要求。

这是单机个案恢复流程。首轮异常退出没有生成常规续接用的账号绑定记录。恢复时通过同一本机私有会话路径、会话编号、请求记录和本次 SDK 预检与派发前的登录身份复核来约束范围。缺少跨轮账号摘要比对，不能将其用于多人环境。原始会话、工程和 SDK 账号文件均不进入交付。

## 测试环境

`/opt/kf-workbuddy/studio-p5c/current/workbuddy/` 仅包含 `pages.mjs`、`revision.mjs` 和 `revision.test.mjs`。独立入口从只读版本目录执行断网策略测试，不包含实际开发、账本复核、个案恢复或浏览器验收。保留先前版本目录、入口和工作进程。
<!-- end -->
