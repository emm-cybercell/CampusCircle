'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const DEFAULT_RPX_SCALE = 390 / 750; // 0.52

const FALLBACK_SVG_DATA_URI =
  'data:image/svg+xml;charset=utf-8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240" viewBox="0 0 320 240"><rect width="320" height="240" fill="#ECEEF2"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#8A8A93" font-size="14" font-family="sans-serif">CampusCircle Media</text></svg>'
  );

const DEFAULT_WX_BASE_CSS = `
*, *::before, *::after { box-sizing: border-box; }
html, body {
  margin: 0;
  padding: 0;
  width: 100%;
  background: #F6F7F9;
  color: #18181B;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Helvetica Neue", Arial, sans-serif;
  -webkit-font-smoothing: antialiased;
}
body.wx-page {
  min-height: 844px;
  position: relative;
}
body.wx-page.is-dark {
  background: #000000;
  color: #F5F5F7;
}
body.wx-page.has-tabbar {
  padding-bottom: 62px;
}
.wx-view { display: block; box-sizing: border-box; }
.wx-text { display: inline; word-break: break-word; }
.wx-text[data-selectable="true"] { user-select: text; -webkit-user-select: text; }
.wx-image { display: inline-block; vertical-align: top; }
.wx-scroll-view { display: block; box-sizing: border-box; }
.wx-scroll-view[data-scroll-x="true"] { overflow-x: auto; overflow-y: hidden; white-space: nowrap; }
.wx-scroll-view[data-scroll-y="true"] { overflow-y: auto; overflow-x: hidden; }
.wx-swiper { display: flex; overflow: hidden; width: 100%; height: 150px; position: relative; }
.wx-swiper-item { flex: 0 0 100%; width: 100%; height: 100%; }
.wx-video-wrap { position: relative; display: block; width: 100%; height: 210px; background: #18181B; overflow: hidden; }
.wx-video-el { width: 100%; height: 100%; object-fit: cover; display: block; }
.wx-video-poster { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
.wx-button {
  appearance: none;
  -webkit-appearance: none;
  border: none;
  margin: 0;
  padding: 0 16px;
  min-height: 44px;
  width: 100%;
  border-radius: 8px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 16px;
  font-weight: 500;
  line-height: 1.25;
  background: #F1F3F6;
  color: #18181B;
  cursor: pointer;
}
.wx-button::after { display: none; }
.wx-button[data-size="mini"] {
  display: inline-flex;
  width: auto;
  min-height: 30px;
  padding: 0 12px;
  font-size: 13px;
}
.wx-button[data-type="primary"] {
  background: #E11D48;
  color: #FFFFFF;
}
.wx-input {
  display: block;
  width: 100%;
  min-height: 24px;
  border: none;
  outline: none;
  background: transparent;
  font-size: 14px;
  color: inherit;
}
.wx-textarea {
  display: block;
  width: 100%;
  min-height: 80px;
  border: none;
  outline: none;
  background: transparent;
  font-size: 14px;
  color: inherit;
  resize: none;
}
.wx-navigator { color: inherit; text-decoration: none; display: block; }
.wx-icon { display: inline-flex; align-items: center; justify-content: center; vertical-align: middle; }
.wx-hidden { display: none !important; }
.wx-tabbar {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  height: 54px;
  background: #FFFFFF;
  border-top: 1px solid #E4E4E7;
  display: flex;
  align-items: stretch;
  justify-content: space-around;
  z-index: 900;
}
.wx-tabbar-item {
  flex: 1;
  min-height: 48px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  border: none;
  background: transparent;
  font-size: 11px;
  color: #71717A;
  padding: 4px 0;
  cursor: pointer;
}
.wx-tabbar-item.is-active {
  color: #E11D48;
  font-weight: 600;
}
`;

function convertRpxToPx(cssText, scale = DEFAULT_RPX_SCALE) {
  if (!cssText) return '';
  return String(cssText).replace(/(-?\d+(?:\.\d+)?)rpx\b/gi, (_, numStr) => {
    const val = parseFloat(numStr) * scale;
    const rounded = Math.round(val * 100) / 100;
    return `${rounded}px`;
  });
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}

function kebabToCamel(name) {
  return String(name).replace(/-([a-zA-Z0-9])/g, (_, ch) => ch.toUpperCase());
}

