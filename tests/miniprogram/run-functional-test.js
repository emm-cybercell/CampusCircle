#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const { createWxRuntime } = require('./lib/wx-runtime');
const {
  assertTrue,
  assertFalse,
  assertEqual,
  assertIncludes,
  writeJsonReport,
} = require('./lib/assert');

const TARGET_DIR = path.resolve(__dirname, '..', '..', 'miniprogram');
const REPORT_PATH = path.resolve(__dirname, 'reports', 'functional-test-report.json');

async function runTest(name, fn, results) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, passed: true, durationMs: Date.now() - t0, error: null });
    console.log(`  PASS  ${name}`);
  } catch (err) {
    results.push({
      name,
      passed: false,
      durationMs: Date.now() - t0,
      error: err && err.message ? err.message : String(err),
    });
    console.error(`  FAIL  ${name}: ${err && err.stack ? err.stack : err}`);
  }
}

async function main() {
  const results = [];
  const rt = createWxRuntime({ miniprogramDir: TARGET_DIR });

  try {
    const api = rt.loadModule('services/api');
    const auth = rt.loadModule('utils/auth');
    const env = rt.loadModule('config/env');

    await runTest('F01: 账号登录与强制改密 (40302) 解锁闭环', async () => {
      // Login as u4 who has mustChangePwd = true in seed
      const loginCtrl = rt.mountPage('pages/login/index', {});
      await loginCtrl.flush();
      const resForce = await api.login({ studentNo: '20240804', password: '123456' });
      assertTrue(Boolean(resForce.mustChangePwd), 'u4 should require forced password change');
      const authGateBlocked = rt.app.ensureAuth({ redirect: false });
      assertFalse(authGateBlocked.ok, 'ensureAuth should block while mustChangePwd is true');
      assertEqual(authGateBlocked.reason, 'PWD_CHANGE_REQUIRED');

      await api.changePassword({
        oldPassword: '123456',
        newPassword: 'NewUser@2026',
        confirmPassword: 'NewUser@2026',
      });
      const authGatePass = rt.app.ensureAuth({ redirect: false });
      assertTrue(authGatePass.ok, 'ensureAuth should pass after forced password change');

      // Switch to u1 for main walkthrough
      await api.demoLoginAsUser('u1');
      assertEqual(auth.getCurrentUser().id, 'u1');
    }, results);

    await runTest('F02: 个人资料修改与头像上传', async () => {
      const profileCtrl = rt.mountPage('pages/profile/index', {});
      await profileCtrl.flush();
      profileCtrl.instance.onNicknameInput({ detail: { value: '林知夏_测试' } });
      profileCtrl.instance.onBioInput({ detail: { value: '软工2401 · 原生小程序联调测试' } });
      const uploadRes = await profileCtrl.instance.handlePickedAvatarFile({
        path: 'temp://avatar.png',
        size: 120000,
        type: 'image/png',
      });
      assertTrue(uploadRes.ok, 'avatar upload should succeed');
      const saved = await api.updateProfile({
        nickname: '林知夏_测试',
        bio: '软工2401 · 原生小程序联调测试',
      });
      assertEqual(saved.nickname, '林知夏_测试');
      assertEqual(auth.getCurrentUser().nickname, '林知夏_测试');
      await api.updateProfile({ nickname: '林知夏', bio: '软工2401 学习委员 · 喜欢图书馆晚自习和校园扫街摄影' });
    }, results);

    await runTest('F03: Feed 双列瀑布流加载、标签/日期/A4 语义检索、点赞与 1-5 星评分', async () => {
      const feedCtrl = rt.mountPage('pages/feed/index', {});
      await feedCtrl.flush();
      assertTrue(feedCtrl.data.posts.length >= 5, 'feed should render >= 5 seeded posts');
      assertTrue(feedCtrl.data.leftList.length > 0 && feedCtrl.data.rightList.length > 0, 'both masonry columns should have items');

      // A4 semantic search
      feedCtrl.instance.onSemanticInput({ detail: { value: '期末图书馆复习' } });
      await feedCtrl.instance.onSemanticConfirm();
      assertTrue(feedCtrl.data.posts.length >= 1, 'semantic search should match library post');
      assertEqual(feedCtrl.data.searchMode, '语义匹配');

      // Reset filters
      await feedCtrl.instance.onResetAllFilters();
      assertTrue(feedCtrl.data.posts.length >= 5, 'reset filters should restore all posts');

      // Like & 1-5 star rating
      const firstId = feedCtrl.data.posts[0].id;
      const beforeLikes = feedCtrl.data.posts[0].likeCount;
      await feedCtrl.instance.onToggleLike({ detail: { postId: firstId } });
      const afterLikePost = feedCtrl.data.posts.find((p) => p.id === firstId);
      assertTrue(afterLikePost.likeCount !== beforeLikes, 'like count should change');

      await feedCtrl.instance.onConfirmRate({ detail: { postId: firstId, score: 5 } });
      const ratedPost = feedCtrl.data.posts.find((p) => p.id === firstId);
      assertEqual(ratedPost.myScore, 5);
    }, results);

    await runTest('F04: Detail 详情加载、一级与二级回复、DFA 42201 敏感词拦截', async () => {
      const detailCtrl = rt.mountPage('pages/detail/index', { id: 'p1' });
      await detailCtrl.flush();
      assertTrue(Boolean(detailCtrl.data.post && detailCtrl.data.post.id === 'p1'), 'detail should load p1');

      // Level-1 comment
      detailCtrl.instance.onCommentInput({ detail: { value: '笔记整理得非常清晰！' } });
      const c1 = await detailCtrl.instance.onSubmitComment();
      assertTrue(Boolean(c1 && c1.comment), 'level-1 comment should succeed');

      // Level-2 reply
      const rootCmt = detailCtrl.data.post.comments[0];
      detailCtrl.instance.onSelectReplyTarget({
        currentTarget: { dataset: { parentId: rootCmt.id, userId: rootCmt.authorId, nickname: rootCmt.authorNickname } },
      });
      detailCtrl.instance.onCommentInput({ detail: { value: '感谢分享，已收藏' } });
      const r1 = await detailCtrl.instance.onSubmitComment();
      assertTrue(Boolean(r1 && r1.comment && r1.comment.parentId === rootCmt.id), 'level-2 reply should attach to parent');

      // DFA 42201 block
      detailCtrl.instance.onCommentInput({ detail: { value: '找人代考包过' } });
      const blocked = await detailCtrl.instance.onSubmitComment();
      assertFalse(blocked.ok, 'DFA block comment must fail');
      assertIncludes(detailCtrl.data.commentError, '敏感词');
    }, results);

    await runTest('F05: Publish AI A1/A2/A3、超时降级、图文与视频转码发布', async () => {
      const pubCtrl = rt.mountPage('pages/publish/index', {});
      await pubCtrl.flush();
      pubCtrl.instance.onContentInput({ detail: { value: '今晚图书馆三楼继续刷软件工程用例图' } });

      // A1 polish normal + adopt
      await pubCtrl.instance.onRunA1({ detail: { tone: 'lively' } });
      assertTrue(Boolean(pubCtrl.data.aiPolishedText), 'A1 should generate polished text');
      pubCtrl.instance.onAdoptA1({ detail: { text: pubCtrl.data.aiPolishedText } });

      // A1 timeout fallback
      await api.setAiTimeoutSimulated(true);
      await pubCtrl.instance.onRunA1({ detail: { tone: 'minimal' } });
      assertIncludes(pubCtrl.data.aiNoticeMsg, '超时');

      // A2 timeout fallback -> HISTORY_FALLBACK & custom tag input
      await pubCtrl.instance.onRunA2();
      assertEqual(pubCtrl.data.aiA2Source, 'HISTORY_FALLBACK');
      pubCtrl.instance.onConfirmA2({ detail: { tags: pubCtrl.data.aiCandidateTags.slice(0, 2) } });
      pubCtrl.instance.onTagInput({ detail: { value: '期中复盘' } });
      pubCtrl.instance.onAddCustomTag();
      assertTrue(pubCtrl.data.tags.includes('#期中复盘'), 'custom tag should be added via validator.validateTag');
      await api.setAiTimeoutSimulated(false);

      // A3 pre-moderation
      await pubCtrl.instance.onRunA3();
      assertTrue(Boolean(pubCtrl.data.aiA3Result), 'A3 preview result should exist');

      // Image upload & createPost
      await pubCtrl.instance.onAddSampleImage();
      const created = await pubCtrl.instance.onSubmitPost();
      assertTrue(created.ok, 'image post creation should succeed');

      // Video upload & transcode READY progression
      const pubVideoCtrl = rt.mountPage('pages/publish/index', {});
      await pubVideoCtrl.flush();
      pubVideoCtrl.instance.onSwitchMediaMode({ currentTarget: { dataset: { mode: 'video' } } });
      pubVideoCtrl.instance.onContentInput({ detail: { value: '操场夜跑打卡视频' } });
      await pubVideoCtrl.instance.onAddSampleVideo();
      const vidCreated = await pubVideoCtrl.instance.onSubmitPost();
      assertTrue(vidCreated.ok, 'video post creation should succeed');
      const readyDto = await api.demoAdvanceTranscode(vidCreated.data.postId, 'READY');
      assertEqual(readyDto.transcodeStatus, 'READY');
    }, results);

    await runTest('F06: My-Content 筛选、申诉闭环与软删除', async () => {
      const mineCtrl = rt.mountPage('pages/my-content/index', {});
      await mineCtrl.flush();
      assertTrue(mineCtrl.data.posts.length >= 1, 'my-content should list current user posts');

      // Filter REJECTED -> appeal -> simulate admin approve
      await mineCtrl.instance.onSelectStatus({ currentTarget: { dataset: { key: 'REJECTED' } } });
      const appealable = mineCtrl.data.posts.find((p) => p.canAppeal);
      if (appealable) {
        mineCtrl.instance.onOpenAppealSheet({ currentTarget: { dataset: { postId: appealable.id } } });
        mineCtrl.instance.onAppealInput({ detail: { value: '这是正常的校园复习互助说明，并非广告引流，申请人工复核通过。' } });
        const appRes = await mineCtrl.instance.onSubmitAppeal();
        assertTrue(appRes.ok, 'appeal submission should succeed');
        await mineCtrl.instance.onDemoApproveAppeal({ currentTarget: { dataset: { postId: appealable.id } } });
      }

      // Soft delete on ALL tab
      await mineCtrl.instance.onSelectStatus({ currentTarget: { dataset: { key: 'ALL' } } });
      const deletable = mineCtrl.data.posts.find((p) => !p.isDeleted);
      assertTrue(Boolean(deletable), 'should have at least one non-deleted post');
      await mineCtrl.instance.onDeletePost({ currentTarget: { dataset: { postId: deletable.id } } });
      await mineCtrl.instance.onSelectStatus({ currentTarget: { dataset: { key: 'DELETED' } } });
      assertTrue(mineCtrl.data.posts.some((p) => p.id === deletable.id && p.isDeleted), 'deleted post should appear in DELETED tab');
    }, results);

    await runTest('F07: Mock/HTTP 请求解耦与 BaseURL 动态切换', async () => {
      const captured = [];
      rt.setHttpResponder((opts) => {
        captured.push(opts);
        return {
          statusCode: 200,
          data: {
            code: 0,
            message: 'ok',
            data: { list: [], total: 0, page: 1, size: 10, hasMore: false },
          },
        };
      });
      env.setMode('http', 'https://api.campus-demo.edu.cn');
      assertFalse(env.isMockMode(), 'env should switch to http mode');
      const res = await api.getPosts({ page: 1, size: 10 });
      assertEqual(res.total, 0);
      assertTrue(captured.length === 1, 'HTTP responder must be called once');
      assertIncludes(captured[0].url, 'https://api.campus-demo.edu.cn/api/v1/posts');
      assertTrue(Boolean(captured[0].header && captured[0].header.Authorization), 'Bearer token header must be attached');
      env.resetConfig();
      assertTrue(env.isMockMode(), 'env.resetConfig should restore mock mode');
    }, results);

    const passed = results.filter((r) => r.passed).length;
    const failed = results.length - passed;
    writeJsonReport({
      suiteName: 'functional-test',
      runAt: new Date().toISOString(),
      summary: { total: results.length, passed, failed },
      results,
    }, REPORT_PATH);
    console.log(`[miniprogram-functional-test] total=${results.length} passed=${passed} failed=${failed}`);
    if (failed > 0) {
      process.exitCode = 1;
    }
  } finally {
    rt.destroy();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
