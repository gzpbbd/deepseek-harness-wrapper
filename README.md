# deepseek-harness-wrapper

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 加一层**登录认证网关**：未登录无法访问，登录后可从任何设备使用。不修改 DeepSeek Harness 源码，它保持只在服务器本机（`127.0.0.1`）运行。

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

```sh
docker run -d --name dsh-wrapper \
  -p 8080:8080 \
  -v wrapper-data:/data \
  -e WRAPPER_TARGET=http://host.docker.internal:3080 \
  -e WRAPPER_BOOTSTRAP_USER=admin \
  -e WRAPPER_BOOTSTRAP_PASSWORD=你的强密码 \
  gzpbbd/deepseek-harness-wrapper:latest
```

`host.docker.internal` 是容器访问宿主机 DeepSeek Harness 的地址；Linux 使用 `--network host` 时改为 `http://127.0.0.1:3080`。启动后访问 `http://<服务器地址>:8080`，用上面的账号登录。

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
| `WRAPPER_BOOTSTRAP_USER` / `WRAPPER_BOOTSTRAP_PASSWORD` | 首次启动自动创建的登录账号 |

启动后访问 `http://<服务器地址>:8080` 登录使用。

## 项目结构

目录结构与各模块说明见 [PROJECT-STRUCTURE.md](PROJECT-STRUCTURE.md)。

## License

MIT
