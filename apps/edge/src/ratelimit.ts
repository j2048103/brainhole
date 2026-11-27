/** 固定視窗限流：每位參與者每秒最多 N 筆寫入（規格第 6 節）。只在記憶體中，休眠後重置即可。 */
export class RateLimiter {
  private windows = new Map<string, { start: number; count: number }>();
  constructor(
    private readonly limit = 10,
    private readonly windowMs = 1000,
  ) {}

  allow(key: string, now = Date.now()): boolean {
    const w = this.windows.get(key);
    if (!w || now - w.start >= this.windowMs) {
      this.windows.set(key, { start: now, count: 1 });
      if (this.windows.size > 2000) this.prune(now);
      return true;
    }
    if (w.count >= this.limit) return false;
    w.count++;
    return true;
  }

  /** 只看不算：這個 key 目前是否已達上限 */
  blocked(key: string, now = Date.now()): boolean {
    const w = this.windows.get(key);
    return !!w && now - w.start < this.windowMs && w.count >= this.limit;
  }

  private prune(now: number) {
    for (const [k, w] of this.windows) if (now - w.start >= this.windowMs) this.windows.delete(k);
  }
}
