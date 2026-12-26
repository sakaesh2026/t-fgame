// ─────────────────────────────────────────────────────────────
//  engine.js  走りの計算（リズム走・加速・ゾーン）と CPU 選手
//  画面表示にはいっさい依存しない（テストしやすくするため）
// ─────────────────────────────────────────────────────────────
import { rng } from './rng.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

/** 走りのピッチ（歩/秒）。スタートは大きく、スピードが乗ると速く */
export const raceCadence = v => 3.05 + 1.5 * (1 - Math.exp(-Math.max(0, v) / 4.6));
export const JUDGE = ['MISS', 'OK', 'GOOD', 'PERFECT'];
const Q = [.10, .50, .82, 1];
export const ZONE = 8;   // PERFECT がこれだけ続くとゾーン
/** 判定の幅（秒）：[OK, GOOD, PERFECT] */
export const WIN = { normal: [.150, .098, .055], easy: [.24, .17, .10] };

/** 種目ごとの能力値：Vt = lo + (hi-lo)*p */
/** 決まった時刻に1回だけ押す操作の判定。err=ずれ(秒) → 0〜3 */
export const judgeOf = (err, easy) => { const w = WIN[easy ? 'easy' : 'normal'], e = Math.abs(err); return e <= w[2] ? 3 : e <= w[1] ? 2 : e <= w[0] ? 1 : 0; };
/** 判定 → 出来ばえ(0〜1) */
export const qOf = (j, easy) => easy ? [.38, .62, .85, .95][j] : Q[j];
export const SPEC = {
  run:    { lo: 5.0, hi: 11.98, tau: 1.28 },
  relay:  { lo: 5.0, hi: 11.42, tau: 1.25 },
  hurdle: { lo: 4.9, hi: 9.75,  tau: 1.02 },
  lj:     { lo: 4.8, hi: 10.95, tau: 1.22 },
  jav:    { lo: 3.6, hi: 7.7,   tau: 1.15 },
  tj:     { lo: 4.8, hi: 10.9,  tau: 1.22 },
  pv:     { lo: 4.4, hi: 9.75,  tau: 1.24 },
};

export class Runner {
  constructor(kind = 'run', { easy = false, wind = 0, lag = null } = {}) {
    this.k = SPEC[kind]; this.easy = easy; this.wind = wind; this.L = lag || { v: 0, fix: true }; this.reset();
  }
  /** 画面が光ってから指の合図が届くまでの遅れ（秒）を、タップのずれから少しずつ学ぶ。端末がちがっても同じ感覚で PERFECT が出る */
  learn(err) { const L = this.L; if (!L.fix) L.v = clamp(L.v + clamp(err, -.06, .06) * .07, -.03, .09); }
  reset() { this.d = 0; this.v = 0; this.ph = .02; this.p = .55; this.fat = 0; this.streak = 0; this.zone = 0; this.step = 0; this.t = 0; this.credited = -1; this.credQ = 0; this.last = null; this.drive = 1; this.log = [0, 0, 0, 0]; this.maxV = 0; this.on = false; this.coast = false; this.hold = false; this.lt = [-9, -9]; }
  start() { this.on = true; this.v = Math.max(this.v, 1.4); this.ph = .06; this.nextStep = 1; }
  get cad() { return raceCadence(this.v); }
  /** つぎの接地 n（奇数=右足 ph=.5、偶数=左足 ph=0）までの秒数 */
  timeTo(n) { return (n * .5 - this.ph) / (this.cad * .5); }
  /** 足をタップ。side: 0=左 1=右。戻り値 {j:0..3, err} */
  tap(side, off = 0) {
    if (!this.on || this.coast) return null;
    const w = this.easy ? WIN.easy : WIN.normal, lag = this.L.v, T = n => this.timeTo(n) + lag, rush = this.t + off - this.lt[side] < 1.05 / this.cad; this.lt[side] = this.t + off;
    // いちばん近い同じ側の接地をさがす
    let n = Math.round((this.ph - lag * this.cad * .5) * 2); if (!this.easy && (n & 1) !== side) { const a = n - 1, b = n + 1; n = Math.abs(T(a)) < Math.abs(T(b)) ? a : b; }
    const err = off - T(n), e = Math.abs(err);
    if (e > w[0]) { this.fat = Math.min(1, this.fat + .05); return { j: 0, err, waste: true }; }
    if (n <= this.credited) { if (!this.easy) this.fat = Math.min(1, this.fat + .07); return null; }
    let j = e <= w[2] ? 3 : e <= w[1] ? 2 : 1;
    if (!this.easy && rush) { j = 1; this.fat = Math.min(1, this.fat + .05); } else this.learn(err);             // 連打は「OK」どまり
    this.credit(n, j); this.ph -= clamp(err, -.12, .12) * this.cad * .5 * .28;           // 走りがタップに少し寄っていく
    this.last = { j, err, n, t: this.t }; return this.last;
  }
  credit(n, j) {
    for (let k = this.credited + 1; k < n; k++) if (k > 0) this.stepQ(0);
    this.credited = n; this.stepQ(j);
  }
  stepQ(j) {
    let q = Q[j]; if (this.easy) q = clamp(q, .42, .92);
    this.p += (q - this.p) * (q > this.p ? .30 : .24); this.log[j]++;
    if (j === 3) { this.streak++; this.fat *= .82; } else { if (j < 2) this.streak = 0; else this.streak = Math.max(0, this.streak - 2); }
    this.zoneOn = this.streak >= ZONE;
  }
  /** 目標速度 */
  target() { const f = this.k; return f.lo + (f.hi - f.lo) * Math.pow(this.p, 1.05) + this.zone * .28 + this.wind * .052 - this.fat * .75; }
  update(dt) {
    this.t += dt; if (!this.on) return 0;
    const pre = Math.floor(this.ph * 2);
    if (this.coast) { this.v += (this.coastTo - this.v) * (1 - Math.exp(-dt / this.coastTau)); }
    else {
      const w = this.easy ? WIN.easy : WIN.normal, n = Math.floor(this.ph * 2 - (w[0] + Math.max(0, this.L.v)) * this.cad); // もう取り返せない接地＝見逃し
      if (n > this.credited && n > 0) { for (let k = Math.max(1, this.credited + 1); k <= n; k++) this.stepQ(this.easy && this.hold ? 1 : 0); this.credited = n; this.missed = true; }
      this.v += (this.target() - this.v) * (1 - Math.exp(-dt / this.k.tau)); this.zone += ((this.zoneOn ? 1 : 0) - this.zone) * (1 - Math.exp(-dt * 3)); this.fat *= Math.exp(-dt * .55);
    }
    this.maxV = Math.max(this.maxV, this.v); this.d += this.v * dt; this.ph += this.cad * .5 * dt; this.drive = Math.max(0, 1 - this.d / 27) ** 1.15;
    const now = Math.floor(this.ph * 2); return now > pre ? now : 0; // 接地した歩番号
  }
  ease(to = 1.5, tau = 1.6) { this.coast = true; this.coastTo = to; this.coastTau = tau; }
}

