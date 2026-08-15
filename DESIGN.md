# deepseek-harness-wrapper 设计文档

> DeepSeek Harness Wrapper：给 DeepSeek Harness 的 Web 界面套一层独立网关。项目名暂定 `deepseek-harness-wrapper`（npm 包名 / GitHub 仓库名小写），可再调整。

## 一、项目定位与目标

给 DeepSeek Harness（dsh）的 Web 界面套一层**独立网关**（wrapper），提供三件事：

1. **账号登录**：未登录无法使用 dsh 的任何功能（强制认证）。
2. **手机浏览器适配**：手机访问 dsh 页面时自动应用移动端样式与行为修补。
3. **流量转发**：把浏览器与 dsh 之间的所有通信（页面、API、WebSocket）安全地搬运过去。

**核心约束：不修改 dsh 任何源码。** dsh 始终保持 `127.0.0.1:3080` 本机运行，网关面向局域网/公网；dsh 升级、破坏性迭代都不影响网关（网关只依赖 HTTP 协议层和 HTML 注入，不依赖 dsh 内部 API）。

## 二、命名

- 项目名：**deepseek-harness-wrapper**。`wrapper` 表示"包装器"：不改上游、在外面包一层。
- 中文描述统一用"**网关**"（或"包装层"）。
- npm 包名 / GitHub 仓库名：`deepseek-harness-wrapper`。

## 三、总体架构

```
浏览器（手机/电脑）
      │  HTTP / WebSocket（指向网关地址，如 http://192.168.1.5:8080）
      ▼
┌──────────────────────── deepseek-harness-wrapper ───────────────────────┐
│  HTTP 服务器（Node 内置 http，零第三方运行时依赖）                        │
│  ├─ 认证层：会话校验 → 放行 / 302 登录页 / 401 / 拒绝握手                │
│  ├─ 转发层：HTTP 转发（改写 Host/Origin）+ WebSocket 透传                │
│  ├─ 注入层：index.html 注入 polyfill + 手机适配脚本                      │
│  └─ 静态层：托管登录页（Vue 构建产物）+ mobile.css/js                     │
└────────────────────────────────────────────────────────────────────────┘
      │  改写后的请求（Host: 127.0.0.1:3080）
      ▼
dsh（127.0.0.1:3080，原封不动）
```

- 对浏览器：网关就是"那个网站"（地址、页面、接口）。
- 对 dsh：网关就是一个本机访客，一切正常。

## 四、目录结构

```
deepseek-harness-wrapper/
├── server/                  # 网关主体（Node + TypeScript，运行时零 npm 依赖）
│   ├── src/
│   │   ├── main.ts          # 入口：HTTP 服务器 + upgrade 监听 + 路由分发
│   │   ├── config.ts        # 配置读取（环境变量 + 默认值）
│   │   ├── auth/
│   │   │   ├── users.ts     # 用户存储：JSON 文件 + scrypt 哈希（node:crypto）
│   │   │   ├── sessions.ts  # 会话：随机 token + 过期 + JSON 落盘
│   │   │   └── routes.ts    # /login /logout /me 路由与限速
│   │   ├── proxy.ts         # HTTP 转发 + Host/Origin 改写 + 错误处理
│   │   ├── websocket.ts     # WebSocket 握手校验 + 双向透传
│   │   ├── inject.ts        # index.html 注入逻辑
│   │   └── static.ts        # 托管网关自身静态资源（/__wrapper/*）
│   ├── tests/               # vitest 单测 + 假后端集成测试
│   ├── package.json
│   └── tsconfig.json
├── web/                     # 登录页前端（Vue 3 + Vite，手机自适应）
│   ├── src/
│   └── vite.config.ts       # 构建输出到 server/static-dist（或约定目录）
├── assets/                  # 注入用静态文件（mobile.css / mobile.js / patch.js）
├── data/                    # 运行时数据（users.json、sessions.json；gitignore）
├── deploy/                  # systemd unit、Dockerfile
├── DESIGN.md
├── README.md
└── .gitignore
```

