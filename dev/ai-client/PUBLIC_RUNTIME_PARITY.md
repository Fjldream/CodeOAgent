<!-- modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力 -->
# 原生客户端与智能客户端公共能力

核对基准为 KF 3.6 原生脚本编辑器、随版函数帮助及运行入口加载的公共脚本。下表覆盖 149 个编辑器或帮助条目。原生同步回调方法在 Vue 中可以有异步等价入口。表中的“部分”表示仍有行为、驱动或授权范围需要补齐。

## 实施顺序与验收

| 优先级 | 工作与交付条件 |
|---|---|
| P0 | 逐名定位原生宿主，与工程数据源登记、普通账号、草稿版本、实例及发布版本关联。每个新增方法须通过手写 Vue 入口。 |
| P1 | 实时值、变量域、多变量历史和 KH 采样。对同一源时间、区间和原生质量码核对，并验证换绑、空记录及权限撤回。 |
| P2 | SQL、Redis、MongoDB 和请求式计算。覆盖绑定参数、0、null、空集、原生错误，以及普通账号对未登记来源的拒绝。区分驱动契约、本机数据库和站点实际源。 |
| P3 | 点值、变量域、历史补录、报警确认与删除。每种写入分别核对目标、演练、运行授权、用户确认、原生回执及回读；用专用对象实测。 |
| P4 | 私有工程文件、报表、页面通信、打印和预览。核对用户与实例隔离、文件冲突、中文、空值、导出内容和旧版本回退。 |
| P5 | 用户和角色管理、第三方/MQTT、移动宿主以及运维能力。须由对应宿主核验权限，分别提供管理员允许和普通账号拒绝两条证据。 |

## 客户端公共方法逐项对照

在本机原安装目录，编辑器清单为 `KingFusion3.6_Center/kingdevopscenter/kingclient/exe/public/javascripts/DevelopClient/libs/editor/scripteditor/km_scriptfunconfig.js`。随版帮助位于 `KingFusion3.6_Center/kingdevopscenter/gateway/help/html/客户端APP组态/函数/`，下表给出主题分类。运行实现位于 `KingFusion3.6_Node/kingexedb/kingclient/exe/public/javascripts/Common/ScriptFunction/`。

