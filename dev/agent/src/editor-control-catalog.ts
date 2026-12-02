// modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
// Native type, localized toolbox title, and the prototype used by the editor name manager.
// Field inventories are always read from the active grid, including project-specific rows.
type ControlKind = { title: string; prototype: string; family: string };
const catalog = new Map<string, ControlKind>();
const prototypes = new Map<string, ControlKind | undefined>();
function register(family: string, rows: [string, string, string][]) {
  for (const [type, title, prototype] of rows) {
    const entry = {title, prototype, family};
    catalog.set(type, entry);
    prototypes.set(prototype, prototypes.has(prototype) ? undefined : entry);
  }
}

register('ElementUI', [
  ['ElementUI_Table', '表格', 'Table'],
  ['ElementUI_Tree', '树', 'Tree'],
  ['ElementUI_Dropdown', '下拉菜单', 'Dropdown'],
  ['ElementUI_Navmenu', '导航菜单', 'ElementUI_Navmenu'],
  ['ElementUI_Button', '按钮', 'Button'],
  ['ElementUI_Radio', '单选框', 'Radio'],
  ['ElementUI_Checkbox', '多选框', 'checkbox'],
  ['ElementUI_Input', '输入框', 'input'],
  ['ElementUI_Cascader', '级联选择器', 'cascader'],
  ['ElementUI_Datetimepicker', '日期时间选择器', 'datetimepicker'],
  ['ElementUI_Timepicker', '时间选择器', 'timepicker'],
  ['ElementUI_Image', '图片', 'Image'],
  ['ElementUI_Select', '选择器', 'Select'],
  ['ElementUI_Upload', '上传', 'Upload'],
  ['ElementUI_Transfer', '穿梭框', 'Transfer'],
  ['ElementUI_Tabs', '标签页', 'Tabs'],
  ['ElementUI_Switch', '开关', 'Switch'],
  ['ElementUI_InputNumber', '计数器', 'InputNumber'],
  ['ElementUI_Tag', '标签', 'Tag'],
  ['ElementUI_Timeline', '时间线', 'Timeline'],
  ['ElementUI_Steps', '步骤条', 'Steps'],
  ['地图', '地图', 'Map'],
]);

register('EasyUI', [
  ['Spinner', '微调框', 'Spinner'],
  ['Linkbutton', '链接按钮', 'LinkButton'],
  ['Combobox', '下拉框', 'Combobox'],
  ['Calendar', '日历', 'Calendar'],
  ['NumberSpinner', '数字微调框', 'NumberSpinner'],
  ['Numberbox', '数字输入框', 'Numberbox'],
  ['TimeSpinner', '时间微调框', 'TimeSpinner'],
  ['Silder', '滑块', 'Slider'],
  ['Datagrid', '数据列表', 'Datagrid'],
  ['Propertygrid', '属性列表', 'Propertygrid'],
  ['Textbox', '文本输入框', 'Textbox'],
  ['Searchbox', '搜索输入框', 'Searchbox'],
  ['DateBox', '日期框', 'DateBox'],
  ['DateTimeBox', '日期时间框', 'DateTimeBox'],
  ['MenuButton', '菜单按钮', 'MenuButton'],
  ['ProgressBar', '进度条', 'ProgressBar'],
  ['Tree', '树结构', 'Tree'],
  ['TreeGrid', '树结构列表', 'TreeGrid'],
  ['FileBox', '文件输入框', 'FileBox'],
  ['Pagination', '分页', 'pagination'],
  ['网页容器', '网页容器', 'WebContainer'],
  ['ToolTip', '提示框', 'ToolTip'],
  ['Window', 'Windows窗', 'Window'],
  ['Dialog', '对话框', 'Dialog'],
  ['标签条', '标签条', 'Label'],
  ['RichText', '富文本框', 'RichText'],
  ['UIRadioButtonGroup', '单选框', 'UIRadioButtonGroup'],
  ['UICheckBox', '复选框', 'UICheckBox'],
  ['Combotree', '下拉树结构框', 'combotree'],
  ['Switchbutton', '开关按钮', 'Switchbutton'],
  ['Sidemenu', '侧栏菜单', 'Sidemenu'],
  ['Tagbox', '标签框', 'Tagbox'],
  ['Validatebox', '验证输入框', 'Validatebox'],
  ['ImageCarsuel', '图片轮播', 'ImageCarsuel'],
  ['自定义组件', '自定义组件', 'CustomeModel'],
]);

register('', [
  ['水平布局', '水平布局', 'HorizontalLayout'],
  ['垂直布局', '垂直布局', 'VerticalLayout'],
  ['折叠面板布局', '折叠面板布局', 'Accordion'],
  ['选项卡布局', '选项卡布局', 'Tab'],
  ['区域布局', '区域布局', 'DockingLayout'],
  ['表单布局', '表单布局', 'FormLayout'],
  ['横向垫片', '横向垫片', 'HorizontalSpacer'],
  ['纵向垫片', '纵向垫片', 'VerticalSpacer'],
  ['移动端布局', '移动端布局', 'MobileLayout'],
  ['2D_工艺流程图', '2D_工艺流程图', 'ProjectFlowChart'],
  ['3D_工艺流程图', '3D_工艺流程图', 'HT3DLayout'],
  ['实时报警窗', '报警窗', 'AlarmWindow'],
  ['实时事件窗', '事件窗', 'EventWindow'],
  ['趋势曲线', '趋势曲线', 'TrendChart'],
  ['柱状图', '柱状图', 'BarChart'],
  ['饼图', '饼图', 'PieChart'],
  ['XY曲线', 'XY曲线', 'XYChart'],
  ['CustomCharts', '自定义图表组件', 'CustomCharts'],
  ['Gantt', '甘特图', 'Gantt'],
  ['CustomeCalendar', '自定义日历组件', 'CustomeCalendar'],
]);

export function nativeControlKind(type?: string, prototype?: string) {
  return catalog.get(type ?? '') ?? prototypes.get(prototype ?? '');
}
// end
