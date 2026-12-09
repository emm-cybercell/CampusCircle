'use strict';

const assert = require('assert');

async function firstVisible(locator, maxCheck = 20) {
  const count = Math.min(await locator.count(), maxCheck);
  for (let i = 0; i < count; i += 1) {
    const item = locator.nth(i);
    try {
      if (await item.isVisible()) {
        return item;
      }
    } catch {
      // Ignore detached elements during iteration
    }
  }
  return null;
}

async function findFirstVisible(root, factories) {
  for (const fn of factories) {
    const loc = fn(root);
    if (!loc) continue;
    const hit = await firstVisible(loc);
    if (hit) return hit;
  }
  return null;
}

async function clickFirstVisible(root, factories, { useTap = false } = {}) {
  const el = await findFirstVisible(root, factories);
  if (!el) return null;
  await el.scrollIntoViewIfNeeded().catch(() => {});
  if (useTap) {
    await el.tap();
  } else {
    await el.click();
  }
  return el;
}

async function getActiveDialog(page) {
  const dialogs = page.locator('[role="dialog"], [aria-modal="true"]');
  const count = await dialogs.count();
  for (let i = count - 1; i >= 0; i -= 1) {
    const d = dialogs.nth(i);
    try {
      if (await d.isVisible()) return d;
    } catch {
      // ignore
    }
  }
  return null;
}

function getFeedCards(page) {
  return page.locator('article, [role="article"]');
}

async function getVisibleCards(page) {
  const cards = getFeedCards(page);
  const count = await cards.count();
  const visible = [];
  for (let i = 0; i < count; i += 1) {
    const c = cards.nth(i);
    if (await c.isVisible().catch(() => false)) {
      visible.push(c);
    }
  }
  return visible;
}

async function findVisibleCardByText(page, regex) {
  const cards = getFeedCards(page).filter({ hasText: regex });
  return firstVisible(cards);
}

async function getScopeText(target) {
  if (target && typeof target.goto === 'function') {
    return target.locator('body').innerText();
  }
  return target.innerText();
}

async function closeDialog(page) {
  const dialog = await getActiveDialog(page);
  if (!dialog) return false;
  const btn = await clickFirstVisible(dialog, [
    (r) => r.locator('button[aria-label="关闭"], button[aria-label="Close"]'),
    (r) => r.getByRole('button', { name: /^(关闭|Close|×|✕)$/i }),
    (r) => r.locator('button[aria-label*="关闭"], button[aria-label*="Close"]'),
    (r) => r.getByRole('button', { name: /关闭|Close|×|✕/i }),
    (r) => r.getByRole('button', { name: /^(返回|取消)$/i }),
  ]);
  if (btn) return true;
  await page.keyboard.press('Escape');
  return true;
}

async function ensureHomeFeed(page) {
  await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /^(首页|信息流|全部动态|广场|校园圈)$/i }),
    (r) => r.getByRole('tab', { name: /首页|信息流|全部动态|广场/i }),
    (r) => r.getByRole('link', { name: /首页|信息流|全部动态|广场/i }),
    (r) => r.getByRole('button', { name: /首页|信息流|全部动态/i }),
  ]);
}

async function openMobileMenuIfNeeded(page) {
  await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /菜单|导航|展开|Menu/i }),
    (r) => r.locator('button[aria-label*="菜单"], button[aria-label*="导航"]'),
  ]);
}

async function openLoginModal(page) {
  const existing = await getActiveDialog(page);
  if (
    existing &&
    (await findFirstVisible(existing, [
      (r) => r.locator('input[type="password"]'),
      (r) => r.getByPlaceholder(/学号|账号/i),
    ]))
  ) {
    return existing;
  }

  const hasLoginForm = async (scope) =>
    Boolean(
      await findFirstVisible(scope, [
        (r) => r.locator('input[type="password"]'),
        (r) => r.getByLabel(/学号|账号|用户名/i),
        (r) => r.getByPlaceholder(/学号|账号|用户名/i),
      ])
    );

  // Primary login triggers first; never let "切换账号" or "退出登录"/"注销登录" shadow "登录"
  await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /^(登录|登录账号|立即登录|去登录|Sign In|Log In)$/i }),
    (r) => r.getByRole('button', { name: /^(?!.*切换|.*退出|.*注销).*登录/i }),
  ]);
  let dlg = await getActiveDialog(page);
  if (dlg && (await hasLoginForm(dlg))) {
    return dlg;
  }
  if (!dlg && (await hasLoginForm(page))) {
    return page;
  }

  // Secondary fallback only if no credential login form opened
  await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /^(切换账号|账号)$/i }),
  ]);
  dlg = await getActiveDialog(page);
  return dlg || page;
}

