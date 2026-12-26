// ─────────────────────────────────────────────────────────────
//  motion.js  スマホを上へふる動きを、加速度センサーで読む
//  iPhone は、ボタンを押して許可してもらわないとセンサーが使えない。使えない端末ではボタンで遊ぶ
// ─────────────────────────────────────────────────────────────
const D = typeof window !== 'undefined' ? window.DeviceMotionEvent : null;
export class Motion {
  constructor() { this.state = D ? 'wait' : 'none'; this.v = 0; this.up = 0; this.last = 0; this.hit = -1e9; this.g = null; this.f = e => this.read(e); }
  /** 許可を聞くボタンが要るか */
  get ask() { return !!D && typeof D.requestPermission === 'function' && this.state === 'wait'; }
  get on() { return this.state === 'on'; }
  /** センサーを使いはじめる。戻り値 true=使える。iPhone では、かならずボタンを押した時に呼ぶ */
  async start() {
    if (this.state === 'on') return true; if (!D) return false; if (typeof D.requestPermission === 'function') { let r; try { r = await D.requestPermission(); } catch { r = 'denied'; } if (r !== 'granted') { this.state = 'denied'; return false; } }
    removeEventListener('devicemotion', this.f); addEventListener('devicemotion', this.f); this.n = 0; for (let i = 0; i < 16 && !this.n; i++) await new Promise(r => setTimeout(r, 60)); if (!this.n) { removeEventListener('devicemotion', this.f); this.state = 'none'; return false; } this.state = 'on'; return true;
  }
  stop() { removeEventListener('devicemotion', this.f); if (this.state === 'on') this.state = 'wait'; this.on2 = null; }
  /** 重力の向きから「上」を求めて、上向きの速さを足し合わせる。機種で符号が逆でも、かけ算なので同じ結果になる */
  read(e) {
    const q = e.accelerationIncludingGravity; if (!q || q.x == null) return; const now = performance.now(), dt = Math.min(.05, Math.max(.004, (now - this.last) / 1000)); this.last = now; let a = e.acceleration, gx, gy, gz; this.n = (this.n || 0) + 1;
    if (a && a.x != null) { gx = q.x - a.x; gy = q.y - a.y; gz = q.z - a.z; } else { const g = this.g ||= [q.x, q.y, q.z], k = 1 - Math.exp(-dt / .5); g[0] += (q.x - g[0]) * k; g[1] += (q.y - g[1]) * k; g[2] += (q.z - g[2]) * k; [gx, gy, gz] = g; a = { x: q.x - gx, y: q.y - gy, z: q.z - gz }; }
    const l = Math.hypot(gx, gy, gz); if (l < 3) return; const up = (a.x * gx + a.y * gy + a.z * gz) / l; this.up += (up - this.up) * .6; this.v = this.v * Math.exp(-dt / .30) + (Math.abs(up) > .6 ? up * dt : 0); this.pk = Math.max(this.v, (this.pk || 0) * Math.exp(-dt / .25));
    if (this.v > .62 && up > 1.5 && now - this.hit > 480) { this.hit = now; this.swing?.(now); }          // 上へ動きはじめて、勢いがついた瞬間
  }
  /** いまのふりの強さ（0〜1）：画面の目もりに使う */
  get level() { return Math.min(1, Math.max(0, (this.pk || 0) / 1.6)); }
}
