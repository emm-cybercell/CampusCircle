'use strict';

const assert = require('assert');
const fs = require('fs');
const os = require('os');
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
  captureScreenshot,
} = require('./lib/auditor');
const L = require('./lib/locators');
const { createTempAssets } = require('./lib/temp-assets');
const { formatIsoRunId, writeReports } = require('./lib/reporter');

function stageSelfTestFixtures(rootDir) {
  const positiveDir = path.join(rootDir, '校园圈测试', 'style-probe');
  const negativeDir = path.join(rootDir, 'neg-probes');
  fs.mkdirSync(positiveDir, { recursive: true });
  fs.mkdirSync(negativeDir, { recursive: true });

  // 1. Positive interactive CampusCircle-like fixture
  fs.writeFileSync(
    path.join(positiveDir, 'icon.svg'),
    [
      '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80">',
      '  <rect width="80" height="80" rx="16" fill="#2563eb"/>',
      '  <circle cx="40" cy="30" r="14" fill="#fff"/>',
      '  <path d="M18 66c4-12 40-12 44 0" fill="#fff"/>',
      '</svg>',
    ].join('\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(positiveDir, 'style.css'),
    [
      '* { box-sizing: border-box; }',
      'body { margin: 0; font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; }',
      '.shell { max-width: 960px; margin: 0 auto; padding: 16px; }',
      '.topbar { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: space-between; margin-bottom: 12px; }',
      '.controls { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }',
      '.btn { padding: 8px 12px; border: 1px solid #cbd5e1; border-radius: 8px; background: #fff; cursor: pointer; font-size: 14px; }',
      '.btn-primary { background: #2563eb; color: #fff; border-color: #2563eb; }',
      '.card { background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; margin-bottom: 12px; }',
      '.row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }',
      '.avatar { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; }',
      '.post-img { max-width: 100%; width: 140px; height: 90px; object-fit: cover; border-radius: 8px; }',
      '.offscreen-drawer { position: fixed; top: 0; left: 0; width: 240px; height: 100vh; transform: translateX(-110%); background: #fff; }',
      '.hidden-panel { display: none; }',
      '.invisible-toast { opacity: 0; pointer-events: none; position: fixed; bottom: 8px; right: 8px; }',
      '.modal-backdrop { position: fixed; inset: 0; background: rgba(15,23,42,0.45); display: flex; align-items: center; justify-content: center; padding: 16px; z-index: 50; }',
      '.modal-card { background: #fff; border-radius: 12px; padding: 16px; width: 100%; max-width: 420px; max-height: 85vh; overflow-y: auto; }',
      'input, textarea, select { max-width: 100%; padding: 8px; border: 1px solid #cbd5e1; border-radius: 8px; }',
    ].join('\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(positiveDir, 'app.js'),
    `
(function () {
  var LS_KEY = 'cc_selftest_state';
  var memState = null;

  function defaultState() {
    return {
      user: { id: '20240801', name: '林知夏' },
      activeTag: '全部',
      posts: [
        {
          id: 'p1',
          author: '林知夏',
          text: '校园图书馆期末复习打卡，欢迎一起交流！',
          tag: '学习打卡',
          img: './icon.svg',
          likes: 5,
          liked: false,
          ratings: [4],
          comments: ['加油冲鸭']
        },
        {
          id: 'p2',
          author: '陈屿',
          text: '软件工程班级团建合照出炉啦',
          tag: '班级活动',
          img: './icon.svg',
          likes: 8,
          liked: false,
          ratings: [5],
          comments: []
        }
      ]
    };
  }

  function loadState() {
    try {
      var raw = window.localStorage.getItem(LS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return memState || defaultState();
  }

  function saveState(st) {
    memState = st;
    try {
      window.localStorage.setItem(LS_KEY, JSON.stringify(st));
    } catch (e) {}
  }

  var state = loadState();
  var modalOpen = null; // null | 'login' | 'composer'
  var uploadedImgDataUrl = '';

  function avgScore(ratings) {
    if (!ratings || ratings.length === 0) return '0.0';
    var sum = ratings.reduce(function (a, b) { return a + b; }, 0);
    return (sum / ratings.length).toFixed(1);
  }

  function render() {
    var app = document.getElementById('app');
    var visiblePosts = state.posts.filter(function (p) {
      return state.activeTag === '全部' || p.tag === state.activeTag;
    });

    app.innerHTML = '';
    var shell = document.createElement('div');
    shell.className = 'shell';

    // Topbar
    var topbar = document.createElement('header');
    topbar.className = 'topbar';
    var titleWrap = document.createElement('div');
    titleWrap.className = 'row';
    var avatar = document.createElement('img');
    avatar.className = 'avatar';
    avatar.src = './icon.svg';
    avatar.alt = '用户头像';
    var h1 = document.createElement('strong');
    h1.textContent = state.user ? ('校园圈 · ' + state.user.name + ' (' + state.user.id + ')') : '校园圈 · 未登录';
    titleWrap.appendChild(avatar);
    titleWrap.appendChild(h1);

    var controls = document.createElement('div');
    controls.className = 'controls';

    var composeBtn = document.createElement('button');
    composeBtn.className = 'btn btn-primary';
    composeBtn.textContent = '发布动态';
    composeBtn.onclick = function () { modalOpen = 'composer'; render(); };
    controls.appendChild(composeBtn);

    if (state.user) {
      var logoutBtn = document.createElement('button');
      logoutBtn.className = 'btn';
      logoutBtn.textContent = '退出登录';
      logoutBtn.onclick = function () { state.user = null; saveState(state); render(); };
      controls.appendChild(logoutBtn);
    } else {
      var loginBtn = document.createElement('button');
      loginBtn.className = 'btn';
      loginBtn.textContent = '登录';
      loginBtn.onclick = function () { modalOpen = 'login'; render(); };
      controls.appendChild(loginBtn);
    }

    var resetBtn = document.createElement('button');
    resetBtn.className = 'btn';
    resetBtn.textContent = '重置演示数据';
    resetBtn.onclick = function () {
      state = defaultState();
      saveState(state);
      render();
    };
    controls.appendChild(resetBtn);

    topbar.appendChild(titleWrap);
    topbar.appendChild(controls);
    shell.appendChild(topbar);

    // Filter bar
    var filterBar = document.createElement('div');
    filterBar.className = 'row';
    filterBar.style.marginBottom = '12px';
    ['全部', '学习打卡', '班级活动'].forEach(function (t) {
      var tb = document.createElement('button');
      tb.className = 'btn';
      tb.textContent = t;
      tb.setAttribute('aria-pressed', state.activeTag === t ? 'true' : 'false');
      tb.onclick = function () { state.activeTag = t; saveState(state); render(); };
      filterBar.appendChild(tb);
    });
    var resetFilterBtn = document.createElement('button');
    resetFilterBtn.className = 'btn';
    resetFilterBtn.textContent = '重置筛选';
    resetFilterBtn.onclick = function () { state.activeTag = '全部'; saveState(state); render(); };
    filterBar.appendChild(resetFilterBtn);
    shell.appendChild(filterBar);

    // Canvas telemetry widget (validates non-zero canvas rendering)
    var cvs = document.createElement('canvas');
    cvs.width = 160;
    cvs.height = 32;
    cvs.style.display = 'block';
    cvs.style.marginBottom = '12px';
    var ctx2d = cvs.getContext('2d');
    if (ctx2d) {
      ctx2d.fillStyle = '#e0f2fe';
      ctx2d.fillRect(0, 0, 160, 32);
      ctx2d.fillStyle = '#0369a1';
      ctx2d.font = '12px sans-serif';
      ctx2d.fillText('CampusCircle Live', 10, 20);
    }
    shell.appendChild(cvs);

    // Feed list
    visiblePosts.forEach(function (post) {
      var art = document.createElement('article');
      art.className = 'card';

      var meta = document.createElement('div');
      meta.className = 'row';
      meta.style.marginBottom = '8px';
      var auth = document.createElement('strong');
      auth.textContent = post.author + ' · #' + post.tag;
      meta.appendChild(auth);
      art.appendChild(meta);

      var pText = document.createElement('p');
      pText.textContent = post.text;
      art.appendChild(pText);

      if (post.img) {
        var im = document.createElement('img');
        im.className = 'post-img';
        im.src = post.img;
        im.alt = '动态配图';
        art.appendChild(im);
      }

      var actRow = document.createElement('div');
      actRow.className = 'row';
      actRow.style.marginTop = '8px';

      var likeBtn = document.createElement('button');
      likeBtn.className = 'btn';
      likeBtn.setAttribute('aria-pressed', post.liked ? 'true' : 'false');
      likeBtn.textContent = '点赞 ' + post.likes;
      likeBtn.onclick = function () {
        if (!state.user) { modalOpen = 'login'; render(); return; }
        post.liked = !post.liked;
        post.likes += post.liked ? 1 : -1;
        saveState(state);
        render();
      };
      actRow.appendChild(likeBtn);

      var rg = document.createElement('div');
      rg.setAttribute('role', 'radiogroup');
      rg.setAttribute('aria-label', '内容评分');
      rg.className = 'row';
      for (var s = 1; s <= 5; s++) {
        (function (star) {
          var sb = document.createElement('button');
          sb.className = 'btn';
          sb.setAttribute('role', 'radio');
          sb.setAttribute('aria-label', star + ' 星');
          sb.textContent = star + '★';
          sb.onclick = function () {
            if (!state.user) { modalOpen = 'login'; render(); return; }
            post.ratings = [star];
            saveState(state);
            render();
          };
          rg.appendChild(sb);
        })(s);
      }
      actRow.appendChild(rg);

      var statSpan = document.createElement('span');
      statSpan.textContent = '均分 ' + avgScore(post.ratings) + ' (' + post.ratings.length + '人)';
      actRow.appendChild(statSpan);
      art.appendChild(actRow);

      // Comments
      var cWrap = document.createElement('div');
      cWrap.style.marginTop = '8px';
      post.comments.forEach(function (c) {
        var cd = document.createElement('div');
        cd.textContent = '评论: ' + c;
        cWrap.appendChild(cd);
      });
      var cForm = document.createElement('div');
      cForm.className = 'row';
      cForm.style.marginTop = '6px';
      var cInput = document.createElement('input');
      cInput.type = 'text';
      cInput.placeholder = '写评论...';
      var cSend = document.createElement('button');
      cSend.className = 'btn';
      cSend.textContent = '发表评论';
      cSend.onclick = function () {
        if (!cInput.value.trim()) return;
        post.comments.push(cInput.value.trim());
        saveState(state);
        render();
      };
      cForm.appendChild(cInput);
      cForm.appendChild(cSend);
      cWrap.appendChild(cForm);
      art.appendChild(cWrap);

      shell.appendChild(art);
    });

    // Excluded edge containers (offscreen drawer, display:none, opacity:0)
    var drawer = document.createElement('div');
    drawer.className = 'offscreen-drawer';
    drawer.innerHTML = '<button class="btn">抽屉隐藏按钮A</button><button class="btn">抽屉隐藏按钮B</button>';
    shell.appendChild(drawer);

    var hiddenPanel = document.createElement('div');
    hiddenPanel.className = 'hidden-panel';
    hiddenPanel.innerHTML = '<button class="btn">隐藏按钮1</button><button class="btn">隐藏按钮2</button>';
    shell.appendChild(hiddenPanel);

    var toast = document.createElement('div');
    toast.className = 'invisible-toast';
    toast.innerHTML = '<button class="btn">透明提示</button>';
    shell.appendChild(toast);

    // Modals
    if (modalOpen === 'login') {
      var mb = document.createElement('div');
      mb.className = 'modal-backdrop';
      var mc = document.createElement('div');
      mc.className = 'modal-card';
      mc.setAttribute('role', 'dialog');
      mc.setAttribute('aria-modal', 'true');
      mc.innerHTML = '<h3>账号登录</h3>';
      var accIn = document.createElement('input');
      accIn.type = 'text';
      accIn.placeholder = '请输入学号';
      var pwIn = document.createElement('input');
      pwIn.type = 'password';
      pwIn.placeholder = '请输入密码';
      var subBtn = document.createElement('button');
      subBtn.className = 'btn btn-primary';
      subBtn.textContent = '确认登录';
      subBtn.onclick = function () {
        state.user = { id: accIn.value || '20240801', name: '林知夏' };
        modalOpen = null;
        saveState(state);
        render();
      };
      var closeBtn = document.createElement('button');
      closeBtn.className = 'btn';
      closeBtn.textContent = '关闭';
      closeBtn.onclick = function () { modalOpen = null; render(); };
      var row1 = document.createElement('div');
      row1.className = 'row';
      row1.style.marginTop = '8px';
      row1.appendChild(accIn);
      row1.appendChild(pwIn);
      var row2 = document.createElement('div');
      row2.className = 'row';
      row2.style.marginTop = '8px';
      row2.appendChild(subBtn);
      row2.appendChild(closeBtn);
      mc.appendChild(row1);
      mc.appendChild(row2);
      mb.appendChild(mc);
      shell.appendChild(mb);
    }

    if (modalOpen === 'composer') {
      var cb = document.createElement('div');
      cb.className = 'modal-backdrop';
      var cc = document.createElement('div');
      cc.className = 'modal-card';
      cc.setAttribute('role', 'dialog');
      cc.setAttribute('aria-modal', 'true');
      cc.innerHTML = '<h3>发布动态</h3>';
      var ta = document.createElement('textarea');
      ta.placeholder = '分享校园新鲜事...';
      ta.style.width = '100%';
      ta.rows = 3;
      var fileIn = document.createElement('input');
      fileIn.type = 'file';
      fileIn.accept = 'image/*';
      fileIn.onchange = function (e) {
        var f = e.target.files && e.target.files[0];
        if (!f) return;
        var reader = new FileReader();
        reader.onload = function () { uploadedImgDataUrl = String(reader.result || ''); };
        reader.readAsDataURL(f);
      };
      var pubBtn = document.createElement('button');
      pubBtn.className = 'btn btn-primary';
      pubBtn.textContent = '确认发布';
      pubBtn.onclick = function () {
        if (!ta.value.trim()) return;
        state.posts.unshift({
          id: 'p_' + Date.now(),
          author: state.user ? state.user.name : '林知夏',
          text: ta.value.trim(),
          tag: '学习打卡',
          img: uploadedImgDataUrl || './icon.svg',
          likes: 0,
          liked: false,
          ratings: [],
          comments: []
        });
        uploadedImgDataUrl = '';
        modalOpen = null;
        saveState(state);
        render();
      };
      var cClose = document.createElement('button');
      cClose.className = 'btn';
      cClose.textContent = '关闭';
      cClose.onclick = function () { modalOpen = null; render(); };
      cc.appendChild(ta);
      var fRow = document.createElement('div');
      fRow.style.marginTop = '8px';
      fRow.appendChild(fileIn);
      cc.appendChild(fRow);
      var bRow = document.createElement('div');
      bRow.className = 'row';
      bRow.style.marginTop = '8px';
      bRow.appendChild(pubBtn);
      bRow.appendChild(cClose);
      cc.appendChild(bRow);
      cb.appendChild(cc);
      shell.appendChild(cb);
    }

    app.appendChild(shell);
  }

  render();
})();
`,
    'utf8'
  );

  fs.writeFileSync(
    path.join(positiveDir, 'index.html'),
    [
      '<!doctype html>',
      '<html lang="zh-CN">',
      '<head>',
      '  <meta charset="utf-8">',
      '  <meta name="viewport" content="width=device-width, initial-scale=1.0">',
      '  <title>CampusCircle Self-Test Probe</title>',
      '  <link rel="stylesheet" href="./style.css">',
      '</head>',
      '<body>',
      '  <main id="app"></main>',
      '  <script src="./app.js"></script>',
      '</body>',
      '</html>',
    ].join('\n'),
    'utf8'
  );

  // 2. Six Negative Probe HTML files
  fs.writeFileSync(
    path.join(negativeDir, 'neg_broken_img.html'),
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><img id="bad" src="./missing.png" alt="broken"></body></html>',
    'utf8'
  );

  fs.writeFileSync(
    path.join(negativeDir, 'neg_console_error.html'),
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><p>console error probe</p><script>console.error("SELFTEST_SYNTHETIC_CONSOLE_ERROR");</script></body></html>',
    'utf8'
  );

  fs.writeFileSync(
    path.join(negativeDir, 'neg_page_error.html'),
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><p>page error probe</p><script>throw new Error("SELFTEST_SYNTHETIC_PAGE_ERROR");</script></body></html>',
    'utf8'
  );

  fs.writeFileSync(
    path.join(negativeDir, 'neg_horizontal_overflow_desktop.html'),
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><div style="width:1600px;height:40px;background:#ef4444">Wide Desktop Overflow</div></body></html>',
    'utf8'
  );

  fs.writeFileSync(
    path.join(negativeDir, 'neg_horizontal_overflow_mobile.html'),
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body style="margin:0"><div style="width:600px;height:40px;background:#ef4444">Wide Mobile Overflow</div></body></html>',
    'utf8'
  );

  fs.writeFileSync(
    path.join(negativeDir, 'neg_overlapping_controls.html'),
    [
      '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head>',
      '<body style="margin:0;position:relative;height:200px">',
      '  <button style="position:absolute;left:20px;top:20px;width:120px;height:40px">NavA</button>',
      '  <button style="position:absolute;left:60px;top:30px;width:120px;height:40px">NavB</button>',
      '</body></html>',
    ].join('\n'),
    'utf8'
  );

  fs.writeFileSync(
    path.join(negativeDir, 'neg_zero_svg.html'),
    '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><svg id="zeroSvg" width="0" height="0"></svg></body></html>',
    'utf8'
  );

  return { positiveDir, negativeDir };
}

async function runSelfTest({
  browserMode = 'auto',
  allCases = [],
  reportDir = null,
  screenshotsDir = null,
} = {}) {
  const startAll = Date.now();
  const stageRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'cc-e2e-selftest-'));
  const effectiveReportDir = reportDir || path.join(stageRoot, 'reports');
  const effectiveScreenshotsDir = screenshotsDir || path.join(stageRoot, 'screenshots');
  const assets = createTempAssets();

  let browserBundle = null;
  let server = null;

  try {
    // Verify 200-case registry integrity first
    const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
    const seenIds = new Set();
    for (const c of allCases) {
      assert(!seenIds.has(c.id), `Duplicate case ID in registry: ${c.id}`);
      seenIds.add(c.id);
      counts[c.tier] = (counts[c.tier] || 0) + 1;
    }
    assert.strictEqual(counts[1], 85, `Expected 85 Tier 1 cases, got ${counts[1]}`);
    assert.strictEqual(counts[2], 85, `Expected 85 Tier 2 cases, got ${counts[2]}`);
    assert.strictEqual(counts[3], 20, `Expected 20 Tier 3 cases, got ${counts[3]}`);
    assert.strictEqual(counts[4], 10, `Expected 10 Tier 4 cases, got ${counts[4]}`);
    assert.strictEqual(allCases.length, 200, `Expected 200 total cases, got ${allCases.length}`);

    const { positiveDir, negativeDir } = stageSelfTestFixtures(stageRoot);
    const positiveIndexPath = path.join(positiveDir, 'index.html');
    const positiveFileUrl = pathToFileURL(positiveIndexPath).href;

    server = await startStaticServer(stageRoot);
    const positiveHttpUrl = `${server.origin}/${encodeURIComponent('校园圈测试')}/style-probe/index.html`;

    browserBundle = await launchBrowser(browserMode);
    const { browser, meta: browserMeta } = browserBundle;

    const checks = [];
    const modes = [
      { deliveryMode: 'file', url: positiveFileUrl, httpOrigin: null },
      { deliveryMode: 'http', url: positiveHttpUrl, httpOrigin: server.origin },
    ];
    const vpList = [VIEWPORTS.desktop, VIEWPORTS.mobile];

    // Positive Suite across BOTH file:/// and http://127.0.0.1 in BOTH Desktop & Mobile
    for (const m of modes) {
      for (const vp of vpList) {
        const checkId = `selftest.positive.${m.deliveryMode}.${vp.key}`;
        const t0 = Date.now();
        const { context } = await createFreshContext(browser, vp.key);
        const page = await context.newPage();
        const auditor = attachPageAuditor(page, { httpOrigin: m.httpOrigin });
        const errors = [];
        let auditSummary = null;
        let shotPath = null;

        try {
          await page.goto(m.url, { waitUntil: 'load' });
          await clearBrowserStorageSafely(page);
          await page.reload({ waitUntil: 'load' });

          // Exercise opaque-box locators on positive probe
          await L.filterByTag(page, /学习打卡/);
          assert.strictEqual((await L.getVisibleCards(page)).length, 1);
          await L.resetFilters(page);
          assert.strictEqual((await L.getVisibleCards(page)).length, 2);

          await L.clickLike((await L.getVisibleCards(page))[0]);
          await L.ratePost((await L.getVisibleCards(page))[0], 5);

          const composer = await L.openComposer(page);
          const ta = await L.getComposerTextarea(composer);
          await ta.fill('自检上传图文测试动态');
          const fileInput = composer.locator('input[type="file"]').first();
          await fileInput.setInputFiles(assets.photoPng1);
          await page.waitForTimeout(80);
          await L.submitComposer(composer);
          assert.strictEqual((await L.getVisibleCards(page)).length, 3);

          // Test localStorage isolation across fresh contexts
          const lsVal = await page.evaluate(() => Boolean(window.localStorage.getItem('cc_selftest_state')));
          assert.strictEqual(lsVal, true, 'State should persist to localStorage');

          // Logout + re-login check
          await L.logout(page);
          await L.loginWithCredentials(page, '20240801', '123456');

          shotPath = path.join(
            effectiveScreenshotsDir,
            `selftest-${m.deliveryMode}-${vp.key}.png`
          );
          await captureScreenshot(page, shotPath);
          const stat = fs.statSync(shotPath);
          assert(stat.size > 1000, `Screenshot file too small: ${stat.size} bytes`);

          const auditResult = await runFullAudit(page, auditor, {
            expectedViewportWidth: vp.viewport.width,
          });
          auditSummary = auditResult.summary;
          if (!auditResult.passed) {
            errors.push(...auditResult.failures);
          }
        } catch (err) {
          errors.push(err.message || String(err));
        } finally {
          auditor.detach();
          await context.close();
        }

        checks.push({
          id: checkId,
          tier: 'self-test',
          style: 'probe',
          deliveryMode: m.deliveryMode,
          viewport: vp.name,
          status: errors.length === 0 ? 'passed' : 'failed',
          durationMs: Date.now() - t0,
          audit: auditSummary,
          errors,
          screenshotPath: shotPath,
        });
      }
    }

    // Verify fresh browser.newContext() has isolated localStorage even on file:///
    {
      const { context: isoCtx } = await createFreshContext(browser, 'desktop');
      const isoPage = await isoCtx.newPage();
      await isoPage.goto(positiveFileUrl, { waitUntil: 'domcontentloaded' });
      const leaked = await isoPage.evaluate(() => window.localStorage.getItem('cc_selftest_state'));
      await isoCtx.close();
      assert.strictEqual(leaked, null, 'Fresh BrowserContext must not leak localStorage from prior context');
    }

    // 6 Negative Probes
    const negativeProbes = [];

    async function runNegProbe(id, expectedSignal, fileName, viewportKey, deliveryMode, verifyFn) {
      const { context, viewportMeta } = await createFreshContext(browser, viewportKey);
      const page = await context.newPage();
      const targetUrl =
        deliveryMode === 'http'
          ? `${server.origin}/neg-probes/${fileName}`
          : pathToFileURL(path.join(negativeDir, fileName)).href;
      const auditor = attachPageAuditor(page, {
        httpOrigin: deliveryMode === 'http' ? server.origin : null,
      });
      try {
        await page.goto(targetUrl, { waitUntil: 'load' });
        const result = await runFullAudit(page, auditor, {
          expectedViewportWidth: viewportMeta.viewport.width,
        });
        const check = verifyFn(result);
        negativeProbes.push({
          id,
          expectedSignal,
          detected: Boolean(check.ok),
          status: check.ok ? 'passed' : 'failed',
          details: check.details,
        });
        assert(check.ok, `Negative probe ${id} failed to trigger expected signal (${expectedSignal}): ${check.details}`);
      } finally {
        auditor.detach();
        await context.close();
      }
    }

    await runNegProbe(
      'neg_broken_img',
      'brokenImages > 0 && (localRequestFailed > 0 || localBadResponses > 0)',
      'neg_broken_img.html',
      'desktop',
      'http',
      (r) => ({
        ok:
          r.dom.brokenImages.length > 0 &&
          (r.events.localRequestFailed.length > 0 || r.events.localBadResponses.length > 0),
        details: `brokenImages=${r.dom.brokenImages.length}, badResponses=${r.events.localBadResponses.length}, reqFailed=${r.events.localRequestFailed.length}`,
      })
    );

    await runNegProbe(
      'neg_console_error',
      'consoleErrors.length > 0',
      'neg_console_error.html',
      'desktop',
      'file',
      (r) => ({
        ok: r.events.consoleErrors.length > 0,
        details: `consoleErrors=${r.events.consoleErrors.length}`,
      })
    );

    await runNegProbe(
      'neg_page_error',
      'pageErrors.length > 0',
      'neg_page_error.html',
      'desktop',
      'file',
      (r) => ({
        ok: r.events.pageErrors.length > 0,
        details: `pageErrors=${r.events.pageErrors.length}`,
      })
    );

    // Check horizontal overflow on BOTH Desktop (1440x900) and Mobile (390x844, isMobile: true)
    await runNegProbe(
      'neg_horizontal_overflow_desktop',
      'overflow.hasOverflow === true (desktop 1440x900)',
      'neg_horizontal_overflow_desktop.html',
      'desktop',
      'file',
      (r) => ({
        ok: r.dom.overflow.hasOverflow === true,
        details: `scrollWidth=${r.dom.overflow.scrollWidth}, limit=${r.dom.overflow.limit}`,
      })
    );

    await runNegProbe(
      'neg_horizontal_overflow_mobile',
      'overflow.hasOverflow === true (mobile 390x844 isMobile:true)',
      'neg_horizontal_overflow_mobile.html',
      'mobile',
      'file',
      (r) => ({
        ok: r.dom.overflow.hasOverflow === true,
        details: `scrollWidth=${r.dom.overflow.scrollWidth}, innerWidth=${r.dom.overflow.innerWidth}, clientWidth=${r.dom.overflow.clientWidth}, limit=${r.dom.overflow.limit}`,
      })
    );

    await runNegProbe(
      'neg_overlapping_controls',
      'overlaps.length > 0',
      'neg_overlapping_controls.html',
      'desktop',
      'file',
      (r) => ({
        ok: r.dom.overlaps.length > 0,
        details: `overlaps=${r.dom.overlaps.length}`,
      })
    );

    await runNegProbe(
      'neg_zero_svg',
      'zeroMedia.length > 0',
      'neg_zero_svg.html',
      'desktop',
      'file',
      (r) => ({
        ok: r.dom.zeroMedia.length > 0,
        details: `zeroMedia=${r.dom.zeroMedia.length}`,
      })
    );

    const passedCount = checks.filter((c) => c.status === 'passed').length;
    const failedCount = checks.length - passedCount;
    const negFailed = negativeProbes.filter((p) => p.status !== 'passed').length;

    const report = {
      runId: formatIsoRunId(),
      mode: 'self-test',
      browser: browserMeta,
      filters: { tier: 'self-test', style: 'probe', mode: 'both', viewport: 'both' },
      registrySummary: counts,
      summary: {
        total: checks.length,
        passed: passedCount,
        failed: failedCount,
        negativeTotal: negativeProbes.length,
        negativeDetected: negativeProbes.length - negFailed,
        durationMs: Date.now() - startAll,
      },
      checks,
      negativeProbes,
    };

    const written = writeReports(effectiveReportDir, report);
    return {
      ok: failedCount === 0 && negFailed === 0,
      report,
      reportPaths: reportDir ? written : null,
      cleanupNote: reportDir ? 'retained user reportDir' : 'cleaned temp stageRoot',
    };
  } finally {
    assets.cleanup();
    if (browserBundle && browserBundle.browser) {
      await browserBundle.browser.close().catch(() => {});
    }
    if (server) {
      await server.close().catch(() => {});
    }
    try {
      fs.rmSync(stageRoot, { recursive: true, force: true });
    } catch {
      // Best-effort cleanup
    }
  }
}

module.exports = {
  runSelfTest,
};
