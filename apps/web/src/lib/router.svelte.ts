/** 極簡路由：用 History API，路徑區分四種畫面（規格第 2 節，不再用 hash 切換）。 */
export type Route =
  | { name: 'home' }
  | { name: 'join'; code: string }
  | { name: 'room'; code: string }
  | { name: 'host'; code: string }
  | { name: 'stage'; code: string }
  | { name: 'design' }
  | { name: 'notfound' };

export function match(path: string): Route {
  const p = path.replace(/\/+$/, '') || '/';
  if (p === '/') return { name: 'home' };
  if (p === '/design') return { name: 'design' };
  const m = p.match(/^\/(j|room|host|stage)\/([A-Za-z0-9]{4,12})$/);
  if (m) {
    const code = m[2]!.toUpperCase();
    const name = m[1] === 'j' ? 'join' : (m[1] as 'room' | 'host' | 'stage');
    return { name, code };
  }
  return { name: 'notfound' };
}

class Router {
  route = $state<Route>(match(location.pathname));
  constructor() {
    addEventListener('popstate', () => (this.route = match(location.pathname)));
  }
  go(path: string, replace = false) {
    if (replace) history.replaceState(null, '', path);
    else history.pushState(null, '', path);
    this.route = match(location.pathname);
    scrollTo(0, 0);
  }
}

export const router = new Router();
