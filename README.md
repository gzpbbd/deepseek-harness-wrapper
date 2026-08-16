# deepseek-harness-wrapper

把 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 部署到云服务器后，会遇到两个问题：**任何人都能直接访问（没有身份校验）**、**页面只有本机可用（无法从手机/其他电脑访问）**。

本项目在 DeepSeek Harness 前面加一层登录认证网关，实现：**必须登录才能使用，登录后从任何设备都能正常访问**。

**不修改 DeepSeek Harness 任何源码**——它保持只在服务器本机（`127.0.0.1`）运行，网关对外提供访问。

```
手机/浏览器 ──> deepseek-harness-wrapper ──> DeepSeek Harness（127.0.0.1:3080）
                · 未登录：跳转登录页 / 接口 401 / 拒绝连接
                · 已登录：转发所有流量（页面、接口、WebSocket）
```

## 功能特性

- **账号登录**：未登录无法使用任何功能，保护你的 DeepSeek Harness 不被陌生人访问。
- **完整转发**：HTTP 和 WebSocket 全部原样透传，DeepSeek Harness 的对话、实时推送、工具调用等功能不受任何影响。

## 安装步骤

### 前置 1：安装 Node.js 22+

DeepSeek Harness 和本网关都需要 Node.js 22 或更高版本。以 Ubuntu 服务器为例（其它系统参考 [Node.js 官网](https://nodejs.org)）：

```sh
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.3/install.sh | bash
source ~/.bashrc
nvm install 22
node -v   # 应显示 v22.x.x
```

### 前置 2：安装并启动 DeepSeek Harness

```sh
npx @deepseek-ai/dsh web
```

首次运行会自动下载并启动，启动后访问 `http://127.0.0.1:3080` 能看到页面即可。API Key 等配置请参考 [DeepSeek Harness 官方文档](https://github.com/deepseek-ai/deepseek-harness)。

> DeepSeek Harness 必须保持运行——本网关只负责转发和登录，实际功能都由它处理。

### 安装本项目

```sh
# 1. 获取代码
git clone https://github.com/gzpbbd/deepseek-harness-wrapper.git
cd deepseek-harness-wrapper

# 2. 安装依赖（需要 pnpm）
pnpm install

# 3. 构建（编译网关 + 构建登录页）
pnpm run build
```

## 使用方法

### 1. 配置

复制配置模板并填写（最重要的 4 项）：

```sh
cp .env.example .env
# 编辑 .env，填写端口、DeepSeek Harness 地址、登录账号和密码
```

`.env` 内容说明：

| 变量 | 说明 |
|---|---|
| `WRAPPER_PORT` | 网关对外端口（如 `8080`） |
| `WRAPPER_TARGET` | 上游 DeepSeek Harness 地址（默认 `http://127.0.0.1:3080`） |
| `WRAPPER_BOOTSTRAP_USER` | 首次启动自动创建的登录账号 |
| `WRAPPER_BOOTSTRAP_PASSWORD` | 上述账号的密码（请改成强密码） |

账号创建成功后，建议从 `.env` 中删除 `WRAPPER_BOOTSTRAP_USER` 和 `WRAPPER_BOOTSTRAP_PASSWORD` 两行。

### 2. 启动

```sh
pnpm run start
```

### 3. 访问

浏览器打开 `http://<服务器地址>:<WRAPPER_PORT>`（如 `http://192.168.1.5:8080`）：

1. 首次访问跳转登录页，用 `.env` 里配置的账号登录；
2. 登录后即可正常使用 DeepSeek Harness 的全部功能。

### 账号管理

```sh
pnpm run user add <name>      # 新增账号
pnpm run user list            # 查看账号
pnpm run user remove <name>   # 删除账号
```

## 可选：配置开机自启

如果你希望网关和 DeepSeek Harness 在服务器重启后自动运行，可以让 AI 帮你配置（例如在 DeepSeek Harness 的对话里说："帮我把这个项目的网关和 DeepSeek Harness 配置成 systemd 服务，开机自启"）。项目 `deploy/` 目录里有现成的服务模板可供参考。

## 项目结构

目录结构、各模块职责和请求处理流程见 **[PROJECT-STRUCTURE.md](PROJECT-STRUCTURE.md)**；架构设计决策见 [DESIGN.md](DESIGN.md)。

## 最后说明

- 网关默认走**纯 HTTP**，登录密码是明文传输的。适合内网/信任网络；公网使用强烈建议加一层 HTTPS（Caddy/nginx 反代即可）。
- 所有登录用户**共享同一个 DeepSeek Harness 实例**的会话和工作区（网关不做用户间隔离），只给可信的人开账号。
- 本项目**只做转发和登录**，底层功能全部由 DeepSeek Harness 处理——DeepSeek Harness 服务必须保持运行，否则网关无法工作。
- 如果页面报 `crypto.randomUUID` 或 `AbortSignal.timeout` 相关错误（旧浏览器常见），网关已内置兼容处理，无需额外配置。

## License

MIT
