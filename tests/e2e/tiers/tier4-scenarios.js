'use strict';

const assert = require('assert');
const L = require('../lib/locators');
const { assertPageHealthy } = require('../lib/auditor');

function getTier4Cases() {
  return [
    {
      id: 'T4-01',
      tier: 4,
      feature: 'F1+F2+F3+F5',
      scope: 'style',
      title: '新同学入圈：登录、改密、传头像与资料完善全流程',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        await L.logout(page);
        await L.loginWithCredentials(page, '20240801', '123456');
        const pwScope = await L.openPasswordModal(page);
        await L.fillPasswordForm(pwScope, '123456', 'Freshman26', 'Freshman26');
        await L.closeDialog(page);
        await L.logout(page);
        await L.loginWithCredentials(page, '20240801', 'Freshman26');

        const profScope = await L.openProfileModal(page);
        const nick = await L.findFirstVisible(profScope, [(r) => r.getByLabel(/昵称/i), (r) => r.getByPlaceholder(/昵称/i)]);
        await nick.fill('林知夏·新入圈');
        const fileInput = profScope.locator('input[type="file"]').first();
        if ((await fileInput.count()) > 0) await fileInput.setInputFiles(assets.avatarPng);
        await L.clickFirstVisible(profScope, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        await L.closeDialog(page);
        await L.ensureHomeFeed(page);
        assert.match(await page.locator('body').innerText(), /林知夏·新入圈/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-01' });
      },
    },
    {
      id: 'T4-02',
      tier: 4,
      feature: 'F4+F6+F10+F13+F14+F15+F16',
      scope: 'style',
      title: '校园十佳歌手/团建多图长文 AI 辅助创作全流程',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('今晚校园十佳歌手大赛现场太燃了，我们班同学合唱超精彩');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /活泼/i }), (r) => r.getByRole('radio', { name: /活泼/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /采纳|使用此文案|应用/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /全部采纳|确认标签|采纳/i })]);
        const imgInput = scope.locator('input[type="file"]').first();
        if ((await imgInput.count()) > 0) {
          const isMultiple = await imgInput.evaluate((el) => el.hasAttribute('multiple'));
          await imgInput.setInputFiles(isMultiple ? [assets.photoPng1, assets.photoPng2] : assets.photoPng1);
        }
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /十佳歌手/);
        assert(card, 'AI-assisted multi-image post must publish to feed');
        const detail = await L.openPostDetail(page, card);
        assert((await detail.locator('img').count()) >= 1);
        await L.closeDialog(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-02' });
      },
    },
    {
      id: 'T4-03',
      tier: 4,
      feature: 'F4+F6+CC1+CC2',
      scope: 'style',
      title: '校园短视频分享：上传、转码过渡与交互播放',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('实验室项目路演短视频记录_T403');
        const preset = await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /预设视频|校园视频|示例视频|添加视频/i })]);
        if (!preset) await scope.locator('input[type="file"]').last().setInputFiles(assets.videoMp4);
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_T403/);
        assert(card, 'Video card must appear');
        await card.getByText(/就绪|可播放|播放/).first().waitFor({ state: 'visible', timeout: 6000 });
        const detail = await L.openPostDetail(page, card);
        await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /播放|Play/i })]);
        await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /暂停|Pause/i })]);
        await L.closeDialog(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-03' });
      },
    },
    {
      id: 'T4-04',
      tier: 4,
      feature: 'F1+F7+F8+F9+F6',
      scope: 'style',
      title: '跨同学社交互动：点赞、1-5星评分覆写与朋友圈回复',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        await L.clickLike(card);
        await L.ratePost(card, 4);
        let detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '同学A主评论_T404');
        await L.closeDialog(page);

        await L.switchDemoAccount(page, /陈屿|沈砚|周沐|20240802/);
        const cardB = (await L.getVisibleCards(page))[0];
        await L.clickLike(cardB);
        await L.ratePost(cardB, 2);
        const s2 = await L.getRatingStats(cardB);
        await L.ratePost(cardB, 5);
        const s5 = await L.getRatingStats(cardB);
        if (s2.voters !== null && s5.voters !== null) {
          assert.strictEqual(s5.voters, s2.voters, 'Overwrite rating must not duplicate voter count');
        }
        detail = await L.openPostDetail(page, cardB);
        await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /^回复|回复评论/i })]);
        await L.submitComment(detail, '收到，一起冲！_T404');
        assert.match(await L.getScopeText(detail), /收到，一起冲！_T404/);
        await L.closeDialog(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-04' });
      },
    },
    {
      id: 'T4-05',
      tier: 4,
      feature: 'F11+F16+F5',
      scope: 'style',
      title: '期末复习资料考古：A4 语义 + 标签 + 日期组合检索与重置',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const total = (await L.getVisibleCards(page)).length;
        await L.runA4SemanticSearch(page, '期末图书馆复习资料');
        assert((await L.getVisibleCards(page)).length >= 1);
        await L.filterByTag(page, /学习打卡|班级活动|校园生活/i);
        await L.filterByDate(page, '2099-12-31');
        assert.strictEqual((await L.getVisibleCards(page)).length, 0);
        await L.resetFilters(page);
        assert.strictEqual((await L.getVisibleCards(page)).length, total);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-05' });
      },
    },
    {
      id: 'T4-06',
      tier: 4,
      feature: 'F4+F9+F12+F15',
      scope: 'style',
      title: '三层内容合规与申诉闭环：DFA + LLM 风险分级 + 申诉',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        let scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('代考替考刷单包过_DFA406');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        assert.strictEqual(await L.findVisibleCardByText(page, /_DFA406/), null);

        scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('兼职代拿快递加微信详聊_MID406');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const pendingCard = await L.findVisibleCardByText(page, /_MID406/);
        assert(pendingCard, 'Mid-risk post should appear in My Content');
        await L.clickFirstVisible(pendingCard, [(r) => r.getByRole('button', { name: /发起申诉|申诉/i })]);
        const dlg = (await L.getActiveDialog(page)) || page;
        const reason = await L.findFirstVisible(dlg, [(r) => r.getByPlaceholder(/申诉理由|理由|说明/i), (r) => r.locator('textarea')]);
        await reason.fill('仅分享同学互助信息，请人工核查放行');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /提交申诉|确认提交|提交/i })]);
        await L.closeDialog(page);
        assert.match(await page.locator('body').innerText(), /申诉中/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-06' });
      },
    },
    {
      id: 'T4-07',
      tier: 4,
      feature: 'F4+F13+F14+F15',
      scope: 'style',
      title: 'AI 服务超时降级演练（A1/A2/A3 容错不断流）',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.toggleAiTimeout(page, true);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('超时演练保持原文直发_T407');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        assert.strictEqual(await ta.inputValue(), '超时演练保持原文直发_T407');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        assert.match(await page.locator('body').innerText(), /待人工|待审|降级/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-07' });
      },
    },
    {
      id: 'T4-08',
      tier: 4,
      feature: 'F11+F12+F15+F16+CC3',
      scope: 'style',
      title: '我的内容生命周期：编辑重审、软删除隔离与重置还原',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const initialCount = (await L.getVisibleCards(page)).length;
        const scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('生命周期测试动态_LIFE408');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const card1 = await L.findVisibleCardByText(page, /_LIFE408/);
        await L.clickFirstVisible(card1, [(r) => r.getByRole('button', { name: /编辑/i })]);
        const dlg = (await L.getActiveDialog(page)) || page;
        await (await L.getComposerTextarea(dlg)).fill('生命周期已编辑动态_LIFE408');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        await L.closeDialog(page);
        const card2 = await L.findVisibleCardByText(page, /已编辑动态_LIFE408/);
        await L.clickFirstVisible(card2, [(r) => r.getByRole('button', { name: /删除/i })]);
        const confirmDlg = await L.getActiveDialog(page);
        if (confirmDlg) await L.clickFirstVisible(confirmDlg, [(r) => r.getByRole('button', { name: /确认删除|确认|确定/i })]);
        await L.ensureHomeFeed(page);
        assert.strictEqual(await L.findVisibleCardByText(page, /_LIFE408/), null);
        await L.resetDemoData(page);
        assert.strictEqual((await L.getVisibleCards(page)).length, initialCount);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-08' });
      },
    },
    {
      id: 'T4-09',
      tier: 4,
      feature: 'F17+F5+CC1+CC2',
      scope: 'portal',
      title: '门户选型与三套视觉风格横向漫游（零报错零溢出）',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        for (const pat of ['style1', 'style2', 'style3']) {
          await ctx.resetToCleanHome();
          const link = await L.clickFirstVisible(page, [(r) => r.locator(`a[href*="${pat}"]`)]);
          assert(link, `Missing link for ${pat}`);
          await page.waitForURL(new RegExp(pat));
          await page.waitForLoadState('load');
          assert((await L.getVisibleCards(page)).length >= 5, `${pat} must render >=5 seed posts`);
          await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: `T4-09-${pat}` });
        }
      },
    },
    {
      id: 'T4-10',
      tier: 4,
      feature: 'F1-F17+CC1+CC2',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '移动端单手触控全链路走查（390x844 Touch Emulation）',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openFilterDrawerIfMobile(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-10-filter' });
        await L.closeDialog(page);

        const card = (await L.getVisibleCards(page))[0];
        await L.clickLike(card);
        await L.ratePost(card, 5);
        const detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '手机端单手触控测试评论_T410');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-10-detail' });
        await L.closeDialog(page);

        const composer = await L.openComposer(page);
        await (await L.getComposerTextarea(composer)).fill('手机端触控发布动态_T410');
        await L.submitComposer(composer);
        await L.closeDialog(page);
        assert(await L.findVisibleCardByText(page, /_T410/));
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T4-10-final' });
      },
    },
  ];
}

module.exports = {
  getTier4Cases,
};
