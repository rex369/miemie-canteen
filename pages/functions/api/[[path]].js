/**
 * /api/* 全部接口：复用 Worker 版的 handleApi。
 */
import { handleApi, json } from '../_lib/api.js';

export async function onRequest(context) {
  const url = new URL(context.request.url);
  try {
    return await handleApi(context.request, context.env, url);
  } catch (e) {
    console.error('pages api error:', e && e.stack);
    return json({ ok: false, error: '服务器内部错误' }, 500);
  }
}
