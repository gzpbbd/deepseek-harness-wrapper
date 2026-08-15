# 服务器环境说明（给 AI Agent / 协作者）

> 本目录用于让各类 AI agent / 协作者快速了解这台服务器装了什么、怎么用。
> 修改服务器配置后，请同步更新本目录对应文档。

最后更新: 2026-08-16

## 服务器概览

| 项目 | 值 |
|---|---|
| 主机名 | VM-0-16-ubuntu |
| 系统 | Ubuntu 22.04 LTS (x86_64) |
| 公网 IP | 124.221.91.25 |
| 登录用户 | ubuntu（sudo 免密） |
| 云厂商 | 腾讯云 CVM（内网 10.0.0.16） |
| 资源 | 4 核 / 3.3GiB 内存 / 40G 盘（约 29G 可用） |

## 文档索引

| 文档 | 内容 |
|---|---|
| [mihomo.md](mihomo.md) | Clash Meta (mihomo) 代理：访问 GitHub 等海外资源 |
| [ports.md](ports.md) | 对外端口段 8000-8100：起服务、查端口、安全注意 |
| [docker.md](docker.md) | Docker 与常用工具 |
| [hermes.md](hermes.md) | Hermes Agent：安装位置、DeepSeek 配置、使用与更新 |
| [hermes-feishu.md](hermes-feishu.md) | Hermes 飞书机器人网关：systemd 服务、配对模式、日志 |
| [dsh.md](dsh.md) | DeepSeek Harness (dsh) 与访问网关（dsh-wrapper）：端口、服务管理 |
| [security.md](security.md) | 安全注意事项 |

## 快速上手

```bash
hermes                  # 交互式对话（DeepSeek v4 flash）
hermes -z "问题"        # 一次性提问
hermes gateway status   # 飞书网关状态
sudo journalctl -u hermes-gateway -f   # 飞书网关实时日志
sudo systemctl status dsh-web dsh-wrapper  # dsh 与访问网关状态
sudo journalctl -u dsh-wrapper -f     # 访问网关实时日志
proxy_status            # 查看 mihomo 代理状态
ss -tlnp                # 查看所有监听端口
```

> 敏感信息（API Key、App Secret、订阅 token 等）一律不写入本目录文档。
