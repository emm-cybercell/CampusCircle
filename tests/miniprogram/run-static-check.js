#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const {
  assertTrue,
  createRunner,
  formatSummary,
  writeJsonReport,
} = require('./lib/assert');

const DEFAULT_REPORT_PATH = path.resolve(__dirname, 'reports', 'static-check-report.json');

function parseCliArgs(argv) {
  const args = {
    target: path.resolve(__dirname, '..', '..', 'miniprogram'),
    report: DEFAULT_REPORT_PATH,
    quiet: false,
  };
  for (const raw of argv) {
    if (raw.startsWith('--target=')) {
      const val = raw.slice('--target='.length).trim();
      args.target = path.isAbsolute(val) ? val : path.resolve(process.cwd(), val);
    } else if (raw.startsWith('--report=')) {
      const val = raw.slice('--report='.length).trim();
      args.report = path.isAbsolute(val) ? val : path.resolve(process.cwd(), val);
    } else if (raw === '--quiet') {
      args.quiet = true;
    }
  }
  return args;
}

function readTextUtf8(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
}

function walkFiles(dirPath, { includeDirs = false } = {}) {
  const files = [];
  const dirs = [];
  function visit(cur) {
    const entries = fs.readdirSync(cur, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(cur, entry.name);
      if (entry.isDirectory()) {
        dirs.push(full);
        visit(full);
      } else if (entry.isFile()) {
        files.push(full);
      }
    }
  }
  visit(dirPath);
  return includeDirs ? { files, dirs } : files;
}

function assertInsideDir(candidate, rootDir, label) {
  const resolved = path.resolve(candidate);
  const rel = path.relative(rootDir, resolved);
  if (rel.startsWith('..') || path.isAbsolute(rel)) {
    throw new Error(`${label} escapes target directory: ${resolved}`);
  }
  return resolved;
}

function resolveComponentBase(refPath, declaringJsonDir, targetDir) {
  const clean = String(refPath || '').trim();
  if (!clean) {
    throw new Error('Empty component path in usingComponents');
  }
  const rawBase = clean.startsWith('/')
    ? path.join(targetDir, clean.slice(1))
    : path.resolve(declaringJsonDir, clean);
  assertInsideDir(rawBase, targetDir, `Component "${clean}"`);

  const baseName = path.basename(rawBase);
  const candidates = [
    rawBase,
    path.join(rawBase, 'index'),
    path.join(rawBase, baseName),
  ];

  for (const stem of candidates) {
    assertInsideDir(stem, targetDir, `Component candidate "${stem}"`);
    if (fs.existsSync(`${stem}.json`) || fs.existsSync(`${stem}.wxml`) || fs.existsSync(`${stem}.js`)) {
      return stem;
    }
  }
  return null;
}

const REGEX_PRECEDING_KEYWORDS = new Set([
  'return',
  'throw',
  'case',
  'default',
  'delete',
  'void',
  'typeof',
  'in',
  'instanceof',
  'new',
  'yield',
  'await',
  'else',
  'do',
  'export',
  'of',
]);

const CONTROL_PAREN_KEYWORDS = new Set(['if', 'while', 'for', 'with']);