// ───────── 110mハードル：1台ごとに「タ・タ・タ・ターン」 ─────────
export const H_FIRST = 13.72, H_GAP = 9.14, H_N = 10, H_TO = 2.10, H_LAND = 1.35;
export const HX = Array.from({ length: H_N }, (_, i) => H_FIRST + H_GAP * i);
const APP = [.6, 1.1, 1.35, 1.5, 1.65, 1.75, 1.85, 1.82], BET = [1.60, 2.10, 1.99];
export const PLAN = (() => { // 接地計画 {x, side(0左1右), jump:台番号|-1, land}
  const a = []; let x = 0; APP.forEach((s, i) => { x += s; a.push({ x, side: i & 1, jump: i === 7 ? 0 : -1 }); });
  for (let h = 0; h < H_N; h++) { let y = HX[h] + H_LAND; a.push({ x: y, side: 0, jump: -1, land: h }); if (h < H_N - 1) BET.forEach((s, i) => { y += s; a.push({ x: y, side: i & 1 ? 0 : 1, jump: i === 2 ? h + 1 : -1 }); }); else for (let i = 0; y < 320; i++) { y += 2.05; a.push({ x: y, side: i & 1 ? 0 : 1, jump: -1 }); } }
  return a;
})();
export class Hurdler extends Runner {
  constructor(o) { super('hurdle', o); }
  reset() { super.reset(); this.i = 0; this.air = null; this.jumped = -1; this.res = []; this.hit = -1; this.stumble = 0; }
  start() { this.on = true; this.v = 1.5; this.i = 0; this.ph = .5; this.prevX = 0; }
  get cadNow() { const c = PLAN[this.i]; return this.v / Math.max(.5, c.x - this.prevX); }
  get next() { return PLAN[this.i]; }
  /** つぎに跳ぶハードルまでの秒数 */
  timeToJump() { for (let k = this.i; k < PLAN.length; k++) if (PLAN[k].jump >= 0) return { t: (PLAN[k].x - this.d) / Math.max(1, this.v), h: PLAN[k].jump }; return null; }
  tap(side, off = 0) {
    if (!this.on || this.coast) return null; const w = this.easy ? WIN.easy : WIN.normal, v = Math.max(1.5, this.v);
    let best = null; for (let k = Math.max(0, this.i - 1); k <= Math.min(PLAN.length - 1, this.i + 1); k++) { const c = PLAN[k]; if (c.jump >= 0 || c.done || (!this.easy && c.side !== side)) continue; const e = (this.d - c.x) / v + off - this.L.v; if (!best || Math.abs(e) < Math.abs(best.e)) best = { k, e }; }
    if (!best || Math.abs(best.e) > w[0]) { this.fat = Math.min(1, this.fat + .04); return { j: 0, waste: true }; }
    if (this.doneTo >= best.k) return null; this.doneTo = best.k; const e = Math.abs(best.e), j = e <= w[2] * 1.15 ? 3 : e <= w[1] * 1.1 ? 2 : 1; this.stepQ(j); this.learn(best.e); return (this.last = { j, err: best.e, t: this.t });
  }
  jump(off = 0) {
    if (!this.on || this.coast || this.air) return null; const n = this.timeToJump(); if (!n || this.jumped >= n.h) return null; const w = this.easy ? [.45, .27, .15] : [.26, .155, .082];
    const real = n.t - off; n.t = real + this.L.v; if (n.t > w[0]) return null; const e = Math.abs(n.t); this.jumped = n.h; const j = e <= w[2] ? 3 : e <= w[1] ? 2 : 1; this.jq = j; this.early = n.t; this.res[n.h] = j; this.last = { j, err: -n.t, t: this.t, jump: true }; if (real <= 0) this.takeoff(n.h, j); this.learn(-n.t); return this.last;
  }
  takeoff(h, j) { this.air = { h, x0: this.d, x1: HX[h] + H_LAND, j, u: 0 }; this.stepQ(j); const loss = [.34, .13, .045, .012][j]; this.v *= 1 - loss; if (j === 0) this.stumble = 1; this.evt = { type: 'takeoff', h, j }; }
  update(dt) {
    this.t += dt; if (!this.on) return 0; let out = 0; const w = this.easy ? WIN.easy : WIN.normal; this.evt = null;
    if (this.coast) this.v += (this.coastTo - this.v) * (1 - Math.exp(-dt / this.coastTau));
    else if (!this.air) { this.v += (this.target() - this.v) * (1 - Math.exp(-dt / this.k.tau)); this.zone += ((this.zoneOn ? 1 : 0) - this.zone) * (1 - Math.exp(-dt * 3)); }
    this.fat *= Math.exp(-dt * .55); this.stumble *= Math.exp(-dt * 2.6); this.maxV = Math.max(this.maxV, this.v); this.d += this.v * dt;
    if (this.air) { const a = this.air; a.u = clamp((this.d - a.x0) / (a.x1 - a.x0), 0, 1); if (!a.hit && a.j === 0 && this.d > HX[a.h] - .25) { a.hit = true; this.evt = { type: 'crash', h: a.h }; } if (!a.hit && a.j === 1 && this.d > HX[a.h]) { a.hit = true; this.evt = { type: 'clip', h: a.h }; } if (this.d >= a.x1) { this.air = null; while (this.i < PLAN.length && PLAN[this.i].x < a.x1 - .01) this.i++; } else return 0; }
    const c = PLAN[this.i]; if (c.jump >= 0) { const late = this.easy ? .0 : .06 + Math.max(0, this.L.v); if (this.jumped >= c.jump && this.d >= c.x) { this.takeoff(c.jump, this.jq); this.prevX = c.x; return this.i + 1; } if (this.d >= c.x + late * this.v) { this.jumped = c.jump; this.res[c.jump] = this.easy ? 1 : 0; this.takeoff(c.jump, this.easy ? 1 : 0); this.missedJump = true; this.prevX = c.x; return this.i + 1; } }
    else if (this.d >= c.x) { out = this.i + 1; this.prevX = c.x; this.ph = (c.side ? .5 : 0) + Math.floor(this.ph) + (c.side ? 0 : 1); this.i++; }
    // 見逃し
    const m = this.i - 1; if (!this.coast && m >= 0 && PLAN[m].jump < 0 && (this.doneTo ?? -1) < m && (this.d - PLAN[m].x) / Math.max(1.5, this.v) > w[0] + Math.max(0, this.L.v)) { this.doneTo = m; this.stepQ(this.easy && this.hold ? 1 : 0); this.missed = true; }
    const n = PLAN[this.i], f = clamp((this.d - this.prevX) / Math.max(.3, n.x - this.prevX), 0, 1); this.gait = ((n.side ? 0 : .5) + f * .5) % 1; this.drive = Math.max(0, 1 - this.d / 20) ** 1.2; return out;
  }
}
/** 走り幅跳びの距離（踏切の速さと角度から） */
export function jumpDistance(v, deg) { const V = v * .91, a = 22 * Math.PI / 180, vx = V * Math.cos(a), vy = V * Math.sin(a), T = (vy + Math.sqrt(vy * vy + 2 * 9.81 * .55)) / 9.81; const q = Math.exp(-(((deg - 22) / 12.5) ** 2)); return { D: (vx * T + .66) * (.80 + .20 * q), T: T * (.86 + .14 * q + Math.max(0, deg - 22) * .008), q }; }
/** やり投げの飛距離（m） */
export function throwDistance(v, deg, glide = .5) { const s = 18.2 + 1.66 * v, a = deg * Math.PI / 180; const r = s * Math.cos(a) / 9.81 * (s * Math.sin(a) + Math.sqrt((s * Math.sin(a)) ** 2 + 2 * 9.81 * 1.8)); return r * (.90 + .13 * glide) * (deg > 42 ? 1 - (deg - 42) * .012 : 1); }

