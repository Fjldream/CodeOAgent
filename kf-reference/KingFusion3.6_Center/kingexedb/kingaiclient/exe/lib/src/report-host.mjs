// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import {createRequire} from 'node:module';
import {ClientError} from './project-store.mjs';

let ExcelJS;
function workbook() {
  if (!ExcelJS) {
    const require=createRequire(import.meta.url);
    try { ExcelJS=require('exceljs'); }
    catch (error) {
      if (error.code !== 'MODULE_NOT_FOUND') throw error;
      ExcelJS=createRequire(new URL('../../../devFront/package.json',import.meta.url))('exceljs');
    }
  }
  return new ExcelJS.Workbook();
}

function validateTable(rows) {
  if (!Array.isArray(rows) || rows.length>5000) throw new ClientError(400,'报表最多 5000 行。');
  let cells=0,size=0;
  for (const row of rows) {
    if (!Array.isArray(row) || row.length>256) throw new ClientError(400,'报表最多 256 列。');
    cells+=row.length;
    for (const value of row) {
      if (value!==null && typeof value!=='boolean' && typeof value!=='string' && !Number.isFinite(value))
        throw new ClientError(400,'报表单元格仅接受简单值。');
      size+=Buffer.byteLength(String(value));
    }
  }
  if (cells>50000 || size>256*1024) throw new ClientError(413,'报表过大，请分批导出。');
}

export function printableTable({title,rows}) {
  if (typeof title !== 'string' || !title.trim() || title.length > 100) throw new ClientError(400,'请输入 1 至 100 字的打印标题。');
  validateTable(rows);
  return {title,rows};
}

export async function exportTable({rows,filename,sheetName='报表'}) {
  if (typeof filename !== 'string' || !/^[\p{L}\p{N}_][\p{L}\p{N}_ .-]{0,75}\.(?:xlsx|csv)$/u.test(filename) ||
      !Array.isArray(rows) || rows.length > 5000 || !/^[\p{L}\p{N}_ -]{1,31}$/u.test(sheetName))
    throw new ClientError(400,'请提供有效的报表文件名、工作表和行数据。');
  validateTable(rows);
  let buffer;
  if (filename.endsWith('.csv')) {
    const cell=value=>{
      if (value==null) return '';
      const text=typeof value==='string' && /^[\s]*[=+@-]/.test(value) ? "'"+value : String(value);
      return '"'+text.replaceAll('"','""')+'"';
    };
    buffer=Buffer.from('\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n'));
  } else {
    const book=workbook(), sheet=book.addWorksheet(sheetName);
    for (const row of rows) sheet.addRow(row);
    buffer=Buffer.from(await book.xlsx.writeBuffer());
  }
  return {filename,base64:buffer.toString('base64')};
}
// end
