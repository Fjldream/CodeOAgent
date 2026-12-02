// modified by jinlong.feng at 2026-12-02 智能客户端统一代码工作台
import {
  registerEditor, registerEditorPane, RegisteredEditorPriority, SimpleEditorInput, SimpleEditorPane,
} from '@codingame/monaco-vscode-workbench-service-override';
import { projectPath } from './project-files.js';

const id = 'kf.imagePreview';
class ImageInput extends SimpleEditorInput {
  get typeId() { return id; }
  matches(other) { return super.matches(other) || this.resource.toString() === other?.resource?.toString(); }
  async rename(group, target) { return {editor: {resource: target}}; }
}

export function registerImagePreview(host) {
  class ImagePane extends SimpleEditorPane {
    constructor(group) { super(id, group); }
    initialize() {
      const image = document.createElement('img');
      image.style.cssText = 'display:block;max-width:100%;max-height:100%;object-fit:contain;margin:auto';
      return image;
    }
    async renderInput(input) {
      const image = this.container;
      image.alt = input.getName();
      image.src = host.files()[projectPath(input.resource)];
      return {dispose() {}};
    }
  }
  registerEditorPane(id, '工程图片', ImagePane, [ImageInput]);
  registerEditor('*.{png,jpg,jpeg,gif,webp,svg,ico}', {id, label:'工程图片', priority:RegisteredEditorPriority.default},
    {canSupportResource: uri => Boolean(projectPath(uri))}, {
      createEditorInput({resource, options}) {
        const input = new ImageInput(resource);
        const path = projectPath(resource);
        input.setName(path.split('/').at(-1));
        input.setTitle(path);
        return {editor:input, options};
      },
    });
}
// end
