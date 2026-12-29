# A股智能播报 · 云端版（ashare-cloud）

把原来的 DSH 插件改造成一个浏览器可访问、云端定时运行的独立项目：

- **前端**：静态 Vite React，可部署到 GitHub Pages，复用原插件完整 UI。
- **后端**：Supabase Postgres + Auth + Edge Functions + Cron，负责规则判定、定时抓取行情、写播报、调用 DeepSeek。
- **运行模式**：先按单用户实现；Supabase Auth + 邮箱白名单控制访问。
- **数据源**：东方财富公开接口为主，监控批量行情优先腾讯 `qt.gtimg.cn`（免费备用），不依赖 API Key；生产环境请评估授权数据源。

> 规则引擎仍然只负责数值判定，DeepSeek 只做解释，不参与条件判断。

**当前已部署：** <https://xinyueming.github.io/ashare-cloud/>

![本地运行截图](docs/cloud-local.png)

## 架构

```text
浏览器
  ↓
GitHub Pages（apps/web 构建产物）
  ↓ Supabase JS
Supabase Auth / Edge Function `api`
  ↓
packages/core/service.js
  ├─ 规则引擎 / Provider / 监控 / 复盘 / DeepSeek
  ↓
Postgres `app_state`（单用户 JSONB 状态）

Supabase Cron（pg_cron + pg_net）
  ↓
Edge Function `tick`
  ├─ 14:00–15:00 每分钟行情监控
  └─ 15:05 全市场同步
  ↓
东方财富 / 腾讯行情 / DeepSeek
```

GitHub Pages 只托管静态文件；自动运行依赖的是 Supabase Cron + Edge Functions，不是 GitHub Pages。

## 目录结构

```text
ashare-cloud/
  apps/web/                 Vite React 前端（复用 legacy-client.js）
  apps/local-api/           本地开发 API（同一套 core + JSON 文件）
  packages/core/            规则引擎、东方财富 Provider、监控、service
  supabase/
    migrations/             Postgres 表、RLS、乐观锁函数
    functions/api/          前端读取状态、股票详情、执行 action
    functions/tick/         Cron 定时监控 / 全市场同步
    functions/_shared/      Edge 共享 core 和 Supabase store
    cron.sql                pg_cron 调度模板
  scripts/                  同步 Edge core、导入 DSH 状态
  tests/                    核心规则、Provider、市场扫描、service 测试
  .github/workflows/        GitHub Pages 部署
```

## 本地运行

```bash
cd ashare-cloud
npm install
npm run dev
```

- 前端：<http://localhost:5173>
- 本地 API：<http://127.0.0.1:8787>
- 本地状态文件：`data/state.json`（首次运行自动生成演示数据）

本地开发没有登录页，直接使用 `/api`。本地 API 每 15 秒检查一次监控窗口；也可以设置 `ASHARE_LOCAL_SCHEDULER=0` 关闭本地调度。

### 导入原 DSH 插件状态

```bash
npm run import:dsh
```

默认读取 `~/.dsh/plugin-data/ashare-broadcast/state.json`，写入 `data/state.json`，并按云端模式关闭飞书通知。也可以传入其他路径：

```bash
node scripts/import-dsh-state.mjs C:\path\to\state.json
```

### 本地 DeepSeek

在项目根目录创建 `.env`：

```env
DEEPSEEK_API_KEY=sk-...
```

本地 API 会读取 `.env`。未配置 Key 时自动降级为本地模板摘要。云端模式不把 Key 写入数据库，`save_ai_key` 会返回错误，需改用 Supabase Secrets。

### 测试与构建

```bash
npm test
npm run build
```

构建输出在根目录 `dist/`。

## 部署到 GitHub Pages + Supabase

### 1. 创建 Supabase 项目

1. 新建 Supabase 项目。中国大陆访问建议选择新加坡/东京等区域，但 `*.supabase.co` 的可达性仍以实测为准。
2. 记录项目 URL、anon key、service role key。
3. 安装 Supabase CLI 并登录：

```bash
npm install -g supabase
supabase login
supabase link --project-ref <PROJECT_REF>
```

