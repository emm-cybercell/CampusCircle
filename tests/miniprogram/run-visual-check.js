#!/usr/bin/env node
'use strict';

const fs = require('fs');
const http = require('http');
const path = require('path');
const { createWxRuntime } = require('./lib/wx-runtime');
const { renderPageToHtml, parseWxmlToAst } = require('./lib/wxml-renderer');
const { withBrowser, openVisualPage } = require('./lib/browser');
const { writeJsonReport } = require('./lib/assert');

const DEFAULT_OUT_DIR = path.resolve(__dirname, 'screenshots');
const DEFAULT_REPORT_PATH = path.resolve(__dirname, 'reports', 'visual-report.json');

// Chromium kRestrictedPorts (net/base/port_util.cc)
const CHROMIUM_UNSAFE_PORTS = new Set([
  1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79,
  87, 95, 101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135, 137,
  139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531, 532, 540,
  548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720, 1723, 2049,
  3659, 4045, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6697, 10080,
]);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.mp4': 'video/mp4',
  '.woff2': 'font/woff2',
};

function parseCliArgs(argv) {
  const args = {
    target: path.resolve(__dirname, '..', '..', 'miniprogram'),
    out: DEFAULT_OUT_DIR,
    report: DEFAULT_REPORT_PATH,
    browser: 'auto',
    quiet: false,
  };
  for (const raw of argv) {
    if (raw.startsWith('--target=')) {
      const val = raw.slice('--target='.length).trim();
      args.target = path.isAbsolute(val) ? val : path.resolve(process.cwd(), val);
    } else if (raw.startsWith('--out=')) {
      const val = raw.slice('--out='.length).trim();
      args.out = path.isAbsolute(val) ? val : path.resolve(process.cwd(), val);
    } else if (raw.startsWith('--report=')) {
      const val = raw.slice('--report='.length).trim();
      args.report = path.isAbsolute(val) ? val : path.resolve(process.cwd(), val);
    } else if (raw.startsWith('--browser=')) {
      args.browser = raw.slice('--browser='.length).trim() || 'auto';
    } else if (raw === '--quiet') {
      args.quiet = true;
    }
  }
  return args;
}

function startVisualServer(targetDir, { unsafePorts = CHROMIUM_UNSAFE_PORTS } = {}) {
  const htmlPages = new Map();
  const requestHandler = (req, res) => {
    const reqUrl = (req.url || '/').split('?')[0];
    if (reqUrl.startsWith('/__render__/')) {
      const key = reqUrl.slice('/__render__/'.length);
      if (htmlPages.has(key)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(htmlPages.get(key));
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Rendered page not found');
      return;
    }
    if (reqUrl.startsWith('/__mp_assets__/')) {
      const rel = decodeURIComponent(reqUrl.slice('/__mp_assets__/'.length));
      const abs = path.resolve(targetDir, rel);
      const checkRel = path.relative(targetDir, abs);
      if (!checkRel.startsWith('..') && !path.isAbsolute(checkRel) && fs.existsSync(abs) && fs.statSync(abs).isFile()) {
        const ext = path.extname(abs).toLowerCase();
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        fs.createReadStream(abs).pipe(res);
        return;
      }
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Asset not found');
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  };

  const MAX_PORT_ATTEMPTS = 24;
  const rejectedServers = [];
  const closeRejected = () =>
    Promise.all(rejectedServers.map((s) => new Promise((r) => s.close(() => r()))));

  const tryBind = (attempt) =>
    new Promise((resolve, reject) => {
      const candidate = http.createServer(requestHandler);
      candidate.on('error', async (err) => {
        await closeRejected();
        reject(err);
      });
      candidate.listen(0, '127.0.0.1', async () => {
        const addr = candidate.address();
        if (unsafePorts && unsafePorts.has(addr.port) && attempt < MAX_PORT_ATTEMPTS) {
          rejectedServers.push(candidate);
          try {
            const next = await tryBind(attempt + 1);
            resolve(next);
          } catch (err) {
            reject(err);
          }
          return;
        }
        await closeRejected();
        resolve({
          port: addr.port,
          origin: `http://127.0.0.1:${addr.port}`,
          registerHtml(slug, html) {
            const fileName = `${slug}.html`;
            htmlPages.set(fileName, html);
            return `http://127.0.0.1:${addr.port}/__render__/${fileName}`;
          },
          close() {
            return new Promise((r) => candidate.close(() => r()));
          },
        });
      });
    });

  return tryBind(1);
}

function collectRegisteredRoutes(appJson) {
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
      const cleanRoot = String(sub.root).replace(/^\/+|\/+$/g, '');
      for (const sp of sub.pages) {
        routes.push(`${cleanRoot}/${String(sp).replace(/^\/+/, '')}`);
      }
    }
  }
  return routes;
}

function slugifyRoute(route, stateName = 'default') {
  const base = String(route).replace(/[^a-zA-Z0-9_-]+/g, '-').replace(/^-+|-+$/g, '');
  return stateName === 'default' ? base : `${base}--${stateName}`;
}

