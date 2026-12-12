# 咩咩食堂 · 在线部署（Render 免费）

这是咩咩食堂的最新完整版（999 道菜 + 星级评分 + 留言墙 + 左侧分类），已整理成可直接部署的工程。

## 部署前须知（重要）

Render 免费版 Web Service 有两个限制：

1. **15 分钟无访问会休眠**，下一位访客打开需等待约 1 分钟冷启动
2. **本地文件不持久化**：服务重启/重新部署/休眠后，`data/` 里的 JSON 会还原成仓库初始状态
   - 客人提交的菜单、留言、评分在重启后会丢失
   - 若需长期保留统计，需要外接免费数据库（Supabase / Neon），可另行处理

## 免费额度

- 无需信用卡
- 每月 750 小时免费实例时长（休眠不计时）
- 免费 HTTPS 证书与自定义域名

## 部署步骤

1. 注册 Render：https://dashboard.render.com/register
2. 把 `miemie-canteen-render` 目录推送到你自己的 GitHub / GitLab：
   ```bash
   cd miemie-canteen-render
   git init
   git add .
   git commit -m "Deploy miemie-canteen"
   git remote add origin <你的仓库地址>
   git push -u origin main
   ```
3. Render 控制台 → **New → Blueprint**，选择该仓库
4. `render.yaml` 会自动创建名为 `miemie-canteen` 的 Free Web Service
5. 部署完成后得到长期链接，形如 `https://miemie-canteen.onrender.com`

## 访问说明

- 首页：链接根目录，无需登录
- 后台 `/admin`：HTTP Basic 认证，用户名留空，口令见 `data/admin-password.txt`（建议部署后修改）

## 网站功能

- 999 道菜，19 个分类（茄子专区置顶、主食第二）
- 搜索框 + 热门词快捷搜索
- 客人打分（1-5 星），展示平均分与打分人数
- 留言墙、选菜单提交、本地统计

## 如果 WorkBuddy 发布工具恢复

也可直接在 WorkBuddy 新会话中说「发布咩咩食堂」，用内置发布工具一键生成链接，无需上面的手动步骤。
