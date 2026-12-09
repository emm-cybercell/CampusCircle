# 校园圈（CampusCircle）开发 B：小红书风格界面优化与外部参考设计说明

> **适用范围：** 微信小程序原生前端（`miniprogram/`）· 开发 B（郑涵骏）  
> **视觉路线：** 已选定方案二（Style 2 · 小红书风格图文瀑布流）  
> **设计目标：** 精美、有质感、图文并茂的同时保持克制留白与清晰信息层级，避免页面眼花缭乱、元素堆砌与操作繁琐。

---

## 一、外部参考调研来源与可借鉴亮点

在阶段 2 已核验链接与新一轮社区设计参考基础上，结合 `miniprogram/` 原生小程序场景提炼以下四类可直接落地的设计规范：

### 1.1 GitHub 开源图文与瀑布流前端参考（实测 HTTP 200）

| 参考项目 | 链接 | 提炼并应用到 `miniprogram/` 的设计要点 |
|---|---|---|
| **vue-virtual-waterfall** | https://github.com/lhlyu/vue-virtual-waterfall | 「最短列贪心分配」算法：按卡片封面纵横比（`3:4`、`4:5`、`1:1`、`4:3`、`16:9`）估算高度后分配左右列，确保双列底边参差自然不失衡（落地于 `pages/feed/index.js` 与 `pages/classmate/index.js` 的 `splitColumns`）。 |
| **vue-xiaohongshu** | https://github.com/nzhingg/vue-xiaohongshu | 发现页「搜索 + 单行标签胶囊 + 双列卡片」紧凑节奏，以及详情页顶部多图 `<swiper>` 轮播配角标页码（落地于 `pages/feed` 与 `pages/detail`）。 |
| **uniapp-vue3-xiaohongshu** | https://github.com/dianwan/uniapp-vue3-xiaohongshu | 小程序端双列留白比例（`20rpx` 页边距 + `14rpx` 列间距）与卡片圆角/轻阴影（`20rpx` 圆角 + `0 4rpx 20rpx rgba(24,24,27,0.04)`）。 |
| **react-masonry-with-css** | https://github.com/zhangrui0517/react-masonry-with-css | 纯布局零重型依赖的双列结构，直接转为小程序原生 Flex 双列容器（`.cc-masonry-grid` + `.cc-masonry-col`），零额外 runtime 开销。 |

### 1.2 UI 设计系统与 Figma / Canva 设计原则参考

| 设计体系 / 平台 | 来源与参考要点 | 本次优化落地方式 |
|---|---|---|
| **TDesign 微信小程序规范** | https://tdesign.tencent.com/miniprogram/overview | 移动端安全区适配（`env(safe-area-inset-bottom)`）、底部上滑抽屉（Bottom Sheet `28rpx` 上圆角 + 顶部抓手）、`44px / 88rpx` 主触控热区下限与阶梯字色层级。 |
| **Flowbite Masonry & Rating** | https://flowbite.com/docs/components/gallery/ <br> https://flowbite.com/docs/components/rating/ | 瀑布流封面干净展示与独立评分面板设计；将「点赞（轻量心形）」与「1–5 星评分（独立金星抽屉）」清晰分离。 |
| **Arco Design Comment** | https://arco.design/react/components/comment | 朋友圈式评论 + 二级嵌套回复缩进结构（`回复 @昵称` 靛蓝高亮与底部回复横幅提示）。 |
| **Mobbin 移动端导航范式** | https://mobbin.com | 精简 TabBar 为 3 个高频入口（`发现` / `我的` / `个人`），次级操作全部收拢至 Bottom Sheet 或独立页面，首屏零弹窗打断。 |
| **Figma Auto Layout & Canva 极简社交规范** | 变高弹性卡片流（Auto Layout 思路）+ 中性画布配单主色点缀（白/浅灰底 + 深墨字 + 单一主色激活态） | 严格限制纯文动态不强加假封面图，改为柔和三色语录卡片；控制每张卡片外层最多 3 层信息，避免色彩过载。 |

