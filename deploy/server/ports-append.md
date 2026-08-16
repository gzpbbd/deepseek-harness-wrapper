
## dsh / dsh-wrapper（2026-08-16 更新）

- `127.0.0.1:3080` — dsh web（systemd 服务 dsh-web，仅本机）
- `0.0.0.0:8012` — dsh-wrapper 认证网关（**Docker 容器** deepseek-harness-wrapper，公网访问 `http://124.221.91.25:8012`，需登录）
  - 开机自启（docker restart=always）；日志 `sudo docker logs -f deepseek-harness-wrapper`
  - 账号数据在 docker 卷 `wrapper-data`
  - 旧源码部署（8011 / ~/dsh-wrapper / systemd dsh-wrapper.service）已删除
  - 详见 [dsh.md](dsh.md)