async function loginWithCredentials(page, account, password) {
  const scope = await openLoginModal(page);
  const accInput = await findFirstVisible(scope, [
    (r) => r.locator('input').and(r.getByLabel(/学号|账号|用户名/i)),
    (r) => r.locator('input').and(r.getByPlaceholder(/学号|账号|用户名/i)),
    (r) => r.locator('input[type="text"]'),
  ]);
  const pwInput = await findFirstVisible(scope, [
    (r) => r.locator('input[type="password"]').and(r.getByLabel(/密码/i)),
    (r) => r.locator('input[type="password"]').and(r.getByPlaceholder(/密码/i)),
    (r) => r.locator('input[type="password"]'),
  ]);
  assert(accInput, 'Login account input not found');
  assert(pwInput, 'Login password input not found');

  await accInput.fill(account);
  await pwInput.fill(password);

  const submitBtn = await clickFirstVisible(scope, [
    (r) => r.getByRole('button', { name: /确认登录|立即登录|登录|提交/i }),
    (r) => r.locator('button[type="submit"]'),
  ]);
  assert(submitBtn, 'Login submit button not found');
}

async function findSettingsContainerCandidates(page) {
  const candidates = [];
  const primaryContainers = page.getByRole('button', {
    name: /^(个人中心|设置|账号设置|用户中心|我的资料|个人资料)$/i,
  });
  const pCount = Math.min(await primaryContainers.count(), 10);
  for (let i = 0; i < pCount; i += 1) {
    candidates.push(primaryContainers.nth(i));
  }

  const headerBtns = page.locator('header button, [role="banner"] button, nav button');
  const hCount = Math.min(await headerBtns.count(), 20);
  for (let i = 0; i < hCount; i += 1) {
    const b = headerBtns.nth(i);
    const txt = ((await b.innerText().catch(() => '')) + ' ' + ((await b.getAttribute('aria-label').catch(() => '')) || '')).trim();
    if (/切换账号|我的内容|我的动态|登录|退出|发布|搜索|重置/i.test(txt)) continue;
    if (/^(个人中心|设置|账号设置|用户中心|我的资料|个人资料)$/i.test(txt)) continue;
    if (/林知夏|陈屿|周沐|202408|头像|资料|设置|个人|用户/i.test(txt)) {
      candidates.push(b);
    }
  }
  return candidates;
}

async function openSettingsNestedModal(page, targetFactories, errorMsg) {
  let clicked = await clickFirstVisible(page, targetFactories);
  if (clicked) {
    return (await getActiveDialog(page)) || page;
  }

  const candidates = await findSettingsContainerCandidates(page);
  for (const cand of candidates) {
    if (!(await cand.isVisible().catch(() => false))) continue;
    await cand.scrollIntoViewIfNeeded().catch(() => {});
    await cand.click();
    const scope = (await getActiveDialog(page)) || page;
    clicked = await clickFirstVisible(scope, targetFactories);
    if (clicked) {
      return (await getActiveDialog(page)) || page;
    }
    const wrongDlg = await getActiveDialog(page);
    if (wrongDlg) {
      await closeDialog(page);
    }
  }

  assert(clicked, errorMsg);
  return (await getActiveDialog(page)) || page;
}

