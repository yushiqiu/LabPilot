# 华为云单机演示部署

LabPilot 是 Node.js 24 服务，页面和 API 由同一个进程提供。演示阶段用 **1 台 ECS + Docker Compose + Caddy** 即可运行。Caddy 对外提供 HTTPS；应用仅在容器内部暴露 4174 端口。账号、实验和分析历史使用 SQLite，音视频文件单独存放，两者共用 `labpilot_data` 持久卷。不要部署多份应用实例共享这个 SQLite 文件。

## 先准备

1. 华为云 ECS：Linux x86_64 或 arm64，具有公网 IP，装好 Docker Engine 与 Compose 插件。按实际并发和预算选择规格；演示先用一台机器即可。
2. 一个域名，将 DNS A 记录指向 ECS 公网 IP。安全组放行 TCP 80、443；SSH 22 只允许团队的来源 IP。服务器防火墙也要允许 80、443。不要把 4174 或数据库端口暴露到公网。
3. DashScope / 百炼兼容接口的 API Key 和实际 Base URL。当前模型调用仍走该接口；把应用放在华为云并不会自动改用华为云大模型。服务器需能访问模型 API 和 OpenAlex。
4. 私有 GitHub 仓库的只读部署密钥，或者先将仓库导入 CodeArts Repo。真实密钥只放在服务器的 `.env.production`，不要提交。

## 首次上线

以下命令在 ECS 上执行，需先完成 Docker 安装和 GitHub 私有仓库读取授权：

```bash
git clone git@github.com:yushiqiu/LabPilot.git
cd LabPilot
cp deploy/.env.production.example .env.production
chmod 600 .env.production
```

编辑 `.env.production`，填写真实 `LABPILOT_DOMAIN`、`DASHSCOPE_API_KEY`、`DASHSCOPE_BASE_URL` 和模型名。域名写纯主机名，如 `demo.example.com`，不带 `https://` 或路径。然后执行：

```bash
docker compose --env-file .env.production config --quiet
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production ps
curl -fsS https://demo.example.com/api/health
```

访问 `https://你的域名/`，注册一个演示账号，检查登录、导入实验表、上传材料、数据发现、实验洞察与报告下载。`/api/health` 中 `hasKey: true` 只表示密钥已配置，仍需实际运行一次 Agent 才能验证模型链路。首次签发证书前，DNS 需已生效且 80、443 可达；Caddy 自动申请并续期证书。

如果暂时没有域名，先完成 ECS、Docker 和模型密钥准备，再申请或配置域名。公开演示不要用明文 HTTP 登录。应用的登录 Cookie 在该 Compose 配置下强制标记 `Secure`，因此浏览器必须通过 HTTPS 访问。

## 更新和查看日志

```bash
git pull --ff-only
docker compose --env-file .env.production up -d --build
docker compose --env-file .env.production logs --tail=100 app web
```

部署前后都应备份持久卷。数据库使用 WAL 模式，不能只在运行中复制单个 `.sqlite` 文件。下面的命令会短暂停止应用，把数据库与 `media/` 一起打包；请将备份包再复制到 ECS 之外保存：

```bash
docker compose --env-file .env.production stop app
docker compose --env-file .env.production run --rm --no-deps --entrypoint tar app -czf - -C /app/data . > ../labpilot-backup.tgz
docker compose --env-file .env.production up -d
```

云资源释放前也先导出备份。恢复时先停掉应用，将备份包解压回同一个持久卷，再启动应用。

云端 Compose 默认关闭 `/api/sources` 本机/SSH 自动同步，因为这是服务器文件访问能力，公开演示不需要。实验表仍可在浏览器里手动导入。当前账号可由任何访客自行注册，公开链接前请用不含隐私数据的演示内容，并留意模型 API 配额。现有持久层和接口适合比赛 Demo，若要长期面向多人使用，还需单独处理注册限制、请求限流、备份恢复和共享数据库。

## 对照赛题交付

- **使用华为云码道 CodeArts 代码智能体**：下载并在开发过程中实际使用，保留可展示的需求分析、代码生成、问题修复或部署协助过程。仅把代码托管在 GitHub 或部署到 ECS，不能替代这条要求。
- **云端可视化 Demo**：提交 HTTPS 演示地址，并录一条完整流程：发现异常 → 创建验证任务 → 导入新结果 → 更新结论。运行时保留 ECS 与模型 API 可用。
- **CodeArts 自动化部署**：跑通手动部署后，可用 CodeArts Build 读取 GitHub 或迁入 Repo 的源码，再用 CodeArts Deploy 部署到 ECS；可以把上面的 Compose 构建/更新命令放进部署任务。先保证持久卷不被删除。CodeArts 官方提供 ECS 构建、部署和流水线的完整教程。
- **开源要求**：截图所示赛题要求中国总决赛和全球总决赛作品开源。目前仓库是 private；确定提交节点与团队的公开范围后，再准备公开仓库，并检查密钥、个人数据、演示数据库和素材许可。README 已包含功能与使用说明，仍需补充开源许可证、部署演示截图或视频链接。

参考：[CodeArts ECS 流水线快速入门](https://support.huaweicloud.com/intl/zh-cn/qs-devcloud/devcloud_qs_0001.html)、[CodeArts Deploy 使用流程](https://support.huaweicloud.com/usermanual-deployman/deployman_hlp_0030.html)、[Caddy 自动 HTTPS](https://caddyserver.com/docs/automatic-https)。赛题名额、云代金券有效期及资源额度请以赛组委最新通知为准。
