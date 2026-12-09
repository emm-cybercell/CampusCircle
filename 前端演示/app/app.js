(function (global) {
  'use strict';

  var DATA = global.CC_STYLE2_DATA;
  var memoryFallback = null;

  var SVG_NS = 'http://www.w3.org/2000/svg';

  function createSvgIcon(paths, size, extraClass) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', String(size || 16));
    svg.setAttribute('height', String(size || 16));
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '1.8');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    if (extraClass) svg.setAttribute('class', extraClass);
    for (var i = 0; i < paths.length; i += 1) {
      var spec = paths[i];
      var el = document.createElementNS(SVG_NS, spec.tag || 'path');
      var keys = Object.keys(spec);
      for (var k = 0; k < keys.length; k += 1) {
        if (keys[k] !== 'tag') el.setAttribute(keys[k], String(spec[keys[k]]));
      }
      svg.appendChild(el);
    }
    return svg;
  }

  function makeHeartIcon() {
    return createSvgIcon([
      { d: 'M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z' }
    ], 15, 'like-heart-svg');
  }

  function makeBurstRingSvg() {
    return createSvgIcon([
      { tag: 'circle', cx: '12', cy: '12', r: '9', stroke: '#E11D48', 'stroke-dasharray': '3 4', 'stroke-width': '2' }
    ], 28, 'like-burst-ring');
  }

  function makeCommentIcon() {
    return createSvgIcon([
      { d: 'M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z' }
    ], 15, 'comment-svg');
  }

  function makePlayIcon(size) {
    return createSvgIcon([
      { tag: 'polygon', points: '6 4 20 12 6 20 6 4', fill: 'currentColor', stroke: 'none' }
    ], size || 12, 'play-svg');
  }

  function makeCheckIcon(size) {
    return createSvgIcon([
      { d: 'M20 6L9 17l-5-5' }
    ], size || 14, 'cc-check-svg');
  }

  function makeFlipIcon() {
    return createSvgIcon([
      { d: 'M17 1l4 4-4 4' },
      { d: 'M3 11V9a4 4 0 0 1 4-4h14' },
      { d: 'M7 23l-4-4 4-4' },
      { d: 'M21 13v2a4 4 0 0 1-4 4H3' }
    ], 14, 'flip-svg');
  }

  function makeStackIcon() {
    return createSvgIcon([
      { tag: 'rect', x: '6', y: '6', width: '12', height: '14', rx: '2' },
      { d: 'M4 16V6a2 2 0 0 1 2-2h10' }
    ], 14, 'stack-svg');
  }

  function prefersReducedMotion() {
    try {
      return Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
    } catch (e) {
      return false;
    }
  }

  function loadState() {
    try {
      var raw = global.localStorage.getItem(DATA.STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.posts)) {
          return parsed;
        }
      }
    } catch (err) {
      // SecurityError or restricted storage fallback
    }
    if (!memoryFallback) {
      memoryFallback = DATA.createInitialState();
    }
    return memoryFallback;
  }

  function saveState(nextState) {
    memoryFallback = nextState;
    try {
      global.localStorage.setItem(DATA.STORAGE_KEY, JSON.stringify(nextState));
    } catch (err) {
      // Silently degrade to in-memory fallback
    }
  }

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  function formatNowEditTime() {
    var d = new Date();
    return pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function formatNowFullTime() {
    var d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }

  function formatSeconds(sec) {
    var s = Number(sec);
    if (!isFinite(s) || s < 0) s = 0;
    var total = Math.floor(s);
    var m = Math.floor(total / 60);
    var rem = total % 60;
    return pad2(m) + ':' + pad2(rem);
  }

  function normalizeTag(raw) {
    var clean = String(raw || '').trim().replace(/^#+/, '').trim();
    if (!clean) return '';
    return '#' + clean;
  }

  function computeRatingStats(post, currentUserId) {
    var ratings = post.ratings || {};
    var keys = Object.keys(ratings);
    var voters = keys.length;
    if (voters === 0) {
      return { avg: null, avgText: '暂无评分', voters: 0, myScore: 0, counts: [0, 0, 0, 0, 0] };
    }
    var sum = 0;
    var counts = [0, 0, 0, 0, 0];
    for (var i = 0; i < keys.length; i += 1) {
      var val = Number(ratings[keys[i]]) || 0;
      if (val >= 1 && val <= 5) {
        sum += val;
        counts[val - 1] += 1;
      }
    }
    var avg = sum / voters;
    var myScore = currentUserId && ratings[currentUserId] ? Number(ratings[currentUserId]) : 0;
    return {
      avg: avg,
      avgText: avg.toFixed(1),
      voters: voters,
      myScore: myScore,
      counts: counts
    };
  }

  function countAllComments(post) {
    var list = post.comments || [];
    var total = list.length;
    for (var i = 0; i < list.length; i += 1) {
      total += (list[i].replies ? list[i].replies.length : 0);
    }
    return total;
  }

  function isValidImageFile(file) {
    if (!file) return false;
    if (file.type && file.type.indexOf('image/') === 0) return true;
    return /\.(png|jpe?g|gif|webp|svg|bmp)$/i.test(file.name || '');
  }

  function isValidVideoFile(file) {
    if (!file) return false;
    if (file.type && file.type.indexOf('video/') === 0) return true;
    return /\.(mp4|webm|mov|m4v|ogg|avi)$/i.test(file.name || '');
  }

  // App Runtime State
  var state = loadState();
  var activeView = 'feed'; // 'feed' | 'my'
  var myStatusFilter = 'ALL';
  var filters = {
    tags: [],
    datePreset: 'all', // 'all' | 'today' | 'week' | 'month'
    startDate: '',
    endDate: '',
    query: ''
  };

  var lastMasonryColCount = 0;
  var lastMasonrySig = '';
  var activeDetailPostId = null;
  var detailGalleryIdx = 0;
  var detailGalleryStackMode = false;
  var detailReplyTarget = null; // { commentId, authorName }
  var composerEditingPostId = null;
  var composerDraft = null;
  var activeAppealPostId = null;
  var pendingDeletePostId = null;
  var profilePendingAvatar = '';
  var recentBurstPostId = null;
  var skeletonTimer = null;
  var marqueePaused = false;
  var videoPlayerState = {
    postId: null,
    isPlaying: false,
    currentTime: 0,
    duration: 0,
    muted: false,
    rafId: null,
    lastTs: 0
  };
  var transcodeTimers = {};
  var revealObserver = null;

  // DOM Cache
  var els = {};

  function cacheDom() {
    els.appShell = document.getElementById('appShell');
    els.semanticSearchForm = document.getElementById('semanticSearchForm');
    els.semanticSearchInput = document.getElementById('semanticSearchInput');
    els.mainNavGroup = document.getElementById('mainNavGroup');
    els.navFeedBtn = document.getElementById('navFeedBtn');
    els.navMyContentBtn = document.getElementById('navMyContentBtn');
    els.openComposerBtn = document.getElementById('openComposerBtn');
    els.switchAccountBtn = document.getElementById('switchAccountBtn');
    els.userCenterBtn = document.getElementById('userCenterBtn');
    els.headerAvatarImg = document.getElementById('headerAvatarImg');
    els.headerUserLabel = document.getElementById('headerUserLabel');
    els.headerLoginBtn = document.getElementById('headerLoginBtn');

    els.quickGuideMenuWrap = document.getElementById('quickGuideMenuWrap');
    els.quickGuideTrigger = document.getElementById('quickGuideTrigger');
    els.mobileMenuBtn = document.getElementById('mobileMenuBtn');
    els.mobileUtilityDrawer = document.getElementById('mobileUtilityDrawer');

    els.globalAiTimeoutToggle = document.getElementById('globalAiTimeoutToggle');
    els.resetDemoBtn = document.getElementById('resetDemoBtn');
    els.openFilterSheetBtn = document.getElementById('openFilterSheetBtn');
    els.classmateRibbon = document.getElementById('classmateRibbon');
    els.classmatePrevBtn = document.getElementById('classmatePrevBtn');
    els.classmateNextBtn = document.getElementById('classmateNextBtn');
    els.desktopFilterMount = document.getElementById('desktopFilterMount');
    els.mobileFilterMount = document.getElementById('mobileFilterMount');
    els.filterControlsPanel = document.getElementById('filterControlsPanel');
    els.tagFilterList = document.getElementById('tagFilterList');
    els.datePresetList = document.getElementById('datePresetList');
    els.filterStartDate = document.getElementById('filterStartDate');
    els.filterEndDate = document.getElementById('filterEndDate');
    els.resetFiltersBtn = document.getElementById('resetFiltersBtn');
    els.activeFilterBanner = document.getElementById('activeFilterBanner');

    els.guestBanner = document.getElementById('guestBanner');
    els.guestLoginBtn = document.getElementById('guestLoginBtn');
    els.toastBanner = document.getElementById('toastBanner');

    els.campusHero = document.querySelector('.campus-hero');
    els.pulsePostCount = document.getElementById('pulsePostCount');
    els.pulseLikeCount = document.getElementById('pulseLikeCount');
    els.pulseAvgScore = document.getElementById('pulseAvgScore');
    els.campusMarqueeBar = document.getElementById('campusMarqueeBar');
    els.marqueeTrack = document.getElementById('marqueeTrack');
    els.marqueePauseBtn = document.getElementById('marqueePauseBtn');
    els.storytellingStrip = document.getElementById('storytellingStrip');
    els.feedSkeleton = document.getElementById('feedSkeleton');

    els.feedView = document.getElementById('feedView');
    els.masonryGrid = document.getElementById('masonryGrid');
    els.feedEmptyState = document.getElementById('feedEmptyState');
    els.emptyIllustration = document.getElementById('emptyIllustration');
    els.emptyResetBtn = document.getElementById('emptyResetBtn');

    els.myContentView = document.getElementById('myContentView');
    els.myStatusTabs = document.getElementById('myStatusTabs');
    els.myContentGrid = document.getElementById('myContentGrid');
    els.myEmptyState = document.getElementById('myEmptyState');
    els.myEmptyPublishBtn = document.getElementById('myEmptyPublishBtn');

    // Dialogs
    els.mobileFilterDialog = document.getElementById('mobileFilterDialog');
    els.detailDialog = document.getElementById('detailDialog');
    els.detailMediaPane = document.getElementById('detailMediaPane');
    els.detailInfoPane = document.getElementById('detailInfoPane');

    els.composerDialog = document.getElementById('composerDialog');
    els.composerTitle = document.getElementById('composerTitle');
    els.composerForm = document.getElementById('composerForm');
    els.composerError = document.getElementById('composerError');
    els.composerNotice = document.getElementById('composerNotice');
    els.composerText = document.getElementById('composerText');
    els.a1ToneGroup = els.composerDialog.querySelector('.tone-group');
    els.a1PolishBtn = document.getElementById('a1PolishBtn');
    els.a1ResultBox = document.getElementById('a1ResultBox');
    els.a1ResultText = document.getElementById('a1ResultText');
    els.a1AdoptBtn = document.getElementById('a1AdoptBtn');
    els.a1DiscardBtn = document.getElementById('a1DiscardBtn');
    els.composerMediaSection = document.getElementById('composerMediaSection');
    els.mediaModeTabs = els.composerDialog.querySelector('.mode-tabs');
    els.composerImageInput = document.getElementById('composerImageInput');
    els.presetImageBtn = document.getElementById('presetImageBtn');
    els.composerVideoInput = document.getElementById('composerVideoInput');
    els.presetVideoBtn = document.getElementById('presetVideoBtn');
    els.simulateTranscodeFailToggle = document.getElementById('simulateTranscodeFailToggle');
    els.composerAiTimeoutToggle = document.getElementById('composerAiTimeoutToggle');
    els.composerMediaPreview = document.getElementById('composerMediaPreview');
    els.a2GenerateBtn = document.getElementById('a2GenerateBtn');
    els.a2AdoptAllBtn = document.getElementById('a2AdoptAllBtn');
    els.a2StatusText = document.getElementById('a2StatusText');
    els.a2CandidateList = document.getElementById('a2CandidateList');
    els.a2RewriteRow = document.getElementById('a2RewriteRow');
    els.a2RewriteInput = document.getElementById('a2RewriteInput');
    els.a2RewriteApplyBtn = document.getElementById('a2RewriteApplyBtn');
    els.composerRecTags = document.getElementById('composerRecTags');
    els.customTagInput = document.getElementById('customTagInput');
    els.addCustomTagBtn = document.getElementById('addCustomTagBtn');
    els.composerSelectedTags = document.getElementById('composerSelectedTags');
    els.a3PreviewBtn = document.getElementById('a3PreviewBtn');
    els.a3PreviewResult = document.getElementById('a3PreviewResult');
    els.composerSubmitBtn = document.getElementById('composerSubmitBtn');

    els.loginDialog = document.getElementById('loginDialog');
    els.loginForm = document.getElementById('loginForm');
    els.loginNotice = document.getElementById('loginNotice');
    els.loginError = document.getElementById('loginError');
    els.loginAccountInput = document.getElementById('loginAccountInput');
    els.loginPasswordInput = document.getElementById('loginPasswordInput');
    els.loginToSwitchBtn = document.getElementById('loginToSwitchBtn');

    els.accountSwitcherDialog = document.getElementById('accountSwitcherDialog');
    els.demoAccountList = document.getElementById('demoAccountList');

    els.userCenterDialog = document.getElementById('userCenterDialog');
    els.ucAvatarImg = document.getElementById('ucAvatarImg');
    els.ucName = document.getElementById('ucName');
    els.ucSub = document.getElementById('ucSub');
    els.ucBio = document.getElementById('ucBio');
    els.ucEditProfileBtn = document.getElementById('ucEditProfileBtn');
    els.ucChangePwdBtn = document.getElementById('ucChangePwdBtn');
    els.ucSwitchAccountBtn = document.getElementById('ucSwitchAccountBtn');
    els.ucLogoutBtn = document.getElementById('ucLogoutBtn');

    els.profileDialog = document.getElementById('profileDialog');
    els.profileForm = document.getElementById('profileForm');
    els.profileError = document.getElementById('profileError');
    els.profileSuccess = document.getElementById('profileSuccess');
    els.profilePreviewImg = document.getElementById('profilePreviewImg');
    els.profileAvatarInput = document.getElementById('profileAvatarInput');
    els.presetAvatarGrid = document.getElementById('presetAvatarGrid');
    els.profileNicknameInput = document.getElementById('profileNicknameInput');
    els.profileBioInput = document.getElementById('profileBioInput');

    els.passwordDialog = document.getElementById('passwordDialog');
    els.passwordForm = document.getElementById('passwordForm');
    els.passwordCloseBtn = document.getElementById('passwordCloseBtn');
    els.passwordCancelBtn = document.getElementById('passwordCancelBtn');
    els.passwordForcedBanner = document.getElementById('passwordForcedBanner');
    els.passwordError = document.getElementById('passwordError');
    els.passwordSuccess = document.getElementById('passwordSuccess');
    els.oldPasswordInput = document.getElementById('oldPasswordInput');
    els.newPasswordInput = document.getElementById('newPasswordInput');
    els.confirmPasswordInput = document.getElementById('confirmPasswordInput');

    els.classmateDialog = document.getElementById('classmateDialog');
    els.classmateBody = document.getElementById('classmateBody');

    els.appealDialog = document.getElementById('appealDialog');
    els.appealForm = document.getElementById('appealForm');
    els.appealContextBox = document.getElementById('appealContextBox');
    els.appealError = document.getElementById('appealError');
    els.appealReasonInput = document.getElementById('appealReasonInput');

    els.confirmDeleteDialog = document.getElementById('confirmDeleteDialog');
    els.confirmDeleteBtn = document.getElementById('confirmDeleteBtn');
  }

  // Motion Helpers: Liquid Slider, Count-Up, Shimmer, Parallax, Reveal, Ripples
  function updateLiquidTrack(trackEl, activeSelector) {
    if (!trackEl) return;
    var pill = trackEl.querySelector('.liquid-pill');
    var active = trackEl.querySelector(activeSelector || '.is-active');
    if (!pill || !active || active.offsetWidth <= 0) {
      trackEl.classList.add('no-pill');
      if (pill) pill.style.opacity = '0';
      return;
    }
    trackEl.classList.remove('no-pill');
    pill.style.width = active.offsetWidth + 'px';
    pill.style.height = active.offsetHeight + 'px';
    pill.style.top = active.offsetTop + 'px';
    pill.style.transform = 'translateX(' + active.offsetLeft + 'px)';
    pill.style.opacity = '1';
  }

  function animateCountUp(el, targetVal, decimals) {
    if (!el) return;
    var dec = Number(decimals) || 0;
    var finalStr = dec > 0 ? Number(targetVal).toFixed(dec) : String(Math.round(targetVal));
    if (prefersReducedMotion() || typeof global.requestAnimationFrame !== 'function') {
      el.textContent = finalStr;
      return;
    }
    var startVal = Math.max(0, targetVal * 0.45);
    var startTs = 0;
    var duration = 260;
    function step(ts) {
      if (!startTs) startTs = ts;
      var p = Math.min(1, (ts - startTs) / duration);
      var eased = 1 - Math.pow(1 - p, 3);
      var cur = startVal + (targetVal - startVal) * eased;
      el.textContent = p >= 1 ? finalStr : (dec > 0 ? cur.toFixed(dec) : String(Math.round(cur)));
      if (p < 1) {
        global.requestAnimationFrame(step);
      } else {
        el.textContent = finalStr;
      }
    }
    global.requestAnimationFrame(step);
  }

  function triggerFeedShimmer() {
    if (!els.feedSkeleton || prefersReducedMotion()) return;
    if (skeletonTimer) global.clearTimeout(skeletonTimer);
    els.feedSkeleton.hidden = false;
    skeletonTimer = global.setTimeout(function () {
      els.feedSkeleton.hidden = true;
    }, 220);
  }

  function initIntroSequence() {
    if (prefersReducedMotion()) return;
    try {
      if (global.sessionStorage.getItem('cc_intro_played') === '1') return;
      global.sessionStorage.setItem('cc_intro_played', '1');
    } catch (e) {
      // ignore storage errors
    }
    if (els.appShell) {
      els.appShell.classList.add('is-intro-active');
      global.setTimeout(function () {
        if (els.appShell) els.appShell.classList.remove('is-intro-active');
      }, 480);
    }
  }

  function setupParallaxAndStorytelling() {
    var ticking = false;
    var layers = document.querySelectorAll('.hero-parallax-layer[data-parallax-speed]');
    var steps = els.storytellingStrip ? els.storytellingStrip.querySelectorAll('.story-step') : [];

    function updateOnScroll() {
      ticking = false;
      if (prefersReducedMotion()) return;
      var y = global.scrollY || global.pageYOffset || 0;
      for (var i = 0; i < layers.length; i += 1) {
        var spd = Number(layers[i].getAttribute('data-parallax-speed')) || 0.08;
        var offset = Math.max(-22, Math.min(22, y * spd));
        layers[i].style.transform = 'translate3d(0, ' + offset.toFixed(1) + 'px, 0)';
      }
      if (steps.length === 3 && activeView === 'feed') {
        var idx = y < 140 ? 0 : (y < 420 ? 1 : 2);
        for (var s = 0; s < steps.length; s += 1) {
          steps[s].classList.toggle('is-active', s === idx);
        }
      }
    }

    global.addEventListener('scroll', function () {
      if (!ticking) {
        ticking = true;
        global.requestAnimationFrame(updateOnScroll);
      }
    }, { passive: true });

    for (var s = 0; s < steps.length; s += 1) {
      (function (stepEl, idx) {
        stepEl.addEventListener('click', function () {
          for (var k = 0; k < steps.length; k += 1) {
            steps[k].classList.toggle('is-active', k === idx);
          }
        });
      })(steps[s], s);
    }
  }

  function observeRevealCards() {
    if (prefersReducedMotion() || typeof global.IntersectionObserver !== 'function') return;
    if (!revealObserver) {
      revealObserver = new global.IntersectionObserver(function (entries) {
        for (var i = 0; i < entries.length; i += 1) {
          if (entries[i].isIntersecting) {
            entries[i].target.classList.add('is-revealed');
            revealObserver.unobserve(entries[i].target);
          }
        }
      }, { threshold: 0.05 });
    }
    var cards = els.masonryGrid.querySelectorAll('.feed-card');
    for (var c = 0; c < cards.length; c += 1) {
      revealObserver.observe(cards[c]);
    }
  }

  function setupRippleAndCursorGlow() {
    document.addEventListener('pointerdown', function (e) {
      if (prefersReducedMotion()) return;
      var host = e.target && e.target.closest ? e.target.closest('.ripple-host') : null;
      if (!host) return;
      var rect = host.getBoundingClientRect();
      var wave = document.createElement('span');
      wave.className = 'cc-ripple-wave';
      wave.style.left = (e.clientX - rect.left) + 'px';
      wave.style.top = (e.clientY - rect.top) + 'px';
      host.appendChild(wave);
      global.setTimeout(function () {
        if (wave.parentNode) wave.parentNode.removeChild(wave);
      }, 500);
    });

    if (els.campusHero) {
      els.campusHero.addEventListener('pointermove', function (e) {
        if (prefersReducedMotion()) return;
        var rect = els.campusHero.getBoundingClientRect();
        var x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100;
        var y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100;
        els.campusHero.style.setProperty('--glow-x', x.toFixed(1) + '%');
        els.campusHero.style.setProperty('--glow-y', y.toFixed(1) + '%');
      });
    }
  }

  function renderCampusHeroPulseAndMarquee() {
    var pubPosts = [];
    var totalLikes = 0;
    var ratingSum = 0;
    var ratingCount = 0;
    for (var i = 0; i < state.posts.length; i += 1) {
      var p = state.posts[i];
      if (p.isDeleted || p.moderationStatus !== 'AUTO_PASS') continue;
      pubPosts.push(p);
      totalLikes += (p.likes ? p.likes.length : 0);
      var rKeys = Object.keys(p.ratings || {});
      for (var k = 0; k < rKeys.length; k += 1) {
        ratingSum += Number(p.ratings[rKeys[k]]) || 0;
        ratingCount += 1;
      }
    }
    var avg = ratingCount > 0 ? (ratingSum / ratingCount) : 4.8;
    animateCountUp(els.pulsePostCount, pubPosts.length, 0);
    animateCountUp(els.pulseLikeCount, totalLikes, 0);
    animateCountUp(els.pulseAvgScore, avg, 1);

    if (els.marqueeTrack && typeof DATA.getMarqueeDigest === 'function') {
      var digest = DATA.getMarqueeDigest(state.posts, state.users);
      els.marqueeTrack.innerHTML = '';
      var doubled = digest.concat(digest);
      for (var d = 0; d < doubled.length; d += 1) {
        var span = document.createElement('span');
        span.className = 'marquee-item';
        var tagSpan = document.createElement('span');
        tagSpan.className = 'marquee-item-tag';
        tagSpan.textContent = doubled[d].tag;
        var txtSpan = document.createElement('span');
        txtSpan.textContent = doubled[d].text;
        span.appendChild(tagSpan);
        span.appendChild(txtSpan);
        els.marqueeTrack.appendChild(span);
      }
    }
  }

  function getCurrentUser() {
    if (!state.currentUserId) return null;
    for (var i = 0; i < state.users.length; i += 1) {
      if (state.users[i].id === state.currentUserId) return state.users[i];
    }
    return null;
  }

  function getUserById(userId) {
    for (var i = 0; i < state.users.length; i += 1) {
      if (state.users[i].id === userId) return state.users[i];
    }
    return {
      id: userId,
      name: '软工同学',
      studentNo: '20240800',
      className: DATA.CLASS_NAME,
      bio: '',
      avatar: DATA.PRESET_AVATARS[0].dataUri
    };
  }

  function getPostById(postId) {
    for (var i = 0; i < state.posts.length; i += 1) {
      if (state.posts[i].id === postId) return state.posts[i];
    }
    return null;
  }

  function showToast(msg, variant) {
    els.toastBanner.innerHTML = '';
    if (!variant) {
      var chk = makeCheckIcon(15);
      els.toastBanner.appendChild(chk);
    }
    var txt = document.createElement('span');
    txt.textContent = msg;
    els.toastBanner.appendChild(txt);
    els.toastBanner.className = 'toast-banner' + (variant ? ' is-' + variant : ' is-check-animating');
    els.toastBanner.hidden = false;
  }

  function openDialog(dialogEl) {
    if (!dialogEl) return;
    dialogEl.hidden = false;
  }

  function closeDialog(dialogEl) {
    if (!dialogEl) return;
    if (dialogEl === els.passwordDialog) {
      var u = getCurrentUser();
      if (u && u.mustChangePwd) return;
    }
    dialogEl.hidden = true;
    if (dialogEl === els.mobileFilterDialog) {
      els.openFilterSheetBtn.hidden = false;
    }
    if (dialogEl === els.detailDialog) {
      stopVideoPlayback();
      activeDetailPostId = null;
      detailReplyTarget = null;
    }
  }

  function closeAllDialogs(force) {
    var dialogs = document.querySelectorAll('.modal-backdrop[role="dialog"]');
    for (var i = 0; i < dialogs.length; i += 1) {
      if (!force && dialogs[i] === els.passwordDialog) {
        var u = getCurrentUser();
        if (u && u.mustChangePwd) continue;
      }
      dialogs[i].hidden = true;
    }
    els.openFilterSheetBtn.hidden = false;
    stopVideoPlayback();
    activeDetailPostId = null;
    detailReplyTarget = null;
  }

  function requireAuthAndClearedPwd(promptMsg) {
    var user = getCurrentUser();
    if (!user) {
      openLoginModal(promptMsg || '请先登录班级账号后再执行此操作');
      return null;
    }
    if (user.mustChangePwd) {
      openPasswordModal(true);
      return null;
    }
    return user;
  }

  function syncFilterMount() {
    var isMobile = global.innerWidth < 768;
    if (isMobile) {
      if (els.filterControlsPanel.parentElement !== els.mobileFilterMount) {
        els.mobileFilterMount.appendChild(els.filterControlsPanel);
      }
    } else {
      if (els.filterControlsPanel.parentElement !== els.desktopFilterMount) {
        els.desktopFilterMount.appendChild(els.filterControlsPanel);
      }
      els.mobileFilterDialog.hidden = true;
      els.openFilterSheetBtn.hidden = false;
      if (els.mobileUtilityDrawer) {
        els.mobileUtilityDrawer.hidden = true;
      }
      if (els.mobileMenuBtn) {
        els.mobileMenuBtn.classList.remove('is-open');
        els.mobileMenuBtn.setAttribute('aria-expanded', 'false');
      }
    }
  }

  // Filter Pool & Matching
  function collectAllFilterTags() {
    var pool = [];
    for (var i = 0; i < DATA.HOT_TAGS.length; i += 1) {
      if (pool.indexOf(DATA.HOT_TAGS[i]) === -1) pool.push(DATA.HOT_TAGS[i]);
    }
    for (var j = 0; j < state.posts.length; j += 1) {
      var p = state.posts[j];
      if (p.isDeleted || p.moderationStatus !== 'AUTO_PASS') continue;
      var tags = p.tags || [];
      for (var k = 0; k < tags.length; k += 1) {
        if (pool.indexOf(tags[k]) === -1) pool.push(tags[k]);
      }
    }
    return pool;
  }

  function matchesDateFilters(post) {
    var dStr = post.createdDate;
    var today = DATA.getOffsetDateStr(0);
    if (filters.datePreset === 'today') {
      if (dStr !== today) return false;
    } else if (filters.datePreset === 'week') {
      var min7 = DATA.getOffsetDateStr(6);
      if (dStr < min7 || dStr > today) return false;
    } else if (filters.datePreset === 'month') {
      if (dStr.slice(0, 7) !== today.slice(0, 7)) return false;
    }

    if (filters.startDate && filters.endDate) {
      if (dStr < filters.startDate || dStr > filters.endDate) return false;
    } else if (filters.startDate) {
      if (dStr < filters.startDate) return false;
    } else if (filters.endDate) {
      if (dStr > filters.endDate) return false;
    }
    return true;
  }

  function getFilteredPublicPosts() {
    var res = [];
    var searchMode = '';
    for (var i = 0; i < state.posts.length; i += 1) {
      var p = state.posts[i];
      if (p.isDeleted || p.moderationStatus !== 'AUTO_PASS') continue;

      var tagOk = true;
      for (var t = 0; t < filters.tags.length; t += 1) {
        if ((p.tags || []).indexOf(filters.tags[t]) === -1) {
          tagOk = false;
          break;
        }
      }
      if (!tagOk) continue;
      if (!matchesDateFilters(p)) continue;

      if (filters.query && filters.query.trim()) {
        var author = getUserById(p.authorId);
        var sem = DATA.scoreSemanticMatch(p, filters.query, author.name, state.aiTimeoutSimulated);
        searchMode = sem.mode;
        if (!sem.matched) continue;
      }
      res.push(p);
    }
    return { posts: res, searchMode: searchMode };
  }

  // Header & Ribbons Rendering
  function renderHeader() {
    var user = getCurrentUser();
    if (user) {
      els.userCenterBtn.hidden = false;
      els.headerLoginBtn.hidden = true;
      els.guestBanner.hidden = true;
      els.headerAvatarImg.src = user.avatar;
      els.headerUserLabel.textContent = user.name + ' · ' + user.studentNo;
    } else {
      els.userCenterBtn.hidden = true;
      els.headerLoginBtn.hidden = false;
      els.guestBanner.hidden = false;
    }

    els.navFeedBtn.classList.toggle('is-active', activeView === 'feed');
    els.navFeedBtn.setAttribute('aria-pressed', activeView === 'feed' ? 'true' : 'false');
    els.navMyContentBtn.classList.toggle('is-active', activeView === 'my');
    els.navMyContentBtn.setAttribute('aria-pressed', activeView === 'my' ? 'true' : 'false');
    updateLiquidTrack(els.mainNavGroup, '.nav-tab.is-active');

    els.globalAiTimeoutToggle.checked = Boolean(state.aiTimeoutSimulated);
    if (els.composerAiTimeoutToggle) {
      els.composerAiTimeoutToggle.checked = Boolean(state.aiTimeoutSimulated);
    }
  }

  function renderClassmateRibbon() {
    els.classmateRibbon.innerHTML = '';

    for (var i = 0; i < state.users.length; i += 1) {
      (function (u) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'classmate-chip';
        var img = document.createElement('img');
        img.className = 'avatar-xs';
        img.src = u.avatar;
        img.alt = u.name;
        var span = document.createElement('span');
        span.textContent = u.name;
        btn.appendChild(img);
        btn.appendChild(span);
        btn.addEventListener('click', function () {
          openClassmateDrawer(u.id);
        });
        els.classmateRibbon.appendChild(btn);
      })(state.users[i]);
    }
  }

  function renderFilterControls(searchInfo) {
    var allTags = collectAllFilterTags();
    els.tagFilterList.innerHTML = '';
    for (var i = 0; i < allTags.length; i += 1) {
      (function (tag) {
        var active = filters.tags.indexOf(tag) !== -1;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn' + (active ? ' is-active' : '');
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
        btn.textContent = tag;
        btn.addEventListener('click', function () {
          toggleTagFilter(tag);
        });
        els.tagFilterList.appendChild(btn);
      })(allTags[i]);
    }

    var presetBtns = els.datePresetList.querySelectorAll('[data-date-preset]');
    for (var j = 0; j < presetBtns.length; j += 1) {
      var p = presetBtns[j].getAttribute('data-date-preset');
      var isAct = filters.datePreset === p;
      presetBtns[j].classList.toggle('is-active', isAct);
      presetBtns[j].setAttribute('aria-pressed', isAct ? 'true' : 'false');
    }

    if (els.filterStartDate.value !== filters.startDate) {
      els.filterStartDate.value = filters.startDate;
    }
    if (els.filterEndDate.value !== filters.endDate) {
      els.filterEndDate.value = filters.endDate;
    }

    var hasActive =
      filters.tags.length > 0 ||
      filters.datePreset !== 'all' ||
      Boolean(filters.startDate) ||
      Boolean(filters.endDate) ||
      Boolean(filters.query && filters.query.trim());

    if (hasActive && activeView === 'feed') {
      els.activeFilterBanner.hidden = false;
      els.activeFilterBanner.innerHTML = '';
      var parts = [];
      if (filters.query && filters.query.trim()) {
        parts.push('A4 语义检索「' + filters.query.trim() + '」已命中 ' + searchInfo.count + ' 条（' + (searchInfo.mode || '语义匹配') + '）');
      }
      if (filters.tags.length) parts.push('标签：' + filters.tags.join(' + '));
      if (filters.datePreset !== 'all') parts.push('时段：' + filters.datePreset);
      if (filters.startDate || filters.endDate) {
        parts.push('日期：' + (filters.startDate || '不限') + ' ~ ' + (filters.endDate || '不限'));
      }
      var infoSpan = document.createElement('span');
      infoSpan.textContent = parts.join(' ｜ ');
      var clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'btn btn-outline-sm';
      clearBtn.textContent = '清空筛选';
      clearBtn.addEventListener('click', resetAllFilters);
      els.activeFilterBanner.appendChild(infoSpan);
      els.activeFilterBanner.appendChild(clearBtn);
    } else {
      els.activeFilterBanner.hidden = true;
      els.activeFilterBanner.innerHTML = '';
    }
  }

  function toggleTagFilter(tag) {
    var idx = filters.tags.indexOf(tag);
    if (idx === -1) {
      filters.tags.push(tag);
    } else {
      filters.tags.splice(idx, 1);
    }
    if (activeView !== 'feed') activeView = 'feed';
    renderAll(true);
  }

  function resetAllFilters() {
    filters.tags = [];
    filters.datePreset = 'all';
    filters.startDate = '';
    filters.endDate = '';
    filters.query = '';
    els.semanticSearchInput.value = '';
    els.filterStartDate.value = '';
    els.filterEndDate.value = '';
    renderAll(true);
  }

  // Greedy Shortest-Column Masonry Engine
  function getColumnCount(containerWidth) {
    if (containerWidth >= 1200) return 4;
    if (containerWidth >= 900) return 3;
    return 2;
  }

  function estimateCardHeight(post, colWidth) {
    var parts = (post.aspectRatio || '3:4').split(':');
    var rw = Number(parts[0]) || 3;
    var rh = Number(parts[1]) || 4;
    var mediaH = Math.round(colWidth * (rh / rw));
    var a4H = post.aiSummary ? 46 : 0;
    var charsPerLine = Math.max(9, Math.floor((colWidth - 24) / 13));
    var lines = Math.min(3, Math.max(1, Math.ceil((post.content || '').length / charsPerLine)));
    var textH = lines * 20 + 18;
    var tagsH = (post.tags && post.tags.length) ? 34 : 0;
    var ratingH = 68;
    var footerH = 44;
    return mediaH + a4H + textH + tagsH + ratingH + footerH + 36;
  }

  function getCoverInfoForPost(post) {
    if (post.mediaType === 'video' && post.video) {
      var st = post.video.status || 'ready';
      var badge = st === 'transcoding' ? '转码中' : st === 'failed' ? '转码失败' : ('视频 ' + formatSeconds(post.video.duration));
      return {
        src: post.video.posterUri || DATA.makeVideoPosterUri(post.content, post.video.duration, st),
        alt: post.video.title || '校园视频封面',
        tlBadge: badge,
        isVideoReady: st === 'ready',
        transcodingNote: st === 'transcoding' ? '视频转码中 · 约 5–15 秒（就绪可播放）' : st === 'failed' ? '转码失败 · 点击查看重试' : ''
      };
    }
    if (post.images && post.images.length > 0) {
      var tl = post.images.length > 1 ? ('1/' + post.images.length + ' 图集') : '图文';
      return {
        src: post.images[0],
        alt: '动态配图',
        tlBadge: tl,
        isVideoReady: false,
        transcodingNote: ''
      };
    }
    return {
      src: DATA.makeQuotePosterUri(
        (post.content || '').slice(0, 14),
        post.content,
        post.tags,
        post.id.charCodeAt(post.id.length - 1),
        post.aspectRatio || '4:5'
      ),
      alt: '校园语录海报',
      tlBadge: '语录卡片',
      isVideoReady: false,
      transcodingNote: ''
    };
  }

  function ratioClass(ratio) {
    if (ratio === '1:1') return 'ratio-1-1';
    if (ratio === '16:9') return 'ratio-16-9';
    if (ratio === '4:5') return 'ratio-4-5';
    return 'ratio-3-4';
  }

  function createFeedCardElement(post) {
    var author = getUserById(post.authorId);
    var currentUser = getCurrentUser();
    var uid = currentUser ? currentUser.id : null;
    var stats = computeRatingStats(post, uid);
    var cover = getCoverInfoForPost(post);
    var isLiked = uid ? (post.likes || []).indexOf(uid) !== -1 : false;
    var likeCount = (post.likes || []).length;
    var cmtCount = countAllComments(post);

    var article = document.createElement('article');
    article.className = 'feed-card';
    article.setAttribute('data-post-id', post.id);

    // 1. Cover Button (wraps <img> + non-interactive <span> badges)
    var coverBtn = document.createElement('button');
    coverBtn.type = 'button';
    coverBtn.className = 'card-cover-btn ' + ratioClass(post.aspectRatio);
    coverBtn.setAttribute('aria-label', '查看动态详情');

    var coverImg = document.createElement('img');
    coverImg.src = cover.src;
    coverImg.alt = cover.alt;
    coverBtn.appendChild(coverImg);

    var tlBadge = document.createElement('span');
    tlBadge.className = 'media-badge-tl';
    if (cover.isVideoReady) {
      tlBadge.appendChild(makePlayIcon(11));
    }
    var tlText = document.createElement('span');
    tlText.textContent = cover.tlBadge;
    tlBadge.appendChild(tlText);
    coverBtn.appendChild(tlBadge);

    var trBadge = document.createElement('span');
    trBadge.className = 'media-badge-tr';
    trBadge.textContent = stats.voters > 0 ? ('★ ' + stats.avgText) : '★ 新帖';
    coverBtn.appendChild(trBadge);

    if (cover.transcodingNote) {
      var tcBadge = document.createElement('span');
      tcBadge.className = 'media-badge-transcoding';
      tcBadge.textContent = cover.transcodingNote;
      coverBtn.appendChild(tcBadge);
    }

    coverBtn.addEventListener('click', function () {
      openDetailModal(post.id);
    });
    article.appendChild(coverBtn);

    // 2. Card Body
    var body = document.createElement('div');
    body.className = 'card-body';

    var metaTop = document.createElement('div');
    metaTop.className = 'card-meta-top';

    var authorBtn = document.createElement('button');
    authorBtn.type = 'button';
    authorBtn.className = 'author-btn';
    var av = document.createElement('img');
    av.className = 'avatar-xs';
    av.src = author.avatar;
    av.alt = author.name;
    var aname = document.createElement('span');
    aname.className = 'author-name';
    aname.textContent = author.name;
    authorBtn.appendChild(av);
    authorBtn.appendChild(aname);
    authorBtn.addEventListener('click', function () {
      openClassmateDrawer(author.id);
    });

    var dateSpan = document.createElement('span');
    dateSpan.className = 'card-date';
    dateSpan.textContent = post.createdDate + ' ' + (post.createdTime || '');

    metaTop.appendChild(authorBtn);
    metaTop.appendChild(dateSpan);
    body.appendChild(metaTop);

    // Conditional A4 Summary (ONLY when images.length >= 2 || content.length >= 80)
    if (post.aiSummary) {
      var a4Div = document.createElement('div');
      a4Div.className = 'a4-summary-pill';
      a4Div.textContent = post.aiSummary;
      body.appendChild(a4Div);
    }

    var textP = document.createElement('p');
    textP.className = 'card-text';
    textP.textContent = post.content;
    textP.addEventListener('click', function () {
      openDetailModal(post.id);
    });
    body.appendChild(textP);

    if (post.editedAt) {
      var editedNote = document.createElement('div');
      editedNote.className = 'card-edited-note';
      editedNote.textContent = '已编辑于 ' + post.editedAt;
      body.appendChild(editedNote);
    }

    if (post.tags && post.tags.length > 0) {
      var tagWrap = document.createElement('div');
      tagWrap.className = 'card-tags';
      for (var t = 0; t < post.tags.length; t += 1) {
        (function (tag) {
          var tBtn = document.createElement('button');
          tBtn.type = 'button';
          tBtn.className = 'card-tag-btn';
          var isTagActive = filters.tags.indexOf(tag) !== -1;
          tBtn.setAttribute('aria-pressed', isTagActive ? 'true' : 'false');
          tBtn.textContent = tag;
          tBtn.addEventListener('click', function () {
            toggleTagFilter(tag);
          });
          tagWrap.appendChild(tBtn);
        })(post.tags[t]);
      }
      body.appendChild(tagWrap);
    }

    // Visually Separated 1-5 Rating Strip
    var ratingStrip = document.createElement('div');
    ratingStrip.className = 'card-rating-strip';

    var ratingSummary = document.createElement('div');
    ratingSummary.className = 'rating-summary-line';
    var scoreSpan = document.createElement('span');
    scoreSpan.className = 'rating-score-text';
    scoreSpan.textContent = stats.voters > 0
      ? ('★ ' + stats.avgText + ' · ' + stats.voters + '人')
      : '暂无评分 · 0人';
    var myRateSpan = document.createElement('span');
    myRateSpan.className = 'my-rating-text';
    myRateSpan.textContent = stats.myScore > 0 ? ('我的评分：' + stats.myScore + ' 星') : '点击评分';
    ratingSummary.appendChild(scoreSpan);
    ratingSummary.appendChild(myRateSpan);

    var starGroup = document.createElement('div');
    starGroup.className = 'rating-stars-group';
    starGroup.setAttribute('role', 'radiogroup');
    starGroup.setAttribute('aria-label', '内容评分');

    for (var s = 1; s <= 5; s += 1) {
      (function (starVal) {
        var sBtn = document.createElement('button');
        sBtn.type = 'button';
        sBtn.className = 'star-btn' + (starVal <= stats.myScore ? ' is-filled' : '');
        sBtn.setAttribute('role', 'radio');
        sBtn.setAttribute('aria-label', starVal + ' 星');
        sBtn.setAttribute('aria-checked', starVal === stats.myScore ? 'true' : 'false');
        sBtn.textContent = starVal <= stats.myScore ? '★' : '☆';
        sBtn.addEventListener('click', function () {
          handleRatePost(post.id, starVal);
        });
        starGroup.appendChild(sBtn);
      })(s);
    }

    ratingStrip.appendChild(ratingSummary);
    ratingStrip.appendChild(starGroup);
    body.appendChild(ratingStrip);

    // Bottom Social Bar (SVG Heart + Like Burst + SVG Comment)
    var socialBar = document.createElement('div');
    socialBar.className = 'card-social-bar';

    var likeBtn = document.createElement('button');
    likeBtn.type = 'button';
    likeBtn.className = 'social-btn like-btn' + (recentBurstPostId === post.id ? ' is-bursting' : '');
    likeBtn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
    likeBtn.setAttribute('aria-label', (isLiked ? '取消点赞 ' : '点赞 ') + likeCount);
    likeBtn.appendChild(makeHeartIcon());
    likeBtn.appendChild(makeBurstRingSvg());
    var likeTxt = document.createElement('span');
    likeTxt.className = 'social-count';
    likeTxt.textContent = String(likeCount);
    likeBtn.appendChild(likeTxt);
    likeBtn.addEventListener('click', function () {
      handleToggleLike(post.id);
    });

    var cmtBtn = document.createElement('button');
    cmtBtn.type = 'button';
    cmtBtn.className = 'social-btn comment-btn';
    cmtBtn.setAttribute('aria-label', '评论 ' + cmtCount);
    cmtBtn.appendChild(makeCommentIcon());
    var cmtSr = document.createElement('span');
    cmtSr.className = 'sr-only';
    cmtSr.textContent = '评论 ';
    var cmtTxt = document.createElement('span');
    cmtTxt.className = 'social-count';
    cmtTxt.textContent = String(cmtCount);
    cmtBtn.appendChild(cmtSr);
    cmtBtn.appendChild(cmtTxt);
    cmtBtn.addEventListener('click', function () {
      openDetailModal(post.id);
    });

    socialBar.appendChild(likeBtn);
    socialBar.appendChild(cmtBtn);
    body.appendChild(socialBar);

    article.appendChild(body);
    return article;
  }

  function updateCardInPlace(postId) {
    var cardEl = els.masonryGrid.querySelector('[data-post-id="' + postId + '"]');
    if (!cardEl) return;
    var post = getPostById(postId);
    if (!post) return;
    var fresh = createFeedCardElement(post);
    cardEl.replaceWith(fresh);
  }

  function renderMasonry(forceRebuild) {
    var filtered = getFilteredPublicPosts();
    var posts = filtered.posts;
    renderFilterControls({ count: posts.length, mode: filtered.searchMode });

    if (posts.length === 0) {
      els.masonryGrid.innerHTML = '';
      els.masonryGrid.hidden = true;
      els.feedEmptyState.hidden = false;
      els.emptyIllustration.innerHTML = DATA.makeEmptySvgMarkup();
      lastMasonrySig = '';
      return;
    }

    els.masonryGrid.hidden = false;
    els.feedEmptyState.hidden = true;

    var containerW = els.masonryGrid.clientWidth || (global.innerWidth - 24);
    var colCount = getColumnCount(global.innerWidth);
    var sig = colCount + '|' + posts.map(function (p) {
      var vs = p.video ? p.video.status : '';
      return p.id + ':' + (p.editedAt || '') + ':' + vs;
    }).join(',');

    if (!forceRebuild && sig === lastMasonrySig && colCount === lastMasonryColCount) {
      return;
    }

    lastMasonryColCount = colCount;
    lastMasonrySig = sig;

    var gap = global.innerWidth < 768 ? 10 : 16;
    var colWidth = Math.max(140, (containerW - (colCount - 1) * gap) / colCount);
    var colHeights = [];
    var buckets = [];
    for (var c = 0; c < colCount; c += 1) {
      colHeights.push(0);
      buckets.push([]);
    }

    for (var i = 0; i < posts.length; i += 1) {
      var minIdx = 0;
      for (var k = 1; k < colCount; k += 1) {
        if (colHeights[k] < colHeights[minIdx]) minIdx = k;
      }
      buckets[minIdx].push(posts[i]);
      colHeights[minIdx] += estimateCardHeight(posts[i], colWidth) + gap;
    }

    els.masonryGrid.innerHTML = '';
    for (var colIdx = 0; colIdx < colCount; colIdx += 1) {
      var colDiv = document.createElement('div');
      colDiv.className = 'masonry-col';
      for (var pIdx = 0; pIdx < buckets[colIdx].length; pIdx += 1) {
        colDiv.appendChild(createFeedCardElement(buckets[colIdx][pIdx]));
      }
      els.masonryGrid.appendChild(colDiv);
    }
    observeRevealCards();
  }

  // My Content Rendering
  function getModerationBadgeInfo(post) {
    if (post.isDeleted) return { label: '已软删除 · 审计留痕', cls: 'status-deleted', check: false };
    if (post.appealStatus === 'PENDING') return { label: '申诉中', cls: 'status-appeal', check: false };
    if (post.appealStatus === 'REJECTED') return { label: '申诉已驳回', cls: 'status-reject', check: false };
    if (post.moderationStatus === 'PENDING_REVIEW') return { label: '待人工复核', cls: 'status-review', check: false };
    if (post.moderationStatus === 'REJECTED') return { label: '未通过 / 已拒绝', cls: 'status-reject', check: false };
    return { label: '已发布', cls: 'status-pass', check: true };
  }

  function renderMyContent() {
    var user = getCurrentUser();
    if (!user) {
      els.myContentGrid.innerHTML = '';
      els.myEmptyState.hidden = false;
      return;
    }

    var tabBtns = els.myStatusTabs.querySelectorAll('[data-my-status]');
    for (var t = 0; t < tabBtns.length; t += 1) {
      var st = tabBtns[t].getAttribute('data-my-status');
      var sel = st === myStatusFilter;
      tabBtns[t].classList.toggle('is-active', sel);
      tabBtns[t].setAttribute('aria-selected', sel ? 'true' : 'false');
    }
    updateLiquidTrack(els.myStatusTabs, '.chip-btn.is-active');

    var ownPosts = [];
    for (var i = 0; i < state.posts.length; i += 1) {
      var p = state.posts[i];
      if (p.authorId !== user.id) continue;
      if (myStatusFilter === 'DELETED') {
        if (!p.isDeleted) continue;
      } else if (myStatusFilter === 'APPEALING') {
        if (p.isDeleted || p.appealStatus !== 'PENDING') continue;
      } else if (myStatusFilter !== 'ALL') {
        if (p.isDeleted || p.moderationStatus !== myStatusFilter) continue;
      }
      ownPosts.push(p);
    }

    els.myContentGrid.innerHTML = '';
    if (ownPosts.length === 0) {
      els.myEmptyState.hidden = false;
      return;
    }
    els.myEmptyState.hidden = true;

    for (var idx = 0; idx < ownPosts.length; idx += 1) {
      (function (post) {
        var card = document.createElement('article');
        card.className = 'my-card';
        card.setAttribute('data-my-post-id', post.id);

        var top = document.createElement('div');
        top.className = 'my-card-top';
        var badgeInfo = getModerationBadgeInfo(post);
        var pill = document.createElement('span');
        pill.className = 'status-pill ' + badgeInfo.cls;
        if (badgeInfo.check) {
          pill.appendChild(makeCheckIcon(13));
        }
        var pillTxt = document.createElement('span');
        pillTxt.textContent = badgeInfo.label;
        pill.appendChild(pillTxt);

        var timeSpan = document.createElement('span');
        timeSpan.className = 'card-date';
        timeSpan.textContent = post.createdDate + ' ' + (post.createdTime || '') + (post.editedAt ? (' · 已编辑于 ' + post.editedAt) : '');

        top.appendChild(pill);
        top.appendChild(timeSpan);
        card.appendChild(top);

        var cover = getCoverInfoForPost(post);
        var thumbWrap = document.createElement('div');
        thumbWrap.className = 'my-card-thumb';
        var img = document.createElement('img');
        img.src = cover.src;
        img.alt = cover.alt;
        thumbWrap.appendChild(img);
        card.appendChild(thumbWrap);

        var contentP = document.createElement('p');
        contentP.className = 'my-card-content';
        contentP.textContent = post.content;
        card.appendChild(contentP);

        var auditBox = document.createElement('div');
        auditBox.className = 'a3-audit-box';
        var riskScore = Number(post.riskScore || 0);
        var r1 = document.createElement('div');
        r1.textContent = 'A3 预审：DFA ' + (post.dfaLevel || 'PASS') + ' · 风险分 ' + riskScore.toFixed(2);
        var meter = document.createElement('div');
        meter.className = 'a3-risk-meter';
        var fill = document.createElement('div');
        fill.className = 'a3-risk-fill';
        fill.style.width = Math.min(100, Math.max(4, Math.round(riskScore * 100))) + '%';
        fill.style.background = riskScore >= 0.8 ? '#B91C1C' : (riskScore >= 0.4 ? '#D97706' : '#047857');
        meter.appendChild(fill);

        var r2 = document.createElement('div');
        r2.textContent = '判定理由：' + (post.riskReason || '正常通过');
        auditBox.appendChild(r1);
        auditBox.appendChild(meter);
        auditBox.appendChild(r2);

        if (post.appealReason) {
          var r3 = document.createElement('div');
          r3.textContent = '申诉理由：' + post.appealReason;
          auditBox.appendChild(r3);
        }
        if (post.appealReply) {
          var r4 = document.createElement('div');
          r4.textContent = '复核裁决：' + post.appealReply;
          auditBox.appendChild(r4);
        }
        if (post.isDeleted && post.deletedAt) {
          var r5 = document.createElement('div');
          r5.textContent = '软删除时间：' + post.deletedAt + '（已从公开信息流下架）';
          auditBox.appendChild(r5);
        }
        card.appendChild(auditBox);

        var actions = document.createElement('div');
        actions.className = 'my-card-actions';

        if (!post.isDeleted) {
          var canEdit = post.moderationStatus !== 'REJECTED' && post.appealStatus !== 'PENDING';
          var editBtn = document.createElement('button');
          editBtn.type = 'button';
          editBtn.className = 'btn btn-outline-sm';
          editBtn.textContent = '编辑';
          editBtn.disabled = !canEdit;
          if (!canEdit) {
            editBtn.title = '未通过或申诉中动态不可直接编辑';
          }
          editBtn.addEventListener('click', function () {
            openComposerForEdit(post.id);
          });
          actions.appendChild(editBtn);

          if (post.moderationStatus === 'PENDING_REVIEW' || post.moderationStatus === 'REJECTED' || post.appealStatus === 'PENDING') {
            var appealBtn = document.createElement('button');
            appealBtn.type = 'button';
            appealBtn.className = 'btn btn-indigo-sm';
            appealBtn.textContent = '发起申诉';
            appealBtn.disabled = post.appealStatus === 'PENDING';
            appealBtn.addEventListener('click', function () {
              openAppealModal(post.id);
            });
            actions.appendChild(appealBtn);

            if (post.appealStatus === 'PENDING') {
              var approveBtn = document.createElement('button');
              approveBtn.type = 'button';
              approveBtn.className = 'btn btn-outline-sm';
              approveBtn.textContent = '模拟裁决：通过';
              approveBtn.addEventListener('click', function () {
                resolveAppealDemo(post.id, true);
              });
              var rejectBtn = document.createElement('button');
              rejectBtn.type = 'button';
              rejectBtn.className = 'btn btn-outline-sm';
              rejectBtn.textContent = '模拟裁决：驳回';
              rejectBtn.addEventListener('click', function () {
                resolveAppealDemo(post.id, false);
              });
              actions.appendChild(approveBtn);
              actions.appendChild(rejectBtn);
            }
          }

          var delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn btn-danger-soft btn-sm';
          delBtn.textContent = '删除';
          delBtn.addEventListener('click', function () {
            openDeleteConfirmModal(post.id);
          });
          actions.appendChild(delBtn);
        }

        card.appendChild(actions);
        els.myContentGrid.appendChild(card);
      })(ownPosts[idx]);
    }
  }

  function renderAll(forceMasonryRebuild) {
    renderHeader();
    renderClassmateRibbon();
    renderCampusHeroPulseAndMarquee();
    if (activeView === 'feed') {
      els.feedView.hidden = false;
      els.myContentView.hidden = true;
      renderMasonry(Boolean(forceMasonryRebuild));
    } else {
      els.feedView.hidden = true;
      els.myContentView.hidden = false;
      renderFilterControls({ count: 0, mode: '' });
      renderMyContent();
    }
  }

  // Social Interactions: Like, Rate, Comment
  function handleToggleLike(postId) {
    var user = requireAuthAndClearedPwd('请先登录班级账号后点赞');
    if (!user) return;
    var post = getPostById(postId);
    if (!post) return;
    post.likes = post.likes || [];
    var idx = post.likes.indexOf(user.id);
    if (idx === -1) {
      post.likes.push(user.id);
      recentBurstPostId = postId;
    } else {
      post.likes.splice(idx, 1);
      recentBurstPostId = null;
    }
    saveState(state);
    updateCardInPlace(postId);
    renderCampusHeroPulseAndMarquee();
    if (activeDetailPostId === postId && !els.detailDialog.hidden) {
      renderDetailInfoPane(post);
    }
    if (recentBurstPostId === postId) {
      global.setTimeout(function () {
        if (recentBurstPostId === postId) recentBurstPostId = null;
      }, 460);
    }
  }

  function handleRatePost(postId, stars) {
    var user = requireAuthAndClearedPwd('请先登录班级账号后评分');
    if (!user) return;
    var post = getPostById(postId);
    if (!post) return;
    post.ratings = post.ratings || {};
    post.ratings[user.id] = stars;
    saveState(state);
    updateCardInPlace(postId);
    renderCampusHeroPulseAndMarquee();
    if (activeDetailPostId === postId && !els.detailDialog.hidden) {
      renderDetailInfoPane(post);
    }
  }

  // Detail Lightbox & Canvas Video Player
  function stopVideoPlayback() {
    videoPlayerState.isPlaying = false;
    if (videoPlayerState.rafId) {
      global.cancelAnimationFrame(videoPlayerState.rafId);
      videoPlayerState.rafId = null;
    }
  }

  function drawVideoFrame(canvas, sceneKey, progressRatio, isPlaying, muted) {
    if (!canvas) return;
    var ctx = canvas.getContext('2d');
    if (!ctx) return;
    var w = canvas.width;
    var h = canvas.height;
    var grad = ctx.createLinearGradient(0, 0, w, h);
    if (sceneKey === 'library') {
      grad.addColorStop(0, '#1E1B4B');
      grad.addColorStop(1, '#312E81');
    } else {
      grad.addColorStop(0, '#18181B');
      grad.addColorStop(1, '#4C1D95');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Animated stage beams / equalizer bars
    var phase = progressRatio * Math.PI * 8;
    ctx.fillStyle = 'rgba(225, 29, 72, 0.28)';
    ctx.beginPath();
    ctx.moveTo(w * 0.2, 0);
    ctx.lineTo(w * (0.35 + 0.1 * Math.sin(phase)), h);
    ctx.lineTo(w * 0.05, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(129, 140, 248, 0.28)';
    ctx.beginPath();
    ctx.moveTo(w * 0.8, 0);
    ctx.lineTo(w * 0.95, h);
    ctx.lineTo(w * (0.65 + 0.1 * Math.cos(phase)), h);
    ctx.closePath();
    ctx.fill();

    for (var i = 0; i < 16; i += 1) {
      var barH = 20 + Math.abs(Math.sin(phase + i * 0.55)) * (isPlaying ? 95 : 42);
      ctx.fillStyle = i % 2 === 0 ? '#FB7185' : '#818CF8';
      ctx.fillRect(48 + i * 24, h - 42 - barH, 14, barH);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText(isPlaying ? 'CampusCircle 视频播放中' : '视频已暂停', 24, 34);
    if (muted) {
      ctx.font = '12px sans-serif';
      ctx.fillText('已静音', w - 76, 34);
    }
  }

  function openDetailModal(postId) {
    var post = getPostById(postId);
    if (!post) return;
    activeDetailPostId = postId;
    detailGalleryIdx = 0;
    detailGalleryStackMode = false;
    detailReplyTarget = null;
    stopVideoPlayback();
    if (post.mediaType === 'video' && post.video) {
      videoPlayerState.postId = post.id;
      videoPlayerState.currentTime = 0;
      videoPlayerState.duration = Number(post.video.duration) || 30;
      videoPlayerState.isPlaying = false;
    }
    renderDetailMediaPane(post);
    renderDetailInfoPane(post);
    openDialog(els.detailDialog);
  }

  function renderDetailMediaPane(post) {
    els.detailMediaPane.innerHTML = '';

    if (post.mediaType === 'video' && post.video) {
      var wrap = document.createElement('div');
      wrap.className = 'video-player-wrap';
      var st = post.video.status || 'ready';

      if (st === 'ready') {
        var canvas = document.createElement('canvas');
        canvas.className = 'video-canvas';
        canvas.width = 480;
        canvas.height = 270;
        wrap.appendChild(canvas);

        var controls = document.createElement('div');
        controls.className = 'video-controls-bar';

        var playBtn = document.createElement('button');
        playBtn.type = 'button';
        playBtn.className = 'gallery-nav-btn';
        playBtn.textContent = videoPlayerState.isPlaying ? '暂停' : '播放';

        var scrubber = document.createElement('input');
        scrubber.type = 'range';
        scrubber.className = 'video-scrubber';
        scrubber.min = '0';
        scrubber.max = String(videoPlayerState.duration || 30);
        scrubber.step = '0.5';
        scrubber.value = String(videoPlayerState.currentTime || 0);
        scrubber.setAttribute('aria-label', '播放进度');

        var timeLabel = document.createElement('span');
        timeLabel.className = 'video-time-label';
        timeLabel.textContent = formatSeconds(videoPlayerState.currentTime) + ' / ' + formatSeconds(videoPlayerState.duration);

        var muteBtn = document.createElement('button');
        muteBtn.type = 'button';
        muteBtn.className = 'gallery-nav-btn';
        muteBtn.setAttribute('aria-pressed', videoPlayerState.muted ? 'true' : 'false');
        muteBtn.textContent = videoPlayerState.muted ? '取消静音' : '静音';

        function syncVideoUi() {
          playBtn.textContent = videoPlayerState.isPlaying ? '暂停' : '播放';
          scrubber.value = String(videoPlayerState.currentTime);
          timeLabel.textContent = formatSeconds(videoPlayerState.currentTime) + ' / ' + formatSeconds(videoPlayerState.duration);
          var ratio = videoPlayerState.duration > 0 ? (videoPlayerState.currentTime / videoPlayerState.duration) : 0;
          drawVideoFrame(canvas, post.video.sceneKey, ratio, videoPlayerState.isPlaying, videoPlayerState.muted);
        }

        function tick(ts) {
          if (!videoPlayerState.isPlaying || activeDetailPostId !== post.id) return;
          if (!videoPlayerState.lastTs) videoPlayerState.lastTs = ts;
          var dt = (ts - videoPlayerState.lastTs) / 1000;
          videoPlayerState.lastTs = ts;
          videoPlayerState.currentTime += dt;
          if (videoPlayerState.currentTime >= videoPlayerState.duration) {
            videoPlayerState.currentTime = 0;
            videoPlayerState.isPlaying = false;
            syncVideoUi();
            return;
          }
          syncVideoUi();
          videoPlayerState.rafId = global.requestAnimationFrame(tick);
        }

        playBtn.addEventListener('click', function () {
          if (videoPlayerState.isPlaying) {
            stopVideoPlayback();
            syncVideoUi();
          } else {
            videoPlayerState.isPlaying = true;
            videoPlayerState.lastTs = 0;
            syncVideoUi();
            videoPlayerState.rafId = global.requestAnimationFrame(tick);
          }
        });

        scrubber.addEventListener('input', function () {
          var val = Number(scrubber.value);
          if (!isFinite(val) || val < 0) val = 0;
          if (val > videoPlayerState.duration) val = videoPlayerState.duration;
          videoPlayerState.currentTime = val;
          syncVideoUi();
        });

        muteBtn.addEventListener('click', function () {
          videoPlayerState.muted = !videoPlayerState.muted;
          muteBtn.setAttribute('aria-pressed', videoPlayerState.muted ? 'true' : 'false');
          muteBtn.textContent = videoPlayerState.muted ? '取消静音' : '静音';
          syncVideoUi();
        });

        controls.appendChild(playBtn);
        controls.appendChild(scrubber);
        controls.appendChild(timeLabel);
        controls.appendChild(muteBtn);
        wrap.appendChild(controls);
        syncVideoUi();
      } else {
        var box = document.createElement('div');
        box.className = 'video-transcode-box';
        var poster = document.createElement('img');
        poster.src = post.video.posterUri || DATA.makeVideoPosterUri(post.content, post.video.duration, st);
        poster.alt = '视频封面';
        poster.style.maxHeight = '260px';
        poster.style.borderRadius = '12px';
        box.appendChild(poster);

        var note = document.createElement('p');
        note.textContent = st === 'transcoding' ? '视频转码中 · 正在生成多码率流...' : '视频转码失败，可点击重试或改为图文动态';
        box.appendChild(note);

        var tActions = document.createElement('div');
        tActions.className = 'video-transcode-actions';
        if (st === 'transcoding') {
          var doneBtn = document.createElement('button');
          doneBtn.type = 'button';
          doneBtn.className = 'gallery-nav-btn';
          doneBtn.textContent = '完成转码演示';
          doneBtn.addEventListener('click', function () {
            post.video.status = 'ready';
            saveState(state);
            updateCardInPlace(post.id);
            renderDetailMediaPane(post);
          });
          tActions.appendChild(doneBtn);
        } else {
          var retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'gallery-nav-btn';
          retryBtn.textContent = '点击重试';
          retryBtn.addEventListener('click', function () {
            startVideoTranscode(post.id, false);
            renderDetailMediaPane(post);
          });
          var toImgBtn = document.createElement('button');
          toImgBtn.type = 'button';
          toImgBtn.className = 'gallery-nav-btn';
          toImgBtn.textContent = '改发图文';
          toImgBtn.addEventListener('click', function () {
            post.mediaType = 'images';
            post.images = [DATA.PRESET_PHOTOS[0].dataUri];
            post.video = null;
            saveState(state);
            updateCardInPlace(post.id);
            renderDetailMediaPane(post);
          });
          tActions.appendChild(retryBtn);
          tActions.appendChild(toImgBtn);
        }
        box.appendChild(tActions);
        wrap.appendChild(box);
      }

      els.detailMediaPane.appendChild(wrap);
      return;
    }

    // Images or Quote Poster (with 20. Card Stack Mode for multi-image posts)
    var images = (post.images && post.images.length > 0)
      ? post.images
      : [DATA.makeQuotePosterUri((post.content || '').slice(0, 14), post.content, post.tags, 0, post.aspectRatio || '4:5')];

    if (detailGalleryIdx >= images.length) detailGalleryIdx = images.length - 1;
    if (detailGalleryIdx < 0) detailGalleryIdx = 0;

    if (images.length > 1) {
      var modeBar = document.createElement('div');
      modeBar.className = 'media-mode-switch-bar';
      var countLbl = document.createElement('span');
      countLbl.className = 'media-count-badge';
      countLbl.textContent = '多图画廊 · ' + (detailGalleryIdx + 1) + ' / ' + images.length;

      var stackToggleBtn = document.createElement('button');
      stackToggleBtn.type = 'button';
      stackToggleBtn.className = 'gallery-nav-btn';
      stackToggleBtn.setAttribute('aria-pressed', detailGalleryStackMode ? 'true' : 'false');
      stackToggleBtn.appendChild(makeStackIcon());
      var stTxt = document.createElement('span');
      stTxt.textContent = detailGalleryStackMode ? '切换平铺预览' : '卡片堆叠浏览';
      stackToggleBtn.appendChild(stTxt);
      stackToggleBtn.addEventListener('click', function () {
        detailGalleryStackMode = !detailGalleryStackMode;
        renderDetailMediaPane(post);
      });

      modeBar.appendChild(countLbl);
      modeBar.appendChild(stackToggleBtn);
      els.detailMediaPane.appendChild(modeBar);
    }

    if (images.length > 1 && detailGalleryStackMode) {
      var stackStage = document.createElement('div');
      stackStage.className = 'card-stack-stage';
      for (var k = 0; k < images.length; k += 1) {
        var offset = (k - detailGalleryIdx + images.length) % images.length;
        var cardItem = document.createElement('div');
        cardItem.className = 'stack-card-item';
        var z = images.length - offset;
        var tx = offset === 0 ? 0 : Math.min(3, offset) * 18;
        var ty = offset === 0 ? 0 : Math.min(3, offset) * 6;
        var rot = offset === 0 ? 0 : Math.min(3, offset) * 3.5;
        var scl = Math.max(0.84, 1 - offset * 0.06);
        cardItem.style.zIndex = String(z);
        cardItem.style.opacity = offset > 3 ? '0' : String(Math.max(0.55, 1 - offset * 0.16));
        cardItem.style.transform = 'translate3d(' + tx + 'px, ' + ty + 'px, 0) scale(' + scl + ') rotate(' + rot + 'deg)';
        var sImg = document.createElement('img');
        sImg.src = images[k];
        sImg.alt = '堆叠图片 ' + (k + 1);
        cardItem.appendChild(sImg);
        stackStage.appendChild(cardItem);
      }
      els.detailMediaPane.appendChild(stackStage);
    } else {
      var stage = document.createElement('div');
      stage.className = 'lightbox-stage';
      var mainImg = document.createElement('img');
      mainImg.src = images[detailGalleryIdx];
      mainImg.alt = '动态图片 ' + (detailGalleryIdx + 1) + '/' + images.length;
      stage.appendChild(mainImg);
      els.detailMediaPane.appendChild(stage);
    }

    if (images.length > 1) {
      var navRow = document.createElement('div');
      navRow.className = 'gallery-controls';

      var prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'gallery-nav-btn';
      prevBtn.textContent = '上一张';
      prevBtn.disabled = !detailGalleryStackMode && detailGalleryIdx <= 0;
      prevBtn.addEventListener('click', function () {
        if (detailGalleryStackMode) {
          detailGalleryIdx = (detailGalleryIdx - 1 + images.length) % images.length;
          renderDetailMediaPane(post);
        } else if (detailGalleryIdx > 0) {
          detailGalleryIdx -= 1;
          renderDetailMediaPane(post);
        }
      });

      var counter = document.createElement('span');
      counter.className = 'media-count-badge';
      counter.textContent = (detailGalleryIdx + 1) + ' / ' + images.length;

      var nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'gallery-nav-btn';
      nextBtn.textContent = '下一张';
      nextBtn.disabled = !detailGalleryStackMode && detailGalleryIdx >= images.length - 1;
      nextBtn.addEventListener('click', function () {
        if (detailGalleryStackMode) {
          detailGalleryIdx = (detailGalleryIdx + 1) % images.length;
          renderDetailMediaPane(post);
        } else if (detailGalleryIdx < images.length - 1) {
          detailGalleryIdx += 1;
          renderDetailMediaPane(post);
        }
      });

      navRow.appendChild(prevBtn);
      navRow.appendChild(counter);
      navRow.appendChild(nextBtn);
      els.detailMediaPane.appendChild(navRow);

      var thumbs = document.createElement('div');
      thumbs.className = 'gallery-thumbs';
      for (var i = 0; i < images.length; i += 1) {
        (function (index) {
          var tb = document.createElement('button');
          tb.type = 'button';
          tb.className = 'gallery-thumb-btn' + (index === detailGalleryIdx ? ' is-active' : '');
          tb.setAttribute('aria-label', '切换到第 ' + (index + 1) + ' 张');
          var tImg = document.createElement('img');
          tImg.src = images[index];
          tImg.alt = '缩略图 ' + (index + 1);
          tb.appendChild(tImg);
          tb.addEventListener('click', function () {
            detailGalleryIdx = index;
            renderDetailMediaPane(post);
          });
          thumbs.appendChild(tb);
        })(i);
      }
      els.detailMediaPane.appendChild(thumbs);
    }
  }

  function renderDetailInfoPane(post) {
    var author = getUserById(post.authorId);
    var currentUser = getCurrentUser();
    var uid = currentUser ? currentUser.id : null;
    var stats = computeRatingStats(post, uid);
    var isLiked = uid ? (post.likes || []).indexOf(uid) !== -1 : false;
    var likeCount = (post.likes || []).length;

    els.detailInfoPane.innerHTML = '';

    // Header Bar with explicit Close button
    var headerBar = document.createElement('div');
    headerBar.className = 'detail-header-bar';

    var authorBtn = document.createElement('button');
    authorBtn.type = 'button';
    authorBtn.className = 'author-btn';
    var av = document.createElement('img');
    av.className = 'avatar-sm';
    av.src = author.avatar;
    av.alt = author.name;
    var authorMeta = document.createElement('div');
    var aname = document.createElement('div');
    aname.className = 'author-name';
    aname.textContent = author.name;
    var adate = document.createElement('div');
    adate.className = 'card-date';
    adate.textContent = post.createdDate + ' ' + (post.createdTime || '') + (post.editedAt ? (' · 已编辑于 ' + post.editedAt) : '');
    authorMeta.appendChild(aname);
    authorMeta.appendChild(adate);
    authorBtn.appendChild(av);
    authorBtn.appendChild(authorMeta);
    authorBtn.addEventListener('click', function () {
      openClassmateDrawer(author.id);
    });

    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'dialog-close-btn';
    closeBtn.setAttribute('aria-label', '关闭');
    closeBtn.textContent = '关闭';
    closeBtn.addEventListener('click', function () {
      closeDialog(els.detailDialog);
    });

    headerBar.appendChild(authorBtn);
    headerBar.appendChild(closeBtn);
    els.detailInfoPane.appendChild(headerBar);

    if (post.aiSummary) {
      var a4Box = document.createElement('div');
      a4Box.className = 'a4-summary-pill';
      a4Box.textContent = post.aiSummary;
      els.detailInfoPane.appendChild(a4Box);
    }

    var contentP = document.createElement('p');
    contentP.className = 'detail-content-text';
    contentP.textContent = post.content;
    els.detailInfoPane.appendChild(contentP);

    if (post.tags && post.tags.length) {
      var tagRow = document.createElement('div');
      tagRow.className = 'card-tags';
      for (var t = 0; t < post.tags.length; t += 1) {
        (function (tag) {
          var tBtn = document.createElement('button');
          tBtn.type = 'button';
          tBtn.className = 'card-tag-btn';
          tBtn.setAttribute('aria-pressed', filters.tags.indexOf(tag) !== -1 ? 'true' : 'false');
          tBtn.textContent = tag;
          tBtn.addEventListener('click', function () {
            closeDialog(els.detailDialog);
            toggleTagFilter(tag);
          });
          tagRow.appendChild(tBtn);
        })(post.tags[t]);
      }
      els.detailInfoPane.appendChild(tagRow);
    }

    // Like Bar (SVG Heart + Like Burst)
    var likeRow = document.createElement('div');
    likeRow.className = 'card-social-bar';
    var likeBtn = document.createElement('button');
    likeBtn.type = 'button';
    likeBtn.className = 'social-btn like-btn' + (recentBurstPostId === post.id ? ' is-bursting' : '');
    likeBtn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
    likeBtn.setAttribute('aria-label', (isLiked ? '取消点赞 ' : '点赞 ') + likeCount);
    likeBtn.appendChild(makeHeartIcon());
    likeBtn.appendChild(makeBurstRingSvg());
    var likeTxt = document.createElement('span');
    likeTxt.textContent = (isLiked ? '已赞 ' : '点赞 ') + likeCount;
    likeBtn.appendChild(likeTxt);
    likeBtn.addEventListener('click', function () {
      handleToggleLike(post.id);
    });
    likeRow.appendChild(likeBtn);
    els.detailInfoPane.appendChild(likeRow);

    // 1-5 Rating Box with Distribution
    var rateBox = document.createElement('div');
    rateBox.className = 'detail-rating-box';

    var avgLabel = document.createElement('span');
    avgLabel.className = 'rating-summary-line';
    avgLabel.textContent = stats.voters > 0
      ? ('均分：' + stats.avgText + ' 分 · ' + stats.voters + '人评分')
      : '暂无评分 · 0人评分';
    var myLabel = document.createElement('span');
    myLabel.className = 'card-date';
    myLabel.textContent = stats.myScore > 0 ? ('我的评分：' + stats.myScore + ' 星') : '一人一帖仅保留 1 条，点击可修改';
    rateBox.appendChild(avgLabel);
    rateBox.appendChild(myLabel);

    var starRow = document.createElement('div');
    starRow.className = 'detail-star-row';
    starRow.setAttribute('role', 'radiogroup');
    starRow.setAttribute('aria-label', '内容评分');
    for (var s = 1; s <= 5; s += 1) {
      (function (starVal) {
        var sBtn = document.createElement('button');
        sBtn.type = 'button';
        sBtn.className = 'star-btn' + (starVal <= stats.myScore ? ' is-filled' : '');
        sBtn.setAttribute('role', 'radio');
        sBtn.setAttribute('aria-label', starVal + ' 星');
        sBtn.setAttribute('aria-checked', starVal === stats.myScore ? 'true' : 'false');
        sBtn.textContent = starVal <= stats.myScore ? '★' : '☆';
        sBtn.addEventListener('click', function () {
          handleRatePost(post.id, starVal);
        });
        starRow.appendChild(sBtn);
      })(s);
    }
    rateBox.appendChild(starRow);

    var distList = document.createElement('div');
    distList.className = 'rating-dist-list';
    for (var starIdx = 5; starIdx >= 1; starIdx -= 1) {
      var cnt = stats.counts[starIdx - 1];
      var pct = stats.voters > 0 ? Math.round((cnt / stats.voters) * 100) : 0;
      var dRow = document.createElement('div');
      dRow.className = 'rating-dist-row';
      var lbl = document.createElement('span');
      lbl.textContent = starIdx + ' 星';
      var track = document.createElement('div');
      track.className = 'rating-bar-track';
      var fill = document.createElement('div');
      fill.className = 'rating-bar-fill';
      fill.style.width = pct + '%';
      track.appendChild(fill);
      var pctSpan = document.createElement('span');
      pctSpan.textContent = pct + '%';
      dRow.appendChild(lbl);
      dRow.appendChild(track);
      dRow.appendChild(pctSpan);
      distList.appendChild(dRow);
    }
    rateBox.appendChild(distList);
    els.detailInfoPane.appendChild(rateBox);

    // Comments Section
    var cmtSec = document.createElement('div');
    cmtSec.className = 'comments-section';
    var cmtTitle = document.createElement('h3');
    cmtTitle.style.margin = '0';
    cmtTitle.style.fontSize = '15px';
    cmtTitle.textContent = '评论与回复 (' + countAllComments(post) + ')';
    cmtSec.appendChild(cmtTitle);

    var cmtError = document.createElement('div');
    cmtError.className = 'inline-alert inline-alert-error';
    cmtError.hidden = true;
    cmtSec.appendChild(cmtError);

    var replyBar = document.createElement('div');
    replyBar.className = 'reply-target-bar';
    replyBar.hidden = !detailReplyTarget;
    if (detailReplyTarget) {
      var rtSpan = document.createElement('span');
      rtSpan.textContent = '正在回复 @' + detailReplyTarget.authorName;
      var cancelReplyBtn = document.createElement('button');
      cancelReplyBtn.type = 'button';
      cancelReplyBtn.className = 'btn btn-outline-sm';
      cancelReplyBtn.textContent = '取消回复';
      cancelReplyBtn.addEventListener('click', function () {
        detailReplyTarget = null;
        renderDetailInfoPane(post);
      });
      replyBar.appendChild(rtSpan);
      replyBar.appendChild(cancelReplyBtn);
    }
    cmtSec.appendChild(replyBar);

    var cmtForm = document.createElement('form');
    cmtForm.className = 'comment-form';
    var cmtInput = document.createElement('input');
    cmtInput.type = 'text';
    cmtInput.className = 'input-control input-sm';
    cmtInput.placeholder = detailReplyTarget ? ('回复 @' + detailReplyTarget.authorName + '...') : '写评论...';
    cmtInput.setAttribute('aria-label', '评论输入框');
    var cmtSubmit = document.createElement('button');
    cmtSubmit.type = 'submit';
    cmtSubmit.className = 'btn btn-primary btn-sm ripple-host';
    cmtSubmit.textContent = '发送评论';

    cmtForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var u = requireAuthAndClearedPwd('请先登录班级账号后发表评论');
      if (!u) return;
      var text = (cmtInput.value || '').trim();
      if (!text) {
        cmtError.textContent = '评论内容不能为空';
        cmtError.hidden = false;
        return;
      }
      var dfa = DATA.checkDFA(text);
      if (!dfa.ok) {
        cmtError.textContent = '评论包含敏感违规词（' + dfa.hits.join('、') + '），已被拦截禁止提交';
        cmtError.hidden = false;
        return;
      }
      post.comments = post.comments || [];
      if (detailReplyTarget) {
        for (var c = 0; c < post.comments.length; c += 1) {
          if (post.comments[c].id === detailReplyTarget.commentId) {
            post.comments[c].replies = post.comments[c].replies || [];
            post.comments[c].replies.push({
              id: 'r_' + Date.now(),
              authorId: u.id,
              authorName: u.name,
              replyToName: detailReplyTarget.authorName,
              content: text,
              createdAt: formatNowFullTime()
            });
            break;
          }
        }
      } else {
        post.comments.push({
          id: 'c_' + Date.now(),
          authorId: u.id,
          authorName: u.name,
          content: text,
          createdAt: formatNowFullTime(),
          replies: []
        });
      }
      detailReplyTarget = null;
      saveState(state);
      updateCardInPlace(post.id);
      renderDetailInfoPane(post);
    });

    cmtForm.appendChild(cmtInput);
    cmtForm.appendChild(cmtSubmit);
    cmtSec.appendChild(cmtForm);

    var cmtList = document.createElement('div');
    cmtList.className = 'comment-list';
    var comments = post.comments || [];
    if (comments.length === 0) {
      var emptyCmt = document.createElement('p');
      emptyCmt.className = 'modal-desc';
      emptyCmt.textContent = '暂无评论，快来抢沙发吧～';
      cmtList.appendChild(emptyCmt);
    } else {
      for (var cIdx = 0; cIdx < comments.length; cIdx += 1) {
        (function (cmt) {
          var item = document.createElement('div');
          item.className = 'comment-item';
          var top = document.createElement('div');
          top.className = 'comment-top';
          var cAuthorBtn = document.createElement('button');
          cAuthorBtn.type = 'button';
          cAuthorBtn.className = 'author-btn';
          cAuthorBtn.textContent = cmt.authorName;
          cAuthorBtn.addEventListener('click', function () {
            openClassmateDrawer(cmt.authorId);
          });

          var replyBtn = document.createElement('button');
          replyBtn.type = 'button';
          replyBtn.className = 'btn btn-outline-sm';
          replyBtn.textContent = '回复';
          replyBtn.addEventListener('click', function () {
            detailReplyTarget = { commentId: cmt.id, authorName: cmt.authorName };
            renderDetailInfoPane(post);
          });

          top.appendChild(cAuthorBtn);
          top.appendChild(replyBtn);
          item.appendChild(top);

          var cBody = document.createElement('p');
          cBody.className = 'comment-text';
          cBody.textContent = cmt.content;
          item.appendChild(cBody);

          if (cmt.replies && cmt.replies.length > 0) {
            var rList = document.createElement('div');
            rList.className = 'reply-list';
            for (var rIdx = 0; rIdx < cmt.replies.length; rIdx += 1) {
              var rep = cmt.replies[rIdx];
              var rLine = document.createElement('p');
              rLine.className = 'comment-text';
              rLine.textContent = rep.authorName + ' 回复 @' + rep.replyToName + '：' + rep.content;
              rList.appendChild(rLine);
            }
            item.appendChild(rList);
          }
          cmtList.appendChild(item);
        })(comments[cIdx]);
      }
    }
    cmtSec.appendChild(cmtList);
    els.detailInfoPane.appendChild(cmtSec);
  }

  // Classmate Profile Drawer with 18. 3D Card Flip
  function openClassmateDrawer(userId) {
    var user = getUserById(userId);
    var approved = [];
    var sumScore = 0;
    var countRatings = 0;
    var totalLikes = 0;
    var tagCounts = {};
    for (var i = 0; i < state.posts.length; i += 1) {
      var p = state.posts[i];
      if (p.authorId === userId && !p.isDeleted && p.moderationStatus === 'AUTO_PASS') {
        approved.push(p);
        totalLikes += (p.likes ? p.likes.length : 0);
        var ratings = p.ratings || {};
        var rKeys = Object.keys(ratings);
        for (var k = 0; k < rKeys.length; k += 1) {
          sumScore += Number(ratings[rKeys[k]]) || 0;
          countRatings += 1;
        }
        var pTags = p.tags || [];
        for (var t = 0; t < pTags.length; t += 1) {
          tagCounts[pTags[t]] = (tagCounts[pTags[t]] || 0) + 1;
        }
      }
    }
    var avgReceived = countRatings > 0 ? (sumScore / countRatings).toFixed(1) : '暂无';

    els.classmateBody.innerHTML = '';

    // 3D Card Flip Scene
    var flipScene = document.createElement('div');
    flipScene.className = 'card-flip-scene';
    var flipInner = document.createElement('div');
    flipInner.className = 'card-flip-inner';

    // Front Face
    var front = document.createElement('div');
    front.className = 'card-flip-face card-flip-front';
    var frontHead = document.createElement('div');
    frontHead.className = 'flip-header-row';

    var profCard = document.createElement('div');
    profCard.className = 'uc-profile-card';
    profCard.style.padding = '0';
    profCard.style.background = 'transparent';
    var img = document.createElement('img');
    img.className = 'avatar-lg';
    img.src = user.avatar;
    img.alt = user.name;
    var meta = document.createElement('div');
    meta.className = 'uc-meta';
    var h3 = document.createElement('h3');
    h3.className = 'uc-name';
    h3.textContent = user.name + ' · ' + user.studentNo;
    var sub = document.createElement('p');
    sub.className = 'uc-sub';
    sub.textContent = DATA.CLASS_NAME + ' ｜ 已发布 ' + approved.length + ' 条 ｜ 获评均分 ' + avgReceived;
    var bio = document.createElement('p');
    bio.className = 'uc-bio';
    bio.textContent = user.bio || '该同学暂未填写个人简介。';
    meta.appendChild(h3);
    meta.appendChild(sub);
    meta.appendChild(bio);
    profCard.appendChild(img);
    profCard.appendChild(meta);

    var toBackBtn = document.createElement('button');
    toBackBtn.type = 'button';
    toBackBtn.className = 'btn btn-outline-sm';
    toBackBtn.appendChild(makeFlipIcon());
    var toBackTxt = document.createElement('span');
    toBackTxt.textContent = '翻转卡片';
    toBackBtn.appendChild(toBackTxt);

    frontHead.appendChild(profCard);
    frontHead.appendChild(toBackBtn);
    front.appendChild(frontHead);

    // Back Face (Learning Tags & Rating Distribution)
    var back = document.createElement('div');
    back.className = 'card-flip-face card-flip-back';
    var backHead = document.createElement('div');
    backHead.className = 'flip-header-row';
    var backTitle = document.createElement('strong');
    backTitle.textContent = user.name + ' · 班级圈层统计背面';
    var toFrontBtn = document.createElement('button');
    toFrontBtn.type = 'button';
    toFrontBtn.className = 'btn btn-outline-sm';
    toFrontBtn.appendChild(makeFlipIcon());
    var toFrontTxt = document.createElement('span');
    toFrontTxt.textContent = '翻转卡片';
    toFrontBtn.appendChild(toFrontTxt);
    backHead.appendChild(backTitle);
    backHead.appendChild(toFrontBtn);
    back.appendChild(backHead);

    var statsGrid = document.createElement('div');
    statsGrid.className = 'flip-stats-grid';
    var statDefs = [
      { val: approved.length, lbl: '公开动态', dec: 0, isNum: true },
      { val: totalLikes, lbl: '获赞总数', dec: 0, isNum: true },
      { val: countRatings > 0 ? Number(avgReceived) : 0, lbl: '获评均分', dec: 1, isNum: countRatings > 0 }
    ];
    var countTargets = [];
    for (var st = 0; st < statDefs.length; st += 1) {
      var box = document.createElement('div');
      box.className = 'flip-stat-box';
      var valEl = document.createElement('div');
      valEl.className = 'flip-stat-val';
      valEl.textContent = statDefs[st].isNum
        ? (statDefs[st].dec > 0 ? statDefs[st].val.toFixed(statDefs[st].dec) : String(statDefs[st].val))
        : '暂无';
      var lblEl = document.createElement('div');
      lblEl.className = 'flip-stat-lbl';
      lblEl.textContent = statDefs[st].lbl;
      box.appendChild(valEl);
      box.appendChild(lblEl);
      statsGrid.appendChild(box);
      if (statDefs[st].isNum) {
        countTargets.push({ el: valEl, val: statDefs[st].val, dec: statDefs[st].dec });
      }
    }
    back.appendChild(statsGrid);

    var tagSummary = document.createElement('div');
    tagSummary.className = 'card-tags';
    var topTags = Object.keys(tagCounts);
    if (topTags.length === 0) {
      var noTagSpan = document.createElement('span');
      noTagSpan.className = 'card-date';
      noTagSpan.textContent = '常驻话题：暂未积累标签';
      tagSummary.appendChild(noTagSpan);
    } else {
      for (var tt = 0; tt < topTags.length; tt += 1) {
        var tgPill = document.createElement('span');
        tgPill.className = 'card-tag-btn';
        tgPill.textContent = topTags[tt] + ' (' + tagCounts[topTags[tt]] + ')';
        tagSummary.appendChild(tgPill);
      }
    }
    back.appendChild(tagSummary);

    toBackBtn.addEventListener('click', function () {
      flipInner.classList.add('is-flipped');
      for (var c = 0; c < countTargets.length; c += 1) {
        animateCountUp(countTargets[c].el, countTargets[c].val, countTargets[c].dec);
      }
    });
    toFrontBtn.addEventListener('click', function () {
      flipInner.classList.remove('is-flipped');
    });

    flipInner.appendChild(front);
    flipInner.appendChild(back);
    flipScene.appendChild(flipInner);
    els.classmateBody.appendChild(flipScene);

    var listTitle = document.createElement('h4');
    listTitle.style.margin = '4px 0';
    listTitle.textContent = 'TA 的公开动态 (' + approved.length + ')';
    els.classmateBody.appendChild(listTitle);

    var list = document.createElement('div');
    list.className = 'classmate-posts-list';
    if (approved.length === 0) {
      var emptyP = document.createElement('p');
      emptyP.className = 'modal-desc';
      emptyP.textContent = '该同学暂未发布公开动态。';
      list.appendChild(emptyP);
    } else {
      for (var j = 0; j < approved.length; j += 1) {
        (function (p) {
          var row = document.createElement('div');
          row.className = 'classmate-post-row';
          var txt = document.createElement('div');
          txt.textContent = p.content;
          var metaRow = document.createElement('div');
          metaRow.className = 'card-date';
          metaRow.textContent = p.createdDate + ' · ' + (p.tags || []).join(' ');
          var openBtn = document.createElement('button');
          openBtn.type = 'button';
          openBtn.className = 'btn btn-outline-sm';
          openBtn.textContent = '查看详情';
          openBtn.addEventListener('click', function () {
            closeDialog(els.classmateDialog);
            openDetailModal(p.id);
          });
          row.appendChild(txt);
          row.appendChild(metaRow);
          row.appendChild(openBtn);
          list.appendChild(row);
        })(approved[j]);
      }
    }
    els.classmateBody.appendChild(list);
    openDialog(els.classmateDialog);
  }

  // Composer (Create & Edit) + A1/A2/A3 + Transcode
  function resetComposerDraft(existingPost) {
    composerEditingPostId = existingPost ? existingPost.id : null;
    composerDraft = {
      tone: 'lively',
      mediaMode: existingPost ? (existingPost.mediaType === 'video' ? 'video' : existingPost.images && existingPost.images.length ? 'image' : 'text') : 'text',
      images: existingPost && existingPost.images ? existingPost.images.slice() : [],
      video: existingPost && existingPost.video ? JSON.parse(JSON.stringify(existingPost.video)) : null,
      tags: existingPost && existingPost.tags ? existingPost.tags.slice() : [],
      aiCandidates: [],
      selectedCandidateIdx: 0,
      a1Polished: ''
    };

    els.composerTitle.textContent = existingPost ? '编辑校园动态' : '发布校园动态';
    els.composerSubmitBtn.textContent = existingPost ? '保存修改' : '确认发布';
    els.composerText.value = existingPost ? existingPost.content : '';
    els.composerError.hidden = true;
    els.composerNotice.hidden = true;
    els.a1ResultBox.hidden = true;
    els.a2StatusText.hidden = true;
    els.a2CandidateList.innerHTML = '';
    els.a2AdoptAllBtn.hidden = true;
    els.a2RewriteRow.hidden = true;
    els.a2RewriteInput.value = '';
    els.customTagInput.value = '';
    els.a3PreviewResult.hidden = true;
    els.composerImageInput.value = '';
    els.composerVideoInput.value = '';
    els.simulateTranscodeFailToggle.checked = Boolean(state.simulateTranscodeFail);
    els.composerAiTimeoutToggle.checked = Boolean(state.aiTimeoutSimulated);

    renderComposerState();
  }

  function openComposerForCreate() {
    var user = requireAuthAndClearedPwd('请先登录班级账号后再发布动态');
    if (!user) return;
    resetComposerDraft(null);
    openDialog(els.composerDialog);
    global.requestAnimationFrame(function () {
      updateLiquidTrack(els.a1ToneGroup, '.chip-btn.is-active');
      updateLiquidTrack(els.mediaModeTabs, '.chip-btn.is-active');
    });
  }

  function openComposerForEdit(postId) {
    var user = requireAuthAndClearedPwd('请先登录班级账号后再编辑动态');
    if (!user) return;
    var post = getPostById(postId);
    if (!post || post.isDeleted || post.moderationStatus === 'REJECTED') {
      showToast('未通过或已删除动态不可编辑', 'warn');
      return;
    }
    resetComposerDraft(post);
    openDialog(els.composerDialog);
    global.requestAnimationFrame(function () {
      updateLiquidTrack(els.a1ToneGroup, '.chip-btn.is-active');
      updateLiquidTrack(els.mediaModeTabs, '.chip-btn.is-active');
    });
  }

  function renderComposerState() {
    // Tone buttons
    var toneBtns = els.composerDialog.querySelectorAll('[data-a1-tone]');
    for (var i = 0; i < toneBtns.length; i += 1) {
      var t = toneBtns[i].getAttribute('data-a1-tone');
      var act = composerDraft.tone === t;
      toneBtns[i].classList.toggle('is-active', act);
      toneBtns[i].setAttribute('aria-pressed', act ? 'true' : 'false');
    }
    updateLiquidTrack(els.a1ToneGroup, '.chip-btn.is-active');

    // Mode tabs
    var modeBtns = els.composerDialog.querySelectorAll('[data-media-mode]');
    for (var m = 0; m < modeBtns.length; m += 1) {
      var md = modeBtns[m].getAttribute('data-media-mode');
      var mAct = composerDraft.mediaMode === md;
      modeBtns[m].classList.toggle('is-active', mAct);
      modeBtns[m].setAttribute('aria-pressed', mAct ? 'true' : 'false');
    }
    updateLiquidTrack(els.mediaModeTabs, '.chip-btn.is-active');

    // Media Preview Strip
    els.composerMediaPreview.innerHTML = '';
    if (composerDraft.video) {
      els.composerMediaPreview.hidden = false;
      var vCard = document.createElement('div');
      vCard.className = 'preview-thumb-card';
      var vImg = document.createElement('img');
      vImg.src = composerDraft.video.posterUri;
      vImg.alt = composerDraft.video.title || '待上传视频';
      var vRm = document.createElement('button');
      vRm.type = 'button';
      vRm.className = 'preview-remove-btn';
      vRm.setAttribute('aria-label', '移除视频');
      vRm.textContent = '×';
      vRm.addEventListener('click', function () {
        composerDraft.video = null;
        composerDraft.mediaMode = 'text';
        renderComposerState();
      });
      vCard.appendChild(vImg);
      vCard.appendChild(vRm);
      els.composerMediaPreview.appendChild(vCard);
    } else if (composerDraft.images.length > 0) {
      els.composerMediaPreview.hidden = false;
      for (var im = 0; im < composerDraft.images.length; im += 1) {
        (function (idx) {
          var card = document.createElement('div');
          card.className = 'preview-thumb-card';
          var img = document.createElement('img');
          img.src = composerDraft.images[idx];
          img.alt = '已选图片 ' + (idx + 1);
          var rmBtn = document.createElement('button');
          rmBtn.type = 'button';
          rmBtn.className = 'preview-remove-btn';
          rmBtn.setAttribute('aria-label', '移除图片 ' + (idx + 1));
          rmBtn.textContent = '×';
          rmBtn.addEventListener('click', function () {
            composerDraft.images.splice(idx, 1);
            if (composerDraft.images.length === 0) composerDraft.mediaMode = 'text';
            renderComposerState();
          });
          card.appendChild(img);
          card.appendChild(rmBtn);
          els.composerMediaPreview.appendChild(card);
        })(im);
      }
    } else {
      els.composerMediaPreview.hidden = true;
    }

    // Recommended tags
    els.composerRecTags.innerHTML = '';
    for (var r = 0; r < DATA.HOT_TAGS.length; r += 1) {
      (function (tag) {
        var selected = composerDraft.tags.indexOf(tag) !== -1;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'chip-btn' + (selected ? ' is-active' : '');
        btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
        btn.textContent = tag;
        btn.addEventListener('click', function () {
          toggleDraftTag(tag);
        });
        els.composerRecTags.appendChild(btn);
      })(DATA.HOT_TAGS[r]);
    }

    // Selected tags
    els.composerSelectedTags.innerHTML = '';
    for (var s = 0; s < composerDraft.tags.length; s += 1) {
      (function (tag) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'card-tag-btn is-check-animating';
        btn.setAttribute('aria-label', '移除 ' + tag.replace(/^#/, ''));
        btn.appendChild(makeCheckIcon(12));
        var tSpan = document.createElement('span');
        tSpan.textContent = tag + ' ×';
        btn.appendChild(tSpan);
        btn.addEventListener('click', function () {
          var pos = composerDraft.tags.indexOf(tag);
          if (pos !== -1) composerDraft.tags.splice(pos, 1);
          renderComposerState();
        });
        els.composerSelectedTags.appendChild(btn);
      })(composerDraft.tags[s]);
    }

    // A2 Candidate tags
    els.a2CandidateList.innerHTML = '';
    if (composerDraft.aiCandidates.length > 0) {
      els.a2AdoptAllBtn.hidden = false;
      els.a2RewriteRow.hidden = false;
      for (var c = 0; c < composerDraft.aiCandidates.length; c += 1) {
        (function (cand, idx) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'chip-btn' + (idx === composerDraft.selectedCandidateIdx ? ' is-active' : '');
          btn.setAttribute('data-ai-tag', 'true');
          btn.setAttribute('aria-label', '候选标签：' + cand.replace(/^#/, ''));
          btn.textContent = cand;
          btn.addEventListener('click', function () {
            composerDraft.selectedCandidateIdx = idx;
            toggleDraftTag(cand);
          });
          els.a2CandidateList.appendChild(btn);
        })(composerDraft.aiCandidates[c], c);
      }
    } else {
      els.a2AdoptAllBtn.hidden = true;
      els.a2RewriteRow.hidden = true;
    }
  }

  function addTagToDraft(rawTag) {
    var norm = normalizeTag(rawTag);
    if (!norm) {
      els.composerError.textContent = '标签不能为空';
      els.composerError.hidden = false;
      return false;
    }
    var plain = norm.replace(/^#/, '');
    if (plain.length > 16 || !DATA.checkDFA(plain).ok) {
      els.composerError.textContent = '标签含敏感词或长度超过 16 字，禁止添加';
      els.composerError.hidden = false;
      return false;
    }
    if (composerDraft.tags.indexOf(norm) !== -1) {
      els.composerNotice.textContent = '标签「' + norm + '」已存在，已自动去重';
      els.composerNotice.hidden = false;
      return true;
    }
    if (composerDraft.tags.length >= 5) {
      els.composerError.textContent = '单条动态最多添加 5 个标签（已达上限）';
      els.composerError.hidden = false;
      return false;
    }
    els.composerError.hidden = true;
    composerDraft.tags.push(norm);
    renderComposerState();
    return true;
  }

  function toggleDraftTag(tag) {
    var norm = normalizeTag(tag);
    var idx = composerDraft.tags.indexOf(norm);
    if (idx !== -1) {
      composerDraft.tags.splice(idx, 1);
      renderComposerState();
    } else {
      addTagToDraft(norm);
    }
  }

  function startVideoTranscode(postId, shouldFail) {
    var post = getPostById(postId);
    if (!post || !post.video) return;
    post.video.status = 'transcoding';
    saveState(state);
    updateCardInPlace(postId);

    if (transcodeTimers[postId]) {
      global.clearTimeout(transcodeTimers[postId]);
    }
    transcodeTimers[postId] = global.setTimeout(function () {
      var target = getPostById(postId);
      if (!target || !target.video) return;
      target.video.status = shouldFail ? 'failed' : 'ready';
      saveState(state);
      updateCardInPlace(postId);
      if (activeDetailPostId === postId && !els.detailDialog.hidden) {
        renderDetailMediaPane(target);
      }
      if (activeView === 'my') renderMyContent();
    }, shouldFail ? 700 : 900);
  }

  function handleComposerSubmit(e) {
    e.preventDefault();
    var user = requireAuthAndClearedPwd('请先登录班级账号后再发布');
    if (!user) return;

    els.composerError.hidden = true;
    els.composerNotice.hidden = true;

    var content = (els.composerText.value || '').trim();
    var hasImages = composerDraft.images.length > 0;
    var hasVideo = Boolean(composerDraft.video);

    if (!content && !hasImages && !hasVideo) {
      els.composerError.textContent = composerEditingPostId ? '内容不能为空' : '请输入动态内容或添加媒体';
      els.composerError.hidden = false;
      return;
    }

    var mod = DATA.runA3Moderation(content, composerDraft.tags, state.aiTimeoutSimulated);

    if (composerEditingPostId) {
      if (!content) {
        els.composerError.textContent = '内容不能为空';
        els.composerError.hidden = false;
        return;
      }
      var existing = getPostById(composerEditingPostId);
      if (!existing) return;
      existing.content = content;
      existing.tags = composerDraft.tags.slice();
      existing.editedAt = formatNowEditTime();
      existing.aiSummary = DATA.buildA4Summary({ content: content, images: existing.images });
      existing.moderationStatus = mod.status;
      existing.dfaLevel = mod.dfaLevel;
      existing.riskScore = mod.riskScore;
      existing.riskReason = mod.riskReason;

      saveState(state);
      closeDialog(els.composerDialog);
      renderAll(true);
      showToast(
        mod.status === 'AUTO_PASS'
          ? '动态修改已保存并同步至公开信息流'
          : '动态已更新，重审状态为「' + (mod.status === 'PENDING_REVIEW' ? '待人工复核' : '未通过') + '」',
        mod.status === 'AUTO_PASS' ? '' : 'warn'
      );
      return;
    }

    // Publish mode: Gate 1 DFA block keeps Composer open with inline error
    if (mod.dfaLevel === 'BLOCK') {
      els.composerError.textContent = mod.riskReason + '，已被拦截拒绝发布';
      els.composerError.hidden = false;
      return;
    }

    var mediaType = hasVideo ? 'video' : (hasImages ? 'images' : 'text');
    var aspectRatio = hasVideo ? '16:9' : (hasImages ? (composerDraft.images.length > 1 ? '1:1' : '3:4') : '4:5');
    var newPost = {
      id: 'p_' + Date.now(),
      authorId: user.id,
      createdDate: DATA.getOffsetDateStr(0),
      createdTime: pad2(new Date().getHours()) + ':' + pad2(new Date().getMinutes()),
      editedAt: null,
      mediaType: mediaType,
      aspectRatio: aspectRatio,
      images: hasImages ? composerDraft.images.slice() : [],
      video: hasVideo ? {
        title: composerDraft.video.title || '校园短视频',
        duration: composerDraft.video.duration || 24,
        status: 'transcoding',
        sceneKey: composerDraft.video.sceneKey || 'stage',
        posterUri: composerDraft.video.posterUri
      } : null,
      content: content || (hasVideo ? '校园短视频分享' : '校园图文打卡'),
      aiSummary: '',
      tags: composerDraft.tags.slice(),
      likes: [],
      ratings: {},
      comments: [],
      moderationStatus: mod.status,
      dfaLevel: mod.dfaLevel,
      riskScore: mod.riskScore,
      riskReason: mod.riskReason,
      appealStatus: 'NONE',
      appealReason: '',
      appealReply: '',
      isDeleted: false,
      deletedAt: null
    };
    newPost.aiSummary = DATA.buildA4Summary(newPost);

    state.posts.unshift(newPost);
    saveState(state);
    closeDialog(els.composerDialog);
    renderAll(true);

    if (newPost.mediaType === 'video') {
      startVideoTranscode(newPost.id, Boolean(els.simulateTranscodeFailToggle.checked));
    }

    if (mod.status === 'AUTO_PASS') {
      showToast('动态发布成功！（A3 风险分 ' + mod.riskScore.toFixed(2) + ' 自动放行）', '');
    } else {
      showToast('已提交审核：' + mod.riskReason + '（可在「我的内容」查看）', 'warn');
    }
  }

  // Auth, Switcher, Profile, Password Modals
  function openLoginModal(noticeText) {
    els.loginError.hidden = true;
    els.loginAccountInput.value = '';
    els.loginPasswordInput.value = '';
    els.loginNotice.textContent = noticeText || '仅限「软工2401」班级实名账号登录（默认密码 123456）。';
    openDialog(els.loginDialog);
  }

  function openAccountSwitcherModal() {
    els.demoAccountList.innerHTML = '';
    for (var i = 0; i < state.users.length; i += 1) {
      (function (u) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'demo-account-btn' + (state.currentUserId === u.id ? ' is-current' : '');
        var img = document.createElement('img');
        img.className = 'avatar-sm';
        img.src = u.avatar;
        img.alt = u.name;
        var info = document.createElement('div');
        var suffix = u.studentNo === '20240803'
          ? '（零发帖）'
          : (u.mustChangePwd ? '（首登需改密）' : '');
        var title = document.createElement('div');
        title.style.fontWeight = '700';
        title.textContent = u.name + ' · ' + u.studentNo + suffix;
        var sub = document.createElement('div');
        sub.className = 'card-date';
        sub.textContent = u.bio;
        info.appendChild(title);
        info.appendChild(sub);
        btn.appendChild(img);
        btn.appendChild(info);

        btn.addEventListener('click', function () {
          state.currentUserId = u.id;
          saveState(state);
          closeAllDialogs(true);
          renderAll(true);
          showToast('已切换为「' + u.name + ' · ' + u.studentNo + '」', '');
          if (u.mustChangePwd) {
            openPasswordModal(true);
          }
        });
        els.demoAccountList.appendChild(btn);
      })(state.users[i]);
    }
    openDialog(els.accountSwitcherDialog);
  }

  function openUserCenterModal() {
    var user = requireAuthAndClearedPwd('请先登录班级账号');
    if (!user) return;
    els.ucAvatarImg.src = user.avatar;
    els.ucName.textContent = user.name;
    els.ucSub.textContent = '学号 ' + user.studentNo + ' · ' + user.className;
    els.ucBio.textContent = user.bio || '暂未设置个人简介';
    openDialog(els.userCenterDialog);
  }

  function openProfileModal() {
    var user = requireAuthAndClearedPwd('请先登录班级账号后再编辑资料');
    if (!user) return;
    els.profileError.hidden = true;
    els.profileSuccess.hidden = true;
    profilePendingAvatar = user.avatar;
    els.profilePreviewImg.src = profilePendingAvatar;
    els.profileNicknameInput.value = user.name;
    els.profileBioInput.value = user.bio || '';
    els.profileAvatarInput.value = '';
    renderPresetAvatars();
    openDialog(els.profileDialog);
  }

  function renderPresetAvatars() {
    els.presetAvatarGrid.innerHTML = '';
    for (var i = 0; i < DATA.PRESET_AVATARS.length; i += 1) {
      (function (av, idx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'preset-avatar-btn' + (profilePendingAvatar === av.dataUri ? ' is-selected' : '');
        btn.setAttribute('aria-label', '预设头像 ' + (idx + 1) + '：' + av.label);
        var img = document.createElement('img');
        img.src = av.dataUri;
        img.alt = av.label;
        btn.appendChild(img);
        btn.addEventListener('click', function () {
          profilePendingAvatar = av.dataUri;
          els.profilePreviewImg.src = profilePendingAvatar;
          els.profileError.hidden = true;
          renderPresetAvatars();
        });
        els.presetAvatarGrid.appendChild(btn);
      })(DATA.PRESET_AVATARS[i], i);
    }
  }

  function openPasswordModal(forced) {
    var user = getCurrentUser();
    if (!user) {
      openLoginModal('请先登录班级账号');
      return;
    }
    var isForced = Boolean(forced || user.mustChangePwd);
    els.passwordForcedBanner.hidden = !isForced;
    els.passwordCloseBtn.hidden = isForced;
    els.passwordCancelBtn.hidden = isForced;
    els.passwordError.hidden = true;
    els.passwordSuccess.hidden = true;
    els.oldPasswordInput.value = '';
    els.newPasswordInput.value = '';
    els.confirmPasswordInput.value = '';
    openDialog(els.passwordDialog);
  }

  // Appeal & Soft-Delete Modals
  function openAppealModal(postId) {
    var post = getPostById(postId);
    if (!post || post.appealStatus === 'PENDING' || post.isDeleted) return;
    activeAppealPostId = postId;
    els.appealError.hidden = true;
    els.appealReasonInput.value = '';
    els.appealContextBox.textContent = '风险分：' + Number(post.riskScore || 0).toFixed(2) + ' ｜ ' + (post.riskReason || '');
    openDialog(els.appealDialog);
  }

  function resolveAppealDemo(postId, approved) {
    var post = getPostById(postId);
    if (!post) return;
    if (approved) {
      post.appealStatus = 'APPROVED';
      post.moderationStatus = 'AUTO_PASS';
      post.appealReply = '人工复核通过：确认属于正常校园交流内容，已恢复公开展示。';
    } else {
      post.appealStatus = 'REJECTED';
      post.moderationStatus = 'REJECTED';
      post.appealReply = '人工复核驳回：仍存在违反班级圈社区规范的内容。';
    }
    saveState(state);
    renderAll(true);
    showToast(approved ? '模拟裁决完成：申诉通过，动态已恢复公开' : '模拟裁决完成：申诉已驳回', approved ? '' : 'warn');
  }

  function openDeleteConfirmModal(postId) {
    pendingDeletePostId = postId;
    openDialog(els.confirmDeleteDialog);
  }

  function closeQuickGuideMenu(dismiss) {
    if (!els.quickGuideMenuWrap || !els.quickGuideTrigger) return;
    els.quickGuideMenuWrap.classList.remove('is-open');
    if (dismiss) {
      els.quickGuideMenuWrap.classList.add('is-dismissed');
      if (document.activeElement && els.quickGuideMenuWrap.contains(document.activeElement)) {
        document.activeElement.blur();
      }
    }
    els.quickGuideTrigger.setAttribute('aria-expanded', 'false');
  }

  function runQuickGuideAction(action) {
    closeQuickGuideMenu(true);
    if (els.mobileUtilityDrawer) {
      els.mobileUtilityDrawer.hidden = true;
    }
    if (els.mobileMenuBtn) {
      els.mobileMenuBtn.classList.remove('is-open');
      els.mobileMenuBtn.setAttribute('aria-expanded', 'false');
    }

    if (action === 'search-sample') {
      activeView = 'feed';
      filters.query = '期末图书馆复习';
      els.semanticSearchInput.value = '期末图书馆复习';
      renderAll(true);
      showToast('已演示 A4 语义检索：「期末图书馆复习」', '');
    } else if (action === 'open-story') {
      activeView = 'feed';
      renderAll(false);
      if (els.storytellingStrip && els.storytellingStrip.scrollIntoView) {
        els.storytellingStrip.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
      }
    } else if (action === 'open-classmate') {
      openClassmateDrawer('u1');
    }
  }

  // Event Wiring
  function bindEvents() {
    global.addEventListener('resize', function () {
      syncFilterMount();
      updateLiquidTrack(els.mainNavGroup, '.nav-tab.is-active');
      if (activeView === 'my') {
        updateLiquidTrack(els.myStatusTabs, '.chip-btn.is-active');
      }
      if (activeView === 'feed') {
        global.requestAnimationFrame(function () {
          renderMasonry(false);
        });
      }
    });

    // Global dialog close buttons & Esc
    var closeBtns = document.querySelectorAll('[data-close-dialog]');
    for (var i = 0; i < closeBtns.length; i += 1) {
      (function (btn) {
        btn.addEventListener('click', function () {
          var id = btn.getAttribute('data-close-dialog');
          closeDialog(document.getElementById(id));
        });
      })(closeBtns[i]);
    }

    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') {
        if (els.quickGuideMenuWrap && (els.quickGuideMenuWrap.classList.contains('is-open') || els.quickGuideMenuWrap.matches(':hover, :focus-within'))) {
          closeQuickGuideMenu(true);
        }
        var dialogs = document.querySelectorAll('.modal-backdrop[role="dialog"]');
        for (var d = dialogs.length - 1; d >= 0; d -= 1) {
          if (!dialogs[d].hidden) {
            closeDialog(dialogs[d]);
            break;
          }
        }
      }
    });

    // Hover Menu & Quick Actions
    if (els.quickGuideTrigger && els.quickGuideMenuWrap) {
      els.quickGuideTrigger.addEventListener('click', function () {
        var isCurrentlyOpen = els.quickGuideMenuWrap.classList.contains('is-open');
        if (isCurrentlyOpen) {
          closeQuickGuideMenu(true);
        } else {
          els.quickGuideMenuWrap.classList.remove('is-dismissed');
          els.quickGuideMenuWrap.classList.add('is-open');
          els.quickGuideTrigger.setAttribute('aria-expanded', 'true');
        }
      });
      els.quickGuideMenuWrap.addEventListener('mouseleave', function () {
        els.quickGuideMenuWrap.classList.remove('is-dismissed');
      });
      els.quickGuideMenuWrap.addEventListener('focusout', function (e) {
        if (!els.quickGuideMenuWrap.contains(e.relatedTarget)) {
          els.quickGuideMenuWrap.classList.remove('is-open');
          els.quickGuideTrigger.setAttribute('aria-expanded', 'false');
        }
      });
      document.addEventListener('click', function (e) {
        if (els.quickGuideMenuWrap && !els.quickGuideMenuWrap.contains(e.target)) {
          closeQuickGuideMenu(false);
        }
      });
    }

    var quickActionBtns = document.querySelectorAll('[data-quick-action]');
    for (var q = 0; q < quickActionBtns.length; q += 1) {
      (function (btn) {
        btn.addEventListener('click', function () {
          runQuickGuideAction(btn.getAttribute('data-quick-action'));
        });
      })(quickActionBtns[q]);
    }

    // Mobile Hamburger-to-X
    if (els.mobileMenuBtn && els.mobileUtilityDrawer) {
      els.mobileMenuBtn.addEventListener('click', function () {
        var isOpen = els.mobileUtilityDrawer.hidden;
        els.mobileUtilityDrawer.hidden = !isOpen;
        els.mobileMenuBtn.classList.toggle('is-open', isOpen);
        els.mobileMenuBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
      });
    }

    // Marquee Pause/Play Toggle
    if (els.marqueePauseBtn && els.campusMarqueeBar) {
      els.marqueePauseBtn.addEventListener('click', function () {
        marqueePaused = !marqueePaused;
        els.campusMarqueeBar.classList.toggle('is-paused', marqueePaused);
        els.marqueePauseBtn.setAttribute('aria-pressed', marqueePaused ? 'true' : 'false');
        els.marqueePauseBtn.setAttribute('aria-label', marqueePaused ? '继续校园播报' : '暂停校园播报');
        var span = els.marqueePauseBtn.querySelector('span');
        if (span) span.textContent = marqueePaused ? '继续' : '暂停';
      });
    }

    // Horizontal Scroll Ribbon Arrows
    if (els.classmatePrevBtn && els.classmateRibbon) {
      els.classmatePrevBtn.addEventListener('click', function () {
        els.classmateRibbon.scrollBy({ left: -160, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      });
    }
    if (els.classmateNextBtn && els.classmateRibbon) {
      els.classmateNextBtn.addEventListener('click', function () {
        els.classmateRibbon.scrollBy({ left: 160, behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      });
    }

    // Nav & Header
    els.navFeedBtn.addEventListener('click', function () {
      activeView = 'feed';
      renderAll(true);
    });

    els.navMyContentBtn.addEventListener('click', function () {
      var user = requireAuthAndClearedPwd('请先登录班级账号查看「我的内容」');
      if (!user) return;
      activeView = 'my';
      renderAll(false);
    });

    els.openComposerBtn.addEventListener('click', openComposerForCreate);
    els.myEmptyPublishBtn.addEventListener('click', openComposerForCreate);
    els.switchAccountBtn.addEventListener('click', openAccountSwitcherModal);
    els.userCenterBtn.addEventListener('click', openUserCenterModal);
    els.headerLoginBtn.addEventListener('click', function () { openLoginModal(); });
    els.guestLoginBtn.addEventListener('click', function () { openLoginModal(); });

    // Semantic Search
    els.semanticSearchForm.addEventListener('submit', function (e) {
      e.preventDefault();
      filters.query = els.semanticSearchInput.value || '';
      activeView = 'feed';
      renderAll(true);
    });
    els.semanticSearchInput.addEventListener('input', function () {
      filters.query = els.semanticSearchInput.value || '';
      if (activeView === 'feed') renderAll(true);
    });

    // AI Timeout & Reset Demo
    els.globalAiTimeoutToggle.addEventListener('change', function () {
      state.aiTimeoutSimulated = els.globalAiTimeoutToggle.checked;
      saveState(state);
      renderAll(true);
      showToast(state.aiTimeoutSimulated ? '已开启「模拟 AI 超时降级」演示模式' : '已恢复正常 AI 服务模式', 'warn');
    });

    els.composerAiTimeoutToggle.addEventListener('change', function () {
      state.aiTimeoutSimulated = els.composerAiTimeoutToggle.checked;
      els.globalAiTimeoutToggle.checked = state.aiTimeoutSimulated;
      saveState(state);
    });

    els.resetDemoBtn.addEventListener('click', function () {
      state = DATA.createInitialState();
      saveState(state);
      activeView = 'feed';
      myStatusFilter = 'ALL';
      closeAllDialogs(true);
      triggerFeedShimmer();
      resetAllFilters();
      showToast('已恢复初始演示数据集（软工2401）', '');
    });

    // Mobile Filter Sheet Trigger
    els.openFilterSheetBtn.addEventListener('click', function () {
      syncFilterMount();
      els.openFilterSheetBtn.hidden = true;
      openDialog(els.mobileFilterDialog);
    });

    // Date Presets & Inputs & Reset
    var presetBtns = els.datePresetList.querySelectorAll('[data-date-preset]');
    for (var p = 0; p < presetBtns.length; p += 1) {
      (function (btn) {
        btn.addEventListener('click', function () {
          filters.datePreset = btn.getAttribute('data-date-preset');
          activeView = 'feed';
          renderAll(true);
        });
      })(presetBtns[p]);
    }

    function normalizeDateRangeOrder() {
      if (filters.startDate && filters.endDate && filters.startDate > filters.endDate) {
        var tmp = filters.startDate;
        filters.startDate = filters.endDate;
        filters.endDate = tmp;
        els.filterStartDate.value = filters.startDate;
        els.filterEndDate.value = filters.endDate;
        showToast('检测到开始日期晚于结束日期，已自动为您纠正区间顺序', 'warn');
      }
    }

    els.filterStartDate.addEventListener('change', function () {
      filters.startDate = els.filterStartDate.value || '';
      normalizeDateRangeOrder();
      activeView = 'feed';
      renderAll(true);
    });

    els.filterEndDate.addEventListener('change', function () {
      filters.endDate = els.filterEndDate.value || '';
      normalizeDateRangeOrder();
      activeView = 'feed';
      renderAll(true);
    });

    els.resetFiltersBtn.addEventListener('click', resetAllFilters);
    els.emptyResetBtn.addEventListener('click', resetAllFilters);

    // My Content Tabs
    var myTabs = els.myStatusTabs.querySelectorAll('[data-my-status]');
    for (var m = 0; m < myTabs.length; m += 1) {
      (function (tab) {
        tab.addEventListener('click', function () {
          myStatusFilter = tab.getAttribute('data-my-status');
          renderMyContent();
        });
      })(myTabs[m]);
    }

    // User Center Actions
    els.ucEditProfileBtn.addEventListener('click', function () {
      closeDialog(els.userCenterDialog);
      openProfileModal();
    });
    els.ucChangePwdBtn.addEventListener('click', function () {
      closeDialog(els.userCenterDialog);
      openPasswordModal(false);
    });
    els.ucSwitchAccountBtn.addEventListener('click', function () {
      closeDialog(els.userCenterDialog);
      openAccountSwitcherModal();
    });
    els.ucLogoutBtn.addEventListener('click', function () {
      state.currentUserId = null;
      saveState(state);
      activeView = 'feed';
      closeAllDialogs(true);
      renderAll(true);
      showToast('已退出登录，当前为访客浏览模式', 'warn');
    });

    // Login Form
    els.loginToSwitchBtn.addEventListener('click', function () {
      closeDialog(els.loginDialog);
      openAccountSwitcherModal();
    });

    els.loginForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var acc = (els.loginAccountInput.value || '').trim();
      var pw = (els.loginPasswordInput.value || '').trim();
      if (!acc || !pw) {
        els.loginError.textContent = '请输入学号和密码';
        els.loginError.hidden = false;
        return;
      }
      var matched = null;
      for (var i = 0; i < state.users.length; i += 1) {
        if (state.users[i].studentNo === acc && state.users[i].password === pw) {
          matched = state.users[i];
          break;
        }
      }
      if (!matched) {
        els.loginError.textContent = '学号或密码错误，请重试';
        els.loginError.hidden = false;
        return;
      }
      state.currentUserId = matched.id;
      saveState(state);
      closeDialog(els.loginDialog);
      renderAll(true);
      showToast('欢迎回来，' + matched.name + '（' + matched.studentNo + '）', '');
      if (matched.mustChangePwd) {
        openPasswordModal(true);
      }
    });

    // Password Form
    els.passwordForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var user = getCurrentUser();
      if (!user) return;
      els.passwordError.hidden = true;
      els.passwordSuccess.hidden = true;

      var oldPw = els.oldPasswordInput.value || '';
      var newPw = els.newPasswordInput.value || '';
      var confirmPw = els.confirmPasswordInput.value || '';

      if (oldPw !== user.password) {
        els.passwordError.textContent = '原密码不正确';
        els.passwordError.hidden = false;
        return;
      }
      if (newPw.trim().length < 6) {
        els.passwordError.textContent = '新密码长度至少 6 位';
        els.passwordError.hidden = false;
        return;
      }
      if (newPw !== confirmPw) {
        els.passwordError.textContent = '两次输入的新密码不一致';
        els.passwordError.hidden = false;
        return;
      }
      if (newPw === oldPw) {
        els.passwordError.textContent = '新密码不能与原密码相同';
        els.passwordError.hidden = false;
        return;
      }

      user.password = newPw;
      user.mustChangePwd = false;
      els.passwordCloseBtn.hidden = false;
      els.passwordCancelBtn.hidden = false;
      els.passwordForcedBanner.hidden = true;
      saveState(state);
      els.passwordSuccess.innerHTML = '';
      els.passwordSuccess.appendChild(makeCheckIcon(15));
      var okSpan = document.createElement('span');
      okSpan.textContent = '密码修改成功！下次登录请使用新密码。';
      els.passwordSuccess.appendChild(okSpan);
      els.passwordSuccess.className = 'inline-alert inline-alert-success is-check-animating';
      els.passwordSuccess.hidden = false;
      showToast('密码修改成功', '');
    });

    // Profile Form & Avatar Upload
    els.profileAvatarInput.addEventListener('change', function () {
      var file = els.profileAvatarInput.files && els.profileAvatarInput.files[0];
      if (!file) return;
      if (!isValidImageFile(file)) {
        els.profileError.textContent = '仅支持 PNG/JPG/SVG 等图片格式';
        els.profileError.hidden = false;
        els.profileAvatarInput.value = '';
        return;
      }
      els.profileError.hidden = true;
      var reader = new FileReader();
      reader.onload = function (ev) {
        if (ev.target && ev.target.result) {
          profilePendingAvatar = String(ev.target.result);
          els.profilePreviewImg.src = profilePendingAvatar;
          renderPresetAvatars();
        }
      };
      reader.readAsDataURL(file);
    });

    els.profileForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var user = getCurrentUser();
      if (!user) return;
      els.profileError.hidden = true;
      els.profileSuccess.hidden = true;

      var nick = (els.profileNicknameInput.value || '').trim();
      if (!nick) {
        els.profileError.textContent = '昵称不能为空';
        els.profileError.hidden = false;
        return;
      }

      user.name = nick;
      user.bio = (els.profileBioInput.value || '').trim();
      user.avatar = profilePendingAvatar || user.avatar;
      saveState(state);
      renderAll(true);
      els.profileSuccess.innerHTML = '';
      els.profileSuccess.appendChild(makeCheckIcon(15));
      var okSpan = document.createElement('span');
      okSpan.textContent = '个人资料已保存并同步至全站！';
      els.profileSuccess.appendChild(okSpan);
      els.profileSuccess.className = 'inline-alert inline-alert-success is-check-animating';
      els.profileSuccess.hidden = false;
      showToast('个人资料已更新', '');
    });

    // Composer Controls
    var toneBtns = els.composerDialog.querySelectorAll('[data-a1-tone]');
    for (var tb = 0; tb < toneBtns.length; tb += 1) {
      (function (btn) {
        btn.addEventListener('click', function () {
          composerDraft.tone = btn.getAttribute('data-a1-tone');
          renderComposerState();
        });
      })(toneBtns[tb]);
    }

    var modeBtns = els.composerDialog.querySelectorAll('[data-media-mode]');
    for (var mb = 0; mb < modeBtns.length; mb += 1) {
      (function (btn) {
        btn.addEventListener('click', function () {
          composerDraft.mediaMode = btn.getAttribute('data-media-mode');
          renderComposerState();
        });
      })(modeBtns[mb]);
    }

    els.a1PolishBtn.addEventListener('click', function () {
      els.composerError.hidden = true;
      els.composerNotice.hidden = true;
      var res = DATA.runA1Polish(els.composerText.value, composerDraft.tone, state.aiTimeoutSimulated);
      if (res.fallbackUsed) {
        els.composerNotice.textContent = res.message;
        els.composerNotice.hidden = false;
        els.a1ResultBox.hidden = true;
        return;
      }
      if (!res.ok) {
        els.composerError.textContent = res.message;
        els.composerError.hidden = false;
        return;
      }
      composerDraft.a1Polished = res.polished;
      els.a1ResultText.textContent = res.polished;
      els.a1ResultBox.hidden = false;
    });

    els.a1AdoptBtn.addEventListener('click', function () {
      if (composerDraft.a1Polished) {
        els.composerText.value = composerDraft.a1Polished;
      }
      els.a1ResultBox.hidden = true;
    });

    els.a1DiscardBtn.addEventListener('click', function () {
      composerDraft.a1Polished = '';
      els.a1ResultBox.hidden = true;
    });

    els.composerImageInput.addEventListener('change', function () {
      var files = els.composerImageInput.files;
      if (!files || files.length === 0) return;
      els.composerError.hidden = true;

      for (var i = 0; i < files.length; i += 1) {
        if (!isValidImageFile(files[i])) {
          els.composerError.textContent = '仅支持图片或视频格式，已拒绝非图片文件';
          els.composerError.hidden = false;
          els.composerImageInput.value = '';
          return;
        }
      }
      if (composerDraft.images.length + files.length > 9) {
        els.composerError.textContent = '最多上传 9 张图片';
        els.composerError.hidden = false;
        return;
      }
      composerDraft.video = null;
      composerDraft.mediaMode = 'image';

      Array.prototype.forEach.call(files, function (file) {
        var reader = new FileReader();
        reader.onload = function (ev) {
          if (ev.target && ev.target.result && composerDraft.images.length < 9) {
            composerDraft.images.push(String(ev.target.result));
            renderComposerState();
          }
        };
        reader.readAsDataURL(file);
      });
    });

    els.presetImageBtn.addEventListener('click', function () {
      els.composerError.hidden = true;
      if (composerDraft.images.length >= 9) {
        els.composerError.textContent = '最多上传 9 张图片';
        els.composerError.hidden = false;
        return;
      }
      composerDraft.video = null;
      composerDraft.mediaMode = 'image';
      var nextPreset = DATA.PRESET_PHOTOS[composerDraft.images.length % DATA.PRESET_PHOTOS.length];
      composerDraft.images.push(nextPreset.dataUri);
      renderComposerState();
    });

    els.composerVideoInput.addEventListener('change', function () {
      var file = els.composerVideoInput.files && els.composerVideoInput.files[0];
      if (!file) return;
      if (!isValidVideoFile(file)) {
        els.composerError.textContent = '仅支持图片或视频格式（请上传 MP4/WebM 视频）';
        els.composerError.hidden = false;
        els.composerVideoInput.value = '';
        return;
      }
      els.composerError.hidden = true;
      composerDraft.images = [];
      composerDraft.mediaMode = 'video';
      composerDraft.video = {
        title: file.name || '本地校园视频',
        duration: 24,
        sceneKey: 'stage',
        posterUri: DATA.PRESET_VIDEOS[0].posterUri
      };
      renderComposerState();
    });

    els.presetVideoBtn.addEventListener('click', function () {
      els.composerError.hidden = true;
      composerDraft.images = [];
      composerDraft.mediaMode = 'video';
      var pv = DATA.PRESET_VIDEOS[0];
      composerDraft.video = {
        title: pv.label,
        duration: pv.duration,
        sceneKey: pv.sceneKey,
        posterUri: pv.posterUri
      };
      renderComposerState();
    });

    els.a2GenerateBtn.addEventListener('click', function () {
      els.composerError.hidden = true;
      var mType = composerDraft.video ? 'video' : (composerDraft.images.length > 0 ? 'images' : 'text');
      var res = DATA.runA2Tags(els.composerText.value, mType, DATA.HOT_TAGS, state.aiTimeoutSimulated);
      if (!res.ok) {
        els.composerError.textContent = res.message;
        els.composerError.hidden = false;
        return;
      }
      composerDraft.aiCandidates = res.tags.slice(0, 5);
      composerDraft.selectedCandidateIdx = 0;
      els.a2StatusText.textContent = res.message;
      els.a2StatusText.hidden = false;
      renderComposerState();
    });

    els.a2RewriteApplyBtn.addEventListener('click', function () {
      var val = (els.a2RewriteInput.value || '').trim();
      if (!val) {
        els.composerError.textContent = '改写候选标签不能为空';
        els.composerError.hidden = false;
        return;
      }
      var norm = normalizeTag(val);
      if (composerDraft.aiCandidates.length > 0) {
        composerDraft.aiCandidates[composerDraft.selectedCandidateIdx] = norm;
        els.a2RewriteInput.value = '';
        els.composerError.hidden = true;
        renderComposerState();
      }
    });

    els.a2AdoptAllBtn.addEventListener('click', function () {
      for (var i = 0; i < composerDraft.aiCandidates.length; i += 1) {
        if (composerDraft.tags.length >= 5) break;
        addTagToDraft(composerDraft.aiCandidates[i]);
      }
    });

    els.addCustomTagBtn.addEventListener('click', function () {
      if (addTagToDraft(els.customTagInput.value)) {
        els.customTagInput.value = '';
      }
    });

    els.customTagInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (addTagToDraft(els.customTagInput.value)) {
          els.customTagInput.value = '';
        }
      }
    });

    els.a3PreviewBtn.addEventListener('click', function () {
      var res = DATA.runA3Moderation(els.composerText.value, composerDraft.tags, state.aiTimeoutSimulated);
      els.a3PreviewResult.innerHTML = '';
      if (res.status === 'AUTO_PASS') {
        els.a3PreviewResult.appendChild(makeCheckIcon(15));
      }
      var span = document.createElement('span');
      span.textContent =
        '预审结论：' + res.status + ' ｜ DFA：' + res.dfaLevel + ' ｜ 风险分：' + res.riskScore.toFixed(2) + ' ｜ ' + res.riskReason;
      els.a3PreviewResult.appendChild(span);
      els.a3PreviewResult.className = 'a3-preview-result inline-alert ' + (
        res.status === 'AUTO_PASS' ? 'inline-alert-success is-check-animating' :
          res.status === 'PENDING_REVIEW' ? 'inline-alert-warn' : 'inline-alert-error'
      );
      els.a3PreviewResult.hidden = false;
    });

    els.composerForm.addEventListener('submit', handleComposerSubmit);

    // Appeal Form
    els.appealForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var reason = (els.appealReasonInput.value || '').trim();
      if (!reason) {
        els.appealError.textContent = '请输入申诉理由';
        els.appealError.hidden = false;
        return;
      }
      if (reason.length > 300) {
        els.appealError.textContent = '申诉理由不能超过 300 字';
        els.appealError.hidden = false;
        return;
      }
      var post = getPostById(activeAppealPostId);
      if (!post || post.appealStatus === 'PENDING') return;
      post.appealStatus = 'PENDING';
      post.appealReason = reason;
      post.appealReply = '已提交班级管理员人工复核，请耐心等待。';
      saveState(state);
      closeDialog(els.appealDialog);
      renderAll(false);
      showToast('申诉已提交，当前状态：申诉中', '');
    });

    // Confirm Delete
    els.confirmDeleteBtn.addEventListener('click', function () {
      var post = getPostById(pendingDeletePostId);
      if (post) {
        post.isDeleted = true;
        post.deletedAt = formatNowFullTime();
        saveState(state);
      }
      pendingDeletePostId = null;
      closeDialog(els.confirmDeleteDialog);
      renderAll(true);
      showToast('动态已软删除（已从公开流隐藏，可在「我的内容」查看审计留痕）', 'warn');
    });
  }

  function init() {
    cacheDom();
    initIntroSequence();
    syncFilterMount();
    setupParallaxAndStorytelling();
    setupRippleAndCursorGlow();
    bindEvents();
    renderAll(true);
    var u = getCurrentUser();
    if (u && u.mustChangePwd) {
      openPasswordModal(true);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  global.CCStyle2App = {
    resetDemo: function () {
      state = DATA.createInitialState();
      saveState(state);
      renderAll(true);
    }
  };
})(window);
