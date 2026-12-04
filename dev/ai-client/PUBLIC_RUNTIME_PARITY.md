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
| P5 | 租户账号与组、工程角色读取，以及登记的 MQTT App。原生控件、移动端各自另列。须由对应宿主核验权限，分别提供管理员允许和普通账号拒绝两条证据。 |

## 客户端公共方法逐项对照

在本机原安装目录，编辑器清单为 `KingFusion3.6_Center/kingdevopscenter/kingclient/exe/public/javascripts/DevelopClient/libs/editor/scripteditor/km_scriptfunconfig.js`。随版帮助位于 `KingFusion3.6_Center/kingdevopscenter/gateway/help/html/客户端APP组态/函数/`，下表给出主题分类。运行实现位于 `KingFusion3.6_Node/kingexedb/kingclient/exe/public/javascripts/Common/ScriptFunction/`。

| 原生方法 | 帮助/编辑器分类 | Vue 等价入口及缺口 |
|---|---|---|
| `AckByGroupName` | KP脚本函数、其他函数 | 待接入原生按组确认。 |
| `AckByTagName` | KP脚本函数、其他函数 | KS 点确认用 acknowledgePointAlarm。报警工程使用 ackAlarmCondition，以当前源和事件 ID 重新核对条件；删除用 deleteAlarmCondition。契约通过，专用现场写入待验。 |
| `AddLinkDyn` | 其他函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `addRole` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `AsynQueryHistoryDatas` | 数据源操作函数 | 部分。queryHistory/queryRawHistory 按变量、区间与来源查原始记录；高级驱动参数待现场对照。 |
| `AuthorizeDataSourceAccess` | 数据源操作函数 | 工程变量、usePoint/usePoints、数据源登记及宿主逐次鉴权。绑定变更由工程变量管理处理。 |
| `ChangePassword` | KP脚本函数、用户操作函数 | changeMyPassword 在正式运行宿主的账号对话框操作，由 KF 校验本人身份。 |
| `ClosePage` | 页面操作函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `ClosePicture` | KP脚本函数、页面操作函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `confirmAlarm` | 数据源操作函数 | KS 点确认用 acknowledgePointAlarm。报警工程使用 ackAlarmCondition，以当前源和事件 ID 重新核对条件；删除用 deleteAlarmCondition。契约通过，专用现场写入待验。 |
| `CopyFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `CreateChartObject` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateChartObjectByLayout` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateFolder` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `CreateGraphicObject` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateGraphicObjectByLayout` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateGraphicObjectByTwoDimensionalLayout` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateMqttDeviceByModel` | MQTT格式转换APP操作函数 | changeMqttDevice 选择登记实例及其请求脚本，支持演练和确认后提交。契约验证。 |
| `CreateUIObject` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `CreateUIObjectByLayout` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `DatagridToExcel` | 文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `DeleteChartObjectByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `DeleteFiles` | 文件操作、文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `DeleteFolder` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `DeleteGraphicObjectByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `DeleteMqttDevice` | MQTT格式转换APP操作函数 | changeMqttDevice 选择登记实例及其请求脚本，支持演练和确认后提交。契约验证。 |
| `DeleteRoleObject` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `DeleteUIObjectByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `DownloadFiles` | 文件操作、文件操作函数 | projectFiles.upload/readBlob/download 处理当前账号与工程内的文件，校验大小、格式与版本。原生共享文件区另列。 |
| `exeBubbleEvent` | 其他函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `Exit` | KP脚本函数、用户操作函数 | 运行宿主提供登录框，页面可调用 logout 返回登录入口；页面内嵌原生登录控件另列。 |
| `ExportToExcel` | 导入导出、文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `fileManager` | 文件操作函数 | projectFiles 可查找、读取、列举、移动或复制私有工程文件；页面自行提供文件管理界面。 |
| `getAlarmConfig` | 数据源操作函数 | readAlarmConfig 按报警工程和点名读取配置或指定字段，listAlarmGroups 列报警组。按条件名查的原生路由在本版未注册。 |
| `GetAlarmField` | 数据源操作函数 | readAlarmConfig 按报警工程和点名读取配置或指定字段，listAlarmGroups 列报警组。按条件名查的原生路由在本版未注册。 |
| `GetAlarmFieldByTag` | 数据源操作函数 | readAlarmConfig 按报警工程和点名读取配置或指定字段，listAlarmGroups 列报警组。按条件名查的原生路由在本版未注册。 |
| `getAllLoginHistory` | 用户操作函数 | getAppLoginHistory 在当前运行 App 读取记录，跨用户范围需要管理权限。 |
| `GetChartObjectAttributeByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `getClientNumOnline` | 用户操作函数 | getClientCount 沿用 KF 原生在线数量接口。 |
| `GetCurrentAppName` | 工程操作函数 | useProjectContext，区分工程与运行实例标识。 |
| `GetCurrentPageName` | 工程操作函数 | provideCurrentPage / useCurrentPage 在 Vue 页面树内登记和读取页面名。 |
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
| `GetMqttDeviceList` | MQTT格式转换APP操作函数 | mqttDeviceDirectory 使用已登记 MQTT 转换 App 的设备或模型请求脚本。契约验证。 |
| `GetMqttDeviceModelList` | MQTT格式转换APP操作函数 | mqttDeviceDirectory 使用已登记 MQTT 转换 App 的设备或模型请求脚本。契约验证。 |
| `getProjectPath` | 工程操作函数 | useProjectContext 获取工程和实例标识，projectFiles 使用当前账号在本实例的相对路径。 |
| `GetSystimeWeek` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `GetTagField` | KP脚本函数、变量操作函数 | readFields，按来源和工程变量批量查询变量域。 |
| `GetTagValue` | 变量操作函数 | 工程变量、usePoint/usePoints、数据源登记及宿主逐次鉴权。绑定变更由工程变量管理处理。 |
| `GetUIObjectAttributeByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `GetUserInfoContent` | KP脚本函数、用户操作函数 | 部分。getCurrentUser 只返回当前账号的 id、名称及类型。 |
| `group_add` | 权限操作函数 | manageDirectory 按当前管理员身份、对象标识和预期名称操作；正式变更需确认。契约验证。 |
| `group_delete` | 权限操作函数 | manageDirectory 按当前管理员身份、对象标识和预期名称操作；正式变更需确认。契约验证。 |
| `group_list` | 权限操作函数 | listIdentityDirectory 查询已授权的用户、组或角色，只返回标识与名称。 |
| `group_modify` | 权限操作函数 | manageDirectory 按当前管理员身份、对象标识和预期名称操作；正式变更需确认。契约验证。 |
| `HidePage` | 页面操作函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `httpRequestExec` | 其他函数 | 待接入或补足对应宿主。 |
| `ImportByCsv` | 文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `ImportByExcel` | 导入导出、文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `isFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `jQuery.print` | 其他函数 | printTable 由正式宿主调用系统打印入口；现场已验入口，实际纸张输出待验。 |
| `KDBDisConnect` | KP脚本函数、其他函数 | 连接由已登记来源的原生连接池托管。客户端不持有数据库口令或池句柄。 |
| `KDBGetCellValueByFieldId` | KP脚本函数、其他函数 | querySql 返回 columns、rows，可读取 rows.length 与 rows[i][列名]。 |
| `KDBGetConnectID` | KP脚本函数、其他函数 | 连接由已登记来源的原生连接池托管。客户端不持有数据库口令或池句柄。 |
| `KDBGetDataset1` | KP脚本函数、其他函数 | querySql 支持绑定参数、受限 JOIN、分组、聚合及排序。changeSqlRow 支持单行增删改，影响行数不符会回滚。DDL、任意 SQL 和存储过程另列。 |
| `KDBGetDatasetRows` | KP脚本函数、其他函数 | querySql 返回 columns、rows，可读取 rows.length 与 rows[i][列名]。 |
| `Login` | KP脚本函数、用户操作函数 | 运行宿主提供登录框，页面可调用 logout 返回登录入口；页面内嵌原生登录控件另列。 |
| `LogOff` | KP脚本函数、用户操作函数 | 运行宿主提供登录框，页面可调用 logout 返回登录入口；页面内嵌原生登录控件另列。 |
| `LogOn` | KP脚本函数、用户操作函数 | 运行宿主提供登录框，页面可调用 logout 返回登录入口；页面内嵌原生登录控件另列。 |
| `ModifyAuthDescObjectByRole` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `ModifyMqttDeviceInfoByName` | MQTT格式转换APP操作函数 | changeMqttDevice 选择登记实例及其请求脚本，支持演练和确认后提交。契约验证。 |
| `newChangePassWord` | 用户操作函数 | changeMyPassword 在正式运行宿主的账号对话框操作，由 KF 校验本人身份。 |
| `playSound` | 其他函数 | useSound 使用浏览器音频能力，用户交互后开始，组件卸载时释放。 |
| `previewDocx` | 文件操作函数 | @kf/documents 的 readDocxParagraphs 读取 Word 正文和换行；原模板、图片和分页保真另列。 |
| `QueryAuthDescObjectByRole` | 权限操作函数 | getProjectAccess 读取当前账号在当前发布版本中匹配的工程角色与资源；不枚举其他账号的权限。 |
| `QueryRoleObject` | 权限操作函数 | getProjectAccess 读取当前账号在当前发布版本中匹配的工程角色与资源；不枚举其他账号的权限。 |
| `ReadExcelFile` | 文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `ReadJsonFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `ReadTextFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `RedisExecute` | 数据源操作函数 | queryRedis 支持规定的只读命令，changeRedis 支持单键 SET/DEL/HSET/HDEL。本机 Redis 实测。 |
| `RenameFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `requestCalculationPost` | 其他函数 | callCalculation，使用工程已登记的计算 App 和真实请求式函数名。 |
| `ResetPassword` | 用户操作函数 | resetRuntimePassword 在宿主中核对管理员和目标账号，原生临时密码仅在宿主显示。管理员现场提交待验。 |
| `roleDelete` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `roleModify` | 权限操作函数 | 待接入对应 KF 权限宿主并核对角色。 |
| `roleQuery` | 权限操作函数 | listIdentityDirectory 查询已授权的用户、组或角色，只返回标识与名称。 |
| `SaveImgWithBase64ToUpload` | 其他函数 | projectFiles.upload/readBlob/download 处理当前账号与工程内的文件，校验大小、格式与版本。原生共享文件区另列。 |
| `SearchFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `sendEmail` | 其他函数 | 待接入或补足对应宿主。 |
| `setAlarmConfig` | 数据源操作函数 | updateAlarmField 按点核对并修改单一高低限、优先级或文本，先读原值、提交后再回读；按条件名配置与其余字段待补。 |
| `SetAlarmFieldByTag` | 数据源操作函数 | Vue 使用 updateAlarmField 处理单点单字段；原生批量和扩展属性有单独范围。 |
| `SetChartObjectAttributeByName` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `SetEventConfig` | 动态创建函数 | Vue 组件、props 和响应式状态可实现页面效果。原生对象、图层标识及布局 API 待适配。 |
| `SetFieldValues` | 变量操作函数 | 部分。writeField 或 writePoint，默认演练；已实现来源创建者的真实操作路径，共享写权限与现场回读待验。 |
| `setFilePreviewUrl` | 文件操作函数 | projectFiles.readBlob 读取授权文件供页面预览；本版不提供公开文件直链。 |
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
| `SQLExecute` | 数据库操作 | querySql 支持绑定参数、受限 JOIN、分组、聚合及排序。changeSqlRow 支持单行增删改，影响行数不符会回滚。DDL、任意 SQL 和存储过程另列。 |
| `SQLExecute1` | 关系库操作函数 | querySql 支持绑定参数、受限 JOIN、分组、聚合及排序。changeSqlRow 支持单行增删改，影响行数不符会回滚。DDL、任意 SQL 和存储过程另列。 |
| `StrFromInt` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `StrRight` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `StrToInt` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `StrToReal` | KP脚本函数、其他函数 | Vue/JavaScript 标准事件、Date、String、Number。旧类型转换边界按业务校对。 |
| `subscribeAlarmMsg` | 数据源操作函数 | useAlarms 与 useAlarmTransitions；按来源读取发生、确认、恢复和删除。 |
| `SyncRedisExecute` | 数据源操作函数 | queryRedis 支持规定的只读命令，changeRedis 支持单键 SET/DEL/HSET/HDEL。本机 Redis 实测。 |
| `SyncSQLExecute` | 关系库操作函数 | querySql 支持绑定参数、受限 JOIN、分组、聚合及排序。changeSqlRow 支持单行增删改，影响行数不符会回滚。DDL、任意 SQL 和存储过程另列。 |
| `Trace` | KP脚本函数、其他函数 | 待接入或补足对应宿主。 |
| `UploadFiles` | 文件操作、文件操作函数 | projectFiles.upload/readBlob/download 处理当前账号与工程内的文件，校验大小、格式与版本。原生共享文件区另列。 |
| `user_add` | 权限操作函数 | createRuntimeUser 在宿主中创建普通账号，选择当前可用组。契约验证。 |
| `user_delete` | 权限操作函数 | manageDirectory 按当前管理员身份、对象标识和预期名称操作；正式变更需确认。契约验证。 |
| `user_list` | 权限操作函数 | listIdentityDirectory 查询已授权的用户、组或角色，只返回标识与名称。 |
| `user_modifyold` | 权限操作函数 | manageDirectory 支持用户描述修改；用户授权关系另按工程和租户分别处理。 |
| `VarRefAddress` | KP脚本函数、变量操作函数 | 工程变量、usePoint/usePoints、数据源登记及宿主逐次鉴权。绑定变更由工程变量管理处理。 |
| `WriteExcelFile` | 文件操作函数 | 部分。downloadTable 导出 XLSX/CSV。@kf/reports 可解析上传的 XLSX/CSV 和生成新工作簿，原生报表模板保真待验。 |
| `WriteJsonFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |
| `WriteTextFile` | 文件操作函数 | 部分。projectFiles 在本人当前工程内读写、列举、复制、移动和删除，文本/JSON 可互转；共享服务器文件另需授权。 |

<!-- modified by jinlong.feng at 2026-12-04 开发系统与运维中心源码同步 -->
## 手写 Vue 验收记录 · 2026-12-03

最终回归共 86 项，全部通过，跳过 0 项。测试站点的发布、部署和回退均在独立 App 完成；17:39（北京时间）回退后再次登录，运行快照和空白首页均匹配基线。本地 devFront 生产构建成功。对应的两页 Vue 源码和报警文本组件见文末手写示例。


| 环境 | 已核实的结果 |
|---|---|
| 独立测试工程的普通账号 | 本地 devFront 保存并重开两页手写 Vue。开发预览与登录后的发布页分别读写交接文件，重新打开各自下载的 XLSX，核对设备编号 P-01 和中文交接内容。两端分别上传并从个人文件区重新读出 DOCX 正文「设备维护温度 0」。 |
| 测试站点的运行权限 | 本人能读登录记录和工程角色「运行查看」。改密对话框显示本人账号，取消后仅出现一次资格核对请求，口令未变更。普通账号访问管理目录返回 403。未登记的关系库、计算 App 和报警字段来源各返回明确的来源错误。 |
| 发布与回退 | 发布页打开桌面打印入口。普通账号回退至空白基线后重新登录，核对运行快照版本和空白首页。 |
| 本机 PostgreSQL 16 | 独立临时库，手写页面贯穿开发预览和运行宿主查询。驱动验证包含参数、JOIN、聚合、零、空值、空集和单行写入。多行误命中回滚。计算响应来自本机契约样本。 |
| 本机 Redis 与驱动契约 | 真 Redis 验单键及哈希读写。MongoDB 验单文档主键约束；其他关系库驱动按用例区分，未作为 站点数据库验收。 |
| 历史与报警 | 契约覆盖批量变量域、KH 原始/定时/按条数采样、补录的时间质量字段，以及同源发生、确认、恢复、删除和迟到事件。报警操作需要当前事件、来源和权限。现场正式改写或确认仍需专用对象。 |

本次只向该测试工程提交草稿及发布版本。数据库连接器更新的是 Center 和 Node 的程序模板，各次安装的源 App 重启数均为 0。共享网关为已批准的操作路由短暂重载一次。一次智能客户端开发服务安装期间，进程快照观察到一个以原生客户端目录为工作目录的 PID 消失；其日志未记录退出原因，无法据此认定它是运行 App 或判断是否中断。最终安装的前后快照未观察到既有运行进程变化。

### 余下的通用接口与现场验收

1. **KF 数据与报警**。用专用关系库和请求式计算 App 补正向现场验证；为 KH 补录、报警条件操作和 MQTT 设备变更准备可复原对象。按点修改高低限、优先级和文本已接入，需在专用报警工程现场回读；批量配置、按组确认仍待适配。计划库、GIS 和实时对象库需要各自的宿主接口。
2. **账号与授权**。先在可清理的测试租户验管理员创建、修改及重置。租户角色写入、用户批量关联角色，以及原生工程授权对象编辑仍待适配。已发布工程的策略随工程版本保存与部署。
3. **报表与数据库扩展**。Office 模板保真、共享文件区、结构元数据、存储过程及 DDL 保留独立条目。真实纸张、非 PostgreSQL 的现场关系库和 MongoDB 实例仍待验。
4. **其他通用服务**。跨客户端消息、外部 HTTP 与邮件分别需要目标、账号及投递回执。当前页面消息限同一页面宿主。工程运维接口应按运维权限单独验收。

### 原生控件与画面宿主（单列）

按图元名称或索引访问、图层显隐、动态创建或删除原生控件、HT/视频控件、原生窗口和控件属性/事件依赖原生画面对象模型。Vue 可用组件、事件和状态实现自己的画面；执行原有图元脚本或直接控制原生画面需要专门的兼容层。

### 移动宿主（单列）

移动端 SQLite、相机和照片、GPS、设备文件与系统权限依赖移动容器。桌面浏览器和测试站点运行 App 的验收不能证明这些设备接口可用。

### 手写复验入口

报警文本的手写示例见[检修温度报警文本](test/fixtures/manual-device/AlarmText.vue)，以本机测试源执行。双页业务工程见[设备监测](test/fixtures/manual-device/App.vue)和[维修与交接](test/fixtures/manual-device/MaintenancePage.vue)。编辑器可复制的用法来自[公共能力目录](src/capability-catalog.mjs)。本轮未调用模型生成或测试代码。以下命令从仓库根目录执行，环境变量指向本机对应程序。

```sh
KF_TEST_PG_BIN=/usr/local/bin KF_AI_CHROME=/path/to/chrome node dev/ai-client/test/fixtures/manual-device/verify-postgres.cjs
KF_TEST_REDIS_BIN=/usr/local/bin/redis-server node --test dev/ai-client/test/public-redis.test.mjs
KF_AI_CHROME=/path/to/chrome node --test dev/ai-client/test/public-reports.test.mjs dev/ai-client/test/public-alarm-fields.test.mjs
node --test dev/ai-client/test/public-operations.test.mjs dev/ai-client/test/public-runtime-parity.test.mjs
```
<!-- end -->

<!-- end -->