## 五、技术选型

| 部分 | 选型 | 理由 |
|---|---|---|
| 网关主体 | Node 22+（本机实测 24）、TypeScript 编译到 `server/dist` | 运行时**零第三方依赖**（只用 `node:http`/`node:crypto`/`node:fs`/`node:zlib`），部署只需 Node + 编译产物 |
| 登录页 | Vue 3 + Vite | 维护者熟悉 Vue；Vite 构建为纯静态文件，由网关托管 |
| 测试 | vitest（单测 + 假后端集成） | 轻量、贴近 Node 生态 |
| 手机适配开发 | Playwright（手机视口 390×844 截图迭代） | 开发期验证用，不进入运行时依赖 |

## 六、流量路径与三类流量

浏览器与 dsh 之间有 3 种交通，网关分别处理：

| 种类 | 示例 | 网关处理 |
|---|---|---|
| ① 静态文件 | `GET /`、`GET /assets/*.js` | 认证通过后原样转发（`index.html` 除外，见注入层） |
| ② 普通请求 | `POST /api/*`（发消息、建会话、改设置） | 认证通过后转发，Host/Origin 改写，响应原样返回 |
| ③ 实时推送 | WebSocket `/api/events.mux`、`/api/events.host` | 认证通过后**透传**（双向管道，一字不改） |

典型时序（用户发一条消息）：

```
浏览器 → 打开页面（未登录）→ 网关 302 到 /login
      → 提交账号密码 → 网关验证 → Set-Cookie 会话
      → 再打开页面（带 Cookie）→ 放行 → 转发 → 拿到 dsh 页面
      → 建立 WebSocket → 网关校验 Cookie → 透传 → dsh 推送事件实时到达
      → POST /api/... 发消息 → 放行转发 → 任务进展经 WebSocket 推回 → 最终结果返回
```

## 七、认证设计

### 7.1 用户存储（`data/users.json`）

- 字段：`{ username, salt, hash, createdAt }`。
- 密码哈希：Node 内置 `crypto.scrypt`（CSPRNG 盐 + 慢哈希，**零新增依赖**），绝不存明文。
- 文件写入：内存态权威 + 原子写（临时文件 + rename）。

### 7.2 会话（`data/sessions.json`）

- 登录成功：`crypto.randomBytes(32)` 生成 token，**sha256 哈希后**存 `{ tokenHash, username, expiresAt }`（落盘不存明文 token，防文件泄露直接复用）。
- Cookie：`wrapper_session=<token>; HttpOnly; SameSite=Lax; Path=/`。
- 过期：默认 TTL 7 天（可配）；过期/登出即删除。

### 7.3 保护策略

未登录时按请求类型分流：

| 请求类型 | 判定依据 | 未登录响应 |
|---|---|---|
| 页面导航 | `Sec-Fetch-Dest: document` 或 `Accept: text/html` | `302 → /login` |
| API / 其他 | fetch/XHR（`Sec-Fetch-Dest: empty` 或缺失） | `401` |
| WebSocket 握手 | `upgrade` 事件 | 拒绝握手（直接关闭 socket） |

**放行白名单**（无需登录）：

- `GET /login`（登录页）
- `POST /login`（提交账号密码）
- `POST /logout`（无会话也允许，幂等）
- `/__wrapper/*`（网关自身静态资源：登录页产物、mobile.css/js、polyfill）

### 7.4 登录接口

- `POST /login`：`{ username, password }` → 校验 → 成功发 Cookie，失败返回 401。
- `POST /logout`：删除会话 + 清除 Cookie。
- `GET /api/auth/me`（经 `/login` 页面前端探测用，登录后返回当前用户）。

### 7.5 安全措施

