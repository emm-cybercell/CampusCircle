# 校园圈（CampusCircle）开发 B（郑涵骏）W2–W6 行动规划与团队对齐清单

> **角色定位：** 开发 B · 微信小程序原生前端（WXML / WXSS / 原生 JS，零第三方 UI 库）  
> **当前时间节点：** 第 2 周（W2：11/30–12/06），已完成选型（Style 2 图文瀑布流）并建成可离线 Mock 跑通的 `miniprogram/` 原生工程  
> **交付范围：** 小程序代码、页面截图、交互说明及前后端联调字段对齐

---

## 一、开发 B 自身进度现状与 W2–W6 行动规划

### 1.1 当前已落地资产（W2 超前完成核心工程）

- **原生工程目录**：`miniprogram/`（测试号配置 `project.config.json`、`app.json`、`app.js`、`app.wxss`）
- **7 个完整原生页面**：
  - `pages/feed/index`：双列图文瀑布流发现页 + A4 自然语言检索 + 标签/日期组合筛选 + 点赞/1–5 星评分
  - `pages/detail/index`：多图轮播 / 视频转码播放详情 + A4 摘要折叠 + 评分 + 一/二级评论回复 + DFA 拦截提示
  - `pages/publish/index`：图文（最多 9 图）/短视频/纯文本发布 + 编辑重审 + A1 扩写润色 / A2 智能打标 / A3 合规预检
  - `pages/my-content/index`：个人动态状态筛选 + 编辑/软删除 + 申诉理由提交与状态闭环
  - `pages/profile/index`：个人资料编辑、头像上传/预设切换、主动改密、Mock 演示账号切换与 AI 超时开关
  - `pages/login/index`：学号密码登录 + 首次登录强制改密拦截（`40302`）
  - `pages/classmate/index`：同班同学圈层主页（展示获评统计与该同学公开动态双列瀑布流）
- **请求解耦与自动化验证**：`config/env.js` + `services/request.js` + `services/api.js` 已实现 Mock 与真实 HTTP 一键切换；`tests/miniprogram/` 已通过静态语法检查 **9/9**、`390×844` 视觉验收 **15/15**、核心业务全链路测试 **7/7**，并生成 15 张页面/弹层实拍截图。

### 1.2 W2 – W6 周粒度行动计划（对齐 M2–M4 卡点）

| 周期 | 核心目标 | 开发 B 具体动作 | 需配合的组员 | 对应交付 / 里程碑 |
|---|---|---|---|---|
| **W2 末<br>(12/04–12/06)** | 真机导入验证与接口字段确认 | 1. 用微信开发者工具打开 `miniprogram/`（选「测试号」），完成真机预览与相册选图/视频实测；<br>2. 与开发 A 对齐本文第二节的 19 个接口路径与字段命名，锁定 DTO 格式。 | 开发 A（苏亮） | 微信开发者工具无报错真机预览 |
| **W3<br>(12/07–12/13)** | **M2 主链路可演示** | 1. 将 `config/env.js` 切换至开发 A 测试环境 `BASE_URL`；<br>2. 联调 `login` → `getPosts` → `getPostDetail` → `createPost` → `like/rate/comment` 主链路；<br>3. 如接口返回字段有细微差异，仅在 `services/api.js` 适配层映射，不改页面逻辑。 | 开发 A（苏亮）<br>文档 B（禤志安） | **M2 卡点（12/13）**：真实前后端主链路现场可演示 |
| **W4<br>(12/14–12/20)** | AI 联调与申诉闭环验证 | 1. 联调 `/ai/polish`（A1）、`/ai/tags`（A2）及短超时降级；<br>2. 联调 `uploadMedia` 视频异步转码态轮询/刷新；<br>3. 与开发 C 跨端验证：`REJECTED` / `PENDING_REVIEW` → `appealPost` → 后台审核通过/驳回后小程序刷新状态。 | 开发 A（苏亮）<br>开发 C（谭焱光） | 全功能接口真实联调通过 |
| **W5<br>(12/21–12/27)** | **M3 功能完整 + 测试 V1** | 1. 配合文档 B 执行黑盒回归（弱网超时、40102 Token 失效重登、42201 敏感词提示、软删除隔离）；<br>2. 补充真机高清页面截图，整理开发 B《交互说明》。 | 文档 B（禤志安）<br>文档 A（李远正） | **M3 卡点（12/27）**：缺陷清零、页面截图与交互说明定稿 |
| **W6<br>(12/28–1/4)** | **M4 答辩交付** | 1. 冻结演示环境与兜底 Mock 演示账号；<br>2. 配合文档 A 嵌入终版小程序截图与录屏，完成答辩现场演示彩排。 | 全员 | **M4 卡点（1/4）**：答辩交付 |