function stripJsComments(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  let canStartRegex = true;
  let prevWasDot = false;
  let lastWord = '';
  const parenStack = [];
  const templateBraceStack = [];

  const readTemplateChunk = () => {
    while (i < n) {
      const ch = source[i];
      const next = source[i + 1];
      out += ch;
      if (ch === '\\' && i + 1 < n) {
        out += next;
        i += 2;
        continue;
      }
      if (ch === '$' && next === '{') {
        out += '{';
        i += 2;
        templateBraceStack.push(0);
        canStartRegex = true;
        prevWasDot = false;
        lastWord = '';
        return;
      }
      i += 1;
      if (ch === '`') {
        canStartRegex = false;
        prevWasDot = false;
        lastWord = '';
        return;
      }
    }
  };

  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];

    if (/\s/.test(ch)) {
      out += ch;
      i += 1;
      continue;
    }

    // Comments (always checked before regex)
    if (ch === '/' && next === '/') {
      i += 2;
      while (i < n && source[i] !== '\n') i += 1;
      if (i < n && source[i] === '\n') {
        out += '\n';
        i += 1;
      }
      continue;
    }
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i += 1;
      }
      if (i < n) i += 2;
      out += ' ';
      continue;
    }

    // String literals '...' and "..."
    if (ch === "'" || ch === '"') {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < n) {
        const c = source[i];
        out += c;
        if (c === '\\' && i + 1 < n) {
          out += source[i + 1];
          i += 2;
          continue;
        }
        i += 1;
        if (c === quote || c === '\n') break;
      }
      canStartRegex = false;
      prevWasDot = false;
      lastWord = '';
      continue;
    }

    // Template literal `...`
    if (ch === '`') {
      out += ch;
      i += 1;
      readTemplateChunk();
      continue;
    }

    // Regex literal vs division '/'
    if (ch === '/') {
      if (canStartRegex) {
        out += ch;
        i += 1;
        let inCharClass = false;
        while (i < n) {
          const c = source[i];
          if (c === '\n' || c === '\r') break;
          out += c;
          if (c === '\\' && i + 1 < n && source[i + 1] !== '\n' && source[i + 1] !== '\r') {
            out += source[i + 1];
            i += 2;
            continue;
          }
          i += 1;
          if (!inCharClass && c === '[') {
            inCharClass = true;
          } else if (inCharClass && c === ']') {
            inCharClass = false;
          } else if (!inCharClass && c === '/') {
            break;
          }
        }
        while (i < n && /[a-zA-Z]/.test(source[i])) {
          out += source[i];
          i += 1;
        }
        canStartRegex = false;
        prevWasDot = false;
        lastWord = '';
        continue;
      }
      out += ch;
      i += 1;
      if (source[i] === '=') {
        out += '=';
        i += 1;
      }
      canStartRegex = true;
      prevWasDot = false;
      lastWord = '';
      continue;
    }

    // Identifiers & keywords
    if (/[a-zA-Z_$]/.test(ch)) {
      let word = ch;
      i += 1;
      while (i < n && /[a-zA-Z0-9_$]/.test(source[i])) {
        word += source[i];
        i += 1;
      }
      out += word;
      canStartRegex = !prevWasDot && REGEX_PRECEDING_KEYWORDS.has(word);
      lastWord = prevWasDot ? '' : word;
      prevWasDot = false;
      continue;
    }

    // Numeric literals
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(next || ''))) {
      let num = ch;
      i += 1;
      while (i < n && /[0-9a-zA-Z_.]/.test(source[i])) {
        num += source[i];
        i += 1;
      }
      out += num;
      canStartRegex = false;
      prevWasDot = false;
      lastWord = '';
      continue;
    }

    if (ch === '(') {
      out += ch;
      i += 1;
      parenStack.push(CONTROL_PAREN_KEYWORDS.has(lastWord));
      canStartRegex = true;
      prevWasDot = false;
      lastWord = '';
      continue;
    }
    if (ch === ')') {
      out += ch;
      i += 1;
      const isCtrl = parenStack.length > 0 ? parenStack.pop() : false;
      canStartRegex = isCtrl;
      prevWasDot = false;
      lastWord = '';
      continue;
    }
    if (ch === '{') {
      out += ch;
      i += 1;
      if (templateBraceStack.length > 0) {
        templateBraceStack[templateBraceStack.length - 1] += 1;
      }
      canStartRegex = true;
      prevWasDot = false;
      lastWord = '';
      continue;
    }
    if (ch === '}') {
      out += ch;
      i += 1;
      if (templateBraceStack.length > 0) {
        if (templateBraceStack[templateBraceStack.length - 1] === 0) {
          templateBraceStack.pop();
          readTemplateChunk();
          continue;
        }
        templateBraceStack[templateBraceStack.length - 1] -= 1;
      }
      canStartRegex = true;
      prevWasDot = false;
      lastWord = '';
      continue;
    }
    if (ch === ']') {
      out += ch;
      i += 1;
      canStartRegex = false;
      prevWasDot = false;
      lastWord = '';
      continue;
    }
    if ((ch === '+' && next === '+') || (ch === '-' && next === '-')) {
      out += ch + next;
      i += 2;
      canStartRegex = false;
      prevWasDot = false;
      lastWord = '';
      continue;
    }
    if (ch === '?' && next === '.') {
      out += '?.';
      i += 2;
      canStartRegex = false;
      prevWasDot = true;
      lastWord = '';
      continue;
    }
    if (ch === '.') {
      out += ch;
      i += 1;
      canStartRegex = false;
      prevWasDot = true;
      lastWord = '';
      continue;
    }

    out += ch;
    i += 1;
    canStartRegex = true;
    prevWasDot = false;
    lastWord = '';
  }

  return out;
}