async function logout(page) {
  let btn = await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /^(退出登录|注销|退出|Log\s*Out|Sign\s*Out)$/i }),
    (r) => r.getByRole('button', { name: /退出登录|注销/i }),
  ]);
  if (!btn) {
    const candidates = await findSettingsContainerCandidates(page);
    for (const cand of candidates) {
      if (!(await cand.isVisible().catch(() => false))) continue;
      await cand.scrollIntoViewIfNeeded().catch(() => {});
      await cand.click();
      const dlg = (await getActiveDialog(page)) || page;
      btn = await clickFirstVisible(dlg, [
        (r) => r.getByRole('button', { name: /^(退出登录|注销|退出|Log\s*Out|Sign\s*Out)$/i }),
        (r) => r.getByRole('button', { name: /退出登录|注销/i }),
      ]);
      if (btn) break;
      const wrongDlg = await getActiveDialog(page);
      if (wrongDlg) await closeDialog(page);
    }
  }
  if (!btn) return false;
  const confirmDlg = await getActiveDialog(page);
  if (confirmDlg) {
    const isPostLogoutLoginModal = (await confirmDlg.locator('input[type="password"]').count()) > 0;
    if (!isPostLogoutLoginModal) {
      await clickFirstVisible(confirmDlg, [
        (r) => r.getByRole('button', { name: /^(确认退出|确定退出|确认注销|确定注销|确认|确定)$/i }),
      ]);
    }
  }
  return true;
}

async function switchDemoAccount(page, targetRegex) {
  await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /切换账号|切换同学|演示账号|账号/i }),
  ]);
  const scope = (await getActiveDialog(page)) || page;

  const select = await findFirstVisible(scope, [
    (r) => r.getByRole('combobox', { name: /账号|同学|切换/i }),
    (r) => r.locator('select'),
  ]);
  if (select) {
    const options = await select.locator('option').allTextContents();
    const idx = options.findIndex((txt) => targetRegex.test(txt));
    if (idx >= 0) {
      await select.selectOption({ index: idx });
      return true;
    }
  }

  const btn = await clickFirstVisible(scope, [
    (r) => r.getByRole('button', { name: targetRegex }),
    (r) => r.getByText(targetRegex),
  ]);
  return Boolean(btn);
}

async function openPasswordModal(page) {
  return openSettingsNestedModal(
    page,
    [(r) => r.getByRole('button', { name: /修改密码|设置密码|账号安全/i })],
    'Password change trigger not found'
  );
}

async function fillPasswordForm(scope, oldPw, newPw, confirmPw) {
  const oldInput = await findFirstVisible(scope, [
    (r) => r.locator('input[type="password"]').and(r.getByLabel(/原密码|旧密码|当前密码/i)),
    (r) => r.locator('input[type="password"]').and(r.getByPlaceholder(/原密码|旧密码|当前密码/i)),
    (r) => r.locator('input[type="password"]').nth(0),
  ]);
  const newInput = await findFirstVisible(scope, [
    (r) => r.locator('input[type="password"]').and(r.getByLabel(/^新密码|设置新密码/i)),
    (r) => r.locator('input[type="password"]').and(r.getByPlaceholder(/新密码/i)),
    (r) => r.locator('input[type="password"]').nth(1),
  ]);
  const confirmInput = await findFirstVisible(scope, [
    (r) => r.locator('input[type="password"]').and(r.getByLabel(/确认密码|再次输入/i)),
    (r) => r.locator('input[type="password"]').and(r.getByPlaceholder(/确认密码|再次输入/i)),
    (r) => r.locator('input[type="password"]').nth(2),
  ]);

  if (oldInput && oldPw !== undefined) await oldInput.fill(oldPw);
  if (newInput && newPw !== undefined) await newInput.fill(newPw);
  if (confirmInput && confirmPw !== undefined) await confirmInput.fill(confirmPw);

  const submitBtn = await clickFirstVisible(scope, [
    (r) => r.getByRole('button', { name: /保存|确认修改|确认设置|提交/i }),
  ]);
  assert(submitBtn, 'Password save button not found');
}

async function openProfileModal(page) {
  return openSettingsNestedModal(
    page,
    [(r) => r.getByRole('button', { name: /编辑资料|个人资料|资料设置/i })],
    'Profile edit trigger not found'
  );
}

async function openComposer(page) {
  const existing = await getActiveDialog(page);
  if (
    existing &&
    (await findFirstVisible(existing, [
      (r) => r.getByPlaceholder(/分享|说点什么|正文|输入内容|动态内容/i),
    ]))
  ) {
    return existing;
  }

  await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /发动态|发布动态|写动态|新建动态|发布新动态/i }),
    (r) => r.locator('button[aria-label*="发布"], button[aria-label*="发动态"]'),
    (r) => r.getByRole('button', { name: /^(发布|\+)$/i }),
  ]);

  const dlg = await getActiveDialog(page);
  if (dlg) return dlg;
  return page;
}

