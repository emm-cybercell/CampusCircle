# CampusCircle（校园圈）

面向校园与青年社区的全栈多媒体社交平台，采用 **Spring Boot 3 单体统一服务 + MySQL 8.0（Flyway 迁移）**，一套后端同时支撑 **公开 Web 社区（`/`）**、**现代 Web 管理后台（`/admin`）** 与 **原生微信小程序（`miniprogram/`）**，开箱即用、支持 Docker / Railway 一键上线。

## 系统架构

```
公网浏览器 / 手机访问 ──► /          公开 Web 版校园圈（游客浏览 + 自助注册 + 全功能互动）
管理员浏览器         ──► /admin     现代 Web 管理后台（仪表盘 + 审核 + 申诉闭环 + 用户/标签/评论/日志）
微信小程序           ──► /api/v1    统一加固 REST API（双 Token 续期 + 媒体上传 + AI 助手）
                           │
                    Spring Boot 3 (JDK 17+)
                      ├── MySQL 8.0 + Flyway 版本迁移
                      ├── 持久化媒体目录（图片自动剥离 EXIF）
                      └── OpenAI 兼容 AI 网关（无 Key 时诚实降级）
```

## 核心功能

- **公开社区前台（Web + 微信小程序）**
  - 游客免登录浏览公开动态瀑布流、话题筛选、关键词搜索、动态详情（真实图片画廊 & 原生 `<video>` 播放）与用户公开主页；
  - 开放自助注册与账号登录（强密码校验、双 Token 无感续期、强制首次改密门禁、服务端登出吊销）；
  - 多图（最多 9 张）/ 短视频（MP4/MOV，≤ 50MB）/ 纯文字动态发布、云端草稿箱、编辑、仅私密切换、软删除与恢复、审核申诉；
  - 点赞、收藏、1–5 星评分及分布统计、二级评论回复、关注与粉丝、实时互动与审核通知、1 对 1 私信聊天、深色模式；
  - 可选 OpenAI 兼容 AI 文案润色、智能标签推荐与异步语义风控（支持 Prompt Injection 隔离，无 Key 自动降级）。
- **现代 Web 管理后台（`/admin`）**
  - 仪表盘核心运营指标与 7/14/30 天多维趋势折线图；
  - 内容审核与高风险优先队列（真实图片预览与视频播放、一键通过/驳回/管理员删除）；
  - **申诉处理闭环**：专列查看原审核备注与用户申诉说明，审核结果同步更新申诉状态并下发站内通知；
  - 评论管理、标签字典管理（新增/重命名/删除）、用户管理（管理员开户、禁用并立即吊销旧 Token、一键重置临时密码并强制首次改密）、审计日志筛选。

## 仓库目录

```
.
├── backend/                     # Spring Boot 3 统一后端（含 Web 前台与 /admin 管理端静态资源）
│   ├── pom.xml
│   └── src/main/resources/
│       ├── db/migration/        # Flyway V1/V2 数据库结构与索引迁移
│       ├── static/              # 公开 Web 社区 (/) 与管理后台 (/admin)
│       └── sensitive-words.txt  # 统一三级 DFA 敏感词库
├── miniprogram/                 # 原生微信小程序源码（生产真机适配版）
├── deploy/nginx.conf            # Nginx 反向代理与安全响应头配置
├── Dockerfile                   # 多阶段生产构建镜像（非 root 运行 + 健康检查）
├── docker-compose.yml           # MySQL 8 + App + Nginx 一键编排
├── .env.example                 # 生产环境变量模板
├── .github/workflows/ci.yml     # GitHub Actions 自动编译与安全卫生检查
└── docs/                        # 课程设计与阶段审查文档
```

## 生产安全与初始化说明

- **纯净空库起步**：系统首次启动**不会导入任何演示帖子或弱密码测试学生账号**。
- **唯一管理员初始化**：首次启动仅自动创建 1 个管理员账号（默认 `ADMIN_USERNAME=admin`）：
  - 若在环境变量中设置了 `ADMIN_INIT_PASSWORD`（≥ 8 位），使用该密码初始化；
  - 若未设置，系统将自动生成 16 位强随机密码输出到服务端启动日志，并在首次登录时强制修改密码。
- **生产强校验（Fail-Fast）**：在 `SPRING_PROFILES_ACTIVE=prod` 下，未配置合法 `JWT_SECRET`（≥ 32 字节）或使用默认弱 `DB_PASSWORD` 时将拒绝启动。

## 快速部署上线

### 方式一：Docker Compose（任意云服务器 / 本地全栈）

```bash
cp .env.example .env
# 编辑 .env，务必替换 DB_PASSWORD、MYSQL_ROOT_PASSWORD、JWT_SECRET 与 ADMIN_INIT_PASSWORD
docker compose up -d --build
```

启动完成后访问：
- 公开 Web 社区：`http://你的服务器IP/`
- 管理后台：`http://你的服务器IP/admin`
- 健康检查：`http://你的服务器IP/api/health`

> 生产环境建议在 Nginx 前挂 TLS 证书（Certbot / Cloudflare / 云负载均衡）启用 HTTPS。

### 方式二：Railway 一键云托管

1. 在 Railway 新建项目，先添加一个 **MySQL** 服务；
2. 添加 GitHub 仓库服务（自动识别根目录 `Dockerfile`）；
3. 配置环境变量：`SPRING_PROFILES_ACTIVE=prod`、`DB_URL`、`DB_USERNAME`、`DB_PASSWORD`、`JWT_SECRET`、`ADMIN_INIT_PASSWORD`、`STORAGE_ROOT=/app/uploads`，并挂载持久化 Volume 至 `/app/uploads`；
4. 开启公网域名即可直接获得公开 HTTPS 站点与 `/admin` 后台。

### 方式三：本地开发启动

```bash
# 1. 确保本地 MySQL 8.0 已创建空库 campus_circle (utf8mb4)
# 2. 启动后端（自动执行 Flyway 迁移并初始化唯一管理员）
cd backend
mvn spring-boot:run
```

## 微信小程序真机发布配置

1. 用微信开发者工具导入 `miniprogram/` 目录；
2. 修改 `miniprogram/config/env.js` 中的 `BASE_URL` 为你的线上 **HTTPS** 域名；
3. 在微信公众平台「开发管理 → 开发设置 → 服务器域名」中将同一域名加入 `request`、`uploadFile`、`downloadFile` 合法域名列表，并在「用户隐私保护指引」中声明相册与相机权限用途；
4. 上传代码并提交微信审核（`project.config.json` 已开启 `urlCheck: true` 并自动剔除 `mock/` 等非生产文件）。

## 自动化测试

```bash
cd backend
mvn clean test
```
