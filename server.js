/**
 * 咩咩食堂 - 后端服务
 * 提供菜谱查询、菜单提交、统计数据（本地 JSON 文件持久化）
 */
const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

const DATA_DIR = path.join(__dirname, 'data');
const PUBLIC_DIR = path.join(__dirname, 'public');
const RECIPES_FILE = path.join(DATA_DIR, 'recipes.json');
const SUBMISSIONS_FILE = path.join(DATA_DIR, 'submissions.json');
const STATS_FILE = path.join(DATA_DIR, 'stats.json');
const MESSAGES_FILE = path.join(DATA_DIR, 'messages.json');
const RATINGS_FILE = path.join(DATA_DIR, 'ratings.json');

app.use(express.json({ limit: '1mb' }));
app.use(express.static(PUBLIC_DIR));

// 后台口令保护：公网分享时避免任何人查看/修改统计数据
const ADMIN_PASSWORD_FILE = path.join(DATA_DIR, 'admin-password.txt');
function getAdminPassword() {
  try {
    return fs.readFileSync(ADMIN_PASSWORD_FILE, 'utf8').trim();
  } catch (e) {
    return '';
  }
}
function requireAdminAuth(req, res, next) {
  const expected = getAdminPassword();
  if (!expected) return next();
  const header = req.headers.authorization || '';
  const token = header.startsWith('Basic ') ? Buffer.from(header.slice(6), 'base64').toString('utf8') : '';
  if (token === ':' + expected) return next();
  res.set('WWW-Authenticate', 'Basic realm="Miemie Canteen Admin"');
  return res.status(401).send('需要后台口令');
}
app.use('/admin', requireAdminAuth);
app.use('/api/admin', requireAdminAuth);

// ---------- 工具函数 ----------
function readJSON(file, fallback) {
  try {
    const raw = fs.readFileSync(file, 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    console.error('读取文件失败:', file, e.message);
    return fallback;
  }
}

function writeJSON(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

// 串行化写操作，避免并发提交导致数据竞争
let writeChain = Promise.resolve();
function withWriteLock(fn) {
  const result = writeChain.then(fn, fn);
  writeChain = result.catch(() => {});
  return result;
}

function getRecipes() {
  return readJSON(RECIPES_FILE, []);
}
function getSubmissions() {
  return readJSON(SUBMISSIONS_FILE, []);
}
function getMessages() {
  return readJSON(MESSAGES_FILE, []);
}
function getRatings() {
  return readJSON(RATINGS_FILE, {});
}
// 汇总某道菜的评分：平均分 + 次数
function ratingSummary(dishId) {
  const all = getRatings();
  const list = all[dishId] || [];
  const count = list.length;
  const average = count ? Math.round((list.reduce((s, x) => s + x.score, 0) / count) * 10) / 10 : 0;
  return { count, average, myScore: 0 };
}
function getStats() {
  return readJSON(STATS_FILE, {
    totalSubmissions: 0,
    totalDishesPicked: 0,
    dishPopularity: {},
    categoryPopularity: { eggplant: 0, other: 0 },
    dailyStats: {},
    manualAdjustments: [],
    lastUpdated: new Date().toISOString()
  });
}

function todayKey(d = new Date()) {
  // 使用本地日期 yyyy-mm-dd
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

// ---------- API 路由 ----------

// 获取菜谱，支持 ?category=eggplant|other 与 ?q=关键词
app.get('/api/recipes', (req, res) => {
  let recipes = getRecipes();
  const { category, q } = req.query;
  if (category && category !== 'all') {
    recipes = recipes.filter((r) => r.category === category);
  }
  if (q) {
    const kw = String(q).toLowerCase();
    recipes = recipes.filter(
      (r) =>
        r.name.toLowerCase().includes(kw) ||
        r.cuisine.toLowerCase().includes(kw) ||
        (r.tags || []).some((t) => t.toLowerCase().includes(kw))
    );
  }
  res.json({ ok: true, count: recipes.length, recipes });
});

// 获取单道菜
app.get('/api/recipes/:id', (req, res) => {
  const recipe = getRecipes().find((r) => r.id === req.params.id);
  if (!recipe) return res.status(404).json({ ok: false, error: '未找到该菜谱' });
  res.json({ ok: true, recipe });
});

// 提交菜单
app.post('/api/submit', (req, res) => {
  const { name, items, note } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ ok: false, error: '请至少选择一道菜' });
  }
  const recipes = getRecipes();
  const validIds = new Set(recipes.map((r) => r.id));
  const normalized = items
    .map((it) => {
      const id = typeof it === 'string' ? it : it.id;
      const r = recipes.find((x) => x.id === id);
      if (!r || !validIds.has(id)) return null;
      return { id: r.id, name: r.name, category: r.category };
    })
    .filter(Boolean);

  if (normalized.length === 0) {
    return res.status(400).json({ ok: false, error: '菜品数据无效' });
  }

  withWriteLock(() => {
    const submission = {
      id: 'S' + Date.now().toString(36).toUpperCase(),
      name: (name || '匿名食客').toString().slice(0, 50),
      note: (note || '').toString().slice(0, 200),
      items: normalized,
      itemCount: normalized.length,
      submittedAt: new Date().toISOString()
    };

    const submissions = getSubmissions();
    submissions.unshift(submission);
    writeJSON(SUBMISSIONS_FILE, submissions);

    const stats = getStats();
    stats.totalSubmissions = (stats.totalSubmissions || 0) + 1;
    stats.totalDishesPicked = (stats.totalDishesPicked || 0) + normalized.length;
    stats.dishPopularity = stats.dishPopularity || {};
    stats.categoryPopularity = stats.categoryPopularity || { eggplant: 0, other: 0 };
    stats.dailyStats = stats.dailyStats || {};
    const key = todayKey(new Date(submission.submittedAt));

    normalized.forEach((it) => {
      stats.dishPopularity[it.id] = (stats.dishPopularity[it.id] || 0) + 1;
      stats.categoryPopularity[it.category] = (stats.categoryPopularity[it.category] || 0) + 1;
    });
    stats.dailyStats[key] = (stats.dailyStats[key] || 0) + 1;
    stats.lastUpdated = new Date().toISOString();
    writeJSON(STATS_FILE, stats);

    return submission;
  })
    .then((submission) => {
      res.json({ ok: true, submission });
    })
    .catch((err) => {
      console.error('提交失败:', err);
      res.status(500).json({ ok: false, error: '提交失败，请稍后重试' });
    });
});