function stripWxssComments(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    const ch = source[i];
    const next = source[i + 1];
    if (ch === '/' && next === '*') {
      i += 2;
      while (i < n && !(source[i] === '*' && source[i + 1] === '/')) {
        if (source[i] === '\n') out += '\n';
        i += 1;
      }
      if (i < n) i += 2;
      out += ' ';
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      out += ch;
      i += 1;
      while (i < n) {
        const c = source[i];
        out += c;
        if (c === '\\' && i + 1 < n) {
          out += source[i + 1];
          i += 2;
          continue;
        }
        i += 1;
        if (c === quote) break;
      }
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

function stripWxmlComments(source) {
  let out = '';
  let i = 0;
  const n = source.length;
  while (i < n) {
    if (source.startsWith('<!--', i)) {
      const end = source.indexOf('-->', i + 4);
      const stop = end === -1 ? n : end + 3;
      for (let k = i; k < stop; k += 1) {
        if (source[k] === '\n') out += '\n';
      }
      out += ' ';
      i = stop;
      continue;
    }
    if (source[i] === '<' && source[i + 1] !== '/' && source[i + 1] !== '=' && !/\s/.test(source[i + 1] || '')) {
      const tagStart = i;
      i += 1;
      while (i < n && /\s/.test(source[i])) i += 1;
      let tagName = '';
      while (i < n && /[^\s/>]/.test(source[i])) {
        tagName += source[i];
        i += 1;
      }
      let selfClosing = false;
      while (i < n) {
        if (source.startsWith('/>', i)) {
          selfClosing = true;
          i += 2;
          break;
        }
        if (source[i] === '>') {
          i += 1;
          break;
        }
        const q = source[i];
        if (q === '"' || q === "'") {
          i += 1;
          let mDepth = 0;
          while (i < n) {
            if (source.startsWith('{{', i)) {
              mDepth += 1;
              i += 2;
              continue;
            }
            if (mDepth > 0 && source.startsWith('}}', i)) {
              mDepth -= 1;
              i += 2;
              continue;
            }
            if (mDepth === 0 && source[i] === q) {
              i += 1;
              break;
            }
            i += 1;
          }
          continue;
        }
        i += 1;
      }
      out += source.slice(tagStart, i);
      if (tagName.toLowerCase() === 'wxs' && !selfClosing) {
        const closeWxs = source.indexOf('</wxs>', i);
        if (closeWxs !== -1) {
          out += stripJsComments(source.slice(i, closeWxs));
          out += '</wxs>';
          i = closeWxs + 6;
        }
      }
      continue;
    }
    out += source[i];
    i += 1;
  }
  return out;
}

function validateWxmlContent(wxmlText, relPath) {
  const errors = [];
  const stack = [{ tag: '#root', hasConditionalSibling: false }];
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
      const commentLine = line;
      const closeIdx = wxmlText.indexOf('-->', i + 4);
      if (closeIdx === -1) {
        errors.push(`${relPath}:${commentLine} Unclosed WXML comment "<!--"`);
        break;
      }
      advance(closeIdx + 3 - i);
      continue;
    }

    if (wxmlText.startsWith('{{', i)) {
      const mLine = line;
      const closeIdx = wxmlText.indexOf('}}', i + 2);
      if (closeIdx === -1) {
        errors.push(`${relPath}:${mLine} Unclosed mustache "{{" in text node`);
        break;
      }
      const expr = wxmlText.slice(i + 2, closeIdx).trim();
      if (!expr) {
        errors.push(`${relPath}:${mLine} Empty mustache "{{}}" expression`);
      }
      advance(closeIdx + 2 - i);
      continue;
    }

    if (wxmlText[i] === '<') {
      if (wxmlText.startsWith('</', i)) {
        const closeLine = line;
        advance(2);
        while (i < len && /\s/.test(wxmlText[i])) advance(1);
        let closeTag = '';
        while (i < len && /[^\s>]/.test(wxmlText[i])) {
          closeTag += wxmlText[i];
          advance(1);
        }
        while (i < len && wxmlText[i] !== '>') advance(1);
        if (i >= len || wxmlText[i] !== '>') {
          errors.push(`${relPath}:${closeLine} Malformed closing tag "</${closeTag}"`);
          break;
        }
        advance(1);

        if (!closeTag) {
          errors.push(`${relPath}:${closeLine} Empty closing tag "</>"`);
          continue;
        }
        if (stack.length <= 1) {
          errors.push(`${relPath}:${closeLine} Unexpected closing tag "</${closeTag}>" with no matching open tag`);
          continue;
        }
        const top = stack.pop();
        if (top.tag !== closeTag) {
          errors.push(
            `${relPath}:${closeLine} Mismatched closing tag "</${closeTag}>": expected "</${top.tag}>" (opened at line ${top.line})`
          );
        }
        continue;
      }

      // WeChat DevTools WXML compiler rejects unescaped '<' / '<=' in text nodes
      if (wxmlText[i + 1] === '=' || /\s/.test(wxmlText[i + 1] || '')) {
        errors.push(`${relPath}:${line} Unescaped "<" in WXML text node (use "&lt;" or "≤")`);
        advance(1);
        continue;
      }

      // Opening tag
      const openLine = line;
      advance(1);
      while (i < len && /\s/.test(wxmlText[i])) advance(1);
      let tagName = '';
      while (i < len && /[^\s/>]/.test(wxmlText[i])) {
        tagName += wxmlText[i];
        advance(1);
      }
      if (!tagName || !/^[a-zA-Z][a-zA-Z0-9_-]*$/.test(tagName)) {
        const digitHint = /^\d/.test(tagName)
          ? ' (escape "<" before digits as "&lt;", "<=", or "≤" in WeChat WXML)'
          : '';
        errors.push(`${relPath}:${openLine} Invalid WXML tag name "<${tagName}"${digitHint}`);
        while (i < len && wxmlText[i] !== '>') advance(1);
        if (wxmlText[i] === '>') advance(1);
        continue;
      }

      const attrs = [];
      let selfClosing = false;
      let closedTag = false;

      while (i < len) {
        while (i < len && /\s/.test(wxmlText[i])) advance(1);
        if (wxmlText.startsWith('/>', i)) {
          selfClosing = true;
          closedTag = true;
          advance(2);
          break;
        }
        if (wxmlText[i] === '>') {
          closedTag = true;
          advance(1);
          break;
        }

        const attrLine = line;
        let attrName = '';
        while (i < len && /[^\s=/>]/.test(wxmlText[i])) {
          attrName += wxmlText[i];
          advance(1);
        }
        if (!attrName) {
          errors.push(`${relPath}:${attrLine} Unexpected character "${wxmlText[i]}" in <${tagName}>`);
          advance(1);
          continue;
        }

        while (i < len && /\s/.test(wxmlText[i])) advance(1);
        let hasValue = false;
        let attrValue = '';
        if (wxmlText[i] === '=') {
          hasValue = true;
          advance(1);
          while (i < len && /\s/.test(wxmlText[i])) advance(1);
          const quote = wxmlText[i];
          if (quote === '"' || quote === "'") {
            advance(1);
            let mDepth = 0;
            let closedQuote = false;
            while (i < len) {
              if (wxmlText.startsWith('{{', i)) {
                mDepth += 1;
                attrValue += '{{';
                advance(2);
                continue;
              }
              if (mDepth > 0 && wxmlText.startsWith('}}', i)) {
                mDepth -= 1;
                attrValue += '}}';
                advance(2);
                continue;
              }
              if (mDepth === 0 && wxmlText[i] === quote) {
                closedQuote = true;
                advance(1);
                break;
              }
              attrValue += wxmlText[i];
              advance(1);
            }
            if (mDepth !== 0) {
              errors.push(`${relPath}:${attrLine} Unbalanced mustache "{{...}}" in attribute ${attrName}`);
            }
            if (!closedQuote) {
              errors.push(`${relPath}:${attrLine} Unclosed attribute quote on ${attrName}`);
            }
          } else {
            while (i < len && /[^\s/>]/.test(wxmlText[i])) {
              attrValue += wxmlText[i];
              advance(1);
            }
          }
        }
        attrs.push({ name: attrName, hasValue, value: attrValue, line: attrLine });
      }

      if (!closedTag) {
        errors.push(`${relPath}:${openLine} Unclosed opening tag "<${tagName}>"`);
        break;
      }

      // Validate attributes on this tag
      const attrMap = new Map();
      for (const a of attrs) {
        attrMap.set(a.name, a);

        if (/^(?:v-if|v-else|v-else-if|v-for|v-model|:key|@tap|@click)$/.test(a.name)) {
          errors.push(`${relPath}:${a.line} Forbidden Vue/Taro directive "${a.name}" on <${tagName}>`);
        }

        if (a.hasValue) {
          // Verify balanced {{ }} inside attribute value
          let pos = 0;
          while (pos < a.value.length) {
            const openM = a.value.indexOf('{{', pos);
            const closeM = a.value.indexOf('}}', pos);
            if (closeM !== -1 && (openM === -1 || closeM < openM)) {
              errors.push(`${relPath}:${a.line} Unmatched "}}" in attribute ${a.name}="${a.value}"`);
              break;
            }
            if (openM === -1) break;
            if (closeM === -1) {
              errors.push(`${relPath}:${a.line} Unclosed "{{" in attribute ${a.name}="${a.value}"`);
              break;
            }
            pos = closeM + 2;
          }
        }

        if (/^(?:bind|catch|mut-bind|capture-bind|capture-catch):?[a-zA-Z_][\w-]*$/.test(a.name)) {
          const handler = a.value.trim();
          if (!a.hasValue || !handler) {
            errors.push(`${relPath}:${a.line} Event attribute "${a.name}" on <${tagName}> has empty handler`);
          } else if (/\{\{|\}\}|\(|\)/.test(handler) || !/^[a-zA-Z_$][\w$]*$/.test(handler)) {
            errors.push(
              `${relPath}:${a.line} Invalid native event handler "${a.name}=${handler}" on <${tagName}> (must be a plain method identifier)`
            );
          }
        }
      }

      const parentFrame = stack[stack.length - 1];
      const hasIf = attrMap.has('wx:if');
      const hasElif = attrMap.has('wx:elif');
      const hasElse = attrMap.has('wx:else');
      const hasFor = attrMap.has('wx:for');
      if (hasFor && (hasElse || hasElif)) {
        errors.push(
          `${relPath}:${openLine} WeChat WXML forbids combining "wx:for" with "${hasElse ? 'wx:else' : 'wx:elif'}" on <${tagName}> (wrap in <block wx:else>)`
        );
      }

      if (hasIf) {
        const ifAttr = attrMap.get('wx:if');
        if (!ifAttr.hasValue || !ifAttr.value.trim()) {
          errors.push(`${relPath}:${ifAttr.line} wx:if on <${tagName}> must have a non-empty condition`);
        }
        parentFrame.hasConditionalSibling = true;
      } else if (hasElif) {
        const elifAttr = attrMap.get('wx:elif');
        if (!parentFrame.hasConditionalSibling) {
          errors.push(`${relPath}:${elifAttr.line} Orphan wx:elif on <${tagName}> without preceding wx:if/wx:elif`);
        }
        if (!elifAttr.hasValue || !elifAttr.value.trim()) {
          errors.push(`${relPath}:${elifAttr.line} wx:elif on <${tagName}> must have a non-empty condition`);
        }
        parentFrame.hasConditionalSibling = true;
      } else if (hasElse) {
        const elseAttr = attrMap.get('wx:else');
        if (!parentFrame.hasConditionalSibling) {
          errors.push(`${relPath}:${elseAttr.line} Orphan wx:else on <${tagName}> without preceding wx:if/wx:elif`);
        }
        parentFrame.hasConditionalSibling = false;
      } else {
        parentFrame.hasConditionalSibling = false;
      }

      if (attrMap.has('wx:for')) {
        const forAttr = attrMap.get('wx:for');
        if (!forAttr.hasValue || !forAttr.value.trim()) {
          errors.push(`${relPath}:${forAttr.line} wx:for on <${tagName}> must be non-empty`);
        }
        if (attrMap.has('wx:key')) {
          const keyAttr = attrMap.get('wx:key');
          if (!keyAttr.hasValue || !keyAttr.value.trim()) {
            errors.push(`${relPath}:${keyAttr.line} wx:key on <${tagName}> must be non-empty`);
          }
        } else {
          errors.push(`${relPath}:${forAttr.line} Missing wx:key on <${tagName}> with wx:for`);
        }
      }

      if (tagName.toLowerCase() === 'wxs' && !selfClosing) {
        const closeWxs = wxmlText.indexOf('</wxs>', i);
        if (closeWxs === -1) {
          errors.push(`${relPath}:${openLine} Unclosed <wxs> block`);
          break;
        }
        advance(closeWxs + 6 - i);
        continue;
      }

      if (!selfClosing) {
        stack.push({ tag: tagName, line: openLine, hasConditionalSibling: false });
      }
      continue;
    }

    advance(1);
  }

  while (stack.length > 1) {
    const unclosed = stack.pop();
    errors.push(`${relPath}:${unclosed.line} Unclosed tag "<${unclosed.tag}>" at EOF`);
  }

  return errors;
}