async function getComposerTextarea(scope) {
  return findFirstVisible(scope, [
    (r) => r.locator('textarea').and(r.getByLabel(/动态正文|正文|内容|说说/i)),
    (r) => r.locator('textarea').and(r.getByPlaceholder(/分享|说点什么|正文|输入内容|写点什么|动态/i)),
    (r) => r.locator('textarea'),
    (r) => r.locator('input[type="text"]').and(r.getByLabel(/动态正文|正文|内容|说说/i)),
  ]);
}

async function submitComposer(scope) {
  const btn = await clickFirstVisible(scope, [
    (r) => r.getByRole('button', { name: /确认发布|立即发布|发布动态|发布|提交/i }),
    (r) => r.locator('button[type="submit"]'),
  ]);
  assert(btn, 'Composer publish button not found');
  return btn;
}

async function openPostDetail(page, card) {
  const btn = await clickFirstVisible(card, [
    (r) => r.getByRole('button', { name: /详情|查看全文|查看详情|展开|评论/i }),
    (r) => r.getByRole('link', { name: /详情|查看/i }),
  ]);
  if (!btn) {
    await card.click();
  }
  const dlg = await getActiveDialog(page);
  return dlg || page;
}

async function clickLike(scope) {
  const btn = await clickFirstVisible(scope, [
    (r) => r.getByRole('button', { name: /点赞|取消点赞|赞|Like/i }),
    (r) => r.locator('button[aria-label*="赞"], [role="button"][aria-label*="赞"]'),
  ]);
  assert(btn, 'Like button not found');
  return btn;
}

async function getLikeCountAndPressed(scope) {
  const btn = await findFirstVisible(scope, [
    (r) => r.getByRole('button', { name: /点赞|取消点赞|赞|Like/i }),
    (r) => r.locator('button[aria-label*="赞"], [role="button"][aria-label*="赞"]'),
  ]);
  assert(btn, 'Like button not found for state read');
  const pressed = (await btn.getAttribute('aria-pressed')) === 'true';
  const txt = (await btn.innerText().catch(() => '')) + ' ' + ((await btn.getAttribute('aria-label')) || '');
  const m = txt.match(/(\d+)/);
  const count = m ? parseInt(m[1], 10) : 0;
  return { btn, pressed, count, rawText: txt.trim() };
}

async function ratePost(scope, stars) {
  const starRegex = new RegExp(`^${stars}\\s*(星|分|star)|${stars}\\s*星`, 'i');
  const radiogroup = await findFirstVisible(scope, [
    (r) => r.getByRole('radiogroup', { name: /评分/i }),
    (r) => r.locator('[role="radiogroup"]'),
  ]);
  if (radiogroup) {
    const clicked = await clickFirstVisible(radiogroup, [
      (r) => r.getByRole('radio', { name: starRegex }),
      (r) => r.getByRole('button', { name: starRegex }),
      (r) => r.locator(`[aria-label*="${stars}"]`),
      (r) => r.locator('button, [role="radio"]').nth(stars - 1),
    ]);
    if (clicked) return clicked;
  }

  const fallback = await clickFirstVisible(scope, [
    (r) => r.getByRole('button', { name: starRegex }),
    (r) => r.locator(`[aria-label*="${stars} 星"], [aria-label*="${stars}分"]`),
  ]);
  assert(fallback, `Rating control for ${stars} stars not found`);
  return fallback;
}

async function getRatingStats(scope) {
  const text = await getScopeText(scope);
  const avgMatch = text.match(/(?:均分|评分|平均分)?\s*[:：]?\s*(\d\.\d)\s*(?:分)?/);
  const countMatch = text.match(/(\d+)\s*人(?:评分|已评)?/);
  const myMatch = text.match(/(?:我的评分|已评)\s*[:：]?\s*(\d)\s*[星分]?/);
  return {
    avg: avgMatch ? parseFloat(avgMatch[1]) : null,
    voters: countMatch ? parseInt(countMatch[1], 10) : null,
    myScore: myMatch ? parseInt(myMatch[1], 10) : null,
    rawText: text,
  };
}

