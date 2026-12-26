// ─────────────────────────────────────────────────────────────
//  walker.js  競歩の計算：指が足。画面に置いている間、その足は地面に着いている
//    ロス・オブ・コンタクト … 両方の指が離れた時間が、人の目で見えるほど長い
//    ベント・ニー          … 足を置いて輪が満ちる（体が真上を通る）前に離した＝ひざが曲がった
//  画面表示にはいっさい依存しない（テストしやすくするため）
// ─────────────────────────────────────────────────────────────
import { rng } from './rng.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** loc: 浮いて見える秒数 big: はっきり見える秒数 / knee: 輪の何割で離すと曲がって見えるか / hi,good,ok: 両足が着いている秒数の判定 */
export const LIMIT = { normal: { loc: .060, big: .120, knee: .88, kbig: .62, hi: .085, good: .16, ok: .28 }, easy: { loc: .115, big: .20, knee: .66, kbig: .42, hi: .13, good: .22, ok: .36 } };
const Q = ov => ov >= 0 ? 1 - .85 * clamp((ov - .05) / .28, 0, 1) : -ov < .09 ? 1 - ov * .6 : Math.max(.12, 1.054 - (-ov - .09) * 7.5);

export class Walker {
  constructor({ easy = false } = {}) { this.easy = easy; this.K = easy ? LIMIT.easy : LIMIT.normal; this.reset(); }
  reset() { Object.assign(this, { d: 0, v: 0, ph: 0, p: .45, c: 0, T: .46, fat: 0, on: false, coast: false, t: 0, last: -1, steps: 0, upT: null, pressT: 0, st: .55, bend: 0, maxV: 0, log: [0, 0, 0, 0], locN: 0, kneeN: 0, evt: [], goal: 0 }); this.f = [0, 1].map(() => ({ on: false, t0: 0, ring: .42, ov: null, cnt: false })); }
  /** 輪が満ちるまでの時間（かかとが着いてから、体が足の真上を通るまで）。速いほど短く、疲れるほど長い */
  get ring() { return .42 - .150 * clamp(this.v / 4.9, 0, 1.08) + this.fat * .07; }
  /** 輪の満ち具合 0〜1 */
  fill(s) { const a = this.f[s]; return a.on ? clamp((this.t - a.t0) / a.ring, 0, 1) : 0; }
  start() { this.on = true; this.pressT = this.t; for (const a of this.f) if (a.on) a.t0 = this.t - 1; }
  press(side, off = 0) {
    const t = this.t + off, a = this.f[side], b = this.f[1 - side]; if (a.on) return; Object.assign(a, { on: true, t0: t, ring: this.ring, ov: null, cnt: true }); if (!this.on || this.coast) return;
    const gap = this.upT != null ? t - this.upT : 0, told = this.told; this.upT = null; this.told = false;
    if (side === this.last && !this.easy) { this.p += (.1 - this.p) * .25; this.evt.push({ k: 'same', side }); if (gap > this.K.loc && !told) this.fault('loc', gap > this.K.big ? 1 : .5, side); return; }
    const T = clamp(t - this.pressT, .15, 1.5); this.pressT = t; this.last = side; this.steps++; this.T += (T - this.T) * (this.steps < 3 ? .8 : .42);
    this.goal = Math.ceil(this.ph * 2 - .55) / 2; if ((Math.round(this.goal * 2) & 1) !== side) this.goal += .5; this.evt.push({ k: 'step', side, T });
    if (b.on) a.ov = t; else this.judge(-gap, side, told);                     // もう片方が先に離れていた ＝ 宙に浮いた
  }
  release(side, off = 0) {
    const t = this.t + off, a = this.f[side], b = this.f[1 - side]; if (!a.on) return; a.on = false; if (!this.on || this.coast) { a.cnt = false; return; } const r = (t - a.t0) / a.ring;
    if (b.on) { if (b.ov != null) { this.judge(t - b.ov, 1 - side); b.ov = null; } } else this.upT = t;
    if (a.cnt && r < this.K.knee) this.fault('knee', r < this.K.kbig ? 1 : .5, side); a.cnt = false;
  }
  judge(ov, side, told) {
    const K = this.K, loc = ov < -K.loc, j = loc ? 0 : ov <= K.hi ? 3 : ov <= K.good ? 2 : ov <= K.ok ? 1 : 0; this.log[j]++; this.p += (clamp(Q(ov), 0, 1.06) - this.p) * .26; this.stT = .5 + clamp(ov / (2 * this.T), -.07, .09);
    this.evt.push({ k: 'judge', j, ov, side, loc }); if (loc && !told) this.fault('loc', ov < -K.big ? 1 : .5, side);
  }
  /** sev: .5=少し 1=はっきり */
  fault(type, sev, side) { if (type === 'loc') this.locN++; else { this.kneeN++; this.bendT = Math.max(this.bendT || 0, .5 + sev * .5); this.p += (.55 - this.p) * .10 * sev; } this.evt.push({ k: 'fault', type, sev, side }); }
  update(dt) {
    this.t += dt; if (!this.on) return; const since = this.t - this.pressT;
    if (this.coast) this.v += (this.coastTo - this.v) * (1 - Math.exp(-dt / this.coastTau));
    else {
      let c = 1 / this.T; if (since > this.T * 1.3) c = Math.min(c, 1.15 / since); if (!this.steps) c = 0; this.c += (c - this.c) * (1 - Math.exp(-dt * 8)); const up = this.upT != null ? this.t - this.upT : 0;
      const L = 1.02 + .41 * this.p + .30 * Math.max(0, 2.7 - this.c) - .17 * Math.max(0, this.c - 3.3) - this.fat * .17; let to = this.c * L; if (since > .9) to *= Math.max(0, 1 - (since - .9) * 1.5); if (up > .25) to *= .45;
      this.v += (to - this.v) * (1 - Math.exp(-dt / 1.1)); this.fat = clamp(this.fat + dt * (Math.max(0, this.c - 3.42) * .085 - (this.c < 3.3 ? .022 : 0)), 0, 1);
      if (up > this.K.big + .12 && !this.told) { this.told = true; this.fault('loc', 1, this.last); }        // 両方の指が離れたまま
    }
    this.maxV = Math.max(this.maxV, this.v); this.d += this.v * dt; this.st += ((this.stT ?? .55) - this.st) * (1 - Math.exp(-dt * 10)); this.bendT = (this.bendT || 0) * Math.exp(-dt * 1.6); this.bend += (this.bendT - this.bend) * (1 - Math.exp(-dt * 12));
    // 姿勢の位相：足を置いた瞬間に、かかとの接地（左=0 右=.5）がそろうように進める
    const r = this.coast ? Math.max(.4, this.v / 1.35) * .5 : .5 / this.T; if (this.coast) { this.ph += r * dt; return; } if (this.ph < this.goal) this.ph += Math.min(this.goal - this.ph, (r + (this.goal - this.ph) * 13) * dt); else this.ph = Math.min(this.goal + .465, this.ph + r * dt * (since > this.T ? .6 : 1));
  }
  ease(to = 1.2, tau = 1.4) { this.coast = true; this.coastTo = to; this.coastTau = tau; }
  /** たまった出来事を取り出す */
  take() { const e = this.evt; if (!e.length) return e; this.evt = []; return e; }
}

