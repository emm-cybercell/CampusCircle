'use strict';

const fs = require('fs');
const http = require('http');
const https = require('https');
const path = require('path');
const vm = require('vm');

const FORBIDDEN_NODE_BUILTINS = new Set([
  'assert',
  'async_hooks',
  'buffer',
  'child_process',
  'cluster',
  'console',
  'constants',
  'crypto',
  'dgram',
  'diagnostics_channel',
  'dns',
  'domain',
  'events',
  'fs',
  'fs/promises',
  'http',
  'http2',
  'https',
  'inspector',
  'module',
  'net',
  'os',
  'path',
  'perf_hooks',
  'process',
  'punycode',
  'querystring',
  'readline',
  'repl',
  'stream',
  'string_decoder',
  'sys',
  'timers',
  'tls',
  'trace_events',
  'tty',
  'url',
  'util',
  'v8',
  'vm',
  'wasi',
  'worker_threads',
  'zlib',
]);

function deepClone(value, seen = new WeakMap()) {
  if (value === null || typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return new Date(value.getTime());
  }
  if (value instanceof RegExp) {
    return new RegExp(value.source, value.flags);
  }
  if (Buffer.isBuffer(value)) {
    return Buffer.from(value);
  }
  if (seen.has(value)) {
    return seen.get(value);
  }
  if (Array.isArray(value)) {
    const out = [];
    seen.set(value, out);
    for (let i = 0; i < value.length; i += 1) {
      out[i] = deepClone(value[i], seen);
    }
    return out;
  }
  const out = {};
  seen.set(value, out);
  for (const key of Object.keys(value)) {
    out[key] = deepClone(value[key], seen);
  }
  return out;
}

function kebabToCamel(name) {
  return String(name).replace(/-([a-zA-Z0-9])/g, (_, ch) => ch.toUpperCase());
}

function parseQueryString(qs) {
  const out = {};
  if (!qs) return out;
  const raw = qs.startsWith('?') ? qs.slice(1) : qs;
  if (!raw) return out;
  for (const part of raw.split('&')) {
    if (!part) continue;
    const eqIdx = part.indexOf('=');
    if (eqIdx === -1) {
      out[decodeURIComponent(part)] = '';
    } else {
      const k = decodeURIComponent(part.slice(0, eqIdx));
      const v = decodeURIComponent(part.slice(eqIdx + 1));
      out[k] = v;
    }
  }
  return out;
}

