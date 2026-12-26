// ─────────────────────────────────────────────────────────────
//  pack.js  800m走・1000m障害の計算：体力・風よけ・位置取り・接触、CPU の駆け引き
//    s … 1レーンの長さで、フィニッシュラインから数えた位置（800m走は 0〜800、1000m障害は 200〜1200）
//    o … 内側の線から外への横のずれ（m）
//  画面表示にはいっさい依存しない（テストしやすくするため）
// ─────────────────────────────────────────────────────────────
import { rng } from './rng.js';
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const R1 = 36.8, ARC = Math.PI * R1, STR = 84.39, LAP = 400, BREAK = ARC, KICK = 800 - STR - 4;
export const BODY = { side: .64, len: .98 };                    // 体の幅（ひじまで）と前後の長さ
export const radius = k => k === 1 ? R1 : 36.5 + (k - 1) * 1.22 + .20;
/** レーン k の出発位置（曲走路の分だけ前に出る）と、走る線の横のずれ */
export const startS = k => ARC * (radius(k) - R1) / radius(k), laneO = k => radius(k) - R1 + (k > 1 ? .14 : .22);
export const onCurve = s => { const q = ((s % LAP) + LAP) % LAP; return q < ARC || (q >= ARC + STR && q < 2 * ARC + STR); };
/** 競技者の力：vc=楽に保てる速さ dp=それより速く走れる貯金（m） */
export const PLAYER = { vc: 6.46, dp: 166 }, PLAYER_SC = { vc: 5.56, dp: 128 };
/** 障害の位置：最初の半周は置かず、そのあと1周に5台（4つ目が水濠） */
export const BARS = [430, 510, 590, 670, 750, 830, 910, 990, 1070, 1150].map((s, i) => ({ i, s, w: i % 5 === 3 }));
export const TAKE = 1.55, LAND = 1.40, WLAND = [2.35, 2.75, 3.10, 3.40], BARW = 3.9;       // ふみきり（障害の手前）・着地（向こう側）・水濠の着水（できばえ別）・障害の幅
/** 種目ごとのコース：s0=スタート len=ゴール brk=内側へ寄ってよい所 kick=左右タップに切りかわる所 max=外側の限り */
export const COURSE = {
  800: { s0: 0, len: 800, brk: BREAK, kick: KICK, me: PLAYER, start: k => startS(k) - .35, o0: laneO, max: () => 9.2 },
  sc: { s0: 200, len: 1200, brk: 200, kick: 1200 - STR - 3, me: PLAYER_SC, bars: BARS, start: k => 199.65 + ((k - 1) * 1.08) ** 2 * .010, o0: k => .35 + (k - 1) * 1.08, max: s => { const b = BARS.find(b => b.s + 1 > s); return b ? 3.45 + 2.1 * smooth(7, 24, b.s - s) + (s < 400 ? 3.6 * smooth(36, 90, b.s - s) : 0) : 9.2; } },
};

