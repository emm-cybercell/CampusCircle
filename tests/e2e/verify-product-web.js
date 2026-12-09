#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { launchBrowser, createFreshContext } = require('./lib/browser');
const { startStaticServer } = require('./lib/static-server');

const WORKSPACE_ROOT = path.resolve(__dirname, '..', '..');
const WEB_ROOT = path.join(WORKSPACE_ROOT, '前端演示');
const ENTRY_HTML = path.join(WEB_ROOT, 'index.html');
const SHOTS_DIR = 'C:/Users/emm/.gemini/antigravity/brain/b2a92e7c-3d30-42d6-ab6f-76c2dd041e14/verify_shots';

const FORBIDDEN_TERMS = [
  '模拟 AI 超时降级',
  '重置演示数据',
  '软工2401',
  '多元记录',
  '课堂汇报演示台',
  '提词卡',
  '预设图片',
  '预设视频',
  '示范同学',
  '40302',
  'DFA',
  'HISTORY_FALLBACK',
  'A1 ',
  'A2 ',
  'A3 ',
  'A4 ',
  'Editorial Campus Rose',
  'TODO',
  'Mock',
  'Demo',
  'Lorem',
];

function assert(cond, msg) {
  if (!cond) {
    throw new Error(msg);
  }
}

async function runModeChecks({ browser, url, modeLabel, saveShots }) {
  const results = [];

  async function testCase(name, fn) {
    try {
      await fn();
      results.push({ name: `[${modeLabel}] ${name}`, passed: true });
      console.log(`  PASS  [${modeLabel}] ${name}`);
    } catch (err) {
      results.push({ name: `[${modeLabel}] ${name}`, passed: false, error: err.message });
      console.error(`  FAIL  [${modeLabel}] ${name}: ${err.message}`);
    }
  }

  // 1. Desktop (1440x900)
  {
    const { context } = await createFreshContext(browser, 'desktop');
    const page = await context.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => pageErrors.push(err.message));

    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(300);

    await testCase('Desktop layout, pure images, title-only cards & forbidden copy scan', async () => {
      const audit = await page.evaluate((forbidden) => {
        const isVis = (el) => {
          if (!el) return false;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };

        const bodyText = document.body.innerText || '';
        const hits = forbidden.filter((w) => bodyText.includes(w));

        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;

        const sidebarVis = isVis(document.querySelector('.desktop-sidebar'));
        const mobileTabVis = isVis(document.getElementById('mobileTabBar'));
        const topBarRect = document.getElementById('topBar').getBoundingClientRect();
        const cols = Array.from(document.querySelectorAll('#masonryGrid .masonry-col')).filter(isVis);

        const brokenImgs = Array.from(document.querySelectorAll('img')).filter((img) => {
          if (!isVis(img)) return false;
          return !img.complete || img.naturalWidth === 0;
        }).map((img) => img.getAttribute('src'));

        // Pure cover check: no text inside .post-card-media
        const mediaTextLeaks = Array.from(document.querySelectorAll('#masonryGrid .post-card-media'))
          .filter((m) => (m.innerText || '').trim().length > 0)
          .length;

        // Title-only card check: card has .post-card-title <= 2 lines & does NOT expose full body text on image card
        const cardTitles = Array.from(document.querySelectorAll('#masonryGrid .post-card-title'));
        const tallTitle = cardTitles.find((t) => {
          const cs = getComputedStyle(t);
          const lh = parseFloat(cs.lineHeight) || 20;
          return t.getBoundingClientRect().height > lh * 2.4;
        });

        return {
          hits,
          overflow,
          sidebarVis,
          mobileTabVis,
          topBarH: Math.round(topBarRect.height),
          colCount: cols.length,
          cardCount: document.querySelectorAll('#masonryGrid .post-card').length,
          brokenImgs,
          mediaTextLeaks,
          hasTallTitle: Boolean(tallTitle),
        };
      }, FORBIDDEN_TERMS);

      assert(audit.hits.length === 0, `Forbidden UI copy found: ${audit.hits.join(', ')}`);
      assert(!audit.overflow, 'Desktop horizontal overflow detected');
      assert(audit.sidebarVis, 'Desktop sidebar should be visible');
      assert(!audit.mobileTabVis, 'Mobile bottom tab bar must be hidden on Desktop');
      assert(audit.topBarH <= 72, `Topbar height too tall: ${audit.topBarH}px`);
      assert(audit.colCount === 4, `Expected 4 masonry columns at 1440px, got ${audit.colCount}`);
      assert(audit.cardCount >= 16, `Expected >= 16 rich feed cards, got ${audit.cardCount}`);
      assert(audit.brokenImgs.length === 0, `Broken images: ${audit.brokenImgs.join(', ')}`);
      assert(audit.mediaTextLeaks === 0, `Cover image contains unexpected text overlay`);
      assert(!audit.hasTallTitle, 'Card title exceeded 2-line clamp height');
      assert(consoleErrors.length === 0 && pageErrors.length === 0, `Runtime errors: ${consoleErrors.concat(pageErrors).join(' | ')}`);

      if (saveShots) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-feed.png') });
      }
    });

    await testCase('Desktop filter popover, search, detail split-view, rating, favorite & comment', async () => {
      const totalFeedCount = await page.locator('#masonryGrid .post-card').count();
      await page.click('#filterTriggerBtn');
      await page.waitForSelector('#filterPanel:not([hidden])');
      if (saveShots) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-filter-popover.png') });
      }
      await page.click('#filterTagsGrid [data-filter-tag="#学习打卡"]');
      await page.click('#filterApplyBtn');
      await page.waitForTimeout(150);
      const filteredCount = await page.locator('#masonryGrid .post-card').count();
      assert(
        filteredCount >= 1 && filteredCount < totalFeedCount,
        `Filtered count unexpected: ${filteredCount} (totalFeedCount=${totalFeedCount})`
      );

      await page.click('#clearAllFiltersBtn');
      await page.waitForTimeout(150);

      // Search
      await page.fill('#searchInput', '图书馆');
      await page.press('#searchInput', 'Enter');
      await page.waitForTimeout(150);
      const searchCount = await page.locator('#masonryGrid .post-card').count();
      assert(searchCount >= 1, 'Search for 图书馆 should return >= 1 result');
      await page.click('#searchClearBtn');
      await page.waitForTimeout(150);

      // Open detail split-pane
      await page.locator('#masonryGrid .post-card').first().click();
      await page.waitForSelector('#detailModal:not([hidden])');
      const detailHasBody = await page.evaluate(() => {
        const t = document.querySelector('#detailDialog .detail-title')?.textContent?.trim() || '';
        const b = document.querySelector('#detailDialog .detail-body')?.textContent?.trim() || '';
        return t.length > 0 && b.length >= t.length;
      });
      assert(detailHasBody, 'Detail modal must display both title and full body text');

      // Favorite toggle in detail (R4)
      const favPostTitle = await page.locator('#detailDialog .detail-title').textContent();
      const favBefore = await page.locator('#detailFavoriteBtn').textContent();
      await page.click('#detailFavoriteBtn');
      await page.waitForTimeout(120);
      const favAfter = await page.locator('#detailFavoriteBtn').textContent();
      assert(favBefore !== favAfter, 'Favorite button label/count should update immediately');
      if (!favAfter.includes('已收藏')) {
        await page.click('#detailFavoriteBtn');
        await page.waitForTimeout(100);
      }

      // Rate 5 stars & submit comment
      await page.locator('#detailDialog [data-rate-score="5"]').click();
      await page.fill('#detailCommentInput', '桌面端 Apple UI 详情测试评论');
      await page.click('#detailCommentForm button[type="submit"]');
      await page.waitForTimeout(150);
      const cmtPresent = await page.evaluate(() => document.querySelector('#detailDialog').innerText.includes('桌面端 Apple UI 详情测试评论'));
      assert(cmtPresent, 'Submitted comment should render immediately');

      if (saveShots) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'desktop-detail-split.png') });
      }
      await page.click('#detailDialog .detail-desktop-close');

      // R4: Verify favorite/liked/commented interaction records sync in Profile
      await page.click('.side-nav-item[data-view="profile"]');
      await page.waitForTimeout(120);
      await page.click('#profileInteractionTabs [data-inter-tab="favorited"]');
      await page.waitForTimeout(100);
      const favSyncText = await page.locator('#profileInteractionList').innerText();
      assert(favSyncText.includes((favPostTitle || '').trim()), 'Favorited post must sync into 个人 -> 收藏');

      await page.click('#profileInteractionTabs [data-inter-tab="liked"]');
      await page.waitForTimeout(80);
      assert((await page.locator('#profileInteractionList .interactions-row').count()) >= 1, '赞过 list should show liked posts');

      await page.click('#profileInteractionTabs [data-inter-tab="commented"]');
      await page.waitForTimeout(80);
      const cmtSyncText = await page.locator('#profileInteractionList').innerText();
      assert(cmtSyncText.includes('桌面端 Apple UI 详情测试评论'), 'Commented post must sync into 个人 -> 评论过');

      await page.click('.side-nav-item[data-view="feed"]');
      await page.waitForTimeout(100);
    });

    await testCase('R1 Dark Mode toggle, surface/text contrast & persistence', async () => {
      await page.click('#themeToggleBtn');
      await page.waitForTimeout(120);
      const darkState = await page.evaluate(() => {
        const htmlTheme = document.documentElement.dataset.theme;
        const bodyBg = getComputedStyle(document.body).backgroundColor;
        const bodyColor = getComputedStyle(document.body).color;
        const sidebarBg = getComputedStyle(document.querySelector('.desktop-sidebar')).backgroundColor;
        let stored = '';
        try {
          stored = localStorage.getItem('campuscircle_theme') || '';
        } catch {
          stored = '';
        }
        return { htmlTheme, bodyBg, bodyColor, sidebarBg, stored };
      });
      assert(darkState.htmlTheme === 'dark', `Expected data-theme="dark", got "${darkState.htmlTheme}"`);
      assert(darkState.bodyBg === 'rgb(0, 0, 0)', `Expected dark body background rgb(0, 0, 0), got ${darkState.bodyBg}`);
      assert(darkState.bodyColor === 'rgb(245, 245, 247)', `Expected light text rgb(245, 245, 247), got ${darkState.bodyColor}`);

      if (modeLabel === 'http') {
        assert(darkState.stored === 'dark', 'Theme should persist to localStorage');
        await page.reload({ waitUntil: 'load' });
        await page.waitForTimeout(200);
        const persisted = await page.evaluate(() => document.documentElement.dataset.theme);
        assert(persisted === 'dark', 'Dark mode must persist across page reload');
      }

      // Regression (Gate 2): Dark mode active filter pill specificity & detail dark contrast
      await page.click('#filterTriggerBtn');
      await page.waitForSelector('#filterPanel:not([hidden])');
      await page.click('#filterTagsGrid [data-filter-tag="#学习打卡"]');
      await page.click('#filterApplyBtn');
      await page.waitForTimeout(260);
      const filterBtnDarkAudit = await page.evaluate(() => {
        const btn = document.getElementById('filterTriggerBtn');
        const cs = getComputedStyle(btn);
        return {
          hasActive: btn.classList.contains('has-active'),
          color: cs.color,
          bg: cs.backgroundColor,
        };
      });
      assert(filterBtnDarkAudit.hasActive, '#filterTriggerBtn must have .has-active when filter applied');
      assert(
        filterBtnDarkAudit.color === 'rgb(10, 132, 255)' &&
          filterBtnDarkAudit.bg.includes('10, 132, 255'),
        `Dark mode #filterTriggerBtn.has-active overridden: color=${filterBtnDarkAudit.color}, bg=${filterBtnDarkAudit.bg}`
      );
      await page.click('#clearAllFiltersBtn');
      await page.waitForTimeout(100);

      // Open a TEXT post in Dark Mode to verify .star-btn contrast >= 3.0 & .detail-text-poster dark surface
      const textCard = page.locator('#masonryGrid .post-card:has(.post-card-text-title)').first();
      await textCard.click();
      await page.waitForSelector('#detailModal:not([hidden])');
      const darkDetailAudit = await page.evaluate(() => {
        const parseRgb = (str) => {
          const m = String(str || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
          return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
        };
        const lum = (rgb) => {
          const toLin = (c) => {
            const s = c / 255;
            return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
          };
          return 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2]);
        };
        const contrastRatio = (a, b) => {
          const l1 = lum(a);
          const l2 = lum(b);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        };
        const unselectedStar = document.querySelector('#detailDialog .star-btn:not(.is-active)');
        const starRgb = unselectedStar ? parseRgb(getComputedStyle(unselectedStar).color) : null;
        const starContrast = starRgb ? contrastRatio(starRgb, [28, 28, 30]) : 0;

        const poster = document.querySelector('#detailDialog .detail-text-poster');
        const posterCs = poster ? getComputedStyle(poster) : null;
        const posterBgStr = posterCs ? `${posterCs.backgroundImage} ${posterCs.backgroundColor}` : '';
        const rgbMatches = Array.from(posterBgStr.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)).map((m) => [
          Number(m[1]),
          Number(m[2]),
          Number(m[3]),
        ]);
        const posterIsDark = rgbMatches.length > 0 && rgbMatches.every(([r, g, b]) => r <= 60 && g <= 60 && b <= 60);
        return { starColor: unselectedStar ? getComputedStyle(unselectedStar).color : '', starContrast, posterBgStr, posterIsDark };
      });
      assert(
        darkDetailAudit.starContrast >= 3.0,
        `Unselected .star-btn contrast in dark mode too low: ${darkDetailAudit.starContrast.toFixed(2)} (${darkDetailAudit.starColor})`
      );
      assert(darkDetailAudit.posterIsDark, `.detail-text-poster in dark mode must use dark surface: ${darkDetailAudit.posterBgStr}`);
      await page.click('#detailDialog .detail-desktop-close');
      await page.waitForTimeout(80);

      // Toggle back to light via Profile switch
      await page.click('.side-nav-item[data-view="profile"]');
      await page.waitForTimeout(100);
      await page.click('#profileThemeSwitch');
      await page.waitForTimeout(100);
      const lightTheme = await page.evaluate(() => document.documentElement.dataset.theme);
      assert(lightTheme === 'light', `Expected toggle back to light, got "${lightTheme}"`);
      await page.click('.side-nav-item[data-view="feed"]');
      await page.waitForTimeout(100);
    });

    await testCase('R2 Desktop Messages, Notifications, Follow toggle & 1-on-1 DM', async () => {
      await page.click('.side-nav-item[data-view="messages"]');
      await page.waitForTimeout(150);
      const msgText = await page.locator('#messagesContainer').innerText();
      assert(
        msgText.includes('关注了你') &&
          msgText.includes('赞了你的动态') &&
          msgText.includes('收藏了你的动态') &&
          msgText.includes('评论了你的动态') &&
          msgText.includes('回复了你的评论'),
        'Messages view should display all notification types (FOLLOW/LIKE/FAVORITE/COMMENT/REPLY)'
      );

      // Follow tab toggle
      await page.click('#messagesTabs [data-msg-tab="FOLLOW"]');
      await page.waitForTimeout(100);
      const firstFollowBtn = page.locator('#messagesContainer [data-toggle-follow]').first();
      const followBefore = (await firstFollowBtn.textContent()).trim();
      await firstFollowBtn.click();
      await page.waitForTimeout(100);
      const followAfter = (await page.locator('#messagesContainer [data-toggle-follow]').first().textContent()).trim();
      assert(followBefore !== followAfter, `Follow button should toggle (${followBefore} -> ${followAfter})`);
      // Restore follow state
      await page.locator('#messagesContainer [data-toggle-follow]').first().click();
      await page.waitForTimeout(80);

      // DM tab: select peer u3 (has unread), verify unread clears & send message
      await page.click('#messagesTabs [data-msg-tab="DM"]');
      await page.waitForTimeout(120);
      await page.click('[data-select-peer="u3"]');
      await page.waitForTimeout(150);
      const unreadU3AfterOpen = await page.locator('[data-select-peer="u3"] .nav-badge').count();
      assert(unreadU3AfterOpen === 0, 'Opening u3 DM thread must clear u3 unread badge');

      await page.fill('#dmMessageInput', '周末银杏大道见，记得带相机');
      await page.click('#dmSendBtn');
      await page.waitForTimeout(150);
      const chatHtml = await page.locator('#dmMessagesScroll').innerText();
      assert(chatHtml.includes('周末银杏大道见，记得带相机'), 'Sent DM message bubble must append immediately');
    });

    await testCase('Desktop publish post with title + body + AI tools, R3 Private/Restore/Draft, Circle, Profile', async () => {
      await page.click('#desktopPublishBtn');
      await page.waitForSelector('#composeModal:not([hidden])');
      await page.fill('#composeTitle', '周末图书馆旁银杏漫步随记');
      await page.fill('#composeContent', '晴天下午在图书馆南侧石板路散步，金黄银杏叶在阳光下特别治愈。');
      await page.click('#aiPolishBtn');
      await page.click('#adoptPolishBtn');
      await page.click('#aiTagsBtn');
      await page.locator('#aiOutputCard [data-adopt-ai-tag]').first().click();
      await page.click('#aiPrecheckBtn');
      await page.click('#composeMediaTabs [data-media="TEXT"]');
      await page.click('#composeSubmitBtn');
      await page.waitForTimeout(180);

      const hasNewTitle = await page.evaluate(() =>
        Array.from(document.querySelectorAll('#masonryGrid .post-card-text-title')).some((el) => el.textContent.includes('周末图书馆旁银杏漫步随记'))
      );
      assert(hasNewTitle, 'Published post title should appear in Feed');

      // Circle -> Mine (R3 Private, Restore, Drafts + R5 Summary) -> Profile
      await page.click('.side-nav-item[data-view="circle"]');
      await page.waitForTimeout(100);
      assert((await page.locator('#circleMembersPanel .panel-row').count()) >= 4, 'Circle should list all 4 members');

      await page.click('.side-nav-item[data-view="mine"]');
      await page.waitForTimeout(120);
      assert((await page.locator('#mineListPanel .mine-row').count()) >= 1, 'Mine should list current user posts');

      // R5: #mineSummaryBar standalone single-line check at 1440px
      const deskSummary = await page.evaluate(() => {
        const el = document.getElementById('mineSummaryBar');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        const lineCount = range.getClientRects().length;
        return { text: (el.textContent || '').trim(), height: r.height, width: r.width, lineCount };
      });
      assert(deskSummary && /^共 \d+ 条 · 管理动态状态与申诉记录$/.test(deskSummary.text), `Unexpected summary text: ${deskSummary && deskSummary.text}`);
      assert(deskSummary.lineCount === 1 && deskSummary.height <= 42, `Summary bar wrapped/too tall on desktop: height=${deskSummary.height}px, lines=${deskSummary.lineCount}`);

      // R3: Toggle a published post to PRIVATE
      const visBtn = page.locator('#mineListPanel [data-toggle-vis][data-next-vis="PRIVATE"]').first();
      const targetVisId = await visBtn.getAttribute('data-toggle-vis');
      await visBtn.click();
      await page.waitForTimeout(120);
      await page.click('#mineStatusTabs [data-status="PRIVATE"]');
      await page.waitForTimeout(100);
      assert(
        (await page.locator(`#mineListPanel [data-toggle-vis="${targetVisId}"][data-next-vis="PUBLIC"]`).count()) === 1,
        'Private post should appear under 仅私密 tab'
      );
      await page.click('.side-nav-item[data-view="feed"]');
      await page.waitForTimeout(100);
      assert(
        (await page.locator(`#masonryGrid .post-card[data-post-id="${targetVisId}"]`).count()) === 0,
        'Private post must be hidden from public Feed'
      );

      // R3: Delete & Restore
      await page.click('.side-nav-item[data-view="mine"]');
      await page.waitForTimeout(100);
      await page.click('#mineStatusTabs [data-status="ALL"]');
      await page.waitForTimeout(100);
      const delBtn = page.locator('#mineListPanel [data-del-post]').first();
      const delId = await delBtn.getAttribute('data-del-post');
      await delBtn.click();
      await page.waitForTimeout(100);
      await page.click('#mineStatusTabs [data-status="DELETED"]');
      await page.waitForTimeout(100);
      const restoreBtn = page.locator(`#mineListPanel [data-restore-post="${delId}"]`);
      assert((await restoreBtn.count()) === 1, 'Deleted post must appear in 已删除 tab with 恢复 button');
      await restoreBtn.click();
      await page.waitForTimeout(100);
      assert((await page.locator(`#mineListPanel [data-restore-post="${delId}"]`).count()) === 0, 'Restored post must leave 已删除 tab');

      // R3: Draft Box (seeded + save new + publish/delete)
      await page.click('#mineStatusTabs [data-status="DRAFT"]');
      await page.waitForTimeout(100);
      assert((await page.locator('#mineListPanel .mine-row').count()) >= 2, 'Draft box should have >= 2 seeded drafts');
      await page.click('#desktopPublishBtn');
      await page.waitForSelector('#composeModal:not([hidden])');
      await page.fill('#composeTitle', '自动化草稿箱测试记录');
      await page.fill('#composeContent', '验证草稿保存、继续编辑与删除发布闭环');
      await page.click('#composeSaveDraftBtn');
      await page.waitForTimeout(150);
      const draftPanelTxt = await page.locator('#mineListPanel').innerText();
      assert(draftPanelTxt.includes('自动化草稿箱测试记录'), 'Saved draft should appear in 草稿箱');
      await page.locator('#mineListPanel [data-del-draft]').first().click();
      await page.waitForTimeout(100);

      await page.click('.side-nav-item[data-view="profile"]');
      await page.waitForTimeout(100);
      assert(await page.isVisible('#deskSaveProfileBtn'), 'Desktop Profile panel should be visible');
    });

    await context.close();
  }

  // 2. Mobile (390x844 & 360x844)
  {
    const { context } = await createFreshContext(browser, 'mobile');
    const page = await context.newPage();
    const consoleErrors = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(url, { waitUntil: 'load' });
    await page.waitForTimeout(300);

    await testCase('Mobile tailored layout: 5-slot symmetric bottom tabbar, compact topbar, 2-col masonry', async () => {
      const mAudit = await page.evaluate((forbidden) => {
        const isVis = (el) => {
          if (!el) return false;
          const cs = getComputedStyle(el);
          if (cs.display === 'none' || cs.visibility === 'hidden' || cs.opacity === '0') return false;
          const r = el.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        };
        const hits = forbidden.filter((w) => (document.body.innerText || '').includes(w));
        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
        const sidebarVis = isVis(document.querySelector('.desktop-sidebar'));
        const tabBarVis = isVis(document.getElementById('mobileTabBar'));
        const tabEls = Array.from(document.querySelectorAll('#mobileTabBar .tab-item'));
        const tabRects = tabEls.map((el) => {
          const r = el.getBoundingClientRect();
          const lblEl = el.querySelector(':scope > span:last-child');
          const txt = ((lblEl ? lblEl.innerText : el.innerText) || '').trim();
          const label = el.classList.contains('tab-item-compose') ? '+' : txt;
          return {
            label,
            tabKey: el.getAttribute('data-tab'),
            width: Math.round(r.width * 100) / 100,
            height: Math.round(r.height * 100) / 100,
            centerX: Math.round((r.left + r.right) / 2 * 100) / 100,
          };
        });
        const topBarH = Math.round(document.getElementById('topBar').getBoundingClientRect().height);
        const mobThemeVis = isVis(document.getElementById('mobileThemeToggleBtn'));
        const cols = Array.from(document.querySelectorAll('#masonryGrid .masonry-col')).filter(isVis);
        return {
          hits,
          overflow,
          sidebarVis,
          tabBarVis,
          tabCount: tabEls.length,
          tabRects,
          viewportW: window.innerWidth,
          topBarH,
          mobThemeVis,
          colCount: cols.length,
        };
      }, FORBIDDEN_TERMS);

      assert(mAudit.hits.length === 0, `Mobile forbidden copy: ${mAudit.hits.join(', ')}`);
      assert(!mAudit.overflow, 'Mobile horizontal overflow detected at 390px');
      assert(!mAudit.sidebarVis, 'Desktop sidebar must be hidden on Mobile');
      assert(mAudit.tabBarVis && mAudit.tabCount === 5, `Mobile bottom tabbar must show 5 tabs, got ${mAudit.tabCount}`);
      const order = mAudit.tabRects.map((t) => t.label);
      assert(
        JSON.stringify(order) === JSON.stringify(['发现', '消息', '+', '我的', '个人']),
        `Unexpected 5-tab order: ${JSON.stringify(order)}`
      );
      const expectedSlotW = mAudit.viewportW / 5;
      for (const t of mAudit.tabRects) {
        assert(Math.abs(t.width - expectedSlotW) <= 4, `Tab "${t.label}" width ${t.width}px deviates from ~${expectedSlotW}px`);
      }
      const centerPlus = mAudit.tabRects[2];
      assert(
        Math.abs(centerPlus.centerX - mAudit.viewportW / 2) <= 3,
        `Center '+' button off-center: centerX=${centerPlus.centerX}, half=${mAudit.viewportW / 2}`
      );
      assert(mAudit.mobThemeVis, 'Mobile topbar theme toggle button must be visible');
      assert(mAudit.topBarH <= 64, `Mobile topbar height too tall: ${mAudit.topBarH}px`);
      assert(mAudit.colCount === 2, `Expected 2 masonry columns on Mobile, got ${mAudit.colCount}`);
      assert(consoleErrors.length === 0, `Mobile console errors: ${consoleErrors.join(' | ')}`);

      if (saveShots) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-feed.png') });
      }
    });

    await testCase('Mobile bottom filter sheet, fullscreen detail, Messages, Mine, Profile & 360px wrapping audit', async () => {
      await page.click('#filterTriggerBtn');
      await page.waitForSelector('#filterPanel:not([hidden])');
      const isBottomSheet = await page.evaluate(() => {
        const r = document.getElementById('filterPanel').getBoundingClientRect();
        return r.width >= 385 && r.bottom >= 840;
      });
      assert(isBottomSheet, 'Filter panel should dock to bottom edge on Mobile');
      if (saveShots) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-filter-sheet.png') });
      }
      await page.click('#filterCloseBtn');

      // Mobile fullscreen vertical detail
      await page.locator('#masonryGrid .post-card').first().click();
      await page.waitForSelector('#detailModal:not([hidden])');
      const isFullscreen = await page.evaluate(() => {
        const r = document.getElementById('detailDialog').getBoundingClientRect();
        return r.width >= 388 && r.height >= 840;
      });
      assert(isFullscreen, 'Mobile detail should render fullscreen vertical page');
      if (saveShots) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-detail.png') });
      }
      await page.click('#detailDialog .detail-mobile-back');

      // Mobile 消息 tab
      await page.click('#mobileTabBar [data-tab="messages"]');
      await page.waitForTimeout(150);
      assert(await page.isVisible('#viewMessages'), 'Mobile 消息 tab must show #viewMessages');

      // Mobile 我的 tab (#viewMine + #mineSummaryBar single-line)
      await page.click('#mobileTabBar [data-tab="mine"]');
      await page.waitForTimeout(150);
      assert(await page.isVisible('#viewMine'), 'Mobile 我的 tab must show #viewMine');
      assert(await page.isVisible('#mineSummaryBar'), 'Mobile 我的 tab must show standalone #mineSummaryBar');

      // R5: Narrow 360x844 check for topbar, summary bar, and badges/sub-labels
      await page.setViewportSize({ width: 360, height: 844 });
      await page.waitForTimeout(150);
      const narrowAudit = await page.evaluate(() => {
        const overflow = document.documentElement.scrollWidth > document.documentElement.clientWidth;
        const topBarH = Math.round(document.getElementById('topBar').getBoundingClientRect().height);
        const sumEl = document.getElementById('mineSummaryBar');
        const sumH = sumEl ? Math.round(sumEl.getBoundingClientRect().height) : 0;
        let sumLines = 0;
        if (sumEl) {
          const range = document.createRange();
          range.selectNodeContents(sumEl);
          sumLines = range.getClientRects().length;
        }
        const badBadges = Array.from(document.querySelectorAll('#viewMine .status-badge'))
          .filter((el) => el.getBoundingClientRect().height > 32)
          .map((el) => el.textContent.trim());
        return { overflow, topBarH, sumH, sumLines, badBadges };
      });
      assert(!narrowAudit.overflow, 'Horizontal overflow detected at 360x844');
      assert(narrowAudit.topBarH <= 64, `360px topbar height too tall: ${narrowAudit.topBarH}px`);
      assert(narrowAudit.sumLines === 1 && narrowAudit.sumH > 0 && narrowAudit.sumH <= 42, `360px #mineSummaryBar wrapped: height=${narrowAudit.sumH}px, lines=${narrowAudit.sumLines}`);
      assert(narrowAudit.badBadges.length === 0, `Status badges wrapped at 360px: ${narrowAudit.badBadges.join(', ')}`);

      // Regression (Gate 2): 360x844 flex action buttons & DM header single-line wrapping audit
      await page.click('#mobileTabBar [data-tab="messages"]');
      await page.waitForTimeout(120);
      await page.click('#messagesTabs [data-msg-tab="DM"]');
      await page.waitForTimeout(120);
      await page.locator('#messagesContainer [data-select-peer]').first().click();
      await page.waitForSelector('#dmSendBtn');
      const dm360Audit = await page.evaluate(() => {
        const singleLineInfo = (el) => {
          if (!el) return { exists: false, lines: 0, height: 0 };
          const r = el.getBoundingClientRect();
          const range = document.createRange();
          range.selectNodeContents(el);
          const uniqueLineTops = new Set(
            Array.from(range.getClientRects()).map((rc) => Math.round(rc.top))
          );
          return {
            exists: true,
            lines: uniqueLineTops.size,
            height: Math.round(r.height * 100) / 100,
          };
        };
        return {
          paneActive: Boolean(document.querySelector('#messagesContainer .msg-split-layout.has-active-thread')),
          dmSend: singleLineInfo(document.getElementById('dmSendBtn')),
          dmCircle: singleLineInfo(document.querySelector('#messagesContainer .dm-pane-circle')),
        };
      });
      assert(dm360Audit.paneActive, '360px DM thread should activate #dmPane');
      assert(
        dm360Audit.dmSend.exists && dm360Audit.dmSend.lines === 1 && dm360Audit.dmSend.height <= 46,
        `360px #dmSendBtn wrapped/too tall: lines=${dm360Audit.dmSend.lines}, height=${dm360Audit.dmSend.height}px`
      );
      assert(
        dm360Audit.dmCircle.exists && dm360Audit.dmCircle.lines === 1 && dm360Audit.dmCircle.height <= 24,
        `360px .dm-pane-circle wrapped: lines=${dm360Audit.dmCircle.lines}, height=${dm360Audit.dmCircle.height}px`
      );

      // 360x844 Compose modal #composeAddTagBtn single-line check
      await page.click('#mobileTabBar .tab-item-compose');
      await page.waitForSelector('#composeModal:not([hidden])');
      const composeBtnAudit = await page.evaluate(() => {
        const el = document.getElementById('composeAddTagBtn');
        if (!el) return { exists: false, lines: 0, height: 0 };
        const r = el.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        return { exists: true, lines: range.getClientRects().length, height: Math.round(r.height * 100) / 100 };
      });
      assert(
        composeBtnAudit.exists && composeBtnAudit.lines === 1 && composeBtnAudit.height <= 46,
        `360px #composeAddTagBtn wrapped/too tall: lines=${composeBtnAudit.lines}, height=${composeBtnAudit.height}px`
      );
      await page.click('#composeModal [data-close-modal="composeModal"]');
      await page.waitForTimeout(80);

      // 360x844 Detail comment submit single-line + mobile dark .detail-head check
      await page.click('#mobileTabBar [data-tab="feed"]');
      await page.waitForTimeout(100);
      await page.locator('#masonryGrid .post-card').first().click();
      await page.waitForSelector('#detailModal:not([hidden])');
      const detailSubmitAudit = await page.evaluate(() => {
        const el = document.querySelector('#detailCommentForm button[type="submit"]');
        if (!el) return { exists: false, lines: 0, height: 0 };
        const r = el.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(el);
        return { exists: true, lines: range.getClientRects().length, height: Math.round(r.height * 100) / 100 };
      });
      assert(
        detailSubmitAudit.exists && detailSubmitAudit.lines === 1 && detailSubmitAudit.height <= 46,
        `360px #detailCommentForm submit wrapped/too tall: lines=${detailSubmitAudit.lines}, height=${detailSubmitAudit.height}px`
      );
      await page.click('#detailDialog .detail-mobile-back');
      await page.waitForTimeout(80);

      // Verify mobile .detail-head uses dark surface in Dark Mode
      await page.click('#mobileThemeToggleBtn');
      await page.waitForTimeout(100);
      await page.locator('#masonryGrid .post-card').first().click();
      await page.waitForSelector('#detailModal:not([hidden])');
      const mobileDarkHead = await page.evaluate(() => {
        const head = document.querySelector('#detailDialog .detail-head');
        const bg = head ? getComputedStyle(head).backgroundColor : '';
        const m = bg.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
        const isDark = Boolean(m && Number(m[1]) <= 50 && Number(m[2]) <= 50 && Number(m[3]) <= 50);
        return { bg, isDark };
      });
      assert(mobileDarkHead.isDark, `Mobile .detail-head in dark mode must use dark surface, got ${mobileDarkHead.bg}`);
      await page.click('#detailDialog .detail-mobile-back');
      await page.waitForTimeout(80);
      await page.click('#mobileThemeToggleBtn');
      await page.waitForTimeout(80);

      await page.setViewportSize({ width: 390, height: 844 });
      await page.waitForTimeout(100);

      // Mobile 个人 tab (#viewProfile + #profileContainer + #profileThemeSwitch)
      await page.click('#mobileTabBar [data-tab="profile"]');
      await page.waitForTimeout(150);
      assert(await page.isVisible('#viewProfile'), 'Mobile 个人 tab must show #viewProfile');
      assert(await page.isVisible('#profileContainer'), 'Mobile 个人 tab must show #profileContainer');
      assert(await page.isVisible('#profileThemeSwitch'), 'Mobile 个人 tab must show #profileThemeSwitch');

      // Mobile Dark Mode toggle via #mobileThemeToggleBtn
      await page.click('#mobileThemeToggleBtn');
      await page.waitForTimeout(100);
      assert(
        (await page.evaluate(() => document.documentElement.dataset.theme)) === 'dark',
        'Mobile theme toggle should switch to dark mode'
      );
      await page.click('#mobileThemeToggleBtn');
      await page.waitForTimeout(100);

      if (saveShots) {
        await page.screenshot({ path: path.join(SHOTS_DIR, 'mobile-mine.png') });
      }
    });

    await context.close();
  }

  return results;
}

async function main() {
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const { browser } = await launchBrowser('auto');
  const server = await startStaticServer(WEB_ROOT);
  const allResults = [];

  try {
    const fileUrl = pathToFileURL(ENTRY_HTML).href;
    const httpUrl = `${server.origin}/index.html`;

    const r1 = await runModeChecks({ browser, url: httpUrl, modeLabel: 'http', saveShots: true });
    const r2 = await runModeChecks({ browser, url: fileUrl, modeLabel: 'file', saveShots: false });
    allResults.push(...r1, ...r2);
  } finally {
    await browser.close();
    await server.close();
  }

  const passed = allResults.filter((r) => r.passed).length;
  const failed = allResults.length - passed;
  console.log(`[verify-product-web] total=${allResults.length} passed=${passed} failed=${failed}`);
  if (failed > 0) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
