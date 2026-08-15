
## dsh / dsh-wrapper（2026-08-16 新增）

- `127.0.0.1:3080` — dsh web（仅本机，不直接暴露公网；由 dsh-wrapper 转发）
- `0.0.0.0:8011` — dsh-wrapper 认证网关（公网访问 `http://124.221.91.25:8011`，需登录）
  - 目录: `~/dsh-wrapper`；日志: journalctl -u dsh-wrapper（或 `~/dsh-wrapper/wrapper.log`）
  - 详见 [dsh.md](dsh.md)