---

## 二、前端视角的团队接口与状态对齐清单

开发 B 已在 `miniprogram/services/api.js`、`miniprogram/services/request.js` 与 `miniprogram/config/env.js` 中封装好全部调用契约。联调时**只需开发 A 按以下口径提供接口（或告知差异由 `api.js` 映射）**：

### 2.1 一键切换真实后端位置

修改 `miniprogram/config/env.js` 中的 `DEFAULTS`（或在调试时写入本地缓存 `cc_env_override`）：
- `USE_MOCK: false`（当前默认 `true` 使用本地 Mock）
- `BASE_URL: 'https://<开发A后端域名或局域网调试地址>'`
- 请求层 `services/request.js` 会自动注入 `Authorization: Bearer <accessToken>`，统一解包 `{ code: 0, message, data }`，并在 `40101` 时自动触发 `/api/v1/auth/refresh` 刷新令牌、在 `40102` 时清空会话跳转登录页、在 `40302` 时引导至首次改密模式。

### 2.2 前端依赖的 19 个接口与关键字段清单

| 分类 | 方法与路径 | 前端传入关键字段 | 前端期望返回关键字段 |
|---|---|---|---|
| **登录鉴权** | `POST /api/v1/auth/login` | `{ studentNo, password }` | `{ accessToken, refreshToken, mustChangePwd, user }` |
| **刷新令牌** | `POST /api/v1/auth/refresh` | `{ refreshToken }` | `{ accessToken, refreshToken }` |
| **修改密码** | `PUT /api/v1/auth/password` | `{ oldPassword, newPassword, confirmPassword }` | `{ accessToken, refreshToken, user }` |
| **更新资料** | `PUT /api/v1/users/me` | `{ nickname, bio, avatarUrl? }` | 更新后的 `user` 对象 |
| **上传头像** | `POST /api/v1/users/me/avatar` | multipart `file` | `{ avatarUrl, user }` |
| **上传媒体** | `POST /api/v1/media/upload` | multipart `file`, `kind` (`IMAGE`\|`VIDEO`), `durationSec` | `{ mediaId, kind, url, thumbUrl, transcodeStatus, durationSec, aspectRatio }` |
| **A1 文案润色** | `POST /api/v1/ai/polish` | `{ draft, tone }`（`lively`\|`minimal`），超时 `8s` | `{ polished, fallbackUsed, tone, message }` |
| **A2 智能打标** | `POST /api/v1/ai/tags` | `{ content, mediaDesc }`，超时 `6s` | `{ tags: string[], fallback, source, message }` |
| **发布动态** | `POST /api/v1/posts` | `{ content, tags, mediaIds, aspectRatio? }` | `{ postId, moderationStatus, dfaLevel, riskScore, transcodeStatus, post }` |
| **信息流检索** | `GET /api/v1/posts` | `page, size, tags, datePreset, dateFrom, dateTo, q, authorId` | `{ list, total, page, size, hasMore, searchMode }` |
| **动态详情** | `GET /api/v1/posts/{id}` | 路径参数 `id` | 完整详情 DTO（含 `images`、`video`、`aiSummary`、`comments`、`myScore`） |
| **我的动态** | `GET /api/v1/posts/mine` | `status`（`ALL`\|`AUTO_PASS`\|`PENDING_REVIEW`\|`REJECTED`\|`APPEAL_PENDING`\|`DELETED`） | `{ list, total, page, size, hasMore }` |
| **编辑动态** | `PUT /api/v1/posts/{id}` | `{ content, tags, mediaIds }` | 更新后的 `post`（后端重新置为待预审态） |
| **软删除** | `DELETE /api/v1/posts/{id}` | 路径参数 `id` | `{ ok: true }` |
| **点赞/取消** | `PUT` & `DELETE /api/v1/posts/{id}/like` | 路径参数 `id` | `{ likeCount, isLiked }` |
| **1–5 星评分** | `PUT /api/v1/posts/{id}/rating` | `{ score }`（1–5 整数） | `{ avgRating, ratingCount, myScore }` |
| **发表/回复评论** | `POST /api/v1/posts/{id}/comments` | `{ content, parentId?, replyToUserId? }` | `{ comment, commentCount }` |
| **发起申诉** | `POST /api/v1/posts/{id}/appeal` | `{ reason }`（10–300 字） | `{ appealStatus: 'PENDING', appealedAt, appealCount }` |