export class Body {
  constructor(o = {}) { Object.assign(this, { s: 0, o: 0, v: 0, vo: 0, W: 1, vc: PLAYER.vc, dp: PLAYER.dp, C: COURSE[800], bi: 0, air: null, evt: null, jq: null, want: 7.6, steer: 0, lane: 1, free: false, boost: 0, draft: 0, block: null, boxed: false, hit: null, cd: 0, lean: 0, t: 0, ph: 0, maxV: 0, ac: 0, tough: .5 }, o); this.s = this.C.start(this.lane); this.o = this.C.o0(this.lane); this.cR = radius(this.lane); }
  /** いまの体力で出せる最高の速さ */
  top() { const b = this.vc * (.93 - .14 * this.ac); return b + (8.9 - b) * smooth(-.01, .15, this.W) + this.boost * (1 - .5 * this.ac); }
  get cad() { return 2.72 + clamp(this.v, 0, 9.5) * .085 + this.boost * .5; }
  // ── 障害 ──
  /** つぎに越える障害 */
  get bar() { return this.C.bars?.[this.bi]; }
  /** ふみきりまでの秒数（なければ null） */
  get toBar() { const b = this.bar; return b && !this.air ? (b.s - TAKE - this.s) / Math.max(3, this.v) : null; }
  /** 跳ぶ。j=できばえ 0〜3（0は、足をかけてやっと越える） */
  jump(j) { const b = this.bar; if (!b || this.air) return; this.bi++; this.jq = null; this.air = { b, j, s0: this.s, s1: b.s + (b.w ? WLAND[j] : LAND), u: 0 }; this.v *= 1 - [.48, .12, .035, .008][j]; this.W -= [.045, .018, .008, .004][j]; this.evt = { k: 'up', b, j }; }
  /** 障害の手前では、右足でふみきれるように歩数を少しだけ合わせる */
  sync() { const t = this.toBar; if (t == null || t > 2.2 || t < .05) return 1; const n = t * this.cad * .5, e = this.ph + n, k = Math.round(e - .5) + .5; return clamp((k - this.ph) / Math.max(.1, n), .86, 1.14); }
  land() { const { b, j } = this.air; this.air = null; if (b.w) { this.v *= 1 - [.34, .20, .10, .045][j]; this.W -= [.03, .016, .008, .004][j]; } this.ph = .02; if (!j) this.stun = .9; this.evt = { k: 'land', b, j }; }
  /** このまま走ると、ゴールで体力がどれだけ残るか（マイナス＝もたない） */
  forecast() { const e = this.eff(), c = e - this.vc + 1.25 * Math.max(0, e - 7.9) ** 2, T = Math.max(0, this.C.len - this.s) / Math.max(3, this.v), n = this.C.bars ? this.C.bars.length - this.bi : 0; return this.W - c / this.dp * T - n * .024; }
  eff() { return this.v - .32 * this.draft - this.boost * .85; }
  step(dt, others, go) {
    this.t += dt; this.cd = Math.max(0, this.cd - dt); if (this.stun > 0) this.stun -= dt; if (!go) { this.v += (this.stop ? (0 - this.v) * (1 - Math.exp(-dt * .9)) : 0); }
    // まわりを見る
    let ahead = null, gap = 9, dr = 0, push = 0, dv = 0, con = null; const free = this.free || (this.free = this.s >= this.C.brk);
    if (free) for (const q of others) {
      const ds = q.s - this.s, dO = q.o - this.o, a = Math.abs(dO); if (ds > 4.2 || ds < -2.5 || q.out) continue; if (ds > .35 && a < .60) { const g = ds; if (g < gap) { gap = g; ahead = q; } } if (ds > .7 && ds < 3.6 && a < .75) dr = Math.max(dr, (1 - smooth(1.6, 3.6, ds)) * (1 - smooth(.35, .75, a)));
      if (Math.abs(ds) < BODY.len && a < BODY.side) { const dir = a < .02 ? (ds > 0 ? 1 : -1) : -Math.sign(dO), mine = Math.max(0, -dir * this.steer), his = Math.max(0, dir * (q.vo || 0) / 1.3), dep = BODY.side - a, share = (1 + his * 1.2) / (2 + his * 1.2 + mine * 1.2); push += dir * dep * share; const cl = Math.max(0, dir * ((q.vo || 0) - this.vo)); if (!con || cl > con.cl) con = { dir, cl, dep, q, mine }; }
    }
    this.draft += (dr - this.draft) * (1 - Math.exp(-dt * 3)); this.block = ahead && gap < 1.75 ? { q: ahead, gap } : null;
    if (go && this.air) { this.v *= 1 - .05 * dt; const e = this.eff(), vc = this.vc * (1 - .12 * this.ac); this.W = clamp(this.W - (e - vc) * (e < vc ? .55 : 1) / this.dp * dt * (this.save || 1), -.02, 1); }
    else if (go) {
      let to = Math.min(this.want + this.boost, this.top()); if (this.block) to = Math.min(to, Math.max(2.5, ahead.v + (gap - 1.12) * 2.6)); if (!free && this.s < 0) to = Math.min(to, 9);
      const a = clamp((to - this.v) * 2.4, -2.6, (2.9 + this.boost * .8) * Math.max(.12, 1 - this.v / 9.9)) * (this.stun > 0 ? .3 : 1); this.v = Math.max(0, this.v + a * dt); const e = this.eff(), vc = this.vc * (1 - .12 * this.ac), cost = (e - vc) * (e < vc ? .55 : 1) + 1.25 * Math.max(0, e - 7.9) ** 2 + Math.max(0, a) * this.v / 9;
      this.W = clamp(this.W - cost / this.dp * dt * (this.save || 1), -.02, 1); this.ac = clamp(this.ac + dt * (this.W < .07 ? .05 : -.012), 0, 1); this.maxV = Math.max(this.maxV, this.v);
    }
    // 横の動きと接触
    const vt = free ? this.steer * (this.air ? .35 : 1.45) * clamp(this.v / 6, .2, 1) : 0; this.vo += (vt - this.vo) * (1 - Math.exp(-dt * 6)); this.o += this.vo * dt;
    if (con) { this.o += push * (1 - Math.exp(-dt * 11)); this.v -= con.dep * .55 * dt * 3; this.W -= (.006 + .012 * con.mine) * dt; if (this.cd <= 0 && (con.cl > .22 || con.dep > .13)) { const str = clamp(.35 + con.cl * .8 + con.dep * 1.6, .35, 1); this.hit = { dir: con.dir, str, q: con.q, held: con.mine > .35 }; this.cd = 1.5; if (con.mine < .35) { this.v -= .20 * str; this.o += con.dir * .10 * str; } } this.lean += (con.dir * -.55 - this.lean) * (1 - Math.exp(-dt * 9)); } else this.lean += (0 - this.lean) * (1 - Math.exp(-dt * 6));
    if (free) { if (this.o < 0) { this.o = 0; this.vo = Math.max(0, this.vo); } const mx = this.C.max(this.s); if (this.o > mx) { this.o += Math.max(-2.2 * dt, mx - this.o); this.vo = Math.min(0, this.vo); } }
    const cv = onCurve(this.s), r = free ? R1 + this.o : this.cR; this.s += Math.sqrt(Math.max(0, this.v * this.v - this.vo * this.vo)) * (cv ? R1 / r : 1) * dt; if (this.air) { const a = this.air; a.u = clamp((this.s - a.s0) / (a.s1 - a.s0), 0, 1); if (a.u >= 1) this.land(); } else this.ph = (this.ph + (this.v > .3 ? this.cad * .5 * dt * this.sync() : 0)) % 1; return this;
  }
}

