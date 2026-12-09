'use strict';

const assert = require('assert');
const L = require('../lib/locators');
const { assertPageHealthy, auditPageDom } = require('../lib/auditor');

function makeStyleTests() {
  return [
    // F1: 用户登录与鉴权交互 (5)
    {
      id: 'T1-F01-01',
      tier: 1,
      feature: 'F1',
      scope: 'style',
      title: '默认演示学生登录态与班级圈徽章可见',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const bodyText = await page.locator('body').innerText();
        assert.match(bodyText, /林知夏|20240801|软件|校园圈/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F01-01' });
      },
    },
    {
      id: 'T1-F01-02',
      tier: 1,
      feature: 'F1',
      scope: 'style',
      title: '退出登录进入未登录引导态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const ok = await L.logout(page);
        assert(ok, 'Logout action should succeed');
        const loginBtn = await L.findFirstVisible(page, [
          (r) => r.getByRole('button', { name: /登录|立即登录/i }),
        ]);
        assert(loginBtn, 'Login button must be visible after logout');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F01-02' });
      },
    },
    {
      id: 'T1-F01-03',
      tier: 1,
      feature: 'F1',
      scope: 'style',
      title: '未登录状态使用有效学号与密码重新登录',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.logout(page);
        await L.loginWithCredentials(page, '20240801', '123456');
        const bodyText = await page.locator('body').innerText();
        assert.match(bodyText, /林知夏|20240801/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F01-03' });
      },
    },
    {
      id: 'T1-F01-04',
      tier: 1,
      feature: 'F1',
      scope: 'style',
      title: '切换另一位班级同学演示账号',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const switched = await L.switchDemoAccount(page, /陈屿|沈砚|周沐|同学|20240802/);
        assert(switched, 'Demo account switch should succeed');
        const bodyText = await page.locator('body').innerText();
        assert.match(bodyText, /陈屿|沈砚|周沐|20240802/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F01-04' });
      },
    },
    {
      id: 'T1-F01-05',
      tier: 1,
      feature: 'F1',
      scope: 'style',
      title: '切换账号后刷新页面保留登录态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.switchDemoAccount(page, /陈屿|沈砚|周沐|20240802/);
        await page.reload({ waitUntil: 'load' });
        const bodyText = await page.locator('body').innerText();
        assert.match(bodyText, /陈屿|沈砚|周沐|20240802/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F01-05' });
      },
    },

    // F2: 登录密码设置与修改 (5)
    {
      id: 'T1-F02-01',
      tier: 1,
      feature: 'F2',
      scope: 'style',
      title: '打开修改/设置密码弹窗表单',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        const pwCount = await scope.locator('input[type="password"]').count();
        assert(pwCount >= 2, `Expected >=2 password inputs, got ${pwCount}`);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F02-01' });
      },
    },
    {
      id: 'T1-F02-02',
      tier: 1,
      feature: 'F2',
      scope: 'style',
      title: '输入正确原密码与一致新密码保存成功',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        await L.fillPasswordForm(scope, '123456', 'Campus2026', 'Campus2026');
        const text = await page.locator('body').innerText();
        assert.match(text, /成功|已更新|修改成功|已保存/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F02-02' });
      },
    },
    {
      id: 'T1-F02-03',
      tier: 1,
      feature: 'F2',
      scope: 'style',
      title: '修改密码后退出并用新密码登录成功',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        await L.fillPasswordForm(scope, '123456', 'NewPass888', 'NewPass888');
        await L.closeDialog(page);
        await L.logout(page);
        await L.loginWithCredentials(page, '20240801', 'NewPass888');
        const text = await page.locator('body').innerText();
        assert.match(text, /林知夏|20240801/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F02-03' });
      },
    },
    {
      id: 'T1-F02-04',
      tier: 1,
      feature: 'F2',
      scope: 'style',
      title: '首次设置/重置登录密码并确认',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        await L.fillPasswordForm(scope, '123456', 'InitPass99', 'InitPass99');
        const text = await page.locator('body').innerText();
        assert.match(text, /成功|已更新|已设置/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F02-04' });
      },
    },
    {
      id: 'T1-F02-05',
      tier: 1,
      feature: 'F2',
      scope: 'style',
      title: '改密弹窗中途取消关闭不影响原登录态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openPasswordModal(page);
        const firstPw = scope.locator('input[type="password"]').first();
        await firstPw.fill('123456');
        await L.closeDialog(page);
        const activeDlg = await L.getActiveDialog(page);
        assert.strictEqual(activeDlg, null, 'Password dialog should close on cancel');
        const text = await page.locator('body').innerText();
        assert.match(text, /林知夏|20240801/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F02-05' });
      },
    },

    // F3: 个人资料与头像上传 (5)
    {
      id: 'T1-F03-01',
      tier: 1,
      feature: 'F3',
      scope: 'style',
      title: '打开个人资料编辑界面并校验当前头像完好',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const nick = await L.findFirstVisible(scope, [
          (r) => r.getByLabel(/昵称/i),
          (r) => r.getByPlaceholder(/昵称/i),
        ]);
        assert(nick, 'Nickname input should be visible in profile editor');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F03-01' });
      },
    },
    {
      id: 'T1-F03-02',
      tier: 1,
      feature: 'F3',
      scope: 'style',
      title: '修改昵称与个人简介并保存成功',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const nick = await L.findFirstVisible(scope, [
          (r) => r.getByLabel(/昵称/i),
          (r) => r.getByPlaceholder(/昵称/i),
        ]);
        const bio = await L.findFirstVisible(scope, [
          (r) => r.getByLabel(/简介|签名/i),
          (r) => r.getByPlaceholder(/简介|签名/i),
        ]);
        assert(nick, 'Nickname field required');
        await nick.fill('林知夏·软件2401');
        if (bio) await bio.fill('热爱校园摄影与软件工程');
        await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /保存|确认修改|提交/i }),
        ]);
        const text = await page.locator('body').innerText();
        assert.match(text, /林知夏·软件2401/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F03-02' });
      },
    },
    {
      id: 'T1-F03-03',
      tier: 1,
      feature: 'F3',
      scope: 'style',
      title: '从预设校园头像库选择新头像并保存',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const presetBtn = await L.clickFirstVisible(scope, [
          (r) => r.locator('button[aria-label*="头像"], button[aria-label*="预设"]').nth(1),
          (r) => r.locator('button[aria-label*="头像"], button[aria-label*="预设"]').first(),
        ]);
        assert(presetBtn, 'Preset avatar button should exist');
        await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /保存|确认修改|提交/i }),
        ]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F03-03' });
      },
    },
    {
      id: 'T1-F03-04',
      tier: 1,
      feature: 'F3',
      scope: 'style',
      title: '通过 input[type=file] 上传本地图片更新头像',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const fileInput = scope.locator('input[type="file"][accept*="image"], input[type="file"]').first();
        assert((await fileInput.count()) > 0, 'Avatar file input must exist');
        await fileInput.setInputFiles(assets.avatarPng);
        await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /保存|确认修改|提交/i }),
        ]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F03-04' });
      },
    },
    {
      id: 'T1-F03-05',
      tier: 1,
      feature: 'F3',
      scope: 'style',
      title: '保存新资料后返回主信息流确认同步显示',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openProfileModal(page);
        const nick = await L.findFirstVisible(scope, [
          (r) => r.getByLabel(/昵称/i),
          (r) => r.getByPlaceholder(/昵称/i),
        ]);
        await nick.fill('夏夏同学');
        const fileInput = scope.locator('input[type="file"]').first();
        if ((await fileInput.count()) > 0) {
          await fileInput.setInputFiles(assets.avatarPng);
        }
        await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /保存|确认修改|提交/i }),
        ]);
        await L.closeDialog(page);
        await L.ensureHomeFeed(page);
        const text = await page.locator('body').innerText();
        assert.match(text, /夏夏同学/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F03-05' });
      },
    },

    // F4: 多媒体动态发布与视频转码 (5)
    {
      id: 'T1-F04-01',
      tier: 1,
      feature: 'F4',
      scope: 'style',
      title: '发布合法纯文本校园动态成功上墙',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        assert(ta, 'Composer textarea required');
        const postText = '今天软件工程小组讨论顺利完成，收获满满！';
        await ta.fill(postText);
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /软件工程小组讨论顺利完成/);
        assert(card, 'Newly published text post should appear in feed');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F04-01' });
      },
    },
    {
      id: 'T1-F04-02',
      tier: 1,
      feature: 'F4',
      scope: 'style',
      title: '上传单张图片发布图文动态',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('教学楼傍晚的晚霞太美了，单图留念');
        const imgInput = scope.locator('input[type="file"][accept*="image"], input[type="file"]').first();
        if ((await imgInput.count()) > 0) {
          await imgInput.setInputFiles(assets.photoPng1);
        } else {
          await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /预设图片|示例图/i })]);
        }
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /教学楼傍晚的晚霞/);
        assert(card, 'Single-image post should render in feed');
        assert((await card.locator('img').count()) >= 1, 'Card must contain rendered image');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F04-02' });
      },
    },
    {
      id: 'T1-F04-03',
      tier: 1,
      feature: 'F4',
      scope: 'style',
      title: '上传多张图片发布多图动态',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('校园银杏大道多图打卡合集');
        const imgInput = scope.locator('input[type="file"][accept*="image"], input[type="file"]').first();
        if ((await imgInput.count()) > 0) {
          const isMultiple = await imgInput.evaluate((el) => el.hasAttribute('multiple'));
          if (isMultiple) {
            await imgInput.setInputFiles([assets.photoPng1, assets.photoPng2]);
          } else {
            await imgInput.setInputFiles(assets.photoPng1);
            await imgInput.setInputFiles(assets.photoPng2);
          }
        }
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /校园银杏大道多图打卡/);
        assert(card, 'Multi-image post should render in feed');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F04-03' });
      },
    },
    {
      id: 'T1-F04-04',
      tier: 1,
      feature: 'F4',
      scope: 'style',
      title: '发布校园视频动态并经历转码中至就绪状态过渡',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('社团招新现场短视频分享');
        const vidPreset = await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /预设视频|校园视频|示例视频|添加视频/i }),
        ]);
        if (!vidPreset) {
          const vidInput = scope.locator('input[type="file"][accept*="video"], input[type="file"]').last();
          await vidInput.setInputFiles(assets.videoMp4);
        }
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /社团招新现场短视频/);
        assert(card, 'Video post card must appear in feed');
        // Wait for transcode ready transition (up to 6s)
        await card.getByText(/就绪|可播放|播放/).first().waitFor({ state: 'visible', timeout: 6000 });
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F04-04' });
      },
    },
    {
      id: 'T1-F04-05',
      tier: 1,
      feature: 'F4',
      scope: 'style',
      title: '视频就绪后点击播放按钮进入播放中状态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const vidCard = await L.findVisibleCardByText(page, /视频|播放|vlog|操场|合唱|路演/i);
        assert(vidCard, 'Seed or existing video post card must exist');
        const detail = await L.openPostDetail(page, vidCard);
        const playBtn = await L.clickFirstVisible(detail, [
          (r) => r.getByRole('button', { name: /播放|Play/i }),
        ]);
        assert(playBtn, 'Play button should be clickable');
        const pauseBtn = await L.findFirstVisible(detail, [
          (r) => r.getByRole('button', { name: /暂停|Pause/i }),
        ]);
        assert(pauseBtn, 'Pause button should appear while video is playing');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F04-05' });
      },
    },

    // F5: 信息流列表展示 (5)
    {
      id: 'T1-F05-01',
      tier: 1,
      feature: 'F5',
      scope: 'style',
      title: '信息流首屏展示不少于5条真实校园圈动态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const cards = await L.getVisibleCards(page);
        assert(cards.length >= 5, `Expected >=5 seed feed cards, got ${cards.length}`);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F05-01' });
      },
    },
    {
      id: 'T1-F05-02',
      tier: 1,
      feature: 'F5',
      scope: 'style',
      title: '动态卡片展示作者、时间、正文、标签与互动计数',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        assert(card, 'At least one feed card required');
        const txt = await card.innerText();
        assert(txt.length > 20, 'Feed card text should be substantial');
        assert.match(txt, /\d+/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F05-02' });
      },
    },
    {
      id: 'T1-F05-03',
      tier: 1,
      feature: 'F5',
      scope: 'style',
      title: '信息流所有可见图片加载完整',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const dom = await auditPageDom(page, { expectedViewportWidth: viewport.viewport.width });
        assert.strictEqual(dom.brokenImages.length, 0, `Broken images found: ${JSON.stringify(dom.brokenImages)}`);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F05-03' });
      },
    },
    {
      id: 'T1-F05-04',
      tier: 1,
      feature: 'F5',
      scope: 'style',
      title: '滚动浏览全量动态无重叠无横向溢出',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F05-04' });
      },
    },
    {
      id: 'T1-F05-05',
      tier: 1,
      feature: 'F5',
      scope: 'style',
      title: '验证三套风格各自视觉布局特征完整渲染',
      async run(ctx) {
        const { page, auditor, viewport, style } = ctx;
        await ctx.resetToCleanHome();
        const cards = await L.getVisibleCards(page);
        assert(cards.length >= 5, 'Must render seed cards');
        const boxes = [];
        for (const c of cards.slice(0, 4)) {
          const b = await c.boundingBox();
          if (b) boxes.push(b);
        }
        assert(boxes.length >= 2, `Style ${style} must lay out visible cards with geometry`);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F05-05' });
      },
    },

    // F6: 动态详情查看 (5)
    {
      id: 'T1-F06-01',
      tier: 1,
      feature: 'F6',
      scope: 'style',
      title: '点击多图动态打开详情展示画廊',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = await L.findVisibleCardByText(page, /多图|画廊|图集|1\/|2\/|银杏|十佳|美食|图书馆/i);
        assert(card, 'Multi-image post card should exist');
        const detail = await L.openPostDetail(page, card);
        const imgs = await detail.locator('img').count();
        assert(imgs >= 1, 'Detail view must display gallery images');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F06-01' });
      },
    },
    {
      id: 'T1-F06-02',
      tier: 1,
      feature: 'F6',
      scope: 'style',
      title: '详情多图画廊切换下一张图片',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const cards = await L.getVisibleCards(page);
        let switched = false;
        for (const card of cards) {
          const detail = await L.openPostDetail(page, card);
          const nextBtn = await L.clickFirstVisible(detail, [
            (r) => r.getByRole('button', { name: /下一张|Next|›|>/i }),
          ]);
          if (nextBtn) {
            switched = true;
            break;
          }
          await L.closeDialog(page);
        }
        assert(switched, 'At least one multi-image post detail must support next-image switching');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F06-02' });
      },
    },
    {
      id: 'T1-F06-03',
      tier: 1,
      feature: 'F6',
      scope: 'style',
      title: '视频详情支持播放、暂停与进度条拖动',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const vidCard = await L.findVisibleCardByText(page, /视频|播放|vlog|操场|合唱|路演/i);
        assert(vidCard, 'Video card required');
        const detail = await L.openPostDetail(page, vidCard);
        await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /播放|Play/i })]);
        const scrubber = await L.findFirstVisible(detail, [
          (r) => r.locator('input[type="range"]'),
          (r) => r.getByRole('slider'),
        ]);
        if (scrubber) {
          await scrubber.fill('50').catch(async () => {
            await scrubber.click();
          });
        }
        await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /暂停|Pause/i })]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F06-03' });
      },
    },
    {
      id: 'T1-F06-04',
      tier: 1,
      feature: 'F6',
      scope: 'style',
      title: '详情展示完整标签、评分分布与评论列表',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        const text = await L.getScopeText(detail);
        assert.match(text, /评论|评分/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F06-04' });
      },
    },
    {
      id: 'T1-F06-05',
      tier: 1,
      feature: 'F6',
      scope: 'style',
      title: '点击关闭按钮返回主信息流',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        await L.openPostDetail(page, card);
        const closed = await L.closeDialog(page);
        assert(closed, 'Detail modal/drawer should close cleanly');
        const dlg = await L.getActiveDialog(page);
        assert.strictEqual(dlg, null, 'No modal should remain open after close');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F06-05' });
      },
    },

    // F7: 动态点赞 (5)
    {
      id: 'T1-F07-01',
      tier: 1,
      feature: 'F7',
      scope: 'style',
      title: '信息流卡片点赞计数+1',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const before = await L.getLikeCountAndPressed(card);
        await L.clickLike(card);
        const after = await L.getLikeCountAndPressed(card);
        assert.strictEqual(after.count, before.pressed ? before.count - 1 : before.count + 1);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F07-01' });
      },
    },
    {
      id: 'T1-F07-02',
      tier: 1,
      feature: 'F7',
      scope: 'style',
      title: '再次点击取消点赞计数-1',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const initial = await L.getLikeCountAndPressed(card);
        await L.clickLike(card);
        await L.clickLike(card);
        const finalState = await L.getLikeCountAndPressed(card);
        assert.strictEqual(finalState.count, initial.count);
        assert.strictEqual(finalState.pressed, initial.pressed);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F07-02' });
      },
    },
    {
      id: 'T1-F07-03',
      tier: 1,
      feature: 'F7',
      scope: 'style',
      title: '详情视图内点击点赞即时切换',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        const before = await L.getLikeCountAndPressed(detail);
        await L.clickLike(detail);
        const after = await L.getLikeCountAndPressed(detail);
        assert.notStrictEqual(after.pressed, before.pressed);
        assert.strictEqual(after.count, before.pressed ? before.count - 1 : before.count + 1);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F07-03' });
      },
    },
    {
      id: 'T1-F07-04',
      tier: 1,
      feature: 'F7',
      scope: 'style',
      title: '详情点赞后关闭详情卡片计数同步一致',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.clickLike(detail);
        const detailState = await L.getLikeCountAndPressed(detail);
        await L.closeDialog(page);
        const cardState = await L.getLikeCountAndPressed((await L.getVisibleCards(page))[0]);
        assert.strictEqual(cardState.count, detailState.count);
        assert.strictEqual(cardState.pressed, detailState.pressed);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F07-04' });
      },
    },
    {
      id: 'T1-F07-05',
      tier: 1,
      feature: 'F7',
      scope: 'style',
      title: '对两条不同动态分别点赞互不串扰',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const cards = await L.getVisibleCards(page);
        assert(cards.length >= 2, 'Need >=2 cards');
        const c1Before = await L.getLikeCountAndPressed(cards[0]);
        const c2Before = await L.getLikeCountAndPressed(cards[1]);
        await L.clickLike(cards[0]);
        await L.clickLike(cards[1]);
        const c1After = await L.getLikeCountAndPressed(cards[0]);
        const c2After = await L.getLikeCountAndPressed(cards[1]);
        assert.strictEqual(c1After.count, c1Before.pressed ? c1Before.count - 1 : c1Before.count + 1);
        assert.strictEqual(c2After.count, c2Before.pressed ? c2Before.count - 1 : c2Before.count + 1);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F07-05' });
      },
    },

    // F8: 1-5 分内容评分 (5)
    {
      id: 'T1-F08-01',
      tier: 1,
      feature: 'F8',
      scope: 'style',
      title: '点击5星评分更新个人评分与均分',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        await L.ratePost(card, 5);
        const stats = await L.getRatingStats(card);
        assert(stats.avg !== null && stats.avg >= 1 && stats.avg <= 5, 'Valid average score required');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F08-01' });
      },
    },
    {
      id: 'T1-F08-02',
      tier: 1,
      feature: 'F8',
      scope: 'style',
      title: '点击3星评分即时重算均分与人数',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        await L.ratePost(card, 3);
        const stats = await L.getRatingStats(card);
        assert(stats.avg !== null && stats.avg >= 1 && stats.avg <= 5, 'Average score must update');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F08-02' });
      },
    },
    {
      id: 'T1-F08-03',
      tier: 1,
      feature: 'F8',
      scope: 'style',
      title: '详情中完成评分后与信息流卡片同步一致',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.ratePost(detail, 4);
        const dStats = await L.getRatingStats(detail);
        await L.closeDialog(page);
        const cStats = await L.getRatingStats((await L.getVisibleCards(page))[0]);
        assert.strictEqual(cStats.avg, dStats.avg);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F08-03' });
      },
    },
    {
      id: 'T1-F08-04',
      tier: 1,
      feature: 'F8',
      scope: 'style',
      title: '同用户改评覆盖旧分且评分人数不重复累加',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        await L.ratePost(card, 5);
        const first = await L.getRatingStats(card);
        await L.ratePost(card, 1);
        const second = await L.getRatingStats(card);
        if (first.voters !== null && second.voters !== null) {
          assert.strictEqual(second.voters, first.voters, 'Voter count must not increase on overwrite');
        }
        if (first.avg !== null && second.avg !== null) {
          assert(second.avg <= first.avg, 'Average score should drop when rating changes from 5 to 1');
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F08-04' });
      },
    },
    {
      id: 'T1-F08-05',
      tier: 1,
      feature: 'F8',
      scope: 'style',
      title: '两条动态独立维护评分互不串扰',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const cards = await L.getVisibleCards(page);
        await L.ratePost(cards[0], 5);
        await L.ratePost(cards[1], 2);
        const s0 = await L.getRatingStats(cards[0]);
        const s1 = await L.getRatingStats(cards[1]);
        assert(s0.avg !== null && s1.avg !== null, 'Both cards must show valid averages');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F08-05' });
      },
    },

    // F9: 朋友圈式评论与回复 (5)
    {
      id: 'T1-F09-01',
      tier: 1,
      feature: 'F9',
      scope: 'style',
      title: '发表合法主评论并渲染在评论区',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '这张照片构图很棒，赞一个！');
        const txt = await L.getScopeText(detail);
        assert.match(txt, /这张照片构图很棒/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F09-01' });
      },
    },
    {
      id: 'T1-F09-02',
      tier: 1,
      feature: 'F9',
      scope: 'style',
      title: '点击已有评论回复按钮切换至回复目标态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        let replyBtn = await L.clickFirstVisible(detail, [
          (r) => r.getByRole('button', { name: /^回复|回复评论/i }),
        ]);
        if (!replyBtn) {
          await L.submitComment(detail, '先发一条测试评论用于回复');
          replyBtn = await L.clickFirstVisible(detail, [
            (r) => r.getByRole('button', { name: /^回复|回复评论/i }),
          ]);
        }
        assert(replyBtn, 'Reply trigger button must exist on comments');
        const txt = await L.getScopeText(detail);
        assert.match(txt, /回复|@/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F09-02' });
      },
    },
    {
      id: 'T1-F09-03',
      tier: 1,
      feature: 'F9',
      scope: 'style',
      title: '提交朋友圈式 @回复 条目',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        let replyBtn = await L.clickFirstVisible(detail, [
          (r) => r.getByRole('button', { name: /^回复|回复评论/i }),
        ]);
        if (!replyBtn) {
          await L.submitComment(detail, '预置评论');
          await L.clickFirstVisible(detail, [(r) => r.getByRole('button', { name: /^回复|回复评论/i })]);
        }
        await L.submitComment(detail, '同感，周末一起去！');
        const txt = await L.getScopeText(detail);
        assert.match(txt, /同感，周末一起去/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F09-03' });
      },
    },
    {
      id: 'T1-F09-04',
      tier: 1,
      feature: 'F9',
      scope: 'style',
      title: '详情新增评论后卡片评论总数同步增加',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const extractCommentCount = async (targetCard) => {
          const btn = await L.findFirstVisible(targetCard, [
            (r) => r.getByRole('button', { name: /评论|💬/i }),
            (r) => r.locator('[aria-label*="评论"]'),
          ]);
          if (btn) {
            const bTxt = ((await btn.innerText().catch(() => '')) + ' ' + ((await btn.getAttribute('aria-label').catch(() => '')) || '')).trim();
            const bm = bTxt.match(/(\d+)/);
            if (bm) return parseInt(bm[1], 10);
          }
          const cTxt = await targetCard.innerText();
          const m = cTxt.match(/(?:评论|💬)\s*[:：(]?\s*(\d+)|(\d+)\s*条?评论/);
          if (m) return parseInt(m[1] || m[2], 10);
          return null;
        };
        const card = (await L.getVisibleCards(page))[0];
        const beforeCount = await extractCommentCount(card);
        const detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '新增一条同步测试评论');
        await L.closeDialog(page);
        const cardAfter = (await L.getVisibleCards(page))[0];
        const afterCount = await extractCommentCount(cardAfter);
        assert(afterCount !== null, 'Card must show numeric comment count after adding comment');
        if (beforeCount !== null) {
          assert(afterCount >= beforeCount + 1, `Expected comment count >= ${beforeCount + 1}, got ${afterCount}`);
        } else {
          assert(afterCount >= 1, `Expected comment count >= 1, got ${afterCount}`);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F09-04' });
      },
    },
    {
      id: 'T1-F09-05',
      tier: 1,
      feature: 'F9',
      scope: 'style',
      title: '评论含中文标点及Emoji正常转义渲染',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const card = (await L.getVisibleCards(page))[0];
        const detail = await L.openPostDetail(page, card);
        await L.submitComment(detail, '太棒啦！🎉 下次活动记得叫上我～');
        const txt = await L.getScopeText(detail);
        assert.match(txt, /太棒啦！🎉/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F09-05' });
      },
    },

    // F10: 发帖打标 (5)
    {
      id: 'T1-F10-01',
      tier: 1,
      feature: 'F10',
      scope: 'style',
      title: '发帖器点击选择已有推荐标签',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const tagBtn = await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /班级活动|学习打卡|校园生活|食堂/i }),
        ]);
        assert(tagBtn, 'Recommended tag chip should be clickable in composer');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F10-01' });
      },
    },
    {
      id: 'T1-F10-02',
      tier: 1,
      feature: 'F10',
      scope: 'style',
      title: '发帖器新建自定义标签进入已选区',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.addTagInComposer(scope, '软件工程打卡');
        const txt = await L.getScopeText(scope);
        assert.match(txt, /软件工程打卡/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F10-02' });
      },
    },
    {
      id: 'T1-F10-03',
      tier: 1,
      feature: 'F10',
      scope: 'style',
      title: '移除已选自定义标签保留其他标签',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        await L.addTagInComposer(scope, '临时标签A');
        await L.addTagInComposer(scope, '保留标签B');
        await L.clickFirstVisible(scope, [
          (r) => r.locator('button[aria-label*="临时标签A"], [aria-label*="移除 临时标签A"]'),
          (r) => r.getByRole('button', { name: /临时标签A.*×|×.*临时标签A|移除.*临时标签A/i }),
        ]);
        const txt = await L.getScopeText(scope);
        assert.match(txt, /保留标签B/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F10-03' });
      },
    },
    {
      id: 'T1-F10-04',
      tier: 1,
      feature: 'F10',
      scope: 'style',
      title: '携带已选新旧标签发布动态并展示在卡片',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('带着自定义标签发布的新动态');
        await L.addTagInComposer(scope, '组队打卡');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /带着自定义标签发布的新动态/);
        assert(card, 'Post with custom tag should appear');
        assert.match(await card.innerText(), /组队打卡/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F10-04' });
      },
    },
    {
      id: 'T1-F10-05',
      tier: 1,
      feature: 'F10',
      scope: 'style',
      title: '新建标签自动加入筛选栏标签池',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('新标签进入筛选池测试');
        await L.addTagInComposer(scope, '实验专属标签');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openFilterDrawerIfMobile(page);
        const tagFilter = await L.findFirstVisible(page, [
          (r) => r.getByRole('button', { name: /实验专属标签/i }),
        ]);
        assert(tagFilter, 'New custom tag should be selectable in filter bar');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F10-05' });
      },
    },

    // F11: 按标签与按日期检索筛选 + 重置 (5)
    {
      id: 'T1-F11-01',
      tier: 1,
      feature: 'F11',
      scope: 'style',
      title: '点击标签芯片过滤对应动态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const allBefore = (await L.getVisibleCards(page)).length;
        await L.filterByTag(page, /班级活动|学习打卡|校园生活|美食|社团/i);
        const filtered = await L.getVisibleCards(page);
        assert(filtered.length >= 1 && filtered.length <= allBefore, 'Tag filter should narrow visible feed');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F11-01' });
      },
    },
    {
      id: 'T1-F11-02',
      tier: 1,
      feature: 'F11',
      scope: 'style',
      title: '点击全部或取消标签恢复全量动态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const allBefore = (await L.getVisibleCards(page)).length;
        await L.filterByTag(page, /班级活动|学习打卡|校园生活|美食|社团/i);
        await L.resetFilters(page);
        const afterReset = (await L.getVisibleCards(page)).length;
        assert.strictEqual(afterReset, allBefore, 'Resetting tag filter must restore all posts');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F11-02' });
      },
    },
    {
      id: 'T1-F11-03',
      tier: 1,
      feature: 'F11',
      scope: 'style',
      title: '通过 input[type=date] 按日期检索动态',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const firstCardText = await (await L.getVisibleCards(page))[0].innerText();
        const dateMatch = firstCardText.match(/(\d{4}-\d{2}-\d{2})/);
        const targetDate = dateMatch ? dateMatch[1] : new Date().toISOString().slice(0, 10);
        await L.filterByDate(page, targetDate);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F11-03' });
      },
    },
    {
      id: 'T1-F11-04',
      tier: 1,
      feature: 'F11',
      scope: 'style',
      title: '标签与日期组合检索交集',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.filterByTag(page, /班级活动|学习打卡|校园生活/i);
        const firstCard = (await L.getVisibleCards(page))[0];
        if (firstCard) {
          const m = (await firstCard.innerText()).match(/(\d{4}-\d{2}-\d{2})/);
          if (m) await L.filterByDate(page, m[1]);
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F11-04' });
      },
    },
    {
      id: 'T1-F11-05',
      tier: 1,
      feature: 'F11',
      scope: 'style',
      title: '一键重置筛选清空全部条件并恢复列表',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const total = (await L.getVisibleCards(page)).length;
        await L.filterByTag(page, /班级活动|学习打卡|校园生活/i);
        await L.filterByDate(page, '2026-01-01');
        const resetOk = await L.resetFilters(page);
        assert(resetOk, 'Reset filter button must exist');
        const restored = (await L.getVisibleCards(page)).length;
        assert.strictEqual(restored, total, 'Reset must restore original card count');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F11-05' });
      },
    },

    // F12: 我的内容查看、编辑与软删除 (5)
    {
      id: 'T1-F12-01',
      tier: 1,
      feature: 'F12',
      scope: 'style',
      title: '切换至我的内容展示本人历史动态与状态徽章',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        const cards = await L.getVisibleCards(page);
        assert(cards.length >= 1, 'Current user should have seed posts in My Content');
        const txt = await page.locator('body').innerText();
        assert.match(txt, /已发布|待人工|待审|已拒绝/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F12-01' });
      },
    },
    {
      id: 'T1-F12-02',
      tier: 1,
      feature: 'F12',
      scope: 'style',
      title: '我的内容按状态筛选（已发布/待审/被拒）',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        const statusTab = await L.clickFirstVisible(page, [
          (r) => r.getByRole('button', { name: /待审|待人工|已拒绝|已发布/i }),
          (r) => r.getByRole('tab', { name: /待审|待人工|已拒绝|已发布/i }),
        ]);
        assert(statusTab, 'My Content status filter tab/button should exist');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F12-02' });
      },
    },
    {
      id: 'T1-F12-03',
      tier: 1,
      feature: 'F12',
      scope: 'style',
      title: '我的内容编辑已有动态并同步到公开信息流',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        const myCards = await L.getVisibleCards(page);
        assert(myCards.length >= 1, 'Expected at least one post card in My Content');
        let editBtn = null;
        for (const c of myCards) {
          editBtn = await L.clickFirstVisible(c, [
            (r) => r.getByRole('button', { name: /编辑/i }),
          ]);
          if (editBtn) break;
        }
        assert(editBtn, 'Edit button must exist inside a post card in My Content');
        const dlg = (await L.getActiveDialog(page)) || page;
        const ta = await L.getComposerTextarea(dlg);
        assert(ta, 'Edit textarea required');
        await ta.fill('这是编辑更新后的合规校园动态正文');
        await L.clickFirstVisible(dlg, [
          (r) => r.getByRole('button', { name: /保存|确认修改|重新发布|提交/i }),
        ]);
        await L.closeDialog(page);
        await L.ensureHomeFeed(page);
        const card = await L.findVisibleCardByText(page, /编辑更新后的合规校园动态正文/);
        assert(card, 'Edited post content must appear in public feed');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F12-03' });
      },
    },
    {
      id: 'T1-F12-04',
      tier: 1,
      feature: 'F12',
      scope: 'style',
      title: '我的内容软删除动态并从公开流隐藏',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('待软删除测试专用动态_UNIQUE');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const myCard = await L.findVisibleCardByText(page, /待软删除测试专用动态_UNIQUE/);
        assert(myCard, 'Published post should appear in My Content');
        await L.clickFirstVisible(myCard, [(r) => r.getByRole('button', { name: /删除/i })]);
        const dlg = await L.getActiveDialog(page);
        if (dlg) {
          await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /确认删除|确认|确定/i })]);
        }
        await L.ensureHomeFeed(page);
        const stillInFeed = await L.findVisibleCardByText(page, /待软删除测试专用动态_UNIQUE/);
        assert.strictEqual(stillInFeed, null, 'Soft-deleted post must be hidden from public feed');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F12-04' });
      },
    },
    {
      id: 'T1-F12-05',
      tier: 1,
      feature: 'F12',
      scope: 'style',
      title: '软删除后在我的内容/审计区保留可追溯标记',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('软删除审计追溯样本_TRACE');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const myCard = await L.findVisibleCardByText(page, /软删除审计追溯样本_TRACE/);
        await L.clickFirstVisible(myCard, [(r) => r.getByRole('button', { name: /删除/i })]);
        const dlg = await L.getActiveDialog(page);
        if (dlg) {
          await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /确认删除|确认|确定/i })]);
        }
        await L.clickFirstVisible(page, [
          (r) => r.getByRole('button', { name: /全部|已删除|回收站|软删除/i }),
        ]);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /已删除|软删除|回收站|已下架/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F12-05' });
      },
    },

    // F13: A1 动态文案扩写与语气润色 (5)
    {
      id: 'T1-F13-01',
      tier: 1,
      feature: 'F13',
      scope: 'style',
      title: 'A1 活泼语气扩写生成热情文案',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('图书馆复习备考');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /活泼/i }), (r) => r.getByRole('radio', { name: /活泼/i })]);
        const polishBtn = await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i }),
        ]);
        assert(polishBtn, 'A1 polish button required');
        const txt = await L.getScopeText(scope);
        assert(txt.length > 25, 'A1 should output expanded text');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F13-01' });
      },
    },
    {
      id: 'T1-F13-02',
      tier: 1,
      feature: 'F13',
      scope: 'style',
      title: 'A1 切换简约语气生成明显差异的凝练文案',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('图书馆复习备考');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /活泼/i }), (r) => r.getByRole('radio', { name: /活泼/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        const livelySnap = await L.getScopeText(scope);

        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /简约/i }), (r) => r.getByRole('radio', { name: /简约/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        const simpleSnap = await L.getScopeText(scope);
        assert.notStrictEqual(simpleSnap, livelySnap, 'Simple tone output must differ from lively tone');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F13-02' });
      },
    },
    {
      id: 'T1-F13-03',
      tier: 1,
      feature: 'F13',
      scope: 'style',
      title: '一键采纳 A1 候选文案到正文输入框',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('食堂新出招牌面');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        const adoptBtn = await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /采纳|使用此文案|应用/i }),
        ]);
        assert(adoptBtn, 'Adopt A1 text button required');
        const val = await ta.inputValue();
        assert(val.length > '食堂新出招牌面'.length, 'Textarea should be populated with expanded A1 copy');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F13-03' });
      },
    },
    {
      id: 'T1-F13-04',
      tier: 1,
      feature: 'F13',
      scope: 'style',
      title: '对较长草稿执行润色优化',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('今天下午我们在操场跑步训练然后一起吃了晚饭感觉大家都很开心');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F13-04' });
      },
    },
    {
      id: 'T1-F13-05',
      tier: 1,
      feature: 'F13',
      scope: 'style',
      title: '采纳 A1 文案后微调并发布成功',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('校园跑步打卡');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /扩写|润色|AI\s*文案/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /采纳|使用此文案|应用/i })]);
        const current = await ta.inputValue();
        await ta.fill(`${current} [微调标记]`);
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /\[微调标记\]/);
        assert(card, 'Published post should reflect user-tweaked A1 text');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F13-05' });
      },
    },

    // F14: A2 自动生成与确认/改写标签 (5)
    {
      id: 'T1-F14-01',
      tier: 1,
      feature: 'F14',
      scope: 'style',
      title: 'A2 自动生成 3–5 个候选标签',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('周末在图书馆三楼自习复习高数和软件工程，收获很多');
        const baselineBtns = await L.snapshotComposerButtonCounts(scope);
        const genBtn = await L.clickFirstVisible(scope, [
          (r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i }),
        ]);
        assert(genBtn, 'A2 generate tags button required');
        const count = await L.countA2CandidateTags(scope, baselineBtns);
        assert(count >= 3 && count <= 5, `Expected 3-5 candidate tags, got ${count}`);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F14-01' });
      },
    },
    {
      id: 'T1-F14-02',
      tier: 1,
      feature: 'F14',
      scope: 'style',
      title: '确认采纳 A2 候选标签到已选标签区',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('社团招新百团大战现场超热闹');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /全部采纳|确认标签|采纳/i })]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F14-02' });
      },
    },
    {
      id: 'T1-F14-03',
      tier: 1,
      feature: 'F14',
      scope: 'style',
      title: '改写或取消部分 A2 候选标签',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('食堂二楼新品盖浇饭味道不错');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        const editInput = await L.findFirstVisible(scope, [
          (r) => r.getByPlaceholder(/改写|编辑标签/i),
          (r) => r.locator('input[aria-label*="改写"], input[aria-label*="候选"]'),
        ]);
        if (editInput) {
          await editInput.fill('二楼美食测评');
        }
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F14-03' });
      },
    },
    {
      id: 'T1-F14-04',
      tier: 1,
      feature: 'F14',
      scope: 'style',
      title: '结合图片媒体触发 A2 自动标签生成',
      async run(ctx) {
        const { page, auditor, viewport, assets } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('校园运动会接力赛精彩瞬间');
        const imgInput = scope.locator('input[type="file"]').first();
        if ((await imgInput.count()) > 0) await imgInput.setInputFiles(assets.photoPng1);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F14-04' });
      },
    },
    {
      id: 'T1-F14-05',
      tier: 1,
      feature: 'F14',
      scope: 'style',
      title: '携带确认后的 A2 标签完成动态发布',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('校园音乐节合唱团排练记录');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /AI\s*生成标签|自动标签|智能打标/i })]);
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /全部采纳|确认标签|采纳/i })]);
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /校园音乐节合唱团排练记录/);
        assert(card, 'Post with A2 tags should publish successfully');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F14-05' });
      },
    },

    // F15: A3 内容预审与申诉状态展示 (5)
    {
      id: 'T1-F15-01',
      tier: 1,
      feature: 'F15',
      scope: 'style',
      title: '正常文本风险分 <0.4 直接放行进入公开流',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('今天在操场散步看夕阳，微风很舒服');
        await L.clickFirstVisible(scope, [(r) => r.getByRole('button', { name: /预审|内容检测|AI\s*预审/i })]);
        await L.submitComposer(scope);
        await L.closeDialog(page);
        const card = await L.findVisibleCardByText(page, /操场散步看夕阳/);
        assert(card, 'Low-risk post must pass into public feed');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F15-01' });
      },
    },
    {
      id: 'T1-F15-02',
      tier: 1,
      feature: 'F15',
      scope: 'style',
      title: '擦边文本风险分 0.4–0.8 进入待人工审核队列',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('出售二手教材兼职代拿快递加微信详聊');
        await L.submitComposer(scope);
        await L.closeDialog(page);
        await L.openMyContent(page);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /待人工|待审核|0\.[4-7]\d?/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F15-02' });
      },
    },
    {
      id: 'T1-F15-03',
      tier: 1,
      feature: 'F15',
      scope: 'style',
      title: '高危违规文本风险分 >=0.8 自动拒绝并展示理由',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const scope = await L.openComposer(page);
        const ta = await L.getComposerTextarea(scope);
        await ta.fill('代写论文替考保过包过违禁广告刷单');
        await L.submitComposer(scope);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /拒绝|拦截|敏感|风险/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F15-03' });
      },
    },
    {
      id: 'T1-F15-04',
      tier: 1,
      feature: 'F15',
      scope: 'style',
      title: '对被拒/待审动态发起申诉并更新为申诉中',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        const appealBtn = await L.clickFirstVisible(page, [
          (r) => r.getByRole('button', { name: /发起申诉|申诉/i }),
        ]);
        assert(appealBtn, 'Appeal button must exist on pending/rejected seed post in My Content');
        const dlg = (await L.getActiveDialog(page)) || page;
        const reason = await L.findFirstVisible(dlg, [
          (r) => r.getByPlaceholder(/申诉理由|理由|说明/i),
          (r) => r.locator('textarea'),
        ]);
        assert(reason, 'Appeal reason input required');
        await reason.fill('这是正常学习交流分享，不存在违规推广，申请复核');
        await L.clickFirstVisible(dlg, [(r) => r.getByRole('button', { name: /提交申诉|确认提交|提交/i })]);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /申诉中/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F15-04' });
      },
    },
    {
      id: 'T1-F15-05',
      tier: 1,
      feature: 'F15',
      scope: 'style',
      title: '我的内容查看完整 A3 预审风险分、DFA与申诉详情',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.openMyContent(page);
        const txt = await page.locator('body').innerText();
        assert.match(txt, /风险分|DFA|审核|申诉/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F15-05' });
      },
    },

    // F16: A4 多图长文 AI 摘要与自然语言语义检索 (5)
    {
      id: 'T1-F16-01',
      tier: 1,
      feature: 'F16',
      scope: 'style',
      title: '多图或长文动态展示一句话 AI 摘要卡片',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const summary = await L.findFirstVisible(page, [
          (r) => r.getByText(/AI\s*摘要|摘要[:：]/i),
        ]);
        assert(summary, 'A4 AI summary card/badge must be visible on seed multi-image/long posts');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F16-01' });
      },
    },
    {
      id: 'T1-F16-02',
      tier: 1,
      feature: 'F16',
      scope: 'style',
      title: '自然语言语义检索匹配期末图书馆复习意图',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.runA4SemanticSearch(page, '期末去图书馆学习打卡');
        const cards = await L.getVisibleCards(page);
        assert(cards.length >= 1, 'Semantic search should recall matching study post(s)');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F16-02' });
      },
    },
    {
      id: 'T1-F16-03',
      tier: 1,
      feature: 'F16',
      scope: 'style',
      title: '语义检索命中卡片展示匹配高亮或关联说明',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.runA4SemanticSearch(page, '期末图书馆复习');
        const txt = await page.locator('body').innerText();
        assert.match(txt, /语义|匹配|检索|命中/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F16-03' });
      },
    },
    {
      id: 'T1-F16-04',
      tier: 1,
      feature: 'F16',
      scope: 'style',
      title: '自然语言语义检索匹配班级聚餐团建场景',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        await L.runA4SemanticSearch(page, '班级聚餐团建合照');
        const cards = await L.getVisibleCards(page);
        assert(cards.length >= 1, 'Semantic search should match class gathering/activity post');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F16-04' });
      },
    },
    {
      id: 'T1-F16-05',
      tier: 1,
      feature: 'F16',
      scope: 'style',
      title: '清空语义检索或点击重置恢复全量信息流',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const total = (await L.getVisibleCards(page)).length;
        await L.runA4SemanticSearch(page, '期末去图书馆学习打卡');
        await L.resetFilters(page);
        const restored = (await L.getVisibleCards(page)).length;
        assert.strictEqual(restored, total, 'Clearing semantic search must restore all feed posts');
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F16-05' });
      },
    },
  ];
}