const COMPOSER_CONTROL_BTN_RE =
  /^(?:确认发布|立即发布|发布动态|发布|提交|扩写|润色|扩写\s*[/／]\s*润色|AI\s*文案|全部采纳|确认标签|采纳|使用此文案|应用|AI\s*生成标签|自动标签|智能打标|重新生成|重新生成标签|换一批|添加标签|添加|\+|取消|关闭|Close|×|✕|上传|上传图片|上传视频|预设|预设图片|预设视频|示例视频|添加视频|活泼|简约|放弃|保留原文|不用|预审|内容检测|AI\s*预审|删除|移除|改写|编辑|登录|退出|退出登录|切换账号|我的内容|个人中心|设置|重置演示数据|清空|全部清空)$/i;

async function snapshotComposerButtonCounts(scope) {
  const isPage = Boolean(scope && typeof scope.goto === 'function');
  const root = isPage ? scope.locator('body') : scope;
  const btns = root.locator('button, [role="button"]');
  const total = await btns.count();
  const counts = new Map();
  for (let i = 0; i < total; i += 1) {
    const b = btns.nth(i);
    try {
      if (!(await b.isVisible())) continue;
      if (isPage) {
        const insideCardOrHeader = await b.evaluate((el) =>
          Boolean(el.closest('article, [role="article"], header, [role="banner"], nav'))
        );
        if (insideCardOrHeader) continue;
      }
      const txt = ((await b.innerText()) || '').replace(/\s+/g, ' ').trim();
      if (!txt || COMPOSER_CONTROL_BTN_RE.test(txt)) continue;
      counts.set(txt, (counts.get(txt) || 0) + 1);
    } catch {
      // Ignore detached
    }
  }
  return counts;
}

async function countA2CandidateTags(scope, baselineCounts) {
  const explicit = scope.locator('[aria-label*="候选"], [data-ai-tag]');
  const expTotal = await explicit.count();
  let expVisible = 0;
  for (let i = 0; i < expTotal; i += 1) {
    const item = explicit.nth(i);
    try {
      if (!(await item.isVisible())) continue;
      const tagName = await item.evaluate((el) => el.tagName);
      if (tagName === 'INPUT' || tagName === 'TEXTAREA') continue;
      expVisible += 1;
    } catch {
      // Ignore detached
    }
  }
  if (expVisible > 0) {
    return expVisible;
  }

  const afterCounts = await snapshotComposerButtonCounts(scope);
  let diff = 0;
  for (const [txt, cnt] of afterCounts.entries()) {
    const prev = baselineCounts ? baselineCounts.get(txt) || 0 : 0;
    if (cnt > prev) {
      diff += cnt - prev;
    }
  }
  return diff;
}

async function submitComment(scope, text) {
  const input = await findFirstVisible(scope, [
    (r) => r.locator('input, textarea').and(r.getByPlaceholder(/写评论|发表评论|评论|回复/i)),
    (r) => r.locator('input, textarea').and(r.getByLabel(/评论|回复/i)),
  ]);
  assert(input, 'Comment input not found');
  await input.fill(text);
  const sendBtn = await clickFirstVisible(scope, [
    (r) => r.getByRole('button', { name: /发送评论|发表评论|发送|发表|提交评论/i }),
  ]);
  assert(sendBtn, 'Comment submit button not found');
}

async function addTagInComposer(scope, tagText) {
  const input = await findFirstVisible(scope, [
    (r) => r.locator('input').and(r.getByPlaceholder(/自定义标签|新标签|添加标签|输入标签/i)),
    (r) => r.locator('input').and(r.getByLabel(/自定义标签|新标签|标签/i)),
  ]);
  assert(input, 'Custom tag input not found');
  await input.fill(tagText);
  const btn = await clickFirstVisible(scope, [
    (r) => r.getByRole('button', { name: /添加标签|添加|\+/i }),
  ]);
  if (!btn) {
    await input.press('Enter');
  }
}

async function openFilterDrawerIfMobile(page) {
  await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /筛选与检索|筛选|展开筛选/i }),
  ]);
}

async function filterByTag(page, tagRegex) {
  await openFilterDrawerIfMobile(page);
  const clicked = await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: tagRegex }),
    (r) => r.getByRole('tab', { name: tagRegex }),
  ]);
  assert(clicked, `Tag filter button matching ${tagRegex} not found`);
  return clicked;
}