async function evaluateVisualRubric(page) {
  return page.evaluate(() => {
    function isVisible(el) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const cs = window.getComputedStyle(cur);
        if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) {
          return false;
        }
        cur = cur.parentElement;
      }
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }

    // 1. Horizontal overflow
    const scrollWidth = document.documentElement.scrollWidth;
    const clientWidth = document.documentElement.clientWidth;
    const overflowPassed = scrollWidth <= clientWidth && scrollWidth <= 390;

    // 2. Broken media
    const brokenImages = [];
    for (const img of Array.from(document.querySelectorAll('img'))) {
      if (!isVisible(img)) continue;
      if (!img.complete || img.naturalWidth === 0) {
        brokenImages.push({ src: img.getAttribute('src') || '', complete: img.complete, naturalWidth: img.naturalWidth });
      }
    }
    const zeroMedia = [];
    for (const m of Array.from(document.querySelectorAll('svg, video, canvas'))) {
      if (!isVisible(m)) continue;
      const r = m.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) {
        zeroMedia.push({ tag: m.tagName.toLowerCase(), width: r.width, height: r.height });
      }
    }

    // 3. Masonry geometry
    let masonryInfo = { detected: false, passed: true, failures: [] };
    const cardSelectors = '.wx-comp--cc-feed-card, .cc-feed-card, .feed-card, [data-feed-card]';
    let cols = Array.from(
      document.querySelectorAll('[data-masonry-col], .masonry-col, .waterfall-col, .cc-masonry-col')
    ).filter(isVisible);
    if (cols.length === 0) {
      const containers = Array.from(
        document.querySelectorAll('.masonry-grid, .waterfall-grid, .feed-masonry, [data-masonry-grid], .cc-masonry-grid')
      );
      for (const c of containers) {
        if (!isVisible(c)) continue;
        const kids = Array.from(c.children).filter(isVisible);
        if (kids.length === 2) {
          cols = kids;
          break;
        }
      }
    }
    if (cols.length === 0) {
      // Structural heuristic: visible flex container with 2 visible column children holding feed cards
      for (const el of Array.from(document.querySelectorAll('div, section, main'))) {
        if (!isVisible(el)) continue;
        const cs = window.getComputedStyle(el);
        if (cs.display !== 'flex' && cs.display !== 'inline-flex') continue;
        const kids = Array.from(el.children).filter(isVisible);
        if (kids.length === 2 && kids.some((k) => k.querySelector(cardSelectors))) {
          cols = kids;
          break;
        }
      }
    }
    if (cols.length > 0) {
      masonryInfo.detected = true;
      if (cols.length !== 2) {
        masonryInfo.passed = false;
        masonryInfo.failures.push(`Expected 2 masonry columns, found ${cols.length}`);
      } else {
        const sortedCols = [...cols].sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left);
        const rL = sortedCols[0].getBoundingClientRect();
        const rR = sortedCols[1].getBoundingClientRect();
        const colGap = Math.round((rR.left - rL.right) * 100) / 100;
        const leftPad = Math.round(rL.left * 100) / 100;
        const rightPad = Math.round((390 - rR.right) * 100) / 100;
        const leftW = Math.round(rL.width * 100) / 100;
        const rightW = Math.round(rR.width * 100) / 100;

        masonryInfo.metrics = { leftW, rightW, colGap, leftPad, rightPad };

        if (leftW < 172 || leftW > 190 || rightW < 172 || rightW > 190) {
          masonryInfo.passed = false;
          masonryInfo.failures.push(`Masonry colWidth out of [172, 190]px: left=${leftW}, right=${rightW}`);
        }
        if (colGap < 4 || colGap > 12) {
          masonryInfo.passed = false;
          masonryInfo.failures.push(`Masonry colGap out of [4, 12]px: gap=${colGap}`);
        }
        if (leftPad < 7 || leftPad > 15 || rightPad < 7 || rightPad > 15) {
          masonryInfo.passed = false;
          masonryInfo.failures.push(`Masonry pagePadding out of [7, 15]px: left=${leftPad}, right=${rightPad}`);
        }
      }
    }

    // 4. Card restraint
    const rawCards = Array.from(document.querySelectorAll(cardSelectors)).filter((el) => {
      if (!isVisible(el)) return false;
      // Avoid double counting nested inner .cc-feed-card / .feed-card inside .wx-comp--cc-feed-card
      return !el.parentElement || !el.parentElement.closest(cardSelectors);
    });
    const cardCheck = {
      detected: rawCards.length > 0,
      count: rawCards.length,
      passed: true,
      failures: [],
    };

    function isAvatarImage(img) {
      const r = img.getBoundingClientRect();
      return (
        img.classList.contains('avatar') ||
        img.classList.contains('author-avatar') ||
        img.classList.contains('cc-card-avatar') ||
        (r.width <= 28 && r.height <= 28)
      );
    }

    function isForbiddenYellowBadge(txt, bg) {
      if (/新帖/.test(txt)) return true;
      const isTranscodePill = /转码/.test(txt) && /^rgba\(\s*254\s*,\s*243\s*,\s*199\s*,/.test(bg);
      if (bg === 'rgb(254, 243, 199)') return true;
      if (/^rgba\(\s*254\s*,\s*243\s*,\s*199\s*,/.test(bg) && !isTranscodePill) return true;
      return false;
    }

    for (let idx = 0; idx < rawCards.length; idx += 1) {
      const card = rawCards[idx];
      const editorialEl =
        card.matches('.editorial-card, .cc-editorial-cover, [data-media-type="text"], [data-editorial="true"]')
          ? card
          : card.querySelector('.editorial-card, .cc-editorial-cover, [data-media-type="text"], [data-editorial="true"]');

      let coverWrap = card.querySelector('.card-cover, .cc-card-cover, .cover-wrap, .media-wrap, [data-card-cover]');
      if (!editorialEl && !coverWrap) {
        const mediaEl = Array.from(card.querySelectorAll('img, video')).find((m) => {
          if (!isVisible(m)) return false;
          if (m.tagName === 'IMG' && isAvatarImage(m)) return false;
          return true;
        });
        if (mediaEl) {
          let candidate = mediaEl.parentElement;
          while (candidate && candidate !== card) {
            if (!candidate.matches('.cc-card-footer, .card-footer, [data-card-footer]') && !candidate.querySelector('.cc-card-footer, .card-footer')) {
              coverWrap = candidate;
              break;
            }
            candidate = candidate.parentElement;
          }
        }
      }

      if (editorialEl) {
        const editorialImgs = Array.from(editorialEl.querySelectorAll('img')).filter((img) => {
          if (!isVisible(img)) return false;
          return !isAvatarImage(img);
        });
        if (editorialImgs.length > 0) {
          cardCheck.passed = false;
          cardCheck.failures.push(`Card[${idx}] editorial text card must have 0 cover images, found ${editorialImgs.length}`);
        }
        if (!(editorialEl.textContent || '').trim()) {
          cardCheck.passed = false;
          cardCheck.failures.push(`Card[${idx}] editorial text card has empty text`);
        }
      }

      if (coverWrap && isVisible(coverWrap)) {
        const absOverlays = Array.from(coverWrap.querySelectorAll('*')).filter((el) => {
          if (!isVisible(el)) return false;
          if (el.tagName === 'IMG' || el.tagName === 'VIDEO') return false;
          if (el.matches('.cc-card-skel, [class*="skel"]') && !(el.textContent || '').trim()) {
            return false;
          }
          const cs = window.getComputedStyle(el);
          return cs.position === 'absolute';
        });
        // Filter out nested children inside a single overlay pill
        const topOverlays = absOverlays.filter(
          (el) => !absOverlays.some((other) => other !== el && other.contains(el))
        );

        if (topOverlays.length > 2) {
          cardCheck.passed = false;
          cardCheck.failures.push(`Card[${idx}] cover has ${topOverlays.length} overlays (max 2 allowed)`);
        }
        for (const ov of topOverlays) {
          const txt = (ov.textContent || '').trim();
          const bg = window.getComputedStyle(ov).backgroundColor;
          if (isForbiddenYellowBadge(txt, bg)) {
            cardCheck.passed = false;
            cardCheck.failures.push(`Card[${idx}] forbidden yellow/new-post cover badge detected ("${txt}", bg=${bg})`);
          }
        }
      }

      // Also guard against forbidden yellow #FEF3C7 / ★ 新帖 badges anywhere inside card header/cover
      for (const badge of Array.from(
        card.querySelectorAll(
          '.badge-new, .media-badge-tr, .cc-cover-pill-tr, .cc-cover-pill-bl, .cc-cover-pill-tl, [data-cover-badge]'
        )
      )) {
        if (!isVisible(badge)) continue;
        const txt = (badge.textContent || '').trim();
        const bg = window.getComputedStyle(badge).backgroundColor;
        if (isForbiddenYellowBadge(txt, bg)) {
          cardCheck.passed = false;
          cardCheck.failures.push(`Card[${idx}] forbidden yellow/new-post badge detected ("${txt}", bg=${bg})`);
        }
      }

      // 2-line title clamp check
      let titleEl = card.querySelector(
        '.card-title, .cc-card-title, .card-excerpt, .cc-card-excerpt, .card-text, [data-card-title]'
      );
      if (!editorialEl && !titleEl) {
        titleEl = Array.from(card.querySelectorAll('.wx-view, .wx-text, div, p, span')).find((el) => {
          if (!isVisible(el)) return false;
          if (coverWrap && (coverWrap === el || coverWrap.contains(el))) return false;
          if (el.closest('.cc-card-footer, .card-footer, [data-card-footer]')) return false;
          if (el.querySelector('.cc-card-footer, .card-footer, .cc-card-cover, .card-cover')) return false;
          const t = (el.textContent || '').trim();
          return t.length >= 4 && !/^#\S+$/.test(t);
        }) || null;
      }
      if (titleEl && isVisible(titleEl) && !editorialEl) {
        const cs = window.getComputedStyle(titleEl);
        const lineClamp = cs.webkitLineClamp || cs.getPropertyValue('-webkit-line-clamp');
        const fontSize = parseFloat(cs.fontSize) || 14;
        const lineHeight = parseFloat(cs.lineHeight) || fontSize * 1.45;
        const rect = titleEl.getBoundingClientRect();
        const clampedByCss = lineClamp === '2';
        const clampedByHeight = cs.overflow === 'hidden' && rect.height <= lineHeight * 2.35;
        if (!clampedByCss && !clampedByHeight) {
          cardCheck.passed = false;
          cardCheck.failures.push(
            `Card[${idx}] title lacks 2-line clamp (-webkit-line-clamp="${lineClamp}", height=${Math.round(rect.height)}px, lineHeight=${Math.round(lineHeight)}px)`
          );
        }
      }
    }

    // 5. Touch target floor (>= 43.5px)
    const touchSelectors = [
      'button.btn-primary',
      '.primary-btn',
      '.publish-btn',
      '[data-touch-target="primary"]',
      'button.wx-button:not([data-size="mini"]):not(.micro-btn)',
      '.star-btn',
      '[data-star]',
      '[role="radio"]',
      '.wx-tabbar [role="tab"]',
      '.tab-item',
      '.sheet-btn',
      '.bottom-sheet button',
      '.cc-sheet button',
      '.wx-comp--cc-filter-sheet [data-wx-tap]',
      '.wx-comp--cc-rate-sheet [data-wx-tap]',
      '.wx-comp--cc-ai-sheet [data-wx-tap]',
      '.cc-tabbar-item',
      '.cc-tabbar-compose',
    ].join(', ');

    const seenTargets = new Set();
    const smallTargets = [];
    let checkedTargets = 0;

    for (const el of Array.from(document.querySelectorAll(touchSelectors))) {
      if (seenTargets.has(el)) continue;
      seenTargets.add(el);
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      checkedTargets += 1;
      const isSquareControl = el.matches('.star-btn, [data-star], [role="radio"]');
      const tooShort = r.height < 43.5;
      const tooNarrow = isSquareControl && r.width < 43.5;
      if (tooShort || tooNarrow) {
        smallTargets.push({
          tag: el.tagName.toLowerCase(),
          className: el.className,
          text: (el.textContent || '').trim().slice(0, 24),
          width: Math.round(r.width * 100) / 100,
          height: Math.round(r.height * 100) / 100,
        });
      }
    }

    // 6. Custom 5-item symmetric bottom tabbar (when present)
    let customTabBarInfo = { detected: false, passed: true, failures: [] };
    const ccTabbar = document.querySelector('.wx-comp--custom-tab-bar .cc-tabbar');
    if (ccTabbar && isVisible(ccTabbar)) {
      customTabBarInfo.detected = true;
      const slots = Array.from(ccTabbar.children).filter(isVisible);
      const slotMetrics = slots.map((el) => {
        const r = el.getBoundingClientRect();
        const lbl = el.querySelector('.cc-tabbar-label');
        const btn = el.querySelector('.cc-tabbar-plus-btn');
        const label = btn ? (btn.textContent || '+').trim() : ((lbl ? lbl.textContent : el.textContent) || '').trim();
        return {
          label,
          width: Math.round(r.width * 100) / 100,
          height: Math.round(r.height * 100) / 100,
          centerX: Math.round(((r.left + r.right) / 2) * 100) / 100,
          isCompose: Boolean(btn || el.classList.contains('cc-tabbar-compose')),
        };
      });
      const labels = slotMetrics.map((s) => s.label);
      const plusBtn = ccTabbar.querySelector('.cc-tabbar-plus-btn');
      const plusRect = plusBtn ? plusBtn.getBoundingClientRect() : null;

      customTabBarInfo.metrics = {
        slotCount: slots.length,
        labels,
        slotMetrics,
        plusBtnWidth: plusRect ? Math.round(plusRect.width * 100) / 100 : null,
        plusBtnCenterX: plusRect ? Math.round(((plusRect.left + plusRect.right) / 2) * 100) / 100 : null,
      };

      if (slots.length !== 5) {
        customTabBarInfo.passed = false;
        customTabBarInfo.failures.push(`Expected 5 custom-tab-bar slots, found ${slots.length}`);
      }
      if (JSON.stringify(labels) !== JSON.stringify(['发现', '消息', '+', '我的', '个人'])) {
        customTabBarInfo.passed = false;
        customTabBarInfo.failures.push(`Unexpected custom-tab-bar order: ${JSON.stringify(labels)}`);
      }
      if (slots.length === 5) {
        const widths = slotMetrics.map((s) => s.width);
        const maxDiff = Math.max(...widths) - Math.min(...widths);
        if (maxDiff > 4) {
          customTabBarInfo.passed = false;
          customTabBarInfo.failures.push(`Tabbar slot widths uneven: ${JSON.stringify(widths)}`);
        }
        const centerSlot = slotMetrics[2];
        if (Math.abs(centerSlot.centerX - 195) > 4) {
          customTabBarInfo.passed = false;
          customTabBarInfo.failures.push(`Center '+' slot off-center: centerX=${centerSlot.centerX}`);
        }
      }
      if (plusRect) {
        if (plusRect.width > 60) {
          customTabBarInfo.passed = false;
          customTabBarInfo.failures.push(`Center '+' button stretched: width=${Math.round(plusRect.width)}px (expected <= 60px)`);
        }
        const plusCenter = (plusRect.left + plusRect.right) / 2;
        if (Math.abs(plusCenter - 195) > 4) {
          customTabBarInfo.passed = false;
          customTabBarInfo.failures.push(`Center '+' button off-center: centerX=${Math.round(plusCenter)}px`);
        }
      }
    }

    // 7. Standalone "共 X 条 · 管理动态状态与申诉记录" summary & small-text wrapping audit
    let mineSummaryInfo = { detected: false, passed: true, failures: [] };
    const mineSummaryEl = document.querySelector('.cc-mine-summary, .cc-mine-summary-txt');
    if (mineSummaryEl && isVisible(mineSummaryEl)) {
      mineSummaryInfo.detected = true;
      const r = mineSummaryEl.getBoundingClientRect();
      const txt = (mineSummaryEl.textContent || '').trim();
      mineSummaryInfo.metrics = {
        text: txt,
        width: Math.round(r.width * 100) / 100,
        height: Math.round(r.height * 100) / 100,
        right: Math.round(r.right * 100) / 100,
      };
      if (r.height > 34) {
        mineSummaryInfo.passed = false;
        mineSummaryInfo.failures.push(`Mine summary bar wrapped/too tall: height=${Math.round(r.height)}px`);
      }
      if (r.right > 390) {
        mineSummaryInfo.passed = false;
        mineSummaryInfo.failures.push(`Mine summary bar overflows 390px: right=${Math.round(r.right)}px`);
      }
    }

    const wrappedBadges = [];
    for (const el of Array.from(document.querySelectorAll('.cc-pill, .cc-readonly-badge, .cc-classmate-badge, .cc-ai-chip'))) {
      if (!isVisible(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.height > 36) {
        wrappedBadges.push({
          className: el.className,
          text: (el.textContent || '').trim().slice(0, 24),
          height: Math.round(r.height * 100) / 100,
        });
      }
    }

    // 8. Dark mode root surface check (when .is-dark is active on body)
    const isDarkActive = document.body.classList.contains('is-dark');
    const bodyBg = window.getComputedStyle(document.body).backgroundColor;
    const darkModePassed = !isDarkActive || bodyBg === 'rgb(0, 0, 0)';

    return {
      overflow: {
        passed: overflowPassed,
        scrollWidth,
        clientWidth,
      },
      media: {
        passed: brokenImages.length === 0 && zeroMedia.length === 0,
        brokenImages,
        zeroMedia,
      },
      masonry: masonryInfo,
      cards: cardCheck,
      touchTargets: {
        passed: smallTargets.length === 0,
        checkedCount: checkedTargets,
        smallTargets,
      },
      customTabBar: customTabBarInfo,
      mineSummary: mineSummaryInfo,
      wrappedBadges: {
        passed: wrappedBadges.length === 0,
        items: wrappedBadges,
      },
      darkMode: {
        active: isDarkActive,
        passed: darkModePassed,
        bodyBg,
      },
    };
  });
}

