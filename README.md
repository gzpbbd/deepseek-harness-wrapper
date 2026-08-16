# deepseek-harness-wrapper

中文 | [English](README.en.md)

> DeepSeek Harness 部署到云服务器时有两个麻烦：没有登录校验，任何能上网的人都能直接使用；又只接受本机（`127.0.0.1`）访问，手机和远程电脑根本连不上。

deepseek-harness-wrapper 是一个**登录认证网关**，部署在 DeepSeek Harness 前面：对外提供访问，未登录一律拒绝，登录后把请求原样转发给 DeepSeek Harness。用它之后，DeepSeek Harness 可以安全地部署到公网云服务器，个人手机或电脑登录后即可访问。不修改 DeepSeek Harness 任何源码。

```
手机/浏览器 ──> deepseek-harness-wrapper ──> DeepSeek Harness（127.0.0.1:3080）
```

## 功能特性

- **账号登录**：未登录跳转登录页 / 接口 401 / 拒绝连接
- **完整转发**：HTTP 与 WebSocket 原样透传，对话、实时推送、工具调用不受影响

## 前置条件

- **Node.js 22+**（安装参考 [Node.js 官网](https://nodejs.org)）
- **DeepSeek Harness** 已安装并运行在 `127.0.0.1:3080`：

```sh
npx @deepseek-ai/dsh web
```

> 网关只负责转发和登录，实际功能由 DeepSeek Harness 处理——它必须保持运行。

## 安装当前项目

### 方案一：Docker（推荐）

**Linux 服务器：**

```sh
docker run -d --name deepseek-harness-wrapper \
  --network host \
  -v wrapper-data:/data \
  -e WRAPPER_PORT=8080 \
  -e WRAPPER_TARGET=http://127.0.0.1:3080 \
  -e WRAPPER_BOOTSTRAP_USER=admin \
  -e WRAPPER_BOOTSTRAP_PASSWORD=你的强密码 \
  gzpbbdbbd/deepseek-harness-wrapper:latest
```

**Windows / Mac（Docker Desktop）：**

```sh
docker run -d --name deepseek-harness-wrapper -p 8080:8080 --add-host=host.docker.internal:host-gateway -v wrapper-data:/data -e WRAPPER_TARGET=http://host.docker.internal:3080 -e WRAPPER_BOOTSTRAP_USER=admin -e WRAPPER_BOOTSTRAP_PASSWORD=你的强密码 gzpbbdbbd/deepseek-harness-wrapper:latest
```

启动后访问 `http://<服务器地址>:8080`，用 `WRAPPER_BOOTSTRAP_USER`（默认 `admin`）和 `WRAPPER_BOOTSTRAP_PASSWORD` 设置的账号密码登录。

### 方案二：从源码安装

```sh
git clone https://github.com/gzpbbd/deepseek-harness-wrapper.git
cd deepseek-harness-wrapper
pnpm install
pnpm run build

# 配置：端口、DeepSeek Harness 地址、登录账号
cp .env.example .env   # 编辑 .env 填写

pnpm run start         # 启动，默认 8080
```

配置项：

| 变量 | 说明 |
|---|---|
| `WRAPPER_PORT` | 网关端口（默认 `8080`） |
| `WRAPPER_TARGET` | DeepSeek Harness 地址（默认 `http://127.0.0.1:3080`） |
| `WRAPPER_BOOTSTRAP_USER` / `WRAPPER_BOOTSTRAP_PASSWORD` | 启动时自动创建/重置的登录账号（同名会覆盖密码） |

启动后访问 `http://<服务器地址>:8080` 登录使用。

## 项目结构

目录结构与各模块说明见 [PROJECT-STRUCTURE.md](PROJECT-STRUCTURE.md)。

## License

MIT
