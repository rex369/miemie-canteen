/**
 * 本地逻辑测试：用模拟 KV 环境直接调用 Worker 的 fetch handler，
 * 验证所有 API（不依赖 Cloudflare 运行时，绕开本机 workerd 启动失败问题）。
 */
import worker from './src/index.js';

// 模拟 KV
function makeKV() {
  const store = new Map();
  return {
    async get(k) {
      return store.has(k) ? store.get(k) : null;
    },
    async put(k, v) {
      store.set(k, v);
    },
    _store: store
  };
}

const env = {
  DB: makeKV(),
  ADMIN_PASSWORD: 'test123',
  ASSETS: {
    async fetch(req) {
      return new Response('<!doctype html><title>咩咩食堂</title><h1>首页模拟</h1>', {
        status: 200,
        headers: { 'content-type': 'text/html; charset=utf-8' }
      });
    }
  }
};

function req(path, opts = {}) {
  return new Request('https://miemie.example' + path, opts);
}
const jsonHeaders = { 'content-type': 'application/json' };

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) {
    console.log('  PASS', name);
    pass++;
  } else {
    console.log('  FAIL', name, detail !== undefined ? JSON.stringify(detail) : '');
    fail++;
  }
}
async function body(res) {
  return await res.json();
}

console.log('===== 咩咩食堂 Worker 逻辑测试 =====\n');

// 1. 菜谱列表
console.log('[1] 菜谱查询');
{
  const res = await worker.fetch(req('/api/recipes'), env, {});
  const d = await body(res);
  check('返回 999 道菜', d.count === 999, d.count);
  check('40 道有图', d.recipes.filter((r) => r.image).length === 40, d.recipes.filter((r) => r.image).length);
}
{
  const res = await worker.fetch(req('/api/recipes?category=eggplant'), env, {});
  const d = await body(res);
  check('茄子分类筛选', d.count === 40, d.count);
}
{
  const res = await worker.fetch(req('/api/recipes?q=苦瓜'), env, {});
  const d = await body(res);
  check('关键词搜索苦瓜', d.count > 0 && d.recipes.every((r) => r.name.includes('苦瓜')), d.count);
}
{
  const res = await worker.fetch(req('/api/recipes/rec-001'), env, {});
  const d = await body(res);
  check('单道菜查询(存在或404均可)', res.status === 200 || res.status === 404, res.status);
}

// 2. 后台口令保护
console.log('\n[2] 后台口令');
{
  const res = await worker.fetch(req('/api/stats'), env, {});
  check('stats 接口公开', res.status === 200, res.status);
  const denied = await worker.fetch(req('/api/submissions'), env, {});
  check('submissions 未授权可访问(与Express行为一致)', denied.status === 200, denied.status);
  const adminDenied = await worker.fetch(req('/api/admin/reset', { method: 'POST' }), env, {});
  check('admin 接口无口令返回401', adminDenied.status === 401, adminDenied.status);
  const auth = 'Basic ' + btoa(':test123');
  const adminOk = await worker.fetch(
    req('/api/admin/reset', { method: 'POST', headers: { authorization: auth } }),
    env,
    {}
  );
  check('admin 接口正确口令返回200', adminOk.status === 200, adminOk.status);
  const adminPage = await worker.fetch(req('/admin'), env, {});
  check('后台页面无口令返回401', adminPage.status === 401, adminPage.status);
}

// 3. 菜单提交
console.log('\n[3] 菜单提交');
{
  const recipesRes = await worker.fetch(req('/api/recipes'), env, {});
  const recipes = (await body(recipesRes)).recipes;
  const ids = [recipes[0].id, recipes[1].id];
  const res = await worker.fetch(
    req('/api/submit', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ name: '测试食客', items: ids, note: '不要辣' })
    }),
    env,
    {}
  );
  const d = await body(res);
  check('提交成功', d.ok === true, d);
  check('提交含2道菜', d.submission && d.submission.itemCount === 2, d.submission);

  const statsRes = await worker.fetch(req('/api/stats'), env, {});
  const stats = (await body(statsRes)).stats;
  check('统计提交数+1', stats.totalSubmissions === 1, stats.totalSubmissions);
  check('统计选菜数+2', stats.totalDishesPicked === 2, stats.totalDishesPicked);

  const subsRes = await worker.fetch(req('/api/submissions'), env, {});
  const subs = await body(subsRes);
  check('提交记录已保存', subs.total === 1, subs.total);
}
{
  const res = await worker.fetch(
    req('/api/submit', { method: 'POST', headers: jsonHeaders, body: JSON.stringify({ items: [] }) }),
    env,
    {}
  );
  check('空菜单被拒绝', res.status === 400, res.status);
}

