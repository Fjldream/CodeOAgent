// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {exportTable} from '../src/report-host.mjs';

test('主机生成 XLSX 和 CSV，数值零、双引号、换行保留，文本公式按文字导出',async()=>{
  const rows=[['点名','读数'],['a,"b"\nc',0],['=1+2',null]];
  const csv=await exportTable({filename:'班报.csv',rows});
  const text=Buffer.from(csv.base64,'base64').toString();
  assert(text.includes('"a,""b""\nc","0"'));assert(text.includes('"\'=1+2"'));
  const xlsx=await exportTable({filename:'班报.xlsx',rows});
  const {Workbook}=createRequire(new URL('../../../devFront/package.json',import.meta.url))('exceljs');
  const book=new Workbook();await book.xlsx.load(Buffer.from(xlsx.base64,'base64'));
  const sheet=book.getWorksheet('报表');assert.equal(sheet.getCell('B2').value,0);
  assert.equal(sheet.getCell('A2').value,rows[1][0]);assert.equal(sheet.getCell('A3').value,'=1+2');
  await assert.rejects(exportTable({filename:'档案.xlsx',rows:[[{formula:'abc'}]]}));
});

test('手写页在生产沙箱编译器里读写工作簿与多行 CSV', {skip:!process.env.KF_AI_CHROME},async t=>{
  const temp=mkdtempSync(join(tmpdir(),'kf-sheet-view-'));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  const compiler=join(temp,'compiler.cjs');
  execFileSync(process.execPath,[fileURLToPath(new URL('../center/prepare-compiler.mjs',import.meta.url)),compiler]);
  const {buildPreviewDocument}=createRequire(import.meta.url)(compiler);
  const JSZip=createRequire(new URL('../../../devFront/package.json',import.meta.url))('jszip');
  const doc=new JSZip();
  doc.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>温度</w:t><w:br/><w:t>0</w:t></w:r></w:p></w:body></w:document>');
  const docBytes=JSON.stringify(Array.from(await doc.generateAsync({type:'uint8array'})));
  const src={'src/main.js':`import {readWorkbook,buildWorkbook,readCsv} from '@kf/reports'
    import {readDocxParagraphs} from '@kf/documents'
    const paragraphs=await readDocxParagraphs(new Blob([new Uint8Array(${docBytes})]));
    const result=await readWorkbook(await buildWorkbook([['Tag', '值'],['设备',0]]));
    const csv=await readCsv(new Blob(['A,"B\\nB"']));
    document.querySelector('#app').innerText=JSON.stringify([result.rows,csv,paragraphs]);`};
  const made=buildPreviewDocument(src,'test',{},{});assert.deepEqual(made.issues,[]);
  const {chromium,expect}=createRequire(new URL('../../../agent-app/package.json',import.meta.url))('@playwright/test');
  const browser=await chromium.launch({executablePath:process.env.KF_AI_CHROME});
  t.after(()=>browser.close());
  const page=await browser.newPage();
  await page.route('http://127.0.0.1/report-check',route=>route.fulfill({contentType:'text/html',body:'<iframe sandbox="allow-scripts"></iframe>'}));
  await page.goto('http://127.0.0.1/report-check');
  await page.locator('iframe').evaluate((frame,html)=>{frame.srcdoc=html},made.html);
  await expect(page.frameLocator('iframe').locator('#app')).toHaveText(JSON.stringify([[['Tag','值'],['设备',0]],[['A','B\nB']],['温度\n0']]),{timeout:12000});
});
// end