- **防爆破**：内存级限速，同 IP + 用户名连续失败 5 次锁 60 秒。
- **CSRF**：`SameSite=Lax` 为主；`POST /login` 额外校验 `Origin` 等于网关自身地址。
- **初始化**：用户库为空时，登录页显示"请先创建账号"引导。建号支持两种方式：
  - 命令行 `npm run user add <name>`（交互式输入密码，密码不回显）；
  - 配置默认账号：环境变量 `WRAPPER_BOOTSTRAP_USER` / `WRAPPER_BOOTSTRAP_PASSWORD`，启动时若该用户不存在则自动创建（适合 Docker / 无交互环境；部署后建议移除这两个变量，密码落盘仍为 scrypt 哈希）。

## 八、转发与注入设计

### 8.1 HTTP 转发（`proxy.ts`）

- 用 `node:http.request` 转发；请求体流式管道，不整包缓冲（`index.html` 例外）。
- **改写头**：`Host`、`Origin` 改为 dsh 目标（`127.0.0.1:3080`）——这是 dsh 信任围栏（防 DNS rebinding）的要求，不改会被 403。
- 去掉 hop-by-hop 头（`Connection`、`Keep-Alive`、`Transfer-Encoding`、`Upgrade` 等）。
- **对 `index.html` 请求**：转发时不带 `Accept-Encoding`（保证 dsh 返回未压缩的 HTML，便于注入），拿到完整 body 后注入再返回。
- **dsh 未启动/连接失败**：返回 502（登录页可展示"后端未连接"提示，登录页自身不依赖 dsh，仍可打开）。

### 8.2 WebSocket 透传（`websocket.ts`）

- `server.on('upgrade')`：先校验会话（Cookie），未登录直接关闭。
- 通过后向 dsh 发起 `http.request`（带 `Upgrade: websocket` 等头 + 改写后的 Host），收到 `101` 后把两边 socket 双向 pipe。

### 8.3 index.html 注入（`inject.ts`）

只对 `index.html`（SPA 入口）注入，其他路径一律不改。注入内容（插在 `<head>` 开头）：

```html
<script>
  /* ① crypto.randomUUID polyfill：仅在缺失时安装，用 getRandomValues（非安全上下文可用）生成 v4 */
  (function () {
    if (typeof crypto === 'object' && typeof crypto.randomUUID !== 'function') {
      crypto.randomUUID = function () {
        var b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 0x0f) | 0x40; b[8] = (b[8] & 0x3f) | 0x80;
        var h = Array.from(b, function (x) { return x.toString(16).padStart(2, '0'); });
        return h[0]+h[1]+h[2]+h[3]+'-'+h[4]+h[5]+'-'+h[6]+h[7]+'-'+h[8]+h[9]+'-'+h[10]+h[11]+h[12]+h[13]+h[14]+h[15];
      };
    }
  })();
</script>
<link rel="stylesheet" href="/__wrapper/mobile.css" />
<script src="/__wrapper/mobile.js" defer></script>
```

- ① 是**同步内联脚本**，必然早于 dsh 的 module bundle 执行，修复非安全上下文（HTTP 远程访问）下 `crypto.randomUUID` 不可用的问题；localhost/HTTPS 下自动闲置。
- ②③ 是手机适配（见下），`mobile.css` 尽早应用减少闪烁，`mobile.js` 延迟执行等 dsh UI 渲染完成后再修补。

## 九、手机适配设计

### 9.1 定位：注入式适配

不改 dsh 前端，通过注入 CSS/JS 修补。dsh 已自带部分基础（viewport meta、窄窗口侧栏收起、PWA manifest），网关补"最后一公里"。

### 9.2 `mobile.css`

仅 `@media (max-width: 768px)` 生效，桌面完全不受影响：

- 三栏布局压为单栏；侧栏平时隐藏，展开时以抽屉+遮罩呈现；详情栏（trajectory/terminal）改全屏页面。
- 触控目标 ≥ 44px；输入框字体 ≥ 16px（防 iPhone 自动缩放）。
- 适配刘海/底部横条：`env(safe-area-inset-*)`。

### 9.3 `mobile.js`

