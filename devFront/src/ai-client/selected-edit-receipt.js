// modified by jinlong.feng at 2026-12-03 参考图区域接入工程数据
import {applySelectedDataEdit} from '../../../dev/ai-client/src/selected-data-edit.mjs';
import {elementRange} from './element-locations.js';
import {selectedSetupContext} from './variable-usage.js';

export function checkSelectedDataReceipt(input, reply) {
  const receipt = reply.selectedDataEdit;
  const instance = input.workspace?.selectedInstance;
  const file = input.file;
  if (!receipt || !reply.workspaceResult || !input.selection || reply.file !== file ||
      Object.keys(reply.files || {}).length || Object.entries(reply.updated || {}).some(([name,source]) =>
        name !== file || source !== reply.source) ||
      (receipt.guardExpression || '') !== (instance?.guardExpression || '') ||
      (instance?.instanceCount > 1 && !receipt.guardExpression) ||
      (receipt.regionElementId !== undefined && receipt.regionElementId !== instance?.regionElementId) ||
      receipt.setupEnd !== selectedSetupContext(file,input.source).setupEnd) {
    throw Error('改稿回执与点选卡片或原组件脚本不一致，已保留当前草稿。');
  }
  const leaf = elementRange(file,input.source,input.selection);
  const region = receipt.regionElementId ? elementRange(file,input.source,receipt.regionElementId) : leaf;
  if (region.start > leaf.start || region.end < leaf.end ||
      applySelectedDataEdit(input.source,region,receipt) !== reply.source) {
    throw Error('本轮改动超出了选中区域及其数据读取脚本，已保留当前草稿。');
  }
}
// end
