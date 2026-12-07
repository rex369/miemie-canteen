# 咩咩食堂 · 长期免费部署（Render）

这个目录已经整理好，可直接用于 Render 免费 Web Service 部署。

## 重要说明（先看）

Render 免费版 Web Service 有两个硬限制，部署前请确认能接受：

1. **15 分钟无访问会休眠**，下一位访客打开时需等待约 1 分钟冷启动。
2. **本地文件不持久化**：服务每次重启、重新部署或休眠后，`data/` 里的 JSON 会被还原成仓库里的初始状态。
   - 也就是说：用户提交的菜单和后台统计数据在重启后会丢失。
   - 如果需要长期保留统计，需要把数据迁移到外部免费数据库（如 Supabase / Neon），这需要在那边注册账号并修改 `server.js` 的数据层。我可以帮你做这一步。

## 免费额度

- 无需信用卡。
- 每月 750 个免费实例小时，休眠时不计时。
- 支持自定义域名和免费 HTTPS 证书。

## 部署步骤

1. 注册 Render：https://dashboard.render.com/register
2. 把本目录初始化为 Git 仓库并推送到你自己的 GitHub / GitLab：
   ```bash
   cd miemie-canteen-render
   git init
   git add .
   git commit -m "Deploy miemie-canteen"
   git remote add origin <你的仓库地址>
   git push -u origin main
   ```
3. 在 Render 控制台点击 **New → Blueprint**，选择刚才的仓库。
   `render.yaml` 会自动创建一个名为 `miemie-canteen` 的 Free Web Service。
4. 部署完成后，Render 会给出形如 `https://miemie-canteen.onrender.com` 的长期链接。
5. 后台地址：`/admin`，HTTP Basic 认证，用户名留空，口令见 `data/admin-password.txt`。

## 如果想保留统计数据

告诉我一声，我会把数据层改成外部 PostgreSQL（Supabase / Neon 免费档），这样重启后提交记录和统计不会丢。那一步需要你在对应平台注册账号并把连接串给我。
