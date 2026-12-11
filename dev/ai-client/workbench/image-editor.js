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
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
      const container = document.createElement('div');
      container.style.cssText = 'height:100%;width:100%';
      return container;
    }
    async renderInput(input) {
      const path = projectPath(input.resource);
      if (path.endsWith('.glb')) {
        const frame = document.createElement('iframe');
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.title = input.getName();
        frame.style.cssText = 'display:block;border:0;width:100%;height:100%';
        this.container.replaceChildren(frame);
        frame.srcdoc = await host.modelDocument(path);
        return {dispose() { frame.remove(); }};
      }
      const image = document.createElement('img');
      image.style.cssText = 'display:block;max-width:100%;max-height:100%;object-fit:contain;margin:auto';
      image.alt = input.getName();
      image.src = host.files()[path];
      this.container.replaceChildren(image);
      return {dispose() { image.remove(); }};
    }
  }
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  registerEditorPane(id, '工程资源', ImagePane, [ImageInput]);
// end
// modified by jinlong.feng at 2026-12-10 智能客户端通用三维场景
  registerEditor('*.{png,jpg,jpeg,gif,webp,svg,ico,glb}', {id, label:'工程资源', priority:RegisteredEditorPriority.default},
// end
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
