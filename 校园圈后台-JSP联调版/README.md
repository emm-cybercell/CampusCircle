# 校园圈 Web 管理后台（JSP + Servlet + MySQL）

> 软件工程课程项目 · 校园圈 CampusCircle
> W2 联调版：管理端已经从静态原型切换到**真实 MySQL**
> 分工：开发 C · 谭焱光（管理端）

## 一、这一版做了什么

| 模块 | 能力 |
| --- | --- |
| 登录 | 数据库校验 + BCrypt + Session + Filter 拦截 |
| 数据概览 | 用户/动态/待审/评论统计，近 7 天发布柱状图，待审列表，最近审核记录 |
| 用户管理 | 分页、昵称/登录名搜索、状态筛选、禁用/启用（写审计日志） |
| 内容管理 | 全部/待审/已发布/已驳回、按 AI 风险分排序、搜索、通过/驳回（写审计日志） |
| 内容详情 | 正文、标签、媒体占位、AI 风险分、评论、审核记录 |
| 评论管理 | 分页、搜索、状态筛选、隐藏/恢复（写审计日志） |
| 标签管理 | 列表、使用数统计、新增、删除（有关联动态时禁止删除） |
| 审核日志 | 所有审核动作，含操作人、前后状态、原因 |
| 统计分析 | 用户/动态/评论/待审统计，7 天发布量，状态分布，标签 Top 8 |

## 二、技术栈

- JDK 17+（本地用 24 验证）
- Jakarta Servlet 6 + JSP + JSTL（Tomcat 10.1，注意不是 `javax`）
- JDBC（`PreparedStatement`）+ MySQL 8
- BCrypt（`at.favre.lib:bcrypt`）
- Maven 打 WAR，无前端构建工具

## 三、目录

```
campus-admin-jsp/
├─ db/
│  ├─ schema.sql          你们的 9 张表（A 提供）
│  └─ seed.sql            本地演示数据（含 admin / admin123）
├─ src/main/java/com/campus/
│  ├─ dao/                UserDao / PostDao / CommentDao / TagDao / AuditDao
│  ├─ entity/             User / Post / Comment / Tag / AuditLog / Media
│  ├─ filter/AuthFilter   未登录拦截
│  ├─ servlet/            Login / Dashboard / User / Post / Comment / Tag / Audit / Stats
│  └─ util/               DBUtil / Page
├─ src/main/resources/db.properties
├─ src/main/webapp/
│  ├─ WEB-INF/views/      JSP 页面（header/footer 用 include）
│  ├─ css/style.css
│  └─ index.jsp
└─ pom.xml
```

## 四、本地运行（5 步）

### 1. 建库和表

```bash
mysql -uroot -p -e "CREATE DATABASE campus_circle DEFAULT CHARACTER SET utf8mb4"
mysql -uroot -p campus_circle < db/schema.sql
mysql -uroot -p campus_circle < db/seed.sql
```

`seed.sql` 会清空数据并插入演示数据，管理员账号：

- 账号：`admin`
- 密码：`admin123`

> 只用于本地演示，不要在生产库执行 seed。

### 2. 改数据库配置

编辑 `src/main/resources/db.properties`：

```properties
db.url=jdbc:mysql://127.0.0.1:3306/campus_circle?useUnicode=true&characterEncoding=utf8&serverTimezone=Asia/Shanghai&useSSL=false&allowPublicKeyRetrieval=true
db.username=你的账号
db.password=你的密码
```

本工程默认写的是 `3306 / root / 空密码`（按 A 的环境改）；我在本地验证时用的是独立实例 `3307`，只改配置、不改代码。

### 3. 打包

```bash
mvn clean package
# 产物：target/campus-admin.war
```

### 4. 部署到 Tomcat 10.1

```bash
cp target/campus-admin.war $CATALINA_HOME/webapps/
$CATALINA_HOME/bin/startup.sh    # Windows 用 startup.bat
```

访问：`http://localhost:8080/campus-admin/login`

### 5. 登录

`admin / admin123`（如果 A 的库里已有管理员，用他们的账号密码；密码必须是 BCrypt 哈希）。

## 五、实现要点（答辩用）

1. **登录**：`LoginServlet` 查 `sys_user`，`BCrypt.verifyer()` 校验哈希，成功后 `session.setAttribute("admin", user)`。
2. **拦截**：`AuthFilter` 拦截 `/*`，放行 `/login`、`/css`、`/js`、`/media`；未登录跳登录页。
3. **列表**：DAO 用 `WHERE` + `LIMIT` 分页，先查 `COUNT(*)` 再查当前页，JSP 用 `<c:forEach>` 渲染。
4. **审核**：`PostDao.audit()` 在一个事务里 `SELECT ... FOR UPDATE` → `UPDATE post` → `INSERT audit_log`，失败回滚。
5. **安全**：全部 `PreparedStatement`；JSP 输出用 `<c:out>` 转义；密码 BCrypt；Session Cookie `HttpOnly`。
6. **软删除**：查询统一带 `deleted_at IS NULL`，符合 schema 约定。

## 六、已验证

- `mvn clean package` 通过；
- Tomcat 10.1 部署成功；
- 登录（错误密码提示 / 正确登录）、分页、搜索、筛选、审核通过、驳回（原因落库）、禁用用户、隐藏评论、新增/删除标签、统计页全部走通；
- `audit_log` 中能查到 `APPROVE`、`REJECT`、`DISABLE_USER`、`HIDE_COMMENT` 记录；
- 页面无 JS 报错，9 张截图见 `screenshots/`。

## 七、已知限制（W3 继续）

- 媒体是占位块，等小程序端上传后按 URL 预览；
- 没有 CSRF Token，正式环境建议加；
- 只有管理员一种角色，未做审核员/只读角色；
- 统计只做近 7 天，时间范围筛选可后补；
- 标签只支持新增/删除，重命名可后补。

## 八、截图

| 概览 | 内容审核 |
| --- | --- |
| ![dashboard](screenshots/02-dashboard.png) | ![posts](screenshots/04-posts.png) |

| 内容详情 | 统计 |
| --- | --- |
| ![detail](screenshots/05-post-detail.png) | ![stats](screenshots/09-stats.png) |