function buildDefaultQueryForRoute(route, discoveredPostId, discoveredUserId) {
  const lower = route.toLowerCase();
  if (lower.includes('detail')) {
    return { id: discoveredPostId || 'p1', postId: discoveredPostId || 'p1' };
  }
  if (lower.includes('classmate')) {
    return { id: discoveredUserId || 'u1', authorId: discoveredUserId || 'u1', userId: discoveredUserId || 'u1' };
  }
  if (lower.includes('chat')) {
    return { peerId: 'u2' };
  }
  return {};
}

function extractSeededIdsFromPageData(data) {
  let postId = null;
  let userId = null;
  const arrays = [data && data.leftList, data && data.rightList, data && data.list, data && data.posts];
  for (const arr of arrays) {
    if (Array.isArray(arr) && arr.length > 0 && arr[0]) {
      postId = postId || arr[0].id || arr[0].postId || null;
      userId = userId || arr[0].authorId || (arr[0].author && arr[0].author.id) || null;
    }
  }
  return { postId, userId };
}

async function seedMockSession(rt, targetDir, studentNo, password) {
  const apiPath = path.join(targetDir, 'services', 'api.js');
  if (!fs.existsSync(apiPath)) return false;

  const envPath = path.join(targetDir, 'config', 'env.js');
  if (fs.existsSync(envPath)) {
    try {
      const env = rt.loadModule('config/env');
      if (env && typeof env.isMockMode === 'function' && !env.isMockMode() && typeof env.setUseMock === 'function') {
        env.setUseMock(true);
      }
    } catch {
      // Ignore env override errors
    }
  }

  const api = rt.loadModule('services/api');
  if (api && typeof api.login === 'function') {
    await api.login({ studentNo, password });
    if (rt.app && typeof rt.app.bootstrapSession === 'function') {
      rt.app.bootstrapSession();
    }
    return true;
  }
  return false;
}