---

## 二、克制留白与交互降噪核心改进（对比初版原型）

为了让小程序真机/模拟机界面比网页版更耐看、不繁琐，本次在 `miniprogram/` 中专门落实了 6 项视觉与交互收敛规则：

1. **去噪点与卡片三层结构（`components/cc-feed-card`）**
   - **封面最多 2 个角标**：右上角仅展示多图进度（如 `1/3`）或视频时长（如 `▶ 00:42`）；左下角仅在视频转码未完成时展示状态徽章；**彻底禁用高饱和黄色「★ 新帖」浮标**。
   - **纯文动态专设编辑感语录卡**：无图片/视频时不硬凑占位图，采用低饱和玫瑰/靛蓝/薄荷浅底（`.cc-editorial-tone-0/1/2`）展示标签与 3 行以内正文，图文与纯文穿插节奏更高级。
   - **标题严格 2 行截断 + 单行安静页脚**：正文最多展示 2 行（`cc-text-clamp-2`），下方只留 1 个首标签；页脚左对齐头像昵称、右对齐 `★ 评分` 与 `♥ 点赞`，整张卡片零拥挤。
2. **渐进披露（Bottom Sheet 替代首页堆砌控件）**
   - 首页顶栏只保留「A4 语义搜索框 + 筛选按钮 + 发布按钮」3 个元素，把多标签、日期快捷项、起止日期 Picker 全部收进 `<cc-filter-sheet>`；
   - 1–5 星评分收进 `<cc-rate-sheet>`；
   - 发布页 A1 文案扩写润色、A2 自动打标签、A3 合规预检收进 `<cc-ai-sheet>`，编辑区只留大块留白正文框与 3 个轻巧触发按钮。
3. **语义色隔离（功能色各司其职）**
   - **主品牌操作 / 点赞**：玫瑰红 `#E11D48`（浅底 `#FFF1F2`）
   - **AI 能力（A1/A2/A3/A4）**：靛蓝 `#4F46E5`（浅底 `#EEF2FF`）
   - **1–5 星评分**：琥珀金 `#B45309`（浅底 `#FEF3C7`）
   - **状态药丸（`cc-status-pill`）**：`AUTO_PASS` 翡翠绿、`PENDING_REVIEW` 暖琥珀、`REJECTED` 警示红、`APPEAL_PENDING` 靛蓝、`SOFT_DELETED` 中性灰。
4. **原生触控人体工学门禁**
   - 全部核心按钮（`.cc-btn`）与底部抽屉控件均保证 **`>= 88rpx`（在 `390×844` 下实测 `>= 44px`）** 触控高度，底部固定栏统一预留 `env(safe-area-inset-bottom)` 安全区。

---

## 三、Design Tokens 与原生组件清单

- **全局样式令牌**（`miniprogram/app.wxss`）：画布 `#F6F7F9`、卡片 `#FFFFFF`、主字 `#18181B`、次字 `#52525B`、辅字 `#8A8A93`、圆角 `20rpx`（卡片）/ `16rpx`（媒体与控件）、页边距 `20rpx`、双列间距 `14rpx`。
- **6 个原生自定义组件**（零外部 UI 库，全部位于 `miniprogram/components/`）：
  1. `cc-feed-card`：瀑布流双列卡片（支持图文轮播标记、视频时长/转码角标、纯文语录卡、A4 摘要徽标、点评分流）
  2. `cc-filter-sheet`：标签多选 + 日期预设/区间 + A4 语义联动筛选抽屉
  3. `cc-rate-sheet`：1–5 星可重选评分抽屉（实时展示均分与人数）
  4. `cc-ai-sheet`：A1 扩写润色（活泼/简约）+ A2 智能打标改写 + A3 Gate1/Gate2 预检评分三合一抽屉
  5. `cc-status-pill`：动态审核/申诉/软删除统一状态药丸
  6. `cc-skeleton`：按封面纵横比对齐的微光骨架屏
