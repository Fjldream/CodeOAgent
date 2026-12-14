// modified by jinlong.feng at 2026-12-12 智能客户端工程运行登录页定制
import {imagePrefix, imageType, loginAppearancePath, maxImageBytes, validSourcePath} from './project-assets.mjs';

export {loginAppearancePath};
const textLimits = {brandName:80, brandCaption:180, title:80, subtitle:180};
const imageFields = ['logo','background'];
const colorFields = ['primaryColor','backgroundColor'];
const layouts = ['form-right','form-left','center'];
export const loginAppearanceFields = Object.freeze([...Object.keys(textLimits), ...imageFields, ...colorFields, 'layout']);

function checkAppearance(raw, resolveImage) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw Error('登录页外观应是 JSON 对象。');
  const appearance = {};
  for (const [key,value] of Object.entries(raw)) {
    if (Object.hasOwn(textLimits,key)) {
      if (typeof value !== 'string' || value.length > textLimits[key] || /[\u0000-\u001f\u007f]/u.test(value))
        throw Error('登录页 '+key+' 应是最多 '+textLimits[key]+' 字的单行文案。');
      appearance[key] = value.trim();
    } else if (colorFields.includes(key)) {
      if (typeof value !== 'string' || !/^#[\da-f]{6}$/iu.test(value)) throw Error('登录页 '+key+' 需要 #RRGGBB 格式的颜色。');
      appearance[key] = value;
    } else if (imageFields.includes(key)) {
      appearance[key] = resolveImage(value,key);
    } else if (key === 'layout') {
      if (!layouts.includes(value)) throw Error('登录页布局应为 form-right、form-left 或 center。');
      appearance.layout = value;
    } else throw Error('登录页外观不支持字段 '+key+'。');
  }
  return Object.keys(appearance).length ? appearance : undefined;
}

function checkImage(value,key) {
  if (typeof value !== 'string' || value.length > 64 + 4*Math.ceil(maxImageBytes/3) ||
      !/^data:image\/(?:png|jpeg|gif|webp|svg\+xml|x-icon);base64,[a-z0-9+/]+=*$/iu.test(value))
    throw Error('登录页 '+key+' 需要工程内的有效图片。');
  return value;
}

export function parseLoginAppearance(source,assetPaths) {
  if (typeof source !== 'string' || source.length > 4096) throw Error('登录页外观配置过长或格式无效。');
  let raw;
  try { raw = JSON.parse(source); } catch { throw Error('登录页外观配置不是有效的 JSON。'); }
  return checkAppearance(raw,(path,key) => {
    if (typeof path !== 'string' || !validSourcePath(path) || !imageType(path) || !assetPaths.has(path))
      throw Error('登录页 '+key+' 应引用工程中已添加的图片。');
    return path;
  }) || {};
}

export function resolveLoginAppearance(files) {
  if (!Object.hasOwn(files,loginAppearancePath)) return undefined;
  const appearance = parseLoginAppearance(files[loginAppearancePath], new Set(Object.keys(files)));
  for (const key of imageFields) {
    if (!appearance[key]) continue;
    const path = appearance[key];
    if (typeof files[path] !== 'string' || !files[path].startsWith(imagePrefix(path)))
      throw Error('登录页 '+key+' 图片格式不匹配。');
    appearance[key] = checkImage(files[path],key);
  }
  return Object.keys(appearance).length ? appearance : undefined;
}

const escapeHtml = text => text.replace(/[&<>"']/g,char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

export function renderLoginDocument(template, appearance, defaultArtwork = '') {
  const settings = checkAppearance(appearance || {},checkImage) || {};
  const artwork = settings.background || (!settings.backgroundColor && defaultArtwork);
  const variables = [];
  if (artwork) variables.push('--brand-artwork:url("'+checkImage(artwork,'background')+'")');
  if (settings.primaryColor) variables.push('--action:'+settings.primaryColor);
  if (settings.backgroundColor) variables.push('--brand-background:'+settings.backgroundColor);
  if (settings.backgroundColor) {
    const channels = [1,3,5].map(i => parseInt(settings.backgroundColor.slice(i,i+2),16)/255)
      .map(c => c <= .04045 ? c/12.92 : ((c+.055)/1.055)**2.4);
    if (.2126*channels[0]+.7152*channels[1]+.0722*channels[2] < .24) variables.push('--brand-text:#fff');
  }
  const css = variables.length ? '<style>.login-view {'+variables.join(';')+'}</style>' : '';
  const brand = settings.brandName ?? 'KingFusion';
  return template.replace('<!--login-theme-->',() => css)
    .replace('<main id="login-view"',() => '<main data-layout="'+(settings.layout || 'form-right')+'"'+
      (settings.background || settings.backgroundColor ? ' data-custom-background' : '')+
      (settings.primaryColor ? ' data-custom-primary' : '')+' id="login-view"')
    .replace('aria-label="KingFusion"',() => 'aria-label="'+escapeHtml(brand)+'"')
    .replace('<title>KingFusion</title>',() => '<title>'+escapeHtml(brand)+'</title>')
    .replace(/<!--login-field:(\w+)-->([\s\S]*?)<!--\/login-field-->/g,(_match,key,original) => {
      if (key === 'logo' && settings.logo) return '<img src="'+settings.logo+'" alt="">';
      return Object.hasOwn(textLimits,key) && settings[key] !== undefined ? escapeHtml(settings[key]) : original;
    });
}
// end