| 原生方法 | 帮助/编辑器分类 | Vue 等价入口及缺口 |
|---|---|---|
| `AckByGroupName` | KP脚本函数、其他函数 | 待接入原生按组确认。 |
| `AckByTagName` | KP脚本函数、其他函数 | 部分。KS 按工程变量使用 acknowledgePointAlarm；报警工程条件确认与按组确认待补。 |
| `AddLinkDyn` | 其他函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `addRole` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `AsynQueryHistoryDatas` | 数据源操作函数 | 部分。queryHistory/queryRawHistory 按变量、区间与来源查原始记录；高级驱动参数待现场对照。 |
| `AuthorizeDataSourceAccess` | 数据源操作函数 | 工程变量、usePoint/usePoints、数据源登记及宿主逐次鉴权。绑定变更由工程变量管理处理。 |
| `ChangePassword` | KP脚本函数、用户操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `ClosePage` | 页面操作函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `ClosePicture` | KP脚本函数、页面操作函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `confirmAlarm` | 数据源操作函数 | 部分。KS 按工程变量使用 acknowledgePointAlarm；报警工程条件确认与按组确认待补。 |
| `CopyFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `CreateChartObject` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateChartObjectByLayout` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateFolder` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `CreateGraphicObject` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateGraphicObjectByLayout` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateGraphicObjectByTwoDimensionalLayout` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateMqttDeviceByModel` | MQTT格式转换APP操作函数 | 待接入登记的 MQTT 设备服务。 |
| `CreateUIObject` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateUIObjectByLayout` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `DatagridToExcel` | 文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `DeleteChartObjectByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `DeleteFiles` | 文件操作、文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `DeleteFolder` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `DeleteGraphicObjectByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `DeleteMqttDevice` | MQTT格式转换APP操作函数 | 待接入登记的 MQTT 设备服务。 |
| `DeleteRoleObject` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `DeleteUIObjectByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `DownloadFiles` | 文件操作、文件操作函数 | 待接入或补足对应宿主。 |
| `exeBubbleEvent` | 其他函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `Exit` | KP脚本函数、用户操作函数 | 运行宿主自带登录、退出和权限检查；自定义页面的显式登录/退出入口待补。 |
| `ExportToExcel` | 导入导出、文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `fileManager` | 文件操作函数 | 待接入或补足对应宿主。 |
| `getAlarmConfig` | 数据源操作函数 | 待接入或补足对应宿主。 |
| `GetAlarmField` | 数据源操作函数 | 待接入或补足对应宿主。 |
| `GetAlarmFieldByTag` | 数据源操作函数 | 待接入或补足对应宿主。 |
| `getAllLoginHistory` | 用户操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `GetChartObjectAttributeByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `getClientNumOnline` | 用户操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `GetCurrentAppName` | 工程操作函数 | useProjectContext，区分工程与运行实例标识。 |
| `GetCurrentPageName` | 工程操作函数 | 待接入或补足对应宿主。 |
| `GetCurrentUser` | KP脚本函数、用户操作函数 | 部分。getCurrentUser 只返回当前账号的 id、名称及类型。 |
| `GetCursorPosX` | KP脚本函数、页面操作函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `GetCursorPosY` | KP脚本函数、页面操作函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `GetFieldValues` | 变量操作函数 | readFields，按来源和工程变量批量查询变量域。 |
| `GetFilesList` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `GetGraphicObjectAttributeByIndex` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `GetGraphicObjectAttributeByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `GetGraphicObjectByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `GetGraphicObjectCount` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `GetHistoryDatasKH` | 数据源操作函数 | 部分。queryHistory/queryRawHistory 按变量、区间与来源查原始记录；高级驱动参数待现场对照。 |
| `GetHistoryDatasKH351` | 数据源操作函数 | 部分。queryHistory/queryRawHistory 按变量、区间与来源查原始记录；高级驱动参数待现场对照。 |
| `GetHistoryDatasKHEx1` | 数据源操作函数 | 部分。querySampledHistory、historyAtTimes 对应 KH 原生时间采样。 |
| `getLoginHistory` | 用户操作函数 | 部分。getLoginHistory 查询当前登录者在本实例的记录。 |
| `GetMqttDeviceList` | MQTT格式转换APP操作函数 | 待接入登记的 MQTT 设备服务。 |
| `GetMqttDeviceModelList` | MQTT格式转换APP操作函数 | 待接入登记的 MQTT 设备服务。 |
| `getProjectPath` | 工程操作函数 | 待接入或补足对应宿主。 |
| `GetSystimeWeek` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `GetTagField` | KP脚本函数、变量操作函数 | readFields，按来源和工程变量批量查询变量域。 |
| `GetTagValue` | 变量操作函数 | 工程变量、usePoint/usePoints、数据源登记及宿主逐次鉴权。绑定变更由工程变量管理处理。 |
| `GetUIObjectAttributeByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `GetUserInfoContent` | KP脚本函数、用户操作函数 | 部分。getCurrentUser 只返回当前账号的 id、名称及类型。 |
| `group_add` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `group_delete` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `group_list` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `group_modify` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `HidePage` | 页面操作函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `httpRequestExec` | 其他函数 | 待接入或补足对应宿主。 |
| `ImportByCsv` | 文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `ImportByExcel` | 导入导出、文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `isFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `jQuery.print` | 其他函数 | 待接入或补足对应宿主。 |
| `KDBDisConnect` | KP脚本函数、其他函数 | 连接由已登记来源的原生连接池托管。客户端不持有数据库口令或池句柄。 |
| `KDBGetCellValueByFieldId` | KP脚本函数、其他函数 | querySql 返回 columns、rows，可读取 rows.length 与 rows[i][列名]。 |
| `KDBGetConnectID` | KP脚本函数、其他函数 | 连接由已登记来源的原生连接池托管。客户端不持有数据库口令或池句柄。 |
| `KDBGetDataset1` | KP脚本函数、其他函数 | 部分。querySql 支持参数化 SELECT、受限 JOIN、常用聚合和排序；写 SQL、DDL 与存储过程待补。 |
| `KDBGetDatasetRows` | KP脚本函数、其他函数 | querySql 返回 columns、rows，可读取 rows.length 与 rows[i][列名]。 |
| `Login` | KP脚本函数、用户操作函数 | 运行宿主自带登录、退出和权限检查；自定义页面的显式登录/退出入口待补。 |
| `LogOff` | KP脚本函数、用户操作函数 | 运行宿主自带登录、退出和权限检查；自定义页面的显式登录/退出入口待补。 |
| `LogOn` | KP脚本函数、用户操作函数 | 运行宿主自带登录、退出和权限检查；自定义页面的显式登录/退出入口待补。 |
| `ModifyAuthDescObjectByRole` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `ModifyMqttDeviceInfoByName` | MQTT格式转换APP操作函数 | 待接入登记的 MQTT 设备服务。 |
| `newChangePassWord` | 用户操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `playSound` | 其他函数 | 待接入或补足对应宿主。 |
| `previewDocx` | 文件操作函数 | 待接入或补足对应宿主。 |
| `QueryAuthDescObjectByRole` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `QueryRoleObject` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `ReadExcelFile` | 文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `ReadJsonFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `ReadTextFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `RedisExecute` | 数据源操作函数 | 部分。queryRedis 支持指定只读命令；写命令待接。 |
| `RenameFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `requestCalculationPost` | 其他函数 | callCalculation，使用工程已登记的计算 App 和真实请求式函数名。 |
| `ResetPassword` | 用户操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `roleDelete` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `roleModify` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `roleQuery` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `SaveImgWithBase64ToUpload` | 其他函数 | 待接入或补足对应宿主。 |
| `SearchFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `sendEmail` | 其他函数 | 待接入或补足对应宿主。 |
| `setAlarmConfig` | 数据源操作函数 | 待接入或补足对应宿主。 |
| `SetAlarmFieldByTag` | 数据源操作函数 | 待接入或补足对应宿主。 |
| `SetChartObjectAttributeByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `SetEventConfig` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `SetFieldValues` | 变量操作函数 | 部分。writeField 或 writePoint，默认演练；已实现来源创建者的真实操作路径，共享写权限与现场回读待验。 |
| `setFilePreviewUrl` | 文件操作函数 | 待接入或补足对应宿主。 |
| `SetGraphicObjectAttributeByIndex` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `SetGraphicObjectAttributeByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `SetGraphicObjectPublicVariableValueByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `SetLayerVisibleByIndex` | KP脚本函数、其他函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `SetLayerVisibleByName` | KP脚本函数、其他函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `setPage` | 页面操作函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `setRoleByUserNameList` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `SetStyleConfig` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `SetTagField` | KP脚本函数、变量操作函数 | 部分。writeField 或 writePoint，默认演练；已实现来源创建者的真实操作路径，共享写权限与现场回读待验。 |
| `setTagValues` | 变量操作函数 | 部分。writeField 或 writePoint，默认演练；已实现来源创建者的真实操作路径，共享写权限与现场回读待验。 |
| `SetUIObjectAttributeByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `ShowAddRoleBox` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `ShowAlert` | 消息提示类函数 | 使用内置 Element Plus 的消息、弹窗或加载组件。 |
| `ShowLoading` | 消息提示类函数 | 使用内置 Element Plus 的消息、弹窗或加载组件。 |
| `ShowMessage` | 消息提示类函数 | 使用内置 Element Plus 的消息、弹窗或加载组件。 |
| `ShowMessageBox` | KP脚本函数、其他函数、消息提示类函数 | 使用内置 Element Plus 的消息、弹窗或加载组件。 |
| `ShowModifyRoleBox` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `ShowMsgBox` | 消息提示类函数 | 使用内置 Element Plus 的消息、弹窗或加载组件。 |
| `ShowNotification` | 消息提示类函数 | 使用内置 Element Plus 的消息、弹窗或加载组件。 |
| `ShowPage` | 页面操作函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `ShowPicture` | KP脚本函数、页面操作函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `ShowUserLinkRoleBox` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `SQLConnect` | 数据库操作 | 连接由已登记来源的原生连接池托管。客户端不持有数据库口令或池句柄。 |
| `SQLDisconnect` | 数据库操作 | 连接由已登记来源的原生连接池托管。客户端不持有数据库口令或池句柄。 |
| `SQLExecute` | 数据库操作 | 部分。querySql 支持参数化 SELECT、受限 JOIN、常用聚合和排序；写 SQL、DDL 与存储过程待补。 |
| `SQLExecute1` | 关系库操作函数 | 部分。querySql 支持参数化 SELECT、受限 JOIN、常用聚合和排序；写 SQL、DDL 与存储过程待补。 |
| `StrFromInt` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `StrRight` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `StrToInt` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `StrToReal` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `subscribeAlarmMsg` | 数据源操作函数 | useAlarms 与 useAlarmTransitions；按来源读取发生、确认、恢复和删除。 |
| `SyncRedisExecute` | 数据源操作函数 | 部分。queryRedis 支持指定只读命令；写命令待接。 |
| `SyncSQLExecute` | 关系库操作函数 | 部分。querySql 支持参数化 SELECT、受限 JOIN、常用聚合和排序；写 SQL、DDL 与存储过程待补。 |
| `Trace` | KP脚本函数、其他函数 | 待接入或补足对应宿主。 |
| `UploadFiles` | 文件操作、文件操作函数 | 待接入或补足对应宿主。 |
| `user_add` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `user_delete` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `user_list` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `user_modifyold` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `VarRefAddress` | KP脚本函数、变量操作函数 | 工程变量、usePoint/usePoints、数据源登记及宿主逐次鉴权。绑定变更由工程变量管理处理。 |
| `WriteExcelFile` | 文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `WriteJsonFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `WriteTextFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |

## 运行入口额外能力

除上述 149 项外，运行入口还有扩展方法和内部辅助函数。以下为需要独立验收的业务范围。

- 关系库的参数化增删改、表/视图元数据、存储过程、建表及结构修改。MongoDB 的集合筛选已提供 queryDocuments，写入与更新待补。Redis 的读命令已经接入，其他命令须按数据源权限分类。
- 工业库按指定时刻采样已接入。历史补录、计划库、实时对象库、GIS 查询与订阅、对象锁以及高级报警字段需要各自的原生服务。
- 个人工程内的页面消息可使用 sendPageMessage/usePageMessage。跨客户端通信、文件共享区、打印、文档预览及模板报表仍有独立宿主。
- 登录历史只查本人当前 App。租户级用户、组和角色维护、邮件和短信、移动端 SQLite/照片/GPS、HT/视频及工程运维均需对应授权和设备。

可运行的业务示例见 [监测页](test/fixtures/manual-device/App.vue) 和 [维修与交接页](test/fixtures/manual-device/MaintenancePage.vue)。接口清单及可复制示例在 [capability-catalog.mjs](src/capability-catalog.mjs)。
<!-- end -->
