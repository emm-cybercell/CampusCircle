# 校园圈 CampusCircle

> 软件工程课程大作业（**软工2401** 封闭熟人圈多媒体动态墙）· **Style 2 小红书风格双列图文瀑布流方案**
>
> 仓库地址：<https://github.com/emm-cybercell/CampusCircle>

---

## 项目简介

**CampusCircle（校园圈）** 面向高校班级封闭熟人圈场景，围绕「动态浏览 → 多维检索与 AI 语义找帖 → 详情互动与 1–5 星评分分离 → 图文/视频/纯文发布与 AI 辅助创作（A1 润色 / A2 智能打标 / A3 风险预审 / A4 摘要与语义检索）→ 审核申诉闭环」构建全链路体验。

当前仓库包含三端交付资产与自动化验证套件：

- **Web 端课堂演示台与独立应用（`前端演示/`）**：纯原生 HTML / CSS / JavaScript，支持 `file://` 双击离线与 `http://` 静态服务双协议运行，内置本地 Mock 引擎（`localStorage` 持久化 + 内存兜底），无需启动后端即可完整体验全业务流与网页微交互动效。
- **原生微信小程序端（`miniprogram/`）**：严格使用原生 WXML / WXSS / JS（零第三方 UI 库），保留 7 个完整页面与 6 个 `cc-*` 自定义组件，通过 `config/env.js` 中的 `USE_MOCK` 开关支持本地 Mock 演示与真实后端切换。
- **JSP + Servlet + MySQL 管理后台（`校园圈后台-JSP联调版/`）**：基于 JDK 17+ / Jakarta Servlet 6 / Tomcat 10.1 / MySQL 8 / Maven 构建，提供管理员登录（BCrypt）、数据概览、用户管理、内容审核、评论管理、标签管理、审核日志与统计分析。

---

## 目录结构

```text
CampusCircle/
├─ 前端演示/                     # 正式 Web 端课堂演示台与独立应用（零后端离线运行）
│  ├─ 双击打开课堂演示.bat       # Windows 一键打开演示台（UTF-8 启动前端演示/index.html）
│  ├─ index.html                 # 课堂汇报演示台（Tab 1 实时交互 / Tab 2 小程序 15 帧实拍 / Tab 3 架构规范）
│  ├─ shots/                     # 同步自 tests/miniprogram/screenshots/ 的 15 张实拍截图
│  └─ app/                       # 独立可全屏运行的 Style 2 Web 应用（index.html, styles.css, data.js, app.js）
├─ miniprogram/                  # 原生微信小程序工程（7 页面 + 6 个 cc-* 组件 + Mock/HTTP 解耦层）
│  ├─ app.json / app.wxss / project.config.json
│  ├─ config/env.js              # USE_MOCK / BASE_URL / 超时配置（默认 USE_MOCK: true）
│  ├─ services/                  # request.js（统一请求/错误码拦截）与 api.js（业务接口契约）
│  ├─ mock/                      # 本地种子数据与 Mock 适配器
│  ├─ pages/                     # feed, detail, publish, my-content, profile, login, classmate
│  └─ components/                # cc-feed-card, cc-filter-sheet, cc-rate-sheet, cc-ai-sheet, cc-status-pill, cc-skeleton
├─ 校园圈后台-JSP联调版/          # Web 管理后台（JDK 17+ / Tomcat 10.1 / MySQL 8 / Maven）
│  ├─ db/                        # schema.sql（建表脚本）与 seed.sql（演示数据）
│  ├─ src/                       # Servlet / DAO / Entity / AuthFilter / JSP 视图
│  ├─ screenshots/               # 后台联调实拍截图
│  ├─ campus-admin.war           # 已打包 WAR 产物
│  ├─ pom.xml
│  └─ README.md                  # 管理后台详细部署文档
├─ docs/                         # 团队设计文档、审查报告、对齐清单与项目开题汇报 PPT
├─ tests/                        # 自动化测试套件与实证报告
│  ├─ miniprogram/               # 静态合规检查、全链路功能测试、390×844 视觉与触控检查
│  ├─ e2e/                       # Playwright 双视口（桌面/手机）× 双协议（file/http）E2E 测试
│  └─ 前端.zip                   # 归档测试参考包
├─ database(1).zip               # 数据库备份归档
├─ 校园圈-W2工作汇报.pptx         # 团队 W2 阶段汇报 PPT
├─ .gitignore
└─ README.md
```

---

## 快速开始

### 1. Web 演示端（零后端离线直接运行）