function validateWxssContent(wxssText, relPath, filePath, targetDir) {
  const errors = [];
  let depth = 0;
  let line = 1;
  let i = 0;
  const n = wxssText.length;

  while (i < n) {
    const ch = wxssText[i];
    const next = wxssText[i + 1];

    if (ch === '\n') {
      line += 1;
      i += 1;
      continue;
    }
    if (ch === '/' && next === '*') {
      const startLine = line;
      const end = wxssText.indexOf('*/', i + 2);
      if (end === -1) {
        errors.push(`${relPath}:${startLine} Unclosed WXSS block comment "/*"`);
        break;
      }
      for (let k = i; k < end + 2; k += 1) {
        if (wxssText[k] === '\n') line += 1;
      }
      i = end + 2;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      const startLine = line;
      i += 1;
      let closed = false;
      while (i < n) {
        if (wxssText[i] === '\\') {
          i += 2;
          continue;
        }
        if (wxssText[i] === '\n') {
          break;
        }
        if (wxssText[i] === quote) {
          closed = true;
          i += 1;
          break;
        }
        i += 1;
      }
      if (!closed) {
        errors.push(`${relPath}:${startLine} Unclosed string literal in WXSS`);
      }
      continue;
    }
    if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth < 0) {
        errors.push(`${relPath}:${line} Unexpected closing brace "}"`);
        depth = 0;
      }
    }
    i += 1;
  }

  if (depth > 0) {
    errors.push(`${relPath}: Unclosed "{" (${depth} unclosed block(s) at EOF)`);
  }

  const importRegex = /@import\s+(['"])([^'"]+)\1\s*;?/g;
  let m;
  while ((m = importRegex.exec(wxssText)) !== null) {
    const imp = m[2].trim();
    if (/(@vant|vant|tdesign|weui|^https?:\/\/)/i.test(imp)) {
      errors.push(`${relPath}: Forbidden WXSS @import "${imp}"`);
      continue;
    }
    const resolved = imp.startsWith('/')
      ? path.join(targetDir, imp.slice(1))
      : path.resolve(path.dirname(filePath), imp);
    const rel = path.relative(targetDir, resolved);
    if (rel.startsWith('..') || path.isAbsolute(rel)) {
      errors.push(`${relPath}: WXSS @import "${imp}" escapes target directory`);
      continue;
    }
    if (!fs.existsSync(resolved)) {
      errors.push(`${relPath}: WXSS @import target not found: "${imp}"`);
    }
  }

  return errors;
}

async function runStaticCheck({ targetDir, reportPath = DEFAULT_REPORT_PATH, quiet = false } = {}) {
  const resolvedTarget = path.resolve(targetDir);

  if (!fs.existsSync(resolvedTarget) || !fs.statSync(resolvedTarget).isDirectory()) {
    const message = `[static-check] Target directory does not exist: ${resolvedTarget}`;
    process.stderr.write(`${message}\n`);
    const failureReport = {
      runId: new Date().toISOString(),
      suiteName: 'miniprogram-static-check',
      targetDir: resolvedTarget,
      summary: { total: 1, passed: 0, failed: 1, skipped: 0, durationMs: 0 },
      suites: [{ name: 'Target Validation', total: 1, passed: 0, failed: 1, skipped: 0, durationMs: 0 }],
      results: [
        {
          id: 'STATIC-000',
          suite: 'Target Validation',
          name: 'Target directory exists',
          status: 'failed',
          durationMs: 0,
          error: { message, stack: '' },
        },
      ],
    };
    if (reportPath) {
      writeJsonReport(failureReport, reportPath);
    }
    return { exitCode: 1, report: failureReport };
  }

  const runner = createRunner({
    suiteName: 'miniprogram-static-check',
    reportDir: path.dirname(reportPath || DEFAULT_REPORT_PATH),
  });

  const { files: allFiles, dirs: allDirs } = walkFiles(resolvedTarget, { includeDirs: true });
  const relPathOf = (p) => path.relative(resolvedTarget, p).replace(/\\/g, '/');

  let parsedAppJson = null;
  const registeredPages = [];

  runner.describe('Phase 1: project.config.json', () => {
    runner.test('project.config.json exists, is valid JSON, compileType=miniprogram, valid appid', () => {
      const cfgPath = path.join(resolvedTarget, 'project.config.json');
      assertTrue(fs.existsSync(cfgPath), `Missing project.config.json at ${cfgPath}`);
      const cfg = JSON.parse(readTextUtf8(cfgPath));
      assertTrue(cfg && typeof cfg === 'object', 'project.config.json must be an object');
      assertTrue(
        cfg.compileType === 'miniprogram',
        `Expected compileType === "miniprogram", got "${cfg.compileType}"`
      );
      const validAppId = cfg.appid === 'touristappid' || /^wx[a-f0-9]{16}$/i.test(String(cfg.appid || ''));
      assertTrue(
        validAppId,
        `Expected appid to be "touristappid" or valid wx AppID, got "${cfg.appid}"`
      );
      if (cfg.miniprogramRoot) {
        const mpRoot = path.resolve(resolvedTarget, cfg.miniprogramRoot);
        assertInsideDir(mpRoot, resolvedTarget, 'miniprogramRoot');
      }
    });
  });

  runner.describe('Phase 2: Root app files (app.json, app.js, app.wxss)', () => {
    runner.test('app.json, app.js, and app.wxss exist and are non-empty', () => {
      for (const name of ['app.json', 'app.js', 'app.wxss']) {
        const p = path.join(resolvedTarget, name);
        assertTrue(fs.existsSync(p), `Missing required root file: ${name}`);
        const content = readTextUtf8(p).trim();
        assertTrue(content.length > 0, `Required root file is empty: ${name}`);
      }
    });

    runner.test('app.json defines valid pages, subpackages, and tabBar; app.js calls App()', () => {
      const appJsonPath = path.join(resolvedTarget, 'app.json');
      parsedAppJson = JSON.parse(readTextUtf8(appJsonPath));
      assertTrue(
        Array.isArray(parsedAppJson.pages) && parsedAppJson.pages.length > 0,
        'app.json "pages" must be a non-empty array'
      );

      for (const p of parsedAppJson.pages) {
        assertTrue(typeof p === 'string' && p.length > 0, `Invalid page entry: ${JSON.stringify(p)}`);
        assertTrue(!p.startsWith('/'), `app.json page "${p}" must not start with "/"`);
        assertTrue(!/\.(wxml|wxss|js|json)$/i.test(p), `app.json page "${p}" must not include file extension`);
        registeredPages.push(p);
      }

      const subpkgs = parsedAppJson.subpackages || parsedAppJson.subPackages || [];
      if (Array.isArray(subpkgs)) {
        for (const sub of subpkgs) {
          assertTrue(sub && typeof sub.root === 'string' && sub.root.length > 0, 'Invalid subpackage root');
          assertTrue(Array.isArray(sub.pages), `Subpackage "${sub.root}" missing pages array`);
          const cleanRoot = sub.root.replace(/^\/+|\/+$/g, '');
          for (const sp of sub.pages) {
            assertTrue(typeof sp === 'string' && !sp.startsWith('/'), `Invalid subpackage page "${sp}"`);
            registeredPages.push(`${cleanRoot}/${sp}`);
          }
        }
      }

      if (parsedAppJson.tabBar && Array.isArray(parsedAppJson.tabBar.list)) {
        for (const item of parsedAppJson.tabBar.list) {
          assertTrue(
            item && typeof item.pagePath === 'string' && registeredPages.includes(item.pagePath),
            `tabBar item pagePath "${item && item.pagePath}" is not registered in app.json pages`
          );
          for (const iconKey of ['iconPath', 'selectedIconPath']) {
            if (item[iconKey]) {
              const iconAbs = assertInsideDir(
                path.join(resolvedTarget, item[iconKey].replace(/^\/+/, '')),
                resolvedTarget,
                `tabBar.${iconKey}`
              );
              assertTrue(fs.existsSync(iconAbs), `tabBar ${iconKey} missing on disk: ${item[iconKey]}`);
            }
          }
        }
      }

      const appJs = stripJsComments(readTextUtf8(path.join(resolvedTarget, 'app.js')));
      assertTrue(/\bApp\s*\(/.test(appJs), 'app.js must invoke App(...)');
    });
  });

  runner.describe('Phase 3: Recursive page & component completeness', () => {
    runner.test('every registered page and referenced component has complete valid files', () => {
      if (!parsedAppJson) {
        parsedAppJson = JSON.parse(readTextUtf8(path.join(resolvedTarget, 'app.json')));
      }
      const pagesToCheck = registeredPages.length > 0 ? registeredPages : parsedAppJson.pages || [];
      assertTrue(pagesToCheck.length > 0, 'No pages found to validate');

      const visitedComponents = new Set();
      const componentErrors = [];

      function verifyComponentRecursive(refPath, declaringDir, originLabel) {
        let stem = null;
        try {
          stem = resolveComponentBase(refPath, declaringDir, resolvedTarget);
        } catch (err) {
          componentErrors.push(`${originLabel}: ${err.message}`);
          return;
        }
        if (!stem) {
          componentErrors.push(`${originLabel}: component "${refPath}" not found (<dir>/index.* or <dir>/<name>.*)`);
          return;
        }
        const canonicalStem = process.platform === 'win32' ? stem.toLowerCase() : stem;
        if (visitedComponents.has(canonicalStem)) return;
        visitedComponents.add(canonicalStem);

        for (const ext of ['.wxml', '.wxss', '.js', '.json']) {
          const f = `${stem}${ext}`;
          if (!fs.existsSync(f)) {
            componentErrors.push(`Component ${relPathOf(stem)} missing required file ${ext}`);
          }
        }
        if (fs.existsSync(`${stem}.json`)) {
          try {
            const compJson = JSON.parse(readTextUtf8(`${stem}.json`));
            if (compJson.component !== true) {
              componentErrors.push(`Component ${relPathOf(stem)}.json must set "component": true`);
            }
            if (compJson.usingComponents && typeof compJson.usingComponents === 'object') {
              for (const [subTag, subRef] of Object.entries(compJson.usingComponents)) {
                verifyComponentRecursive(subRef, path.dirname(stem), `${relPathOf(stem)}.json[${subTag}]`);
              }
            }
          } catch (err) {
            componentErrors.push(`Component ${relPathOf(stem)}.json invalid JSON: ${err.message}`);
          }
        }
        if (fs.existsSync(`${stem}.js`)) {
          const jsSrc = stripJsComments(readTextUtf8(`${stem}.js`));
          if (!/\bComponent\s*\(/.test(jsSrc)) {
            componentErrors.push(`Component ${relPathOf(stem)}.js must invoke Component(...)`);
          }
        }
      }

      // Check global usingComponents in app.json
      if (parsedAppJson.usingComponents && typeof parsedAppJson.usingComponents === 'object') {
        for (const [tag, ref] of Object.entries(parsedAppJson.usingComponents)) {
          verifyComponentRecursive(ref, resolvedTarget, `app.json[${tag}]`);
        }
      }

      // Check custom-tab-bar when tabBar.custom === true
      if (parsedAppJson.tabBar && parsedAppJson.tabBar.custom === true) {
        verifyComponentRecursive('/custom-tab-bar/index', resolvedTarget, 'app.json[tabBar.custom]');
      }

      const pageErrors = [];
      for (const route of pagesToCheck) {
        const stem = assertInsideDir(path.join(resolvedTarget, route), resolvedTarget, `Page "${route}"`);
        for (const ext of ['.wxml', '.wxss', '.js', '.json']) {
          if (!fs.existsSync(`${stem}${ext}`)) {
            pageErrors.push(`Page "${route}" missing required file: ${route}${ext}`);
          }
        }
        if (fs.existsSync(`${stem}.js`)) {
          const pageJs = stripJsComments(readTextUtf8(`${stem}.js`));
          if (!/\bPage\s*\(/.test(pageJs)) {
            pageErrors.push(`Page "${route}.js" must invoke Page(...)`);
          }
        }
        if (fs.existsSync(`${stem}.json`)) {
          try {
            const pageJson = JSON.parse(readTextUtf8(`${stem}.json`));
            if (pageJson.usingComponents && typeof pageJson.usingComponents === 'object') {
              for (const [tag, ref] of Object.entries(pageJson.usingComponents)) {
                verifyComponentRecursive(ref, path.dirname(stem), `${route}.json[${tag}]`);
              }
            }
          } catch (err) {
            pageErrors.push(`Page "${route}.json" invalid JSON: ${err.message}`);
          }
        }
      }

      const allErrs = [...pageErrors, ...componentErrors];
      assertTrue(allErrs.length === 0, `Completeness check failed:\n- ${allErrs.join('\n- ')}`);
    });
  });

  runner.describe('Phase 4: Forbidden cross-platform frameworks & UI libraries scan', () => {
    runner.test('zero uni-app, Taro, Vant, TDesign, WeUI, or Vue directives anywhere in target', () => {
      const violations = [];
      const forbiddenPkgNames = new Set([
        'vant',
        '@vant',
        'vant-weapp',
        '@vant/weapp',
        'tdesign-miniprogram',
        'weui-miniprogram',
        '@dcloudio',
        '@tarojs',
        'uni-app',
      ]);

      for (const d of allDirs) {
        const rel = relPathOf(d);
        const parts = rel.split('/');
        if (parts.includes('node_modules') || parts.includes('miniprogram_npm')) {
          const lower = rel.toLowerCase();
          for (const pkg of forbiddenPkgNames) {
            if (lower.includes(`/${pkg}`) || lower.endsWith(pkg)) {
              violations.push(`Forbidden dependency directory: ${rel}`);
            }
          }
        }
      }

      const pkgJsonPath = path.join(resolvedTarget, 'package.json');
      if (fs.existsSync(pkgJsonPath)) {
        try {
          const pkg = JSON.parse(readTextUtf8(pkgJsonPath));
          const allDeps = {
            ...(pkg.dependencies || {}),
            ...(pkg.devDependencies || {}),
            ...(pkg.peerDependencies || {}),
          };
          for (const depName of Object.keys(allDeps)) {
            if (/(@vant|vant|tdesign-miniprogram|weui-miniprogram|@dcloudio|@tarojs|uni-app)/i.test(depName)) {
              violations.push(`package.json forbidden dependency: ${depName}`);
            }
          }
        } catch (err) {
          violations.push(`package.json parse error: ${err.message}`);
        }
      }

      const textExts = new Set(['.js', '.wxml', '.wxss', '.json', '.ts', '.vue', '.nvue', '.scss', '.less']);
      for (const f of allFiles) {
        const ext = path.extname(f).toLowerCase();
        if (!textExts.has(ext)) continue;
        const rel = relPathOf(f);
        const raw = readTextUtf8(f);
        let scanText = raw;
        if (ext === '.js' || ext === '.ts') {
          scanText = stripJsComments(raw);
        } else if (ext === '.wxml') {
          scanText = stripWxmlComments(raw);
        } else if (ext === '.wxss') {
          scanText = stripWxssComments(raw);
        }

        if (/(@dcloudio\b|uni-app)/i.test(scanText)) {
          violations.push(`${rel}: forbidden uni-app/@dcloudio reference`);
        }
        if (/(?:^|[^\w$.])uni\.(?:navigateTo|redirectTo|switchTab|reLaunch|navigateBack|request|uploadFile|showToast|showModal|showLoading|hideLoading|getStorageSync|setStorageSync|chooseMedia|chooseImage|login|getSystemInfoSync|[a-zA-Z_$][\w$]*\s*\()/.test(scanText)) {
          violations.push(`${rel}: forbidden global uni.* API usage`);
        }
        if (/(@tarojs\b|\bTaro\.)/.test(scanText)) {
          violations.push(`${rel}: forbidden Taro/@tarojs reference`);
        }
        if (/(@vant\b|vant-weapp|tdesign-miniprogram|weui-miniprogram|weui\.wxss)/i.test(scanText)) {
          violations.push(`${rel}: forbidden third-party UI library reference`);
        }
        if (ext === '.wxml' || ext === '.vue' || ext === '.nvue') {
          if (/<van-[a-z0-9-]+/i.test(scanText)) {
            violations.push(`${rel}: forbidden Vant <van-*> component tag`);
          }
          if (/(?:\s|^)(?:v-if|v-else-if|v-else|v-for|v-model|@click|@tap|:key)\s*=/.test(scanText)) {
            violations.push(`${rel}: forbidden Vue/Taro template directive`);
          }
        }
      }

      assertTrue(violations.length === 0, `Forbidden framework/UI violations:\n- ${violations.join('\n- ')}`);
    });
  });

  runner.describe('Phase 5: All JSON files parseability', () => {
    runner.test('every .json file in target parses cleanly', () => {
      const jsonFiles = allFiles.filter((f) => path.extname(f).toLowerCase() === '.json');
      assertTrue(jsonFiles.length > 0, 'Expected at least one .json file');
      const jsonErrors = [];
      for (const f of jsonFiles) {
        try {
          JSON.parse(readTextUtf8(f));
        } catch (err) {
          jsonErrors.push(`${relPathOf(f)}: ${err.message}`);
        }
      }
      assertTrue(jsonErrors.length === 0, `JSON parse errors:\n- ${jsonErrors.join('\n- ')}`);
    });
  });

  runner.describe('Phase 6: WXML balanced tags, comments & native binding checker', () => {
    runner.test('all .wxml files have balanced tags, closed comments, and valid native bindings', () => {
      const wxmlFiles = allFiles.filter((f) => path.extname(f).toLowerCase() === '.wxml');
      assertTrue(wxmlFiles.length > 0, 'Expected at least one .wxml file');
      const wxmlErrors = [];
      for (const f of wxmlFiles) {
        const content = readTextUtf8(f);
        wxmlErrors.push(...validateWxmlContent(content, relPathOf(f)));
      }
      assertTrue(wxmlErrors.length === 0, `WXML syntax errors:\n- ${wxmlErrors.join('\n- ')}`);
    });
  });

  runner.describe('Phase 7: WXSS brace balance & @import validation', () => {
    runner.test('all .wxss files have balanced braces and valid local imports', () => {
      const wxssFiles = allFiles.filter((f) => path.extname(f).toLowerCase() === '.wxss');
      assertTrue(wxssFiles.length > 0, 'Expected at least one .wxss file');
      const wxssErrors = [];
      for (const f of wxssFiles) {
        const content = readTextUtf8(f);
        wxssErrors.push(...validateWxssContent(content, relPathOf(f), f, resolvedTarget));
      }
      assertTrue(wxssErrors.length === 0, `WXSS syntax errors:\n- ${wxssErrors.join('\n- ')}`);
    });
  });

  runner.describe('Phase 8: JS syntax check (CommonJS vm.Script)', () => {
    runner.test('all .js files compile cleanly as CommonJS modules', () => {
      const jsFiles = allFiles.filter((f) => path.extname(f).toLowerCase() === '.js');
      assertTrue(jsFiles.length > 0, 'Expected at least one .js file');
      const jsErrors = [];
      for (const f of jsFiles) {
        const src = readTextUtf8(f);
        const wrapped = `(function(exports, require, module, __filename, __dirname) {\n${src}\n})`;
        try {
          new vm.Script(wrapped, { filename: f });
        } catch (err) {
          jsErrors.push(`${relPathOf(f)}: ${err.message}`);
        }
      }
      assertTrue(jsErrors.length === 0, `JS syntax errors:\n- ${jsErrors.join('\n- ')}`);
    });
  });

  const report = await runner.run();
  report.targetDir = resolvedTarget;
  if (reportPath) {
    writeJsonReport(report, reportPath);
  }
  if (!quiet) {
    process.stdout.write(`${formatSummary(report)}\n`);
  }
  return {
    exitCode: report.summary.failed === 0 ? 0 : 1,
    report,
  };
}

if (require.main === module) {
  const args = parseCliArgs(process.argv.slice(2));
  runStaticCheck({
    targetDir: args.target,
    reportPath: args.report,
    quiet: args.quiet,
  })
    .then(({ exitCode }) => {
      process.exitCode = exitCode;
    })
    .catch((err) => {
      process.stderr.write(`[static-check] Fatal error: ${err && err.stack ? err.stack : String(err)}\n`);
      process.exitCode = 1;
    });
}

module.exports = {
  runStaticCheck,
  validateWxmlContent,
  validateWxssContent,
  resolveComponentBase,
  stripJsComments,
  stripWxmlComments,
  stripWxssComments,
};
