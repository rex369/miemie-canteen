/**
 * 后台页面的口令保护：/admin 与 /admin.html 两个入口都走这里。
 * 校验通过后交给 Pages 静态资源返回 admin.html。
 */
import { requireAdmin } from './api.js';

export async function serveAdmin(context) {
  const denied = requireAdmin(context.request, context.env);
  if (denied) return denied;
  const url = new URL(context.request.url);
  url.pathname = '/admin.html';
  return context.env.ASSETS.fetch(new Request(url, context.request));
}