// ───────── CPU ─────────
const LV = { weak: [124, 6, .22], mid: [107, 5, .30], strong: [95, 4, .36], world: [85.5, 2.5, .30] };
/** lap: 400mのタイムを決め打ちするとき（記録ペース） */
export function walkTrace(seed, lv = 'mid', { lap = 0, len = 400 } = {}) {
  const r = rng(seed), [T0, sd, rk] = LV[lv] || LV.mid, want = lap || T0 + (r() + r() - 1) * sd, react = .22 + r() * .18, F = 30, w1 = r() * 6.28, w2 = r() * 6.28, kick = lap ? .02 : r() * .07, fade = lap ? .015 : r() * .05;
  const sim = V => { const rows = []; let d = 0, v = 0, ph = r() * .02, t = 0, fin = null; for (let i = 0; i < F * 260; i++) { const x = d / len, to = V * (1 + .018 * Math.sin(d * .045 + w1) + .012 * Math.sin(d * .11 + w2) + kick * smooth(.74, .86, x) - fade * smooth(.25, .7, x)); rows.push(d, v, ph % 1, 0); if (d >= len && !fin) fin = { t: react + t - (d - len) / v, v }; const go = fin ? 1.1 : to; v += (go - v) * (1 - Math.exp(-1 / F / (fin ? 1.5 : 1.25))); d += v / F; ph += (v / Math.min(1.42, .92 + v * .1)) * .5 / F; t += 1 / F; if (fin && v < 1.2) break; } return { rows, fin }; };
  let a = 2, b = 9, S; for (let i = 0; i < 26; i++) { const m = (a + b) / 2; S = sim(m); if (!S.fin || S.fin.t > want) a = m; else b = m; }
  return { react, F, rows: new Float32Array(S.rows), n: S.rows.length / 4, fin: { ...S.fin }, risk: lap ? 0 : r() * rk, r };
}
export function walkAt(c, t, o = {}) {
  const x = (t - c.react) * c.F; if (x < 0) { o.d = 0; o.v = 0; o.ph = 0; return o; } const i = Math.min(c.n - 2, Math.floor(x)), f = Math.min(1, x - i), R = c.rows, a = i * 4; if (x >= c.n - 2) { const k = (x - (c.n - 2)) / c.F; o.d = R[a] + 1.1 * k; o.v = 1.1; o.ph = (R[a + 2] + k * .5) % 1; return o; }
  o.d = R[a] + (R[a + 4] - R[a]) * f; o.v = R[a + 1] + (R[a + 5] - R[a + 1]) * f; let p = R[a + 6] - R[a + 2]; p -= Math.round(p); o.ph = (R[a + 2] + p * f + 1) % 1; return o;
}
