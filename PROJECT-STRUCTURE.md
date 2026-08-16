# 项目结构说明

本项目是一个 **Node 网关** + 一个 **Vue 登录页**，通过 pnpm workspace 组织成两个包（`server` 和 `web`）。

```
deepseek-harness-wrapper/
├── README.md              # 使用说明（从这里开始）
├── PROJECT-STRUCTURE.md   # 本文件：目录结构详解
├── DESIGN.md              # 架构设计文档（认证、转发、注入的设计决策）
├── LICENSE                # MIT 协议
├── .env.example           # 配置模板（复制为 .env 后填写）
├── package.json           # 根工作区：统一命令入口（build / start / test / user）
├── pnpm-workspace.yaml    # 声明 server 和 web 两个工作区包
│
├── server/                # ① 网关主体（Node + TypeScript，运行时零第三方依赖）
├── web/                   # ② 登录页（Vue 3 + Vite，构建成静态文件）
├── scripts/               # ③ 验证工具（端到端探针 + 浏览器验证）
└── deploy/                # ④ 部署资产（Docker / systemd / 服务器参考模板）
```

---

## ① server/ —— 网关主体（核心）

网关是一个普通的 Node HTTP 服务器，**只用 Node 内置模块**（`node:http`、`node:crypto`、`node:fs`），没有任何第三方运行时依赖。编译后部署只需 `dist/` 目录 + 一个 Node。

```
server/
├── package.json
├── tsconfig.json
├── vitest.config.ts
├── src/
│   ├── main.ts        # 入口：加载 .env → 创建 HTTP 服务器；路由分发 + WebSocket 升级监听
│   ├── config.ts      # 配置：从环境变量读取（端口/上游地址/数据目录/会话时长…）
│   ├── env.ts         # .env 文件加载器（零依赖，启动时把 .env 读入环境变量）
│   ├── auth/          # 认证模块
│   │   ├── users.ts       # 用户存储：JSON 文件 + scrypt 密码哈希（不存明文）
│   │   ├── sessions.ts    # 会话：随机 token（落盘只存 sha256 哈希）+ 过期清理
│   │   ├── routes.ts      # HTTP 端点：/login、/logout、/api/auth/me
│   │   └── rate-limit.ts  # 登录限速：同 IP+用户名 5 次失败锁 60 秒
│   ├── proxy.ts       # HTTP 转发：改写 Host/Origin 头；对 index.html 做注入
│   ├── websocket.ts   # WebSocket 透传：校验会话后双向转发到 dsh
│   ├── inject.ts      # 注入逻辑：向 dsh 页面注入旧浏览器 API polyfill
│   ├── static.ts      # 静态托管：登录页构建产物（/__wrapper/*）
│   └── cli/user.ts    # 命令行建号：`pnpm run user add/list/remove`
└── tests/             # vitest 单元测试 + 集成测试（假 dsh 后端）
    ├── auth.spec.ts       # 用户/会话/限速
    ├── login.spec.ts      # 登录流程、未登录保护、限速、CSRF
    ├── proxy.spec.ts      # 转发、头改写、注入
    ├── inject.spec.ts     # 注入内容
    ├── static.spec.ts     # 静态资源与路径穿越防护
    └── fake-dsh.ts        # 测试用的假 dsh 服务器
```

### 一个请求的完整路径

```
浏览器请求进入 main.ts 的 routeRequest
  │
  ├─ 是 /__wrapper/*（登录页资源）？  → static.ts 直接返回
  ├─ 是 /login /logout /api/auth/me？ → auth/routes.ts 处理
  ├─ 是 WebSocket 升级请求？          → 校验会话，通过后 websocket.ts 透传到 dsh
  │
  └─ 其他请求：
       ├─ 未登录 → 302 登录页（页面导航）/ 401（API 请求）
       └─ 已登录 → proxy.ts 转发到 dsh
                    └─ 若是首页 index.html，先经 inject.ts 注入 polyfill
```

---

## ② web/ —— 登录页

用 Vue 3 + Vite 写的一个极简登录表单，构建产物由网关托管。

```
web/
├── index.html        # 入口 HTML
├── vite.config.ts    # 构建配置：base=/__wrapper/，输出到 server/static-dist
└── src/
    ├── main.ts       # Vue 应用挂载
    └── App.vue       # 登录表单：提交到 /login，成功跳转首页
```

- 改登录页样式/文案 → 改 `web/src/App.vue`，然后 `pnpm run build`；
- `base=/__wrapper/` 是刻意的：登录页的资源路径落在**未登录白名单**内（否则登录页自己会被 401 拦掉）。

---

## ③ scripts/ —— 验证工具

| 文件 | 作用 | 何时用 |
|---|---|---|
| `e2e-probe.mjs` | 自包含端到端探针：单进程起假 dsh + 网关，验证登录、转发、注入 | 改代码后快速回归（无需浏览器） |
| `fake-backend.mjs` | 一个假 dsh（返回假首页 + echo API），给上面的探针用 | 探针自动使用 |
| `verify-login.py` | Playwright 浏览器验证：登录流程 | 需要 Python + playwright，本机 dsh 在 3080 |
| `verify-inject.py` | Playwright 验证：polyfill 在"旧浏览器"下生效 | 同上 |
| `verify-server.mjs` | 服务器部署后的验收脚本（登录/转发/公网可达） | 部署到服务器后 |

---

## ④ deploy/ —— 部署资产

| 文件 | 作用 |
|---|---|
| `Dockerfile` | 通用 Docker 多阶段构建（构建后是精简运行镜像，无 node_modules） |
| `wrapper.service` | 通用 systemd 模板（网关单服务） |
| `server/dsh-web.service` | 云服务器实际用的 dsh 服务 unit（开机自启 + 崩溃重启） |
| `server/dsh-wrapper.service` | 云服务器实际用的网关服务 unit |
| `server/deploy-systemd.sh` | 一键安装上面两个服务的脚本 |
| `server/agent-info-*.md`、`ports-append.md` | 服务器运维 agent 的说明文档模板（已更新到实际部署的服务器上） |

---

## 常见任务入口

| 想做什么 | 去哪里 |
|---|---|
| 配置端口/账号/上游 | 复制 `.env.example` 为 `.env` 后编辑（启动时自动加载） |
| 加/删/列账号 | `pnpm run user add/list/remove <name>` |
| 改登录页 | `web/src/App.vue` → `pnpm run build` |
| 改网关配置 | `server/src/config.ts`（环境变量见 README 配置表） |
| 改认证逻辑 | `server/src/auth/` |
| 改转发/注入 | `server/src/proxy.ts` / `server/src/inject.ts` |
| 跑测试 | `pnpm --filter "./server" test` |
| 快速端到端验证 | `node scripts/e2e-probe.mjs` |
| 部署 | `pnpm run build` + README 的部署章节 |
