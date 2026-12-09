#!/usr/bin/env node
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');

const {
  VIEWPORTS,
  launchBrowser,
  createFreshContext,
  clearBrowserStorageSafely,
} = require('./lib/browser');
const { startStaticServer } = require('./lib/static-server');
const {
  attachPageAuditor,
  runFullAudit,
} = require('./lib/auditor');
const { formatIsoRunId } = require('./lib/reporter');

const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..');
const WEB_DEMO_ROOT = path.join(WORKSPACE_ROOT, '前端演示');
const PORTAL_HTML = path.join(WEB_DEMO_ROOT, 'index.html');
const APP_HTML = path.join(WEB_DEMO_ROOT, 'app', 'index.html');
const DEFAULT_REPORT_PATH = path.join(__dirname, 'reports', 'web-upgrade-report.json');

function parseArgs(argv) {
  const opts = {
    mode: 'both',
    viewport: 'both',
    browser: 'auto',
    report: DEFAULT_REPORT_PATH,
    quiet: false,
  };

  for (const arg of argv) {
    if (arg === '--quiet') {
      opts.quiet = true;
    } else if (arg === '--help' || arg === '-h') {
      printUsage();
      process.exit(0);
    } else if (arg.startsWith('--mode=')) {
      opts.mode = arg.slice('--mode='.length).trim().toLowerCase();
    } else if (arg.startsWith('--viewport=')) {
      opts.viewport = arg.slice('--viewport='.length).trim().toLowerCase();
    } else if (arg.startsWith('--browser=')) {
      opts.browser = arg.slice('--browser='.length).trim().toLowerCase();
    } else if (arg.startsWith('--report=')) {
      const val = arg.slice('--report='.length).trim();
      opts.report = path.isAbsolute(val) ? val : path.resolve(process.cwd(), val);
    } else {
      throw new Error(`Unknown CLI argument: ${arg}`);
    }
  }

  if (!['file', 'http', 'both'].includes(opts.mode)) {
    throw new Error(`Invalid --mode=${opts.mode} (expected file|http|both)`);
  }
  if (!['desktop', 'mobile', 'both'].includes(opts.viewport)) {
    throw new Error(`Invalid --viewport=${opts.viewport} (expected desktop|mobile|both)`);
  }

  return opts;
}

function printUsage() {
  console.log(
    [
      'CampusCircle Web Upgrade Verification Suite',
      'Usage: node tests/e2e/verify-web-upgrade.js [options]',
      '',
      'Options:',
      '  --mode=file|http|both              Delivery mode (default: both)',
      '  --viewport=desktop|mobile|both     Viewport mode (default: both)',
      '  --browser=auto|headless-shell|chromium|msedge',
      '  --report=<path>                    JSON report output path',
      '  --quiet                            Reduce console output',
      '  -h, --help                         Show this help',
    ].join('\n')
  );
}

async function isClippedByScrollAncestor(page, labelText) {
  return page.evaluate((lbl) => {
    const selector =
      'a, button, input, select, textarea, [role="button"], [role="tab"], [role="radio"], [tabindex]:not([tabindex="-1"])';
    const els = Array.from(document.querySelectorAll(selector));
    const match = els.find((el) => {
      const candidate =
        el.getAttribute('aria-label') ||
        (el.textContent || '').trim().slice(0, 32) ||
        el.id ||
        el.tagName;
      return candidate === lbl;
    });
    if (!match) return false;
    const rect = match.getBoundingClientRect();
    let cur = match.parentElement;
    while (cur && cur.nodeType === 1) {
      const st = window.getComputedStyle(cur);
      if (/(auto|scroll|hidden|clip)/.test(st.overflowY) || /(auto|scroll|hidden|clip)/.test(st.overflowX)) {
        const pr = cur.getBoundingClientRect();
        if (
          rect.bottom <= pr.top + 0.5 ||
          rect.top >= pr.bottom - 0.5 ||
          rect.right <= pr.left + 0.5 ||
          rect.left >= pr.right - 0.5
        ) {
          return true;
        }
      }
      cur = cur.parentElement;
    }
    return false;
  }, labelText);
}

