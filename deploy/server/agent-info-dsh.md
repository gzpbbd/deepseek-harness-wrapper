# DeepSeek Harness (dsh) 与访问网关

最后更新: 2026-08-16

## 架构

```
浏览器/手机 ──> dsh-wrapper(:8011，登录认证+转发+polyfill) ──> dsh(:3080)
```

- dsh：DeepSeek Harness Web（经 `npx @deepseek-ai/dsh web` 安装，版本 0.1.0-rc.6）
- dsh-wrapper：独立认证网关（deepseek-harness-wrapper 项目），提供账号登录、HTTP/WebSocket 转发、旧浏览器 API polyfill（randomUUID / AbortSignal.timeout）
- 移动端适配由 dsh 内已安装的社区插件负责（@linxin666/dsh-remote-web-ui、dsh-web-ui-all 等，见 dsh 前端 `__DSH_BOOT__`），因此网关关闭了自身的移动端注入（WRAPPER_INJECT_MOBILE=0）

## 端口与访问

| 服务 | 端口 | 绑定 | 说明 |
|---|---|---|---|
| dsh-web | 3080 | 127.0.0.1 | 仅本机监听，不直接暴露公网 |
| dsh-wrapper | 8011 | 0.0.0.0 | 公网入口 `http://124.221.91.25:8011`，需登录 |

登录账号：admin（密码不写入本文档；改密需删除 `~/dsh-wrapper/data/users.json` 后重启服务重新 bootstrap）

## 目录

- dsh 数据：`~/.dsh`（profile 在 `~/.dsh/profiles/web`）
- dsh 安装（npx 缓存）：`~/.npm/_npx/1e7f6d9597241db0/node_modules/@deepseek-ai/dsh`
- 网关：`~/dsh-wrapper`（`server/dist` 编译产物、`server/static-dist` 登录页、`data/` 用户与会话数据）
- 网关日志：`~/dsh-wrapper/wrapper.log`（systemd 下用 journalctl）

## 服务管理（systemd，开机自启）

```bash
sudo systemctl status dsh-web dsh-wrapper
sudo systemctl restart dsh-web dsh-wrapper
sudo journalctl -u dsh-web -f        # dsh 实时日志
sudo journalctl -u dsh-wrapper -f    # 网关实时日志
```

## 常见操作

- 手动前台启动 dsh：`npx @deepseek-ai/dsh web`（需 PATH 含 `~/node/bin`）
- 网关配置（端口/上游/账号）见 `/etc/systemd/system/dsh-wrapper.service`
- 网关运行依赖 Node（`~/node/bin/node`，v22.23.2）