function parseSetDataPath(pathStr) {
  const tokens = [];
  const str = String(pathStr);
  let i = 0;
  let buf = '';

  const flushProp = () => {
    if (buf.length > 0) {
      tokens.push(buf);
      buf = '';
    }
  };

  while (i < str.length) {
    const ch = str[i];
    if (ch === '.') {
      flushProp();
      i += 1;
    } else if (ch === '[') {
      flushProp();
      const closeIdx = str.indexOf(']', i + 1);
      if (closeIdx === -1) {
        throw new Error(`Invalid setData path "${pathStr}": unclosed "["`);
      }
      const inner = str.slice(i + 1, closeIdx).trim();
      if (/^\d+$/.test(inner)) {
        tokens.push(Number(inner));
      } else {
        const unquoted = inner.replace(/^['"]|['"]$/g, '');
        tokens.push(unquoted);
      }
      i = closeIdx + 1;
    } else {
      buf += ch;
      i += 1;
    }
  }
  flushProp();
  return tokens;
}

function setByPath(root, pathStr, value) {
  const segments = parseSetDataPath(pathStr);
  if (segments.length === 0) return;

  let cur = root;
  for (let i = 0; i < segments.length - 1; i += 1) {
    const seg = segments[i];
    const nextSeg = segments[i + 1];
    const shouldBeArray = typeof nextSeg === 'number';
    if (cur[seg] === null || typeof cur[seg] !== 'object') {
      cur[seg] = shouldBeArray ? [] : {};
    } else if (shouldBeArray && !Array.isArray(cur[seg])) {
      cur[seg] = [];
    }
    cur = cur[seg];
  }

  const lastSeg = segments[segments.length - 1];
  cur[lastSeg] = deepClone(value);
}

function getByPath(root, pathStr) {
  const segments = parseSetDataPath(pathStr);
  let cur = root;
  for (const seg of segments) {
    if (cur === null || cur === undefined) return undefined;
    cur = cur[seg];
  }
  return cur;
}

function getDefaultForType(typeFn) {
  if (typeFn === String) return '';
  if (typeFn === Number) return 0;
  if (typeFn === Boolean) return false;
  if (typeFn === Array) return [];
  if (typeFn === Object) return {};
  return null;
}

function normalizePropertyDef(propDef) {
  if (
    propDef === String ||
    propDef === Number ||
    propDef === Boolean ||
    propDef === Array ||
    propDef === Object ||
    propDef === null
  ) {
    return {
      type: propDef,
      value: getDefaultForType(propDef),
      observer: null,
    };
  }
  if (propDef && typeof propDef === 'object') {
    const hasExplicitValue = Object.prototype.hasOwnProperty.call(propDef, 'value');
    return {
      type: propDef.type || null,
      value: hasExplicitValue ? deepClone(propDef.value) : getDefaultForType(propDef.type),
      observer: typeof propDef.observer === 'function' ? propDef.observer : propDef.observer || null,
    };
  }
  return { type: null, value: undefined, observer: null };
}

function extractWxmlBindings(wxmlText) {
  const handlers = [];
  const mustaches = [];
  if (!wxmlText) return { handlers, mustaches };

  let i = 0;
  let line = 1;
  const len = wxmlText.length;

  const advance = (count = 1) => {
    for (let k = 0; k < count && i < len; k += 1) {
      if (wxmlText[i] === '\n') line += 1;
      i += 1;
    }
  };

  while (i < len) {
    if (wxmlText.startsWith('<!--', i)) {
      const end = wxmlText.indexOf('-->', i + 4);
      if (end === -1) break;
      advance(end + 3 - i);
      continue;
    }

    if (wxmlText.startsWith('{{', i)) {
      const end = wxmlText.indexOf('}}', i + 2);
      if (end !== -1) {
        mustaches.push({ expr: wxmlText.slice(i + 2, end).trim(), line, context: 'text' });
        advance(end + 2 - i);
        continue;
      }
    }

    if (wxmlText[i] === '<') {
      if (wxmlText[i + 1] === '/') {
        const end = wxmlText.indexOf('>', i + 2);
        if (end === -1) break;
        advance(end + 1 - i);
        continue;
      }

      if (wxmlText[i + 1] === '=' || /\s/.test(wxmlText[i + 1] || '')) {
        advance(1);
        continue;
      }

      const tagStartLine = line;
      advance(1);
      while (i < len && /\s/.test(wxmlText[i])) advance(1);
      let tagName = '';
      while (i < len && /[^\s/>]/.test(wxmlText[i])) {
        tagName += wxmlText[i];
        advance(1);
      }

      const attrs = {};
      let selfClosing = false;
      while (i < len) {
        while (i < len && /\s/.test(wxmlText[i])) advance(1);
        if (wxmlText.startsWith('/>', i)) {
          selfClosing = true;
          advance(2);
          break;
        }
        if (wxmlText[i] === '>') {
          advance(1);
          break;
        }
        let attrName = '';
        while (i < len && /[^\s=/>]/.test(wxmlText[i])) {
          attrName += wxmlText[i];
          advance(1);
        }
        if (!attrName) {
          advance(1);
          continue;
        }
        while (i < len && /\s/.test(wxmlText[i])) advance(1);
        let attrVal = true;
        if (wxmlText[i] === '=') {
          advance(1);
          while (i < len && /\s/.test(wxmlText[i])) advance(1);
          const quote = wxmlText[i];
          if (quote === '"' || quote === "'") {
            advance(1);
            let raw = '';
            let mDepth = 0;
            while (i < len) {
              if (wxmlText.startsWith('{{', i)) {
                mDepth += 1;
                raw += '{{';
                advance(2);
                continue;
              }
              if (mDepth > 0 && wxmlText.startsWith('}}', i)) {
                mDepth -= 1;
                raw += '}}';
                advance(2);
                continue;
              }
              if (mDepth === 0 && wxmlText[i] === quote) {
                advance(1);
                break;
              }
              raw += wxmlText[i];
              advance(1);
            }
            attrVal = raw;
          } else {
            let raw = '';
            while (i < len && /[^\s/>]/.test(wxmlText[i])) {
              raw += wxmlText[i];
              advance(1);
            }
            attrVal = raw;
          }
        }
        attrs[attrName] = attrVal;
      }

      const dataset = {};
      for (const [k, v] of Object.entries(attrs)) {
        if (k.startsWith('data-')) {
          dataset[kebabToCamel(k.slice(5))] = v;
        }
        if (typeof v === 'string') {
          const mRegex = /\{\{([\s\S]*?)\}\}/g;
          let m;
          while ((m = mRegex.exec(v)) !== null) {
            mustaches.push({
              expr: m[1].trim(),
              line: tagStartLine,
              context: `${tagName}@${k}`,
            });
          }
        }
      }

      for (const [k, v] of Object.entries(attrs)) {
        const evtMatch = k.match(/^(bind|catch|mut-bind|capture-bind|capture-catch):?([a-zA-Z_][\w-]*)$/);
        if (evtMatch && typeof v === 'string') {
          handlers.push({
            tag: tagName,
            attr: k,
            event: evtMatch[2],
            handler: v.trim(),
            dataset,
            id: typeof attrs.id === 'string' ? attrs.id : '',
            className: typeof attrs.class === 'string' ? attrs.class : '',
            line: tagStartLine,
          });
        }
      }

      if (tagName.toLowerCase() === 'wxs' && !selfClosing) {
        const closeWxs = wxmlText.indexOf('</wxs>', i);
        if (closeWxs !== -1) {
          advance(closeWxs + 6 - i);
        }
      }
      continue;
    }

    advance(1);
  }

  return { handlers, mustaches };
}

function parseWxmlComponentTags(wxmlText) {
  const tags = [];
  if (!wxmlText) return tags;
  const tagRegex = /<([a-zA-Z][\w-]*)(\s+[^<>]*)?\/?>/g;
  // Use lightweight balanced attribute scanning via extractWxmlBindings-style pass
  let i = 0;
  const len = wxmlText.length;
  while (i < len) {
    if (wxmlText.startsWith('<!--', i)) {
      const end = wxmlText.indexOf('-->', i + 4);
      if (end === -1) break;
      i = end + 3;
      continue;
    }
    if (wxmlText[i] === '<' && wxmlText[i + 1] !== '/') {
      if (wxmlText[i + 1] === '=' || /\s/.test(wxmlText[i + 1] || '')) {
        i += 1;
        continue;
      }
      i += 1;
      while (i < len && /\s/.test(wxmlText[i])) i += 1;
      let tagName = '';
      while (i < len && /[^\s/>]/.test(wxmlText[i])) {
        tagName += wxmlText[i];
        i += 1;
      }
      const attrs = {};
      while (i < len) {
        while (i < len && /\s/.test(wxmlText[i])) i += 1;
        if (wxmlText.startsWith('/>', i)) {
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
      if (tagName) {
        tags.push({ tagName, attrs });
      }
      continue;
    }
    i += 1;
  }
  void tagRegex;
  return tags;
}

function createWxRuntime({
  miniprogramDir,
  httpResponder = null,
  modalResponder = null,
  mediaResponder = null,
  selectorResponder = null,
  initialStorage = {},
  autoLaunch = true,
  systemInfo = {},
} = {}) {
  if (!miniprogramDir) {
    throw new Error('createWxRuntime requires miniprogramDir');
  }
  const rootDir = path.resolve(miniprogramDir);
  if (!fs.existsSync(rootDir) || !fs.statSync(rootDir).isDirectory()) {
    throw new Error(`miniprogramDir does not exist or is not a directory: ${rootDir}`);
  }
  const canonicalRoot = fs.realpathSync.native(rootDir);

  let currentHttpResponder = httpResponder;
  let currentModalResponder = modalResponder;
  let currentMediaResponder = mediaResponder;
  let currentSelectorResponder = selectorResponder;
  let storageErrorConfig = false;

  const storageMap = new Map();
  for (const [k, v] of Object.entries(initialStorage || {})) {
    storageMap.set(String(k), deepClone(v));
  }

  const networkLog = [];
  const navLog = [];
  const toastLog = [];
  const loadingLog = [];
  const modalLog = [];
  const pageStack = [];

  const moduleCache = new Map();
  const definitionRegistry = new Map();
  const captureStack = [];
  const loadingFileStack = [];
  const activeTimeouts = new Set();
  const activeIntervals = new Set();
  let destroyed = false;
  let appDef = null;
  let appInstance = null;

  function assertInsideSandbox(candidatePath) {
    const resolved = path.resolve(candidatePath);
    const rel = path.relative(rootDir, resolved);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`Sandbox boundary violation: "${resolved}" escapes "${rootDir}"`);
    }
    if (fs.existsSync(resolved)) {
      const real = fs.realpathSync.native(resolved);
      const realRel = path.relative(canonicalRoot, real);
      if (realRel.startsWith('..') || path.isAbsolute(realRel)) {
        throw new Error(`Sandbox symlink boundary violation: "${real}" escapes "${canonicalRoot}"`);
      }
    }
    return resolved;
  }

  function cacheKeyFor(filePath) {
    return process.platform === 'win32' ? filePath.toLowerCase() : filePath;
  }

  function resolveModuleFile(specifier, fromFile) {
    if (typeof specifier !== 'string' || !specifier.trim()) {
      throw new Error(`Invalid require specifier: ${String(specifier)}`);
    }
    const clean = specifier.trim();
    if (clean.startsWith('node:') || FORBIDDEN_NODE_BUILTINS.has(clean)) {
      throw new Error(`Forbidden Node builtin require("${clean}") inside miniprogram sandbox`);
    }

    let baseCandidate;
    if (clean.startsWith('/')) {
      baseCandidate = path.join(rootDir, clean.slice(1));
    } else if (clean.startsWith('./') || clean.startsWith('../') || clean === '.' || clean === '..') {
      const fromDir = fromFile ? path.dirname(fromFile) : rootDir;
      baseCandidate = path.resolve(fromDir, clean);
    } else {
      // Allow relative-to-root or local module path inside miniprogramDir only
      const fromDir = fromFile ? path.dirname(fromFile) : rootDir;
      const relTry = path.resolve(fromDir, clean);
      const rootTry = path.join(rootDir, clean);
      baseCandidate = fs.existsSync(relTry) || fs.existsSync(`${relTry}.js`) ? relTry : rootTry;
    }

    assertInsideSandbox(baseCandidate);

    const candidates = [
      baseCandidate,
      `${baseCandidate}.js`,
      path.join(baseCandidate, 'index.js'),
      `${baseCandidate}.json`,
    ];

    for (const cand of candidates) {
      assertInsideSandbox(cand);
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) {
        return cand;
      }
    }

    throw new Error(`Cannot find module "${specifier}" from "${fromFile || rootDir}"`);
  }

  function checkStorageFault(op, key) {
    if (!storageErrorConfig) return;
    if (typeof storageErrorConfig === 'function') {
      const res = storageErrorConfig(op, key);
      if (res instanceof Error) throw res;
      if (res) throw new Error(typeof res === 'string' ? res : `Storage error during ${op}`);
      return;
    }
    throw new Error(`Simulated storage error during ${op}`);
  }

  function invokeCallbacks(opts, isSuccess, payload) {
    if (!opts || typeof opts !== 'object') return;
    const hasCallbacks =
      typeof opts.success === 'function' ||
      typeof opts.fail === 'function' ||
      typeof opts.complete === 'function';
    if (!hasCallbacks) return;

    queueMicrotask(() => {
      try {
        if (isSuccess && typeof opts.success === 'function') {
          opts.success(payload);
        } else if (!isSuccess && typeof opts.fail === 'function') {
          opts.fail(payload);
        }
      } finally {
        if (typeof opts.complete === 'function') {
          opts.complete(payload);
        }
      }
    });
  }

  function wrapAsyncWx(opts, executor) {
    const hasCallbacks =
      opts &&
      typeof opts === 'object' &&
      (typeof opts.success === 'function' ||
        typeof opts.fail === 'function' ||
        typeof opts.complete === 'function');

    const promise = (async () => {
      try {
        const res = await executor();
        invokeCallbacks(opts, true, res);
        return res;
      } catch (err) {
        const errPayload =
          err && typeof err === 'object' && err.errMsg
            ? err
            : { errMsg: err && err.message ? err.message : String(err) };
        invokeCallbacks(opts, false, errPayload);
        if (!hasCallbacks) {
          throw errPayload;
        }
        return undefined;
      }
    })();

    if (hasCallbacks) {
      promise.catch(() => {});
      return undefined;
    }
    return promise;
  }

  function normalizeRouteInput(rawRoute) {
    const raw = String(rawRoute || '').trim();
    const qIdx = raw.indexOf('?');
    const pathPart = (qIdx === -1 ? raw : raw.slice(0, qIdx)).replace(/^\/+/, '');
    const inlineQuery = qIdx === -1 ? {} : parseQueryString(raw.slice(qIdx + 1));
    return { cleanRoute: pathPart, inlineQuery };
  }

  function getAppJson() {
    const appJsonPath = path.join(rootDir, 'app.json');
    if (!fs.existsSync(appJsonPath)) {
      throw new Error(`app.json not found in ${rootDir}`);
    }
    return JSON.parse(fs.readFileSync(appJsonPath, 'utf8').replace(/^\uFEFF/, ''));
  }

  function getRegisteredRoutes(appJson) {
    const routes = [];
    if (Array.isArray(appJson.pages)) {
      for (const p of appJson.pages) {
        routes.push(String(p).replace(/^\/+/, ''));
      }
    }
    const subpkgs = appJson.subpackages || appJson.subPackages || [];
    if (Array.isArray(subpkgs)) {
      for (const sub of subpkgs) {
        if (!sub || !sub.root || !Array.isArray(sub.pages)) continue;
        const subRoot = String(sub.root).replace(/^\/+|\/+$/g, '');
        for (const sp of sub.pages) {
          routes.push(`${subRoot}/${String(sp).replace(/^\/+/, '')}`);
        }
      }
    }
    return routes;
  }

  function resolveRouteFiles(route) {
    const { cleanRoute } = normalizeRouteInput(route);
    const appJson = getAppJson();
    const registered = getRegisteredRoutes(appJson);

    let matchedRoute = null;
    if (registered.includes(cleanRoute)) {
      matchedRoute = cleanRoute;
    } else {
      const candidateIndex = `${cleanRoute}/index`;
      const candidateNamed = `${cleanRoute}/${path.posix.basename(cleanRoute)}`;
      if (registered.includes(candidateIndex)) {
        matchedRoute = candidateIndex;
      } else if (registered.includes(candidateNamed)) {
        matchedRoute = candidateNamed;
      }
    }

    if (!matchedRoute) {
      throw new Error(`Route "${cleanRoute}" is not registered in app.json`);
    }

    const stem = assertInsideSandbox(path.join(rootDir, matchedRoute));
    const dir = path.dirname(stem);
    const baseName = path.basename(stem);
    let finalStem = stem;

    if (!fs.existsSync(`${stem}.js`)) {
      const altIndex = path.join(stem, 'index');
      const altNamed = path.join(stem, baseName);
      if (fs.existsSync(`${altIndex}.js`)) {
        finalStem = altIndex;
      } else if (fs.existsSync(`${altNamed}.js`)) {
        finalStem = altNamed;
      }
    }
    void dir;

    return {
      route: matchedRoute,
      stem: finalStem,
      jsPath: `${finalStem}.js`,
      jsonPath: `${finalStem}.json`,
      wxmlPath: `${finalStem}.wxml`,
      wxssPath: `${finalStem}.wxss`,
    };
  }

  function resolveComponentFiles(relPath, fromDir = rootDir) {
    const clean = String(relPath || '').trim().replace(/\.js$/i, '');
    const rawBase = clean.startsWith('/')
      ? path.join(rootDir, clean.slice(1))
      : path.resolve(fromDir, clean);
    assertInsideSandbox(rawBase);

    const baseName = path.basename(rawBase);
    const candidates = [
      rawBase,
      path.join(rawBase, 'index'),
      path.join(rawBase, baseName),
    ];

    for (const stem of candidates) {
      assertInsideSandbox(stem);
      if (fs.existsSync(`${stem}.js`) || fs.existsSync(`${stem}.wxml`)) {
        return {
          stem,
          jsPath: `${stem}.js`,
          jsonPath: `${stem}.json`,
          wxmlPath: `${stem}.wxml`,
          wxssPath: `${stem}.wxss`,
        };
      }
    }

    throw new Error(`Cannot resolve component files for "${relPath}" from "${fromDir}"`);
  }

  function buildSystemInfo() {
    return {
      model: 'iPhone 14',
      brand: 'iPhone',
      pixelRatio: 2,
      windowWidth: 390,
      windowHeight: 844,
      screenWidth: 390,
      screenHeight: 844,
      statusBarHeight: 44,
      language: 'zh_CN',
      version: '8.0.48',
      SDKVersion: '3.5.0',
      platform: 'devtools',
      safeArea: {
        left: 0,
        right: 390,
        top: 44,
        bottom: 810,
        width: 390,
        height: 766,
      },
      ...deepClone(systemInfo),
    };
  }

  function dispatchNativeHttp({ method = 'GET', url, data, header = {}, timeout = 60000 }) {
    return new Promise((resolve, reject) => {
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch (err) {
        reject(new Error(`request:fail invalid url "${url}": ${err.message}`));
        return;
      }

      const transport = parsedUrl.protocol === 'https:' ? https : http;
      const upperMethod = String(method || 'GET').toUpperCase();
      const outHeaders = { ...header };
      let bodyBuf = null;

      if (data !== undefined && data !== null) {
        if (upperMethod === 'GET' || upperMethod === 'HEAD') {
          if (
            typeof data === 'object' &&
            !Array.isArray(data) &&
            !Buffer.isBuffer(data) &&
            Object.prototype.toString.call(data) === '[object Object]'
          ) {
            for (const [k, v] of Object.entries(data)) {
              if (v === undefined || v === null) continue;
              parsedUrl.searchParams.append(k, typeof v === 'object' ? JSON.stringify(v) : String(v));
            }
          }
        } else {
          if (typeof data === 'string' || Buffer.isBuffer(data)) {
            bodyBuf = Buffer.isBuffer(data) ? data : Buffer.from(data, 'utf8');
          } else {
            bodyBuf = Buffer.from(JSON.stringify(data), 'utf8');
            if (!Object.keys(outHeaders).some((k) => k.toLowerCase() === 'content-type')) {
              outHeaders['Content-Type'] = 'application/json';
            }
          }
          outHeaders['Content-Length'] = Buffer.byteLength(bodyBuf);
        }
      }

      const req = transport.request(
        {
          protocol: parsedUrl.protocol,
          hostname: parsedUrl.hostname,
          port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
          path: `${parsedUrl.pathname}${parsedUrl.search}`,
          method: upperMethod,
          headers: outHeaders,
          timeout,
        },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            const rawText = Buffer.concat(chunks).toString('utf8');
            resolve({
              statusCode: res.statusCode || 200,
              header: res.headers || {},
              rawText,
            });
          });
        }
      );

      req.on('timeout', () => {
        req.destroy(new Error('request:fail timeout'));
      });
      req.on('error', (err) => {
        reject(err);
      });

      if (bodyBuf) {
        req.write(bodyBuf);
      }
      req.end();
    });
  }

  function dispatchNativeUpload({ url, filePath, name = 'file', header = {}, formData = {}, timeout = 60000 }) {
    return new Promise((resolve, reject) => {
      let parsedUrl;
      try {
        parsedUrl = new URL(url);
      } catch (err) {
        reject(new Error(`uploadFile:fail invalid url "${url}": ${err.message}`));
        return;
      }

      const boundary = `----WxRuntimeBoundary${Date.now().toString(16)}`;
      const parts = [];

      for (const [k, v] of Object.entries(formData || {})) {
        parts.push(
          Buffer.from(
            `--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${String(v)}\r\n`,
            'utf8'
          )
        );
      }

      let fileBuf = Buffer.from('synthetic-media-bytes', 'utf8');
      let fileName = 'upload.bin';
      if (filePath && typeof filePath === 'string') {
        fileName = path.basename(filePath.replace(/^wxfile:\/\//, '')) || 'upload.bin';
        if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
          fileBuf = fs.readFileSync(filePath);
        }
      }

      parts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${name}"; filename="${fileName}"\r\nContent-Type: application/octet-stream\r\n\r\n`,
          'utf8'
        )
      );
      parts.push(fileBuf);
      parts.push(Buffer.from(`\r\n--${boundary}--\r\n`, 'utf8'));

      const bodyBuf = Buffer.concat(parts);
      const outHeaders = {
        ...header,
        'Content-Type': `multipart/form-data; boundary=${boundary}`,
        'Content-Length': bodyBuf.length,
      };

      const transport = parsedUrl.protocol === 'https:' ? https : http;
      const req = transport.request(
        {
          protocol: parsedUrl.protocol,
          hostname: parsedUrl.hostname,
          port: parsedUrl.port || (parsedUrl.protocol === 'https:' ? 443 : 80),
          path: `${parsedUrl.pathname}${parsedUrl.search}`,
          method: 'POST',
          headers: outHeaders,
          timeout,
        },
        (res) => {
          const chunks = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            resolve({
              statusCode: res.statusCode || 200,
              header: res.headers || {},
              rawText: Buffer.concat(chunks).toString('utf8'),
            });
          });
        }
      );

      req.on('timeout', () => req.destroy(new Error('uploadFile:fail timeout')));
      req.on('error', reject);
      req.write(bodyBuf);
      req.end();
    });
  }

  function createRequestTask(kind, opts) {
    let aborted = false;
    let settled = false;
    let timerId = null;
    const headersListeners = new Set();

    const clearRequestTimer = () => {
      if (timerId !== null) {
        clearTimeout(timerId);
        activeTimeouts.delete(timerId);
        timerId = null;
      }
    };

    const task = {
      abort() {
        if (settled) return;
        aborted = true;
        settled = true;
        clearRequestTimer();
        const err = { errMsg: `${kind}:fail abort` };
        logEntry.aborted = true;
        logEntry.error = err.errMsg;
        logEntry.durationMs = Date.now() - startedAt;
        if (typeof opts.fail === 'function') opts.fail(err);
        if (typeof opts.complete === 'function') opts.complete(err);
      },
      onHeadersReceived(cb) {
        if (typeof cb === 'function') headersListeners.add(cb);
      },
      offHeadersReceived(cb) {
        if (cb) headersListeners.delete(cb);
        else headersListeners.clear();
      },
    };

    const startedAt = Date.now();
    const logEntry = {
      kind,
      method: kind === 'uploadFile' ? 'POST' : String(opts.method || 'GET').toUpperCase(),
      url: opts.url,
      data: deepClone(opts.data),
      header: deepClone(opts.header || {}),
      filePath: opts.filePath || null,
      name: opts.name || null,
      formData: deepClone(opts.formData || null),
      statusCode: null,
      responseData: null,
      error: null,
      aborted: false,
      durationMs: 0,
      timestamp: startedAt,
    };
    networkLog.push(logEntry);

    (async () => {
      const timeoutMs = Number(opts.timeout) > 0 ? Number(opts.timeout) : 60000;
      try {
        const execPromise = (async () => {
          if (typeof currentHttpResponder === 'function') {
            return currentHttpResponder({
              kind,
              method: logEntry.method,
              url: opts.url,
              data: deepClone(opts.data),
              header: deepClone(opts.header || {}),
              filePath: opts.filePath,
              name: opts.name,
              formData: deepClone(opts.formData),
              timeout: timeoutMs,
            });
          }
          const isLocalHttp =
            typeof opts.url === 'string' &&
            /^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?\b/i.test(opts.url);
          if (currentHttpResponder === 'native' || (currentHttpResponder === null && isLocalHttp)) {
            if (kind === 'uploadFile') {
              return dispatchNativeUpload({ ...opts, timeout: timeoutMs });
            }
            return dispatchNativeHttp({ ...opts, timeout: timeoutMs });
          }
          throw new Error(`No httpResponder configured for ${kind} "${opts.url}"`);
        })();

        if (aborted || settled) return;
        const timeoutPromise = new Promise((_, reject) => {
          timerId = setTimeout(() => {
            if (timerId !== null) {
              activeTimeouts.delete(timerId);
              timerId = null;
            }
            reject(new Error(`${kind}:fail timeout`));
          }, timeoutMs);
          activeTimeouts.add(timerId);
        });

        const rawRes = await Promise.race([execPromise, timeoutPromise]);
        clearRequestTimer();
        if (aborted || settled) return;
        settled = true;

        const statusCode = rawRes && rawRes.statusCode !== undefined ? rawRes.statusCode : 200;
        const resHeader = (rawRes && rawRes.header) || {};
        for (const listener of headersListeners) {
          try {
            listener({ header: resHeader, statusCode });
          } catch {
            // ignore listener error
          }
        }

        let deliveredData;
        if (kind === 'uploadFile') {
          // WeChat wx.uploadFile always delivers res.data as string
          if (rawRes && typeof rawRes.rawText === 'string') {
            deliveredData = rawRes.rawText;
          } else if (rawRes && typeof rawRes.data === 'string') {
            deliveredData = rawRes.data;
          } else {
            deliveredData = JSON.stringify(rawRes && rawRes.data !== undefined ? rawRes.data : {});
          }
        } else {
          const wantText = opts.dataType === 'text';
          if (rawRes && typeof rawRes.rawText === 'string') {
            if (wantText) {
              deliveredData = rawRes.rawText;
            } else {
              try {
                deliveredData = JSON.parse(rawRes.rawText);
              } catch {
                deliveredData = rawRes.rawText;
              }
            }
          } else if (rawRes && rawRes.data !== undefined) {
            if (wantText && typeof rawRes.data !== 'string') {
              deliveredData = JSON.stringify(rawRes.data);
            } else if (!wantText && typeof rawRes.data === 'string') {
              try {
                deliveredData = JSON.parse(rawRes.data);
              } catch {
                deliveredData = rawRes.data;
              }
            } else {
              deliveredData = deepClone(rawRes.data);
            }
          } else {
            deliveredData = {};
          }
        }

        const responsePayload = {
          data: deliveredData,
          statusCode,
          header: resHeader,
          errMsg: `${kind}:ok`,
        };

        logEntry.statusCode = statusCode;
        logEntry.responseData = deepClone(deliveredData);
        logEntry.durationMs = Date.now() - startedAt;

        if (typeof opts.success === 'function') opts.success(responsePayload);
        if (typeof opts.complete === 'function') opts.complete(responsePayload);
      } catch (err) {
        clearRequestTimer();
        if (aborted || settled) return;
        settled = true;

        const msg = err && err.errMsg ? err.errMsg : err && err.message ? err.message : String(err);
        const failPayload = { errMsg: msg.includes(':fail') ? msg : `${kind}:fail ${msg}` };
        logEntry.error = failPayload.errMsg;
        logEntry.durationMs = Date.now() - startedAt;

        if (typeof opts.fail === 'function') opts.fail(failPayload);
        if (typeof opts.complete === 'function') opts.complete(failPayload);
      } finally {
        clearRequestTimer();
      }
    })();

    return task;
  }

  function handleVirtualNavigation(api, opts = {}) {
    const rawUrl = opts.url || '';
    const { cleanRoute, inlineQuery } = normalizeRouteInput(rawUrl);
    const entry = {
      api,
      url: rawUrl,
      delta: opts.delta || null,
      route: cleanRoute || null,
      query: inlineQuery,
      timestamp: Date.now(),
    };
    navLog.push(entry);

    if (api === 'navigateBack') {
      const delta = Math.max(1, Number(opts.delta) || 1);
      for (let k = 0; k < delta && pageStack.length > 1; k += 1) {
        const popped = pageStack.pop();
        try {
          popped.instance.onUnload && popped.instance.onUnload();
        } catch {
          // ignore
        }
      }
      const top = pageStack[pageStack.length - 1];
      if (top && top.instance.onShow) {
        top.instance.onShow();
      }
      return { errMsg: `${api}:ok` };
    }

    if (api === 'navigateTo') {
      const top = pageStack[pageStack.length - 1];
      if (top && top.instance.onHide) {
        top.instance.onHide();
      }
    } else if (api === 'redirectTo') {
      const top = pageStack.pop();
      if (top && top.instance.onUnload) {
        top.instance.onUnload();
      }
    } else if (api === 'reLaunch' || api === 'switchTab') {
      while (pageStack.length > 0) {
        const popped = pageStack.pop();
        if (popped && popped.instance.onUnload) {
          popped.instance.onUnload();
        }
      }
    }

    return { errMsg: `${api}:ok` };
  }

  const wxApi = {
    getStorageSync(key) {
      checkStorageFault('getStorageSync', key);
      if (!storageMap.has(String(key))) return '';
      return deepClone(storageMap.get(String(key)));
    },
    setStorageSync(key, data) {
      checkStorageFault('setStorageSync', key);
      storageMap.set(String(key), deepClone(data));
    },
    removeStorageSync(key) {
      checkStorageFault('removeStorageSync', key);
      storageMap.delete(String(key));
    },
    clearStorageSync() {
      checkStorageFault('clearStorageSync');
      storageMap.clear();
    },
    getStorageInfoSync() {
      checkStorageFault('getStorageInfoSync');
      const keys = Array.from(storageMap.keys());
      let bytes = 0;
      for (const k of keys) {
        try {
          bytes += JSON.stringify(storageMap.get(k)).length;
        } catch {
          bytes += 16;
        }
      }
      return {
        keys,
        currentSize: Math.ceil(bytes / 1024),
        limitSize: 10240,
      };
    },
    getStorage(opts = {}) {
      return wrapAsyncWx(opts, async () => {
        checkStorageFault('getStorage', opts.key);
        if (!storageMap.has(String(opts.key))) {
          throw { errMsg: 'getStorage:fail data not found' };
        }
        return { data: deepClone(storageMap.get(String(opts.key))), errMsg: 'getStorage:ok' };
      });
    },
    setStorage(opts = {}) {
      return wrapAsyncWx(opts, async () => {
        checkStorageFault('setStorage', opts.key);
        storageMap.set(String(opts.key), deepClone(opts.data));
        return { errMsg: 'setStorage:ok' };
      });
    },
    removeStorage(opts = {}) {
      return wrapAsyncWx(opts, async () => {
        checkStorageFault('removeStorage', opts.key);
        storageMap.delete(String(opts.key));
        return { errMsg: 'removeStorage:ok' };
      });
    },
    clearStorage(opts = {}) {
      return wrapAsyncWx(opts, async () => {
        checkStorageFault('clearStorage');
        storageMap.clear();
        return { errMsg: 'clearStorage:ok' };
      });
    },
    getStorageInfo(opts = {}) {
      return wrapAsyncWx(opts, async () => ({
        ...wxApi.getStorageInfoSync(),
        errMsg: 'getStorageInfo:ok',
      }));
    },

    request(opts = {}) {
      return createRequestTask('request', opts);
    },
    uploadFile(opts = {}) {
      return createRequestTask('uploadFile', opts);
    },

    showToast(opts = {}) {
      toastLog.push({
        api: 'showToast',
        title: opts.title || '',
        icon: opts.icon || 'success',
        duration: opts.duration || 1500,
        mask: Boolean(opts.mask),
        timestamp: Date.now(),
      });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'showToast:ok' }));
    },
    hideToast(opts = {}) {
      toastLog.push({ api: 'hideToast', timestamp: Date.now() });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'hideToast:ok' }));
    },
    showLoading(opts = {}) {
      loadingLog.push({
        api: 'showLoading',
        title: opts.title || '',
        mask: Boolean(opts.mask),
        timestamp: Date.now(),
      });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'showLoading:ok' }));
    },
    hideLoading(opts = {}) {
      loadingLog.push({ api: 'hideLoading', timestamp: Date.now() });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'hideLoading:ok' }));
    },
    showModal(opts = {}) {
      return wrapAsyncWx(opts, async () => {
        const result =
          typeof currentModalResponder === 'function'
            ? await currentModalResponder(deepClone(opts))
            : { confirm: true, cancel: false };
        const normalized = {
          confirm: Boolean(result && result.confirm),
          cancel: Boolean(result && result.cancel),
          content: result && result.content !== undefined ? result.content : undefined,
          errMsg: 'showModal:ok',
        };
        modalLog.push({
          ...deepClone(opts),
          result: deepClone(normalized),
          timestamp: Date.now(),
        });
        return normalized;
      });
    },
    showActionSheet(opts = {}) {
      return wrapAsyncWx(opts, async () => {
        const tapIndex =
          typeof currentModalResponder === 'function'
            ? (await currentModalResponder({ ...deepClone(opts), actionSheet: true })).tapIndex ?? 0
            : 0;
        const res = { tapIndex, errMsg: 'showActionSheet:ok' };
        modalLog.push({ api: 'showActionSheet', ...deepClone(opts), result: res, timestamp: Date.now() });
        return res;
      });
    },

    navigateTo(opts = {}) {
      return wrapAsyncWx(opts, async () => handleVirtualNavigation('navigateTo', opts));
    },
    redirectTo(opts = {}) {
      return wrapAsyncWx(opts, async () => handleVirtualNavigation('redirectTo', opts));
    },
    switchTab(opts = {}) {
      return wrapAsyncWx(opts, async () => handleVirtualNavigation('switchTab', opts));
    },
    reLaunch(opts = {}) {
      return wrapAsyncWx(opts, async () => handleVirtualNavigation('reLaunch', opts));
    },
    navigateBack(opts = {}) {
      return wrapAsyncWx(opts, async () => handleVirtualNavigation('navigateBack', opts));
    },

    previewImage(opts = {}) {
      navLog.push({ api: 'previewImage', ...deepClone(opts), timestamp: Date.now() });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'previewImage:ok' }));
    },
    setNavigationBarTitle(opts = {}) {
      navLog.push({ api: 'setNavigationBarTitle', title: opts.title || '', timestamp: Date.now() });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'setNavigationBarTitle:ok' }));
    },
    setNavigationBarColor(opts = {}) {
      navLog.push({ api: 'setNavigationBarColor', ...deepClone(opts), timestamp: Date.now() });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'setNavigationBarColor:ok' }));
    },
    pageScrollTo(opts = {}) {
      navLog.push({ api: 'pageScrollTo', ...deepClone(opts), timestamp: Date.now() });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'pageScrollTo:ok' }));
    },
    startPullDownRefresh(opts = {}) {
      navLog.push({ api: 'startPullDownRefresh', timestamp: Date.now() });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'startPullDownRefresh:ok' }));
    },
    stopPullDownRefresh(opts = {}) {
      navLog.push({ api: 'stopPullDownRefresh', timestamp: Date.now() });
      return wrapAsyncWx(opts, async () => ({ errMsg: 'stopPullDownRefresh:ok' }));
    },

    chooseMedia(opts = {}) {
      return wrapAsyncWx(opts, async () => {
        if (typeof currentMediaResponder === 'function') {
          return { errMsg: 'chooseMedia:ok', ...(await currentMediaResponder(opts)) };
        }
        const mediaTypes = Array.isArray(opts.mediaType) ? opts.mediaType : ['image'];
        if (mediaTypes.includes('video') && !mediaTypes.includes('image')) {
          return {
            type: 'video',
            tempFiles: [
              {
                tempFilePath: 'wxfile://tmp_campus_video.mp4',
                size: 1048576,
                duration: 15,
                width: 1280,
                height: 720,
                fileType: 'video',
                thumbTempFilePath: 'wxfile://tmp_campus_thumb.jpg',
              },
            ],
            errMsg: 'chooseMedia:ok',
          };
        }
        return {
          type: 'image',
          tempFiles: [
            {
              tempFilePath: 'wxfile://tmp_campus.jpg',
              size: 102400,
              fileType: 'image',
              width: 720,
              height: 960,
            },
          ],
          errMsg: 'chooseMedia:ok',
        };
      });
    },
    chooseImage(opts = {}) {
      return wrapAsyncWx(opts, async () => {
        if (typeof currentMediaResponder === 'function') {
          return { errMsg: 'chooseImage:ok', ...(await currentMediaResponder({ ...opts, mediaType: ['image'] })) };
        }
        return {
          tempFilePaths: ['wxfile://tmp_campus.jpg'],
          tempFiles: [{ path: 'wxfile://tmp_campus.jpg', size: 102400 }],
          errMsg: 'chooseImage:ok',
        };
      });
    },
    chooseVideo(opts = {}) {
      return wrapAsyncWx(opts, async () => {
        if (typeof currentMediaResponder === 'function') {
          return { errMsg: 'chooseVideo:ok', ...(await currentMediaResponder({ ...opts, mediaType: ['video'] })) };
        }
        return {
          tempFilePath: 'wxfile://tmp_campus_video.mp4',
          duration: 15,
          size: 1048576,
          width: 1280,
          height: 720,
          errMsg: 'chooseVideo:ok',
        };
      });
    },

    getSystemInfoSync() {
      return buildSystemInfo();
    },
    getWindowInfo() {
      const info = buildSystemInfo();
      return {
        pixelRatio: info.pixelRatio,
        screenWidth: info.screenWidth,
        screenHeight: info.screenHeight,
        windowWidth: info.windowWidth,
        windowHeight: info.windowHeight,
        statusBarHeight: info.statusBarHeight,
        safeArea: info.safeArea,
      };
    },
    getDeviceInfo() {
      const info = buildSystemInfo();
      return {
        brand: info.brand,
        model: info.model,
        platform: info.platform,
      };
    },
    getMenuButtonBoundingClientRect() {
      return {
        width: 87,
        height: 32,
        top: 48,
        right: 380,
        bottom: 80,
        left: 293,
      };
    },
    createSelectorQuery() {
      const commands = [];
      let componentCtx = null;
      const query = {
        in(ctx) {
          componentCtx = ctx;
          return query;
        },
        select(selector) {
          return {
            boundingClientRect(cb) {
              commands.push({ selector, all: false, type: 'boundingClientRect', cb });
              return query;
            },
            scrollOffset(cb) {
              commands.push({ selector, all: false, type: 'scrollOffset', cb });
              return query;
            },
            fields(opts, cb) {
              commands.push({ selector, all: false, type: 'fields', opts, cb });
              return query;
            },
          };
        },
        selectAll(selector) {
          return {
            boundingClientRect(cb) {
              commands.push({ selector, all: true, type: 'boundingClientRect', cb });
              return query;
            },
            fields(opts, cb) {
              commands.push({ selector, all: true, type: 'fields', opts, cb });
              return query;
            },
          };
        },
        exec(finalCb) {
          const results = commands.map((cmd) => {
            let val;
            if (typeof currentSelectorResponder === 'function') {
              val = currentSelectorResponder(cmd.selector, cmd.all, componentCtx, cmd.type);
            } else {
              val = cmd.all
                ? [{ width: 181, height: 240, top: 0, left: 0, right: 181, bottom: 240 }]
                : { width: 181, height: 240, top: 0, left: 0, right: 181, bottom: 240 };
            }
            if (typeof cmd.cb === 'function') cmd.cb(val);
            return val;
          });
          if (typeof finalCb === 'function') finalCb(results);
          return results;
        },
      };
      return query;
    },
    nextTick(cb) {
      if (typeof cb === 'function') {
        queueMicrotask(cb);
      }
    },
  };

  function recordDefinition(kind, def) {
    const entry = { kind, def };
    captureStack.push(entry);
    const activeFile = loadingFileStack[loadingFileStack.length - 1];
    if (activeFile) {
      definitionRegistry.set(cacheKeyFor(activeFile), entry);
    }
    return def;
  }

  const sandboxGlobals = {
    Object,
    Array,
    String,
    Number,
    Boolean,
    Math,
    Date,
    RegExp,
    Error,
    TypeError,
    RangeError,
    SyntaxError,
    JSON,
    Promise,
    Map,
    Set,
    WeakMap,
    WeakSet,
    Symbol,
    URL,
    URLSearchParams,
    TextEncoder,
    TextDecoder,
    Buffer,
    console,
    parseInt,
    parseFloat,
    isNaN,
    isFinite,
    encodeURIComponent,
    decodeURIComponent,
    encodeURI,
    decodeURI,
    queueMicrotask,
    structuredClone,
    setTimeout(fn, ms, ...args) {
      if (destroyed) return 0;
      const id = setTimeout(() => {
        activeTimeouts.delete(id);
        if (!destroyed && typeof fn === 'function') fn(...args);
      }, ms);
      activeTimeouts.add(id);
      return id;
    },
    clearTimeout(id) {
      activeTimeouts.delete(id);
      clearTimeout(id);
    },
    setInterval(fn, ms, ...args) {
      if (destroyed) return 0;
      const id = setInterval(() => {
        if (!destroyed && typeof fn === 'function') fn(...args);
      }, ms);
      activeIntervals.add(id);
      return id;
    },
    clearInterval(id) {
      activeIntervals.delete(id);
      clearInterval(id);
    },
    wx: wxApi,
    App(def) {
      appDef = def || {};
      return recordDefinition('App', appDef);
    },
    Page(def) {
      return recordDefinition('Page', def || {});
    },
    Component(def) {
      return recordDefinition('Component', def || {});
    },
    Behavior(def) {
      return deepClone(def || {});
    },
    getApp() {
      return appInstance;
    },
    getCurrentPages() {
      return pageStack.map((p) => p.instance);
    },
  };
  sandboxGlobals.globalThis = sandboxGlobals;
  sandboxGlobals.global = sandboxGlobals;
  sandboxGlobals.self = sandboxGlobals;

  const vmContext = vm.createContext(sandboxGlobals);

  function executeModuleFile(filePath) {
    const key = cacheKeyFor(filePath);
    if (moduleCache.has(key)) {
      return moduleCache.get(key).exports;
    }

    if (filePath.toLowerCase().endsWith('.json')) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, ''));
      moduleCache.set(key, { exports: parsed });
      return parsed;
    }

    const rawCode = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    const mod = { exports: {} };
    moduleCache.set(key, mod);

    const scopedRequire = (specifier) => {
      const target = resolveModuleFile(specifier, filePath);
      return executeModuleFile(target);
    };

    const wrapped = `(function(exports, require, module, __filename, __dirname) {\n${rawCode}\n})`;
    loadingFileStack.push(filePath);
    try {
      const script = new vm.Script(wrapped, { filename: filePath });
      const fn = script.runInContext(vmContext);
      fn.call(mod.exports, mod.exports, scopedRequire, mod, filePath, path.dirname(filePath));
      return mod.exports;
    } catch (err) {
      moduleCache.delete(key);
      throw err;
    } finally {
      loadingFileStack.pop();
    }
  }

  function loadModule(relPath) {
    const target = resolveModuleFile(relPath, null);
    return executeModuleFile(target);
  }

  function bootstrapApp() {
    const appJsPath = path.join(rootDir, 'app.js');
    if (!fs.existsSync(appJsPath)) return null;
    executeModuleFile(appJsPath);
    const entry = definitionRegistry.get(cacheKeyFor(appJsPath));
    const rawDef = (entry && entry.def) || appDef || {};
    appInstance = {};
    for (const k of Object.keys(rawDef)) {
      appInstance[k] = typeof rawDef[k] === 'function' ? rawDef[k].bind(appInstance) : deepClone(rawDef[k]);
    }
    if (!appInstance.globalData) {
      appInstance.globalData = {};
    }
    if (typeof appInstance.onLaunch === 'function') {
      appInstance.onLaunch({ path: '', query: {}, scene: 1001 });
    }
    if (typeof appInstance.onShow === 'function') {
      appInstance.onShow({ path: '', query: {}, scene: 1001 });
    }
    return appInstance;
  }

  if (autoLaunch) {
    bootstrapApp();
  }

  function flattenBehaviors(behaviors, acc = []) {
    if (!Array.isArray(behaviors)) return acc;
    for (const b of behaviors) {
      if (!b || typeof b !== 'object') continue;
      if (Array.isArray(b.behaviors)) {
        flattenBehaviors(b.behaviors, acc);
      }
      acc.push(b);
    }
    return acc;
  }

  function matchObserverPattern(pattern, changedKeys) {
    const trimmed = pattern.trim();
    if (trimmed === '**') return true;
    const parts = trimmed.split(',').map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      if (part === '**') return true;
      if (part.endsWith('.**')) {
        const prefix = part.slice(0, -3);
        if (
          changedKeys.some(
            (k) =>
              k === prefix ||
              k.startsWith(`${prefix}.`) ||
              k.startsWith(`${prefix}[`) ||
              prefix.startsWith(`${k}.`) ||
              prefix.startsWith(`${k}[`)
          )
        ) {
          return true;
        }
      } else if (
        changedKeys.some(
          (k) =>
            k === part ||
            k.startsWith(`${part}.`) ||
            k.startsWith(`${part}[`) ||
            part.startsWith(`${k}.`) ||
            part.startsWith(`${k}[`)
        )
      ) {
        return true;
      }
    }
    return false;
  }

  function mountComponent(relPath, properties = {}, opts = {}) {
    const files = resolveComponentFiles(relPath, opts.fromDir || rootDir);
    if (!fs.existsSync(files.jsPath)) {
      throw new Error(`Component JS file not found: ${files.jsPath}`);
    }
    executeModuleFile(files.jsPath);
    const entry = definitionRegistry.get(cacheKeyFor(files.jsPath));
    if (!entry || entry.kind !== 'Component') {
      throw new Error(`File "${files.jsPath}" did not call Component(...)`);
    }
    const rawDef = entry.def;
    const behaviors = flattenBehaviors(rawDef.behaviors);

    const mergedPropertiesDef = {};
    let mergedData = {};
    const mergedMethods = {};
    const observers = {};
    const lifetimes = { created: [], attached: [], ready: [], detached: [] };

    for (const b of [...behaviors, rawDef]) {
      if (b.properties && typeof b.properties === 'object') {
        Object.assign(mergedPropertiesDef, b.properties);
      }
      if (b.data && typeof b.data === 'object') {
        mergedData = { ...mergedData, ...deepClone(b.data) };
      }
      if (b.methods && typeof b.methods === 'object') {
        Object.assign(mergedMethods, b.methods);
      }
      if (b.observers && typeof b.observers === 'object') {
        Object.assign(observers, b.observers);
      }
      const lf = b.lifetimes || {};
      for (const stage of ['created', 'attached', 'ready', 'detached']) {
        const fn = typeof lf[stage] === 'function' ? lf[stage] : typeof b[stage] === 'function' ? b[stage] : null;
        if (fn) lifetimes[stage].push(fn);
      }
    }

    const normalizedPropSchemas = {};
    const resolvedProps = {};
    for (const [k, defVal] of Object.entries(mergedPropertiesDef)) {
      const schema = normalizePropertyDef(defVal);
      normalizedPropSchemas[k] = schema;
      resolvedProps[k] = deepClone(schema.value);
    }

    for (const [k, v] of Object.entries(properties || {})) {
      const camelKey = kebabToCamel(k);
      if (v !== undefined) {
        resolvedProps[camelKey] = deepClone(v);
      }
    }

    const events = [];
    const instance = {
      is: path.relative(rootDir, files.stem).replace(/\\/g, '/'),
      id: opts.id || '',
      dataset: deepClone(opts.dataset || {}),
      data: { ...mergedData, ...deepClone(resolvedProps) },
      properties: {},
    };

    for (const propKey of Object.keys(normalizedPropSchemas)) {
      Object.defineProperty(instance.properties, propKey, {
        enumerable: true,
        get() {
          return instance.data[propKey];
        },
        set(val) {
          instance.data[propKey] = val;
        },
      });
    }

    for (const [mName, mFn] of Object.entries(mergedMethods)) {
      if (typeof mFn === 'function') {
        instance[mName] = mFn.bind(instance);
      }
    }

    function runObservers(changedKeys) {
      for (const [pattern, fn] of Object.entries(observers)) {
        if (typeof fn !== 'function') continue;
        if (matchObserverPattern(pattern, changedKeys)) {
          const argKeys = pattern.split(',').map((s) => s.trim().replace(/\.\*\*$/, '')).filter(Boolean);
          const args = argKeys.map((ak) => (ak === '**' ? instance.data : getByPath(instance.data, ak)));
          fn.apply(instance, args);
        }
      }
    }

    instance.setData = function setData(patch, cb) {
      if (patch && typeof patch === 'object') {
        const changedKeys = Object.keys(patch);
        for (const [k, v] of Object.entries(patch)) {
          setByPath(instance.data, k, v);
        }
        runObservers(changedKeys);
      }
      if (typeof cb === 'function') {
        queueMicrotask(cb);
      }
    };

    instance.triggerEvent = function triggerEvent(name, detail = {}, options = {}) {
      const evt = {
        name,
        detail: deepClone(detail),
        options: deepClone(options),
        timestamp: Date.now(),
      };
      events.push(evt);
      if (typeof opts.onEvent === 'function') {
        opts.onEvent(evt);
      }
    };

    instance.createSelectorQuery = () => wxApi.createSelectorQuery().in(instance);
    instance.selectComponent = () => null;
    instance.selectAllComponents = () => [];

    const runStage = (stage) => {
      for (const fn of lifetimes[stage]) {
        fn.call(instance);
      }
    };

    runStage('created');
    runStage('attached');
    // Fire initial observers if properties were passed
    const passedKeys = Object.keys(properties || {}).map(kebabToCamel);
    if (passedKeys.length > 0) {
      for (const pk of passedKeys) {
        const schema = normalizedPropSchemas[pk];
        if (schema && schema.observer) {
          const obsFn = typeof schema.observer === 'function' ? schema.observer : instance[schema.observer];
          if (typeof obsFn === 'function') {
            obsFn.call(instance, instance.data[pk], schema.value);
          }
        }
      }
      runObservers(passedKeys);
    }
    runStage('ready');

    return {
      instance,
      files,
      get data() {
        return instance.data;
      },
      get properties() {
        return instance.properties;
      },
      setData(patch, cb) {
        instance.setData(patch, cb);
      },
      setProperties(nextProps = {}) {
        const changedKeys = [];
        for (const [rawKey, nextVal] of Object.entries(nextProps)) {
          const key = kebabToCamel(rawKey);
          const oldVal = deepClone(instance.data[key]);
          instance.data[key] = deepClone(nextVal);
          changedKeys.push(key);
          const schema = normalizedPropSchemas[key];
          if (schema && schema.observer) {
            const obsFn = typeof schema.observer === 'function' ? schema.observer : instance[schema.observer];
            if (typeof obsFn === 'function') {
              obsFn.call(instance, instance.data[key], oldVal);
            }
          }
        }
        if (changedKeys.length > 0) {
          runObservers(changedKeys);
        }
      },
      async call(method, eventOpts = {}) {
        const fn = instance[method];
        if (typeof fn !== 'function') {
          throw new Error(`Component method "${method}" not found on ${files.jsPath}`);
        }
        const evt = {
          type: eventOpts.type || 'tap',
          timeStamp: Date.now(),
          target: { id: eventOpts.id || '', dataset: eventOpts.dataset || {} },
          currentTarget: {
            id: eventOpts.id || '',
            dataset: eventOpts.currentDataset || eventOpts.dataset || {},
          },
          detail:
            eventOpts.detail !== undefined
              ? eventOpts.detail
              : eventOpts.value !== undefined
                ? { value: eventOpts.value }
                : {},
        };
        return fn.call(instance, evt);
      },
      getEvents() {
        return [...events];
      },
      clearEvents() {
        events.length = 0;
      },
      detach() {
        runStage('detached');
      },
      getWxmlBindings() {
        if (!fs.existsSync(files.wxmlPath)) {
          return { handlers: [], mustaches: [], missingHandlers: [] };
        }
        const wxmlText = fs.readFileSync(files.wxmlPath, 'utf8');
        const { handlers, mustaches } = extractWxmlBindings(wxmlText);
        const missingHandlers = handlers
          .map((h) => h.handler)
          .filter((name) => name && typeof instance[name] !== 'function');
        return { handlers, mustaches, missingHandlers };
      },
    };
  }

  function mountPage(route, query = {}) {
    const { inlineQuery } = normalizeRouteInput(route);
    const mergedQuery = { ...inlineQuery, ...deepClone(query || {}) };
    const files = resolveRouteFiles(route);
    if (!fs.existsSync(files.jsPath)) {
      throw new Error(`Page JS file not found: ${files.jsPath}`);
    }

    executeModuleFile(files.jsPath);
    const entry = definitionRegistry.get(cacheKeyFor(files.jsPath));
    if (!entry || entry.kind !== 'Page') {
      throw new Error(`File "${files.jsPath}" did not call Page(...)`);
    }
    const rawDef = entry.def;

    const setDataLog = [];
    const pendingAsync = [];
    const mountedChildren = new Map();
    let mountedTabBar = null;

    const instance = {
      route: files.route,
      options: deepClone(mergedQuery),
      data: deepClone(rawDef.data || {}),
    };

    for (const [k, v] of Object.entries(rawDef)) {
      if (k === 'data') continue;
      instance[k] = typeof v === 'function' ? v.bind(instance) : deepClone(v);
    }

    instance.setData = function setData(patch, cb) {
      if (patch && typeof patch === 'object') {
        for (const [k, v] of Object.entries(patch)) {
          setByPath(instance.data, k, v);
        }
        setDataLog.push({ patch: deepClone(patch), timestamp: Date.now() });
      }
      if (typeof cb === 'function') {
        queueMicrotask(cb);
      }
    };

    instance.createSelectorQuery = () => wxApi.createSelectorQuery().in(instance);
    instance.getOpenerEventChannel = () => ({
      emit() {},
      on() {},
      once() {},
      off() {},
    });

    function getUsingComponentsMap() {
      const appJson = getAppJson();
      const pageJson = fs.existsSync(files.jsonPath)
        ? JSON.parse(fs.readFileSync(files.jsonPath, 'utf8').replace(/^\uFEFF/, ''))
        : {};
      return {
        ...(appJson.usingComponents || {}),
        ...(pageJson.usingComponents || {}),
      };
    }

    function selectMatchingComponents(selector, all = false) {
      const cleanSel = String(selector || '').trim();
      if (!cleanSel || !fs.existsSync(files.wxmlPath)) return all ? [] : null;
      const usingComponents = getUsingComponentsMap();
      const wxmlText = fs.readFileSync(files.wxmlPath, 'utf8');
      const tags = parseWxmlComponentTags(wxmlText);

      const results = [];
      let idx = 0;
      for (const t of tags) {
        idx += 1;
        const compPath = usingComponents[t.tagName];
        if (!compPath) continue;

        const attrId = typeof t.attrs.id === 'string' ? t.attrs.id : '';
        const attrClasses = typeof t.attrs.class === 'string' ? t.attrs.class.split(/\s+/) : [];
        let matched = false;
        if (cleanSel.startsWith('#')) {
          matched = attrId === cleanSel.slice(1);
        } else if (cleanSel.startsWith('.')) {
          matched = attrClasses.includes(cleanSel.slice(1));
        } else {
          matched = t.tagName === cleanSel;
        }
        if (!matched) continue;

        const cacheKey = `${t.tagName}#${attrId || idx}`;
        let ctrl = mountedChildren.get(cacheKey);
        if (!ctrl) {
          const props = {};
          for (const [ak, av] of Object.entries(t.attrs)) {
            if (ak === 'id' || ak === 'class' || ak.startsWith('wx:') || ak.startsWith('bind') || ak.startsWith('catch')) {
              continue;
            }
            if (typeof av === 'string') {
              const exactMustache = av.match(/^\{\{([\s\S]+)\}\}$/);
              if (exactMustache) {
                const expr = exactMustache[1].trim();
                const val = getByPath(instance.data, expr);
                props[ak] = val !== undefined ? val : av;
              } else {
                props[ak] = av;
              }
            } else {
              props[ak] = av;
            }
          }
          ctrl = mountComponent(compPath, props, {
            fromDir: path.dirname(files.jsPath),
            id: attrId,
          });
          mountedChildren.set(cacheKey, ctrl);
        }
        results.push(ctrl.instance);
        if (!all) break;
      }

      return all ? results : results[0] || null;
    }

    instance.selectComponent = (selector) => selectMatchingComponents(selector, false);
    instance.selectAllComponents = (selector) => selectMatchingComponents(selector, true);
    instance.getTabBar = () => {
      const appJson = getAppJson();
      const tabBar = appJson && appJson.tabBar;
      if (!tabBar || tabBar.custom !== true || !Array.isArray(tabBar.list)) {
        return null;
      }
      const tabIdx = tabBar.list.findIndex(
        (item) => item && String(item.pagePath || '').replace(/^\/+/, '') === files.route
      );
      if (tabIdx === -1) {
        return null;
      }
      const customTabJs = path.join(rootDir, 'custom-tab-bar', 'index.js');
      if (!fs.existsSync(customTabJs)) {
        return null;
      }
      if (!mountedTabBar) {
        mountedTabBar = mountComponent(
          'custom-tab-bar/index',
          {
            selected: tabIdx,
            isDark: Boolean(appInstance && appInstance.globalData && appInstance.globalData.isDark),
            unreadCount: Number((appInstance && appInstance.globalData && appInstance.globalData.unreadCount) || 0),
          },
          { fromDir: rootDir, id: 'custom-tab-bar' }
        );
      }
      return mountedTabBar.instance;
    };

    const controller = {
      route: files.route,
      options: instance.options,
      files,
      instance,
      get data() {
        return instance.data;
      },
      setData(patch, cb) {
        instance.setData(patch, cb);
      },
      getSetDataLog() {
        return [...setDataLog];
      },
      async call(method, eventOpts = {}) {
        const fn = instance[method];
        if (typeof fn !== 'function') {
          throw new Error(`Page method "${method}" not found on ${files.route}`);
        }
        const evt = {
          type: eventOpts.type || 'tap',
          timeStamp: Date.now(),
          target: { id: eventOpts.id || '', dataset: eventOpts.dataset || {} },
          currentTarget: {
            id: eventOpts.id || '',
            dataset: eventOpts.currentDataset || eventOpts.dataset || {},
          },
          detail:
            eventOpts.detail !== undefined
              ? eventOpts.detail
              : eventOpts.value !== undefined
                ? { value: eventOpts.value }
                : {},
        };
        return fn.call(instance, evt);
      },
      async reachBottom() {
        if (typeof instance.onReachBottom === 'function') {
          return instance.onReachBottom();
        }
        return undefined;
      },
      async pullDownRefresh() {
        if (typeof instance.onPullDownRefresh === 'function') {
          return instance.onPullDownRefresh();
        }
        return undefined;
      },
      async show() {
        if (typeof instance.onShow === 'function') {
          return instance.onShow();
        }
        return undefined;
      },
      hide() {
        if (typeof instance.onHide === 'function') {
          return instance.onHide();
        }
        return undefined;
      },
      ready() {
        if (typeof instance.onReady === 'function') {
          return instance.onReady();
        }
        return undefined;
      },
      unload() {
        const idx = pageStack.indexOf(controller);
        if (idx !== -1) pageStack.splice(idx, 1);
        for (const child of mountedChildren.values()) {
          child.detach();
        }
        mountedChildren.clear();
        if (mountedTabBar) {
          mountedTabBar.detach();
          mountedTabBar = null;
        }
        if (typeof instance.onUnload === 'function') {
          return instance.onUnload();
        }
        return undefined;
      },
      async flush() {
        await Promise.all(pendingAsync.map((p) => Promise.resolve(p).catch(() => {})));
        await new Promise((r) => queueMicrotask(r));
      },
      getWxmlBindings() {
        if (!fs.existsSync(files.wxmlPath)) {
          return { handlers: [], mustaches: [], missingHandlers: [] };
        }
        const wxmlText = fs.readFileSync(files.wxmlPath, 'utf8');
        const { handlers, mustaches } = extractWxmlBindings(wxmlText);
        const missingHandlers = handlers
          .map((h) => h.handler)
          .filter((name) => name && typeof instance[name] !== 'function');
        return { handlers, mustaches, missingHandlers };
      },
    };

    pageStack.push(controller);

    if (typeof instance.onLoad === 'function') {
      const res = instance.onLoad(deepClone(mergedQuery));
      if (res && typeof res.then === 'function') pendingAsync.push(res);
    }
    if (typeof instance.onShow === 'function') {
      const res = instance.onShow();
      if (res && typeof res.then === 'function') pendingAsync.push(res);
    }

    return controller;
  }

  return {
    miniprogramDir: rootDir,
    get app() {
      return appInstance;
    },
    getApp() {
      return appInstance;
    },
    getCurrentPages() {
      return pageStack.map((p) => p.instance);
    },
    wx: wxApi,
    loadModule,
    mountPage,
    mountComponent,
    getAppJson,
    resolveRouteFiles,
    resolveComponentFiles,
    setHttpResponder(fn) {
      currentHttpResponder = fn;
    },
    setModalResponder(fn) {
      currentModalResponder = fn;
    },
    setMediaResponder(fn) {
      currentMediaResponder = fn;
    },
    setSelectorResponder(fn) {
      currentSelectorResponder = fn;
    },
    getStorageSnapshot() {
      const out = {};
      for (const [k, v] of storageMap.entries()) {
        out[k] = deepClone(v);
      }
      return out;
    },
    setStorageValue(k, v) {
      storageMap.set(String(k), deepClone(v));
    },
    setStorageError(val) {
      storageErrorConfig = val;
    },
    getNetworkLog() {
      return [...networkLog];
    },
    getNavLog() {
      return [...navLog];
    },
    getToastLog() {
      return [...toastLog];
    },
    getLoadingLog() {
      return [...loadingLog];
    },
    getModalLog() {
      return [...modalLog];
    },
    clearLogs() {
      networkLog.length = 0;
      navLog.length = 0;
      toastLog.length = 0;
      loadingLog.length = 0;
      modalLog.length = 0;
    },
    destroy() {
      destroyed = true;
      for (const id of activeTimeouts) {
        clearTimeout(id);
      }
      for (const id of activeIntervals) {
        clearInterval(id);
      }
      activeTimeouts.clear();
      activeIntervals.clear();
      while (pageStack.length > 0) {
        const ctrl = pageStack.pop();
        try {
          ctrl.instance.onUnload && ctrl.instance.onUnload();
        } catch {
          // ignore
        }
      }
      moduleCache.clear();
      definitionRegistry.clear();
    },
  };
}

module.exports = {
  createWxRuntime,
  parseSetDataPath,
  extractWxmlBindings,
  deepClone,
};
