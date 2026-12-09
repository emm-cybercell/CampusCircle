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
      profileCtrl.instance.onBioInput({ detail: { value: '计算机 2024 级 · 原生小程序联调测试' } });
      const uploadRes = await profileCtrl.instance.handlePickedAvatarFile({
        path: 'temp://avatar.png',
        size: 120000,
        type: 'image/png',
      });
      assertTrue(uploadRes.ok, 'avatar upload should succeed');
      const saved = await api.updateProfile({
        nickname: '林知夏_测试',
        bio: '计算机 2024 级 · 原生小程序联调测试',
      });
      assertEqual(saved.nickname, '林知夏_测试');
      assertEqual(auth.getCurrentUser().nickname, '林知夏_测试');
      await api.updateProfile({ nickname: '林知夏', bio: '计算机 2024 级 · 喜欢图书馆晚自习和校园扫街摄影' });
    }, results);

    await runTest('F03: Feed 双列瀑布流加载、标签/日期/A4 语义检索、点赞与 1-5 星评分', async () => {
      const feedCtrl = rt.mountPage('pages/feed/index', {});
      await feedCtrl.flush();
      assertTrue(feedCtrl.data.posts.length >= 5, 'feed should render >= 5 seeded posts');
      assertTrue(Boolean(feedCtrl.data.posts[0].title), 'feed cards should include dedicated post title');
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
      assertTrue(Boolean(detailCtrl.data.post.title), 'detail should include dedicated post title');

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
      pubCtrl.instance.onTitleInput({ detail: { value: '图书馆三楼晚自习笔记' } });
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
      assertEqual(created.data.post.title, '图书馆三楼晚自习笔记');

      // Video upload & transcode READY progression
      const pubVideoCtrl = rt.mountPage('pages/publish/index', {});
      await pubVideoCtrl.flush();
      pubVideoCtrl.instance.onSwitchMediaMode({ currentTarget: { dataset: { mode: 'video' } } });
      pubVideoCtrl.instance.onTitleInput({ detail: { value: '操场夜跑打卡视频' } });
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

    await runTest('F08: Dark Mode 主题切换、持久化与 custom-tab-bar 联动', async () => {
      await api.demoLoginAsUser('u1');
      const theme = rt.loadModule('utils/theme');
      const feedCtrl = rt.mountPage('pages/feed/index', {});
      await feedCtrl.flush();

      theme.setTheme('light');
      theme.applyPageTheme(feedCtrl.instance);
      assertFalse(theme.isDark(), 'initial theme should be light');
      assertFalse(Boolean(feedCtrl.data.isDark), 'page isDark should be false in light mode');

      const tabBar = feedCtrl.instance.getTabBar();
      assertTrue(Boolean(tabBar), 'tab page getTabBar() must return custom-tab-bar instance');
      assertFalse(Boolean(tabBar.data.isDark), 'tabBar isDark should initially be false');

      const toggledDark = theme.toggleTheme(feedCtrl.instance);
      assertEqual(toggledDark, 'dark');
      assertTrue(theme.isDark(), 'theme.isDark() should be true after toggle');
      assertEqual(rt.wx.getStorageSync('cc_theme'), 'dark');
      assertTrue(Boolean(rt.app.globalData.isDark), 'app.globalData.isDark should sync');
      assertTrue(Boolean(feedCtrl.data.isDark), 'page isDark should update to true');
      assertTrue(Boolean(tabBar.data.isDark), 'custom-tab-bar isDark should update to true');
      assertTrue(Boolean(tabBar.data.resolvedDark), 'custom-tab-bar resolvedDark should update to true');

      // Re-apply with unreadCount and verify persistence, then restore light
      theme.applyPageTheme(feedCtrl.instance, { selected: 0, unreadCount: 5 });
      assertEqual(tabBar.data.badgeText, '5');

      const toggledLight = theme.toggleTheme(feedCtrl.instance);
      assertEqual(toggledLight, 'light');
      assertEqual(rt.wx.getStorageSync('cc_theme'), 'light');
      assertFalse(Boolean(feedCtrl.data.isDark), 'page isDark should restore to false');
      assertFalse(Boolean(tabBar.data.isDark), 'custom-tab-bar isDark should restore to false');
      feedCtrl.unload();
    }, results);

    await runTest('F09: 关注、通知、未读汇总与 1-on-1 私信聊天校验闭环', async () => {
      await api.resetDemoData();
      await api.demoLoginAsUser('u1');

      // Follow / Unfollow + self-follow guard
      let selfFollowBlocked = false;
      try {
        await api.followUser('u1');
      } catch (err) {
        selfFollowBlocked = err && err.code === 400;
      }
      assertTrue(selfFollowBlocked, 'followUser(self) must reject with 400');

      const folRes = await api.followUser('u4');
      assertTrue(Boolean(folRes.isFollowing), 'followUser(u4) should return isFollowing=true');
      const followingList = await api.getFollowList('u1', 'following');
      assertTrue(
        followingList.list.some((u) => u.id === 'u4'),
        'getFollowList(following) should include u4'
      );
      const unfolRes = await api.unfollowUser('u4');
      assertFalse(Boolean(unfolRes.isFollowing), 'unfollowUser(u4) should return isFollowing=false');

      // Notifications & unread summary
      const notifRes = await api.getNotifications({ type: 'ALL' });
      assertTrue(notifRes.list.length >= 6, 'seeded notifications should have >= 6 items');
      const types = new Set(notifRes.list.map((n) => n.type));
      for (const expectedType of ['FOLLOW', 'LIKE', 'FAVORITE', 'COMMENT', 'REPLY']) {
        assertTrue(types.has(expectedType), `notifications should cover ${expectedType}`);
      }
      const unreadBefore = await api.getUnreadSummary();
      assertTrue(unreadBefore.totalUnread > 0, 'seeded unread summary should be > 0');

      // Conversations & opening u3 thread clears unread messages
      const convs = await api.getConversations();
      assertTrue(convs.list.length >= 2, 'should have >= 2 seeded DM conversations');
      const u3Conv = convs.list.find((c) => c.peerId === 'u3');
      assertTrue(Boolean(u3Conv && u3Conv.unreadCount >= 1), 'u3 thread should initially have unread');

      const threadU3 = await api.getConversationMessages('u3');
      assertTrue(threadU3.list.length >= 2, 'u3 thread should have >= 2 messages');
      assertEqual(threadU3.unread.unreadMessages, 0);

      // Send DM & validation guards (400 self, 404 missing, 42201 DFA)
      const sent = await api.sendDirectMessage('u2', '今晚七点半图书馆三楼见');
      assertEqual(sent.message.content, '今晚七点半图书馆三楼见');
      assertEqual(sent.thread.lastMessage, '今晚七点半图书馆三楼见');

      let selfDmCode = 0;
      try {
        await api.sendDirectMessage('u1', 'hello');
      } catch (err) {
        selfDmCode = err && err.code;
      }
      assertEqual(selfDmCode, 400);

      let missingDmCode = 0;
      try {
        await api.sendDirectMessage('u_nonexistent', 'hello');
      } catch (err) {
        missingDmCode = err && err.code;
      }
      assertEqual(missingDmCode, 404);

      let dfaDmCode = 0;
      try {
        await api.sendDirectMessage('u2', '代考包过加群');
      } catch (err) {
        dfaDmCode = err && err.code;
      }
      assertEqual(dfaDmCode, 42201);

      const markRes = await api.markNotificationsRead([]);
      assertEqual(markRes.unread.unreadNotifications, 0);

      // Regression (Gate 2): Profile 关注/粉丝 -> messages tab/sub-tab handoff
      const profileCtrl = rt.mountPage('pages/profile/index', {});
      await profileCtrl.flush();
      profileCtrl.instance.onOpenFollows({ currentTarget: { dataset: { sub: 'followers' } } });
      assertTrue(
        Boolean(
          rt.app.globalData.pendingMessagesTab &&
            rt.app.globalData.pendingMessagesTab.activeTab === 'follows' &&
            rt.app.globalData.pendingMessagesTab.followTab === 'followers'
        ),
        'onOpenFollows should set app.globalData.pendingMessagesTab to follows/followers'
      );
      const messagesCtrl = rt.mountPage('pages/messages/index', {});
      messagesCtrl.instance.onShow();
      await messagesCtrl.flush();
      assertEqual(messagesCtrl.data.activeTab, 'follows');
      assertEqual(messagesCtrl.data.followTab, 'followers');
      assertEqual(rt.app.globalData.pendingMessagesTab, null);
      messagesCtrl.unload();
      profileCtrl.unload();
    }, results);

    await runTest('F10: 动态私密权限、软删除恢复与草稿箱全流程', async () => {
      await api.resetDemoData();
      await api.demoLoginAsUser('u1');

      // Private visibility hides post from public Feed, Classmate & non-author detail/interactions
      const privRes = await api.setPostVisibility('p1', 'PRIVATE');
      assertEqual(privRes.visibility, 'PRIVATE');

      const publicFeed = await api.getPosts({ page: 1, size: 50 });
      assertFalse(publicFeed.list.some((p) => p.id === 'p1'), 'PRIVATE post p1 must be hidden from public Feed');

      const myPriv = await api.getMyPosts({ status: 'PRIVATE', page: 1, size: 20 });
      assertTrue(myPriv.list.some((p) => p.id === 'p1'), 'PRIVATE post p1 must appear in my-content PRIVATE tab');

      await api.demoLoginAsUser('u2');
      const classmateU1 = await api.getClassmateDetail('u1');
      assertFalse(classmateU1.list.some((p) => p.id === 'p1'), 'PRIVATE post p1 must be excluded from Classmate detail');

      let nonAuthorDetailErr = 0;
      try {
        await api.getPostDetail('p1');
      } catch (err) {
        nonAuthorDetailErr = err && err.code;
      }
      assertEqual(nonAuthorDetailErr, 404);

      let nonAuthorLikeErr = 0;
      try {
        await api.likePost('p1');
      } catch (err) {
        nonAuthorLikeErr = err && err.code;
      }
      assertEqual(nonAuthorLikeErr, 404);

      await api.demoLoginAsUser('u1');
      const pubAgain = await api.setPostVisibility('p1', 'PUBLIC');
      assertEqual(pubAgain.visibility, 'PUBLIC');

      // Soft delete & restore
      await api.deletePost('p3');
      const delList = await api.getMyPosts({ status: 'DELETED', page: 1, size: 20 });
      assertTrue(delList.list.some((p) => p.id === 'p3' && p.isDeleted), 'p3 should appear in DELETED list');
      const restored = await api.restorePost('p3');
      assertFalse(Boolean(restored.isDeleted), 'restorePost should clear isDeleted');
      assertEqual(restored.moderationStatus, 'AUTO_PASS');

      // Drafts: seeded >= 2, save/update/publish/delete
      const draftsBefore = await api.getDrafts();
      assertTrue(draftsBefore.list.length >= 2, 'should have >= 2 seeded drafts');

      const savedDraftRes = await api.saveDraft({
        title: '草稿测试标题',
        content: '记录一段待发布的校园随笔草稿',
        tags: ['#学习打卡'],
      });
      const draftId = savedDraftRes.draft.id;
      assertTrue(Boolean(draftId), 'saveDraft should return draft id');

      const updatedDraftRes = await api.updateDraft(draftId, {
        title: '草稿更新标题',
        content: '更新后的校园随笔草稿正文内容',
      });
      assertEqual(updatedDraftRes.draft.id, draftId);
      assertEqual(updatedDraftRes.draft.title, '草稿更新标题');

      const pubDraftRes = await api.publishDraft(draftId);
      assertTrue(Boolean(pubDraftRes.postId), 'publishDraft should create a post');
      const draftsAfterPub = await api.getDrafts();
      assertFalse(draftsAfterPub.list.some((d) => d.id === draftId), 'published draft must be removed from drafts');

      // Publishing seeded draft_1 (with image) must succeed cleanly
      const seededPubRes = await api.publishDraft('draft_1');
      assertTrue(Boolean(seededPubRes.postId), 'publishing seeded draft_1 must succeed without invalid media error');

      // Delete draft_2
      await api.deleteDraft('draft_2');
      const draftsAfterDel = await api.getDrafts();
      assertFalse(draftsAfterDel.list.some((d) => d.id === 'draft_2'), 'deleteDraft must remove draft_2');
    }, results);

    await runTest('F11: 收藏与个人互动记录同步、>=16 篇富文本动态与零水印封面校验', async () => {
      await api.resetDemoData();
      await api.demoLoginAsUser('u1');

      const mockData = rt.loadModule('mock/mock-data');
      const feedAll = await api.getPosts({ page: 1, size: 50 });
      assertTrue(feedAll.total >= 16, `expected >= 16 public seeded posts, got ${feedAll.total}`);

      // Verify zero SVG cover text overlays in seeded posts & mock helpers
      for (const p of feedAll.list) {
        if (p.coverUrl && /^data:image\/svg\+xml/i.test(p.coverUrl)) {
          const decoded = decodeURIComponent(p.coverUrl);
          assertFalse(/<text\b/i.test(decoded), `post ${p.id} SVG cover must not contain <text> watermark`);
        }
      }
      const samplePhoto = decodeURIComponent(mockData.makeCampusPhotoUri('library', '3:4', 'test'));
      assertFalse(/<text\b/i.test(samplePhoto), 'makeCampusPhotoUri must not contain <text> overlay');
      const samplePoster = mockData.makeVideoPosterUri('test');
      assertFalse(/<text\b/i.test(decodeURIComponent(samplePoster)), 'makeVideoPosterUri must not contain <text> overlay');

      // Favorite / unfavorite & live sync into getMyInteractions('favorited')
      await api.favoritePost('p4');
      const p4Detail = await api.getPostDetail('p4');
      assertTrue(Boolean(p4Detail.isFavorited), 'p4 should be favorited');
      const favList = await api.getMyInteractions('favorited');
      assertTrue(favList.list.some((p) => p.id === 'p4'), 'getMyInteractions(favorited) must include p4');

      await api.unfavoritePost('p4');
      const favListAfter = await api.getMyInteractions('favorited');
      assertFalse(favListAfter.list.some((p) => p.id === 'p4'), 'unfavoritePost must sync out of favorited list');

      // Like & Comment live sync into getMyInteractions('liked' | 'commented')
      await api.likePost('p12');
      const likedList = await api.getMyInteractions('liked');
      assertTrue(likedList.list.some((p) => p.id === 'p12'), 'getMyInteractions(liked) must include p12');

      await api.createComment('p4', { content: '番茄肥牛面加溏心蛋确实很香' });
      const commentedList = await api.getMyInteractions('commented');
      const cmtMatch = commentedList.list.find((p) => p.id === 'p4');
      assertTrue(Boolean(cmtMatch), 'getMyInteractions(commented) must include p4');
      assertEqual(cmtMatch.myLatestComment, '番茄肥牛面加溏心蛋确实很香');

      // Regression (Gate 2): Detail optimistic like/favorite rollback snapshot on API failure
      const detailCtrl = rt.mountPage('pages/detail/index', { id: 'p1' });
      await detailCtrl.flush();
      const prevLiked = Boolean(detailCtrl.data.post.isLiked);
      const prevLikeCount = Number(detailCtrl.data.post.likeCount);
      const prevFavorited = Boolean(detailCtrl.data.post.isFavorited);
      const prevFavCount = Number(detailCtrl.data.post.favoriteCount);

      const origLike = api.likePost;
      const origUnlike = api.unlikePost;
      const origFav = api.favoritePost;
      const origUnfav = api.unfavoritePost;
      try {
        api.likePost = () => Promise.reject(new Error('network fail'));
        api.unlikePost = () => Promise.reject(new Error('network fail'));
        api.favoritePost = () => Promise.reject(new Error('network fail'));
        api.unfavoritePost = () => Promise.reject(new Error('network fail'));

        await detailCtrl.instance.onToggleLike();
        await detailCtrl.instance.onToggleFavorite();
        await detailCtrl.flush();

        assertEqual(Boolean(detailCtrl.data.post.isLiked), prevLiked);
        assertEqual(Number(detailCtrl.data.post.likeCount), prevLikeCount);
        assertEqual(Boolean(detailCtrl.data.post.isFavorited), prevFavorited);
        assertEqual(Number(detailCtrl.data.post.favoriteCount), prevFavCount);
        assertEqual(Boolean(detailCtrl.data.isFavorited), prevFavorited);
        assertEqual(Number(detailCtrl.data.favoriteCount), prevFavCount);
      } finally {
        api.likePost = origLike;
        api.unlikePost = origUnlike;
        api.favoritePost = origFav;
        api.unfavoritePost = origUnfav;
        detailCtrl.unload();
      }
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
