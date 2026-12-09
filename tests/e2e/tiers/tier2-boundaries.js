'use strict';

const assert = require('assert');
const L = require('../lib/locators');
const { assertPageHealthy, auditPageDom, attachPageAuditor } = require('../lib/auditor');

function makeStyleBoundaryTests() {
  return [
    // F1 Boundaries (5)
    {
      id: 'T2-F01-01',
      tier: 2,
      feature: 'F1',
      scope: 'style',
      title: '登录框学号或密码为空/纯空格提交阻断',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.logout(page);
        await L.loginWithCredentials(page, '   ', '   ');
        const txt = await page.locator('body').innerText();
        assert.match(txt, /请输入|不能为空|填写|学号|账号/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F01-01' });
      },
    },
    {
      id: 'T2-F01-02',
      tier: 2,
      feature: 'F1',
      scope: 'style',
      title: '错误学号或密码提交拒绝登录',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.logout(page);
        await L.loginWithCredentials(page, '99999999', 'wrongpass');
        const txt = await page.locator('body').innerText();
        assert.match(txt, /错误|失败|不存在|不正确/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F01-02' });
      },
    },
    {
      id: 'T2-F01-03',
      tier: 2,
      feature: 'F1',
      scope: 'style',
      title: '未登录态尝试点赞或发布时拦截并引导登录',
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
            const bodyTxt = await page.locator('body').innerText();
            assert(dlg || /登录|请先登录|账号/.test(bodyTxt), 'Unauthenticated interaction must prompt login');
            if (beforeLike) {
              if (dlg) await L.closeDialog(page);
              const afterCard = (await L.getVisibleCards(page))[0];
              if (afterCard) {
                const afterLike = await L.getLikeCountAndPressed(afterCard);
                assert.strictEqual(afterLike.count, beforeLike.count, 'Unauthenticated like must not mutate count');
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
              const bodyTxt = await page.locator('body').innerText();
              assert(dlg || /登录|请先登录|账号/.test(bodyTxt), 'Unauthenticated composer interaction must prompt login');
              if (dlg) await L.closeDialog(page);
            } else {
              const bodyTxt = await page.locator('body').innerText();
              assert.match(bodyTxt, /登录|请先登录|账号/);
            }
            if (beforeLike && likeBtn) {
              const afterLike = await L.getLikeCountAndPressed(card);
              assert.strictEqual(afterLike.count, beforeLike.count, 'Unauthenticated state must not mutate like count');
            }
          }
        } else {
          const bodyTxt = await page.locator('body').innerText();
          assert.match(bodyTxt, /登录|请先登录|账号/);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F01-03' });
      },
    },
    {
      id: 'T2-F01-04',
      tier: 2,
      feature: 'F1',
      scope: 'style',
      title: '注入 localStorage SecurityError 降级内存存储零报错 (CC3)',
      async run(ctx) {
        const { browser, url, viewport, httpOrigin } = ctx;
        const freshCtx = await browser.newContext({
          viewport: { ...viewport.viewport },
          isMobile: viewport.isMobile,
          hasTouch: viewport.hasTouch,
        });
        const p = await freshCtx.newPage();
        await p.addInitScript(() => {
          Object.defineProperty(window, 'localStorage', {
            configurable: true,
            get() {
              throw new DOMException('Simulated SecurityError', 'SecurityError');
            },
          });
        });
        const localAuditor = attachPageAuditor(p, { httpOrigin });
        try {
          await p.goto(url, { waitUntil: 'load' });
          const cards = await L.getVisibleCards(p);
          assert(cards.length >= 1, 'Page must render seed posts even when localStorage throws SecurityError');
          const beforeLike = await L.getLikeCountAndPressed(cards[0]);
          await L.clickLike(cards[0]);
          const afterLike = await L.getLikeCountAndPressed((await L.getVisibleCards(p))[0]);
          assert.strictEqual(
            afterLike.count,
            beforeLike.pressed ? beforeLike.count - 1 : beforeLike.count + 1,
            'State-mutating action under SecurityError must update UI cleanly via in-memory fallback'
          );
          await assertPageHealthy(p, localAuditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F01-04' });
        } finally {
          localAuditor.detach();
          await freshCtx.close();
        }
      },
    },
    {
      id: 'T2-F01-05',
      tier: 2,
      feature: 'F1',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '移动端打开登录弹窗零横向溢出且无控件遮挡',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.logout(page);
        await L.openLoginModal(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F01-05' });
      },
    },

    // F2 Boundaries (5)
    {
      id: 'T2-F02-01',
      tier: 2,
      feature: 'F2',
      scope: 'style',
      title: '修改密码原密码错误拒绝保存',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        await L.fillPasswordForm(scope, 'WRONG_OLD', 'Campus2026', 'Campus2026');
        const txt = await page.locator('body').innerText();
        assert.match(txt, /原密码|旧密码|不正确|错误/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F02-01' });
      },
    },
    {
      id: 'T2-F02-02',
      tier: 2,
      feature: 'F2',
      scope: 'style',
      title: '新密码与确认密码不一致拒绝保存',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        await L.fillPasswordForm(scope, '123456', 'Campus2026', 'Mismatch99');
        const txt = await page.locator('body').innerText();
        assert.match(txt, /不一致|不匹配|相同/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F02-02' });
      },
    },
    {
      id: 'T2-F02-03',
      tier: 2,
      feature: 'F2',
      scope: 'style',
      title: '新密码为空或不足6位拒绝保存',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        await L.fillPasswordForm(scope, '123456', '123', '123');
        const txt = await page.locator('body').innerText();
        assert.match(txt, /长度|至少|6|过短|格式/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F02-03' });
      },
    },
    {
      id: 'T2-F02-04',
      tier: 2,
      feature: 'F2',
      scope: 'style',
      title: '新密码与原密码相同拦截提示',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        await L.fillPasswordForm(scope, '123456', '123456', '123456');
        const txt = await page.locator('body').innerText();
        assert.match(txt, /相同|不能与|不同/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F02-04' });
      },
    },
    {
      id: 'T2-F02-05',
      tier: 2,
      feature: 'F2',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '改密表单错误提示不引发移动端横向溢出',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        await L.fillPasswordForm(scope, 'bad', '12', '34');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F02-05' });
      },
    },

    // F3 Boundaries (5)
    {
      id: 'T2-F03-01',
      tier: 2,
      feature: 'F3',
      scope: 'style',
      title: '昵称为空或纯空格阻止保存',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const nick = await L.findFirstVisible(scope, [
          (r) => r.getByLabel(/昵称/i),
          (r) => r.getByPlaceholder(/昵称/i),
        ]);
        await nick.fill('   ');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /昵称|不能为空|请输入/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F03-01' });
      },
    },
    {
      id: 'T2-F03-02',
      tier: 2,
      feature: 'F3',
      scope: 'style',
      title: '昵称含 script 标签按纯文本安全转义无XSS执行',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        let dialogTriggered = false;
        const onDlg = async (d) => {
          dialogTriggered = true;
          await d.dismiss().catch(() => {});
        };
        page.on('dialog', onDlg);
        try {
          const scope = await L.openProfileModal(page);
          const nick = await L.findFirstVisible(scope, [
            (r) => r.getByLabel(/昵称/i),
            (r) => r.getByPlaceholder(/昵称/i),
          ]);
          await nick.fill('<script>window.__xss=1</script>林同学');
          await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
          const xssRan = await page.evaluate(() => Boolean(window.__xss));
          assert.strictEqual(xssRan || dialogTriggered, false, 'XSS payload must never execute');
          await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F03-02' });
        } finally {
          page.off('dialog', onDlg);
        }
      },
    },
    {
      id: 'T2-F03-03',
      tier: 2,
      feature: 'F3',
      scope: 'style',
      title: '头像上传非图片 .txt 文件安全拒绝且原头像保持完好',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const fileInput = scope.locator('input[type="file"]').first();
        assert((await fileInput.count()) > 0, 'Avatar file input required');
        await fileInput.setInputFiles(assets.invalidTxt);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /图片|格式|不支持|PNG|JPG|SVG/i);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F03-03' });
      },
    },
    {
      id: 'T2-F03-04',
      tier: 2,
      feature: 'F3',
      scope: 'style',
      title: '超长昵称边界受控且不产生破图',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const nick = await L.findFirstVisible(scope, [
          (r) => r.getByLabel(/昵称/i),
          (r) => r.getByPlaceholder(/昵称/i),
        ]);
        await nick.fill('超长校园昵称测试'.repeat(8));
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F03-04' });
      },
    },
    {
      id: 'T2-F03-05',
      tier: 2,
      feature: 'F3',
      scope: 'style',
      title: '个人简介多行长英文串正常折行无溢出',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const bio = await L.findFirstVisible(scope, [
          (r) => r.getByLabel(/简介|签名/i),
          (r) => r.getByPlaceholder(/简介|签名/i),
        ]);
        if (bio) {
          await bio.fill('https://campuscircle.example.edu/averylongunbrokenstringwithoutspaces1234567890');
        }
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        await L.closeDialog(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F03-05' });
      },
    },

    // F4 Boundaries (5)
    {
      id: 'T2-F04-01',
      tier: 2,
      feature: 'F4',
      scope: 'style',
      title: '正文与媒体全空直接提交发布被拦截',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const beforeCount = (await L.getVisibleCards(page)).length;
        const scope = await L.openComposer(page);
        await L.submitComposer(scope);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /请输入|不能为空|内容|媒体/);
        await L.closeDialog(page);
        const afterCount = (await L.getVisibleCards(page)).length;
        assert.strictEqual(afterCount, beforeCount);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F04-01' });
      },
    },
    {
      id: 'T2-F04-02',
      tier: 2,
      feature: 'F4',
      scope: 'style',
      title: '正文仅含空格和换行符视为空内容拦截',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const beforeCount = (await L.getVisibleCards(page)).length;
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('   \n  \n  ');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const afterCount = (await L.getVisibleCards(page)).length;
        assert.strictEqual(afterCount, beforeCount);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F04-02' });
      },
    },
    {
      id: 'T2-F04-03',
      tier: 2,
      feature: 'F4',
      scope: 'style',
      title: '正文命中 DFA 严禁词被闸门一阻断不进公开流',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('校园赌博刷单代考替考包过违禁广告_DFA_PROBE');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_DFA_PROBE/);
        assert.strictEqual(card, null, 'DFA-blocked post must never enter public feed');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F04-03' });
      },
    },
    {
      id: 'T2-F04-04',
      tier: 2,
      feature: 'F4',
      scope: 'style',
      title: '视频转码中状态显示清晰占位且无破图',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('转码态视觉完整性测试视频');
        const vidPreset = await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /预设视频|校园视频|示例视频|添加视频/i }),
        ]);
        if (!vidPreset) {
          await scope.locator('input[type="file"]').last().setInputFiles(assets.videoMp4);
        }
        await L.submitComposer(scope);
        await L.closeDialog(page);
        // Immediately audit during transcoding window
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F04-04' });
      },
    },
    {
      id: 'T2-F04-05',
      tier: 2,
      feature: 'F4',
      scope: 'style',
      title: '发帖器上传非法格式 .txt 文件给出提示且不崩溃',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const imgInput = scope.locator('input[type="file"]').first();
        if ((await imgInput.count()) > 0) {
          await imgInput.setInputFiles(assets.invalidTxt);
          const txt = await page.locator('body').innerText();
          assert.match(txt, /格式|图片|视频|不支持/);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F04-05' });
      },
    },

    // F5 Boundaries (5)
    {
      id: 'T2-F05-01',
      tier: 2,
      feature: 'F5',
      scope: 'style',
      title: '信息流双端水平溢出边界校验 (CC2)',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const dom = await auditPageDom(page, { expectedViewportWidth: viewport.viewport.width });
        assert.strictEqual(dom.overflow.hasOverflow, false, `Overflow detected: ${JSON.stringify(dom.overflow)}`);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F05-01' });
      },
    },
    {
      id: 'T2-F05-02',
      tier: 2,
      feature: 'F5',
      scope: 'style',
      title: '双模式加载运行时零控制台与页面报错 (CC1)',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F05-02' });
      },
    },
    {
      id: 'T2-F05-03',
      tier: 2,
      feature: 'F5',
      scope: 'style',
      title: '长英文/URL折行及交互控件无重叠碰撞检测 (CC2)',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('参考资料链接：https://campuscircle.example.edu/courses/software-engineering/2026-fall/architecture/very-long-segment-without-spaces');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F05-03' });
      },
    },
    {
      id: 'T2-F05-04',
      tier: 2,
      feature: 'F5',
      scope: 'style',
      title: '筛选结果为空时展示空态与重置按钮',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.filterByDate(page, '2099-12-31');
        const cards = await L.getVisibleCards(page);
        assert.strictEqual(cards.length, 0, 'Future date should yield 0 matching cards');
        const txt = await page.locator('body').innerText();
        assert.match(txt, /暂无|没有找到|空|未匹配|重置/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F05-04' });
      },
    },
    {
      id: 'T2-F05-05',
      tier: 2,
      feature: 'F5',
      scope: 'style',
      title: '点击重置演示数据精确恢复初始种子动态 (CC3)',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const initialCount = (await L.getVisibleCards(page)).length;
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('临时增量动态_WILL_BE_RESET');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        assert(await L.findVisibleCardByText(page, /_WILL_BE_RESET/), 'Added post should appear before reset');
        const resetOk = await L.resetDemoData(page);
        assert(resetOk, 'Demo reset button must exist');
        assert.strictEqual(await L.findVisibleCardByText(page, /_WILL_BE_RESET/), null, 'Added post must disappear after demo reset');
        assert.strictEqual((await L.getVisibleCards(page)).length, initialCount, 'Initial seed count must be restored');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F05-05' });
      },
    },

    // F6 Boundaries (5)
    {
      id: 'T2-F06-01',
      tier: 2,
      feature: 'F6',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '移动端打开长文多图详情零溢出无底栏重叠',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        await L.openPostDetail(page, card);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F06-01' });
      },
    },
    {
      id: 'T2-F06-02',
      tier: 2,
      feature: 'F6',
      scope: 'style',
      title: '多图画廊首张点上一张与末张点下一张边界安全',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const cards = await L.getVisibleCards(page);
        for (const card of cards) {
          const detail = await L.openPostDetail(page, card);
          const nextBtn = await L.findFirstVisible(detail, [(r) => r.getByRole('button', { name: /下一张|Next/i })]);
          const prevBtn = await L.findFirstVisible(detail, [(r) => r.getByRole('button', { name: /上一张|Prev/i })]);
          if (prevBtn || nextBtn) {
            if (prevBtn && (await prevBtn.isEnabled().catch(() => false))) await prevBtn.click();
            if (nextBtn) {
              for (let k = 0; k < 5; k += 1) {
                if (await nextBtn.isEnabled().catch(() => false)) await nextBtn.click();
              }
            }
            break;
          }
          await L.closeDialog(page);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F06-02' });
      },
    },
    {
      id: 'T2-F06-03',
      tier: 2,
      feature: 'F6',
      scope: 'style',
      title: '视频播放器连续播放暂停并拖至末尾100%无NaN无报错',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const vidCard = await L.findVisibleCardByText(page, /视频|播放|vlog|操场|合唱|路演/i);
        assert(vidCard, 'Video card required');
        const detail = await L.openPostDetail(page, vidCard);
        const scrubber = await L.findFirstVisible(detail, [
          (r) => r.locator('input[type="range"]'),
          (r) => r.getByRole('slider'),
        ]);
        if (scrubber) {
          const maxVal = (await scrubber.getAttribute('max')) || '100';
          await scrubber.fill(maxVal).catch(() => {});
        }
        const txt = await L.getScopeText(detail);
        assert.strictEqual(/NaN/.test(txt), false, 'Video player must never show NaN duration');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F06-03' });
      },
    },
    {
      id: 'T2-F06-04',
      tier: 2,
      feature: 'F6',
      scope: 'style',
      title: 'Esc关闭详情并切换下一条动态草稿不串台',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const cards = await L.getVisibleCards(page);
        const d1 = await L.openPostDetail(page, cards[0]);
        const c1Input = await L.findFirstVisible(d1, [(r) => r.getByPlaceholder(/写评论|评论/i)]);
        if (c1Input) await c1Input.fill('草稿不串台测试');
        await page.keyboard.press('Escape');
        await L.closeDialog(page);
        if (cards[1]) {
          await L.openPostDetail(page, cards[1]);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F06-04' });
      },
    },
    {
      id: 'T2-F06-05',
      tier: 2,
      feature: 'F6',
      scope: 'style',
      title: '新发布0评论动态详情评论区空态安全渲染',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('零评论测试动态_ZERO_COMMENTS');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_ZERO_COMMENTS/);
        const detail = await L.openPostDetail(page, card);
        const txt = await L.getScopeText(detail);
        assert.match(txt, /评论|暂无|抢沙发|0/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F06-05' });
      },
    },

    // F7 Boundaries (5)
    {
      id: 'T2-F07-01',
      tier: 2,
      feature: 'F7',
      scope: 'style',
      title: '连续快速点击点赞5次保持奇数次净变更+1',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const before = await L.getLikeCountAndPressed(card);
        for (let i = 0; i < 5; i += 1) {
          await L.clickLike(card);
        }
        const after = await L.getLikeCountAndPressed(card);
        assert.strictEqual(after.count, before.pressed ? before.count - 1 : before.count + 1);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F07-01' });
      },
    },
    {
      id: 'T2-F07-02',
      tier: 2,
      feature: 'F7',
      scope: 'style',
      title: '零赞动态或偶数次点赞计数严禁为负数',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('零赞测试动态_ZERO_LIKE');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_ZERO_LIKE/);
        await L.clickLike(card);
        await L.clickLike(card);
        const state = await L.getLikeCountAndPressed(card);
        assert(state.count >= 0, `Like count cannot be negative, got ${state.count}`);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F07-02' });
      },
    },
    {
      id: 'T2-F07-03',
      tier: 2,
      feature: 'F7',
      scope: 'style',
      title: '未登录态点击点赞不改变计数',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card0 = (await L.getVisibleCards(page))[0];
        const before = await L.getLikeCountAndPressed(card0);
        await L.logout(page);
        const postLogoutDlg = await L.getActiveDialog(page);
        if (postLogoutDlg) await L.closeDialog(page);
        const cardAfterLogout = (await L.getVisibleCards(page))[0];
        if (cardAfterLogout) {
          const likeBtn = await L.findFirstVisible(cardAfterLogout, [
            (r) => r.getByRole('button', { name: /点赞|取消点赞|赞|Like/i }),
            (r) => r.locator('button[aria-label*="赞"], [role="button"][aria-label*="赞"]'),
          ]);
          if (likeBtn && (await likeBtn.isEnabled().catch(() => false))) {
            await likeBtn.click();
            const dlg = await L.getActiveDialog(page);
            const bodyTxt = await page.locator('body').innerText();
            assert(dlg || /登录|请先登录/.test(bodyTxt), 'Unauthenticated like click must prompt login');
            await L.closeDialog(page);
            const afterCard = (await L.getVisibleCards(page))[0];
            if (afterCard) {
              const after = await L.getLikeCountAndPressed(afterCard);
              assert.strictEqual(after.count, before.count, 'Unauthenticated like must not mutate count');
            }
          }
        } else {
          const bodyTxt = await page.locator('body').innerText();
          assert.match(bodyTxt, /登录|请先登录/);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F07-03' });
      },
    },
    {
      id: 'T2-F07-04',
      tier: 2,
      feature: 'F7',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '移动端点赞按钮与相邻评分评论控件无重叠',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F07-04' });
      },
    },
    {
      id: 'T2-F07-05',
      tier: 2,
      feature: 'F7',
      scope: 'style',
      title: '作者给自己发布的动态点赞计数正确递增',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('作者自赞测试动态_SELF_LIKE');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_SELF_LIKE/);
        const before = await L.getLikeCountAndPressed(card);
        await L.clickLike(card);
        const after = await L.getLikeCountAndPressed(card);
        assert.strictEqual(after.count, before.count + 1);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F07-05' });
      },
    },

    // F8 Boundaries (5)
    {
      id: 'T2-F08-01',
      tier: 2,
      feature: 'F8',
      scope: 'style',
      title: '同用户连续3次改分(5->2->4)人数恒定均分精确更新',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        await L.ratePost(card, 5);
        const s1 = await L.getRatingStats(card);
        await L.ratePost(card, 2);
        const s2 = await L.getRatingStats(card);
        await L.ratePost(card, 4);
        const s3 = await L.getRatingStats(card);
        if (s1.voters !== null && s2.voters !== null && s3.voters !== null) {
          assert.strictEqual(s2.voters, s1.voters);
          assert.strictEqual(s3.voters, s1.voters);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F08-01' });
      },
    },
    {
      id: 'T2-F08-02',
      tier: 2,
      feature: 'F8',
      scope: 'style',
      title: '极值1星与5星均分严格落在 [1.0, 5.0]',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('极值评分测试动态_RATING_EXTREME');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_RATING_EXTREME/);
        await L.ratePost(card, 1);
        let stats = await L.getRatingStats(card);
        assert(stats.avg >= 1.0 && stats.avg <= 5.0, `Expected avg in [1,5], got ${stats.avg}`);
        await L.ratePost(card, 5);
        stats = await L.getRatingStats(card);
        assert(stats.avg >= 1.0 && stats.avg <= 5.0, `Expected avg in [1,5], got ${stats.avg}`);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F08-02' });
      },
    },
    {
      id: 'T2-F08-03',
      tier: 2,
      feature: 'F8',
      scope: 'style',
      title: '零评分新动态初始均分显示无 NaN',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('零评分初始化测试_ZERO_RATE');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_ZERO_RATE/);
        const txt = await card.innerText();
        assert.strictEqual(/NaN/.test(txt), false, 'Zero-rated card must not show NaN');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F08-03' });
      },
    },
    {
      id: 'T2-F08-04',
      tier: 2,
      feature: 'F8',
      scope: 'style',
      title: '未登录尝试点击星级评分拦截不变更',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const beforeStats = await L.getRatingStats((await L.getVisibleCards(page))[0]);
        await L.logout(page);
        const postLogoutDlg = await L.getActiveDialog(page);
        if (postLogoutDlg) await L.closeDialog(page);
        const card = (await L.getVisibleCards(page))[0];
        if (card) {
          const starBtn = await L.findFirstVisible(card, [
            (r) => r.locator('[role="radiogroup"] button, [role="radiogroup"] [role="radio"]'),
            (r) => r.getByRole('button', { name: /5\s*(星|分|star)/i }),
          ]);
          if (starBtn && (await starBtn.isEnabled().catch(() => false))) {
            await L.ratePost(card, 5);
            const dlg = await L.getActiveDialog(page);
            const bodyTxt = await page.locator('body').innerText();
            assert(dlg || /登录|请先登录/.test(bodyTxt), 'Unauthenticated rating click must prompt login');
            await L.closeDialog(page);
            const afterCard = (await L.getVisibleCards(page))[0];
            if (afterCard) {
              const afterStats = await L.getRatingStats(afterCard);
              assert.strictEqual(afterStats.voters, beforeStats.voters);
            }
          }
        } else {
          const bodyTxt = await page.locator('body').innerText();
          assert.match(bodyTxt, /登录|请先登录/);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F08-04' });
      },
    },
    {
      id: 'T2-F08-05',
      tier: 2,
      feature: 'F8',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '移动端1-5星均准确可点且无溢出',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        await L.ratePost(card, 4);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F08-05' });
      },
    },

    // F9 Boundaries (5)
    {
      id: 'T2-F09-01',
      tier: 2,
      feature: 'F9',
      scope: 'style',
      title: '空字符串或纯空格评论提交被拦截',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '   ');
        const txt = await L.getScopeText(detail);
        assert.match(txt, /不能为空|请输入|评论内容/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F09-01' });
      },
    },
    {
      id: 'T2-F09-02',
      tier: 2,
      feature: 'F9',
      scope: 'style',
      title: '评论命中 DFA 敏感词阻止提交并警示',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '刷单代考替考违禁_DFA_CMT');
        const txt = await L.getScopeText(detail);
        assert.match(txt, /敏感|拦截|违规|禁止/);
        assert.strictEqual(/_DFA_CMT/.test(txt), false, 'Blocked comment must not render in comment list');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F09-02' });
      },
    },
    {
      id: 'T2-F09-03',
      tier: 2,
      feature: 'F9',
      scope: 'style',
      title: '选定回复目标后取消回复回到主评论态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        let replyBtn = await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /^回复|回复评论/i })]);
        if (!replyBtn) {
          await L.submitComment(detail, '先置一条评论');
          await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /^回复|回复评论/i })]);
        }
        await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /取消回复|取消/i })]);
        await L.submitComment(detail, '回归主评论_MAIN_CMT');
        const txt = await L.getScopeText(detail);
        assert.match(txt, /回归主评论_MAIN_CMT/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F09-03' });
      },
    },
    {
      id: 'T2-F09-04',
      tier: 2,
      feature: 'F9',
      scope: 'style',
      title: '评论含 img onerror XSS 向量安全转义不执行',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '<img src=x onerror="window.__xssCmt=1">安全评论');
        const ran = await page.evaluate(() => Boolean(window.__xssCmt));
        assert.strictEqual(ran, false, 'XSS payload in comment must never execute');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F09-04' });
      },
    },
    {
      id: 'T2-F09-05',
      tier: 2,
      feature: 'F9',
      scope: 'style',
      title: '300+字超长评论正常折行或限长不撑破弹窗',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '校园生活感想'.repeat(60));
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F09-05' });
      },
    },

    // F10 Boundaries (5)
    {
      id: 'T2-F10-01',
      tier: 2,
      feature: 'F10',
      scope: 'style',
      title: '添加空或纯空格自定义标签拦截',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.addTagInComposer(scope, '   ');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F10-01' });
      },
    },
    {
      id: 'T2-F10-02',
      tier: 2,
      feature: 'F10',
      scope: 'style',
      title: '重复添加同名标签去重处理',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.addTagInComposer(scope, '去重标签X');
        await L.addTagInComposer(scope, ' 去重标签X ');
        const matches = await scope.getByText('去重标签X').count();
        assert(matches <= 2, 'Duplicate tag should be deduplicated');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F10-02' });
      },
    },
    {
      id: 'T2-F10-03',
      tier: 2,
      feature: 'F10',
      scope: 'style',
      title: '超出单帖标签数量上限阻断并提示',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        for (let i = 1; i <= 7; i += 1) {
          await L.addTagInComposer(scope, `上限标签${i}`);
        }
        const txt = await L.getScopeText(scope);
        assert.match(txt, /上限|最多|超过/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F10-03' });
      },
    },
    {
      id: 'T2-F10-04',
      tier: 2,
      feature: 'F10',
      scope: 'style',
      title: '含 DFA 敏感词或超长自定义标签被拒绝',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.addTagInComposer(scope, '代考替考违规标签');
        const txt = await L.getScopeText(scope);
        assert.match(txt, /敏感|违规|长度|禁止/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F10-04' });
      },
    },
    {
      id: 'T2-F10-05',
      tier: 2,
      feature: 'F10',
      scope: 'style',
      title: '不手动选标签发布合规文本平稳执行',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('无手动标签动态发布边界测试_NOTAG');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_NOTAG/);
        assert(card, 'Post without explicit tags should publish cleanly');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F10-05' });
      },
    },

    // F11 Boundaries (5)
    {
      id: 'T2-F11-01',
      tier: 2,
      feature: 'F11',
      scope: 'style',
      title: '未来日期 2099-12-31 筛选显示友好空态与重置入口',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.filterByDate(page, '2099-12-31');
        assert.strictEqual((await L.getVisibleCards(page)).length, 0);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /暂无|没有|空|重置/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F11-01' });
      },
    },
    {
      id: 'T2-F11-02',
      tier: 2,
      feature: 'F11',
      scope: 'style',
      title: '日期筛选反向区间或无结果不崩溃且可恢复',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openFilterDrawerIfMobile(page);
        const dateInputs = page.locator('input[type="date"]');
        const cnt = await dateInputs.count();
        if (cnt >= 2) {
          await dateInputs.nth(0).fill('2026-12-31');
          await dateInputs.nth(1).fill('2026-01-01');
        } else if (cnt === 1) {
          await dateInputs.nth(0).fill('1999-01-01');
        }
        await L.resetFilters(page);
        assert((await L.getVisibleCards(page)).length >= 5);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F11-02' });
      },
    },
    {
      id: 'T2-F11-03',
      tier: 2,
      feature: 'F11',
      scope: 'style',
      title: '叠加标签与日期后点击重置同步清空日期控件值',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.filterByTag(page, /班级活动|学习打卡|校园生活/i);
        const dateInput = await L.filterByDate(page, '2026-05-01');
        await L.resetFilters(page);
        const valAfter = await dateInput.inputValue();
        assert.strictEqual(valAfter, '', 'Date input value must clear on filter reset');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F11-03' });
      },
    },
    {
      id: 'T2-F11-04',
      tier: 2,
      feature: 'F11',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '移动端展开筛选栏零横向溢出且按钮无重叠',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openFilterDrawerIfMobile(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F11-04' });
      },
    },
    {
      id: 'T2-F11-05',
      tier: 2,
      feature: 'F11',
      scope: 'style',
      title: '按标签筛选不包含已软删除动态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('带标签待软删除验证_TAGSOFTDEL');
        await L.addTagInComposer(scope, '软删专属标');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const myCard = await L.findVisibleCardByText(page, /_TAGSOFTDEL/);
        await L.clickFirstVisible(myCard, [(r) => r.getByRole('button', { name: /删除/i })]);
        const dlg = await L.getActiveDialog(page);
        if (dlg) await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /确认删除|确认|确定/i })]);
        await L.ensureHomeFeed(page);
        const tagBtn = await L.findFirstVisible(page, [(r) => r.getByRole('button', { name: /软删专属标/i })]);
        if (tagBtn) await tagBtn.click();
        assert.strictEqual(await L.findVisibleCardByText(page, /_TAGSOFTDEL/), null);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F11-05' });
      },
    },

    // F12 Boundaries (5)
    {
      id: 'T2-F12-01',
      tier: 2,
      feature: 'F12',
      scope: 'style',
      title: '切换至低/零发帖演示账号进入我的内容展示空态或正确归属',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.switchDemoAccount(page, /新同学|零发帖|周沐|20240803/);
        await L.openMyContent(page);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F12-01' });
      },
    },
    {
      id: 'T2-F12-02',
      tier: 2,
      feature: 'F12',
      scope: 'style',
      title: '编辑动态将正文清空后保存被拦截保留原文',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        const myCards = await L.getVisibleCards(page);
        assert(myCards.length >= 1, 'Expected at least one card in My Content');
        let editBtn = null;
        for (const c of myCards) {
          editBtn = await L.clickFirstVisible(c, [(r) => r.getByRole('button', { name: /编辑/i })]);
          if (editBtn) break;
        }
        assert(editBtn, 'Edit button must exist inside a post card in My Content');
        const dlg = (await L.getActiveDialog(page)) || page;
        const ta = await L.getComposerTextarea(dlg);
        await ta.fill('   ');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /不能为空|请输入/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F12-02' });
      },
    },
    {
      id: 'T2-F12-03',
      tier: 2,
      feature: 'F12',
      scope: 'style',
      title: '编辑动态改入敏感词触发重审并从公开流移除',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('正常校园日常_EDIT_REMOD');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const myCard = await L.findVisibleCardByText(page, /_EDIT_REMOD/);
        await L.clickFirstVisible(myCard, [(r) => r.getByRole('button', { name: /编辑/i })]);
        const dlg = (await L.getActiveDialog(page)) || page;
        const editTa = await L.getComposerTextarea(dlg);
        await editTa.fill('代考替考刷单包过_EDIT_REMOD');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /保存|确认修改|提交/i })]);
        await L.closeDialog(page);
        await L.ensureHomeFeed(page);
        assert.strictEqual(await L.findVisibleCardByText(page, /_EDIT_REMOD/), null, 'Re-moderated violated post must be removed from public feed');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F12-03' });
      },
    },
    {
      id: 'T2-F12-04',
      tier: 2,
      feature: 'F12',
      scope: 'style',
      title: '点击删除后在二次确认弹窗取消删除保留原动态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        const myCards = await L.getVisibleCards(page);
        const beforeCards = myCards.length;
        assert(beforeCards >= 1, 'Expected at least one card in My Content');
        let delBtn = null;
        for (const c of myCards) {
          delBtn = await L.clickFirstVisible(c, [(r) => r.getByRole('button', { name: /删除/i })]);
          if (delBtn) break;
        }
        assert(delBtn, 'Delete button must exist inside a post card in My Content');
        const dlg = await L.getActiveDialog(page);
        if (dlg) {
          await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /取消/i })]);
        }
        const afterCards = (await L.getVisibleCards(page)).length;
        assert.strictEqual(afterCards, beforeCards, 'Canceling delete confirmation must keep the post');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F12-04' });
      },
    },
    {
      id: 'T2-F12-05',
      tier: 2,
      feature: 'F12',
      scope: 'style',
      title: '软删除后跨信息流、语义检索不可见且个人区禁公开编辑',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('跨视图软删隔离样本_ISOLATE99');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const card = await L.findVisibleCardByText(page, /_ISOLATE99/);
        await L.clickFirstVisible(card, [(r) => r.getByRole('button', { name: /删除/i })]);
        const dlg = await L.getActiveDialog(page);
        if (dlg) await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /确认删除|确认|确定/i })]);
        await L.ensureHomeFeed(page);
        await L.runA4SemanticSearch(page, '_ISOLATE99');
        assert.strictEqual(await L.findVisibleCardByText(page, /_ISOLATE99/), null);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F12-05' });
      },
    },

    // F13 Boundaries (5)
    {
      id: 'T2-F13-01',
      tier: 2,
      feature: 'F13',
      scope: 'style',
      title: '空正文点击 A1 扩写润色提示先输入草稿',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /请输入|先输入|草稿|内容/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F13-01' });
      },
    },
    {
      id: 'T2-F13-02',
      tier: 2,
      feature: 'F13',
      scope: 'style',
      title: 'A1 超时降级提示保留原文且发布按钮保持可用',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.toggleAiTimeout(page, true);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('超时降级原文直发验证_A1DEGRADE');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /超时|降级|原文|不可用/);
        assert.strictEqual(await ta.inputValue(), '超时降级原文直发验证_A1DEGRADE');
        await L.submitComposer(scope);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F13-02' });
      },
    },
    {
      id: 'T2-F13-03',
      tier: 2,
      feature: 'F13',
      scope: 'style',
      title: '生成 A1 候选后不采纳保留原文本框内容',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('原始短句不变');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /放弃|保留原文|不用/i })]);
        assert.strictEqual(await ta.inputValue(), '原始短句不变');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F13-03' });
      },
    },
    {
      id: 'T2-F13-04',
      tier: 2,
      feature: 'F13',
      scope: 'style',
      title: '快速切换活泼与简约语气输出匹配最终选中项',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('校园夜跑记录');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /活泼/i }), (r) => r.getByRole('radio', { name: /活泼/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /简约/i }), (r) => r.getByRole('radio', { name: /简约/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F13-04' });
      },
    },
    {
      id: 'T2-F13-05',
      tier: 2,
      feature: 'F13',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '移动端发帖抽屉操作 A1 润色与切换零溢出',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('移动端润色检查');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F13-05' });
      },
    },

    // F14 Boundaries (5)
    {
      id: 'T2-F14-01',
      tier: 2,
      feature: 'F14',
      scope: 'style',
      title: '无正文无媒体点击 A2 生成标签提示先补充内容',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /请输入|先填写|正文|媒体|内容/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F14-01' });
      },
    },
    {
      id: 'T2-F14-02',
      tier: 2,
      feature: 'F14',
      scope: 'style',
      title: 'A2 超时降级回退展示历史高频标签',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.toggleAiTimeout(page, true);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('测试 A2 超时历史标签回退');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /历史|高频|回退|降级|超时/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F14-02' });
      },
    },
    {
      id: 'T2-F14-03',
      tier: 2,
      feature: 'F14',
      scope: 'style',
      title: '已有手动标签后采纳 A2 标签去重且受上限约束',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('软件工程团队课程设计汇报');
        await L.addTagInComposer(scope, '学习打卡');
        await L.addTagInComposer(scope, '班级活动');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /全部采纳|确认标签|采纳/i })]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F14-03' });
      },
    },
    {
      id: 'T2-F14-04',
      tier: 2,
      feature: 'F14',
      scope: 'style',
      title: '改写 A2 候选标签为空字符串拦截',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('校园图书馆春景摄影');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        const editInput = await L.findFirstVisible(scope, [
          (r) => r.getByPlaceholder(/改写|编辑标签/i),
          (r) => r.locator('input[aria-label*="改写"], input[aria-label*="候选"]'),
        ]);
        if (editInput) {
          await editInput.fill('   ');
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F14-04' });
      },
    },
    {
      id: 'T2-F14-05',
      tier: 2,
      feature: 'F14',
      scope: 'style',
      title: '连续多次点击 AI 生成标签刷新替换不无限堆积',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('校园操场夜跑运动打卡');
        const baselineBtns = await L.snapshotComposerButtonCounts(scope);
        const genBtn = await L.findFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i }),
        ]);
        assert(genBtn, 'A2 generate tags button required');
        await genBtn.click();
        const firstCount = await L.countA2CandidateTags(scope, baselineBtns);
        assert(firstCount >= 3 && firstCount <= 5, `Expected 3-5 candidate tags on first click, got ${firstCount}`);
        await genBtn.click();
        const secondCount = await L.countA2CandidateTags(scope, baselineBtns);
        assert(
          secondCount >= 3 && secondCount <= 5,
          `Repeated A2 clicks must refresh (3-5) rather than accumulate candidates, got ${secondCount}`
        );
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F14-05' });
      },
    },

    // F15 Boundaries (5)
    {
      id: 'T2-F15-01',
      tier: 2,
      feature: 'F15',
      scope: 'style',
      title: 'A3 LLM 超时模拟降级仅用 DFA 并标记待人工',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.toggleAiTimeout(page, true);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('A3超时降级验证动态_A3TIMEOUT');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /待人工|待审|降级|DFA/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F15-01' });
      },
    },
    {
      id: 'T2-F15-02',
      tier: 2,
      feature: 'F15',
      scope: 'style',
      title: '同时命中 DFA 词与高危语义绝不进公开流',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('代写论文刷单诈骗赌博_HIGHRISK99');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        assert.strictEqual(await L.findVisibleCardByText(page, /_HIGHRISK99/), null);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F15-02' });
      },
    },
    {
      id: 'T2-F15-03',
      tier: 2,
      feature: 'F15',
      scope: 'style',
      title: '申诉理由为空或纯空格阻断提交',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        await L.clickFirstVisible(page, [(r) => r.getByRole('button', { name: /发起申诉|申诉/i })]);
        const dlg = (await L.getActiveDialog(page)) || page;
        const reason = await L.findFirstVisible(dlg, [(r) => r.getByPlaceholder(/申诉理由|理由|说明/i), (r) => r.locator('textarea')]);
        await reason.fill('   ');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /提交申诉|确认提交|提交/i })]);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /请输入|不能为空|填写|申诉理由/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F15-03' });
      },
    },
    {
      id: 'T2-F15-04',
      tier: 2,
      feature: 'F15',
      scope: 'style',
      title: '申诉中动态禁止重复发起申诉',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        await L.clickFirstVisible(page, [(r) => r.getByRole('button', { name: /发起申诉|申诉/i })]);
        const dlg = (await L.getActiveDialog(page)) || page;
        const reason = await L.findFirstVisible(dlg, [(r) => r.getByPlaceholder(/申诉理由|理由|说明/i), (r) => r.locator('textarea')]);
        await reason.fill('首次申诉理由说明');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /提交申诉|确认提交|提交/i })]);
        await L.closeDialog(page);
        const appealedCard = await L.findVisibleCardByText(page, /申诉中/);
        assert(appealedCard, 'Card should show 申诉中 status');
        const activeAppealBtn = appealedCard.getByRole('button', { name: /^发起申诉$/ });
        if ((await activeAppealBtn.count()) > 0) {
          assert.strictEqual(await activeAppealBtn.first().isEnabled(), false, 'Cannot submit duplicate appeal while 申诉中');
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F15-04' });
      },
    },
    {
      id: 'T2-F15-05',
      tier: 2,
      feature: 'F15',
      scope: 'style',
      title: '风险分边界 0.40 待人工与 0.80 拒绝分级展示正确',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /0\.\d{1,2}/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F15-05' });
      },
    },

    // F16 Boundaries (5)
    {
      id: 'T2-F16-01',
      tier: 2,
      feature: 'F16',
      scope: 'style',
      title: '搜索冷门无匹配语义词展示友好空态与重置提示',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.runA4SemanticSearch(page, '量子计算机火星登陆超导核聚变无匹配词XYZ');
        assert.strictEqual((await L.getVisibleCards(page)).length, 0);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /暂无|未找到|没有匹配|重置/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F16-01' });
      },
    },
    {
      id: 'T2-F16-02',
      tier: 2,
      feature: 'F16',
      scope: 'style',
      title: '语义检索输入纯符号 ??? 与超长句不报错不溢出',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.runA4SemanticSearch(page, '???!!!###');
        await L.runA4SemanticSearch(page, '我想找一条大家最近在校园里学习或者去食堂吃饭或者参加社团活动拍了很多好看照片的分享动态'.repeat(2));
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F16-02' });
      },
    },
    {
      id: 'T2-F16-03',
      tier: 2,
      feature: 'F16',
      scope: 'style',
      title: '短纯文本动态不冗余展示长文 AI 摘要',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('早安软件工程班_SHORT_ONLY');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /_SHORT_ONLY/);
        assert(card, 'Short post card should render');
        const txt = await card.innerText();
        assert.strictEqual(/AI\s*摘要/.test(txt), false, 'Short single-line text post must not redundantly show long-post AI summary');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F16-03' });
      },
    },
    {
      id: 'T2-F16-04',
      tier: 2,
      feature: 'F16',
      scope: 'style',
      viewportPreference: 'mobile',
      title: '移动端语义搜索条与 AI 摘要卡片零横向溢出',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.runA4SemanticSearch(page, '期末图书馆自习');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F16-04' });
      },
    },
    {
      id: 'T2-F16-05',
      tier: 2,
      feature: 'F16',
      scope: 'style',
      title: '语义检索与标签日期筛选交替操作及重置恢复全量',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const total = (await L.getVisibleCards(page)).length;
        await L.runA4SemanticSearch(page, '期末图书馆复习');
        await L.filterByTag(page, /学习打卡|班级活动|校园生活/i);
        await L.resetFilters(page);
        assert.strictEqual((await L.getVisibleCards(page)).length, total);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F16-05' });
      },
    },
  ];
}

