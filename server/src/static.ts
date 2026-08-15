/**
 * Static assets served by the wrapper itself: the login page and, later, the
 * injected mobile.css / mobile.js under /__wrapper/*.
 */

import type { ServerResponse } from 'node:http'
import type { WrapperConfig } from './config.js'

/** URL prefix for wrapper-owned static assets. */
export const STATIC_PREFIX = '/__wrapper'

/** Whether a request path belongs to wrapper-owned static assets. */
export function isWrapperStaticPath(pathname: string): boolean {
  return pathname.startsWith(`${STATIC_PREFIX}/`)
}

/**
 * Serve one wrapper-owned static asset.
 * @param pathname - the request path under {@link STATIC_PREFIX}.
 * @param res - the browser response.
 * @param config - wrapper configuration.
 */
export function serveWrapperStatic(
  pathname: string,
  res: ServerResponse,
  config: WrapperConfig,
): void {
  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' })
  res.end('not found')
}

/** Placeholder login page; replaced by the Vue build output in M2d. */
const LOGIN_PAGE = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>登录 - DeepSeek Harness</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: system-ui, -apple-system, sans-serif; background: #0f1115; color: #e6e8eb;
         display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 16px; }
  form { width: 100%; max-width: 360px; background: #171a21; border: 1px solid #2a2f3a; border-radius: 12px;
         padding: 28px 24px; }
  h1 { margin: 0 0 20px; font-size: 20px; text-align: center; }
  input { width: 100%; margin-bottom: 12px; padding: 12px 14px; font-size: 16px; border-radius: 8px;
          border: 1px solid #2a2f3a; background: #0f1115; color: #e6e8eb; }
  button { width: 100%; padding: 12px 14px; font-size: 16px; border: none; border-radius: 8px;
           background: #4d6bfe; color: #fff; cursor: pointer; }
  button:disabled { opacity: .6; }
  #error { min-height: 20px; margin: 0 0 8px; color: #ff6b6b; font-size: 14px; }
</style>
</head>
<body>
  <form id="login">
    <h1>DeepSeek Harness</h1>
    <input name="username" placeholder="用户名" autocomplete="username" required>
    <input name="password" type="password" placeholder="密码" autocomplete="current-password" required>
    <p id="error" role="alert"></p>
    <button type="submit">登录</button>
  </form>
  <script>
    const form = document.getElementById('login');
    const error = document.getElementById('error');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button');
      button.disabled = true;
      error.textContent = '';
      try {
        const res = await fetch('/login', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            username: form.username.value,
            password: form.password.value,
          }),
        });
        if (res.ok) { location.href = '/'; return; }
        const payload = await res.json().catch(() => ({}));
        error.textContent = (payload && payload.error) || '登录失败';
      } catch (err) {
        error.textContent = '网络错误，请重试';
      } finally {
        button.disabled = false;
      }
    });
  </script>
</body>
</html>`

/** Serve the login page (200, text/html). */
export function serveLoginPage(res: ServerResponse): void {
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'content-length': Buffer.byteLength(LOGIN_PAGE) })
  res.end(LOGIN_PAGE)
}
