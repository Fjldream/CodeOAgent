// modified by jinlong.feng at 2026-12-03 智能客户端运行态公共能力
import JSZip from '@kf-internal/zip';

// Read the main document only. Hyperlinks, macros, embedded files and external relations are never followed.
export async function readDocxParagraphs(file) {
  if (!(file instanceof Blob) || !file.size || file.size>2*1024*1024) throw Error('请选择 2 MiB 以内的 DOCX 文件。');
  const archive=await JSZip.loadAsync(await file.arrayBuffer());
  const part=archive.file('word/document.xml');
  if (!part) throw Error('文档没有 Word 正文。');
  const limit=2*1024*1024;
  if (part._data?.uncompressedSize>limit) throw Error('Word 正文过大。');
  const bytes=await new Promise((resolve,reject)=>{
    const stream=part.internalStream('uint8array');
    const chunks=[];
    let size=0;
    stream.on('data',chunk=>{
      size+=chunk.byteLength;
      if (size>limit) {stream.pause();reject(Error('Word 正文过大。'));return;}
      chunks.push(chunk);
    });
    stream.on('error',reject);
    stream.on('end',()=>resolve(new Blob(chunks)));
    stream.resume();
  });
  const text=await bytes.text();
  if (/<!DOCTYPE/i.test(text)) throw Error('不支持带自定义声明的 Word 正文。');
  const xml=new DOMParser().parseFromString(text,'application/xml');
  const namespace='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  if (xml.getElementsByTagName('parsererror').length || xml.documentElement.localName!=='document' ||
      xml.documentElement.namespaceURI!==namespace) throw Error('无法解析 Word 正文。');
  const paragraphs=Array.from(xml.getElementsByTagNameNS(namespace,'p'));
  if (paragraphs.length>20000) throw Error('段落过多，请分段查看。');
  return paragraphs.map(p=>Array.from(p.getElementsByTagNameNS(namespace,'*')).map(node=>{
    if (node.localName==='t') return node.textContent;
    if (node.localName==='tab') return '\t';
    if (node.localName==='br' || node.localName==='cr') return '\n';
    return '';
  }).join(''));
}
// end