// ───────── CPU ─────────
const CSC = { lv: { weak: [186, 5], mid: [175.5, 3.4], strong: [168, 2.3], world: [162, 1.3] }, q: { weak: [.10, .45, .85], mid: [.04, .24, .72], strong: [.02, .13, .55], world: [0, .04, .34] } };
export const STYLE = ['逃げ', '先行', '差し', '追いこみ'];
const LV = { weak: [116.5, 3.5], mid: [109.8, 2.4], strong: [106.2, 1.6], world: [103.2, 1.1] };
/** 1000m障害の CPU */
function makeSc(seed, lv, lane, i) {
  const r = rng(seed), [T0, sd] = CSC.lv[lv] || CSC.lv.mid, T = T0 + (r() + r() - 1) * sd, style = [0, 1, 2, 3, 1, 2, 3, 2][(i + (r() * 2 | 0)) % 8], dp = [112, 120, 128, 135][style] + r() * 6, avg = 1000 / (T - 2.2), vc = avg - (dp * .84) / T, b = new Body({ lane, vc, dp, C: COURSE.sc, tough: .35 + r() * .65 });
  return Object.assign(b, { cpu: true, T, style, react: .14 + r() * .10, avg, aim: .1 + r() * .12, seedR: r, think: r() * .1, fight: 0, long: [0, 230, 175, 150][style] + r() * 40, jt: CSC.q[lv] || CSC.q.mid });
}
export function makeCpu(seed, lv, lane, i, n, ev) {
  if (ev === 'sc') return makeSc(seed, lv, lane, i);
  const r = rng(seed), [T0, sd] = LV[lv] || LV.mid, T = T0 + (r() + r() - 1) * sd, style = [0, 1, 2, 3, 1, 2, 3, 2][(i + (r() * 2 | 0)) % 8], dp = [138, 150, 160, 170][style] + r() * 8, vc = (800 - dp * .93) / (T - 2.6), b = new Body({ lane, vc, dp, tough: .35 + r() * .65 });
  return Object.assign(b, { cpu: true, T, style, react: .14 + r() * .10, avg: 800 / (T - .9), aim: .1 + r() * .12, seedR: r, think: r() * .1, fight: 0, long: [0, 230, 175, 150][style] + r() * 40 });
}
/** CPU の判断（1秒に10回） */
export function think(b, all, t) {
  const s = b.s, C = b.C, left = C.len - s, k = (s - C.s0) / (C.len - C.s0), L = all.filter(q => !q.out), lead = L.reduce((m, q) => q.s > m.s ? q : m, b), rank = 1 + L.filter(q => q !== b && q.s > s).length, gl = lead.s - s; if (s < C.brk) { b.want = b.avg * (b.style === 0 ? 1.07 : 1.045); b.steer = 0; return; }
  // どの速さで行くか
  const nb = C.bars ? (C.bars.length - b.bi) * .024 : 0, fc = q => b.W - nb - (q - .32 * b.draft - b.vc) / b.dp * left / q, even = (() => { let a = 5, c = 9.6; for (let i = 0; i < 12; i++) { const m = (a + c) / 2; fc(m) > .07 ? a = m : c = m; } return a; })(); let w;
  if (left < b.long) w = Math.min(9, even + .10 + (left < 110 ? .25 : 0)); else if (b.style === 0) w = b.avg * (k < .3 ? 1.035 : k < .525 ? .995 : .985); else { const slot = [0, 2.2, 5.5, 9.5][b.style]; w = lead === b ? b.avg * .97 : lead.v + clamp((gl - slot) * .085, -.45, .5); w = Math.min(w, even + (k < .5 ? .16 : .09)); w = Math.max(w, b.avg * .955); }
  if (b.fight > 0) { b.fight -= .1; w += .30; } b.want = w;
  // どこを走るか
  const near = (o, a, c, x = .62) => L.find(q => q !== b && q.s - s > a && q.s - s < c && Math.abs(q.o - o) < x); let aim = b.aimO ?? b.o; const f = b.block?.q, slow = f && (f.v < w - .04 || b.block.gap < 1.15) && b.block.gap < 2.2, alongside = L.find(q => q !== b && Math.abs(q.s - s) < 1.0 && q.o > b.o + .1 && q.o - b.o < 1.15); b.boxed = !!(slow && alongside);
  if (slow && !alongside) { const o2 = f.o + .82; if (!near(o2, -1.2, 1.7)) { aim = o2; b.passT = t; } else { const o3 = o2 + .85; if (!near(o3, -1.2, 1.7) && left < 330) { aim = o3; b.passT = t; } } }
  else if (!slow) { const inn = b.aim; if (b.o > inn + .12) { const st = Math.max(inn, b.o - .7); if (!near(st, -1.35, 1.25, .60) && !(L.some(q => q !== b && q.s > s && q.s - s < 2.6 && Math.abs(q.o - st) < .5 && q.v < w - .1))) aim = st; else if (!near(b.o, .2, 2)) aim = b.o; } else aim = inn; }
  if (slow && alongside && left < 260 && b.tough > .6) aim = b.o + .35;                     // 包まれたら、力で外へ
  b.aimO = aim; b.steer = clamp((aim - b.o) * 2.2, -1, 1); if (b.cd > 1.0 && b.hit) b.steer = clamp(b.steer - b.hit.dir * b.tough * .7, -1, 1);
  // 横に並ばれたら、抜かせまいとする
  if (b.fight <= 0 && left > 60 && L.some(q => q !== b && Math.abs(q.s - s) < .8 && q.o > b.o + .3 && q.o - b.o < 1.3 && q.v > b.v + .05) && b.W > .25 && b.seedR() < .05 + .10 * b.tough) b.fight = 1.6 + b.seedR() * 2;
}
/** CPU 全員を dt 進める。all には人の選手（{s,o,v,vo}）も入れる */
export function stepCpus(cpus, all, dt, g) { for (const b of cpus) { if (b.done) { b.want = 2.4; b.stopT = (b.stopT || 0) + dt; b.v += ((b.stopT > 5 ? 0 : 2.6) - b.v) * (1 - Math.exp(-dt / 1.5)); b.s += b.v * dt; b.ph = (b.ph + (b.v > .3 ? b.cad * .5 * dt : 0)) % 1; continue; } b.think -= dt; if (b.think <= 0) { b.think = .1; think(b, all, g); } if (b.C.bars && !b.air && b.toBar != null && b.toBar <= 0) { const x = b.seedR() + (b.W < .1 ? -.12 : 0), q = b.jt; b.jump(x < q[0] ? 0 : x < q[1] ? 1 : x < q[2] ? 2 : 3); } const N = b.C.len; b.step(dt, all.filter(q => q !== b), g >= b.react); if (b.s >= N && !b.done) { b.done = g - (b.s - N) / Math.max(1, b.v); } } }
