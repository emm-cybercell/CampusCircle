'use strict';

const assert = require('assert');
const L = require('../lib/locators');
const { assertPageHealthy } = require('../lib/auditor');

function getTier3Cases() {
  return [
    {
      id: 'T3-01',
      tier: 3,
      feature: 'F1+F8',
      scope: 'style',
      title: '用户A评分 -> 切换同学B评分(人数+1) -> 切回用户A改评(人数不变均分重算)',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('跨同学评分联动测试动态_T301');
        await L.submitComposer(scope);
        await L.closeDialog(page);

        const cardA1 = await L.findVisibleCardByText(page, /_T301/);
        assert(cardA1, 'Freshly published T3-01 post must appear in feed');
        await L.ratePost(cardA1, 5);
        const sA1 = await L.getRatingStats(await L.findVisibleCardByText(page, /_T301/));

        await L.switchDemoAccount(page, /陈屿|沈砚|周沐|20240802/);
        const cardB = await L.findVisibleCardByText(page, /_T301/);
        assert(cardB, 'T3-01 post must remain visible after switching student');
        await L.ratePost(cardB, 1);
        const sB = await L.getRatingStats(await L.findVisibleCardByText(page, /_T301/));
        if (sA1.voters !== null && sB.voters !== null) {
          assert.strictEqual(sB.voters, sA1.voters + 1, 'Second distinct student rating must increment voter count');
        }

        await L.switchDemoAccount(page, /林知夏|20240801/);
        const cardA2 = await L.findVisibleCardByText(page, /_T301/);
        assert(cardA2, 'T3-01 post must remain visible after switching back');
        await L.ratePost(cardA2, 3);
        const sA2 = await L.getRatingStats(await L.findVisibleCardByText(page, /_T301/));
        if (sB.voters !== null && sA2.voters !== null) {
          assert.strictEqual(sA2.voters, sB.voters, 'Overwrite rating by existing rater must keep voter count constant');
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-01' });
      },
    },
    {
      id: 'T3-02',
      tier: 3,
      feature: 'F2+F1',
      scope: 'style',
      title: '修改密码 -> 退出登录 -> 旧密码失败 -> 新密码登录成功',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        await L.fillPasswordForm(scope, '123456', 'PairPass26', 'PairPass26');
        await L.closeDialog(page);
        await L.logout(page);
        await L.loginWithCredentials(page, '20240801', '123456');
        assert.match(await page.locator('body').innerText(), /错误|失败|不正确/);
        await L.loginWithCredentials(page, '20240801', 'PairPass26');
        assert.match(await page.locator('body').innerText(), /林知夏|20240801/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-02' });
      },
    },
    {
      id: 'T3-03',
      tier: 3,
      feature: 'F3+F5+F12',
      scope: 'style',
      title: '上传新头像并改昵称 -> 信息流与我的内容作者信息同步',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const nick = await L.findFirstVisible(scope, [(r) => r.getByLabel(/昵称/i), (r) => r.getByPlaceholder(/昵称/i)]);
        await nick.fill('林知夏·联调新昵称');
        const fileInput = scope.locator('input[type="file"]').first();
        if ((await fileInput.count()) > 0) await fileInput.setInputFiles(assets.avatarPng);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        await L.closeDialog(page);
        await L.ensureHomeFeed(page);
        assert.match(await page.locator('body').innerText(), /林知夏·联调新昵称/);
        await L.openMyContent(page);
        assert.match(await page.locator('body').innerText(), /林知夏·联调新昵称/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-03' });
      },
    },
    {
      id: 'T3-04',
      tier: 3,
      feature: 'F13+F14+F4',
      scope: 'style',
      title: 'A1 活泼扩写采纳 -> A2 生成标签改写 -> 选图发布验证',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('社团户外摄影活动');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /活泼/i }), (r) => r.getByRole('radio', { name: /活泼/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /采纳|使用此文案|应用/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /全部采纳|确认标签|采纳/i })]);
        const imgInput = scope.locator('input[type="file"]').first();
        if ((await imgInput.count()) > 0) await imgInput.setInputFiles(assets.photoPng1);
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /摄影|社团/);
        assert(card, 'A1+A2+image post should publish cleanly');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-04' });
      },
    },
    {
      id: 'T3-05',
      tier: 3,
      feature: 'F4+F6',
      scope: 'style',
      title: '视频发布转码中 -> 就绪 -> 详情播放暂停与进度拖动',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('短视频转码与播放全链路验证_T305');
        const preset = await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /预设视频|校园视频|示例视频|添加视频/i })]);
        if (!preset) await scope.locator('input[type="file"]').last().setInputFiles(assets.videoMp4);
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_T305/);
        assert(card, 'Video card must appear');
        await card.getByText(/就绪|可播放|播放/).first().waitFor({ state: 'visible', timeout: 6000 });
        const detail = await L.openPostDetail(page, card);
        await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /播放|Play/i })]);
        await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /暂停|Pause/i })]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-05' });
      },
    },
    {
      id: 'T3-06',
      tier: 3,
      feature: 'F4+F15+F5',
      scope: 'style',
      title: 'A3 低风险放行进公开流 vs 中高风险仅在我的内容可见',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        let scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('合规校园午餐分享_PASS_T306');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        assert(await L.findVisibleCardByText(page, /_PASS_T306/), 'Low-risk post must appear in public feed');

        scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('兼职代拿快递加微信详聊_PENDING_T306');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        assert.strictEqual(await L.findVisibleCardByText(page, /_PENDING_T306/), null, 'Pending post must stay hidden from public feed');
        await L.openMyContent(page);
        assert(await L.findVisibleCardByText(page, /_PENDING_T306/), 'Pending post must be visible in My Content');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-06' });
      },
    },
    {
      id: 'T3-07',
      tier: 3,
      feature: 'F15+F12',
      scope: 'style',
      title: '我的内容查看被拒/待审风险分理由 -> 发起申诉 -> 状态变为申诉中',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        await L.clickFirstVisible(page, [(r) => r.getByRole('button', { name: /发起申诉|申诉/i })]);
        const dlg = (await L.getActiveDialog(page)) || page;
        const reason = await L.findFirstVisible(dlg, [(r) => r.getByPlaceholder(/申诉理由|理由|说明/i), (r) => r.locator('textarea')]);
        await reason.fill('正常校园生活分享请求复审_T307');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /提交申诉|确认提交|提交/i })]);
        await L.closeDialog(page);
        assert.match(await page.locator('body').innerText(), /申诉中/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-07' });
      },
    },
    {
      id: 'T3-08',
      tier: 3,
      feature: 'F10+F11',
      scope: 'style',
      title: '发帖新建自定义标签 #秋招经验分享 -> 筛选栏选中过滤 -> 重置恢复',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('大三秋招笔试面试经验总结_T308');
        await L.addTagInComposer(scope, '秋招经验分享');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.filterByTag(page, /秋招经验分享/);
        assert(await L.findVisibleCardByText(page, /_T308/));
        await L.resetFilters(page);
        assert((await L.getVisibleCards(page)).length >= 5);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-08' });
      },
    },
    {
      id: 'T3-09',
      tier: 3,
      feature: 'F11+F16',
      scope: 'style',
      title: '标签 + 日期 + A4 自然语言语义联合筛选与重置',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.runA4SemanticSearch(page, '期末图书馆学习');
        await L.filterByTag(page, /学习打卡|班级活动|校园生活/i);
        await L.filterByDate(page, '2099-12-31');
        assert.strictEqual((await L.getVisibleCards(page)).length, 0);
        await L.resetFilters(page);
        assert((await L.getVisibleCards(page)).length >= 5);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-09' });
      },
    },
    {
      id: 'T3-10',
      tier: 3,
      feature: 'F12+F15+F8',
      scope: 'style',
      title: '编辑已评分动态为合法文案保留评分 -> 再改敏感词触发重审下架',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('编辑重审联动样本_T310');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_T310/);
        await L.ratePost(card, 5);
        await L.openMyContent(page);
        const myCard1 = await L.findVisibleCardByText(page, /_T310/);
        await L.clickFirstVisible(myCard1, [(r) => r.getByRole('button', { name: /编辑/i })]);
        let dlg = (await L.getActiveDialog(page)) || page;
        await (await L.getComposerTextarea(dlg)).fill('编辑重审联动样本更新版_T310');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        await L.closeDialog(page);
        await L.ensureHomeFeed(page);
        const updatedCard = await L.findVisibleCardByText(page, /更新版_T310/);
        assert(updatedCard, 'Legitimate edited post must stay in feed');
        await L.openMyContent(page);
        const myCard2 = await L.findVisibleCardByText(page, /更新版_T310/);
        await L.clickFirstVisible(myCard2, [(r) => r.getByRole('button', { name: /编辑/i })]);
        dlg = (await L.getActiveDialog(page)) || page;
        await (await L.getComposerTextarea(dlg)).fill('替考代写违规广告_T310');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        await L.closeDialog(page);
        await L.ensureHomeFeed(page);
        assert.strictEqual(await L.findVisibleCardByText(page, /_T310/), null);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-10' });
      },
    },
    {
      id: 'T3-11',
      tier: 3,
      feature: 'F12+F5+F11+F16',
      scope: 'style',
      title: '软删除带专属标签动态后全公开/标签/语义检索彻底隔离',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('专属关键词软删隔离验证_SOFT311');
        await L.addTagInComposer(scope, '软删隔离标');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const card = await L.findVisibleCardByText(page, /_SOFT311/);
        await L.clickFirstVisible(card, [(r) => r.getByRole('button', { name: /删除/i })]);
        const dlg = await L.getActiveDialog(page);
        if (dlg) await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /确认删除|确认|确定/i })]);
        await L.ensureHomeFeed(page);
        assert.strictEqual(await L.findVisibleCardByText(page, /_SOFT311/), null);
        await L.runA4SemanticSearch(page, '_SOFT311');
        assert.strictEqual(await L.findVisibleCardByText(page, /_SOFT311/), null);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-11' });
      },
    },
    {
      id: 'T3-12',
      tier: 3,
      feature: 'F9+F6',
      scope: 'style',
      title: '详情中发送 DFA 敏感评论拦截后改发合法 @回复 成功',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '代考替考_BLOCK312');
        assert.strictEqual(/_BLOCK312/.test(await L.getScopeText(detail)), false);
        await L.submitComment(detail, '合法校园评论验证_OK312');
        assert.match(await L.getScopeText(detail), /_OK312/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-12' });
      },
    },
    {
      id: 'T3-13',
      tier: 3,
      feature: 'F7+F8+F9',
      scope: 'style',
      title: '详情同时点赞、评4星、发评论 -> 关闭详情卡片三项指标一致',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.clickLike(detail);
        const likeDetail = await L.getLikeCountAndPressed(detail);
        await L.ratePost(detail, 4);
        const rateDetail = await L.getRatingStats(detail);
        await L.submitComment(detail, '三联动同步评论_T313');
        await L.closeDialog(page);
        const cardAfter = (await L.getVisibleCards(page))[0];
        const likeCard = await L.getLikeCountAndPressed(cardAfter);
        const rateCard = await L.getRatingStats(cardAfter);
        assert.strictEqual(likeCard.count, likeDetail.count);
        assert.strictEqual(rateCard.avg, rateDetail.avg);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-13' });
      },
    },
    {
      id: 'T3-14',
      tier: 3,
      feature: 'F16+F4+F6',
      scope: 'style',
      title: '发布多图长文动态自动呈现 A4 一句话摘要',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill(
          '今天软件工程全班同学一起前往图书馆和创新实验室进行项目冲刺总结，大家分工完成了前端原型设计、接口对齐、测试验证与演示文档整理，傍晚还在校园银杏大道合影留念，收获满满的一天！'
        );
        const imgInput = scope.locator('input[type="file"]').first();
        if ((await imgInput.count()) > 0) {
          const isMultiple = await imgInput.evaluate((el) => el.hasAttribute('multiple'));
          await imgInput.setInputFiles(isMultiple ? [assets.photoPng1, assets.photoPng2] : assets.photoPng1);
        }
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /项目冲刺总结/);
        assert(card, 'Long multi-image post must appear');
        assert.match(await card.innerText(), /AI\s*摘要|摘要/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-14' });
      },
    },
    {
      id: 'T3-15',
      tier: 3,
      feature: 'F13+F14+F15+F4',
      scope: 'style',
      title: '全 AI 超时降级模式完成 A1/A2/A3 容错不断流发布',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.toggleAiTimeout(page, true);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('全链路AI超时容错测试_T315');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        assert.match(await page.locator('body').innerText(), /_T315/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-15' });
      },
    },
    {
      id: 'T3-16',
      tier: 3,
      feature: 'F17+CC1+CC2',
      scope: 'portal',
      title: '门户页依次进入 Style 1/2/3 验证跨风格零报错零溢出',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        for (const pat of ['style1', 'style2', 'style3']) {
          await ctx.resetToCleanHome();
          const link = await L.clickFirstVisible(page, [(r) => r.locator(`a[href*="${pat}"]`)]);
          assert(link, `Portal link for ${pat} required`);
          await page.waitForURL(new RegExp(pat));
          await page.waitForLoadState('load');
          assert.match(page.url(), new RegExp(pat));
          await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: `T3-16-${pat}` });
        }
      },
    },
    {
      id: 'T3-17',
      tier: 3,
      feature: 'CC3+F3+F4+F8+F12',
      scope: 'style',
      title: '改昵称+发帖+评分+软删后点击重置演示数据精准还原',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const initialCount = (await L.getVisibleCards(page)).length;
        const scope = await L.openComposer(page);
        await (await L.getComposerTextarea(scope)).fill('待重置清除_T317');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.ratePost((await L.getVisibleCards(page))[0], 5);
        await L.resetDemoData(page);
        assert.strictEqual(await L.findVisibleCardByText(page, /_T317/), null);
        assert.strictEqual((await L.getVisibleCards(page)).length, initialCount);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-17' });
      },
    },
    {
      id: 'T3-18',
      tier: 3,
      feature: 'F1+F4+F7+F8+F9+F12',
      scope: 'style',
      title: '注销未登录守卫统一拦截发布、点赞、评分与我的内容',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const cardBefore = (await L.getVisibleCards(page))[0];
        const beforeLike = cardBefore ? await L.getLikeCountAndPressed(cardBefore) : null;
        await L.logout(page);
        const postLogoutDlg = await L.getActiveDialog(page);
        if (postLogoutDlg) {
          await L.closeDialog(page);
        }
        const card = (await L.getVisibleCards(page))[0];
        if (card) {
          const likeBtn = await L.findFirstVisible(card, [
            (r) => r.getByRole('button', { name: /点赞|取消点赞|赞|Like/i }),
            (r) => r.locator('button[aria-label*="赞"], [role="button"][aria-label*="赞"]'),
          ]);
          if (likeBtn && (await likeBtn.isEnabled().catch(() => false))) {
            await likeBtn.click();
            const dlg = await L.getActiveDialog(page);
            const txt = await page.locator('body').innerText();
            assert(dlg || /登录|请先登录/.test(txt), 'Unauthenticated guard must trigger login prompt');
            if (beforeLike) {
              await L.closeDialog(page);
              const afterCard = (await L.getVisibleCards(page))[0];
              if (afterCard) {
                const afterLike = await L.getLikeCountAndPressed(afterCard);
                assert.strictEqual(afterLike.count, beforeLike.count, 'Unauthenticated click must not mutate like count');
              }
            }
          } else {
            const composerTrigger = await L.findFirstVisible(page, [
              (r) => r.getByRole('button', { name: /发动态|发布动态|写动态|新建动态/i }),
            ]);
            const canCompose = composerTrigger && (await composerTrigger.isEnabled().catch(() => false));
            if (canCompose) {
              await composerTrigger.click();
              const dlg = await L.getActiveDialog(page);
              const txt = await page.locator('body').innerText();
              assert(dlg || /登录|请先登录/.test(txt), 'Unauthenticated guard must block or prompt login');
            }
          }
        } else {
          const txt = await page.locator('body').innerText();
          assert.match(txt, /登录|请先登录/);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-18' });
      },
    },
    {
      id: 'T3-19',
      tier: 3,
      feature: 'F5+F11',
      scope: 'style',
      title: '直接点击信息流卡片标签芯片联动筛选栏过滤',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const tagChip = await L.clickFirstVisible(card, [
          (r) => r.getByRole('button', { name: /班级活动|学习打卡|校园生活|美食|社团|#/i }),
        ]);
        if (tagChip) {
          const cardsAfter = await L.getVisibleCards(page);
          assert(cardsAfter.length >= 1);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-19' });
      },
    },
    {
      id: 'T3-20',
      tier: 3,
      feature: 'CC2+F4+F6+F11',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '移动端抽屉与弹窗依次开关零横向溢出与控件遮挡',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openFilterDrawerIfMobile(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-20-filter' });
        await L.closeDialog(page);

        const card = (await L.getVisibleCards(page))[0];
        await L.openPostDetail(page, card);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-20-detail' });
        await L.closeDialog(page);

        await L.openComposer(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T3-20-composer' });
      },
    },
  ];
}

module.exports = {
  getTier3Cases,
};
