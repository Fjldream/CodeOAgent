// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
import '@codingame/monaco-vscode-language-pack-zh-hans';
import '@codingame/monaco-vscode-theme-defaults-default-extension';
import '@codingame/monaco-vscode-javascript-default-extension';
import '@codingame/monaco-vscode-html-default-extension';
import '@codingame/monaco-vscode-css-default-extension';
import {
  initialize, getService, ILanguageFeaturesService, IEditorService, IModelService, IMarkerService, IViewsService,
  ICommandService, ITextFileService, ICodeEditorService, IEditorGroupsService, GroupsOrder, IDecorationsService,
} from '@codingame/monaco-vscode-api';
import { IFilesConfigurationService } from '@codingame/monaco-vscode-api/vscode/vs/workbench/services/filesConfiguration/common/filesConfigurationService.service';
import { Emitter } from '@codingame/monaco-vscode-api/vscode/vs/base/common/event';
import { MarkerSeverity } from '@codingame/monaco-vscode-api/vscode/vs/platform/markers/common/markers';
// modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
import workbench, { Parts, setPartVisibility } from '@codingame/monaco-vscode-workbench-service-override';
// end
import configuration from '@codingame/monaco-vscode-configuration-service-override';
import explorer from '@codingame/monaco-vscode-explorer-service-override';
import markers from '@codingame/monaco-vscode-markers-service-override';
import theme from '@codingame/monaco-vscode-theme-service-override';
import languages from '@codingame/monaco-vscode-languages-service-override';
import textmate from '@codingame/monaco-vscode-textmate-service-override';
import EditorWorker from '@codingame/monaco-vscode-api/workers/editor.worker?worker';
import TextMateWorker from '@codingame/monaco-vscode-textmate-service-override/worker?worker';
// modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
import { registerImagePreview } from './image-editor.js';
import { IExplorerService } from '@codingame/monaco-vscode-api/vscode/vs/workbench/contrib/files/browser/files.service';
// end
import { installLanguageTools } from './language-tools.js';
import { folder, mountFiles, projectPath, resource } from './project-files.js';

window.MonacoEnvironment = {
  getWorker(_module, label) {
    return /textmate/i.test(label) ? new TextMateWorker() : new EditorWorker();
  },
};

