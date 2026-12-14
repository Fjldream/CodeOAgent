// modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页
import {loginAppearancePath, parseLoginAppearance, renderLoginDocument} from './login-appearance.mjs';
import {imagePrefix, imageType, validSourcePath} from './project-assets.mjs';

export const loginPagePath = 'src/views/login/LoginPage.vue';
export const isLoginTarget = file => file === loginPagePath || file === loginAppearancePath;
const escape = value => value.replace(/[&<>"']/g, char =>
  ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[char]));
const literal = text => escape(text).replaceAll('{','&#123;');

export function loginPageSource(files = {}) {
  if (Object.hasOwn(files,loginPagePath)) return files[loginPagePath];
  const settings = parseLoginAppearance(files[loginAppearancePath] ?? '{}',new Set(Object.keys(files)));
  const brand = literal(settings.brandName ?? 'KingFusion');
  const logo = settings.logo ? '<img src="@/'+settings.logo.slice(4)+'" alt="" />' : '<KfLogo />';
  const background = settings.background ? 'url("@/'+settings.background.slice(4)+'")' :
    settings.backgroundColor ? 'none' : 'var(--brand-artwork)';
  const color = settings.backgroundColor || '#edf0f5';
  const channels = [1,3,5].map(i => parseInt(color.slice(i,i+2),16)/255)
    .map(c => c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
  const contrast = .2126*channels[0]+.7152*channels[1]+.0722*channels[2] < .24 ? '#fff' : '#17263a';
  // modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
  return `<template>
  <main class="login ${settings.layout || 'form-right'}">
    <aside class="brand">
      <div class="wordmark">
        ${logo}
        <span>${brand}</span>
      </div>
      <p>${literal(settings.brandCaption ?? '使用账号登录，进入应用工作空间。')}</p>
    </aside>
    <section class="sign-in">
      <!-- 保留一个 KfLoginForm，账号、密码和认证由 KF 管理。 -->
      <KfLoginForm title="${literal(settings.title ?? '登录')}" subtitle="${literal(settings.subtitle ?? '欢迎回来，请输入账号信息')}" />
    </section>
  </main>
</template>

<style scoped>
.login {
  --action: ${settings.primaryColor || '#2456da'};
  --cover: ${color} ${background} center / cover no-repeat;
  display: grid;
  grid-template-columns: minmax(0, 45fr) minmax(0, 55fr);
  min-height: 100svh;
  background: white;
}
.brand { padding: clamp(96px, 19vh, 180px) 11% 30px; background: var(--cover); color: ${contrast}; }
.wordmark { display: flex; align-items: center; gap: 12px; font-size: clamp(28px, 3vw, 41px); font-weight: 650; letter-spacing: -.045em; }
.wordmark img { max-width: 84px; max-height: 64px; }
.brand p { margin: 18px 0 0; font-size: 17px; }
.sign-in { display: grid; place-items: center; padding: 32px; }
@media (min-width: 701px) {
  .form-left { grid-template-columns: minmax(0, 55fr) minmax(0, 45fr); }
  .form-left .brand { order: 1; }
  .center { grid-template-columns: minmax(0, 468px); place-content: center; padding: 32px; background: var(--cover); }
  .center .brand { padding: 32px 38px 20px; border-radius: 12px 12px 0 0; background: white; color: #17263a; }
  .center .wordmark { font-size: 26px; }
  .center .sign-in { padding: 8px 38px 32px; border-radius: 0 0 12px 12px; background: white; }
}
@media (max-width: 700px) {
  .login { display: block; }
  .brand { padding: 24px; }
  .wordmark { font-size: 20px; }
  .brand p { margin-top: 10px; font-size: 13px; }
  .sign-in { padding: 32px 24px; }
}
</style>
`;
  // end
}

// modified by jinlong.feng at 2026-12-14 运行态Vue工程免署名
// Projects created before this change still use the original default login host.
export function isDefaultLoginPage(source) {
  const standard = loginPageSource();
  return source === standard ||
    source === '<!-- modified by jinlong.feng at 2026-12-12 智能客户端独立Vue登录页 -->\n' + standard + '<!-- end -->\n';
}
// end

// The Vue parser is injected by the workbench or development service. No project
// JavaScript, Vue compiler or expression evaluator runs in the credential host.
export function compileLoginPage(files, parse) {
  const source = files[loginPagePath];
  if (typeof source !== 'string' || source.length > 128000) throw Error('登录页需要有效的 Vue 文件。');
  let blocks;
  try {
    blocks = parse(source,{parseMode:'sfc',comments:false}).children.filter(node => node.type !== 3);
  } catch (error) {
    throw Error('登录页第 '+(error.loc?.start?.line || 1)+' 行 Vue 语法错误：'+error.message);
  }
  const templates = blocks.filter(node => node.tag === 'template');
  if (templates.length !== 1 || templates[0].props.length || blocks.some(block =>
    block !== templates[0] && (block.tag !== 'style' || block.props.some(p => p.name !== 'scoped' || p.type !== 6))))
    throw Error('登录页仅支持一个 template 和普通 CSS style，不执行脚本或外部模块。');
  function convert(node,depth) {
    if (depth > 48) throw Error('登录页嵌套过深。');
    if (node.type === 2) return node.content;
    if (node.type !== 1 || node.props.some(p => p.type !== 6))
      throw Error('登录页只能使用静态标签和属性，不支持动态表达式、指令或事件。');
    return {tag:node.tag,attrs:node.props.map(p => [p.name,p.value?.content ?? '']),
      children:node.children.filter(n => n.type !== 3).map(n => convert(n,depth+1))};
  }
  const page = {schema:1, nodes:templates[0].children.filter(n => n.type !== 3).map(n => convert(n,0)),
    css:blocks.filter(b => b.tag === 'style').map(b => b.children.map(n => n.content).join('')).join('\n'),
    images:{}};
  renderParts(page,files);
  return page;
}

const elements = new Set('main div section header footer aside article figure figcaption h1 h2 h3 h4 h5 h6 p span small strong b em i ul ol li dl dt dd br hr img time address mark'.split(' '));
const attributes = new Set('id class title alt role width height aria-label aria-hidden lang dir'.split(' '));
function renderParts(page,files) {
  if (page.schema !== 1) throw Error('不支持的登录页版本。');
  let form, bytes = 0, logos = 0;
  function image(value) {
    const path = value.startsWith('@/') ? 'src/'+value.slice(2) :
      value.startsWith('src/') ? value : decodeURIComponent(new URL(value,'https://kf.invalid/'+loginPagePath).pathname.slice(1));
    if (/^(?:[\w+.-]+:|\/\/)|[?#\\]/.test(value) || !validSourcePath(path) || !imageType(path))
      throw Error('登录页图片请使用工程内路径，如 @/assets/logo.png。');
    const assets = files || page.images;
    if (!Object.hasOwn(assets,path)) throw Error('登录页缺少工程图片 '+path+'。');
    const data = assets[path];
    if (files) page.images[path] = data;
    if (files && data === null) return ''; // AI sees only the list of available images.
    const prefix = imagePrefix(path);
    if (typeof data !== 'string' || !data.startsWith(prefix) || !/^[a-zA-Z0-9+/]+=*$/.test(data.slice(prefix.length)))
      throw Error('登录页的图片格式无效。');
    bytes += data.length;
    if (bytes > 16*1024*1024) throw Error('登录页重复引用图片过多。');
    return data;
  }
  function styles(value) {
    const css = value.replace(/\/\*[\s\S]*?\*\//g,'');
    if (/[<\\]|@(?!\/|media\b|keyframes\b|supports\b|container\b)|(?:src|image-set|image|attr|paint|expression)\s*\(|:host|::slotted/i.test(css))
      throw Error('登录页 CSS 仅支持本地样式、媒体查询和动画，请移除外部资源与宿主选择器。');
    return css.replace(/url\s*\(\s*([^)]*?)\s*\)/gi,(_,value) =>
      'url("'+image(value.replace(/^(['"])(.*)\1$/,'$2'))+'")');
  }
  function render(node) {
    if (typeof node === 'string') return escape(node);
    const {tag,attrs,children} = node;
    if (tag === 'KfLoginForm' || tag === 'kf-login-form') {
      if (form || children.length || attrs.some(([key]) => !['title','subtitle','primary-color'].includes(key)))
        throw Error('请保留一个 KfLoginForm，仅可设置 title、subtitle、primary-color。');
      form = Object.fromEntries(attrs.map(([key,value]) => [key === 'primary-color' ? 'primaryColor' : key,value]));
      parseLoginAppearance(JSON.stringify(form),new Set());
      return '<slot name="kf-form"></slot>';
    }
    if (tag === 'KfLogo' && !attrs.length && !children.length && ++logos === 1) return '<slot name="kf-logo"></slot>';
    if (!elements.has(tag)) throw Error('登录页不支持标签 '+tag+'，请使用静态 HTML 和 KfLoginForm。');
    const attributesHtml = attrs.map(([name,value]) => {
      if (tag === 'img' && name === 'src') value = image(value);
      else if (name === 'style') value = styles(value);
      else if (!attributes.has(name)) throw Error('登录页不支持属性 '+name+'。');
      return ' '+name+'="'+escape(value)+'"';
    }).join('');
    const start = '<'+tag+attributesHtml+'>';
    return ['img','br','hr'].includes(tag) ? start : start+children.map(render).join('')+'</'+tag+'>';
  }
  const html = page.nodes.map(render).join('');
  if (!form) throw Error('登录页必须保留一个 <KfLoginForm />，由 KF 完成身份验证。');
  return {form,html,css:styles(page.css)};
}

export function renderLoginPage(template,appearance,artwork,page) {
  if (!page) return renderLoginDocument(template,appearance,artwork);
  const {form,html,css} = renderParts(page);
  const shell = renderLoginDocument(template,form,artwork);
  const fields = shell.match(/<form class="form-inner"[\s\S]*?<\/form>/)?.[0];
  const logo = template.match(/<!--login-field:logo-->\s*(<svg[\s\S]*?<\/svg>)/)?.[1];
  if (!fields || !logo) throw Error('KF 登录控件不可用。');
  const content = `<main id="login-view" class="login-view" style="display:block" hidden>
    <style>.form-inner h1 { margin:0; font-size:28px; font-weight:600; line-height:1.4; }</style>
    <template shadowrootmode="open"><style>
      *, *::before, *::after { box-sizing:border-box; min-width:0; overflow-wrap:anywhere; }
      slot { display:contents; }
      ${css}
    </style>${html}</template>
    ${fields.replace('<form ','<form slot="kf-form" style="color:#111827;align-self:center;justify-self:center" ')}
    ${logo.replace('<svg ','<svg slot="kf-logo" style="width:1.66em;height:1.03em;fill:var(--action)" ')}
  </main>`;
  return shell.replace(/<main [^>]*id="login-view"[\s\S]*?<\/main>/,()=>content);
}
// end
