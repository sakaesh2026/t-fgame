// ─────────────────────────────────────────────────────────────
//  dial.js  指で円をかく操作
//  ふれた所に輪が出て、指を回した向き・速さ・回った数を読む
//  円のまん中は気にしなくてよい：指の「進む向き」が変わった量から、回った量を求める
// ─────────────────────────────────────────────────────────────
const TAU = Math.PI * 2, wrap = a => a - TAU * Math.round(a / TAU), clamp = (x, a, b) => x < a ? a : x > b ? b : x, STEP = 6;
export class Dial {
  constructor() { this.clear(); }
  clear() { this.on = false; this.id = null; this.dir = 0; this.sum = 0; this.A = 0; this.w = 0; this.h = null; this.r = 40; this.x = this.y = this.cx = this.cy = 0; this.t = 0; }
  down(id, x, y, t) { if (this.on) return false; this.clear(); this.on = true; this.id = id; this.x = this.lx = this.cx = x; this.y = this.ly = this.cy = y; this.t = t; return true; }
  /** x,y=画面の位置(px) t=時刻(ms) */
  move(id, x, y, t) {
    if (!this.on || id !== this.id) return; this.x = x; this.y = y; const dx = x - this.lx, dy = this.ly - y, l = Math.hypot(dx, dy); if (l < STEP) return; const h = Math.atan2(dy, dx), dt = Math.max(.004, (t - this.t) / 1000); this.lx = x; this.ly = y; this.t = t;
    if (this.h != null) {
      const d = wrap(h - this.h); if (Math.abs(d) < 2.3) {                       // 急な折り返しは、回ったことにしない
        const v = d / TAU; this.sum += v; this.w += (v / dt - this.w) * (1 - Math.exp(-dt / .10)); if (this.dir) this.A += v * this.dir; if (Math.abs(d) > .04) this.r += (clamp(l / Math.abs(d), 12, 74) - this.r) * (1 - Math.exp(-dt / .25));
        if (!this.dir && Math.abs(this.sum) > .16) { this.dir = Math.sign(this.sum); this.A = this.frac(h); }
      } else this.w *= .4;
    }
    this.h = h; const k = 1 - Math.exp(-dt / .16), s = this.dir || 0, r = Math.max(26, this.r); this.cx += (x - s * Math.sin(h) * r - this.cx) * (s ? k : k * .3); this.cy += (y - s * Math.cos(h) * r - this.cy) * (s ? k : k * .3);
  }
  /** 指の進む向き → 1周の中の位置（0=手前で横へ　.25=上へ進むとき） */
  frac(h) { const a = (this.dir < 0 ? Math.PI - h : h) / TAU; return a - Math.floor(a); }
  /** 1コマごと：指が止まったら、速さを落とす */
  step(dt, now) { if (now - this.t > 70) this.w *= Math.exp(-dt / .13); }
  /** 回る速さ（1秒に何周） */
  get rps() { return Math.max(0, this.w * (this.dir || 1)); }
  /** はなした瞬間：{ d=「上へ進む向き」からのずれ（周。−は早い）, w=速さ } */
  up(id, t) { if (!this.on || id !== this.id) return null; this.on = false; const w = this.rps, A = this.A + Math.min(.12, w * clamp((t - this.t) / 1000, 0, .08)), e = A - .25; return { A, d: e - Math.round(e), w }; }
}
