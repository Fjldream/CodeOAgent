// modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
const frontend = createRequire(new URL('../../../devFront/package.json', import.meta.url));
const signature = /^modified by jinlong\.feng at \d{4}-\d{2}-\d{2}(?:\s+.*)?$/iu;

// Read actual comment tokens, never strings, attributes, template literals or CSS content.
function annotations(file, source, fragment) {
  const tokens = [];
  const usage = existsSync(new URL('../center/point-usage.cjs',import.meta.url))
    ? require('../center/point-usage.cjs') : {};
  function block(kind, text, offset = 0) {
    const stack = [];
    function comment(value, from, to, syntax) {
      const label = value.trim();
      if (signature.test(label)) {
        const token = {start:offset+from, end:offset+to, syntax};
        tokens.push(token);
        stack.push(token);
      } else if (label === 'end' && stack.at(-1)?.syntax === syntax) {
        stack.pop().closing = {start:offset+from,end:offset+to};
      }
    }
    if (kind === 'script') {
      const parse = usage.babelParse || frontend('@vue/compiler-sfc').babelParse;
      for (const node of parse(text,{sourceType:'module',plugins:['typescript']}).comments)
        comment(node.value,node.start,node.end,node.type);
    } else if (kind === 'style') {
      const parse = usage.parseCss || frontend('postcss').parse;
      parse(text).walkComments(node => comment(node.text,node.source.start.offset,node.source.end.offset,'css'));
    } else {
      const parse = existsSync(new URL('../center/login-parser.cjs',import.meta.url))
        ? require('../center/login-parser.cjs').parse : frontend('@vue/compiler-dom').parse;
      function visit(node) {
        if (node.type === 3) comment(node.content,node.loc.start.offset,node.loc.end.offset,'html');
        else if ((node.tag === 'script' || node.tag === 'style') && node.children?.length) {
          const {source,start} = node.children[0].loc;
          if (/modified by jinlong\.feng/i.test(source)) block(node.tag,source,start.offset);
        } else for (const child of node.children || []) visit(child);
      }
      visit(parse(text,{parseMode:fragment ? 'base' : 'sfc',comments:true}));
    }
  }
  block(file.endsWith('.js') ? 'script' : file.endsWith('.css') ? 'style' : 'vue',source);
  return tokens;
}

// Only process proposed AI code, before selection checks and checkpoints. Never rewrite a saved draft.
export function generatedSource(file, source, previous = '', fragment = false) {
  if (typeof source !== 'string' || !/modified by jinlong\.feng at /i.test(source) ||
      !/\.(?:vue|js|css)$/.test(file)) return source;
  const existing = new Map();
  const removals = [];
  try {
    if (/modified by jinlong\.feng at /i.test(previous)) {
      for (const token of annotations(file,previous,fragment)) {
        const key = previous.slice(token.start,token.end);
        existing.set(key,(existing.get(key) || 0)+1);
      }
    }
    for (const token of annotations(file,source,fragment)) {
      const key = source.slice(token.start,token.end);
      if (existing.get(key)) existing.set(key,existing.get(key)-1);
      else {
        removals.push(token);
        if (token.closing) removals.push(token.closing);
      }
    }
  } catch {
    // Do not guess token offsets in incomplete code. Normal syntax and build checks still apply.
    return source;
  }
  for (const {start,end} of removals.sort((a,b)=>b.start-a.start)) {
    const line = source.lastIndexOf('\n',start-1)+1;
    const newline = source.indexOf('\n',end);
    const limit = newline < 0 ? source.length : newline+1;
    if (!source.slice(line,start).trim() && !source.slice(end,limit).trim()) {
      const before = source.slice(0,line);
      source = (newline < 0 ? before.replace(/\r?\n$/,'') : before)+source.slice(limit);
    } else {
      const gap = /\S/.test(source[start-1] || '') && /\S/.test(source[end] || '') &&
        !source.startsWith('<!--',start) ? ' ' : '';
      source = source.slice(0,start)+gap+source.slice(end);
    }
  }
  return source;
}
// end
