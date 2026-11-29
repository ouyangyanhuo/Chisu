<div align="center">

# 尺素 · Chisu

**一个纸与墨水气质的匿名提问箱，基于 Next.js、Neon Postgres 与 Vercel 构建。**

*有言欲问，不必具名。世路匆忙，容我逐函细读，徐徐作复。*

<p>
  <a href="./README.md">English</a> · <strong>简体中文</strong>
</p>

<p>
  <a href="https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fouyangyanhuo%2FQ-Asys&env=DATABASE_URL,AUTH_SECRET,IP_SALT,AUTH_GITHUB_ID,AUTH_GITHUB_SECRET,ALLOWED_GITHUB_LOGIN&envDescription=Database%2C%20session%20signing%2C%20IP%20hashing%2C%20and%20GitHub%20OAuth%20settings&project-name=chisu-qa&repository-name=chisu-qa">
    <img src="https://vercel.com/button" alt="Deploy with Vercel" />
  </a>
</p>

<p>
  <img src="https://img.shields.io/badge/Next.js-15-black?logo=next.js" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/React-19-149eca?logo=react" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-5-3178c6?logo=typescript" alt="TypeScript 5" />
  <img src="https://img.shields.io/badge/Tailwind_CSS-4-06b6d4?logo=tailwindcss" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/Neon-Postgres-00e599?logo=postgresql" alt="Neon Postgres" />
  <img src="https://img.shields.io/badge/Three.js-WebGL-000000?logo=three.js" alt="Three.js" />
</p>

<br />

<img src="./docs/screenshots/home-day.png" alt="尺素首页 · 日间模式" width="100%" />

</div>

---

## 核心特性

- **纸墨与东方美学**：宣纸底色（`#f6f1e6`）、松烟墨色（`#1c1917`）与朱砂印泥（`#b23a2c`）；提问用楷体（霞鹜文楷，如手写信笺），回信选用宋体（思源宋体，如铅字印刷）——手写问，印刷答。
- **沉浸式书信交互**：
  - **八曲屏风开屏**（`ScreenOpening`）：资源就绪后落「启」字朱印，屏风错峰折展入卷。
  - **立体飞笺纸场**（`PaperScene`）：基于 Three.js 构建随页面滚动穿行的半透宣纸信笺空间。
  - **古画手卷读信**（`来鸿`）：纵向滚动绑定展卷与分卷阅读，支持状态筛选、关键词检索、随手一拈与案头取笺精读弹层。
- **昼夜三档与止风动效**：支持 **日间**、**依时**（按本地时辰于 18:00 / 07:00 自动切换昼夜）、**夜间** 三种模式，并提供 **止风 / 动风** 按钮一键静止背景飞笺，全面遵守 `prefers-reduced-motion`。
- **候复私函与单笺分享**：投信人凭匿名 Cookie 可打开候复中的私函回执（`/p/[id]`）；已公开信件自动生成按需 ISR 单笺页（`/q/[id]`），附带邮戳、邮票与制笺存念分享卡片。
- **收信人工作台（`/admin`）**：GitHub OAuth 登录与用户名白名单校验，支持全部 / 待复 / 已示 / 已藏分栏、常用寄语、一键公之或收入箧中，并内置仅后台可见的来访溯源（IP、Vercel 边缘归属地、UA 及同源筛选）以应对恶意刷屏。
- **运行时按页动态切字**：首屏加载极轻量的静态 UI 字集，信件正文生僻字由 `/api/font/[id]/[family]` 借助 `subset-font`（HarfBuzz WASM）按需切出 WOFF2 子集并永久缓存在边缘节点。
- **本地零配置开箱即用**：未配置数据库时自动降级到本地 `.data/db.json` 并生成示例信件；本地开发模式未配置 `AUTH_GITHUB_ID` 时可直接进入 `/admin` 预览后台。

---

## 界面预览

<table>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/home-day.png" alt="首页 · 日间模式" />
      <p align="center"><strong>首页与写信台（日间模式）</strong></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/home-night.png" alt="首页 · 夜间模式" />
      <p align="center"><strong>首页与写信台（夜间模式）</strong></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="./docs/screenshots/scroll-letters.png" alt="来鸿手卷读信区" />
      <p align="center"><strong>古画手卷读信区（来鸿）</strong></p>
    </td>
    <td width="50%">
      <img src="./docs/screenshots/letter-detail.png" alt="单封信笺分享页" />
      <p align="center"><strong>单封信笺分享页（<code>/q/[id]</code>）</strong></p>
    </td>
  </tr>
  <tr>
    <td colspan="2" align="center">
      <img src="./docs/screenshots/admin-workbench.png" alt="收信人工作台" width="85%" />
      <p align="center"><strong>收信人工作台（<code>/admin</code>）</strong></p>
    </td>
  </tr>
</table>

---

## 快速开始（使用 Vercel 部署）

推荐使用 **Vercel** + **Neon Serverless Postgres**，几分钟即可上线属于自己的匿名提问箱。