async function assertAuditClean(page, auditor, viewportWidth, label) {
  const res = await runFullAudit(page, auditor, { expectedViewportWidth: viewportWidth });
  let failures = [...res.failures];

  if (res.dom && Array.isArray(res.dom.overlaps) && res.dom.overlaps.length > 0) {
    const genuineOverlaps = [];
    for (const ov of res.dom.overlaps) {
      const aClipped = await isClippedByScrollAncestor(page, ov.a);
      const bClipped = await isClippedByScrollAncestor(page, ov.b);
      if (!aClipped && !bClipped) {
        genuineOverlaps.push(ov);
      }
    }
    failures = failures.filter((f) => !f.startsWith('overlappingControls'));
    if (genuineOverlaps.length > 0) {
      failures.push(
        `overlappingControls (${genuineOverlaps.length}): ${JSON.stringify(genuineOverlaps.slice(0, 5))}`
      );
    }
  }

  assert.strictEqual(
    failures.length === 0,
    true,
    `[${label}] Audit failed:\n  - ${failures.join('\n  - ')}`
  );
  return res.summary;
}

async function verifyPortal(page, auditor, portalUrl, vp) {
  await page.goto(portalUrl, { waitUntil: 'load' });
  await page.locator('#stageNavTabs').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(120);

  // Initial health & iframe attachment
  const baselineAudit = await assertAuditClean(
    page,
    auditor,
    vp.viewport.width,
    `portal.${vp.key}.baseline`
  );

  // Check iframe loaded cleanly
  const iframeLoaded = await page.evaluate(() => {
    const iframe = document.getElementById('demoIframe');
    return Boolean(iframe && iframe.getAttribute('src') === './app/index.html');
  });
  assert.strictEqual(iframeLoaded, true, 'Portal #demoIframe must target ./app/index.html');

  // Sticky shrinking stageBar on scroll
  await page.evaluate(() => window.scrollTo(0, 120));
  await page.waitForTimeout(80);
  const barScrolled = await page.locator('#stageBar').evaluate((el) => el.classList.contains('is-scrolled'));
  assert.strictEqual(barScrolled, true, '#stageBar should gain .is-scrolled on scroll');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(80);

  // Liquid pill initial geometry
  const tab1Pill = await page.evaluate(() => {
    const pill = document.querySelector('#stageNavTabs .nav-liquid-pill');
    if (!pill) return null;
    const r = pill.getBoundingClientRect();
    return {
      width: r.width,
      opacity: window.getComputedStyle(pill).opacity,
      transform: pill.style.transform || '',
    };
  });
  assert(tab1Pill && tab1Pill.width > 20, 'Portal liquid slider pill must have positive width');

  // Tab 1: viewport toggle + cue card toggle + cue highlight
  await page.locator('#btnToggleViewport').click();
  assert.strictEqual(
    await page.locator('#deviceFrame').evaluate((el) => el.classList.contains('is-desktop-mode')),
    true,
    '#btnToggleViewport should toggle .is-desktop-mode on #deviceFrame'
  );
  await page.locator('#btnToggleViewport').click();
  assert.strictEqual(
    await page.locator('#deviceFrame').evaluate((el) => el.classList.contains('is-desktop-mode')),
    false,
    '#btnToggleViewport should restore phone frame mode'
  );

  await page.locator('#btnToggleCue').click();
  assert.strictEqual(
    await page.locator('#liveLayout').evaluate((el) => el.classList.contains('is-wide')),
    true,
    '#btnToggleCue should toggle .is-wide on #liveLayout'
  );
  await page.locator('#btnToggleCue').click();

  await page.locator('#cueList .cue-item').nth(1).click();
  assert.strictEqual(
    await page.locator('#cueList .cue-item').nth(1).evaluate((el) => el.classList.contains('is-current')),
    true,
    'Clicking cue item should mark .is-current'
  );

  // Tab 2: 15 Miniprogram Screenshots Gallery + Liquid Slider + Count-up
  await page.locator('#stageNavTabs button[data-tab="shots"]').click();
  await page.locator('#tab-shots').waitFor({ state: 'visible', timeout: 3000 });
  await page.waitForTimeout(320);

  const tab2Pill = await page.evaluate(() => {
    const pill = document.querySelector('#stageNavTabs .nav-liquid-pill');
    return pill ? pill.style.transform || '' : '';
  });
  assert.notStrictEqual(tab2Pill, tab1Pill.transform, 'Liquid slider pill transform must move on Tab 2');

  const counterTexts = await page.locator('[data-stage-count]').allInnerTexts();
  assert.deepStrictEqual(counterTexts, ['9 / 9', '15 / 15', '7 / 7'], 'Stage counters must settle cleanly');

  const firstTitle = await page.locator('#shotTitle').innerText();
  const img1Ok = await page.locator('#shotImg').evaluate((img) => img.complete && img.naturalWidth > 0);
  assert.strictEqual(img1Ok, true, 'Initial shot image must load with naturalWidth > 0');

  await page.locator('#btnNextShot').click();
  await page.waitForTimeout(80);
  const secondTitle = await page.locator('#shotTitle').innerText();
  assert.notStrictEqual(secondTitle, firstTitle, '#btnNextShot must advance shot title');
  const img2Ok = await page.locator('#shotImg').evaluate((img) => img.complete && img.naturalWidth > 0);
  assert.strictEqual(img2Ok, true, 'Next shot image must load with naturalWidth > 0');

  await page.locator('#btnPrevShot').click();
  await page.waitForTimeout(80);
  assert.strictEqual(await page.locator('#shotTitle').innerText(), firstTitle, '#btnPrevShot must return to previous shot');

  await assertAuditClean(page, auditor, vp.viewport.width, `portal.${vp.key}.tab2`);

  // Tab 3: Story Acts + 3D Card Flip
  await page.locator('#stageNavTabs button[data-tab="arch"]').click();
  await page.locator('#tab-arch').waitFor({ state: 'visible', timeout: 3000 });

  await page.locator('#stageStoryGrid .story-act-card[data-stage-act="2"]').click();
  assert.strictEqual(
    await page.locator('#stageStoryGrid .story-act-card[data-stage-act="2"]').evaluate((el) => el.classList.contains('is-active')),
    true,
    'Tab 3 story act 2 should become .is-active on click'
  );

  await page.locator('#btnStageFlipToBack').click();
  await page.waitForTimeout(120);
  assert.strictEqual(
    await page.locator('#stageFlipInner').evaluate((el) => el.classList.contains('is-flipped')),
    true,
    '#btnStageFlipToBack must flip #stageFlipInner'
  );
  await assertAuditClean(page, auditor, vp.viewport.width, `portal.${vp.key}.tab3-flipped`);

  await page.locator('#btnStageFlipToFront').click();
  await page.waitForTimeout(120);
  assert.strictEqual(
    await page.locator('#stageFlipInner').evaluate((el) => el.classList.contains('is-flipped')),
    false,
    '#btnStageFlipToFront must unflip #stageFlipInner'
  );
  await assertAuditClean(page, auditor, vp.viewport.width, `portal.${vp.key}.tab3-front`);

  return baselineAudit;
}