- 给 `<html>` 打手机模式标记（class）。
- 汉堡按钮：点击滑出侧栏、点遮罩关闭。
- 详情面板：手机上强制全屏化。
- 软键盘：`visualViewport` 监听，输入框不被键盘遮挡。
- UI 就绪探测：MutationObserver / 轮询等 dsh 渲染完成后才动手。

### 9.4 选择器策略

dsh 构建产物的类名是随机哈希，**禁止**依赖它们。选择器只使用稳定锚点：标签名、`data-*` 属性、页面结构层级。dsh 升级后需回归验证手机效果（README 中说明）。

## 十、配置与命令行

环境变量（或 `.env` 文件，网关启动时读取）：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `WRAPPER_PORT` | `8080` | 网关监听端口 |
| `WRAPPER_BIND_HOST` | `0.0.0.0` | 网关绑定地址（面向局域网/公网） |
| `WRAPPER_TARGET` | `http://127.0.0.1:3080` | 上游 dsh 地址 |
| `WRAPPER_DATA_DIR` | `./data` | 用户/会话数据目录 |
| `WRAPPER_SESSION_TTL_MS` | 7 天 | 会话有效期 |
| `WRAPPER_BOOTSTRAP_USER` | 无 | 启动时自动创建的默认用户名（可选，与下者成对） |
| `WRAPPER_BOOTSTRAP_PASSWORD` | 无 | 上述账号的初始密码；明文仅存在于配置中，落盘为 scrypt 哈希 |

命令行（npm scripts）：

- `npm run user add <name>` —— 创建账号（交互输密码）
- `npm run user list` / `npm run user remove <name>`
- `npm run build` —— 编译 server（tsc）+ 构建登录页（vite）
- `npm run start` —— 启动网关（生产）

## 十一、部署（Linux）

- **systemd**（`deploy/wrapper.service`）：专用用户、环境变量、`ExecStart=node server/dist/main.js`、`Restart=always`。
- **Docker**（`deploy/Dockerfile`）：多阶段，node:22，构建 server + 登录页，运行时镜像不装 devDeps。
- README 提供完整步骤：装 Node → 构建 → 建号 → systemd/Docker 启动 → 手机/电脑访问 `http://<服务器IP>:8080`。

## 十二、安全边界（诚实说明）

- **纯 HTTP（按需求）**：密码与页面明文传输。适合内网/信任网络；公网使用建议前置 HTTPS（Caddy/nginx 一行配置，或未来给网关加内置 TLS，不影响架构）。
- **会话 token 落盘**：`data/sessions.json` 需限制文件权限（0600）；存储的是 token 哈希，不是明文。
- **多用户**：所有登录用户**共享同一个 dsh 实例**的会话/工作区，网关不做用户间数据隔离（隔离是另一个量级的改动，v1 不做）。
- **dsh 更安全**：dsh 保持只绑 `127.0.0.1`，不直接暴露网络（比解锁 dsh 自身的 `--host 0.0.0.0` 更安全）。

## 十三、开发里程碑

| 里程碑 | 内容 | 验收 |
|---|---|---|
| M1 转发跑通 | server 骨架：HTTP 转发 + Host 改写 + WebSocket 透传（暂不认证） | 浏览器经网关打开 dsh 页面、能发消息、进展实时显示 |
| M2 登录 | 用户/会话/保护/限速 + Vue 登录页 | 未登录 302/401/拒握手；登录后全功能 |
| M3 注入 | randomUUID polyfill + mobile.css/js 骨架 | 手机视口下页面可操作；HTTP 远程访问无 randomUUID 报错 |
| M4 手机适配打磨 | Playwright 手机视口迭代 | 手机端完整可用（抽屉、全屏详情、软键盘） |
| M5 部署与发布 | systemd + Dockerfile + README + LICENSE + 初始提交 | Linux 上一键部署；仓库可发布 GitHub |

## 十四、明确不做的事（v1）

- 不做 HTTPS（用户已确认纯 HTTP）。
- 不 fork / 修改 dsh 前端。
- 不做多用户数据隔离。
- 不做 OIDC / 第三方登录 / 邮箱验证。