### 方式一：一键部署到 Vercel

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fouyangyanhuo%2FQ-Asys&env=DATABASE_URL,AUTH_SECRET,IP_SALT,AUTH_GITHUB_ID,AUTH_GITHUB_SECRET,ALLOWED_GITHUB_LOGIN&envDescription=Database%2C%20session%20signing%2C%20IP%20hashing%2C%20and%20GitHub%20OAuth%20settings&project-name=chisu-qa&repository-name=chisu-qa)

### 方式二：分步部署指南

#### 1. Fork 并导入到 Vercel

1. Fork [ouyangyanhuo/Q-Asys](https://github.com/ouyangyanhuo/Q-Asys) 到你的 GitHub 账号。
2. 登录 [Vercel 控制台](https://vercel.com/new)，点击 **Add New → Project**，导入刚刚 Fork 的仓库。
3. 保持默认 **Next.js** 框架预设即可。（依赖安装阶段 `postinstall` 会自动执行 `scripts/fetch-fonts.mjs` 拉取运行时切字所需的源字体。）

#### 2. 接入 Neon 数据库并建表

1. 在 Vercel 项目页进入 **Storage → Create Database → Neon (Serverless Postgres)** 并关联当前项目，Vercel 会自动注入 `DATABASE_URL`。
2. 打开 **Neon 控制台 → SQL Editor**，将 [`db/schema.sql`](./db/schema.sql) 整段粘贴进去并执行，以创建 `questions` 与 `rate_counters` 表及所需索引、约束。

#### 3. 创建 GitHub OAuth App（用于登录 `/admin`）

1. 前往 **GitHub → Settings → Developer settings → OAuth Apps → New OAuth App**。
2. 填入你的 Vercel 线上域名（例如 `https://your-site.vercel.app`）：
   - **Homepage URL**：`https://你的域名`
   - **Authorization callback URL**：`https://你的域名/api/auth/github/callback`
3. 记录生成的 **Client ID**，并点击生成 **Client Secret**。

#### 4. 在 Vercel 中配置环境变量

前往 **Vercel Project → Settings → Environment Variables**，添加以下变量：

| 变量名 | 生产环境必填 | 作用说明 |
| --- | :---: | --- |
| `DATABASE_URL` | 是 | Neon Postgres 连接串（通过 Vercel Storage 绑定会自动注入）。 |
| `AUTH_SECRET` | 是 | 会话 JWT（HS256）签名密钥，至少 32 位随机字符，可用 `openssl rand -base64 32` 生成。 |
| `IP_SALT` | 是 | 限流用的 IP 哈希盐；更换后旧的限流计数会自动失效。 |
| `AUTH_GITHUB_ID` | 是 | GitHub OAuth App 的 Client ID。 |
| `AUTH_GITHUB_SECRET` | 是 | GitHub OAuth App 的 Client Secret。 |
| `ALLOWED_GITHUB_LOGIN` | 是 | 允许进入 `/admin` 的 GitHub 用户名，多个用英文逗号分隔（如 `alice,bob`）。**线上切勿留空**——留空时会拒绝一切登录以防后台裸奔。 |

#### 5. 重新部署并验收

1. 在 Vercel 的 **Deployments** 页面触发一次 **Redeploy** 使环境变量生效。
2. 访问 `https://你的域名` 试投一封匿名来信。
3. 访问 `https://你的域名/admin`，使用白名单内的 GitHub 账号登录，审阅来信并点击「复而公之」。

---

## 本地开发

**无需任何外部配置**——未设置 `DATABASE_URL` 时会自动降级到 `.data/db.json` 文件库并写入示例信件；未设置 `AUTH_GITHUB_ID` 的本地开发模式下 `/admin` 可直接进入。

```bash
# 1. 克隆仓库
git clone https://github.com/ouyangyanhuo/Q-Asys.git
cd Q-Asys

# 2. 安装依赖（推荐 Bun，也兼容 npm / pnpm）
bun install

# 3. 启动开发服务器
bun dev
```

打开 [http://localhost:3000](http://localhost:3000) 即可查看完整效果。

如需在本地联调 Neon 数据库或 GitHub 登录，可复制 `.env.example` 为 `.env.local` 并填入相应凭证（本地调试 GitHub 回调地址填 `http://localhost:3000/api/auth/github/callback`）：

```bash
cp .env.example .env.local
```

### 常用命令

| 命令 | 说明 |
| --- | --- |
| `bun dev` | 启动 Next.js 开发服务器 |
| `bun run build` | 构建生产包 |
| `bun start` | 启动生产服务器 |
| `bun run typecheck` | 运行 TypeScript 类型检查（`tsc --noEmit`） |
| `node scripts/fetch-fonts.mjs` | 拉取运行时切字源字体到 `assets/fonts/`（`postinstall` 会自动执行） |

---

## 页面与接口一览

| 路径 | 渲染策略 | 说明 |
| --- | --- | --- |
| `/` | ISR（60 秒） | 公开信箱：八曲屏风开屏、写信台与古画手卷来鸿列表 |
| `/q/[id]` | 按需 ISR（60 秒） | 单封公开信分享页，附带邮戳、邮票、微光计数与制笺存念弹层 |
| `/p/[id]` | 动态渲染 | 候复中的私函回执页，仅投信人本人凭匿名 Cookie 可打开 |
| `/admin` | 动态渲染 | 收信人工作台：状态拣选、来访溯源、作复与公之 / 藏之操作 |
| `/admin/login` | 动态渲染 | GitHub OAuth 登录入口 |
| `/api/font/[id]/[family]` | Node.js 函数 | 按信件正文动态切分 WOFF2 字体（`song` / `kai`），公开信走永久不可变缓存 |
| `/api/mine` | 动态渲染 | 凭匿名 Cookie 查询当前访客自己投出的候复来函 |

---

## 架构与安全设计

### 数据流与隐私边界

- **表结构（`db/schema.sql`）**：仅包含 `questions`（状态为 `pending` / `published` / `hidden`）与 `rate_counters`（原子限流计数表）。
- **流转路径**：访客投递 → Server Action 净化内容与限流校验 → 写入 `pending` → 管理员在 `/admin` 点击「复而公之」变为 `published`，并调用 `revalidatePath("/")` 立即刷新首页缓存。
- **隐私隔离**：公开接口永不下发来访 IP、哈希或 UA；仅在通过 `requireAdmin()` 鉴权后的管理后台展示 `ip_address`、`ip_region`（取自 Vercel 边缘地理请求头）与 `user_agent`，便于甄别恶意刷屏。

### 输入净化（`src/lib/sanitize.ts`）

1. **长度粗筛**：进入正则前按 `maxLength × 20` 拦截超长载荷，杜绝正则回溯耗尽 CPU。
2. **编码归一化**：统一 NFC 编码与换行符，剔除零宽字符（`U+200B–200F`）、软连字符、双向覆盖符（`U+202A–202E`）及控制字符。
3. **危险载荷即拒**：命中 `<script>` / `<iframe>` / `<svg>` 等危险标签、`on*=` 事件属性、`javascript:` / `data:text/html` 协议或高置信度 SQL 注入特征时直接拒绝，不做静默改写；返回统一结构化提示，不回显用户原文。
4. **普通格式剥离**：剥离从别处粘贴带入的良性格式标签（如 `<b>`），残缺标签按 `markup` 拒绝，并折叠超长重复字符刷屏。
5. **参数化入库**：所有数据库读写全部走 Neon 模板字符串参数绑定，杜绝字符串拼接 SQL。

### 原子数据库限流（`src/lib/rate-limit.ts`）

由于 Vercel Serverless 函数是多实例、随时冷启动的，进程内内存计数会被并发轻易击穿。本项目将固定窗口计数落在 Postgres `rate_counters` 表中，以单条 `INSERT ... ON CONFLICT DO UPDATE SET hits = hits + 1 RETURNING hits` 靠行锁保证原子性：

| 维度 | 阈值 | 时间窗口 | 作用 |
| --- | :---: | :---: | --- |
| 单来源（`ip_hash`） | 3 次 | 60 秒 | 防止连点与脚本试探 |
| 单来源（`ip_hash`） | 5 次 | 1 小时 | 防止单源刷屏 |
| 全站（`global:1h`） | 50 次 | 1 小时 | 防止分布式 IP 池打爆数据库 |

单来源规则通过后才会扣减全站额度，避免单个脚本耗尽全站配额；若计数表临时故障则记录日志并放行（fail-open），不让限流组件本身成为单点故障。

---

## 目录结构

```text
.
├── db/
│   └── schema.sql               # Postgres 建表脚本（questions & rate_counters）
├── docs/
│   └── screenshots/             # README 界面预览截图
├── public/
│   ├── fonts/                   # 预构建静态 UI 字体子集（WOFF2）
│   └── screen/                  # 屏风画心图片（byobu.webp）
├── scripts/
│   ├── fetch-fonts.mjs          # postinstall 自动准备运行时切字源字体
│   ├── collect-ui-chars.mjs     # 采集静态 UI 字符集
│   └── subset-fonts.py          # 离线 UI 字体切分脚本
├── src/
│   ├── app/                     # Next.js App Router 页面与 API 路由
│   │   ├── admin/               # 收信人工作台与 GitHub 登录页
│   │   ├── api/                 # GitHub OAuth、按页动态切字、/api/mine
│   │   ├── p/[id]/              # 候复私函回执页
│   │   └── q/[id]/              # 公开单封信笺分享页
│   ├── components/              # 界面组件、Three.js 纸场、开屏屏风、手卷读信
│   └── lib/                     # Server Actions、鉴权、限流、净化与存储层（Neon / 本地）
├── next.config.ts               # Serverless 函数字体文件追踪配置
├── vercel.json                  # /fonts/* 不可变静态缓存头配置
└── .env.example                 # 环境变量模板
```