function collectComponentIdsFromWxml(wxmlPath, usingComponents) {
  if (!wxmlPath || !fs.existsSync(wxmlPath)) return [];
  const wxmlText = fs.readFileSync(wxmlPath, 'utf8').replace(/^\uFEFF/, '');
  const ast = parseWxmlToAst(wxmlText);
  const found = [];
  const seen = new Set();

  function walk(nodes) {
    for (const node of nodes || []) {
      if (node.type !== 'element') continue;
      const attrs = node.attrs || {};
      if (usingComponents[node.tag] && typeof attrs.id === 'string' && attrs.id.trim()) {
        const id = attrs.id.trim();
        const hasBoundVisible = typeof attrs.visible === 'string' && attrs.visible.includes('{{');
        if (!hasBoundVisible && !seen.has(id)) {
          seen.add(id);
          found.push(id);
        }
      }
      walk(node.children);
    }
  }
  walk(ast.children);
  return found;
}

async function captureRouteStates({
  rt,
  route,
  query,
  resolvedTarget,
  appJson,
  server,
  renderTargets,
}) {
  const ctrl = rt.mountPage(route, query);
  try {
    await ctrl.flush();

    const defaultRendered = await renderPageToHtml({
      miniprogramDir: resolvedTarget,
      runtime: rt,
      route,
      query,
      pageController: ctrl,
      includeTabBar: true,
      assetBaseUrl: `${server.origin}/__mp_assets__`,
    });
    renderTargets.push({
      route,
      state: 'default',
      slug: slugifyRoute(route, 'default'),
      url: server.registerHtml(slugifyRoute(route, 'default'), defaultRendered.html),
      warnings: defaultRendered.warnings || [],
    });

    const knownFlags = [
      'showFilterSheet',
      'showRateSheet',
      'showAiSheet',
      'showPwdSheet',
      'showAppealSheet',
      'showDeleteModal',
      'mustChangePwd',
    ];
    const dynamicFlags = Object.keys(ctrl.data || {}).filter((k) =>
      /^show[A-Z].*(Sheet|Modal|Drawer|Dialog)$/.test(k)
    );
    const sheetFlags = Array.from(new Set([...knownFlags, ...dynamicFlags]));

    for (const flag of sheetFlags) {
      if (typeof ctrl.data[flag] === 'boolean' && ctrl.data[flag] === false) {
        ctrl.setData({ [flag]: true });
        const subRendered = await renderPageToHtml({
          miniprogramDir: resolvedTarget,
          runtime: rt,
          route,
          query,
          pageController: ctrl,
          includeTabBar: true,
          assetBaseUrl: `${server.origin}/__mp_assets__`,
        });
        const slug = slugifyRoute(route, flag);
        renderTargets.push({
          route,
          state: flag,
          slug,
          url: server.registerHtml(slug, subRendered.html),
          warnings: subRendered.warnings || [],
        });
        ctrl.setData({ [flag]: false });
      }
    }

    // Nested { visible: false } sheet objects (e.g., rateSheet on pages/classmate/index)
    for (const [key, val] of Object.entries(ctrl.data || {})) {
      if (val && typeof val === 'object' && !Array.isArray(val) && typeof val.visible === 'boolean' && val.visible === false) {
        ctrl.setData({ [`${key}.visible`]: true });
        const subRendered = await renderPageToHtml({
          miniprogramDir: resolvedTarget,
          runtime: rt,
          route,
          query,
          pageController: ctrl,
          includeTabBar: true,
          assetBaseUrl: `${server.origin}/__mp_assets__`,
        });
        const slug = slugifyRoute(route, key);
        renderTargets.push({
          route,
          state: key,
          slug,
          url: server.registerHtml(slug, subRendered.html),
          warnings: subRendered.warnings || [],
        });
        ctrl.setData({ [`${key}.visible`]: false });
      }
    }

    // Imperative selectComponent('#id').open() sheets
    const pageJson = fs.existsSync(ctrl.files.jsonPath)
      ? JSON.parse(fs.readFileSync(ctrl.files.jsonPath, 'utf8').replace(/^\uFEFF/, ''))
      : {};
    const usingComponents = {
      ...(appJson.usingComponents || {}),
      ...(pageJson.usingComponents || {}),
    };
    const compIds = collectComponentIdsFromWxml(ctrl.files.wxmlPath, usingComponents);
    for (const compId of compIds) {
      const compInst = ctrl.instance.selectComponent(`#${compId}`);
      if (compInst && typeof compInst.open === 'function' && compInst.data && compInst.data.visible === false) {
        await compInst.open();
        await ctrl.flush();
        const overrideData = { ...compInst.data };
        const subRendered = await renderPageToHtml({
          miniprogramDir: resolvedTarget,
          runtime: rt,
          route,
          query,
          pageController: ctrl,
          includeTabBar: true,
          assetBaseUrl: `${server.origin}/__mp_assets__`,
          componentOverrides: { [compId]: overrideData },
        });
        const slug = slugifyRoute(route, compId);
        renderTargets.push({
          route,
          state: compId,
          slug,
          url: server.registerHtml(slug, subRendered.html),
          warnings: subRendered.warnings || [],
        });
        if (typeof compInst.close === 'function') {
          await compInst.close();
        } else if (typeof compInst.setData === 'function') {
          compInst.setData({ visible: false });
        }
      }
    }

    return ctrl;
  } catch (err) {
    try {
      ctrl.unload();
    } catch {
      // ignore
    }
    throw err;
  }
}

