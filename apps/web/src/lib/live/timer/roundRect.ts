/**
 * iPhone iOS 15 以前的 Safari 畫布沒有 roundRect，倒數動畫一畫就出錯。
 * 沒有的話補一個簡單版（四個角同樣圓），新版瀏覽器用它自己的。
 */
type Ctx = CanvasRenderingContext2D & { roundRect?: unknown };
const proto =
  typeof CanvasRenderingContext2D === 'undefined' ? null : (CanvasRenderingContext2D.prototype as Ctx);
if (proto && typeof proto.roundRect !== 'function') {
  proto.roundRect = function (
    this: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r = 0,
  ) {
    const rr = Math.max(0, Math.min(Number(r) || 0, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + rr, y);
    this.arcTo(x + w, y, x + w, y + h, rr);
    this.arcTo(x + w, y + h, x, y + h, rr);
    this.arcTo(x, y + h, x, y, rr);
    this.arcTo(x, y, x + w, y, rr);
    this.closePath();
  };
}
export {};
