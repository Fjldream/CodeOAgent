# KF 参考源码

本目录仅包含 CodeOAgent 的本地回归、计算能力目录及静态源码索引所引用的 KF 已脱敏文件，保留原相对路径。[清单](manifest.json) 列出纳入路径的 SHA-256。

计算测试在隔离环境读取指定脚本样本。原生编辑器、报警、数据源和节点片段用于追溯接口。使用助手时由目标 KF Center 提供实际 API 和原生编辑器服务。

<!-- modified by jinlong.feng at 2026-12-02 开发助手与智能客户端源码推送 -->
本次同步了开发助手和智能客户端使用的 Center 工程权限、网关监视和运维服务源码。清单覆盖本仓库收录的文件。
<!-- end -->

<!-- modified by jinlong.feng at 2026-12-03 智能客户端开发态与运行态源码同步 -->
## 智能客户端原生服务

[开发态](KingFusion3.6_Center/kingdevopscenter/kingaiclient/exe/) 保存开发服务的源码快照。[Center 运行态](KingFusion3.6_Center/kingexedb/kingaiclient/exe/) 和 [Node 运行态](KingFusion3.6_Node/kingexedb/kingaiclient/exe/) 对应同一运行宿主的两个安装位置。两端使用 [服务源目录](../dev/ai-client/) 和组装脚本生成，编译器在组装时生成。

本次纳入的原生文件在清单中记录来源路径 `sourcePath`、来源哈希 `sourceSha256` 和快照哈希 `sha256`。网关、权限、文件传输、运维、数据连接器与节点代理依照同版 KF 安装的原始层级定位。
<!-- end -->