async function runVisualCheck({
  targetDir,
  outDir = DEFAULT_OUT_DIR,
  reportPath = DEFAULT_REPORT_PATH,
  browserMode = 'auto',
  quiet = false,
} = {}) {
  const resolvedTarget = path.resolve(targetDir);
  const resolvedOut = path.resolve(outDir);
  const appJsonPath = path.join(resolvedTarget, 'app.json');

  const failAndReport = (message) => {
    process.stderr.write(`[visual-check] ${message}\n`);
    const report = {
      runId: new Date().toISOString(),
      targetDir: resolvedTarget,
      browser: null,
      summary: { totalPages: 0, passed: 0, failed: 1 },
      pages: [],
      error: message,
    };
    if (reportPath) {
      writeJsonReport(report, reportPath);
    }
    return { exitCode: 1, report };
  };

  if (!fs.existsSync(resolvedTarget) || !fs.statSync(resolvedTarget).isDirectory()) {
    return failAndReport(`Target directory does not exist: ${resolvedTarget}`);
  }
  if (!fs.existsSync(appJsonPath)) {
    return failAndReport(`Missing app.json in target directory: ${appJsonPath}`);
  }

  let appJson;
  try {
    appJson = JSON.parse(fs.readFileSync(appJsonPath, 'utf8').replace(/^\uFEFF/, ''));
  } catch (err) {
    return failAndReport(`Failed to parse app.json: ${err.message}`);
  }

  const routes = collectRegisteredRoutes(appJson);
  if (routes.length === 0) {
    return failAndReport('No pages registered in app.json');
  }

  fs.mkdirSync(resolvedOut, { recursive: true });
  const server = await startVisualServer(resolvedTarget);
  const pageReports = [];
  let browserMeta = null;

  try {
    const renderTargets = [];
    const loginRoutes = routes.filter((r) => /login/i.test(r));
    const appRoutes = routes.filter((r) => !/login/i.test(r));
    const hasApi = fs.existsSync(path.join(resolvedTarget, 'services', 'api.js'));

    // 1. Login routes rendered in unauthenticated runtime (+ forcePwd sub-state)
    if (loginRoutes.length > 0) {
      const loginRuntime = createWxRuntime({ miniprogramDir: resolvedTarget });
      try {
        for (const route of loginRoutes) {
          try {
            const ctrl = await captureRouteStates({
              rt: loginRuntime,
              route,
              query: {},
              resolvedTarget,
              appJson,
              server,
              renderTargets,
            });
            const canFallbackForcePwd =
              !hasApi &&
              ctrl.data &&
              ctrl.data.mode === 'login' &&
              fs.existsSync(ctrl.files.wxmlPath) &&
              fs.readFileSync(ctrl.files.wxmlPath, 'utf8').includes('forcePwd');
            ctrl.unload();

            if (hasApi) {
              const fpRuntime = createWxRuntime({ miniprogramDir: resolvedTarget });
              try {
                await seedMockSession(fpRuntime, resolvedTarget, '20240804', '123456');
                const fpCtrl = fpRuntime.mountPage(route, { mode: 'forcePwd' });
                await fpCtrl.flush();
                const fpRendered = await renderPageToHtml({
                  miniprogramDir: resolvedTarget,
                  runtime: fpRuntime,
                  route,
                  query: { mode: 'forcePwd' },
                  pageController: fpCtrl,
                  includeTabBar: true,
                  assetBaseUrl: `${server.origin}/__mp_assets__`,
                });
                const fpSlug = slugifyRoute(route, 'forcePwd');
                renderTargets.push({
                  route,
                  state: 'forcePwd',
                  slug: fpSlug,
                  url: server.registerHtml(fpSlug, fpRendered.html),
                  warnings: fpRendered.warnings || [],
                });
                fpCtrl.unload();
              } finally {
                fpRuntime.destroy();
              }
            } else if (canFallbackForcePwd) {
              const fpCtrl = loginRuntime.mountPage(route, {});
              await fpCtrl.flush();
              fpCtrl.setData({ mode: 'forcePwd' });
              const fpRendered = await renderPageToHtml({
                miniprogramDir: resolvedTarget,
                runtime: loginRuntime,
                route,
                query: {},
                pageController: fpCtrl,
                includeTabBar: true,
                assetBaseUrl: `${server.origin}/__mp_assets__`,
              });
              const fpSlug = slugifyRoute(route, 'forcePwd');
              renderTargets.push({
                route,
                state: 'forcePwd',
                slug: fpSlug,
                url: server.registerHtml(fpSlug, fpRendered.html),
                warnings: fpRendered.warnings || [],
              });
              fpCtrl.unload();
            }
          } catch (err) {
            pageReports.push({
              route,
              state: 'default',
              passed: false,
              checks: null,
              logs: null,
              failures: [`mount/render error: ${err && err.message ? err.message : String(err)}`],
              screenshotPath: null,
            });
          }
        }
      } finally {
        loginRuntime.destroy();
      }
    }

    // 2. Authenticated app routes rendered with seeded student session (when services/api.js exists)
    if (appRoutes.length > 0) {
      const authRuntime = createWxRuntime({ miniprogramDir: resolvedTarget });
      try {
        if (hasApi) {
          await seedMockSession(authRuntime, resolvedTarget, '20240801', '123456');
        }

        let discoveredPostId = null;
        let discoveredUserId = null;
        const feedRoute = appRoutes.find((r) => r.toLowerCase().includes('feed')) || appRoutes[0];
        if (feedRoute) {
          try {
            const probeCtrl = authRuntime.mountPage(feedRoute, {});
            await probeCtrl.flush();
            const ids = extractSeededIdsFromPageData(probeCtrl.data);
            discoveredPostId = ids.postId;
            discoveredUserId = ids.userId;
            probeCtrl.unload();
          } catch {
            // Ignore pre-scan errors; actual route pass will report clearly
          }
        }

        for (const route of appRoutes) {
          const query = buildDefaultQueryForRoute(route, discoveredPostId, discoveredUserId);
          try {
            const ctrl = await captureRouteStates({
              rt: authRuntime,
              route,
              query,
              resolvedTarget,
              appJson,
              server,
              renderTargets,
            });
            // Capture dark mode state on key app routes
            const darkRoutes = ['feed', 'messages', 'my-content', 'profile', 'detail', 'chat'];
            if (darkRoutes.some((k) => route.toLowerCase().includes(k))) {
              const prevDark = ctrl.data && ctrl.data.isDark;
              ctrl.setData({ isDark: true });
              const darkRendered = await renderPageToHtml({
                miniprogramDir: resolvedTarget,
                runtime: authRuntime,
                route,
                query,
                pageController: ctrl,
                includeTabBar: true,
                assetBaseUrl: `${server.origin}/__mp_assets__`,
              });
              const darkSlug = slugifyRoute(route, 'dark');
              renderTargets.push({
                route,
                state: 'dark',
                slug: darkSlug,
                url: server.registerHtml(darkSlug, darkRendered.html),
                warnings: darkRendered.warnings || [],
              });
              ctrl.setData({ isDark: Boolean(prevDark) });
            }
            ctrl.unload();
          } catch (err) {
            pageReports.push({
              route,
              state: 'default',
              passed: false,
              checks: null,
              logs: null,
              failures: [`mount/render error: ${err && err.message ? err.message : String(err)}`],
              screenshotPath: null,
            });
          }
        }
      } finally {
        authRuntime.destroy();
      }
    }

    if (renderTargets.length > 0) {
      await withBrowser(
        async (browser, meta) => {
          browserMeta = meta;
          for (const item of renderTargets) {
            const vp = await openVisualPage(browser);
            try {
              await vp.page.goto(item.url, { waitUntil: 'load' });
              await vp.page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()));
              const rubric = await evaluateVisualRubric(vp.page);
              const logs = vp.getLogs();

              const failures = [];
              const wxsWarnings = (item.warnings || []).filter((w) => w.startsWith('WXS '));
              if (wxsWarnings.length > 0) {
                failures.push(...wxsWarnings);
              }
              if (logs.consoleErrors.length > 0) {
                failures.push(`consoleErrors: ${logs.consoleErrors.join(' | ')}`);
              }
              if (logs.pageErrors.length > 0) {
                failures.push(`pageErrors: ${logs.pageErrors.join(' | ')}`);
              }
              if (logs.requestFailed.length > 0) {
                failures.push(`requestFailed: ${JSON.stringify(logs.requestFailed)}`);
              }
              if (logs.badResponses.length > 0) {
                failures.push(`badResponses: ${JSON.stringify(logs.badResponses)}`);
              }
              if (!rubric.overflow.passed) {
                failures.push(
                  `horizontalOverflow: scrollWidth=${rubric.overflow.scrollWidth} > clientWidth=${rubric.overflow.clientWidth}`
                );
              }
              if (!rubric.media.passed) {
                if (rubric.media.brokenImages.length > 0) {
                  failures.push(`brokenImages: ${JSON.stringify(rubric.media.brokenImages)}`);
                }
                if (rubric.media.zeroMedia.length > 0) {
                  failures.push(`zeroMedia: ${JSON.stringify(rubric.media.zeroMedia)}`);
                }
              }
              if (!rubric.masonry.passed) {
                failures.push(...rubric.masonry.failures);
              }
              if (!rubric.cards.passed) {
                failures.push(...rubric.cards.failures);
              }
              if (!rubric.touchTargets.passed) {
                failures.push(`smallTouchTargets (<43.5px): ${JSON.stringify(rubric.touchTargets.smallTargets)}`);
              }
              if (rubric.customTabBar && !rubric.customTabBar.passed) {
                failures.push(...rubric.customTabBar.failures);
              }
              if (rubric.mineSummary && !rubric.mineSummary.passed) {
                failures.push(...rubric.mineSummary.failures);
              }
              if (rubric.wrappedBadges && !rubric.wrappedBadges.passed) {
                failures.push(`wrappedBadges: ${JSON.stringify(rubric.wrappedBadges.items)}`);
              }
              if (rubric.darkMode && !rubric.darkMode.passed) {
                failures.push(`darkMode background mismatch: ${rubric.darkMode.bodyBg}`);
              }

              const screenshotPath = path.join(resolvedOut, `${item.slug}.png`);
              await vp.captureScreenshot(screenshotPath, { fullPage: false });

              pageReports.push({
                route: item.route,
                state: item.state,
                passed: failures.length === 0,
                checks: rubric,
                logs,
                failures,
                screenshotPath,
              });
            } finally {
              await vp.close();
            }
          }
        },
        {
          browserMode,
          launchOptions: {
            args: [`--explicitly-allowed-ports=${server.port}`],
          },
        }
      );
    }
  } finally {
    await server.close();
  }

  const passedCount = pageReports.filter((p) => p.passed).length;
  const failedCount = pageReports.length - passedCount;
  const report = {
    runId: new Date().toISOString(),
    targetDir: resolvedTarget,
    browser: browserMeta,
    summary: {
      totalPages: pageReports.length,
      passed: passedCount,
      failed: failedCount,
    },
    pages: pageReports,
  };

  if (reportPath) {
    writeJsonReport(report, reportPath);
  }

  if (!quiet) {
    process.stdout.write(
      `[visual-check] total=${report.summary.totalPages} passed=${passedCount} failed=${failedCount}\n`
    );
    for (const p of pageReports) {
      if (!p.passed) {
        process.stdout.write(`  - FAIL ${p.route} (${p.state}): ${p.failures.join('; ')}\n`);
      }
    }
  }

  return {
    exitCode: failedCount === 0 ? 0 : 1,
    report,
  };
}

if (require.main === module) {
  const args = parseCliArgs(process.argv.slice(2));
  runVisualCheck({
    targetDir: args.target,
    outDir: args.out,
    reportPath: args.report,
    browserMode: args.browser,
    quiet: args.quiet,
  })
    .then(({ exitCode }) => {
      process.exitCode = exitCode;
    })
    .catch((err) => {
      process.stderr.write(`[visual-check] Fatal error: ${err && err.stack ? err.stack : String(err)}\n`);
      process.exitCode = 1;
    });
}

module.exports = {
  runVisualCheck,
  evaluateVisualRubric,
  startVisualServer,
  CHROMIUM_UNSAFE_PORTS,
};
