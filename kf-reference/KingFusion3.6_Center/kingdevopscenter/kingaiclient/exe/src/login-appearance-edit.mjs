// modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
import {generatedSource} from './runtime-source.mjs';
// end
// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
import {loginAppearanceFields, loginAppearancePath, parseLoginAppearance} from './login-appearance.mjs';
import {imageType, validSourcePath} from './project-assets.mjs';
import {ClientError} from './project-store.mjs';
import {ModelDocumentError, repairDocument} from './chat.mjs';
import {withStudioDialogue} from './studio-dialogue.mjs';
// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import {isLoginTarget, loginPagePath} from './login-page.mjs';
import {buildLoginPage} from './login-compiler.mjs';
// end
// modified by jinlong.feng at 2026-12-12 智能客户端登录改稿入口与工程风格
import {pointUsage} from './point-edit.mjs';

function styleExcerpt(css) {
  return css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\([^)]*(?:\)|$)/gi, 'url(…)')
    .replace(/\s+/g, ' ').trim().slice(0, 900);
}

function componentStyle(source) {
  // Installed outline readers can expose page labels without exposing a style sample.
  // Skip comments and script blocks as units: a script string may itself contain HTML.
  const blocks = source.matchAll(/<!--[\s\S]*?(?:-->|$)|<(?:script|style)\b[^>]*\/\s*>|<(script|style)\b[^>]*>([\s\S]*?)(?:<\/\1\s*>|$)/gi);
  const css = [];
  for (const [,tag,content] of blocks) {
    if (tag?.toLowerCase() === 'style') css.push(content);
  }
  return styleExcerpt(css.join('\n'));
}

async function projectVisualContext(files) {
  const {projectPageLayout,mountedVueFiles,workspaceOutline} = await pointUsage();
  const {home,entry} = projectPageLayout(files);
  const mounted = mountedVueFiles(files,home);
  const views = [...new Set([home, ...mounted, entry])].filter(path => path.endsWith('.vue') && typeof files[path] === 'string').slice(0,4);
  const currentViews = Object.fromEntries(views.map(path => [path,files[path]]));
  const pages = workspaceOutline(currentViews).map(({file,labels}) => ({
    file, labels:labels.slice(0,5), css:componentStyle(currentViews[file])
  }));
  const stylesheets = [...new Set([...mounted, 'src/styles/theme.css', ...mountedVueFiles(files,'src/main.js')])]
    .filter(path => path.endsWith('.css') && typeof files[path] === 'string').slice(0,2);
  const styles = Object.fromEntries(stylesheets.map(path => [path,styleExcerpt(files[path])]));
  return {home,pages,styles};
}
// end

export async function editLoginAppearance(model, input, project, checkpoints, notify, signal) {
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  const vue = input.file === loginPagePath;
  if (project.template !== 2 || !isLoginTarget(input.file) || input.selection || input.workspace !== undefined || input.range)
  // end
    throw new ClientError(400, '登录页外观只能作为独立的工程配置修改。');
  if (input.paths !== undefined && (!Array.isArray(input.paths) || input.paths.length > 256 || !input.paths.every(validSourcePath)))
    throw new ClientError(400, '工程文件清单无效。');
  const images = new Set((input.paths || Object.keys(project.files)).filter(file => imageType(file)));
  let current;
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  try { if (!vue) current = parseLoginAppearance(input.source, images); }
  // end
  catch (error) { throw new ClientError(422, error.message); }
  const files = Object.fromEntries([...images].map(path => [path, null]));
  // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
  files[input.file] = input.source;
  // end
  // modified by jinlong.feng at 2026-12-12 智能客户端登录改稿入口与工程风格
  const working = {...project.files};
  for (const [path,source] of Object.entries(input.readOverrides || {})) {
    if (validSourcePath(path) && /\.(vue|js|css)$/.test(path) && typeof source === 'string' &&
        Buffer.byteLength(source) <= 128000 && (Object.hasOwn(working,path) || input.paths?.includes(path))) working[path] = source;
  }
  const related = {projectStyle:await projectVisualContext(working),
    guidance:'客户要求贴合工程时，优先沿用实际首页的品牌、底色和强调色。首页局部样式覆盖公共主题时，以首页为准；客户明确指定的外观优先。'};
  // end
  return withStudioDialogue(model, input, project, files, checkpoints, notify, signal, (goal, editSignal) => {
    return repairDocument(async request => {
      const result = await model(request);
      // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
      if (vue) {
        if (typeof result?.source !== 'string' || Buffer.byteLength(result.source) > 128000 ||
            typeof result.message !== 'string' || !result.message.trim())
          throw new ModelDocumentError('请返回完整的 LoginPage.vue 源码和修改说明。');
        // modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
        const source = generatedSource(loginPagePath,result.source,input.source);
        try { buildLoginPage({...files,[loginPagePath]:source}); }
        catch (error) { throw new ModelDocumentError(error.message); }
        return source === input.source ? {message:result.message,dialogueReply:true} :
          {file:loginPagePath, source, message:result.message};
        // end
      }
      // end
      if (!result || typeof result.message !== 'string' || !result.message.trim() || !result.appearance ||
          typeof result.appearance !== 'object' || Array.isArray(result.appearance) ||
          Object.keys(result.appearance).some(key => !loginAppearanceFields.includes(key)))
        throw new ModelDocumentError('请仅返回登录页外观的允许字段及修改说明。');
      const next = {...current};
      for (const [field, value] of Object.entries(result.appearance)) {
        if (value === null) delete next[field];
        else next[field] = value;
      }
      const source = JSON.stringify(next, null, 2) + '\n';
      try { parseLoginAppearance(source, images); }
      catch (error) { throw new ModelDocumentError(error.message); }
      if (JSON.stringify(next) === JSON.stringify(current))
        return {message:result.message, dialogueReply:true};
      return {file:loginAppearancePath, source, message:result.message};
    // modified by jinlong.feng at 2026-12-12 智能客户端登录改稿入口与工程风格
    // modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
    }, {stage:vue ? 'login-page' : 'login-appearance', name:project.name, file:input.file, source:input.source, message:goal, related,
    // end
      history:input.history, paths:[...images], signal:editSignal}, notify);
    // end
  });
}
// end
