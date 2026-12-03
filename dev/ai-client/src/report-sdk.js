// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import ExcelJS from '@kf-internal/excel';

const maxCells = 50000;
function scalar(value) {
  if (value == null || ['string','number','boolean'].includes(typeof value)) return value ?? null;
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value.richText)) return value.richText.map(part=>part.text).join('');
  if (Object.hasOwn(value,'result')) return scalar(value.result);
  return value.text ?? value.error ?? null;
}

export async function readWorkbook(file, sheetName) {
  if (!(file instanceof Blob) || file.size > 2*1024*1024) throw Error('请选择 2 MiB 以内的 XLSX 文件。');
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(await file.arrayBuffer());
  const sheet = sheetName ? workbook.getWorksheet(sheetName) : workbook.worksheets[0];
  if (!sheet) throw Error('找不到工作表。');
  if (sheet.rowCount * sheet.columnCount > maxCells) throw Error('工作表超过 50000 个单元格。');
  const rows=[];
  for (let i=1;i<=sheet.rowCount;i++) {
    const row=sheet.getRow(i);
    rows.push(Array.from({length:sheet.columnCount},(_,j)=>scalar(row.getCell(j+1).value)));
  }
  return {sheet:sheet.name,sheets:workbook.worksheets.map(entry=>entry.name),rows};
}

export async function buildWorkbook(rows, sheetName='报表') {
  if (!Array.isArray(rows) || rows.length > maxCells || rows.some(row=>!Array.isArray(row)) ||
      rows.reduce((sum,row)=>sum+row.length,0)>maxCells) throw Error('请输入 50000 个单元格以内的二维表。');
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet(sheetName);
  for (const row of rows) {
    if (row.some(value=>value != null && !['boolean','string'].includes(typeof value) && !Number.isFinite(value)))
      throw Error('报表单元格只接受文本、数值、空值或布尔值。');
    sheet.addRow(row);
  }
  const buffer = await workbook.xlsx.writeBuffer();
  return new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}

export async function readCsv(file) {
  if (!(file instanceof Blob) || file.size > 2*1024*1024) throw Error('请选择 2 MiB 以内的 CSV 文件。');
  const text=(await file.text()).replace(/^\uFEFF/,'');
  const rows=[];
  let row=[], field='', quoted=false, endedQuote=false, cells=0;
  function finishField() {
    if (++cells>maxCells) throw Error('CSV 超过 50000 个单元格。');
    row.push(field);field='';endedQuote=false;
  }
  for (let i=0;i<text.length;i++) {
    const ch=text[i];
    if (quoted) {
      if (ch!=='"') field+=ch;
      else if (text[i+1]==='"') {field+='"';i++;}
      else {quoted=false;endedQuote=true;}
    } else if (ch===',') finishField();
    else if (ch==='\r' || ch==='\n') {
      if (ch==='\r' && text[i+1]==='\n') i++;
      finishField();rows.push(row);row=[];
    } else if (ch==='"' && !field && !endedQuote) quoted=true;
    else {
      if (endedQuote || ch==='"') throw Error('CSV 引号格式有误。');
      field+=ch;
    }
  }
  if (quoted) throw Error('CSV 引号未闭合。');
  if (field || row.length || endedQuote) {finishField();rows.push(row);}
  return rows;
}
// end
