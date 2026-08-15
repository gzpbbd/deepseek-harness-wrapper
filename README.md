# deepseek-harness-wrapper

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的 Web 界面加一层**独立认证网关**：账号登录 + 代理转发 + 旧浏览器兼容。**不修改 dsh 任何源码**——dsh 保持 `127.0.0.1` 本机运行，网关面向局域网/公网。

```
浏览器/手机 ──> deepseek-harness-wrapper（登录认证 + 转发 + polyfill）──> dsh（127.0.0.1:3080）
```

## 特性

- **账号登录**：未登录无法使用任何功能——页面跳转登录页、API 返回 401、WebSocket 握手直接拒绝。
- **安全设计**：密码 scrypt 加盐哈希（Node 内置，零依赖）；会话 token 只存 sha256 哈希；登录限速防爆破（同 IP+用户 5 次失败锁 60 秒）；CSRF 用 SameSite=Lax + Origin 校验。
- **完整转发**：HTTP 原样转发（自动改写 Host/Origin 满足 dsh 的信任检查）+ WebSocket 透传，dsh 的发消息、实时推送、工具调用全部正常。
- **浏览器兼容 polyfill**：向 dsh 页面注入 `crypto.randomUUID` 与 `AbortSignal.timeout` 的 polyfill（仅在浏览器缺失时生效）——公网 HTTP 远程访问不再报错。
- **零运行时依赖**：服务器只用 Node 内置模块，部署只需 Node + 编译产物。
- **dsh 升级无忧**：网关只依赖 HTTP 协议层与 HTML 注入，不碰 dsh 内部 API；移动端适配交给 dsh 社区的 UI 插件，网关不做样式干预。

## 快速开始

前提：Node 22+，dsh 已在 `127.0.0.1:3080` 运行（`dsh web`）。

```sh
pnpm install
pnpm run build          # 编译 server + 构建登录页
pnpm run user add admin # 创建账号（交互输密码）
pnpm run start          # 默认监听 0.0.0.0:8080，转发到 127.0.0.1:3080
```

浏览器访问 `http://<地址>:8080` → 登录 → 使用 dsh。

## 配置（环境变量）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `WRAPPER_PORT` | `8080` | 网关监听端口 |
| `WRAPPER_BIND_HOST` | `0.0.0.0` | 网关绑定地址 |
| `WRAPPER_TARGET` | `http://127.0.0.1:3080` | 上游 dsh 地址 |
| `WRAPPER_DATA_DIR` | `./data` | 用户/会话数据目录 |
| `WRAPPER_SESSION_TTL_MS` | 7 天 | 会话有效期 |
| `WRAPPER_BOOTSTRAP_USER` / `WRAPPER_BOOTSTRAP_PASSWORD` | 无 | 启动时自动创建默认账号（Docker/无交互环境友好，部署后建议移除） |

账号管理：`pnpm run user add <name>` / `list` / `remove <name>`。

## 部署（Linux）

### systemd

```sh
sudo mkdir -p /opt/dsh-wrapper/data
# 把 server/dist、server/static-dist 放到 /opt/dsh-wrapper/server/
# 参考 deploy/server/dsh-wrapper.service（改端口/数据目录/账号后使用）
sudo cp deploy/server/dsh-wrapper.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now dsh-wrapper
```

dsh 本身建议也配成服务常驻（参考 `deploy/server/dsh-web.service`）。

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

容器内访问宿主机的 dsh 用 `http://172.17.0.1:3080`（默认 bridge 网络）；首次启动后移除 `WRAPPER_BOOTSTRAP_*` 并重建容器。

## 安全说明（重要）

- **纯 HTTP**：登录密码明文传输，适合内网/信任网络；公网强烈建议前置 HTTPS（Caddy/nginx 反代，或启用 Caddy 自动证书）。
- **多用户共享**：所有登录用户共享同一个 dsh 实例的会话/工作区（不隔离）。只给可信的人开账号。
- **会话落盘**：`sessions.json` 只存 token 哈希；`users.json` 只存 scrypt 哈希。建议 `data/` 目录权限 700。
- **dsh 更安全**：dsh 保持只绑 `127.0.0.1`，不直接暴露网络。

## 开发

```sh
pnpm --filter "./server" test   # vitest 单测 + 集成测试（登录、转发、注入、静态资源）
pnpm run build
node scripts/e2e-probe.mjs      # 自包含端到端探针（无需浏览器）
# 浏览器级验证（需要 Python + playwright，本机 dsh 运行在 3080）：
#   python scripts/verify-login.py    登录流程
#   python scripts/verify-inject.py   polyfill 注入
```

架构与设计见 [DESIGN.md](DESIGN.md)。

## License

MIT