function stripCssComments(css) {
  return String(css).replace(/\/\*[\s\S]*?\*\//g, '');
}

const WXML_TAG_SELECTOR_MAP = {
  page: 'body, .wx-page',
  view: '.wx-view',
  text: '.wx-text',
  image: '.wx-image',
  'scroll-view': '.wx-scroll-view',
  swiper: '.wx-swiper',
  'swiper-item': '.wx-swiper-item',
  video: '.wx-video-wrap',
  button: '.wx-button',
  input: '.wx-input',
  textarea: '.wx-textarea',
  navigator: '.wx-navigator',
  icon: '.wx-icon',
  picker: '.wx-picker',
  form: '.wx-form',
  label: '.wx-label',
};

function transformSelectorList(selectorText, scopeSelector) {
  const parts = selectorText.split(',');
  const mapped = parts.map((rawPart) => {
    let sel = rawPart.trim();
    if (!sel) return sel;

    // Replace tag names only when not preceded by '.', '#', '-', '_', or inside [...]
    sel = sel.replace(
      /(^|[\s>+~,(])(scroll-view|swiper-item|textarea|navigator|button|swiper|picker|image|input|video|label|view|text|icon|form|page)(?=$|[\s>+~,:.)\[])/g,
      (_, prefix, tag) => `${prefix}${WXML_TAG_SELECTOR_MAP[tag] || tag}`
    );

    if (scopeSelector) {
      if (sel.includes(':host')) {
        sel = sel.replace(/:host/g, scopeSelector);
      } else if (!sel.startsWith(scopeSelector) && !sel.startsWith('body')) {
        sel = `${scopeSelector} ${sel}`;
      }
    }
    return sel;
  });
  return mapped.filter(Boolean).join(', ');
}

function transformCssBlocks(cssText, scopeSelector) {
  let out = '';
  let i = 0;
  const n = cssText.length;

  while (i < n) {
    // Skip whitespace
    while (i < n && /\s/.test(cssText[i])) {
      out += cssText[i];
      i += 1;
    }
    if (i >= n) break;

    // Read header up to '{' or ';'
    let header = '';
    let quote = null;
    while (i < n) {
      const ch = cssText[i];
      if (quote) {
        header += ch;
        if (ch === '\\' && i + 1 < n) {
          header += cssText[i + 1];
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
        i += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        header += ch;
        i += 1;
        continue;
      }
      if (ch === '{' || ch === ';') {
        break;
      }
      header += ch;
      i += 1;
    }

    if (i >= n) {
      out += header;
      break;
    }

    if (cssText[i] === ';') {
      out += `${header};`;
      i += 1;
      continue;
    }

    // Found '{' -> find matching '}'
    i += 1;
    let depth = 1;
    let body = '';
    quote = null;
    while (i < n && depth > 0) {
      const ch = cssText[i];
      if (quote) {
        body += ch;
        if (ch === '\\' && i + 1 < n) {
          body += cssText[i + 1];
          i += 2;
          continue;
        }
        if (ch === quote) quote = null;
        i += 1;
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        body += ch;
        i += 1;
        continue;
      }
      if (ch === '{') depth += 1;
      else if (ch === '}') {
        depth -= 1;
        if (depth === 0) {
          i += 1;
          break;
        }
      }
      body += ch;
      i += 1;
    }

    const trimmedHeader = header.trim();
    if (trimmedHeader.startsWith('@media') || trimmedHeader.startsWith('@supports')) {
      out += `${trimmedHeader} {\n${transformCssBlocks(body, scopeSelector)}\n}\n`;
    } else if (trimmedHeader.startsWith('@')) {
      out += `${trimmedHeader} {\n${body}\n}\n`;
    } else {
      const transformedSel = transformSelectorList(trimmedHeader, scopeSelector);
      out += `${transformedSel} {\n${body}\n}\n`;
    }
  }

  return out;
}

function wxssToCss(
  wxssText,
  { filePath = null, miniprogramDir = null, scopeSelector = null, visited = new Set(), scale = DEFAULT_RPX_SCALE } = {}
) {
  if (!wxssText) return '';
  let resolvedImports = '';
  const cleaned = stripCssComments(wxssText);
  const withoutImports = cleaned.replace(/@import\s+(['"])([^'"]+)\1\s*;?/g, (_, _q, impPath) => {
    if (!filePath && !miniprogramDir) return '';
    const baseDir = filePath ? path.dirname(filePath) : miniprogramDir;
    const target = impPath.startsWith('/') && miniprogramDir
      ? path.join(miniprogramDir, impPath.slice(1))
      : path.resolve(baseDir, impPath);
    const canon = process.platform === 'win32' ? target.toLowerCase() : target;
    if (visited.has(canon) || !fs.existsSync(target)) {
      return '';
    }
    visited.add(canon);
    const subContent = fs.readFileSync(target, 'utf8').replace(/^\uFEFF/, '');
    resolvedImports += `${wxssToCss(subContent, {
      filePath: target,
      miniprogramDir,
      scopeSelector,
      visited,
      scale,
    })}\n`;
    return '';
  });

  const pxText = convertRpxToPx(withoutImports, scale);
  const transformed = transformCssBlocks(pxText, scopeSelector);
  return `${resolvedImports}${transformed}`;
}

function parseWxmlToAst(wxmlText) {
  const root = { type: 'root', children: [] };
  const stack = [root];
  let i = 0;
  const len = (wxmlText || '').length;

  const pushText = (text) => {
    if (!text) return;
    const parent = stack[stack.length - 1];
    parent.children.push({ type: 'text', value: text });
  };

  while (i < len) {
    if (wxmlText.startsWith('<!--', i)) {
      const end = wxmlText.indexOf('-->', i + 4);
      if (end === -1) break;
      i = end + 3;
      continue;
    }

    const nextLt = wxmlText.indexOf('<', i);
    if (nextLt === -1) {
      pushText(wxmlText.slice(i));
      break;
    }
    if (nextLt > i) {
      pushText(wxmlText.slice(i, nextLt));
      i = nextLt;
      continue;
    }

    if (wxmlText[i] === '<' && (wxmlText[i + 1] === '=' || /\s/.test(wxmlText[i + 1] || ''))) {
      pushText('<');
      i += 1;
      continue;
    }

    if (wxmlText.startsWith('</', i)) {
      const gt = wxmlText.indexOf('>', i + 2);
      if (gt === -1) break;
      const closeTag = wxmlText.slice(i + 2, gt).trim();
      i = gt + 1;
      for (let s = stack.length - 1; s > 0; s -= 1) {
        if (stack[s].tag === closeTag) {
          stack.length = s;
          break;
        }
      }
      continue;
    }

    // Opening tag
    i += 1;
    while (i < len && /\s/.test(wxmlText[i])) i += 1;
    let tagName = '';
    while (i < len && /[^\s/>]/.test(wxmlText[i])) {
      tagName += wxmlText[i];
      i += 1;
    }
    if (!tagName) continue;

    const attrs = {};
    let selfClosing = false;
    while (i < len) {
      while (i < len && /\s/.test(wxmlText[i])) i += 1;
      if (wxmlText.startsWith('/>', i)) {
        selfClosing = true;
        i += 2;
        break;
      }
      if (wxmlText[i] === '>') {
        i += 1;
        break;
      }

      let attrName = '';
      while (i < len && /[^\s=/>]/.test(wxmlText[i])) {
        attrName += wxmlText[i];
        i += 1;
      }
      if (!attrName) {
        i += 1;
        continue;
      }
      while (i < len && /\s/.test(wxmlText[i])) i += 1;
      let attrVal = true;
      if (wxmlText[i] === '=') {
        i += 1;
        while (i < len && /\s/.test(wxmlText[i])) i += 1;
        const quote = wxmlText[i];
        if (quote === '"' || quote === "'") {
          i += 1;
          let raw = '';
          let mDepth = 0;
          while (i < len) {
            if (wxmlText.startsWith('{{', i)) {
              mDepth += 1;
              raw += '{{';
              i += 2;
              continue;
            }
            if (mDepth > 0 && wxmlText.startsWith('}}', i)) {
              mDepth -= 1;
              raw += '}}';
              i += 2;
              continue;
            }
            if (mDepth === 0 && wxmlText[i] === quote) {
              i += 1;
              break;
            }
            raw += wxmlText[i];
            i += 1;
          }
          attrVal = raw;
        } else {
          let raw = '';
          while (i < len && /[^\s/>]/.test(wxmlText[i])) {
            raw += wxmlText[i];
            i += 1;
          }
          attrVal = raw;
        }
      }
      attrs[attrName] = attrVal;
    }

    if (tagName.toLowerCase() === 'wxs' && !selfClosing) {
      const closeWxs = wxmlText.indexOf('</wxs>', i);
      let inlineCode = '';
      if (closeWxs !== -1) {
        inlineCode = wxmlText.slice(i, closeWxs);
        i = closeWxs + 6;
      } else {
        inlineCode = wxmlText.slice(i);
        i = len;
      }
      stack[stack.length - 1].children.push({
        type: 'element',
        tag: tagName,
        attrs,
        children: [{ type: 'text', value: inlineCode }],
      });
      continue;
    }

    const node = {
      type: 'element',
      tag: tagName,
      attrs,
      children: [],
    };
    stack[stack.length - 1].children.push(node);
    if (!selfClosing) {
      stack.push(node);
    }
  }

  return root;
}

function evalExpression(expr, scope, { asObject = false } = {}) {
  const trimmed = String(expr || '').trim();
  if (!trimmed) return undefined;
  const ctx = vm.createContext({
    Object,
    Array,
    String,
    Number,
    Boolean,
    Math,
    Date,
    JSON,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    ...scope,
  });
  const code = asObject ? `({ ${trimmed} })` : `(${trimmed})`;
  try {
    return vm.runInContext(code, ctx, { timeout: 250 });
  } catch {
    if (asObject) {
      try {
        return vm.runInContext(`(${trimmed})`, ctx, { timeout: 250 });
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
}

function evalMustacheValue(rawVal, scope, { preserveType = false, asObject = false } = {}) {
  if (typeof rawVal !== 'string') return rawVal;
  const trimmed = rawVal.trim();
  const singleMatch = trimmed.match(/^\{\{([\s\S]+)\}\}$/);
  if (singleMatch && !singleMatch[1].includes('}}')) {
    const res = evalExpression(singleMatch[1], scope, { asObject });
    if (preserveType) return res;
    return res === undefined || res === null ? '' : String(res);
  }
  if (!rawVal.includes('{{')) {
    return rawVal;
  }
  return rawVal.replace(/\{\{([\s\S]*?)\}\}/g, (_, expr) => {
    const val = evalExpression(expr, scope);
    return val === undefined || val === null ? '' : String(val);
  });
}

const SYNTHETIC_EXAMPLE_URL_RE = /^https?:\/\/([^/]+\.)?example\.(edu|com|org|net)(\/|$)/i;

function resolveAssetUrl(src, { currentWxmlPath, miniprogramDir, assetBaseUrl }) {
  if (!src) return FALLBACK_SVG_DATA_URI;
  const trimmed = String(src).trim();
  if (!trimmed) return FALLBACK_SVG_DATA_URI;
  if (/^(data:|blob:|https?:\/\/)/i.test(trimmed)) {
    return trimmed;
  }
  if (/^wxfile:/i.test(trimmed)) {
    return FALLBACK_SVG_DATA_URI;
  }
  if (miniprogramDir) {
    const abs = trimmed.startsWith('/')
      ? path.join(miniprogramDir, trimmed.slice(1))
      : path.resolve(currentWxmlPath ? path.dirname(currentWxmlPath) : miniprogramDir, trimmed);
    const rel = path.relative(miniprogramDir, abs).replace(/\\/g, '/');
    if (!rel.startsWith('..') && !path.isAbsolute(rel)) {
      if (assetBaseUrl) {
        return `${assetBaseUrl.replace(/\/+$/, '')}/${rel.split('/').map(encodeURIComponent).join('/')}`;
      }
      return `file:///${abs.replace(/\\/g, '/')}`;
    }
    if (assetBaseUrl) {
      return `${assetBaseUrl.replace(/\/+$/, '')}/__missing__/${encodeURIComponent(trimmed)}`;
    }
    return `file:///${abs.replace(/\\/g, '/')}`;
  }
  if (assetBaseUrl) {
    return `${assetBaseUrl.replace(/\/+$/, '')}/__missing__/${encodeURIComponent(trimmed)}`;
  }
  return FALLBACK_SVG_DATA_URI;
}

function resolveVideoMedia(rawSrc, rawPoster, ctx) {
  const trimmedSrc = typeof rawSrc === 'string' ? rawSrc.trim() : '';
  const trimmedPoster = typeof rawPoster === 'string' ? rawPoster.trim() : '';

  const posterSrc =
    trimmedPoster && !SYNTHETIC_EXAMPLE_URL_RE.test(trimmedPoster)
      ? resolveAssetUrl(trimmedPoster, ctx)
      : FALLBACK_SVG_DATA_URI;

  let videoSrc = null;
  if (trimmedSrc && !/^wxfile:/i.test(trimmedSrc) && !SYNTHETIC_EXAMPLE_URL_RE.test(trimmedSrc)) {
    if (/^(data:|blob:|https?:\/\/)/i.test(trimmedSrc)) {
      videoSrc = trimmedSrc;
    } else {
      videoSrc = resolveAssetUrl(trimmedSrc, ctx);
    }
  }

  return { videoSrc, posterSrc, rawSrc: trimmedSrc };
}

function renderIconSvg(type, sizePx = 23, color = '') {
  const fill = color || (type === 'success' ? '#10B981' : type === 'warn' ? '#F59E0B' : '#71717A');
  if (type === 'search') {
    return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 24 24" fill="none" stroke="${fill}" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="20" y1="20" x2="16.2" y2="16.2"/></svg>`;
  }
  if (type === 'clear' || type === 'cancel') {
    return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 24 24" fill="${fill}"><circle cx="12" cy="12" r="10"/><path d="M15 9l-6 6M9 9l6 6" stroke="#fff" stroke-width="2"/></svg>`;
  }
  return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 24 24" fill="${fill}"><circle cx="12" cy="12" r="10"/><path d="M9 12l2 2 4-4" stroke="#fff" stroke-width="2" fill="none"/></svg>`;
}

function renderWxmlFragment(wxmlText, data = {}, options = {}) {
  const {
    currentWxmlPath = null,
    miniprogramDir = null,
    runtime = null,
    usingComponents = {},
    assetBaseUrl = null,
    scale = DEFAULT_RPX_SCALE,
    slots = { default: '', named: {} },
    extraStyles = [],
    mountedComponents = [],
    warnings = [],
    templates = new Map(),
    visitedTemplates = new Set(),
    componentOverrides = {},
  } = options;

  const ast = parseWxmlToAst(wxmlText);
  const baseScope = { ...(data || {}) };

  function wrapWxsExports(modExports, modName) {
    const wrapFn = (fn, label) =>
      function wxsWrapped(...args) {
        try {
          return fn.apply(this, args);
        } catch (err) {
          warnings.push(
            `WXS runtime error in "${modName}${label}": ${err && err.message ? err.message : String(err)}`
          );
          return undefined;
        }
      };

    if (typeof modExports === 'function') {
      return wrapFn(modExports, '');
    }
    if (modExports && typeof modExports === 'object') {
      const wrapped = {};
      for (const k of Object.keys(modExports)) {
        const v = modExports[k];
        wrapped[k] = typeof v === 'function' ? wrapFn(v, `.${k}`) : v;
      }
      return wrapped;
    }
    return modExports;
  }

  function loadWxsNode(node, scope) {
    const modName = node.attrs.module;
    if (!modName) return;
    let code = '';
    if (typeof node.attrs.src === 'string') {
      if (!currentWxmlPath && !miniprogramDir) {
        warnings.push(`WXS module "${modName}" src not found: ${node.attrs.src}`);
        return;
      }
      const target = node.attrs.src.startsWith('/') && miniprogramDir
        ? path.join(miniprogramDir, node.attrs.src.slice(1))
        : path.resolve(currentWxmlPath ? path.dirname(currentWxmlPath) : miniprogramDir, node.attrs.src);
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        warnings.push(`WXS module "${modName}" src not found: ${node.attrs.src}`);
        return;
      }
      code = fs.readFileSync(target, 'utf8').replace(/^\uFEFF/, '');
    } else {
      code = node.children.map((c) => c.value || '').join('');
    }
    if (!code) return;
    try {
      const mod = { exports: {} };
      const ctx = vm.createContext({
        module: mod,
        exports: mod.exports,
        getRegExp: (p, f) => new RegExp(p, f),
        getDate: (...a) => new Date(...a),
        Object,
        Array,
        String,
        Number,
        Boolean,
        Math,
        JSON,
        parseInt,
        parseFloat,
        isNaN,
        isFinite,
        encodeURIComponent,
        decodeURIComponent,
      });
      vm.runInContext(code, ctx, { timeout: 250 });
      scope[modName] = wrapWxsExports(mod.exports, modName);
    } catch (err) {
      warnings.push(`WXS module "${modName}" execution error: ${err.message}`);
    }
  }

  function resolveRelativeWxml(src) {
    if (!src || (!currentWxmlPath && !miniprogramDir)) return null;
    const baseDir = currentWxmlPath ? path.dirname(currentWxmlPath) : miniprogramDir;
    const target = src.startsWith('/') && miniprogramDir
      ? path.join(miniprogramDir, src.slice(1))
      : path.resolve(baseDir, src);
    const finalPath = fs.existsSync(target) ? target : fs.existsSync(`${target}.wxml`) ? `${target}.wxml` : null;
    return finalPath;
  }

  function renderChildren(children, scope, slotCollector = null) {
    let html = '';
    let prevCondResult = null;

    const appendRendered = (node, targetScope, piece) => {
      if (!slotCollector) {
        html += piece;
        return;
      }
      if (node && node.attrs && typeof node.attrs.slot === 'string' && node.attrs.slot.trim() !== '') {
        const sName = String(evalMustacheValue(node.attrs.slot, targetScope));
        slotCollector.named[sName] = (slotCollector.named[sName] || '') + piece;
      } else {
        slotCollector.default += piece;
      }
    };

    // Hoist direct <wxs> children so modules declared later in a template are available
    for (const child of children) {
      if (child.type === 'element' && child.tag === 'wxs') {
        loadWxsNode(child, scope);
      }
    }

    for (const child of children) {
      if (child.type === 'text') {
        const txt = evalMustacheValue(child.value, scope);
        const escaped = escapeHtml(txt);
        if (slotCollector) {
          slotCollector.default += escaped;
        } else {
          html += escaped;
        }
        continue;
      }
      if (child.type !== 'element') continue;

      const tag = child.tag;
      const attrs = child.attrs || {};

      if (tag === 'wxs') {
        continue;
      }

      if (tag === 'import') {
        const impPath = resolveRelativeWxml(attrs.src);
        if (impPath && !visitedTemplates.has(impPath)) {
          visitedTemplates.add(impPath);
          const impAst = parseWxmlToAst(fs.readFileSync(impPath, 'utf8').replace(/^\uFEFF/, ''));
          for (const n of impAst.children) {
            if (n.type === 'element' && n.tag === 'template' && typeof n.attrs.name === 'string') {
              templates.set(n.attrs.name, { node: n, filePath: impPath });
            }
          }
        }
        continue;
      }

      if (tag === 'template' && typeof attrs.name === 'string') {
        templates.set(attrs.name, { node: child, filePath: currentWxmlPath });
        continue;
      }

      const hasFor = Object.prototype.hasOwnProperty.call(attrs, 'wx:for');
      const hasIf = Object.prototype.hasOwnProperty.call(attrs, 'wx:if');
      const hasElif = Object.prototype.hasOwnProperty.call(attrs, 'wx:elif');
      const hasElse = Object.prototype.hasOwnProperty.call(attrs, 'wx:else');

      // Evaluate wx:for BEFORE wx:if when both appear on the same element (WeChat semantics)
      if (hasFor) {
        prevCondResult = null;
        let listVal = evalMustacheValue(attrs['wx:for'], scope, { preserveType: true });
        if (typeof listVal === 'number') {
          listVal = Array.from({ length: Math.max(0, Math.floor(listVal)) }, (_, idx) => idx);
        } else if (typeof listVal === 'string') {
          listVal = listVal.split('');
        }
        const itemName = typeof attrs['wx:for-item'] === 'string' ? attrs['wx:for-item'] : 'item';
        const indexName = typeof attrs['wx:for-index'] === 'string' ? attrs['wx:for-index'] : 'index';
        if (Array.isArray(listVal)) {
          for (let idx = 0; idx < listVal.length; idx += 1) {
            const iterScope = { ...scope, [itemName]: listVal[idx], [indexName]: idx };
            if (hasIf && !Boolean(evalMustacheValue(attrs['wx:if'], iterScope, { preserveType: true }))) {
              continue;
            }
            appendRendered(child, iterScope, renderSingleElement(child, iterScope));
          }
        } else if (listVal && typeof listVal === 'object') {
          for (const [ok, ov] of Object.entries(listVal)) {
            const iterScope = { ...scope, [itemName]: ov, [indexName]: ok };
            if (hasIf && !Boolean(evalMustacheValue(attrs['wx:if'], iterScope, { preserveType: true }))) {
              continue;
            }
            appendRendered(child, iterScope, renderSingleElement(child, iterScope));
          }
        }
        continue;
      }

      // Handle wx:if / wx:elif / wx:else
      if (hasIf) {
        const cond = Boolean(evalMustacheValue(attrs['wx:if'], scope, { preserveType: true }));
        prevCondResult = cond;
        if (!cond) continue;
      } else if (hasElif) {
        if (prevCondResult === true) continue;
        const cond = Boolean(evalMustacheValue(attrs['wx:elif'], scope, { preserveType: true }));
        if (cond) {
          prevCondResult = true;
        } else {
          continue;
        }
      } else if (hasElse) {
        const wasTrue = prevCondResult === true;
        prevCondResult = null;
        if (wasTrue) continue;
      } else {
        prevCondResult = null;
      }

      appendRendered(child, scope, renderSingleElement(child, scope));
    }

    return html;
  }

  function renderSingleElement(node, scope) {
    const tag = node.tag;
    const attrs = node.attrs || {};

    if (tag === 'block') {
      return renderChildren(node.children, scope);
    }

    if (tag === 'include') {
      const incPath = resolveRelativeWxml(attrs.src);
      if (!incPath) return '';
      const incHtml = renderWxmlFragment(
        fs.readFileSync(incPath, 'utf8').replace(/^\uFEFF/, ''),
        scope,
        {
          ...options,
          currentWxmlPath: incPath,
          templates,
          visitedTemplates,
        }
      );
      return incHtml.html;
    }

    if (tag === 'template' && typeof attrs.is === 'string') {
      const tplName = String(evalMustacheValue(attrs.is, scope));
      const tpl = templates.get(tplName);
      if (!tpl) {
        warnings.push(`Template "${tplName}" not found`);
        return '';
      }
      const tplData = typeof attrs.data === 'string'
        ? evalMustacheValue(attrs.data, scope, { preserveType: true, asObject: true })
        : {};
      const tplScope = { ...scope, ...(tplData && typeof tplData === 'object' ? tplData : {}) };
      return renderChildren(tpl.node.children, tplScope);
    }

    if (tag === 'slot') {
      const slotName = typeof attrs.name === 'string' ? String(evalMustacheValue(attrs.name, scope)) : '';
      if (slotName && slots.named && Object.prototype.hasOwnProperty.call(slots.named, slotName)) {
        return slots.named[slotName];
      }
      return slots.default || '';
    }

    // Custom component check
    if (usingComponents && usingComponents[tag] && runtime) {
      return renderCustomComponent(node, scope, usingComponents[tag]);
    }

    // Build standard HTML element attributes
    const htmlAttrList = [];
    let wxBaseClass = '';
    const rawClass = typeof attrs.class === 'string' ? String(evalMustacheValue(attrs.class, scope)).trim() : '';
    const isHidden = Object.prototype.hasOwnProperty.call(attrs, 'hidden')
      ? Boolean(evalMustacheValue(attrs.hidden, scope, { preserveType: true }))
      : false;

    const rawStyle = typeof attrs.style === 'string'
      ? convertRpxToPx(String(evalMustacheValue(attrs.style, scope)), scale)
      : '';

    const dataAttrs = [];
    for (const [k, v] of Object.entries(attrs)) {
      if (
        k.startsWith('wx:') ||
        k === 'class' ||
        k === 'style' ||
        k === 'hidden' ||
        k === 'slot'
      ) {
        continue;
      }
      if (/^(bind|catch|mut-bind|capture-bind|capture-catch):?([a-zA-Z_][\w-]*)$/.test(k)) {
        const evtType = k.replace(/^(?:bind|catch|mut-bind|capture-bind|capture-catch):?/, '');
        const handlerName = String(v || '').trim();
        dataAttrs.push(`data-wx-event="${escapeAttr(k)}"`);
        if (evtType === 'tap') {
          dataAttrs.push(`data-wx-tap="${escapeAttr(handlerName)}"`);
        }
        continue;
      }
      if (k.startsWith('data-') || k === 'id' || k === 'role' || k.startsWith('aria-')) {
        const evaled = v === true ? '' : String(evalMustacheValue(v, scope));
        dataAttrs.push(`${k}="${escapeAttr(evaled)}"`);
      }
    }

    if (isHidden) {
      dataAttrs.push('hidden');
    }

    const buildClassAttr = (baseCls) => {
      const parts = [baseCls, rawClass, isHidden ? 'wx-hidden' : ''].filter(Boolean);
      return `class="${escapeAttr(parts.join(' '))}"`;
    };

    const styleAttr = rawStyle ? `style="${escapeAttr(rawStyle)}"` : '';

    if (tag === 'view' || tag === 'picker' || tag === 'form' || tag === 'label') {
      wxBaseClass = `wx-${tag}`;
      const htmlTag = tag === 'form' ? 'form' : tag === 'label' ? 'label' : 'div';
      const inner = renderChildren(node.children, scope);
      return `<${htmlTag} ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${inner}</${htmlTag}>`;
    }

    if (tag === 'text') {
      wxBaseClass = 'wx-text';
      const selectable = attrs.selectable !== undefined || attrs['user-select'] !== undefined;
      if (selectable) dataAttrs.push('data-selectable="true"');
      const inner = renderChildren(node.children, scope);
      return `<span ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${inner}</span>`;
    }

    if (tag === 'image') {
      wxBaseClass = 'wx-image';
      const rawSrc = typeof attrs.src === 'string' ? String(evalMustacheValue(attrs.src, scope)) : '';
      const resolvedSrc = resolveAssetUrl(rawSrc, { currentWxmlPath, miniprogramDir, assetBaseUrl });
      const mode = typeof attrs.mode === 'string' ? String(evalMustacheValue(attrs.mode, scope)) : 'scaleToFill';
      let modeStyle = 'object-fit: fill;';
      if (mode === 'aspectFill') modeStyle = 'object-fit: cover;';
      else if (mode === 'aspectFit') modeStyle = 'object-fit: contain;';
      else if (mode === 'widthFix') modeStyle = 'width: 100%; height: auto;';
      else if (mode === 'heightFix') modeStyle = 'height: 100%; width: auto;';
      const combinedStyle = [modeStyle, rawStyle].filter(Boolean).join(' ');
      return `<img ${[buildClassAttr(wxBaseClass), `src="${escapeAttr(resolvedSrc)}"`, `style="${escapeAttr(combinedStyle)}"`, `data-mode="${escapeAttr(mode)}"`, ...dataAttrs].filter(Boolean).join(' ')} />`;
    }

    if (tag === 'scroll-view') {
      wxBaseClass = 'wx-scroll-view';
      const sx = attrs['scroll-x'] !== undefined && Boolean(evalMustacheValue(attrs['scroll-x'], scope, { preserveType: true }));
      const sy = attrs['scroll-y'] !== undefined && Boolean(evalMustacheValue(attrs['scroll-y'], scope, { preserveType: true }));
      if (sx) dataAttrs.push('data-scroll-x="true"');
      if (sy) dataAttrs.push('data-scroll-y="true"');
      const inner = renderChildren(node.children, scope);
      return `<div ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${inner}</div>`;
    }

    if (tag === 'swiper') {
      wxBaseClass = 'wx-swiper';
      const inner = renderChildren(node.children, scope);
      return `<div ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${inner}</div>`;
    }

    if (tag === 'swiper-item') {
      wxBaseClass = 'wx-swiper-item';
      const inner = renderChildren(node.children, scope);
      return `<div ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${inner}</div>`;
    }

    if (tag === 'video') {
      wxBaseClass = 'wx-video-wrap';
      const rawSrc = typeof attrs.src === 'string' ? String(evalMustacheValue(attrs.src, scope)) : '';
      const rawPoster = typeof attrs.poster === 'string' ? String(evalMustacheValue(attrs.poster, scope)) : '';
      const { videoSrc, posterSrc, rawSrc: trimmedSrc } = resolveVideoMedia(rawSrc, rawPoster, {
        currentWxmlPath,
        miniprogramDir,
        assetBaseUrl,
      });
      const videoSrcAttr = videoSrc ? ` src="${escapeAttr(videoSrc)}"` : '';
      const rawSrcDataAttr = trimmedSrc ? ` data-wx-src="${escapeAttr(trimmedSrc)}"` : '';
      const inner = renderChildren(node.children, scope);
      return `<div ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}><video class="wx-video-el"${videoSrcAttr}${rawSrcDataAttr} poster="${escapeAttr(posterSrc)}" playsinline></video><img class="wx-video-poster" src="${escapeAttr(posterSrc)}" alt="video poster" />${inner}</div>`;
    }

    if (tag === 'button') {
      wxBaseClass = 'wx-button';
      const size = typeof attrs.size === 'string' ? String(evalMustacheValue(attrs.size, scope)) : 'default';
      const btnType = typeof attrs.type === 'string' ? String(evalMustacheValue(attrs.type, scope)) : 'default';
      const disabled = attrs.disabled !== undefined && Boolean(evalMustacheValue(attrs.disabled, scope, { preserveType: true }));
      dataAttrs.push(`data-size="${escapeAttr(size)}"`);
      dataAttrs.push(`data-type="${escapeAttr(btnType)}"`);
      if (disabled) dataAttrs.push('disabled');
      const inner = renderChildren(node.children, scope);
      return `<button type="button" ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${inner}</button>`;
    }

    if (tag === 'input') {
      wxBaseClass = 'wx-input';
      const val = typeof attrs.value === 'string' ? String(evalMustacheValue(attrs.value, scope)) : '';
      const placeholder = typeof attrs.placeholder === 'string' ? String(evalMustacheValue(attrs.placeholder, scope)) : '';
      const isPassword = attrs.password !== undefined && Boolean(evalMustacheValue(attrs.password, scope, { preserveType: true }));
      const rawType = typeof attrs.type === 'string' ? String(evalMustacheValue(attrs.type, scope)) : 'text';
      const inputType = isPassword ? 'password' : rawType === 'digit' || rawType === 'number' ? 'number' : 'text';
      const disabled = attrs.disabled !== undefined && Boolean(evalMustacheValue(attrs.disabled, scope, { preserveType: true }));
      if (disabled) dataAttrs.push('disabled');
      return `<input type="${escapeAttr(inputType)}" value="${escapeAttr(val)}" placeholder="${escapeAttr(placeholder)}" ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')} />`;
    }

    if (tag === 'textarea') {
      wxBaseClass = 'wx-textarea';
      const val = typeof attrs.value === 'string' ? String(evalMustacheValue(attrs.value, scope)) : '';
      const placeholder = typeof attrs.placeholder === 'string' ? String(evalMustacheValue(attrs.placeholder, scope)) : '';
      const disabled = attrs.disabled !== undefined && Boolean(evalMustacheValue(attrs.disabled, scope, { preserveType: true }));
      if (disabled) dataAttrs.push('disabled');
      return `<textarea placeholder="${escapeAttr(placeholder)}" ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${escapeHtml(val)}</textarea>`;
    }

    if (tag === 'navigator') {
      wxBaseClass = 'wx-navigator';
      const url = typeof attrs.url === 'string' ? String(evalMustacheValue(attrs.url, scope)) : '';
      if (url) dataAttrs.push(`data-url="${escapeAttr(url)}"`);
      const inner = renderChildren(node.children, scope);
      return `<a href="javascript:void(0)" ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${inner}</a>`;
    }

    if (tag === 'icon') {
      wxBaseClass = 'wx-icon';
      const type = typeof attrs.type === 'string' ? String(evalMustacheValue(attrs.type, scope)) : 'info';
      const rawSize = typeof attrs.size === 'string' ? String(evalMustacheValue(attrs.size, scope)) : '23';
      const color = typeof attrs.color === 'string' ? String(evalMustacheValue(attrs.color, scope)) : '';
      const sizePx = /rpx$/i.test(rawSize)
        ? Math.round(parseFloat(rawSize) * scale * 100) / 100
        : parseFloat(rawSize) || 23;
      return `<span role="img" ${[buildClassAttr(wxBaseClass), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${renderIconSvg(type, sizePx, color)}</span>`;
    }

    // Fallback generic tag
    const inner = renderChildren(node.children, scope);
    return `<div ${[buildClassAttr(`wx-${tag}`), styleAttr, ...dataAttrs].filter(Boolean).join(' ')}>${inner}</div>`;
  }

  function renderCustomComponent(node, scope, compRefPath) {
    const tag = node.tag;
    const attrs = node.attrs || {};
    const props = {};
    const passAttrs = [];

    const rawClass = typeof attrs.class === 'string' ? String(evalMustacheValue(attrs.class, scope)).trim() : '';
    const rawStyle = typeof attrs.style === 'string'
      ? convertRpxToPx(String(evalMustacheValue(attrs.style, scope)), scale)
      : '';
    const isHidden = Object.prototype.hasOwnProperty.call(attrs, 'hidden')
      ? Boolean(evalMustacheValue(attrs.hidden, scope, { preserveType: true }))
      : false;

    for (const [k, v] of Object.entries(attrs)) {
      if (k.startsWith('wx:') || k === 'class' || k === 'style' || k === 'hidden' || k === 'slot') {
        continue;
      }
      if (/^(bind|catch|mut-bind|capture-bind|capture-catch):?/.test(k)) {
        const evtType = k.replace(/^(?:bind|catch|mut-bind|capture-bind|capture-catch):?/, '');
        passAttrs.push(`data-wx-event="${escapeAttr(k)}"`);
        if (evtType === 'tap') passAttrs.push(`data-wx-tap="${escapeAttr(String(v || ''))}"`);
        continue;
      }
      if (k === 'id' || k.startsWith('data-')) {
        const evaled = v === true ? '' : String(evalMustacheValue(v, scope));
        passAttrs.push(`${k}="${escapeAttr(evaled)}"`);
        if (k === 'id') props.id = evaled;
        continue;
      }
      const camelKey = kebabToCamel(k);
      props[camelKey] = v === true ? true : evalMustacheValue(v, scope, { preserveType: true });
    }

    let compCtrl;
    try {
      compCtrl = runtime.mountComponent(compRefPath, props, {
        fromDir: currentWxmlPath ? path.dirname(currentWxmlPath) : miniprogramDir,
      });
    } catch (err) {
      warnings.push(`Failed to mount component <${tag}> (${compRefPath}): ${err.message}`);
      return `<div class="wx-comp wx-comp--${escapeAttr(tag)}">${renderChildren(node.children, scope)}</div>`;
    }

    mountedComponents.push({ tag, route: compRefPath, files: compCtrl.files });

    if (componentOverrides && props.id && componentOverrides[props.id]) {
      compCtrl.setData(componentOverrides[props.id]);
    }

    // Prepare slot projections (default + named) honoring wx:if/wx:elif/wx:else/wx:for
    const slotCollector = { default: '', named: {} };
    renderChildren(node.children || [], scope, slotCollector);
    const namedSlots = slotCollector.named;
    const defaultSlotHtml = slotCollector.default;

    const compJson = fs.existsSync(compCtrl.files.jsonPath)
      ? JSON.parse(fs.readFileSync(compCtrl.files.jsonPath, 'utf8').replace(/^\uFEFF/, ''))
      : {};
    const appJson = runtime.getAppJson ? runtime.getAppJson() : {};
    const compUsing = {
      ...(appJson.usingComponents || {}),
      ...(compJson.usingComponents || {}),
    };

    const scopeSelector = `.wx-comp--${tag}`;
    const styleIsolation = compJson.styleIsolation || 'isolated';
    if (fs.existsSync(compCtrl.files.wxssPath)) {
      const compWxss = fs.readFileSync(compCtrl.files.wxssPath, 'utf8').replace(/^\uFEFF/, '');
      const compCss = wxssToCss(compWxss, {
        filePath: compCtrl.files.wxssPath,
        miniprogramDir,
        scopeSelector: styleIsolation === 'shared' ? null : scopeSelector,
        scale,
      });
      extraStyles.push(compCss);
    }

    const compWxml = fs.existsSync(compCtrl.files.wxmlPath)
      ? fs.readFileSync(compCtrl.files.wxmlPath, 'utf8').replace(/^\uFEFF/, '')
      : '';
    const innerRes = renderWxmlFragment(compWxml, compCtrl.data, {
      ...options,
      currentWxmlPath: compCtrl.files.wxmlPath,
      usingComponents: compUsing,
      slots: { default: defaultSlotHtml, named: namedSlots },
      extraStyles,
      mountedComponents,
      warnings,
      templates: new Map(),
      visitedTemplates: new Set(),
    });

    const cls = ['wx-comp', `wx-comp--${tag}`, rawClass, isHidden ? 'wx-hidden' : ''].filter(Boolean).join(' ');
    const st = rawStyle ? `style="${escapeAttr(rawStyle)}"` : '';
    if (isHidden) passAttrs.push('hidden');

    return `<div class="${escapeAttr(cls)}" data-component="${escapeAttr(tag)}" ${[st, ...passAttrs].filter(Boolean).join(' ')}>${innerRes.html}</div>`;
  }

  const bodyHtml = renderChildren(ast.children, baseScope);
  return { html: bodyHtml, warnings };
}

function renderTabBarHtml(appJson, currentRoute, opts = {}) {
  if (!appJson || !appJson.tabBar || !Array.isArray(appJson.tabBar.list)) {
    return { html: '', extraStyles: [] };
  }
  const list = appJson.tabBar.list;
  const normalizedRoute = String(currentRoute || '').replace(/^\/+/, '');
  const tabIdx = list.findIndex((item) => item && String(item.pagePath).replace(/^\/+/, '') === normalizedRoute);
  if (tabIdx === -1) {
    return { html: '', extraStyles: [] };
  }

  const {
    miniprogramDir = null,
    runtime = null,
    ctrl = null,
    assetBaseUrl = null,
    scale = DEFAULT_RPX_SCALE,
    warnings = [],
  } = opts;

  if (appJson.tabBar.custom === true && miniprogramDir && runtime) {
    const customWxmlPath = path.join(miniprogramDir, 'custom-tab-bar', 'index.wxml');
    const customJsPath = path.join(miniprogramDir, 'custom-tab-bar', 'index.js');
    if (fs.existsSync(customWxmlPath) && fs.existsSync(customJsPath)) {
      const tabBarInst =
        ctrl && ctrl.instance && typeof ctrl.instance.getTabBar === 'function'
          ? ctrl.instance.getTabBar()
          : null;
      const isDark = Boolean(ctrl && ctrl.data && ctrl.data.isDark);
      const unreadCount = Number(
        ctrl && ctrl.data && ctrl.data.unreadCount !== undefined
          ? ctrl.data.unreadCount
          : (tabBarInst && tabBarInst.data && tabBarInst.data.unreadCount) || 0
      );
      const tbCtrl = runtime.mountComponent(
        'custom-tab-bar/index',
        { selected: tabIdx, isDark, unreadCount },
        { fromDir: miniprogramDir }
      );
      const tbStyles = [];
      const tbJson = fs.existsSync(tbCtrl.files.jsonPath)
        ? JSON.parse(fs.readFileSync(tbCtrl.files.jsonPath, 'utf8').replace(/^\uFEFF/, ''))
        : {};
      const styleIsolation = tbJson.styleIsolation || 'isolated';
      if (fs.existsSync(tbCtrl.files.wxssPath)) {
        const tbWxss = fs.readFileSync(tbCtrl.files.wxssPath, 'utf8').replace(/^\uFEFF/, '');
        tbStyles.push(
          wxssToCss(tbWxss, {
            filePath: tbCtrl.files.wxssPath,
            miniprogramDir,
            scopeSelector: styleIsolation === 'shared' ? null : '.wx-comp--custom-tab-bar',
            scale,
          })
        );
      }
      const tbWxml = fs.readFileSync(tbCtrl.files.wxmlPath, 'utf8').replace(/^\uFEFF/, '');
      const tbUsing = {
        ...(appJson.usingComponents || {}),
        ...(tbJson.usingComponents || {}),
      };
      const tbRendered = renderWxmlFragment(tbWxml, tbCtrl.data, {
        currentWxmlPath: tbCtrl.files.wxmlPath,
        miniprogramDir,
        runtime,
        usingComponents: tbUsing,
        assetBaseUrl,
        scale,
        extraStyles: tbStyles,
        warnings,
      });
      tbCtrl.detach();
      return {
        html: `<div class="wx-comp wx-comp--custom-tab-bar" data-component="custom-tab-bar">${tbRendered.html}</div>`,
        extraStyles: tbStyles,
      };
    }
  }

  const itemsHtml = list
    .map((item) => {
      const p = String(item.pagePath || '').replace(/^\/+/, '');
      const active = p === normalizedRoute;
      return `<button type="button" role="tab" aria-selected="${active ? 'true' : 'false'}" class="wx-tabbar-item${active ? ' is-active' : ''}" data-page-path="${escapeAttr(p)}" data-wx-tap="switchTab">${escapeHtml(item.text || p)}</button>`;
    })
    .join('');

  return { html: `<nav class="wx-tabbar" role="tablist">${itemsHtml}</nav>`, extraStyles: [] };
}

async function renderPageToHtml({
  miniprogramDir,
  runtime,
  route,
  query = {},
  pageController = null,
  includeTabBar = true,
  assetBaseUrl = null,
  scale = DEFAULT_RPX_SCALE,
  componentOverrides = {},
} = {}) {
  if (!runtime) {
    throw new Error('renderPageToHtml requires an active wx-runtime instance');
  }
  const mpDir = path.resolve(miniprogramDir || runtime.miniprogramDir);
  const ctrl = pageController || runtime.mountPage(route, query);
  if (typeof ctrl.flush === 'function') {
    await ctrl.flush();
  }

  const appJson = runtime.getAppJson();
  const pageJson = fs.existsSync(ctrl.files.jsonPath)
    ? JSON.parse(fs.readFileSync(ctrl.files.jsonPath, 'utf8').replace(/^\uFEFF/, ''))
    : {};

  const usingComponents = {
    ...(appJson.usingComponents || {}),
    ...(pageJson.usingComponents || {}),
  };

  const cssChunks = [DEFAULT_WX_BASE_CSS];
  const appWxssPath = path.join(mpDir, 'app.wxss');
  if (fs.existsSync(appWxssPath)) {
    cssChunks.push(
      wxssToCss(fs.readFileSync(appWxssPath, 'utf8').replace(/^\uFEFF/, ''), {
        filePath: appWxssPath,
        miniprogramDir: mpDir,
        scale,
      })
    );
  }
  if (fs.existsSync(ctrl.files.wxssPath)) {
    cssChunks.push(
      wxssToCss(fs.readFileSync(ctrl.files.wxssPath, 'utf8').replace(/^\uFEFF/, ''), {
        filePath: ctrl.files.wxssPath,
        miniprogramDir: mpDir,
        scale,
      })
    );
  }

  const extraStyles = [];
  const mountedComponents = [];
  const warnings = [];
  const wxmlText = fs.existsSync(ctrl.files.wxmlPath)
    ? fs.readFileSync(ctrl.files.wxmlPath, 'utf8').replace(/^\uFEFF/, '')
    : '';

  const rendered = renderWxmlFragment(wxmlText, ctrl.data, {
    currentWxmlPath: ctrl.files.wxmlPath,
    miniprogramDir: mpDir,
    runtime,
    usingComponents,
    assetBaseUrl,
    scale,
    extraStyles,
    mountedComponents,
    warnings,
    componentOverrides,
  });

  const tabBarRes = includeTabBar
    ? renderTabBarHtml(appJson, ctrl.route, {
        miniprogramDir: mpDir,
        runtime,
        ctrl,
        assetBaseUrl,
        scale,
        warnings,
      })
    : { html: '', extraStyles: [] };
  const tabBarHtml = tabBarRes.html;
  for (const tbCss of tabBarRes.extraStyles || []) {
    if (tbCss) extraStyles.push(tbCss);
  }

  // Deduplicate component CSS chunks while preserving order
  const seenCss = new Set();
  for (const chunk of extraStyles) {
    if (chunk && !seenCss.has(chunk)) {
      seenCss.add(chunk);
      cssChunks.push(chunk);
    }
  }

  const fullCss = cssChunks.join('\n');
  const isDark = Boolean(ctrl && ctrl.data && ctrl.data.isDark);
  const title =
    pageJson.navigationBarTitleText ||
    (appJson.window && appJson.window.navigationBarTitleText) ||
    ctrl.route;

  const fullHtml = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <title>${escapeHtml(title)}</title>
  <style>${fullCss}</style>
</head>
<body class="wx-page${tabBarHtml ? ' has-tabbar' : ''}${isDark ? ' is-dark' : ''}" data-route="${escapeAttr(ctrl.route)}">
  <main class="wx-page-root">${rendered.html}</main>
  ${tabBarHtml}
</body>
</html>`;

  return {
    html: fullHtml,
    css: fullCss,
    title,
    route: ctrl.route,
    mountedComponents,
    warnings,
  };
}

module.exports = {
  DEFAULT_RPX_SCALE,
  FALLBACK_SVG_DATA_URI,
  DEFAULT_WX_BASE_CSS,
  convertRpxToPx,
  wxssToCss,
  parseWxmlToAst,
  resolveAssetUrl,
  resolveVideoMedia,
  renderWxmlFragment,
  renderPageToHtml,
};
