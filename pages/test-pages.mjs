/**
 * Pages 版本地逻辑测试：用模拟 KV 直接调用 Functions，不依赖 Cloudflare 运行时。
 * 运行：node pages/test-pages.mjs
 */
import { onRequest as apiHandler } from './functions/api/[[path]].js';
import { onRequest as adminHandler } from './functions/admin.js';
import { onRequest as adminHtmlHandler } from './functions/admin.html.js';

function makeKV() {
  const store = new Map();
  return {
    async get(k) {
      return store.has(k) ? store.get(k) : null;
    },
    async put(k, v) {
      store.set(k, v);
    }
  };
}

function makeEnv(password) {
  return {
    DB: makeKV(),
    ADMIN_PASSWORD: password,
    ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname;
        return new Response('<h1>static:' + p + '</h1>', {
          status: 200,
          headers: { 'content-type': 'text/html; charset=utf-8' }
        });
      }
    }
  };
}

const ctx = (env, path, opts = {}) => ({ request: new Request('https://miemie.example' + path, opts), env });

let pass = 0,
  fail = 0;
function check(name, cond, detail) {
  if (cond) {
    console.log('  PASS', name);
    pass++;
  } else {
    console.log('  FAIL', name, detail !== undefined ? JSON.stringify(detail) : '');
    fail++;
  }
}
const auth = (pw) => 'Basic ' + Buffer.from(':' + pw).toString('base64');

const env = makeEnv('test-pw');
const r = async (res) => (await res).json();

console.log('API 接口');
{
  const d = await r(apiHandler(ctx(env, '/api/recipes')));
  check('菜谱总数 999', d.count === 999, d.count);
  check('有图菜 40', d.recipes.filter((x) => x.image).length === 40);
}
{
  const d = await r(apiHandler(ctx(env, '/api/recipes?category=eggplant')));
  check('茄子专区筛选', d.count === 40, d.count);
}
{
  const d = await r(apiHandler(ctx(env, '/api/recipes?q=' + encodeURIComponent('咸鸭蛋'))));
  check('搜索有结果', d.count > 0, d.count);
}
{
  const res = await apiHandler(ctx(env, '/api/nothing'));
  check('未知接口 404', res.status === 404);
}
{
  const res = apiHandler(
    ctx(env, '/api/submit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '测试', items: ['eggplant-hongshao'], note: '' })
    })
  );
  const d = await r(res);
  check('提交菜单', d.ok === true && d.submission.itemCount === 1, d);
}
{
  const d = await r(apiHandler(ctx(env, '/api/stats')));
  check('统计更新', d.stats.totalSubmissions === 1, d.stats.totalSubmissions);
}
{
  const body = { dishId: 'eggplant-hongshao', score: 4, clientId: 'C1' };
  const post = () =>
    apiHandler(
      ctx(env, '/api/ratings', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body)
      })
    );
  await r(await post());
  body.score = 2;
  const d = await r(await post());
  check('同人改分不重复计数', d.count === 1 && d.average === 2, d);
}
{
  const res = apiHandler(
    ctx(env, '/api/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: '小咩', content: '好吃！' })
    })
  );
  const d = await r(res);
  check('留言', d.ok === true);
  const list = await r(apiHandler(ctx(env, '/api/messages')));
  check('留言列表', list.total === 1);
}

console.log('后台口令');
{
  const res = await apiHandler(ctx(env, '/api/admin/reset', { method: 'POST' }));
  check('无口令访问后台接口 401', res.status === 401);
  const res2 = apiHandler(ctx(env, '/api/admin/reset', { method: 'POST', headers: { authorization: auth('test-pw') } }));
  const d = await r(res2);
  check('正确口令可重置', d.ok === true);
  const stats = await r(apiHandler(ctx(env, '/api/stats')));
  check('重置后统计归零', stats.stats.totalSubmissions === 0);
}
{
  const res = await adminHandler(ctx(env, '/admin'));
  check('/admin 无口令 401', res.status === 401);
  const html = await (await adminHandler(ctx(env, '/admin', { headers: { authorization: auth('test-pw') } }))).text();
  check('/admin 有口令返回 admin.html', html.includes('static:/admin.html'), html);
  const res2 = await adminHtmlHandler(ctx(env, '/admin.html'));
  check('/admin.html 无口令 401', res2.status === 401);
}

console.log('未配置口令（线上必须拒绝，避免后台裸露）');
{
  const open = makeEnv('');
  const res = await adminHandler(ctx(open, '/admin'));
  check('/admin 未设口令被拒绝', res.status === 503, res.status);
  const res2 = await apiHandler(ctx(open, '/api/admin/reset', { method: 'POST' }));
  check('后台接口未设口令被拒绝', res2.status === 503, res2.status);
}

console.log(`\n通过 ${pass}，失败 ${fail}`);
process.exit(fail ? 1 : 0);
