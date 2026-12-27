/** 極簡路由：用 History API，路徑區分四種畫面（規格第 2 節，不再用 hash 切換）。 */
export type Route =
  | { name: 'home' }
  | { name: 'join'; code: string }
  | { name: 'room'; code: string }
  | { name: 'review'; code: string }
  | { name: 'dashboard' }
  | { name: 'host'; sid: string }
  | { name: 'stage'; sid: string }
  | { name: 'report'; sid: string }
  | { name: 'invite'; token: string }
  | { name: 'admin' }
  | { name: 'guide' }
  | { name: 'design' }
  | { name: 'help' }
  | { name: 'quickstart' }
  | { name: 'demo' }
  | { name: 'privacy' }
  | { name: 'notfound' };

export function match(path: string): Route {
  const p = path.replace(/\/+$/, '') || '/';
  // 舞台顯示「網址/j ＋ 加入碼」，學員只打到 /j 時也要能輸入加入碼
  if (p === '/' || p === '/j' || p === '/room') return { name: 'home' };
  if (p === '/design') return { name: 'design' };
  if (p === '/help') return { name: 'help' };
  if (p === '/help/start') return { name: 'quickstart' };
  if (p === '/host') return { name: 'dashboard' };
  if (p === '/privacy') return { name: 'privacy' };
  if (p === '/demo') return { name: 'demo' };
  if (p === '/admin') return { name: 'admin' };
  if (p === '/admin/guide') return { name: 'guide' };
  let m = p.match(/^\/r\/([A-Za-z0-9]{4,12})$/);
  if (m) return { name: 'review', code: m[1]!.toUpperCase() };
  m = p.match(/^\/(j|room)\/([A-Za-z0-9]{4,12})$/);
  if (m) return { name: m[1] === 'j' ? 'join' : 'room', code: m[2]!.toUpperCase() };
  m = p.match(/^\/host\/(s[A-Za-z0-9]{8,20})\/report$/);
  if (m) return { name: 'report', sid: m[1]! };
  m = p.match(/^\/invite\/([A-Za-z0-9_.-]{20,1024})$/);
  if (m) return { name: 'invite', token: m[1]! };
  m = p.match(/^\/(host|stage)\/(s[A-Za-z0-9]{8,20})$/);
  if (m) return m[1] === 'host' ? { name: 'host', sid: m[2]! } : { name: 'stage', sid: m[2]! };
  return { name: 'notfound' };
}

class Router {
  route = $state<Route>(match(location.pathname));
  private path = location.pathname;
  constructor() {
    // 只換 #目錄 不算換頁（不然說明頁點目錄會整頁重畫、跳回最上面）
    addEventListener('popstate', () => {
      if (location.pathname === this.path) return;
      this.path = location.pathname;
      this.route = match(this.path);
    });
  }
  go(path: string, replace = false) {
    if (replace) history.replaceState(null, '', path);
    else history.pushState(null, '', path);
    this.path = location.pathname;
    this.route = match(this.path);
    scrollTo(0, 0);
  }
}

export const router = new Router();

/** 站內連結：攔截點擊改用 router.go */
export function link(node: HTMLAnchorElement) {
  const onclick = (e: MouseEvent) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    router.go(node.getAttribute('href') ?? '/');
  };
  node.addEventListener('click', onclick);
  return { destroy: () => node.removeEventListener('click', onclick) };
}