// 4. 评分
console.log('\n[4] 评分系统');
{
  const recipesRes = await worker.fetch(req('/api/recipes'), env, {});
  const dishes = (await body(recipesRes)).recipes;
  const id = dishes[0].id;

  const r1 = await worker.fetch(
    req('/api/ratings', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ dishId: id, score: 5, clientId: 'clientA' })
    }),
    env,
    {}
  );
  const d1 = await body(r1);
  check('首次评分 5 星', d1.ok && d1.average === 5 && d1.count === 1, d1);

  const r2 = await worker.fetch(
    req('/api/ratings', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ dishId: id, score: 3, clientId: 'clientB' })
    }),
    env,
    {}
  );
  const d2 = await body(r2);
  check('第二人评分后平均 4 分', d2.ok && d2.average === 4 && d2.count === 2, d2);

  const r3 = await worker.fetch(
    req('/api/ratings', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ dishId: id, score: 1, clientId: 'clientA' })
    }),
    env,
    {}
  );
  const d3 = await body(r3);
  check('同一人改分覆盖不增加次数', d3.ok && d3.count === 2 && d3.average === 2, d3);

  const all = await body(await worker.fetch(req('/api/ratings'), env, {}));
  check('评分汇总接口返回该菜', !!all.ratings[id], all.ratings[id]);

  const bad = await worker.fetch(
    req('/api/ratings', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ dishId: id, score: 9, clientId: 'x' })
    }),
    env,
    {}
  );
  check('非法评分被拒绝', bad.status === 400, bad.status);
}

// 5. 留言
console.log('\n[5] 留言墙');
{
  const res = await worker.fetch(
    req('/api/messages', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ name: '小明', content: '鱼香茄子好好吃！' })
    }),
    env,
    {}
  );
  const d = await body(res);
  check('留言成功', d.ok === true, d);

  const list = await body(await worker.fetch(req('/api/messages'), env, {}));
  check('留言列表含新留言', list.total === 1 && list.messages[0].content.includes('鱼香茄子'), list);

  const empty = await worker.fetch(
    req('/api/messages', {
      method: 'POST',
      headers: jsonHeaders,
      body: JSON.stringify({ content: '   ' })
    }),
    env,
    {}
  );
  check('空留言被拒绝', empty.status === 400, empty.status);
}

// 6. 后台调整与重置
console.log('\n[6] 后台管理');
{
  const recipesRes = await worker.fetch(req('/api/recipes'), env, {});
  const dish = (await body(recipesRes)).recipes[0];
  const auth = 'Basic ' + btoa(':test123');
  const beforeStats = (await body(await worker.fetch(req('/api/stats'), env, {}))).stats;
  const beforeCount = beforeStats.dishPopularity[dish.id] || 0;
  const res = await worker.fetch(
    req('/api/admin/adjust', {
      method: 'POST',
      headers: { ...jsonHeaders, authorization: auth },
      body: JSON.stringify({ dishId: dish.id, count: 10, reason: '线下补录' })
    }),
    env,
    {}
  );
  const d = await body(res);
  check('后台补录成功', d.ok === true && d.after === beforeCount + 10, d);

  const reset = await body(
    await worker.fetch(req('/api/admin/reset', { method: 'POST', headers: { authorization: auth } }), env, {})
  );
  check('重置成功', reset.ok === true, reset);
  const stats = (await body(await worker.fetch(req('/api/stats'), env, {}))).stats;
  check('重置后提交数归零', stats.totalSubmissions === 0, stats.totalSubmissions);
}

// 7. 静态资源
console.log('\n[7] 静态资源托管');
{
  const res = await worker.fetch(req('/'), env, {});
  const text = await res.text();
  check('首页返回 HTML', res.status === 200 && text.includes('咩咩食堂'), res.status);
}

console.log(`\n===== 结果：通过 ${pass}，失败 ${fail} =====`);
process.exit(fail === 0 ? 0 : 1);