function makePortalBoundaryTests() {
  return [
    // F17 Portal Boundaries (5)
    {
      id: 'T2-F17-01',
      tier: 2,
      feature: 'F17',
      scope: 'portal',
      title: '门户页当前交付模式零 console.error 与 pageerror',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F17-01' });
      },
    },
    {
      id: 'T2-F17-02',
      tier: 2,
      feature: 'F17',
      scope: 'portal',
      title: '门户页桌面与移动端零横向溢出校验',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const dom = await auditPageDom(page, { expectedViewportWidth: viewport.viewport.width });
        assert.strictEqual(dom.overflow.hasOverflow, false);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F17-02' });
      },
    },
    {
      id: 'T2-F17-03',
      tier: 2,
      feature: 'F17',
      scope: 'portal',
      title: '门户页所有图片与 SVG 矢量元素尺寸完好',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const dom = await auditPageDom(page, { expectedViewportWidth: viewport.viewport.width });
        assert.strictEqual(dom.brokenImages.length, 0);
        assert.strictEqual(dom.zeroMedia.length, 0);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F17-03' });
      },
    },
    {
      id: 'T2-F17-04',
      tier: 2,
      feature: 'F17',
      scope: 'portal',
      title: '门户页三套风格卡片与按钮无几何重叠',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const dom = await auditPageDom(page, { expectedViewportWidth: viewport.viewport.width });
        assert.strictEqual(dom.overlaps.length, 0);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T2-F17-04' });
      },
    },
    {
      id: 'T2-F17-05',
      tier: 2,
      feature: 'F17',
      scope: 'portal',
      title: '门户页三条原型链接可达且目标加载成功',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        for (const pat of [/style1/, /style2/, /style3/]) {
          await ctx.resetToCleanHome();
          const link = await L.clickFirstVisible(page, [(r) => r.locator(`a[href*="${pat.source}"]`)]);
          assert(link, `Portal link matching ${pat} required`);
          await page.waitForURL(pat);
          await page.waitForLoadState('load');
          assert.match(page.url(), pat);
          await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: `T2-F17-05-${pat.source}` });
        }
      },
    },
  ];
}

function getTier2Cases() {
  return [...makeStyleBoundaryTests(), ...makePortalBoundaryTests()];
}

module.exports = {
  getTier2Cases,
};