### 2.3 业务状态码与开发 C 状态枚举对齐

- **业务错误码**：`0` 成功；`40101` Token 过期（前端自动静默刷新）；`40102` 密码已改/账号状态变更（强制跳登录）；`40302` 首次登录强制改密（锁定在改密表单）；`42201` 敏感词拦截（保留草稿并高亮错误提示）。
- **与开发 C（Web 后台）状态流转枚举**：
  - 审核状态：`PENDING_MOD`（AI 预审中）→ `AUTO_PASS`（已发布）/ `PENDING_REVIEW`（待人工复核）/ `REJECTED`（未通过）
  - 申诉状态：`NONE` → `PENDING`（申诉复核中）→ `APPROVED`（恢复为 `AUTO_PASS`）/ `REJECTED`（驳回）
  - 视频转码：`PROCESSING`（转码中）→ `READY`（可播放）/ `FAILED`（失败可重试）

---

## 三、微信开发者工具导入指南 & 今晚阶段性汇报演示脚本

### 3.1 导入微信开发者工具（2 步即可跑）

1. 打开微信开发者工具 → 选择「导入项目」→ **项目目录**直接选择：`d:\emm\学习资料\大三上\软件工程\大作业\miniprogram`（注意不是外层大作业根目录，`project.config.json` 已内置在 `miniprogram/` 内）。
2. **AppID** 点击「测试号」（或留空使用测试号）；由于当前处于本地 Mock 独立运行阶段，无需配置合法域名校验即可直接点击编译运行全部 7 个页面与交互。

### 3.2 今晚阶段性汇报 2 分钟演示与讲解顺序

> **配套现成高清截图**：`tests/e2e/screenshots/` 下已准备 **15 张** `390×844` 移动端实拍截图（覆盖 `pages-feed-index.png`、`pages-feed-index--showFilterSheet.png`、`pages-detail-index.png`、`pages-publish-index.png`、`pages-publish-index--showAiSheet.png`、`pages-my-content-index.png`、`pages-my-content-index--showAppealSheet.png`、`pages-profile-index.png`、`pages-login-index.png`、`pages-classmate-index.png` 等），可直接插入今晚汇报 PPT。

1. **展示选型与工程结构（20 秒）**：说明本周已锁定**小红书风格双列图文瀑布流**，参考 GitHub 开源瀑布流与 TDesign/Figma 规范完成去噪与留白优化，并已落地**纯原生微信小程序工程（`miniprogram/`，7 个页面 + 6 个原生组件，零第三方 UI 库，Mock 与真实 HTTP 层已解耦）**。
2. **演示发现页与检索评分（40 秒）**：打开发现页（`pages/feed`）展示双列图文/视频/纯文语录卡片 → 输入「期末图书馆复习」展示 **A4 自然语言语义搜索** + 筛选抽屉 → 点击头像进 **同班同学主页（`pages/classmate`）** → 点进详情（`pages/detail`）演示多图轮播、**1–5 星评分实时算均分**与二级回复。
3. **演示发布与 AI 亮点（40 秒）**：进入发布页（`pages/publish`）演示 **A1 一句话扩写润色**、**A2 自动打标与改写**、**A3 预检评分** 及视频转码状态 → 进入「我的内容（`pages/my-content`）」演示审核状态与**申诉闭环**；同时在「个人中心（`pages/profile`）」可随时开启「模拟 AI 超时降级」展示容错能力。
4. **汇报下周衔接（20 秒）**：展示本文第二节的 19 个接口字段清单，说明待开发 A 接口部署后，只需修改 `config/env.js` 一行开关即可无缝切换真实联调，不影响前端既有代码结构。