// ───────── CPU 選手（種番号が同じなら全員の画面で同じ走り） ─────────
export const CPU_LV = { weak: { name: 'よわい', p: .44, sp: .10 }, mid: { name: 'ふつう', p: .64, sp: .09 }, strong: { name: 'つよい', p: .84, sp: .07 }, world: { name: '世界レベル', p: .985, sp: .03 } };
export function cpuTrace(kind, seed, lv = 'mid', { wind = 0, len = 100 } = {}) {
  const r = rng(seed), L = CPU_LV[lv] || CPU_LV.mid, p = clamp(L.p + (r() - .5) * 2 * L.sp, .15, 1), react = .125 + r() * .09, fade = r() * .05, e = kind === 'hurdle' ? new Hurdler({ wind }) : new Runner(kind, { wind });
  e.start(); const F = 60, rows = []; let s0 = 0, fin = null; e.stepQ = function () { }; const swing = r() * 6.28; const misses = kind === 'hurdle' ? HX.map(() => { const x = r(); return x < (1 - p) * .30 ? 0 : x < (1 - p) * .9 ? 1 : x < .62 ? 2 : 3; }) : null; const falls = [];
  for (let i = 0; i < F * 40; i++) {
    const g = Math.min(1, e.d / 25); e.p = clamp(p + Math.sin(e.d * .09 + swing) * .025 - fade * Math.max(0, e.d / len - .6) + (g - 1) * .02, .1, 1); e.zoneOn = p > .97 && e.d > 30; e.credited = Math.floor(e.ph * 2) + 1; e.doneTo = 1e9;
    if (misses) { const n = e.timeToJump(); if (n && n.t <= .012 && e.jumped < n.h && !e.air) { e.jumped = n.h; e.jq = misses[n.h]; } }
    if (e.d >= len + (kind === 'run' ? .0 : 0) && !e.coast) { fin = { t: react + i / F - (e.d - len) / e.v, v: e.v }; e.ease(1.6, 1.7); }
    rows.push(e.d, e.v, kind === 'hurdle' ? (e.air ? 10 + e.air.u : (e.gait || 0)) : e.ph % 1, e.drive); e.update(1 / F); if (e.evt && (e.evt.type === 'crash')) falls.push({ t: react + i / F, h: e.evt.h }); if (e.coast && e.v < 1.75) { s0 = i; break; }
  }
  return { react, fin, p, falls, F, rows: new Float32Array(rows), n: rows.length / 4, maxV: e.maxV };
}
export function cpuAt(c, t, o = {}) { // t: 号砲からの秒
  let x = (t - c.react) * c.F; if (x < 0) { o.d = 0; o.v = 0; o.ph = .06; o.drive = 1; o.wait = true; return o; } o.wait = false; const i = Math.min(c.n - 2, Math.floor(x)), f = Math.min(1, x - i), R = c.rows, a = i * 4; if (i >= c.n - 2) { const k = (x - (c.n - 2)) / c.F; o.d = R[a] + 1.6 * k; o.v = 1.6; o.ph = (R[a + 2] % 1 + k * .95) % 1; o.drive = 0; return o; }
  o.d = R[a] + (R[a + 4] - R[a]) * f; o.v = R[a + 1] + (R[a + 5] - R[a + 1]) * f; let p0 = R[a + 2], p1 = R[a + 6]; if ((p0 >= 10) !== (p1 >= 10)) o.ph = p0; else { if (p0 < 10 && p1 < p0 - .5) p1 += 1; o.ph = p0 + (p1 - p0) * f; if (o.ph < 10) o.ph %= 1; } o.drive = R[a + 3]; return o;
}
