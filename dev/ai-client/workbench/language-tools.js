// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
import { CompletionItemKind as item } from '@codingame/monaco-vscode-api/vscode/vs/editor/common/languages';
import '@codingame/monaco-vscode-api/vscode/vs/editor/contrib/suggest/browser/suggestController';
import '@codingame/monaco-vscode-api/vscode/vs/editor/contrib/parameterHints/browser/parameterHints';
import '@codingame/monaco-vscode-api/vscode/vs/editor/contrib/format/browser/formatActions';
import CompletionWorker from '../../../devFront/src/ai-client/studio-completion.worker.js?worker';
import FormatWorker from '../../../devFront/src/ai-client/studio-format.worker.js?worker';
import { projectPath, folder } from './project-files.js';

const kinds = {
  method:item.Method, function:item.Function, property:item.Property, getter:item.Property, setter:item.Property,
  class:item.Class, interface:item.Interface, module:item.Module, keyword:item.Keyword, file:item.File,
  event:item.Event, const:item.Constant, alias:item.Reference, parameter:item.Variable,
};

export function installLanguageTools(features, host) {
  const previous = new Map(), pending = new Map();
  let worker, sequence = 0;
  function stop() {
    worker?.terminate();
    worker = undefined;
    previous.clear();
    for (const finish of pending.values()) finish(undefined);
    pending.clear();
  }
  function request(kind, model, position, token) {
    const path = projectPath(model.uri);
    if (!host.active() || host.locked() || !/\.(js|vue)$/.test(path) || token.isCancellationRequested) return;
    if (!worker) {
      worker = new CompletionWorker();
      worker.onmessage = ({data}) => {
        if (data.error) console.warn('智能客户端代码补全',data.error);
        pending.get(data.id)?.(data.result);
      };
      worker.onerror = stop;
    }
    const files = host.files(), changes = [];
    for (const [name,content] of Object.entries(files)) {
      if (!/\.(js|vue)$/.test(name)) continue;
      const source = name === path ? model.getValue() : content;
      if (previous.get(name) !== source) {
        previous.set(name,source);
        changes.push([name,source]);
      }
    }
    for (const name of previous.keys()) {
      if (!Object.hasOwn(files,name)) { previous.delete(name); changes.push([name,null]); }
    }
    const id = ++sequence;
    return new Promise(resolve => {
      const subscription = token.onCancellationRequested(() => finish(undefined));
      function finish(result) {
        subscription.dispose();
        pending.delete(id);
        // Monaco filters the original list as more letters are typed and cancels obsolete requests.
        resolve(host.active() && !model.isDisposed() && !token.isCancellationRequested ? result : undefined);
      }
      pending.set(id,finish);
      worker.postMessage({id,kind,path,offset:model.getOffsetAt(position),changes});
    });
  }
  const selector = ['javascript', 'html'].map(language => ({language, scheme: folder.scheme}));
  features.completionProvider.register(selector,{
    _debugDisplayName: 'KF',
    triggerCharacters:['.', '<', ':', '@', '/', '"', "'", '{'],
    async provideCompletionItems(model,position,context,token) {
      const word = model.getWordUntilPosition(position);
      const result = await request('completion',model,position,token);
      if (!result) return;
      const range = {startLineNumber:position.lineNumber,endLineNumber:position.lineNumber,
        startColumn:result.replace === undefined ? word.startColumn : position.column-result.replace,endColumn:position.column};
      return {suggestions:result.items.map(entry=>({label:entry.label,kind:kinds[entry.kind] ?? item.Variable,
        detail:entry.detail,sortText:entry.sortText,insertText:entry.insertText || entry.label,range}))};
    },
  });
  features.signatureHelpProvider.register(selector,{
    signatureHelpTriggerCharacters:['(',','], signatureHelpRetriggerCharacters:[','],
    async provideSignatureHelp(model,position,token) {
      const value = await request('signature',model,position,token);
      if (value) return {value,dispose(){}};
    },
  });
  const parsers = {vue: 'vue', js: 'babel', css: 'css'};
  features.documentFormattingEditProvider.register({scheme: folder.scheme, pattern: '**/*'}, {
    displayName: 'KF',
    async provideDocumentFormattingEdits(model, options, token) {
      const path = projectPath(model.uri);
      const parser = parsers[path?.split('.').at(-1)];
      if (!parser || host.locked() || token.isCancellationRequested) return [];
      const version = model.getVersionId();
      const worker = new FormatWorker();
      try {
        const data = await new Promise((resolve, reject) => {
          const cancel = token.onCancellationRequested(() => resolve(null));
          worker.onmessage = event => { cancel.dispose(); resolve(event.data); };
          worker.onerror = () => { cancel.dispose(); reject(Error('格式化工具加载失败。')); };
          worker.postMessage({path, parser, source: model.getValue(), cursorOffset: 0,
            tabWidth: options.tabSize, useTabs: !options.insertSpaces, endOfLine: model.getEOL() === '\r\n' ? 'crlf' : 'lf'});
        });
        if (!data || model.isDisposed() || model.getVersionId() !== version || host.locked()) return [];
        if (data.error) throw Error(data.error);
        return [{range: model.getFullModelRange(), text: data.formatted}];
      } catch (error) {
        host.error(error);
        return [];
      } finally { worker.terminate(); }
    },
  });
  window.addEventListener('pagehide', stop, {once: true});
}
// end