async function filterByDate(page, dateStr) {
  await openFilterDrawerIfMobile(page);
  const dateInput = await findFirstVisible(page, [
    (r) => r.locator('input[type="date"]').and(r.getByLabel(/日期|开始日期|筛选日期/i)),
    (r) => r.locator('input[type="date"]').first(),
  ]);
  assert(dateInput, 'Date filter input[type="date"] not found');
  await dateInput.fill(dateStr);
  await dateInput.dispatchEvent('change');
  return dateInput;
}

async function resetFilters(page) {
  const btn = await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /重置筛选|清空筛选|全部动态|重置/i }),
  ]);
  return Boolean(btn);
}

async function openMyContent(page) {
  const btn = await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /我的内容|我的动态/i }),
    (r) => r.getByRole('tab', { name: /我的内容|我的动态/i }),
    (r) => r.getByRole('link', { name: /我的内容|我的动态/i }),
    (r) => r.getByRole('button', { name: /个人中心/i }),
    (r) => r.getByRole('tab', { name: /个人中心/i }),
    (r) => r.getByRole('link', { name: /个人中心/i }),
  ]);
  assert(btn, '"我的内容" navigation entry not found');
  return btn;
}

async function toggleAiTimeout(page, enabled) {
  const scope = (await getActiveDialog(page)) || page;
  const checkbox = await findFirstVisible(scope, [
    (r) => r.getByLabel(/模拟\s*AI\s*超时|超时降级|AI\s*超时/i),
    (r) => r.getByRole('switch', { name: /超时|降级/i }),
    (r) => r.getByRole('checkbox', { name: /超时|降级/i }),
  ]);
  if (checkbox) {
    const checked = await checkbox.isChecked().catch(() => false);
    if (checked !== enabled) {
      await checkbox.click();
    }
    return true;
  }
  return false;
}

async function resetDemoData(page) {
  let btn = await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /重置演示数据|恢复初始数据|重置数据/i }),
  ]);
  if (!btn) {
    await clickFirstVisible(page, [
      (r) => r.getByRole('button', { name: /设置|菜单|更多|个人中心/i }),
    ]);
    const dlg = (await getActiveDialog(page)) || page;
    btn = await clickFirstVisible(dlg, [
      (r) => r.getByRole('button', { name: /重置演示数据|恢复初始数据|重置数据/i }),
    ]);
  }
  if (!btn) return false;
  const dlg = await getActiveDialog(page);
  if (dlg) {
    await clickFirstVisible(dlg, [
      (r) => r.getByRole('button', { name: /确认|确定|重置/i }),
    ]);
  }
  return true;
}

async function runA4SemanticSearch(page, query) {
  const input = await findFirstVisible(page, [
    (r) => r.getByRole('searchbox'),
    (r) => r.locator('input').and(r.getByPlaceholder(/自然语言|语义检索|语义搜索|搜索动态|搜索/i)),
    (r) => r.locator('input').and(r.getByLabel(/语义检索|搜索/i)),
  ]);
  assert(input, 'Semantic search input not found');
  await input.fill(query);
  const searchBtn = await clickFirstVisible(page, [
    (r) => r.getByRole('button', { name: /^(搜索|检索|AI\s*检索|语义检索)$/i }),
  ]);
  if (!searchBtn) {
    await input.press('Enter');
  }
  return input;
}

module.exports = {
  firstVisible,
  findFirstVisible,
  clickFirstVisible,
  getActiveDialog,
  getScopeText,
  getFeedCards,
  getVisibleCards,
  findVisibleCardByText,
  closeDialog,
  ensureHomeFeed,
  openMobileMenuIfNeeded,
  openLoginModal,
  loginWithCredentials,
  logout,
  switchDemoAccount,
  openPasswordModal,
  fillPasswordForm,
  openProfileModal,
  openComposer,
  getComposerTextarea,
  submitComposer,
  openPostDetail,
  clickLike,
  getLikeCountAndPressed,
  ratePost,
  getRatingStats,
  submitComment,
  addTagInComposer,
  snapshotComposerButtonCounts,
  countA2CandidateTags,
  openFilterDrawerIfMobile,
  filterByTag,
  filterByDate,
  resetFilters,
  openMyContent,
  toggleAiTimeout,
  resetDemoData,
  runA4SemanticSearch,
};
