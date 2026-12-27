/**
 * 讓瀏覽器以為自己在 web 這個網址：網頁請求和 WebSocket 都轉給 local 的本機站，
 * 截圖上的網址和 QR code 才會是好看的網址。
 */
export async function asSite(ctx, web, local) {
  await ctx.route(web + '/**', async (r) => {
    const req = r.request();
    const headers = { ...req.headers() };
    delete headers.origin;
    try {
      const res = await r.fetch({ url: req.url().replace(web, local), headers });
      await r.fulfill({ response: res });
    } catch {
      // 頁面已經關掉
    }
  });
  const ws = (u) => u.replace(/^http/, 'ws');
  await ctx.routeWebSocket(/\/ws\?/, (page) => {
    const up = new WebSocket(page.url().replace(ws(web), ws(local)));
    const queue = [];
    up.onopen = () => queue.splice(0).forEach((m) => up.send(m));
    up.onmessage = (e) => page.send(e.data);
    up.onclose = () => page.close();
    page.onMessage((m) => (up.readyState === 1 ? up.send(m) : queue.push(m)));
    page.onClose(() => up.close());
  });
}
