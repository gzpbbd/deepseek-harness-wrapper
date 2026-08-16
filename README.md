# deepseek-harness-wrapper

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（dsh）的 Web 界面加一个**登录认证层**：在 dsh 前面挡一道"必须登录才能用"，同时把流量原样转发给 dsh。

**不修改 dsh 任何源码**——dsh 保持只在 `127.0.0.1` 本机运行，网关对外提供访问。

```
手机/浏览器 ──> deepseek-harness-wrapper ──> dsh（127.0.0.1:3080）
                · 未登录：跳登录页 / 401 / 拒绝连接
                · 已登录：转发所有流量（页面、API、WebSocket）
                · 顺带补上旧浏览器缺失的 API（randomUUID、AbortSignal.timeout）
```

## 功能特性

- **账号登录**：未登录无法使用任何功能。页面访问跳转到登录页，接口请求返回 401，WebSocket 连接被拒绝。
- **安全默认**：密码用 scrypt 加盐哈希存储（不存明文）；会话 token 落盘前先哈希；登录接口有防爆破限速；跨站请求有 CSRF 防护。
- **完整转发**：HTTP 和 WebSocket 都原样透传，dsh 的聊天、实时推送、工具调用等功能不受影响。
- **旧浏览器兼容**：自动给 dsh 页面补上 `crypto.randomUUID` 和 `AbortSignal.timeout` 两个 API 的兼容实现（只在浏览器缺失时生效），解决公网 HTTP 访问时报错的问题。
- **零运行时依赖**：网关本体只用 Node 内置模块，部署时不需要安装任何 npm 依赖。
- **移动端体验**：由 dsh 社区的 UI 插件负责（如 `dsh-remote-web-ui`），网关不做样式干预，不冲突。

## 安装步骤

前提：需要一台装了 **Node.js 22+** 的机器（本机或服务器），并且 dsh 已经在 `127.0.0.1:3080` 上运行（启动命令：`npx @deepseek-ai/dsh web`）。

```sh
# 1. 获取代码
git clone <你的仓库地址>
cd deepseek-harness-wrapper

# 2. 安装依赖（需要 pnpm）
pnpm install

# 3. 构建（编译网关 + 构建登录页）
pnpm run build

# 4. 创建登录账号（会提示你输入两次密码）
pnpm run user add admin
```

## 使用方法

### 启动网关

```sh
pnpm run start
```

默认监听 `0.0.0.0:8080`，转发到 `127.0.0.1:3080` 的 dsh。

### 访问

浏览器打开 `http://<机器地址>:8080`：

1. 首次访问会跳到登录页，用刚才创建的账号登录；
2. 登录后就能正常使用 dsh 的全部功能。

> 局域网/公网访问时把 `<机器地址>` 换成机器的 IP（如 `http://192.168.1.5:8080`）。

### 常用命令

```sh
pnpm run user add <name>      # 新增账号（交互输密码）
pnpm run user list            # 列出所有账号
pnpm run user remove <name>   # 删除账号
pnpm run start                # 启动网关
pnpm run build                # 重新构建（改过代码后）
```

### 配置项（环境变量）

| 变量 | 默认值 | 说明 |
|---|---|---|
| `WRAPPER_PORT` | `8080` | 网关监听端口 |
| `WRAPPER_BIND_HOST` | `0.0.0.0` | 网关绑定地址 |
| `WRAPPER_TARGET` | `http://127.0.0.1:3080` | 上游 dsh 地址 |
| `WRAPPER_DATA_DIR` | `./data` | 用户与会话数据的存放目录 |
| `WRAPPER_SESSION_TTL_MS` | 7 天 | 登录会话有效期 |
| `WRAPPER_BOOTSTRAP_USER` / `WRAPPER_BOOTSTRAP_PASSWORD` | 无 | 启动时自动创建默认账号（适合 Docker 等无交互环境，创建后建议移除） |

用法示例：

```sh
WRAPPER_PORT=8080 WRAPPER_TARGET=http://127.0.0.1:3080 pnpm run start
```

## 可选：配置 systemd 开机自启（Linux）

以下内容可选，适用于想让网关和 dsh 在服务器重启后自动恢复的情况。不需要可以跳过。

```sh
# 1. 把网关部署到固定目录（示例）
sudo mkdir -p /opt/dsh-wrapper
sudo cp -r server/dist server/static-dist /opt/dsh-wrapper/

# 2. 使用项目自带的模板并修改
sudo cp deploy/server/dsh-wrapper.service /etc/systemd/system/
#   编辑 /etc/systemd/system/dsh-wrapper.service，确认端口、数据目录、账号符合你的环境

# 3. 启用服务
sudo systemctl daemon-reload
sudo systemctl enable --now dsh-wrapper
```

常用管理命令：

```sh
sudo systemctl status dsh-wrapper     # 查看状态
sudo systemctl restart dsh-wrapper    # 重启
sudo journalctl -u dsh-wrapper -f     # 查看日志
```

> dsh 本身也可以用同样的方式配成服务（模板见 `deploy/server/dsh-web.service`）。
> Docker 部署方式见 `deploy/Dockerfile`，运行示例见 `deploy/` 目录。

## 项目结构

目录结构、各模块职责和请求处理流程见 **[PROJECT-STRUCTURE.md](PROJECT-STRUCTURE.md)**；架构设计决策见 [DESIGN.md](DESIGN.md)。

## 安全说明

- 网关默认走**纯 HTTP**，登录密码是明文传输的。适合内网/信任网络；公网使用强烈建议前置 HTTPS（Caddy/nginx 反代）。
- 所有登录用户**共享同一个 dsh 实例**的会话和工作区（网关不做用户间隔离），只给可信的人开账号。
- `data/` 目录建议设置 700 权限：`chmod 700 data`。
- dsh 只绑 `127.0.0.1`，不直接暴露给网络，安全性反而更高。

## License

MIT