- **方式 A（推荐，Windows 一键启动）**：双击 `前端演示/双击打开课堂演示.bat`，自动在默认浏览器打开课堂汇报演示台 `前端演示/index.html`（支持桌面/手机视角切换、6 步提词导览、小程序 15 帧实拍对比与一键全屏）。
- **方式 B（直接打开独立应用）**：用任意现代浏览器直接打开 `前端演示/app/index.html`（支持 `file://` 协议），或通过任意静态文件服务器（如 `npx serve 前端演示`）以 `http://` 访问。
- **内置演示账号**：支持顶栏「切换账号」一键切换林知夏（`20240801`）、陈予安（`20240802`）、周亦辰（`20240803`，零发帖演示账号）、陆景行（`20240804`，首登触发 `40302` 强制改密流程），所有变更存储于浏览器本地 `localStorage`（key: `campuscircle_v1_style2`），可通过工具栏「重置演示数据」随时恢复初始状态。

### 2. 原生微信小程序端（`miniprogram/`）

1. 打开 **微信开发者工具**，选择「导入项目」，项目目录选择本仓库下的 `miniprogram/`。
2. AppID 保持测试号 **`touristappid`**（已在 `miniprogram/project.config.json` 配置，`compileType: "miniprogram"`）。
3. **离线 Mock 模式（默认）**：`miniprogram/config/env.js` 默认设置 `USE_MOCK: true`，无需启动后台即可完整调试全部 7 个页面与 A1–A4 AI 交互。
4. **切换真实后端联调**：修改 `miniprogram/config/env.js` 中的 `USE_MOCK: false` 与 `BASE_URL`（或通过 `env.setUseMock(false, '<后端地址>')` 覆盖），即可通过 `services/request.js` 与 `services/api.js` 对接真实 HTTP 服务。

### 3. JSP 管理后台（`校园圈后台-JSP联调版/`）

详细部署与联调步骤请查阅 [`校园圈后台-JSP联调版/README.md`](校园圈后台-JSP联调版/README.md)，简要流程如下：

1. 环境要求：**JDK 17+**、**MySQL 8**、**Tomcat 10.1**（Jakarta Servlet 6）、**Maven**。
2. 创建数据库并导入 `校园圈后台-JSP联调版/db/schema.sql` 与 `seed.sql`（演示管理员账号：`admin` / `admin123`）。
3. 按需修改 `校园圈后台-JSP联调版/src/main/resources/db.properties` 中的数据库连接信息。
4. 在 `校园圈后台-JSP联调版/` 下执行 `mvn clean package` 生成 `target/campus-admin.war`（仓库根目录亦已保留可直接部署的 `campus-admin.war`）。
5. 将 WAR 包部署至 Tomcat 10.1 的 `webapps/` 目录并启动服务，访问 `http://localhost:8080/campus-admin/login`。

---

## 自动化验证

在仓库根目录执行以下命令运行本地验证套件（无需外部后端）：

### 微信小程序端测试（`tests/miniprogram/`）

```powershell
# 1. 静态合规检查（WXML / WXSS / JS / 禁用第三方框架扫描）
node tests/miniprogram/run-static-check.js

# 2. 全链路功能测试（F01–F07 核心业务流）
node tests/miniprogram/run-functional-test.js

# 3. 390×844 视觉渲染、触控热区与双列瀑布流几何校验（同步生成 15 帧截图）
node tests/miniprogram/run-visual-check.js
```

### Web 端 Playwright E2E 测试（`tests/e2e/`）

```powershell
# 用例注册表与负向探针自检
node tests/e2e/run-e2e.js --self-test

# 双视口（1440×900 & 390×844）× 双协议（file:// & http://）Style 2 全量验证
node tests/e2e/run-e2e.js --style=2 --mode=both --viewport=both
```

---

## 团队协作约定

1. 克隆仓库后建议基于 `main` 创建个人开发分支进行迭代，合并前请确保对应端的测试脚本全部通过。
2. 请勿将本地 IDE 配置（`.vscode/`、`.idea/`）、系统缓存（`Thumbs.db`、`.DS_Store`）、`node_modules/` 或 Maven 编译中间目录 `**/target/` 提交至仓库（已在 `.gitignore` 中配置过滤）。
3. 修改 `miniprogram/` 后如需更新演示台 Tab 2 截图，可重新运行 `node tests/miniprogram/run-visual-check.js` 并将 `tests/miniprogram/screenshots/*.png` 同步至 `前端演示/shots/`。