### 2. 初始化数据库

在 Supabase SQL Editor 按顺序执行：

```text
supabase/migrations/20261226000000_init.sql
supabase/migrations/20261226001000_realtime.sql
```

或使用 CLI：

```bash
supabase db push
```

MVP 使用一张 `app_state` 表保存完整状态文档，并通过 `save_app_state` 乐观锁防止并发覆盖。RLS 已开启、没有客户端策略，只有 service role 能访问；前端所有读写都经过 Edge Function。

### 3. 创建登录用户

在 Supabase Dashboard → Authentication → Users 创建一个邮箱/密码用户：

- 关闭公开注册（Authentication → Providers → Email，关闭 Allow new users to sign up）。
- 在 Edge Secrets 配置 `ALLOWED_EMAILS`，例如 `you@example.com`。

前端登录后调用 Edge Function；`api` 函数会验证 JWT 并检查邮箱白名单。

### 4. 部署 Edge Functions

```bash
npm run sync:edge-core
supabase functions deploy api
supabase functions deploy tick
```

`api` 保持 `verify_jwt = true`；`tick` 用于 Cron，`verify_jwt = false`，但要求 `x-cron-secret`。

### 5. 配置 Edge Secrets

```bash
supabase secrets set \
  DEEPSEEK_API_KEY=sk-... \
  CRON_SECRET=<long-random-string> \
  ALLOWED_EMAILS=you@example.com \
  ALLOWED_ORIGIN=https://<github-user>.github.io \
  FEISHU_WEBHOOK=https://open.feishu.cn/open-apis/bot/v2/hook/... \
  FEISHU_SECRET=<feishu-signing-secret>
```

`FEISHU_WEBHOOK` / `FEISHU_SECRET` 只保存在 Supabase Edge Secrets；云端设置页只能切换通知开关和测试发送，不能修改 Webhook 或密钥。

可选环境变量：

```env
EASTMONEY_QUOTE_BASE=https://push2.eastmoney.com
EASTMONEY_HISTORY_BASE=https://push2his.eastmoney.com
EASTMONEY_DATA_BASE=https://datacenter-web.eastmoney.com
DEEPSEEK_BASE_URL=https://api.deepseek.com
```

- `ALLOWED_ORIGIN` 是浏览器 Origin，不带仓库存路径；自定义域名时改为你的域名。
- `SUPABASE_URL`、`SUPABASE_ANON_KEY`、`SUPABASE_SERVICE_ROLE_KEY` 由 Supabase 注入。
- 不要把 service role key 放到 GitHub Pages 变量或前端。

### 6. 配置 Cron

先创建 Vault secret：

```sql
select vault.create_secret('<long-random-string>', 'ashare_cron_secret');
```

再编辑并执行 `supabase/cron.sql`，替换 `<PROJECT_REF>`。它包含：

- `* 6 * * 1-5`：北京时间 14:00–14:59，每分钟监控；其中 14:15 同时执行复盘
- `5 7 * * 1-5`：北京时间 15:05，全市场同步
- `16 1 * * 1-5`：北京时间 09:16，自动复盘
- `30 2 * * 1-5`：北京时间 10:30，自动复盘

自动复盘时间共三个：**09:16、10:30、14:15**，均复盘上一交易日播报过的股票。每次复盘记录按 `reviewDate + slot` 去重；如果应用在某个时点未运行，之后会补跑最近一个已到时间点，不会补跑全部漏掉的时点。

Asia/Shanghai 是 UTC+8，无夏令时，因此不需要调整。节假日的真实交易日历仍需补充，当前 `market.js` 仍是示例节假日表，上线前应替换。

### 7. 部署 GitHub Pages

1. 把项目推到 GitHub。
2. Settings → Pages → Source 选择 **GitHub Actions**。
3. 配置 Repository Variables：

```text
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-key>
VITE_BASE=/<repo-name>/      # 自定义域名时设为 /
```

