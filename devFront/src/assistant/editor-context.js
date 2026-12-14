// modified by jinlong.feng at 2026-11-20 KF开发助手工程上下文与证据
// Snapshot the sending tab before awaiting network or hashing.
export function createEditorSession() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return { session: Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join(''), sequence: 0 };
}
// modified by jinlong.feng at 2026-12-01 二维选区属性问答
export async function snapshotContext(entry, includePropertyPanel = false) {
  // modified by jinlong.feng at 2026-12-12 智能客户端全链路核对
  const current = entry.readSelection ? await entry.readSelection(includePropertyPanel) : entry;
// end
  const { readSelection, scriptText, label, selectionKey, ...snapshot } = current;
  // end
  if (snapshot.editor) snapshot.editor = { ...snapshot.editor };
  if (snapshot.cell) snapshot.cell = { ...snapshot.cell };
  if (typeof scriptText === 'string' && snapshot.editor && crypto.subtle) {
    const hash = async (text) => {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
      return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, '0')).join('');
    };
    const normalized = scriptText.replace(/\r\n?/g, '\n').replace(/\n+$/, '');
    snapshot.editor.digest = await hash(scriptText);
    snapshot.editor.lineDigest =
      normalized === scriptText ? snapshot.editor.digest : await hash(normalized);
  }
  return snapshot;
}
export function editorCell(sheet, row, column) {
  return typeof sheet === 'string' &&
    Number.isInteger(row) &&
    row >= 0 &&
    Number.isInteger(column) &&
    column >= 0
    ? { sheet, row, column }
    : undefined;
}
// modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
function nativeControlName(item) {
  const name = item?.name || item?.getName?.();
  return typeof name === 'string' && name.trim() && name.length <= 160 ? name : undefined;
}
// end
export function readNativePage(host, base) {
  const view = host.pageEditor?.graphicViewObj;
  const selected = view?.selectMng?.selectObj;
  if (view?.curPageOrModeName !== base.object || !Array.isArray(selected) || selected.length !== 1)
    return base;
  const item = selected[0];
  if (typeof item?.guid !== 'string' || !item.guid) return base;
  // modified by jinlong.feng at 2026-11-22 KF二维控件绑定指导
  const buttonName =
    item.showUiExtendType === 'ElementUI_Button' &&
    item.uiModelType === 35 &&
    typeof item.name === 'string' &&
    item.name.length > 0 &&
    item.name.length <= 160
      ? item.name
      : undefined;
  if (buttonName && view.page?.getObjects?.().filter((obj) => obj.name === buttonName).length !== 1)
    return base;
  return {
    ...base,
    control: item.guid,
    ...(buttonName && { buttonName }),
    // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
    label: base.object + ' / ' + (nativeControlName(item) || item.guid),
    // end
  };
  // end
}
// end
// modified by jinlong.feng at 2026-12-01 二维选区属性问答
// KMUIProperty populates this grid with the active object's localized property rows.
export function readPropertyPanel(host, selection) {
  if (!selection.control) return;
  const editor = host.pageEditor;
  const view = editor?.graphicViewObj;
  const items = view?.selectMng?.selectObj;
  // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
  if (view?.curPageOrModeName !== selection.object || items?.length !== 1 ||
      items[0].guid !== selection.control || !editor.propertyObj?.id) return;
  // end
  const item = items[0];
  try {
    // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
    const name = nativeControlName(item);
    if (!name || view.page?.getObjects?.().filter(object => nativeControlName(object) === name).length !== 1) return;
    // end
    const rows = host.$(editor.propertyObj.id).propertygrid('getRows');
    if (!Array.isArray(rows) || rows.length > 512 ||
        rows.some(row => typeof row?.name !== 'string' || row.name.length > 160 ||
          typeof row.group !== 'string' || row.group.length > 160)) return;
    const basic = rows.filter(row => row.group === (host.IDS_BASE || '基本'));
    const names = basic.filter(row => row.name === (host.IDS_ROW_NAME || '名称'));
    // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
    if (names.length !== 1 || names[0].value !== name) return;
    // end
    const type = basic.find(row => row.name === (host.IDS_STYLE || '类型'))?.value;
    if (item.showUiExtendType && type && type !== item.showUiExtendType) return;
    return {
      // modified by jinlong.feng at 2026-12-01 二维控件属性全量指导
      control: item.guid, name, type: type || item.showUiExtendType || item.prototypeName || '',
      ...(typeof item.prototypeName === 'string' && {prototypeName: item.prototypeName}),
      // end
      rows: rows.map(({group, name}) => ({group, name})),
    };
  } catch {
    // The native grid can be between selections while the editor repaints.
    return;
  }
}
// end
