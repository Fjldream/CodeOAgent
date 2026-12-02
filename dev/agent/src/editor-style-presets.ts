// modified by jinlong.feng at 2026-12-01 二维控件样式操作指导
// KF 3.6 styleStr() preset names and scoped declarations. A trailing ! preserves native !important.
export type StyleRule = readonly [selector: string, properties: readonly string[]];
export const nativeStylePresets: Readonly<Record<string, Readonly<Record<string, readonly StyleRule[]>>>> = {
  "水平布局": {
    "设置边框": [],
    "设置背景": [["#domId", ["background-color"]]],
    "设置边框圆角": [["#domId", ["border-radius"]]],
    "设置阴影": [],
  },
  "垂直布局": {
    "设置边框": [],
    "设置背景": [["#domId", ["background-color"]]],
    "设置边框圆角": [["#domId", ["border-radius"]]],
    "设置阴影": [],
  },
  "折叠面板布局": {
    "title颜色": [["#domId > .panel > .accordion-header", ["background"]]],
    "选中title的颜色": [["#domId > .panel > .accordion-header-selected", ["background"]]],
    "背景色": [["#domId > .panel > .accordion-body", ["background!"]]],
  },
  "选项卡布局": {
    "设置边框": [],
    "设置背景": [["#domId .panel-body", ["background-color!"]]],
    "设置边框圆角": [["#domId", ["border-radius"]]],
    "设置阴影": [],
    "设置透明": [["#domId", ["background-color!"]], ["#domId>.tabs-header", ["border-color", "background-color"]], ["#domId .tabs-header ul li a", ["background", "border-color"]], ["#domId .tabs-panels", ["border-color"]], ["#domId .tabs-header ul", ["border-color"]], ["#domId .tabs-panels .panel-body.panel-body-noheader.panel-body-noborder", ["background-color!"]]],
  },
  "区域布局": {
    "标题栏颜色": [["#domId > .layout-split-north > .panel-header", ["background"]]],
    "标题位置": [],
    "配置边框": [],
    "所有边框消失": [],
    "设置某一区域颜色": [["#domId > .layout-panel-north > .panel-body", ["background!"]]],
  },
  "表单布局": {
    "设置边框": [],
    "设置背景": [["#domId", ["background-color"]]],
    "设置边框圆角": [["#domId", ["border-radius"]]],
    "设置阴影": [],
  },
  "移动端布局": {
    "设置边框": [],
    "设置背景": [["#domId", ["background-color!"]]],
    "设置边框圆角": [["#domId", ["border-radius!"]]],
    "设置阴影": [],
  },
  "2D_工艺流程图": {
    "设置边框": [],
    "设置边框圆角": [["#domId", ["border-radius"]]],
    "设置阴影": [],
  },
  "ElementUI_Table": {
    "表格header字体样式": [["#domId .el-table thead", ["color"]]],
    "单元格背景色": [["#domId .el-table th, #domId .el-table tr", ["background-color", "color"]]],
    "表格header的背景色": [["#domId .el-table__header th, #domId .el-table__header tr", ["background-color", "color"]]],
    "表格header的高度": [],
    "鼠标悬浮时高亮": [["#domId .el-table--enable-row-hover .el-table__body tr :hover", ["background"]]],
    "鼠标悬停时背景色": [["#domId .el-table--enable-row-hover .el-table__body tr:hover > td", ["background-color"]]],
  },
  "ElementUI_Tree": {
    "树的背景色、文字颜色等": [["#domId .el-tree", ["color", "background"]]],
    "树的边框设置": [],
    "树节点的文本字体大小": [["#domId .el-tree-node__content", ["font-size"]]],
    "树节点的高度、背景色": [["#domId .el-tree-node__content", ["background"]]],
    "选中节点背景色修改": [["#domId .el-tree-node.is-current > .el-tree-node__content", ["background-color!", "color"]]],
    "鼠标悬浮的当前节点": [["#domId .el-tree-node__content:hover", ["background!"]]],
  },
  "ElementUI_Dropdown": {
    "按钮的文本样式": [["#domId .el-button--primary", ["color!", "font-size!"]]],
    "按钮的边框样式": [["#domId .el-button--primary", ["border-color"]]],
    "下拉菜单展开图标颜色": [["#domId .el-icon-arrow-down::before", ["color"]]],
    "添加背景图片": [],
  },
  "ElementUI_Navmenu": {
    "SubMenu图标透明": [["#domId .el-submenu__icon-arrow:before", ["color"]]],
    "导航菜单模式为水平时隐藏滚动条": [],
    "导航菜单背景色透明、边框": [["#domId", ["background-color!"]]],
    "SubMenu标题背景色、加载自定义图片等": [["#domId .el-submenu__title", ["background-color!"]]],
    "导航菜单的子级元素高度自适应": [],
    "SubMenu宽度高度自适应、边框": [],
    "SubMenu展开title样式：背景色": [["#domId .el-submenu.is-opened .el-submenu__title", ["background-color!"]]],
    "选中菜单项的背景色": [["#domId .el-menu-item.is-active", ["background-color!"]]],
  },
  "ElementUI_Button": {
    "按钮背景色": [["#domId button", ["background"]]],
    "字体颜色和大小": [["#domId button", ["font-size", "color"]]],
    "鼠标移入背景色": [["#domId :hover", ["background", "border-color", "color"]]],
    "边框宽度、颜色": [["#domId .el-button--primary", ["border-color"]]],
    "边框变成直角": [["#domId .el-button--primary", ["border-radius"]]],
    "添加背景图片": [["#domId .el-button--primary", ["border-color", "background-color!"]]],
  },
  "ElementUI_Radio": {
    "选中选项字体颜色": [["#domId .el-radio__input.is-checked+.el-radio__label", ["color"]]],
    "字体颜色和大小": [["#domId .el-radio__label, #domId .el-radio-button__inner", ["font-size", "color"]]],
    "单选框的背景色": [["#domId .el-radio-group", ["background-color"]]],
    "选中选项的背景色、边框": [["#domId .el-radio__input.is-checked .el-radio__inner", ["border-color", "background"]]],
    "单选框选项的样式": [["#domId .el-radio__inner", ["border-radius", "background-color"]]],
  },
  "ElementUI_Checkbox": {
    "选中选项字体颜色": [["#domId .el-checkbox__input.is-checked+.el-checkbox__label", ["color"]]],
    "字体颜色和大小": [["#domId .el-checkbox", ["font-size", "color"]]],
    "多选框的背景色": [["#domId .el-checkbox-group", ["background"]]],
    "选中选项的背景色": [["#domId .el-checkbox__input.is-checked .el-checkbox__inner", ["border-color", "background"]]],
    "多选框选项的样式": [["#domId .el-checkbox__inner", ["background-color"]]],
  },
  "ElementUI_Input": {
    "字体颜色和大小": [["#domId input", ["font-size", "color"]], ["#domId textarea", ["font-size", "color"]]],
    "边框颜色": [["#domId input", ["border-color!"]], ["#domId textarea", ["border-color!"]]],
    "鼠标聚焦时边框颜色": [["#domId .el-input__inner:focus", ["border-color"]], ["#domId .el-textarea__inner:focus", ["border-color"]]],
    "背景色": [["#domId .el-input__inner", ["background-color", "color"]], ["#domId .el-textarea__inner", ["background-color", "color"]]],
  },
  "ElementUI_Cascader": {
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
    "边框颜色": [["#domId input", ["border-color!"]]],
    "背景色": [["#domId .el-input__inner", ["background-color", "color"]]],
    "图标箭头颜色": [["#domId .el-icon-arrow-down:before", ["color"]]],
  },
  "ElementUI_Datetimepicker": {
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
    "边框颜色": [["#domId input", ["border-color!"]]],
    "背景色": [["#domId .el-input__inner", ["background-color", "color"]]],
    "图标日期颜色": [["#domId .el-icon-date:before", ["color"]]],
  },
  "ElementUI_Timepicker": {
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
    "边框颜色": [["#domId input", ["border-color!"]]],
    "背景色": [["#domId .el-input__inner", ["background-color", "color"]]],
  },
  "ElementUI_Select": {
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
    "透明": [["#domId input", ["background"]]],
  },
  "ElementUI_Transfer": {
    "字体颜色和大小": [["#domId .el-transfer-panel__item .el-checkbox__label", ["font-size", "color"]]],
  },
  "ElementUI_Tabs": {
    "字体颜色和大小": [["#domId .el-tabs__item", ["font-size", "color"]]],
  },
  "ElementUI_Switch": {
    "按钮宽度自适应": [],
  },
  "ElementUI_InputNumber": {
    "字体大小": [["#domId .el-input", ["font-size"]]],
  },
  "ElementUI_Tag": {
    "字体颜色和大小": [["#domId span", ["font-size", "color"]]],
    "背景透明": [["#domId span", ["background-color"]]],
    "背景图片设置": [],
  },
  "ElementUI_Timeline": {
    "节点字体颜色": [["#domId .el-timeline-item__content", ["font-size", "color"]]],
    "时间戳字体颜色": [["#domId .el-timeline-item__timestamp", ["font-size", "color"]]],
  },
  "ElementUI_Steps": {
    "步骤条标题的样式": [["#domId .el-step__title", ["color!", "font-size!"]]],
    "步骤条描述文本样式": [["#domId .el-step__description", ["color!", "font-size!"]]],
  },
  "Spinner": {
    "透明": [["#domId input", ["background"]], ["#domId .textbox", ["background"]]],
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
  },
  "Linkbutton": {
    "透明": [["#domId #id", ["background"]]],
    "字体颜色和大小": [["#domId .l-btn-text", ["font-size", "color"]]],
    "边框": [],
    "鼠标移入移出": [],
    "背景图片添加": [],
  },
  "Combobox": {
    "透明": [["#domId input", ["background"]], ["#domId .textbox", ["background"]]],
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
  },
  "NumberSpinner": {
    "透明": [["#domId input", ["background"]], ["#domId .textbox", ["background"]], ["#domId textarea", ["background"]]],
    "字体颜色和大小": [["#domId input", ["font-size", "color"]], ["#domId textarea", ["font-size", "color"]]],
  },
  "Numberbox": {
    "透明": [["#domId input", ["background"]], ["#domId .textbox", ["background"]]],
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
  },
  "TimeSpinner": {
    "透明": [["#domId input", ["background"]], ["#domId .textbox", ["background"]]],
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
  },
  "Datagrid": {
    "表格头背景色": [["#domId .datagrid-header tr", ["background"]]],
    "表格头字体": [["#domId .datagrid-header .datagrid-cell span", ["font-size", "color"]], ["#domId .datagrid-cell-group", ["font-size", "color"]]],
    "表格头宽度": [],
    "内容背景和字体": [["#domId .datagrid-body tr:nth-child(even) td", ["background-color"]], ["#domId .datagrid-body tr:nth-child(odd) td", ["background-color", "color", "font-size"]]],
    "表格头边框": [],
    "数据边框": [],
    "自动滚动": [],
  },
  "Propertygrid": {
    "表格头背景色": [["#domId .datagrid-header tr", ["background"]]],
    "表格头字体": [["#domId .datagrid-header .datagrid-cell span", ["font-size", "color"]]],
    "表格头宽度": [],
    "属性框透明": [["#domId .panel-body", ["background"]]],
    "表格头边框": [],
    "数据边框": [],
    "属性栏字体和颜色": [["#domId .datagrid-group-title", ["color", "font-size"]]],
    "内容背景和字体": [["#domId .datagrid-body tr:nth-child(even) td", ["background-color"]], ["#domId .datagrid-body tr:nth-child(odd) td", ["background-color", "color", "font-size"]]],
  },
  "Textbox": {
    "字体颜色和大小": [["#domId input", ["font-size", "color"]], ["#domId textarea", ["font-size", "color"]]],
  },
  "DateBox": {
    "透明": [["#domId input", ["background"]], ["#domId .textbox", ["background"]]],
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
  },
  "DateTimeBox": {
    "透明": [["#domId input", ["background"]], ["#domId .textbox", ["background"]]],
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
  },
  "ProgressBar": {
    "进度条颜色": [["#domId .progressbar-value .progressbar-text", ["background"]]],
    "进度条文字颜色": [["#domId .progressbar-text", ["color"]]],
    "进度条文字大小": [["#domId .progressbar-text", ["font-size"]]],
  },
  "Tree": {
    "树节点颜色": [],
    "树节点字体": [["#domId .tree-title", ["font-size"]]],
    "树节点间距": [],
  },
  "TreeGrid": {
    "表格头背景色": [["#domId .datagrid-header tr", ["background"]]],
    "表格头字体": [["#domId .datagrid-header .datagrid-cell span", ["font-size", "color"]]],
    "表格头宽度": [],
    "表格头边框": [],
    "数据边框": [],
  },
  "FileBox": {
    "透明": [["#domId input", ["background"]], ["#domId .textbox", ["background"]]],
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
  },
  "Window": {
    "标题框透明": [["#domId .window", ["background"]], ["#domId .window-shadow", ["background"]]],
    "内容框透明": [["#domId .window, #domId .window .window-body", ["background"]], ["#domId .window-shadow", ["background"]]],
  },
  "Dialog": {
    "标题框透明": [["#domId .window", ["background"]], ["#domId .window-shadow", ["background"]]],
    "内容框透明": [["#domId .window", ["background"]], ["#domId .window-body", ["background"]], ["#domId .window-shadow", ["background"]]],
    "工具栏透明": [["#domId .dialog-toolbar", ["background"]], ["#domId .window-shadow", ["background"]]],
    "按钮栏透明": [["#domId .dialog-button", ["background"]], ["#domId .dialog-button .l-btn", ["background"]], ["#domId .window-shadow", ["background"]]],
  },
  "Combotree": {
    "透明": [["#domId input", ["background"]], ["#domId .textbox", ["background"]]],
    "字体颜色和大小": [["#domId input", ["font-size", "color"]]],
  },
  "Sidemenu": {
    "树节点颜色": [],
    "树节点字体": [["#domId .tree-title", ["font-size"]]],
    "树节点间距": [],
  },
  "Tagbox": {
    "字体颜色和大小": [["#domId .tagbox-label", ["color", "font-size"]]],
  },
  "ImageCarsuel": {
    "透明": [["#domId", ["background"]]],
    "边框": [],
  },
};
// end
