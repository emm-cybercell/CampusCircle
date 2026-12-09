'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function isLocalUrl(url, httpOrigin) {
  if (!url) return false;
  if (url.startsWith('file://')) return true;
  if (url.startsWith('data:') || url.startsWith('blob:')) return true;
  if (httpOrigin && url.startsWith(httpOrigin)) return true;
  return false;
}

function attachPageAuditor(page, { httpOrigin = null } = {}) {
  const state = {
    consoleErrors: [],
    pageErrors: [],
    localRequestFailed: [],
    localBadResponses: [],
  };

  const onConsole = (msg) => {
    if (msg.type() === 'error') {
      state.consoleErrors.push(msg.text());
    }
  };

  const onPageError = (err) => {
    state.pageErrors.push(err && err.message ? err.message : String(err));
  };

  const onRequestFailed = (req) => {
    const url = req.url();
    if (isLocalUrl(url, httpOrigin)) {
      const failure = req.failure();
      state.localRequestFailed.push({
        url,
        resourceType: req.resourceType(),
        errorText: failure ? failure.errorText : 'unknown',
      });
    }
  };

  const onResponse = (res) => {
    const url = res.url();
    if (res.status() >= 400 && isLocalUrl(url, httpOrigin)) {
      state.localBadResponses.push({
        url,
        status: res.status(),
        statusText: res.statusText(),
      });
    }
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('requestfailed', onRequestFailed);
  page.on('response', onResponse);

  return {
    reset() {
      state.consoleErrors.length = 0;
      state.pageErrors.length = 0;
      state.localRequestFailed.length = 0;
      state.localBadResponses.length = 0;
    },
    getEvents() {
      return {
        consoleErrors: [...state.consoleErrors],
        pageErrors: [...state.pageErrors],
        localRequestFailed: [...state.localRequestFailed],
        localBadResponses: [...state.localBadResponses],
      };
    },
    detach() {
      page.off('console', onConsole);
      page.off('pageerror', onPageError);
      page.off('requestfailed', onRequestFailed);
      page.off('response', onResponse);
    },
  };
}

async function auditPageDom(page, { expectedViewportWidth } = {}) {
  const vpSize = page.viewportSize();
  const expWidth = expectedViewportWidth || (vpSize ? vpSize.width : 1440);

  return page.evaluate((expW) => {
    const viewportW = expW || window.innerWidth;
    const viewportH = window.innerHeight;

    function hasVisibleAncestors(el) {
      let cur = el;
      while (cur && cur.nodeType === 1) {
        const style = window.getComputedStyle(cur);
        if (
          style.display === 'none' ||
          style.visibility === 'hidden' ||
          parseFloat(style.opacity) === 0
        ) {
          return false;
        }
        if (cur !== el) {
          const ov = style.overflow + ' ' + style.overflowX + ' ' + style.overflowY;
          if (/hidden|clip/.test(ov)) {
            const pr = cur.getBoundingClientRect();
            if (pr.width <= 0 || pr.height <= 0) {
              return false;
            }
          }
        }
        cur = cur.parentElement;
      }
      return true;
    }

    function isRendered(el) {
      if (!hasVisibleAncestors(el)) return false;
      const rect = el.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return false;

      let cur = el.parentElement;
      while (cur && cur.nodeType === 1) {
        const style = window.getComputedStyle(cur);
        const ovX = style.overflowX;
        const ovY = style.overflowY;
        if (
          ovX === 'hidden' ||
          ovX === 'clip' ||
          ovY === 'hidden' ||
          ovY === 'clip'
        ) {
          const pr = cur.getBoundingClientRect();
          if (
            rect.right <= pr.left + 0.5 ||
            rect.left >= pr.right - 0.5 ||
            rect.bottom <= pr.top + 0.5 ||
            rect.top >= pr.bottom - 0.5
          ) {
            return false;
          }
        }
        cur = cur.parentElement;
      }
      return true;
    }

    // 1. Broken images: visible images (ancestor chain visible) whose complete is false or naturalWidth === 0
    const brokenImages = [];
    for (const img of Array.from(document.querySelectorAll('img'))) {
      if (!hasVisibleAncestors(img)) continue;
      // Check if clipped out by an ancestor with max-height:0 or similar
      let clippedOut = false;
      let p = img.parentElement;
      while (p && p.nodeType === 1) {
        const ps = window.getComputedStyle(p);
        if (/hidden|clip/.test(ps.overflowY) && p.getBoundingClientRect().height < 1) {
          clippedOut = true;
          break;
        }
        p = p.parentElement;
      }
      if (clippedOut) continue;

      if (!img.complete || img.naturalWidth === 0) {
        brokenImages.push({
          id: img.id || null,
          alt: img.alt || null,
          src: img.getAttribute('src') || '',
          complete: img.complete,
          naturalWidth: img.naturalWidth,
        });
      }
    }

    // 2. Zero-size visible SVG / Canvas / Video elements
    const zeroMedia = [];
    for (const media of Array.from(document.querySelectorAll('svg, canvas, video'))) {
      if (!hasVisibleAncestors(media)) continue;
      // Skip decorative SVGs inside zero-clipped collapsed containers
      let clippedOut = false;
      let p = media.parentElement;
      while (p && p.nodeType === 1) {
        const ps = window.getComputedStyle(p);
        if (/hidden|clip/.test(ps.overflow + ps.overflowY) && p.getBoundingClientRect().height < 1) {
          clippedOut = true;
          break;
        }
        p = p.parentElement;
      }
      if (clippedOut) continue;

      const r = media.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) {
        zeroMedia.push({
          tag: media.tagName.toLowerCase(),
          id: media.id || null,
          width: r.width,
          height: r.height,
        });
      }
    }

    // 3. Mobile-safe horizontal overflow check
    const sw = document.documentElement.scrollWidth;
    const cw = document.documentElement.clientWidth;
    const iw = window.innerWidth;
    const limit = Math.min(cw, viewportW, iw);
    const overflow = {
      scrollWidth: sw,
      clientWidth: cw,
      innerWidth: iw,
      expectedWidth: viewportW,
      limit,
      hasOverflow: sw > limit,
    };

    // 4. Overlapping visible interactive controls scoped to active dialog or document
    const visibleDialogs = Array.from(
      document.querySelectorAll('[role="dialog"], [aria-modal="true"]')
    ).filter((d) => isRendered(d));

    let scopeRoot = document;
    if (visibleDialogs.length > 0) {
      visibleDialogs.sort((a, b) => {
        const za = parseInt(window.getComputedStyle(a).zIndex, 10) || 0;
        const zb = parseInt(window.getComputedStyle(b).zIndex, 10) || 0;
        return za - zb;
      });
      scopeRoot = visibleDialogs[visibleDialogs.length - 1];
    }

    const selector =
      'a, button, input, select, textarea, [role="button"], [role="tab"], [role="radio"], [tabindex]:not([tabindex="-1"])';
    const rawCandidates = Array.from(scopeRoot.querySelectorAll(selector));
    const interactive = [];
    for (const el of rawCandidates) {
      if (!isRendered(el)) continue;
      const r = el.getBoundingClientRect();
      // Skip elements positioned completely off-screen (e.g., offscreen collapsed drawers)
      if (r.right <= 0 || r.left >= viewportW || r.bottom <= 0 || r.top >= viewportH) {
        continue;
      }
      interactive.push({ el, rect: r });
    }

    const overlaps = [];
    for (let i = 0; i < interactive.length; i += 1) {
      for (let j = i + 1; j < interactive.length; j += 1) {
        const A = interactive[i];
        const B = interactive[j];
        if (A.el.contains(B.el) || B.el.contains(A.el)) continue;

        const r1 = A.rect;
        const r2 = B.rect;
        const ow = Math.min(r1.right, r2.right) - Math.max(r1.left, r2.left);
        const oh = Math.min(r1.bottom, r2.bottom) - Math.max(r1.top, r2.top);
        if (ow > 2 && oh > 2) {
          overlaps.push({
            a:
              A.el.getAttribute('aria-label') ||
              (A.el.textContent || '').trim().slice(0, 32) ||
              A.el.id ||
              A.el.tagName,
            b:
              B.el.getAttribute('aria-label') ||
              (B.el.textContent || '').trim().slice(0, 32) ||
              B.el.id ||
              B.el.tagName,
            overlapW: Math.round(ow * 10) / 10,
            overlapH: Math.round(oh * 10) / 10,
          });
        }
      }
    }

    // 5. Advisory metric: small tap targets on mobile viewports (< 24px or < 36px for primary buttons)
    let mobileSmallTapTargetCount = 0;
    if (viewportW <= 480) {
      for (const item of interactive) {
        const tag = item.el.tagName.toLowerCase();
        if (tag === 'input' && item.el.type === 'checkbox') continue;
        if (tag === 'input' && item.el.type === 'radio') continue;
        if (item.rect.width < 24 || item.rect.height < 24) {
          mobileSmallTapTargetCount += 1;
        }
      }
    }

    return {
      brokenImages,
      zeroMedia,
      overflow,
      overlaps,
      mobileSmallTapTargetCount,
      interactiveCount: interactive.length,
    };
  }, expWidth);
}

