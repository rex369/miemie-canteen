/**
 * 咩咩食堂 - Cloudflare Worker 后端
 * 静态资源由 Workers Static Assets 托管；动态数据存 KV。
 * 保留原 Express 版全部 API：菜谱 / 菜单提交 / 评分 / 留言 / 统计 / 后台。
 */
import recipesData from '../data/recipes.json' with { type: 'json' };

const RECIPES = recipesData;

// KV 里的 key
const K = {
  SUBMISSIONS: 'submissions',
  MESSAGES: 'messages',
  RATINGS: 'ratings',
  STATS: 'stats'
};

const DEFAULT_STATS = {
  totalSubmissions: 0,
  totalDishesPicked: 0,
  dishPopularity: {},
  categoryPopularity: { eggplant: 0, other: 0 },
  dailyStats: {},
  manualAdjustments: [],
  lastUpdated: new Date().toISOString()
};

// ---------- 基础工具 ----------
function json(data, status = 200) {
  return new Response(JSON.stringify(data, null, 2), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'access-control-allow-origin': '*'
    }
  });
}

function todayKey(d = new Date()) {
  // KV 运行在 UTC，这里用 UTC+8 推算中国本地日期
  const bj = new Date(d.getTime() + 8 * 3600 * 1000);
  const y = bj.getUTCFullYear();
  const m = String(bj.getUTCMonth() + 1).padStart(2, '0');
  const day = String(bj.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

async function kvGet(env, key, fallback) {
  try {
    const raw = await env.DB.get(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch (e) {
    console.error('KV read failed:', key, e && e.message);
    return fallback;
  }
}

async function kvPut(env, key, value) {
  await env.DB.put(key, JSON.stringify(value));
}

// Worker 是无状态的，无法像 Express 那样用内存锁串行化写操作。
// 这里用一个轻量「乐观读-改-写」：冲突概率极低（点菜站并发很小），
// 每次写前都重新读取最新值，尽量减少覆盖。
async function mutate(env, key, fallback, updater) {
  const current = await kvGet(env, key, fallback);
  const next = await updater(current);
  if (next !== undefined) await kvPut(env, key, next);
  return next;
}

function requireAdmin(request, env) {
  const expected = env.ADMIN_PASSWORD || '';
  if (!expected) return null; // 未配置口令则不保护（便于本地开发）
  const header = request.headers.get('authorization') || '';
  let token = '';
  if (header.startsWith('Basic ')) {
    try {
      token = atob(header.slice(6));
    } catch (e) {
      token = '';
    }
  }
  if (token === ':' + expected) return null;
  return new Response('需要后台口令', {
    status: 401,
    headers: {
      'www-authenticate': 'Basic realm="Miemie Canteen Admin"',
      'content-type': 'text/plain; charset=utf-8'
    }
  });
}

// ---------- API 处理 ----------
async function handleApi(request, env, url) {
  const path = url.pathname;
  const method = request.method;

  // GET /api/recipes?category=&q=
  if (path === '/api/recipes' && method === 'GET') {
    let list = RECIPES;
    const category = url.searchParams.get('category');
    const q = url.searchParams.get('q');
    if (category && category !== 'all') {
      list = list.filter((r) => r.category === category);
    }
    if (q) {
      const kw = q.toLowerCase();
      list = list.filter(
        (r) =>
          r.name.toLowerCase().includes(kw) ||
          (r.cuisine || '').toLowerCase().includes(kw) ||
          (r.tags || []).some((t) => t.toLowerCase().includes(kw))
      );
    }
    return json({ ok: true, count: list.length, recipes: list });
  }

  // GET /api/recipes/:id
  const recipeMatch = path.match(/^\/api\/recipes\/([^/]+)$/);
  if (recipeMatch && method === 'GET') {
    const id = decodeURIComponent(recipeMatch[1]);
    const recipe = RECIPES.find((r) => r.id === id);
    if (!recipe) return json({ ok: false, error: '未找到该菜谱' }, 404);
    return json({ ok: true, recipe });
  }

  // POST /api/submit
  if (path === '/api/submit' && method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return json({ ok: false, error: '请求格式错误' }, 400);
    }
    const { name, items, note } = body || {};
    if (!Array.isArray(items) || items.length === 0) {
      return json({ ok: false, error: '请至少选择一道菜' }, 400);
    }
    const normalized = items
      .map((it) => {
        const id = typeof it === 'string' ? it : it && it.id;
        const r = RECIPES.find((x) => x.id === id);
        return r ? { id: r.id, name: r.name, category: r.category } : null;
      })
      .filter(Boolean);
    if (normalized.length === 0) {
      return json({ ok: false, error: '菜品数据无效' }, 400);
    }

    const submission = {
      id: 'S' + Date.now().toString(36).toUpperCase(),
      name: (name || '匿名食客').toString().slice(0, 50),
      note: (note || '').toString().slice(0, 200),
      items: normalized,
      itemCount: normalized.length,
      submittedAt: new Date().toISOString()
    };

    try {
      await mutate(env, K.SUBMISSIONS, [], (subs) => {
        subs.unshift(submission);
        if (subs.length > 5000) subs.length = 5000;
        return subs;
      });
      await mutate(env, K.STATS, { ...DEFAULT_STATS }, (stats) => {
        stats.totalSubmissions = (stats.totalSubmissions || 0) + 1;
        stats.totalDishesPicked = (stats.totalDishesPicked || 0) + normalized.length;
        stats.dishPopularity = stats.dishPopularity || {};
        stats.categoryPopularity = stats.categoryPopularity || { eggplant: 0, other: 0 };
        stats.dailyStats = stats.dailyStats || {};
        normalized.forEach((it) => {
          stats.dishPopularity[it.id] = (stats.dishPopularity[it.id] || 0) + 1;
          stats.categoryPopularity[it.category] = (stats.categoryPopularity[it.category] || 0) + 1;
        });
        const key = todayKey(new Date(submission.submittedAt));
        stats.dailyStats[key] = (stats.dailyStats[key] || 0) + 1;
        stats.lastUpdated = new Date().toISOString();
        return stats;
      });
      return json({ ok: true, submission });
    } catch (e) {
      console.error('submit failed:', e && e.message);
      return json({ ok: false, error: '提交失败，请稍后重试' }, 500);
    }
  }

  // GET /api/messages
  if (path === '/api/messages' && method === 'GET') {
    const limit = Math.min(parseInt(url.searchParams.get('limit'), 10) || 100, 500);
    const messages = await kvGet(env, K.MESSAGES, []);
    return json({ ok: true, total: messages.length, messages: messages.slice(0, limit) });
  }

  // POST /api/messages
  if (path === '/api/messages' && method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return json({ ok: false, error: '请求格式错误' }, 400);
    }
    const text = ((body && body.content) || '').toString().trim();
    if (!text) return json({ ok: false, error: '留言内容不能为空' }, 400);
    const message = {
      id: 'M' + Date.now().toString(36).toUpperCase(),
      name: ((body.name || '匿名食客') + '').trim().slice(0, 30) || '匿名食客',
      content: text.slice(0, 300),
      createdAt: new Date().toISOString()
    };
    try {
      await mutate(env, K.MESSAGES, [], (msgs) => {
        msgs.unshift(message);
        if (msgs.length > 1000) msgs.length = 1000;
        return msgs;
      });
      return json({ ok: true, message });
    } catch (e) {
      return json({ ok: false, error: '留言失败，请稍后重试' }, 500);
    }
  }

  // GET /api/ratings
  if (path === '/api/ratings' && method === 'GET') {
    const all = await kvGet(env, K.RATINGS, {});
    const summary = {};
    Object.keys(all).forEach((id) => {
      const list = all[id] || [];
      if (list.length) {
        summary[id] = {
          count: list.length,
          average: Math.round((list.reduce((s, x) => s + x.score, 0) / list.length) * 10) / 10
        };
      }
    });
    return json({ ok: true, ratings: summary });
  }

  // POST /api/ratings
  if (path === '/api/ratings' && method === 'POST') {
    let body;
    try {
      body = await request.json();
    } catch (e) {
      return json({ ok: false, error: '请求格式错误' }, 400);
    }
    const { dishId, score, clientId } = body || {};
    const s = parseInt(score, 10);
    if (!dishId || !Number.isFinite(s) || s < 1 || s > 5) {
      return json({ ok: false, error: '评分必须是 1-5 星' }, 400);
    }
    if (!RECIPES.find((r) => r.id === dishId)) {
      return json({ ok: false, error: '未找到该菜品' }, 404);
    }
    const cid = (clientId || 'anonymous').toString().slice(0, 80);
    try {
      let result;
      await mutate(env, K.RATINGS, {}, (all) => {
        const list = all[dishId] || [];
        const idx = list.findIndex((x) => x.clientId === cid);
        if (idx >= 0) list[idx] = { clientId: cid, score: s, at: new Date().toISOString() };
        else list.push({ clientId: cid, score: s, at: new Date().toISOString() });
        all[dishId] = list;
        const count = list.length;
        const average = Math.round((list.reduce((a, x) => a + x.score, 0) / count) * 10) / 10;
        result = { count, average, myScore: s };
        return all;
      });
      return json({ ok: true, ...result });
    } catch (e) {
      return json({ ok: false, error: '评分失败，请稍后重试' }, 500);
    }
  }

  // GET /api/stats
  if (path === '/api/stats' && method === 'GET') {
    const stats = await kvGet(env, K.STATS, { ...DEFAULT_STATS });
    const nameMap = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
    const topDishes = Object.entries(stats.dishPopularity || {})
      .map(([id, count]) => ({
        id,
        count,
        name: nameMap[id] ? nameMap[id].name : id,
        category: nameMap[id] ? nameMap[id].category : 'unknown',
        image: nameMap[id] ? nameMap[id].image : null
      }))
      .sort((a, b) => b.count - a.count);
    return json({
      ok: true,
      stats: { ...stats, topDishes },
      summary: {
        recipeCount: RECIPES.length,
        eggplantCount: RECIPES.filter((r) => r.category === 'eggplant').length,
        otherCount: RECIPES.filter((r) => r.category !== 'eggplant').length
      }
    });
  }

  // GET /api/submissions
  if (path === '/api/submissions' && method === 'GET') {
    const limit = Math.min(parseInt(url.searchParams.get('limit'), 10) || 100, 1000);
    const submissions = await kvGet(env, K.SUBMISSIONS, []);
    return json({ ok: true, total: submissions.length, submissions: submissions.slice(0, limit) });
  }

  // ===== 以下为后台管理接口，统一做口令校验 =====
  if (path.startsWith('/api/admin/')) {
    const denied = requireAdmin(request, env);
    if (denied) return denied;

    // POST /api/admin/adjust
    if (path === '/api/admin/adjust' && method === 'POST') {
      let body;
      try {
        body = await request.json();
      } catch (e) {
        return json({ ok: false, error: '请求格式错误' }, 400);
      }
      const { dishId, count, reason } = body || {};
      const n = parseInt(count, 10);
      if (!dishId || !Number.isFinite(n) || n === 0) {
        return json({ ok: false, error: '参数和数量不合法' }, 400);
      }
      const recipe = RECIPES.find((r) => r.id === dishId);
      if (!recipe) return json({ ok: false, error: '未找到该菜品' }, 404);
      let result;
      try {
        await mutate(env, K.STATS, { ...DEFAULT_STATS }, (stats) => {
          stats.dishPopularity = stats.dishPopularity || {};
          stats.categoryPopularity = stats.categoryPopularity || { eggplant: 0, other: 0 };
          stats.manualAdjustments = stats.manualAdjustments || [];
          const before = stats.dishPopularity[dishId] || 0;
          const after = Math.max(0, before + n);
          stats.dishPopularity[dishId] = after;
          const delta = after - before;
          stats.categoryPopularity[recipe.category] = (stats.categoryPopularity[recipe.category] || 0) + delta;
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
          result = { before, after };
          return stats;
        });
        return json({ ok: true, ...result });
      } catch (e) {
        return json({ ok: false, error: '调整失败' }, 500);
      }
    }

    // POST /api/admin/reset
    if (path === '/api/admin/reset' && method === 'POST') {
      try {
        await kvPut(env, K.SUBMISSIONS, []);
        await kvPut(env, K.STATS, { ...DEFAULT_STATS });
        return json({ ok: true });
      } catch (e) {
        return json({ ok: false, error: '重置失败' }, 500);
      }
    }
  }

  return json({ ok: false, error: '接口不存在' }, 404);
}

// ---------- Worker 入口 ----------
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // 后台页面需要口令
      if (path === '/admin' || path === '/admin/') {
        const denied = requireAdmin(request, env);
        if (denied) return denied;
        // 交给静态资源处理 admin.html
        const adminUrl = new URL(request.url);
        adminUrl.pathname = '/admin.html';
        return env.ASSETS.fetch(new Request(adminUrl, request));
      }

      if (path.startsWith('/api/')) {
        return await handleApi(request, env, url);
      }

      // 其余交给静态资源
      const res = await env.ASSETS.fetch(request);
      return res;
    } catch (e) {
      console.error('worker error:', e && e.stack);
      return json({ ok: false, error: '服务器内部错误' }, 500);
    }
  }
};
