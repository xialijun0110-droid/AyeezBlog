# XIA · 个人博客与开发者工具

[访问首页](https://blog-production-c8cbd520.up.railway.app/) · [浏览作品](https://blog-production-c8cbd520.up.railway.app/projects) · [技术栈](#技术栈) · [登录与安全](#登录与安全) · [本地运行](#本地运行) · [Apache 2.0](LICENSE)

`Vue 3` `TypeScript` `Vite 8` `Java 21` `Spring Boot 4` `Spring Security` `MyBatis` `MySQL`

XIA 将[技术博客](https://blog-production-c8cbd520.up.railway.app/archive)、个人作品集和四个在线工具放在同一个站点。你可以制作简历、整理 AI 技能、回放程序故障，或在网页截图上标注修改意见。登录后，可以跨设备继续编辑简历和查看实验进度。

前台和管理后台共用一套账号，支持 **GitHub 登录（OAuth 2.0）**、账号密码和通行密钥（WebAuthn）。管理员即使用 GitHub 登录，也需要完成站内的 **双因子验证（2FA）**。

[![XIA 首页，展示个人介绍和精选作品](docs/screenshots/home.jpg)](https://blog-production-c8cbd520.up.railway.app/)

## 在线工具

| [在线简历制作](https://blog-production-c8cbd520.up.railway.app/tools/resume) | [AI Skill 知识库](https://blog-production-c8cbd520.up.railway.app/tools/ai-skills) |
| --- | --- |
| [![按岗位和风格筛选简历模板](docs/screenshots/templates.jpg)](docs/screenshots/templates.jpg) | [![在技能广场按任务搜索和收藏技能](docs/screenshots/skills.jpg)](docs/screenshots/skills.jpg) |
| 从模板开始，或导入 PDF、DOCX、Markdown 和 TXT。用表单或 Markdown 编辑，实时预览 A4 排版，投递前检查并导出 PDF。 | 按任务搜索技能，查看输入和输出示例。可以导入已有的 `SKILL.md`，改写步骤后保存或导出。 |
| **[程序员故障实验室](https://blog-production-c8cbd520.up.railway.app/tools/fault-lab)** | **[SitePing 网页标注](https://blog-production-c8cbd520.up.railway.app/tools/siteping)** |
| [![实验大厅中的 Vue、Java 和 Redis 故障案例](docs/screenshots/lab.jpg)](docs/screenshots/lab.jpg) | [![SitePing 演示模式中的页面选区和修改意见](docs/screenshots/siteping.jpg)](docs/screenshots/siteping.jpg) |
| 在模拟环境里复现 Vue 搜索结果错乱、Java 连接池耗尽和 Redis 缓存击穿。根据日志判断原因，选择修复方案，再回放请求验证结果。 | 在示例页面或导入的截图上点选、框选，给每个位置写下修改意见。可以导出带编号的标注图，或复制整理好的任务说明。 |

## 博客与管理后台

- **阅读与检索** · 通过归档、技术专栏和站内搜索查找文章。阅读页支持目录定位、代码高亮和数学公式。站点支持中英文切换、明暗主题和移动端布局。
- **内容管理** · 在后台编辑和预览 Markdown，管理文章、分类、标签、作品、相册与说说。控制台可按日期查看访问量和访客趋势。
- **简历模板** · 管理员可以编辑模板、调整顺序或上下架。后台预览和前台编辑器共用排版组件，修改模板时可以直接检查页面效果。

## 技术栈

| 模块 | 主要技术 | 在项目中的用途 |
| --- | --- | --- |
| [博客前台](AyeezBlog-Frontend/) | Vue 3、JavaScript / TypeScript、Vite 8、Vue Router、Axios | 按路由加载页面，获取文章、作品和用户数据 |
| [文章阅读](AyeezBlog-Frontend/src/utils/postRenderer.js) | markdown-it、DOMPurify、highlight.js、KaTeX | 渲染 Markdown、过滤 HTML、实现代码高亮和数学公式排版 |
| [管理后台](AyeezBlog-AdminPanel/) | Element Plus、ECharts、Vue Draggable | 管理表单和列表、绘制访问趋势、拖动排序 |
| [统一认证](AyeezBlog-Backend/blog-auth/) | Spring Security、OAuth 2.0、OpenID Connect、BCrypt | 接入 GitHub 登录，校验密码，管理应用授权和服务端会话 |
| [登录组件](AyeezBlog-AuthUI/) | WebAuthn、TOTP、二维码 | 前后台共用通行密钥登录、验证器绑定和动态码验证流程 |
| [业务服务](AyeezBlog-Backend/blog-server/) | Java 21、Spring Boot 4.2.1、Spring MVC、Maven | 提供博客、会员、简历和管理端 API |
| [消息通知](AyeezBlog-Frontend/src/center/member.js) | Server-Sent Events（SSE）、EventSource | 收件箱内容变更时，[服务端](AyeezBlog-Backend/blog-server/src/main/java/cn/ayeez/blogserver/identity/MessageStream.java)通知前台刷新 |
| [数据存储](db/) | MySQL、MyBatis、PageHelper、Spring JDBC | 文章分页查询、简历保存、工具状态同步和登录审计 |
| [AI 与媒体服务](AyeezBlog-Backend/blog-server/src/main/java/cn/ayeez/blogserver/service/)（可选） | Spring AI、DeepSeek、火山引擎即梦、七牛云 Kodo | 按配置启用文章摘要、封面生成和图片存储 |
| [构建与部署](deploy/) | Docker、Nginx、Railway、Docker Compose | 构建前后台静态资源，反向代理 API。支持 Railway 部署和 Compose 自托管 |

### 在线工具的实现

- **[简历编辑器](AyeezBlog-Frontend/src/resume/)** 使用 PDF.js 提取 PDF 文本，用 fflate 解包 DOCX。前台和后台共用 A4 分页逻辑，通过浏览器打印功能导出 PDF。
- **[AI Skill 知识库](AyeezBlog-Frontend/src/tools/skills/)** 支持按任务检索、预览和编辑 `SKILL.md`。游客可以在浏览器保存记录，登录后可将收藏和自建技能同步到账号。
- **[故障实验室](AyeezBlog-Frontend/src/tools/lab/engine.js)** 用 JavaScript 模拟请求时序。正常、故障和修复三次回放使用同一组请求，方便对照日志和指标。体验 Redis 缓存击穿无需部署 Redis。
- **[SitePing](AyeezBlog-Frontend/src/tools/siteping/)** 通过浏览器屏幕捕获 API 获取用户选定的标签页画面，或直接读取导入的截图。Canvas 按原图坐标绘制选区和编号，生成可分享的标注图。

## 登录与安全

以下流程适用于启用统一认证的站点。首次使用的管理员需先用账号密码登录，扫描二维码绑定验证器，并离线保存一次性恢复码。

### 第一步 · 验证账号身份

| 登录方式 | 实现方式 |
| --- | --- |
| GitHub 登录 | Spring Security 通过 OAuth 2.0 授权码流程和 PKCE 完成授权，按 GitHub 用户 ID 查找已绑定的站内账号。 |
| 账号密码 | 服务端校验图形验证码，并使用 BCrypt 核对密码哈希。 |
| 通行密钥（Passkey） | 浏览器通过 WebAuthn 调用设备验证，后端使用 Yubico WebAuthn 库校验签名。 |

**如何绑定 GitHub** · 用原账号登录后，在 5 分钟内进入「登录与安全 → 登录方式」，点击 GitHub 旁的「绑定账号」并完成授权。绑定后沿用原账号的角色和权限。

### 第二步 · 管理员双因子验证

管理员和已开启双因子验证的用户完成第一步后，后端只签发有效期为 5 分钟的临时凭据。以管理员使用 GitHub 登录为例，授权完成后会进入 XIA 的动态码页面。

1. 打开绑定的验证器，输入 XIA 对应的 6 位动态码（TOTP），每 30 秒刷新一次。无法使用验证器时，可改用一次性恢复码。
2. 校验通过后，后端创建正式会话，通过 HttpOnly Cookie 识别后续请求。访问后台时，服务端还会检查管理员角色。
3. 登录后可在「登录与安全」查看登录设备和安全记录，确认本次登录使用了「GitHub + 验证器」。

相关实现见 [GitHub 授权与绑定](AyeezBlog-Backend/blog-auth/src/main/java/cn/ayeez/blogserver/identity/Providers.java)、[通行密钥](AyeezBlog-Backend/blog-server/src/main/java/cn/ayeez/blogserver/identity/Passkeys.java)、[动态码与恢复码](AyeezBlog-Backend/blog-auth/src/main/java/cn/ayeez/blogserver/identity/Factors.java)和[登录会话](AyeezBlog-Backend/blog-auth/src/main/java/cn/ayeez/blogserver/identity/Sessions.java)。

## 本地运行

准备 JDK 21、Maven、Node.js 22.12+ 和 MySQL。以下命令使用 Bash 或 zsh。前台与管理端分别启动，通过 Vite 将 `/api` 请求转给同一个后端。

### 1. 获取代码并初始化空库

```bash
git clone https://github.com/xialijun0110-droid/AyeezBlog.git
cd AyeezBlog
mysql -u root -p < db/schema.sql
```

[初始化脚本](db/schema.sql) 会创建并使用 `ayeezblog` 数据库，包含认证、会员和简历等表。仅在全新的本地数据库上执行一次。已有数据库请先备份并核对版本，新库无需再执行 [历史迁移](db/migrations/)。

### 2. 配置并启动后端

在仓库根目录执行以下命令。已有本地配置时跳过复制步骤。

```bash
cd AyeezBlog-Backend
cp -n blog-server/src/main/resources/application-local.example.yml blog-server/application-local.yml
```

编辑 `blog-server/application-local.yml`，填写本机的 `hm.db.host`、`hm.db.port`、`hm.db.username` 和 `hm.db.password`。为 `hm.jwt.secret-key` 设置至少 32 字节的随机密钥，可用 `openssl rand -hex 32` 生成。请勿将本地配置或真实密钥提交到仓库。

继续在 `AyeezBlog-Backend` 目录执行以下命令。

```bash
mvn -B -ntp verify
cd blog-server
export SERVER_PORT=18091
export HM_ADMIN_ORIGIN=http://localhost:45174
java -jar target/blog-server-0.0.1-SNAPSHOT.jar
```

后端默认端口是 `8080`。这里指定 `18091` 与两个 Vite 代理的默认目标一致。如果保留后端默认端口，在启动两个前端时分别设置 `BLOG_BACKEND=http://127.0.0.1:8080`。

### 3. 打开前台和管理端

新开两个终端，分别从仓库根目录启动。

**前台** · [http://localhost:45173/](http://localhost:45173/)

```bash
cd AyeezBlog-Frontend
npm ci
npm run dev
```

**管理端** · [http://localhost:45174/admin/](http://localhost:45174/admin/)

```bash
cd AyeezBlog-AdminPanel
npm ci
npm run dev
```

<details>
<summary>创建首个本地管理员</summary>

新库没有预置管理员。运行 `htpasswd -nBC 12 admin`，按提示设置密码。将输出中 `admin:` 后面的完整 BCrypt 哈希替换到下面的占位符中，在刚初始化的本地库执行一次。

```sql
INSERT INTO ayeezblog.`user` (username, password, role, status)
VALUES ('admin', '<替换为 BCrypt 哈希>', 1, 1);
```

</details>

<details>
<summary>启用统一认证与 GitHub 登录</summary>

本地默认关闭统一认证。需要会员账号、云端简历或第三方登录时，按[配置示例](AyeezBlog-Backend/blog-server/src/main/resources/application-local.example.yml)设置后端环境变量。

- 设置 `XIA_AUTH_ENABLED=true`、`XIA_AUTH_ISSUER=http://localhost:45173`，管理端来源保持 `HM_ADMIN_ORIGIN=http://localhost:45174`。
- 单独生成并妥善保存 `XIA_AUTH_MASTER_KEY` 和 `XIA_AUTH_SIGNING_KEY`。前者为 32 字节随机值的 Base64 编码，后者为 PKCS#8 DER 格式 RSA 私钥的 Base64 编码。重启时沿用原值。
- 如需开放普通用户注册，设置 `XIA_AUTH_REGISTRATION=true`。如需 GitHub 登录，配置 `XIA_AUTH_GITHUB_ID` 和 `XIA_AUTH_GITHUB_SECRET`，本地 OAuth 回调地址为 `http://localhost:45173/login/oauth2/code/github`。
- 已有账号先用原方式登录，在「登录与安全 → 登录方式」绑定 GitHub。管理员首次设置验证器后，请离线保存恢复码。

</details>

## 部署与贡献

- **部署** · 查看 [Railway 构建文件](deploy/railway/Dockerfile)、[启动脚本](deploy/railway/start.sh)和 [Docker Compose 部署指南](docs/Docker-Compose线上部署指南.md)。数据库结构见[数据库设计](docs/数据库设计.md)和[当前建表脚本](db/schema.sql)。
- **反馈** · 欢迎在 [Issues](https://github.com/xialijun0110-droid/AyeezBlog/issues) 提交复现步骤和脱敏截图。提交代码前，在对应前端目录运行 `npm run typecheck`、`npm test` 和 `npm run build`，在后端目录运行 `mvn verify`。

## 来源与许可

本仓库基于阿叶 Ayeez 的 [Ayeez757/AyeezBlog](https://github.com/Ayeez757/AyeezBlog) 二次开发，保留原项目的版权与许可声明。代码采用 [Apache License 2.0](LICENSE)。