// 获取留言列表
app.get('/api/messages', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 100, 500);
  const messages = getMessages();
  res.json({ ok: true, total: messages.length, messages: messages.slice(0, limit) });
});

// 提交留言
app.post('/api/messages', (req, res) => {
  const { name, content } = req.body || {};
  const text = (content || '').toString().trim();
  if (!text) return res.status(400).json({ ok: false, error: '留言内容不能为空' });
  withWriteLock(() => {
    const message = {
      id: 'M' + Date.now().toString(36).toUpperCase(),
      name: (name || '匿名食客').toString().trim().slice(0, 30) || '匿名食客',
      content: text.slice(0, 300),
      createdAt: new Date().toISOString()
    };
    const messages = getMessages();
    messages.unshift(message);
    if (messages.length > 1000) messages.length = 1000;
    writeJSON(MESSAGES_FILE, messages);
    return message;
  })
    .then((message) => res.json({ ok: true, message }))
    .catch((err) => {
      console.error('留言失败:', err);
      res.status(500).json({ ok: false, error: '留言失败，请稍后重试' });
    });
});

// 获取全部评分汇总：{ dishId: { count, average } }
app.get('/api/ratings', (req, res) => {
  const all = getRatings();
  const summary = {};
  Object.keys(all).forEach((id) => {
    const list = all[id] || [];
    if (list.length) summary[id] = {
      count: list.length,
      average: Math.round((list.reduce((s, x) => s + x.score, 0) / list.length) * 10) / 10
    };
  });
  res.json({ ok: true, ratings: summary });
});

// 提交/修改评分：{ dishId, score(1-5), clientId }
app.post('/api/ratings', (req, res) => {
  const { dishId, score, clientId } = req.body || {};
  const s = parseInt(score, 10);
  if (!dishId || !Number.isFinite(s) || s < 1 || s > 5) {
    return res.status(400).json({ ok: false, error: '评分必须是 1-5 星' });
  }
  const recipes = getRecipes();
  if (!recipes.find((r) => r.id === dishId)) {
    return res.status(404).json({ ok: false, error: '未找到该菜品' });
  }
  const cid = (clientId || 'anonymous').toString().slice(0, 80);
  withWriteLock(() => {
    const all = getRatings();
    const list = all[dishId] || [];
    const idx = list.findIndex((x) => x.clientId === cid);
    if (idx >= 0) list[idx] = { clientId: cid, score: s, at: new Date().toISOString() };
    else list.push({ clientId: cid, score: s, at: new Date().toISOString() });
    all[dishId] = list;
    writeJSON(RATINGS_FILE, all);
    const count = list.length;
    const average = Math.round((list.reduce((a, x) => a + x.score, 0) / count) * 10) / 10;
    return { count, average, myScore: s };
  })
    .then((result) => res.json({ ok: true, ...result }))
    .catch((err) => {
      console.error('评分失败:', err);
      res.status(500).json({ ok: false, error: '评分失败，请稍后重试' });
    });
});

