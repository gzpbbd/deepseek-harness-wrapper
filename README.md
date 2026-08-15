# deepseek-harness-wrapper

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的 Web 界面套一层独立网关：**账号登录 + 手机浏览器适配 + 流量转发**。不修改 dsh 任何源码——dsh 保持 `127.0.0.1` 本机运行，网关面向局域网/公网。

```
浏览器（手机/电脑）
     │  HTTP / WebSocket（指向网关）
     ▼
┌──────────────────── deepseek-harness-wrapper ────────────────────┐
│ 认证层：未登录 → 跳登录页 / API 401 / WebSocket 拒握手            │
│ 转发层：HTTP 转发（Host/Origin 改写）+ WebSocket 透传             │
│ 注入层：index.html 注入 randomUUID polyfill + 手机适配            │
│ 静态层：登录页（Vue）+ mobile.css/js                              │
└──────────────────────────────────────────────────────────────────┘
     │  改写后的请求（Host: 127.0.0.1:3080）
     ▼
dsh（127.0.0.1:3080，原封不动）
```

## 特性

- **账号登录**：未登录无法使用任何功能（页面跳登录、API 401、WebSocket 拒绝）；登录限速防爆破；密码 scrypt 加盐哈希。
- **手机浏览器适配**：注入式（不改 dsh 前端）——窄屏下侧栏变全屏抽屉、详情面板全屏、触控目标 ≥44px、安全区适配。
- **HTTP 远程访问修复**：注入 `crypto.randomUUID` polyfill，解决非 HTTPS/localhost 下该 API 不可用的问题。
- **零运行时依赖**：服务器只用 Node 内置模块，部署只需 Node + 编译产物。
- **dsh 升级无忧**：网关只依赖 HTTP 协议层与 HTML 注入，不碰 dsh 内部 API。

## 快速开始

前提：Node 22+，dsh 已在 `127.0.0.1:3080` 运行（`dsh web`）。

```sh
pnpm install
pnpm run build          # 编译 server + 构建登录页
pnpm run user add admin # 创建账号（交互输密码）
pnpm run start          # 默认监听 0.0.0.0:8080，转发到 127.0.0.1:3080
```

浏览器访问 `http://<服务器地址>:8080` → 登录 → 使用 dsh。

## 配置（环境变量）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `WRAPPER_PORT` | `8080` | 网关监听端口 |
| `WRAPPER_BIND_HOST` | `0.0.0.0` | 网关绑定地址 |
| `WRAPPER_TARGET` | `http://127.0.0.1:3080` | 上游 dsh 地址 |
| `WRAPPER_DATA_DIR` | `./data` | 用户/会话数据目录 |
| `WRAPPER_SESSION_TTL_MS` | 7 天 | 会话有效期 |
| `WRAPPER_BOOTSTRAP_USER` / `WRAPPER_BOOTSTRAP_PASSWORD` | 无 | 启动时自动创建默认账号（Docker 友好，部署后建议移除） |

账号管理：`pnpm run user add <name>` / `list` / `remove <name>`。

## 部署（Linux）

### systemd

```sh
sudo useradd --system --home /opt/deepseek-harness-wrapper wrapper
# 把项目放到 /opt/deepseek-harness-wrapper（含 server/dist 与 server/static-dist）
sudo mkdir -p /var/lib/dsh-wrapper && sudo chown wrapper:wrapper /var/lib/dsh-wrapper
sudo cp deploy/wrapper.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now wrapper
```

### Docker

```sh
docker build -f deploy/Dockerfile -t dsh-wrapper .
docker run -d --name dsh-wrapper \
  -p 8080:8080 \
  -e WRAPPER_TARGET=http://172.17.0.1:3080 \
  -e WRAPPER_BOOTSTRAP_USER=admin -e WRAPPER_BOOTSTRAP_PASSWORD='换一个强密码' \
  -v dsh-wrapper-data:/data \
  dsh-wrapper
```

注意：容器内访问宿主机的 dsh，用 `http://172.17.0.1:3080`（默认 bridge 网络的宿主机地址）；首次启动后移除 `WRAPPER_BOOTSTRAP_*` 环境变量并重建容器。

## 安全说明（重要）

- **纯 HTTP**：登录密码明文传输。适合内网/信任网络；公网强烈建议前置 HTTPS（Caddy/nginx 反代一行配置，或改用 HTTPS 后移除相关限制）。
- **多用户共享**：所有登录用户共享同一个 dsh 实例的会话/工作区（不隔离）。只给可信的人开账号。
- **会话落盘**：`sessions.json` 只存 token 哈希；`users.json` 只存 scrypt 哈希。
- **dsh 更安全**：dsh 保持只绑 `127.0.0.1`，不直接暴露网络。

## 手机适配说明

适配是**注入式**的（`server/static-assets/mobile.css` + `mobile.js`，经网关注入到 dsh 的 index.html），选择器只依赖 dsh 的稳定锚点（`data-sidebar-collapsed` / `data-details-collapsed` 等），**dsh 升级后请用手机视口回归验证**（`python scripts/verify-mobile.py`）。

## 开发

```sh
pnpm --filter "./server" test   # vitest 单测 + 集成测试
pnpm run build
# 浏览器级验证（需本机 dsh 运行在 3080）：
#   python scripts/verify-login.py   登录流程
#   python scripts/verify-inject.py  注入与 polyfill
#   python scripts/verify-mobile.py  手机适配（需 Python + playwright）
node scripts/e2e-probe.mjs           # 自包含端到端探针（无需浏览器）
```

架构与决策见 [DESIGN.md](DESIGN.md)。

## License

MIT