4. `deploy-pages.yml` 会执行 `npm ci`、`npm test`、`npm run build`，然后发布 `dist/`。
5. Supabase Authentication → URL Configuration：
   - Site URL 设为 Pages 地址。
   - 把 Pages 地址加入 Redirect URLs（邮箱密码登录不依赖跳转，但建议配置）。

### 8. 迁移本地状态到云端（可选）

如果已经导入 DSH 状态并想推到云端，使用 service role key 执行一次：

```bash
SUPABASE_URL=https://<project-ref>.supabase.co \
SUPABASE_SERVICE_ROLE_KEY=<service-role-key> \
npm run push:supabase
```

此操作会覆盖 `app_state.default`，执行前确认本地 `data/state.json` 是想要的数据。之后不要再在本地和云端同时写同一份状态。

## 从原插件复用的部分

- 完整 React UI、规则编辑器、股票池、播报卡片、详情 Drawer、复盘、设置、分时图。
- 规则引擎（字段、操作符、AND/OR、人工排除优先）。
- 行情 Provider：东方财富实时/日线/涨跌停/股息率/分时/全市场估值；监控批量优先腾讯，腾讯失败时回退东方财富。
- 监控调度逻辑、事件去重、DeepSeek 摘要与本地降级。
- 全市场同步（当前基于上一交易日估值快照）。

## 当前 MVP 限制与后续

1. **单用户**：只有一个 `app_state` 行，多用户需要按 `user_id` 拆分数据并加 RLS。
2. **状态是 JSONB**：先保证功能等价，长期应拆成 `stocks`、`rules`、`events`、`notifications`、`settings` 等表。
3. **AI 同步调用**：监控 tick 里同步调用 DeepSeek，最坏情况会拖慢一次 tick；后续应把 AI 拆成独立队列/异步任务。
4. **实时推送**：已接入 Supabase Realtime 的 `app_signal` 轻量信号（状态变化时前端立即刷新），6 秒轮询仍保留作为兜底。
5. **免费行情限流**：东方财富 `push2` 对 Supabase 出口 IP 仍会在尾盘返回 502；监控批量行情已改为优先腾讯 `qt.gtimg.cn`（每 50 只一组），腾讯失败再回退东方财富，且只轮询 `monitoring=true` 的股票。云端实测 375 只刷新成功、0 错误。两个免费源都无 SLA，长期 300+ 只建议使用 Tushare Pro / QMT 等授权源。
6. **国内网络**：GitHub Pages 与 `*.supabase.co` 在国内部分网络可能不稳定，必须实测；需要更稳可换国内静态托管/国内云函数，或自建 Supabase。
7. **行情合规**：东方财富公开接口不是正式授权行情 API，个人研究可用；商业/生产应向交易所授权数据商采购。
8. **交易日历**：仍需真实交易日历，否则节假日会空跑。
9. **DeepSeek Key**：云端不通过 UI 保存 Key，统一使用 Supabase Edge Secrets。
10. **Edge Functions 部署**：`sync:edge-core` 需要在内核修改后、每次部署前执行；否则 `supabase/functions/_shared/core` 会是旧代码。

## 安全说明

- 前端只有 Supabase anon key，没有 service role key。
- `app_state` 开启 RLS 且没有客户端策略。
- `api` 校验登录和 `ALLOWED_EMAILS`。
- `tick` 校验 `x-cron-secret`。
- DeepSeek Key 只在 Edge Secrets 中。
- 不要把 `SUPABASE_SERVICE_ROLE_KEY`、`CRON_SECRET`、`DEEPSEEK_API_KEY` 提交到 Git。

## 相关文件

- [apps/web/src/main.jsx](apps/web/src/main.jsx)
- [apps/web/src/legacy-client.js](apps/web/src/legacy-client.js)
- [packages/core/src/service.js](packages/core/src/service.js)
- [supabase/migrations/20261226000000_init.sql](supabase/migrations/20261226000000_init.sql)
- [supabase/functions/api/index.ts](supabase/functions/api/index.ts)
- [supabase/functions/tick/index.ts](supabase/functions/tick/index.ts)
- [.github/workflows/deploy-pages.yml](.github/workflows/deploy-pages.yml)