function makePortalTests() {
  return [
    // F17: prototypes/index.html 门户导航与切换 (5)
    {
      id: 'T1-F17-01',
      tier: 1,
      feature: 'F17',
      scope: 'portal',
      title: '门户页主标题与三套原型风格卡片清晰可见',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const txt = await page.locator('body').innerText();
        assert.match(txt, /校园圈|CampusCircle/);
        assert.match(txt, /极简|留白|Style\s*1/i);
        assert.match(txt, /瀑布流|Style\s*2/i);
        assert.match(txt, /Bento|模块化|Style\s*3/i);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F17-01' });
      },
    },
    {
      id: 'T1-F17-02',
      tier: 1,
      feature: 'F17',
      scope: 'portal',
      title: '门户页展示三套风格选型对比与跨端体验说明',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const txt = await page.locator('body').innerText();
        assert.match(txt, /桌面|电脑|手机|移动|对比|覆盖/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F17-02' });
      },
    },
    {
      id: 'T1-F17-03',
      tier: 1,
      feature: 'F17',
      scope: 'portal',
      title: '门户页点击入口打开 Style 1 极简留白卡片流',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const link = await L.clickFirstVisible(page, [
          (r) => r.locator('a[href*="style1"]'),
          (r) => r.getByRole('link', { name: /极简|Style\s*1|方案一/i }),
        ]);
        assert(link, 'Portal link to Style 1 must exist');
        await page.waitForURL(/style1/);
        await page.waitForLoadState('load');
        assert.match(page.url(), /style1/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F17-03' });
      },
    },
    {
      id: 'T1-F17-04',
      tier: 1,
      feature: 'F17',
      scope: 'portal',
      title: '门户页点击入口打开 Style 2 图文瀑布流',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const link = await L.clickFirstVisible(page, [
          (r) => r.locator('a[href*="style2"]'),
          (r) => r.getByRole('link', { name: /瀑布|Style\s*2|方案二/i }),
        ]);
        assert(link, 'Portal link to Style 2 must exist');
        await page.waitForURL(/style2/);
        await page.waitForLoadState('load');
        assert.match(page.url(), /style2/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F17-04' });
      },
    },
    {
      id: 'T1-F17-05',
      tier: 1,
      feature: 'F17',
      scope: 'portal',
      title: '门户页点击入口打开 Style 3 现代模块化质感风',
      async run(ctx) {
        const { page, auditor, viewport } = ctx;
        await ctx.resetToCleanHome();
        const link = await L.clickFirstVisible(page, [
          (r) => r.locator('a[href*="style3"]'),
          (r) => r.getByRole('link', { name: /Bento|模块化|Style\s*3|方案三/i }),
        ]);
        assert(link, 'Portal link to Style 3 must exist');
        await page.waitForURL(/style3/);
        await page.waitForLoadState('load');
        assert.match(page.url(), /style3/);
        await assertPageHealthy(page, auditor, { expectedViewportWidth: viewport.viewport.width, label: 'T1-F17-05' });
      },
    },
  ];
}

function getTier1Cases() {
  return [...makeStyleTests(), ...makePortalTests()];
}

module.exports = {
  getTier1Cases,
};