async function verifyWebApp(page, auditor, appUrl, vp) {
  auditor.reset();
  await page.goto(appUrl, { waitUntil: 'load' });
  await clearBrowserStorageSafely(page);
  auditor.reset();
  await page.reload({ waitUntil: 'load' });
  await page.locator('.feed-card').first().waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(380); // let intro & count-up finish

  // 1. Baseline audit + pulse count-up + liquid nav pill
  const baselineAudit = await assertAuditClean(
    page,
    auditor,
    vp.viewport.width,
    `app.${vp.key}.baseline`
  );

  const pulseVals = await page.evaluate(() => ({
    posts: Number(document.getElementById('pulsePostCount')?.textContent || 0),
    likes: Number(document.getElementById('pulseLikeCount')?.textContent || 0),
    avg: parseFloat(document.getElementById('pulseAvgScore')?.textContent || '0'),
    pillWidth: document.querySelector('#mainNavGroup .liquid-pill')?.getBoundingClientRect().width || 0,
  }));
  assert(pulseVals.posts >= 5, `Expected >= 5 public posts in pulse count-up, got ${pulseVals.posts}`);
  assert(pulseVals.likes > 0, `Expected positive likes in pulse count-up, got ${pulseVals.likes}`);
  assert(pulseVals.avg >= 1 && pulseVals.avg <= 5, `Expected valid avg score, got ${pulseVals.avg}`);
  assert(pulseVals.pillWidth > 20, 'Main nav liquid pill must have positive width');

  // 2. Parallax scroll + 3-act storytelling strip
  await page.evaluate(() => window.scrollTo(0, 260));
  await page.waitForTimeout(120);
  const parallaxState = await page.evaluate(() => {
    const layer = document.querySelector('.hero-parallax-layer[data-parallax-speed]');
    const step2 = document.querySelector('#storytellingStrip .story-step[data-story-step="2"]');
    return {
      transform: layer ? layer.style.transform || '' : '',
      step2Active: Boolean(step2 && step2.classList.contains('is-active')),
    };
  });
  const parallaxMatch = parallaxState.transform.match(/translate3d\(\s*[^,]+,\s*([-\d.]+)px/);
  const parallaxY = parallaxMatch ? parseFloat(parallaxMatch[1]) : 0;
  assert(
    parallaxY > 0,
    `Expected parallax translate3d Y offset > 0 on scroll, got "${parallaxState.transform}"`
  );
  assert.strictEqual(parallaxState.step2Active, true, 'Storytelling step 2 should activate at scrollY=260');
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(100);

  // 3. Marquee pause/resume toggle
  const marqueeCount = await page.locator('#marqueeTrack .marquee-item').count();
  assert(marqueeCount > 0, 'Marquee track must render items');
  await page.locator('#marqueePauseBtn').click();
  assert.strictEqual(
    await page.locator('#campusMarqueeBar').evaluate((el) => el.classList.contains('is-paused')),
    true,
    '#marqueePauseBtn should toggle .is-paused'
  );
  assert.strictEqual(await page.locator('#marqueePauseBtn').getAttribute('aria-pressed'), 'true');
  await page.locator('#marqueePauseBtn').click();
  assert.strictEqual(
    await page.locator('#campusMarqueeBar').evaluate((el) => el.classList.contains('is-paused')),
    false,
    '#marqueePauseBtn should resume marquee'
  );

  // 4. Horizontal classmate ribbon arrows + classmate drawer 3D card flip
  const ribbonChips = page.locator('#classmateRibbon button');
  assert((await ribbonChips.count()) >= 3, 'Classmate ribbon should have seeded classmate buttons');
  await page.locator('#classmateNextBtn').click();
  await page.waitForTimeout(80);
  await page.locator('#classmatePrevBtn').click();
  await page.waitForTimeout(80);

  await ribbonChips.first().click();
  await page.locator('#classmateDialog').waitFor({ state: 'visible', timeout: 3000 });
  await assertAuditClean(page, auditor, vp.viewport.width, `app.${vp.key}.classmate-front`);

  await page.locator('#classmateDialog .card-flip-front button', { hasText: '翻转卡片' }).click();
  await page.waitForTimeout(350);
  assert.strictEqual(
    await page.locator('#classmateDialog .card-flip-inner').evaluate((el) => el.classList.contains('is-flipped')),
    true,
    'Classmate 3D card should flip to back face'
  );
  await assertAuditClean(page, auditor, vp.viewport.width, `app.${vp.key}.classmate-back`);

  await page.locator('#classmateDialog .card-flip-back button', { hasText: '翻转卡片' }).click();
  await page.waitForTimeout(120);
  assert.strictEqual(
    await page.locator('#classmateDialog .card-flip-inner').evaluate((el) => el.classList.contains('is-flipped')),
    false,
    'Classmate 3D card should flip back to front face'
  );
  await page.locator('#classmateDialog [data-close-dialog="classmateDialog"]').click();
  await page.locator('#classmateDialog').waitFor({ state: 'hidden', timeout: 3000 });

  // 5. Desktop Hover Menu vs Mobile Hamburger-to-X Secondary Drawer
  const stepErrors = [];
  if (vp.key === 'desktop') {
    await page.locator('#quickGuideTrigger').click();
    assert.strictEqual(await page.locator('#quickGuideTrigger').getAttribute('aria-expanded'), 'true');
    const popoverVisible = await page.locator('#quickGuidePopover').isVisible();
    if (!popoverVisible) {
      stepErrors.push(
        '#quickGuidePopover stayed hidden after clicking #quickGuideTrigger (HTML [hidden] + [hidden]{display:none!important} blocks .is-open)'
      );
    } else {
      await assertAuditClean(page, auditor, vp.viewport.width, `app.${vp.key}.hover-menu`);
    }
    await page.keyboard.press('Escape');
    await page.locator('#quickGuidePopover').waitFor({ state: 'hidden', timeout: 2000 });
    assert.strictEqual(await page.locator('#quickGuideTrigger').getAttribute('aria-expanded'), 'false');
  } else {
    await page.locator('#mobileMenuBtn').click();
    await page.locator('#mobileUtilityDrawer').waitFor({ state: 'visible', timeout: 2000 });
    assert.strictEqual(
      await page.locator('#mobileMenuBtn').evaluate((el) => el.classList.contains('is-open')),
      true,
      '#mobileMenuBtn should have .is-open when expanded'
    );
    assert.strictEqual(await page.locator('#mobileMenuBtn').getAttribute('aria-expanded'), 'true');
    await assertAuditClean(page, auditor, vp.viewport.width, `app.${vp.key}.mobile-drawer`);
    await page.locator('#mobileMenuBtn').click();
    await page.locator('#mobileUtilityDrawer').waitFor({ state: 'hidden', timeout: 2000 });
    assert.strictEqual(await page.locator('#mobileMenuBtn').getAttribute('aria-expanded'), 'false');
  }

  // 6. Like Burst + 1-5 Star Rating ([role="radio"])
  const firstCard = page.locator('.feed-card').first();
  const likeBtn = firstCard.locator('.like-btn');
  const wasPressed = (await likeBtn.getAttribute('aria-pressed')) === 'true';
  await likeBtn.click();
  const nowPressed = (await likeBtn.getAttribute('aria-pressed')) === 'true';
  assert.notStrictEqual(nowPressed, wasPressed, 'Like button aria-pressed must toggle on click');
  const bursting = await likeBtn.evaluate((el) => el.classList.contains('is-bursting'));
  assert.strictEqual(bursting, true, 'Like button should trigger .is-bursting animation class');

  const star5 = firstCard.locator('[role="radiogroup"] [role="radio"]').nth(4);
  await star5.click();
  assert.strictEqual(await star5.getAttribute('aria-checked'), 'true', '5-star radio should become checked');

  // 7. Detail Lightbox + Card Stack Mode + Prev/Next + A4 summary
  const multiImgCard = page.locator('.feed-card', { hasText: /期末图书馆三楼自习打卡|班级聚餐/ }).first();
  await multiImgCard.locator('.card-text').first().click();
  await page.locator('#detailDialog').waitFor({ state: 'visible', timeout: 3000 });
  await assertAuditClean(page, auditor, vp.viewport.width, `app.${vp.key}.detail-lightbox`);

  const stackToggleBtn = page.locator('#detailDialog button', { hasText: '卡片堆叠浏览' });
  assert.strictEqual(await stackToggleBtn.isVisible(), true, 'Multi-image detail must show 卡片堆叠浏览 button');
  await stackToggleBtn.click();
  await page.locator('#detailDialog .card-stack-stage').waitFor({ state: 'visible', timeout: 2000 });
  assert.strictEqual(
    await page.locator('#detailDialog button', { hasText: '切换平铺预览' }).getAttribute('aria-pressed'),
    'true'
  );

  const badgeLoc = page.locator('#detailDialog .gallery-controls .media-count-badge');
  const initialBadge = (await badgeLoc.innerText()).trim();
  const totalMatch = initialBadge.match(/^1\s*\/\s*(\d+)$/);
  assert(totalMatch && Number(totalMatch[1]) >= 2, `Expected initial gallery counter "1 / N" (N>=2), got "${initialBadge}"`);
  const totalSlides = totalMatch[1];

  const nextGalleryBtn = page.locator('#detailDialog .gallery-nav-btn', { hasText: '下一张' });
  const prevGalleryBtn = page.locator('#detailDialog .gallery-nav-btn', { hasText: '上一张' });
  await nextGalleryBtn.click();
  assert.strictEqual(
    (await badgeLoc.innerText()).trim(),
    `2 / ${totalSlides}`,
    `Card stack next button must advance slide counter to 2 / ${totalSlides}`
  );
  await prevGalleryBtn.click();
  assert.strictEqual(
    (await badgeLoc.innerText()).trim(),
    `1 / ${totalSlides}`,
    `Card stack prev button must return slide counter to 1 / ${totalSlides}`
  );
  await assertAuditClean(page, auditor, vp.viewport.width, `app.${vp.key}.detail-card-stack`);

  await page.locator('#detailDialog button[aria-label="关闭"]').first().click();
  await page.locator('#detailDialog').waitFor({ state: 'hidden', timeout: 3000 });

  // 8. Elastic Switch + A4 Semantic Search + Reset Filter
  const aiToggle = page.locator('#globalAiTimeoutToggle');
  await aiToggle.click();
  assert.strictEqual(await aiToggle.isChecked(), true, 'Elastic AI timeout checkbox must be checked');
  await aiToggle.click();
  assert.strictEqual(await aiToggle.isChecked(), false, 'Elastic AI timeout checkbox must uncheck cleanly');

  await page.locator('#semanticSearchInput').fill('期末图书馆复习');
  await page.locator('#semanticSearchBtn').click();
  await page.waitForTimeout(100);
  assert((await page.locator('.feed-card').count()) >= 1, 'A4 semantic search should return >= 1 card');

  if (vp.key === 'mobile') {
    await page.locator('#openFilterSheetBtn').click();
    await page.locator('#mobileFilterDialog').waitFor({ state: 'visible', timeout: 2000 });
    await page.locator('#resetFiltersBtn').click();
    await page.locator('#mobileFilterDialog [data-close-dialog="mobileFilterDialog"]').click();
    await page.locator('#mobileFilterDialog').waitFor({ state: 'hidden', timeout: 2000 });
  } else {
    await page.locator('#resetFiltersBtn').click();
  }
  await page.waitForTimeout(100);
  assert((await page.locator('.feed-card').count()) >= 5, 'Reset filters should restore seeded cards');

  // 9. Composer: Liquid Mode/Tone Sliders + Elastic Transcode Switch + A1/A2/A3
  await page.locator('#openComposerBtn').click();
  await page.locator('#composerDialog').waitFor({ state: 'visible', timeout: 3000 });

  await page.locator('#composerDialog [data-media-mode="image"]').click();
  assert.strictEqual(await page.locator('#composerDialog [data-media-mode="image"]').getAttribute('aria-pressed'), 'true');
  await page.locator('#composerDialog [data-media-mode="text"]').click();
  await page.locator('#composerDialog [data-a1-tone="simple"]').click();
  assert.strictEqual(await page.locator('#composerDialog [data-a1-tone="simple"]').getAttribute('aria-pressed'), 'true');
  await page.locator('#composerDialog [data-a1-tone="lively"]').click();

  await page.locator('#composerText').fill('今天在图书馆自习整理软工文档与测试用例');
  await page.locator('#a1PolishBtn').click();
  await page.locator('#a1ResultBox').waitFor({ state: 'visible', timeout: 2000 });
  await page.locator('#a1AdoptBtn').click();
  await page.locator('#a1ResultBox').waitFor({ state: 'hidden', timeout: 2000 });

  await page.locator('#a2GenerateBtn').click();
  await page.locator('#a2AdoptAllBtn').waitFor({ state: 'visible', timeout: 2000 });
  await page.locator('#a2AdoptAllBtn').click();

  await page.locator('#a3PreviewBtn').click();
  await page.locator('#a3PreviewResult').waitFor({ state: 'visible', timeout: 2000 });
  const a3Text = await page.locator('#a3PreviewResult').innerText();
  assert(a3Text.includes('AUTO_PASS'), `Expected A3 preview AUTO_PASS, got: ${a3Text}`);

  const transcodeToggle = page.locator('#simulateTranscodeFailToggle');
  await transcodeToggle.click();
  assert.strictEqual(await transcodeToggle.isChecked(), true, 'Elastic transcode fail toggle must check');
  await transcodeToggle.click();
  assert.strictEqual(await transcodeToggle.isChecked(), false, 'Elastic transcode fail toggle must uncheck');

  await assertAuditClean(page, auditor, vp.viewport.width, `app.${vp.key}.composer`);
  await page.locator('#composerDialog [data-close-dialog="composerDialog"]').first().click();
  await page.locator('#composerDialog').waitFor({ state: 'hidden', timeout: 3000 });

  // 10. My Content Liquid Tabs + Reset Demo Data (with Skeleton Shimmer)
  await page.locator('#navMyContentBtn').click();
  await page.locator('#myContentView').waitFor({ state: 'visible', timeout: 2000 });
  await page.locator('#myStatusTabs [data-my-status="AUTO_PASS"]').click();
  assert.strictEqual(
    await page.locator('#myStatusTabs [data-my-status="AUTO_PASS"]').getAttribute('aria-selected'),
    'true'
  );
  await assertAuditClean(page, auditor, vp.viewport.width, `app.${vp.key}.my-content`);

  await page.locator('#navFeedBtn').click();
  await page.locator('#feedView').waitFor({ state: 'visible', timeout: 2000 });

  await page.locator('#resetDemoBtn').click();
  await page.waitForTimeout(320); // allow brief shimmer to finish
  assert.strictEqual(await page.locator('#toastBanner').isVisible(), true, 'Reset demo must show toast banner');
  await assertAuditClean(page, auditor, vp.viewport.width, `app.${vp.key}.after-reset`);

  if (stepErrors.length > 0) {
    throw new Error(stepErrors.join(' | '));
  }

  return baselineAudit;
}

async function main() {
  const startAll = Date.now();
  const opts = parseArgs(process.argv.slice(2));

  for (const requiredFile of [PORTAL_HTML, APP_HTML]) {
    if (!fs.existsSync(requiredFile)) {
      throw new Error(`Missing required Web demo entry file: ${requiredFile}`);
    }
  }

  const modes = opts.mode === 'both' ? ['file', 'http'] : [opts.mode];
  const viewports = opts.viewport === 'both' ? [VIEWPORTS.desktop, VIEWPORTS.mobile] : [VIEWPORTS[opts.viewport]];

  let server = null;
  let browserBundle = null;
  const results = [];

  try {
    if (modes.includes('http')) {
      server = await startStaticServer(WEB_DEMO_ROOT);
    }
    browserBundle = await launchBrowser(opts.browser);
    const { browser, meta: browserMeta } = browserBundle;

    const targets = [
      {
        key: 'portal',
        relPath: 'index.html',
        absPath: PORTAL_HTML,
        runFn: verifyPortal,
      },
      {
        key: 'app',
        relPath: 'app/index.html',
        absPath: APP_HTML,
        runFn: verifyWebApp,
      },
    ];

    for (const target of targets) {
      for (const deliveryMode of modes) {
        const url =
          deliveryMode === 'http'
            ? `${server.origin}/${target.relPath}`
            : pathToFileURL(target.absPath).href;
        const httpOrigin = deliveryMode === 'http' ? server.origin : null;

        for (const vp of viewports) {
          const checkId = `web-upgrade.${target.key}.${deliveryMode}.${vp.key}`;
          const t0 = Date.now();
          const { context } = await createFreshContext(browser, vp.key);
          const page = await context.newPage();
          const auditor = attachPageAuditor(page, { httpOrigin });
          let auditSummary = null;
          let error = null;

          try {
            auditSummary = await target.runFn(page, auditor, url, vp);
            if (!opts.quiet) {
              console.log(`  PASS  ${checkId} (${Date.now() - t0} ms)`);
            }
          } catch (err) {
            error = err && err.stack ? err.message : String(err);
            console.error(`  FAIL  ${checkId}: ${error}`);
          } finally {
            auditor.detach();
            await context.close();
          }

          results.push({
            id: checkId,
            target: target.key,
            deliveryMode,
            viewport: vp.name,
            passed: error === null,
            durationMs: Date.now() - t0,
            audit: auditSummary,
            error,
          });
        }
      }
    }

    const passed = results.filter((r) => r.passed).length;
    const failed = results.length - passed;
    const report = {
      runId: formatIsoRunId(),
      suiteName: 'verify-web-upgrade',
      browser: browserMeta,
      filters: { mode: opts.mode, viewport: opts.viewport },
      summary: {
        total: results.length,
        passed,
        failed,
        durationMs: Date.now() - startAll,
      },
      results,
    };

    if (opts.report) {
      fs.mkdirSync(path.dirname(opts.report), { recursive: true });
      fs.writeFileSync(opts.report, JSON.stringify(report, null, 2), 'utf8');
    }

    console.log(
      `[verify-web-upgrade] total=${results.length} passed=${passed} failed=${failed} (${report.summary.durationMs} ms)`
    );
    if (opts.report && !opts.quiet) {
      console.log(`Report: ${opts.report}`);
    }
    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (browserBundle && browserBundle.browser) {
      await browserBundle.browser.close().catch(() => {});
    }
    if (server) {
      await server.close().catch(() => {});
    }
  }
}

main().catch((err) => {
  console.error('Fatal verify-web-upgrade error:', err);
  process.exitCode = 1;
});