window.startKFWorkbench = async function (host) {
  const reconcile = mountFiles(host);
  await initialize({
    ...workbench(), ...configuration(), ...explorer(), ...markers(), ...theme(), ...languages(), ...textmate(),
  }, document.getElementById('workbench'), {
    workspaceProvider: { workspace: {folderUri: folder}, trusted: true, open: async () => false },
    configurationDefaults: {
      'workbench.colorTheme': 'Dark Modern', 'workbench.iconTheme': 'vs-minimal',
      'workbench.editor.enablePreview': false, 'workbench.startupEditor': 'none',
      'workbench.editor.restoreViewState': true, 'window.commandCenter': false,
      'workbench.activityBar.location': 'hidden', 'workbench.layoutControl.enabled': false,
      'explorer.confirmDelete': true, 'files.enableTrash': false, 'editor.wordWrap': 'on',
      'editor.quickSuggestions': {other: true, comments: false, strings: true},
      'files.associations': {'*.vue': 'html'}, 'files.autoSave': 'off',
      // KF source files are size-limited. Use foreground TextMate tokenization in the embedded document.
      'editor.experimental.asyncTokenization': false,
      'explorer.enableDragAndDrop': false, 'editor.minimap.enabled': false, 'editor.editContext': false,
    },
  });

  const [editors, models, diagnostics, views, commands, textFiles, codeEditors, fileConfig, groups] = await Promise.all([
    IEditorService, IModelService, IMarkerService, IViewsService, ICommandService, ITextFileService, ICodeEditorService,
    IFilesConfigurationService, IEditorGroupsService,
  ].map(id => getService(id)));
  // modified by jinlong.feng at 2026-12-11 对话图片用途与目录粘贴
  const explorerService = await getService(IExplorerService);
  window.addEventListener('paste', event => {
    if (!document.activeElement?.closest('.explorer-folders-view') || explorerService.getEditable()) return;
    const images = Array.from(event.clipboardData?.files || []);
    if (!images.length || !images.every(file => file.type.startsWith('image/') || /\.(png|jpe?g|webp|gif|svg|ico)$/i.test(file.name))) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const [selected] = explorerService.getContext(false);
    const directory = selected?.isDirectory ? selected : selected?.parent;
    void host.pasteImages(images,projectPath(directory?.resource) || 'src/assets').catch(host.error);
  },true);
  registerImagePreview(host);
  // end
  installLanguageTools(await getService(ILanguageFeaturesService), host);
  document.addEventListener('contextmenu', event => event.preventDefault());
  // Keep committed IME/dictation text intact across Monaco's auto-indent and auto-closing.
  document.addEventListener('beforeinput', event => {
    const value = event.data;
    if (event.inputType !== 'insertText' || !event.cancelable || event.isComposing ||
        !value || value.length <= String.fromCodePoint(value.codePointAt(0)).length ||
        !event.target.matches('textarea.inputarea') || host.locked()) return;
    const editor = codeEditors.getFocusedCodeEditor();
    const path = projectPath(editor?.getModel()?.uri);
    if (!path || host.isAsset(path) || !editor.hasTextFocus()) return;
    event.preventDefault();
    editor.trigger('kf-workbench', 'paste', {text: value});
  }, true);
  // KF saves a project revision, including AI edits that were made while this iframe was closed.
  window.addEventListener('keydown', event => {
    if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (event.shiftKey && event.code === 'KeyF') {
      event.preventDefault();
      event.stopImmediatePropagation();
      host.search();
      return;
    }
    if (event.shiftKey || event.code !== 'KeyS') return;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (!host.locked()) void host.save().catch(host.error);
  }, true);
  let syncing = false;
  function listen(model) {
    const path = projectPath(model.uri);
    if (!path || host.isAsset(path)) return;
    model.onDidChangeContent(() => {
      if (path !== 'bindings.json' && !syncing && host.active() && !host.locked()) host.edit(path, model.getValue());
    });
  }
  models.getModels().forEach(listen);
  models.onModelAdded(listen);
  let restoring = true;
  editors.onDidActiveEditorChange(() => {
    const path = projectPath(editors.activeEditor?.resource);
    if (!restoring && path && host.active()) host.select(path);
  });
  async function open(path, line, column = 1, length = 0) {
    if (!Object.hasOwn(host.files(), path)) return;
    if (!line && projectPath(editors.activeEditor?.resource) === path) return;
    const options = {pinned: true, revealIfOpened: true};
    if (line) options.selection = {startLineNumber: line, startColumn: column, endLineNumber: line, endColumn: column + length};
    await editors.openEditor({resource: resource(path), options});
  }
  function syncFiles() {
    reconcile();
    syncing = true;
    try {
      const files = {...host.files(), 'bindings.json': JSON.stringify(host.bindings(), null, 2)};
      for (const model of models.getModels()) {
        const path = projectPath(model.uri);
        if (!Object.hasOwn(files, path) || host.isAsset(path)) continue;
        if (model.getValue() !== files[path]) model.setValue(files[path]);
      }
    } finally { syncing = false; }
  }
  // modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
  const markersView = 'workbench.panel.markers.view';
  const problems = () => views.openView(markersView, false);
  let hadBuildErrors = false;
  function updateIssues(issues) {
    const buildIssues = issues.filter(issue => Object.hasOwn(host.files(), issue.file));
    diagnostics.changeAll('kf-preview', buildIssues.map(issue => ({
      resource: resource(issue.file),
      marker: {source: 'KF 预览', severity: MarkerSeverity.Error, message: issue.message,
        startLineNumber: Math.max(1, issue.line || 1), endLineNumber: Math.max(1, issue.line || 1),
        startColumn: 1, endColumn: 2},
    })));
    if (buildIssues.length) {
      void problems().catch(host.error);
    } else if (hadBuildErrors && views.isViewVisible(markersView)) {
      setPartVisibility(Parts.PANEL_PART, false);
    }
    hadBuildErrors = buildIssues.length > 0;
  }
  // end
  async function updateLocks() {
    const uris = Object.keys(host.files()).filter(path => !host.isAsset(path)).map(resource);
    await fileConfig.updateReadonly(uris, host.locked() ? true : 'reset');
  }
  const decorationChanges = new Emitter();
  const decorations = await getService(IDecorationsService);
  decorations.registerDecorationsProvider({
    label: 'KF 草稿', onDidChange: decorationChanges.event,
    provideDecorations(uri) {
      if (host.dirty(projectPath(uri))) return {letter: '●', color: 'list.warningForeground', tooltip: '未保存'};
    },
  });
  function committed() {
    decorationChanges.fire([...Object.keys(host.files()), 'bindings.json'].map(resource));
    for (const model of textFiles.files.models) {
      const path = projectPath(model.resource);
      if (path && Object.hasOwn(host.files(), path) && model.isDirty() && !host.dirty(path)) void model.save().catch(host.error);
    }
  }
  // Recover the tab layout if this iframe is reloaded.
  const orderedGroups = () => groups.getGroups(GroupsOrder.GRID_APPEARANCE);
  function remember() {
    if (restoring || !host.active()) return;
    const ordered = orderedGroups();
    host.remember({
      layout: groups.getLayout(), active: ordered.indexOf(groups.activeGroup),
      tabs: ordered.map(group => ({
        paths: group.editors.map(editor => projectPath(editor.resource)).filter(Boolean),
        selected: projectPath(group.activeEditor?.resource),
      })),
    });
  }
  if (host.layout) {
    groups.applyLayout(host.layout.layout);
    const ordered = orderedGroups();
    for (const [index, tab] of host.layout.tabs.entries()) {
      for (const path of tab.paths.filter(path => Object.hasOwn(host.files(), path))) {
        await editors.openEditor({resource: resource(path), options: {
          pinned: true, preserveFocus: true, inactive: path !== tab.selected,
        }}, ordered[index].id);
      }
    }
    groups.activateGroup(ordered[host.layout.active] || ordered[0]);
  }
  restoring = false;
  editors.onDidEditorsChange(remember);
  groups.onDidChangeActiveGroup(remember);
  groups.onDidAddGroup(remember);
  groups.onDidRemoveGroup(remember);
  groups.onDidMoveGroup(remember);
  await views.openViewContainer('workbench.view.explorer', false);
  // modified by jinlong.feng at 2026-12-02 智能客户端对话与预览联动
  setPartVisibility(Parts.PANEL_PART, false);
  // end
  return {open, syncFiles, updateIssues, updateLocks, committed, problems,
    format: () => {
      const editor = editors.activeEditorPane?.getControl();
      editor?.focus();
      return editor?.getAction('editor.action.formatDocument')?.run();
    },
    split: () => commands.executeCommand('workbench.action.splitEditorRight')};
};
// end