async function runFullAudit(page, auditor, { expectedViewportWidth } = {}) {
  const events = auditor.getEvents();
  const dom = await auditPageDom(page, { expectedViewportWidth });

  const failures = [];
  if (events.consoleErrors.length > 0) {
    failures.push(`consoleErrors (${events.consoleErrors.length}): ${events.consoleErrors.join(' | ')}`);
  }
  if (events.pageErrors.length > 0) {
    failures.push(`pageErrors (${events.pageErrors.length}): ${events.pageErrors.join(' | ')}`);
  }
  if (events.localRequestFailed.length > 0) {
    failures.push(
      `localRequestFailed (${events.localRequestFailed.length}): ${events.localRequestFailed
        .map((r) => `${r.url} (${r.errorText})`)
        .join(' | ')}`
    );
  }
  if (events.localBadResponses.length > 0) {
    failures.push(
      `localBadResponses (${events.localBadResponses.length}): ${events.localBadResponses
        .map((r) => `${r.url} (${r.status})`)
        .join(' | ')}`
    );
  }
  if (dom.brokenImages.length > 0) {
    failures.push(
      `brokenImages (${dom.brokenImages.length}): ${JSON.stringify(dom.brokenImages)}`
    );
  }
  if (dom.zeroMedia.length > 0) {
    failures.push(
      `zeroMedia (${dom.zeroMedia.length}): ${JSON.stringify(dom.zeroMedia)}`
    );
  }
  if (dom.overflow.hasOverflow) {
    failures.push(
      `horizontalOverflow: scrollWidth=${dom.overflow.scrollWidth} > limit=${dom.overflow.limit} (clientWidth=${dom.overflow.clientWidth}, innerWidth=${dom.overflow.innerWidth}, expected=${dom.overflow.expectedWidth})`
    );
  }
  if (dom.overlaps.length > 0) {
    failures.push(
      `overlappingControls (${dom.overlaps.length}): ${JSON.stringify(dom.overlaps.slice(0, 5))}`
    );
  }

  return {
    passed: failures.length === 0,
    failures,
    events,
    dom,
    summary: {
      consoleErrorCount: events.consoleErrors.length,
      pageErrorCount: events.pageErrors.length,
      localRequestFailCount: events.localRequestFailed.length,
      localBadResponseCount: events.localBadResponses.length,
      brokenImageCount: dom.brokenImages.length,
      zeroMediaCount: dom.zeroMedia.length,
      overflow: dom.overflow,
      overlapCount: dom.overlaps.length,
      mobileSmallTapTargetCount: dom.mobileSmallTapTargetCount,
    },
  };
}

async function assertPageHealthy(page, auditor, { expectedViewportWidth, label = 'page' } = {}) {
  const result = await runFullAudit(page, auditor, { expectedViewportWidth });
  assert.strictEqual(
    result.passed,
    true,
    `[${label}] Health audit failed:\n  - ${result.failures.join('\n  - ')}`
  );
  return result;
}

async function captureScreenshot(page, screenshotPath) {
  fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
  await page.screenshot({ path: screenshotPath, fullPage: false });
  return screenshotPath;
}

module.exports = {
  isLocalUrl,
  attachPageAuditor,
  auditPageDom,
  runFullAudit,
  assertPageHealthy,
  captureScreenshot,
};
