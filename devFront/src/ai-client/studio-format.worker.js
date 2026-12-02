// modified by jinlong.feng at 2026-12-02 智能客户端右键与文件格式化
import { formatWithCursor } from 'prettier/standalone';
import babel from 'prettier/plugins/babel';
import estree from 'prettier/plugins/estree';
import html from 'prettier/plugins/html';
import postcss from 'prettier/plugins/postcss';
import typescript from 'prettier/plugins/typescript';

self.onmessage = async ({data}) => {
  try {
    const {formatted,cursorOffset} = await formatWithCursor(data.source, {
      filepath:data.path, parser:data.parser, cursorOffset:data.cursorOffset,
      plugins:[babel,estree,html,postcss,typescript],
      tabWidth:data.tabWidth, useTabs:data.useTabs, endOfLine:data.endOfLine, singleQuote:true, semi:false,
    });
    self.postMessage({formatted,cursorOffset});
  } catch (error) {
    self.postMessage({error:error.message});
  }
};
// end
