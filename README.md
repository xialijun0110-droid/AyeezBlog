# XIA · 个人博客与开发者工具

[访问首页](https://blog-production-c8cbd520.up.railway.app/) · [浏览作品](https://blog-production-c8cbd520.up.railway.app/projects) · [阅读技术笔记](https://blog-production-c8cbd520.up.railway.app/archive) · [本地运行](#本地运行) · [Apache 2.0](LICENSE)

XIA 是一个用 Vue 3 和 Spring Boot 构建的个人站点。除了阅读技术笔记，你还可以在浏览器里制作简历、整理 AI 技能、复现常见程序故障，或在网页截图上标出需要修改的位置。

站点使用同一套账号和管理后台。作者可以发布 Markdown 文章、维护作品和简历模板，读者登录后可以跨设备继续编辑简历，或接着完成上次的实验。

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
- **账号与安全** · 统一认证支持账号密码、通行密钥和第三方账号绑定。管理员通过 GitHub 登录后仍需完成站内双因子验证。安全中心支持查看登录设备和安全记录。

## 代码结构

| 目录 | 主要内容 |
| --- | --- |
| [AyeezBlog-Frontend](AyeezBlog-Frontend/) | Vue 3、Vue Router、Vite。包含博客前台、[简历编辑器](AyeezBlog-Frontend/src/resume/)和[开发者工具](AyeezBlog-Frontend/src/tools/)。 |
| [AyeezBlog-AdminPanel](AyeezBlog-AdminPanel/) | Vue 3、Element Plus、ECharts。管理内容、站点配置、用户权限和访问统计。 |
| [AyeezBlog-AuthUI](AyeezBlog-AuthUI/) | 前后台共用的登录、验证码、验证器绑定和通行密钥组件。 |
| [AyeezBlog-Backend](AyeezBlog-Backend/) | Java 21、Spring Boot 4.2.1、MyBatis。统一认证在 [blog-auth](AyeezBlog-Backend/blog-auth/)，业务接口在 [blog-server](AyeezBlog-Backend/blog-server/)。 |
| [db](db/) · [deploy](deploy/) | MySQL 建表和迁移脚本、Docker Compose 配置、Railway 构建文件与 Nginx 配置。 |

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