// 获取统计数据（含派生排行）
app.get('/api/stats', (req, res) => {
  const stats = getStats();
  const recipes = getRecipes();
  const nameMap = Object.fromEntries(recipes.map((r) => [r.id, r]));

  const topDishes = Object.entries(stats.dishPopularity || {})
    .map(([id, count]) => ({
      id,
      count,
      name: nameMap[id] ? nameMap[id].name : id,
      category: nameMap[id] ? nameMap[id].category : 'unknown',
      image: nameMap[id] ? nameMap[id].image : null
    }))
    .sort((a, b) => b.count - a.count);

  res.json({
    ok: true,
    stats: { ...stats, topDishes },
    summary: {
      recipeCount: recipes.length,
      eggplantCount: recipes.filter((r) => r.category === 'eggplant').length,
      otherCount: recipes.filter((r) => r.category === 'other').length
    }
  });
});

// 获取提交记录（后台）
app.get('/api/submissions', (req, res) => {
  const limit = Math.min(parseInt(req.query.limit, 10) || 100, 1000);
  const submissions = getSubmissions();
  res.json({ ok: true, total: submissions.length, submissions: submissions.slice(0, limit) });
});

// 后台：手动增加统计数据（例如线下点菜补录）
app.post('/api/admin/adjust', (req, res) => {
  const { dishId, count, reason } = req.body || {};
  const n = parseInt(count, 10);
  if (!dishId || !Number.isFinite(n) || n === 0) {
    return res.status(400).json({ ok: false, error: '参数和数量不合法' });
  }
  const recipes = getRecipes();
  const recipe = recipes.find((r) => r.id === dishId);
  if (!recipe) return res.status(404).json({ ok: false, error: '未找到该菜品' });

  withWriteLock(() => {
    const stats = getStats();
    stats.dishPopularity = stats.dishPopularity || {};
    stats.categoryPopularity = stats.categoryPopularity || { eggplant: 0, other: 0 };
    stats.manualAdjustments = stats.manualAdjustments || [];

    const before = stats.dishPopularity[dishId] || 0;
    const after = Math.max(0, before + n);
    stats.dishPopularity[dishId] = after;

    // 同步分类计数（仅统计净增量，避免负数失真）
    const delta = after - before;
    stats.categoryPopularity[recipe.category] =
      (stats.categoryPopularity[recipe.category] || 0) + delta;
    stats.totalDishesPicked = Math.max(0, (stats.totalDishesPicked || 0) + delta);

    stats.manualAdjustments.unshift({
      dishId,
      dishName: recipe.name,
      delta: n,
      reason: (reason || '后台手动调整').toString().slice(0, 100),
      at: new Date().toISOString()
    });
    if (stats.manualAdjustments.length > 500) stats.manualAdjustments.length = 500;
    stats.lastUpdated = new Date().toISOString();
    writeJSON(STATS_FILE, stats);

    return { before, after };
  })
    .then((result) => res.json({ ok: true, ...result }))
    .catch((err) => {
      console.error('调整失败:', err);
      res.status(500).json({ ok: false, error: '调整失败' });
    });
});

// 后台：清空所有提交与统计
app.post('/api/admin/reset', (req, res) => {
  withWriteLock(() => {
    writeJSON(SUBMISSIONS_FILE, []);
    writeJSON(STATS_FILE, {
      totalSubmissions: 0,
      totalDishesPicked: 0,
      dishPopularity: {},
      categoryPopularity: { eggplant: 0, other: 0 },
      dailyStats: {},
      manualAdjustments: [],
      lastUpdated: new Date().toISOString()
    });
  })
    .then(() => res.json({ ok: true }))
    .catch((err) => {
      console.error('重置失败:', err);
      res.status(500).json({ ok: false, error: '重置失败' });
    });
});

// 后台页面
app.get('/admin', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'admin.html'));
});

// 兜底 SPA 首页
app.get('/', (req, res) => {
  res.sendFile(path.join(PUBLIC_DIR, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`咩咩食堂已启动： http://localhost:${PORT}`);
  console.log(`后台统计页面： http://localhost:${PORT}/admin`);
});
