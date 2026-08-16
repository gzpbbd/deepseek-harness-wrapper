# DeepSeek Harness (dsh) 与访问网关

最后更新: 2026-08-16

## 架构

```
浏览器/手机 ──> dsh-wrapper（Docker 容器，:8012 公网，--network host）──> dsh（127.0.0.1:3080）
```

- dsh：DeepSeek Harness Web（systemd 服务 `dsh-web`，监听 127.0.0.1:3080）
- dsh-wrapper：登录认证网关，跑在 **Docker 容器**（`deepseek-harness-wrapper`，镜像 `gzpbbdbbd/deepseek-harness-wrapper:latest`），`--network host` 共享宿主网络
- 网关提供：账号登录、HTTP/WebSocket 转发、旧浏览器 API polyfill；移动端适配由 dsh 内社区插件负责

## 端口与访问

| 服务 | 端口 | 说明 |
|---|---|---|
| dsh-web | 3080（127.0.0.1） | 仅本机，不直接暴露公网 |
| dsh-wrapper（容器） | 8012（0.0.0.0） | 公网入口 `http://124.221.91.25:8012`，需登录 |

登录账号：admin（密码不写入本文档；改密码 = 用 `WRAPPER_BOOTSTRAP_PASSWORD` 重建容器，或删除 docker 卷后重建）

## 服务管理

### dsh（systemd）

```bash
sudo systemctl status dsh-web
sudo systemctl restart dsh-web
sudo journalctl -u dsh-web -f
```

### dsh-wrapper（Docker 容器，开机自启 restart=always）

```bash
sudo docker ps                              # 查看状态
sudo docker logs -f deepseek-harness-wrapper  # 网关日志
sudo docker restart deepseek-harness-wrapper # 重启
# 更新镜像后重建：
sudo docker rm -f deepseek-harness-wrapper
sudo docker pull gzpbbdbbd/deepseek-harness-wrapper:latest
sudo docker run -d --name deepseek-harness-wrapper \
  --network host -v wrapper-data:/data \
  -e WRAPPER_PORT=8012 \
  -e WRAPPER_TARGET=http://127.0.0.1:3080 \
  -e WRAPPER_BOOTSTRAP_USER=admin \
  -e 'WRAPPER_BOOTSTRAP_PASSWORD=设置密码' \
  gzpbbdbbd/deepseek-harness-wrapper:latest
sudo docker update --restart always deepseek-harness-wrapper
```

> 注意：docker 命令需要 root（ubuntu 用户无 docker 权限，用 `sudo docker`）。`WRAPPER_BOOTSTRAP_PASSWORD` 含特殊字符时用单引号包裹。

## 数据

- dsh 数据：`~/.dsh`（profile、会话、API key 配置）
- 网关账号/会话：docker 卷 `wrapper-data`（容器内 `/data`），删除卷会丢失所有登录账号

## 相关

- 源码部署的 `~/dsh-wrapper` 目录已删除（2026-08-16 迁移到 Docker 容器）
- 网关环境变量与配置见项目 README / `deploy/server/dsh-wrapper.service`（模板）
