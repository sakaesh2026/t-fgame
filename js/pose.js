// ─────────────────────────────────────────────────────────────
//  pose.js  選手の姿勢（関節の角度）をつくる
//  「姿勢 = 位相・速度などの数値から決まる関数」なので、
//  通信相手・CPU・リプレイ・写真判定のすべてで同じ動きになる。
//  角度は度。矢状面の角度は「前がプラス」。
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';

const NAMES = ['hipY','hipX','hipZ','pp','py','pr','cp','cy','cr','hp','hy','hr'];
const SIDE = ['cu','cf','sf','sa','sr','el','pn','wf','fc','th','hf','ha','ho','kn','an','to'];
for (const s of ['L','R']) for (const k of SIDE) NAMES.push(k + s);
export const N = NAMES.length;
export const I = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const SI = SIDE.map(k => [I[k + 'L'], I[k + 'R']]);

/** 部分指定から姿勢ベクトルをつくる（指定なしは直立） */
export function P(o = {}, base = null) {
  const a = base ? Float32Array.from(base) : new Float32Array(N);
  if (!base) { a[I.hipY] = -1; a[I.saL] = a[I.saR] = 7; a[I.elL] = a[I.elR] = 12; a[I.fcL] = a[I.fcR] = 25; a[I.thL] = a[I.thR] = 10; a[I.haL] = a[I.haR] = 3; }
  for (const k in o) {
    if (k in I) a[I[k]] = o[k];
    else if (k + 'L' in I) { const v = o[k]; if (Array.isArray(v)) { a[I[k + 'L']] = v[0]; a[I[k + 'R']] = v[1]; } else a[I[k + 'L']] = a[I[k + 'R']] = v; }
  }
  return a;
}
export function mix(out, a, b, t) { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; }
export function mirror(a) { const o = Float32Array.from(a); for (const [l, r] of SI) { o[l] = a[r]; o[r] = a[l]; } for (const k of ['hipX','py','pr','cy','cr','hy','hr']) o[I[k]] = -a[I[k]]; return o; }

const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const lerp = (a, b, t) => a + (b - a) * t;

// 単調な時刻キーの Catmull-Rom 補間（periodic=true で周期2）
function curve(keys, periodic) {
  const n = keys.length;
  return u => {
    if (periodic) u = ((u % 2) + 2) % 2;
    let i = 0; while (i < n - 1 && keys[i + 1][0] <= u) i++;
    const k1 = keys[i], k2 = i + 1 < n ? keys[i + 1] : (periodic ? [keys[0][0] + 2, keys[0][1]] : keys[n - 1]);
    const k0 = i > 0 ? keys[i - 1] : (periodic ? [keys[n - 1][0] - 2, keys[n - 1][1]] : k1);
    const k3 = i + 2 < n ? keys[i + 2] : (periodic ? [keys[(i + 2) % n][0] + 2, keys[(i + 2) % n][1]] : k2);
    const h = k2[0] - k1[0]; if (h <= 1e-6) return k1[1];
    const t = (u - k1[0]) / h, m1 = (k2[1] - k0[1]) / Math.max(1e-6, k2[0] - k0[0]) * h, m2 = (k3[1] - k1[1]) / Math.max(1e-6, k3[0] - k1[0]) * h;
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * k1[1] + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * k2[1] + (t3 - t2) * m2;
  };
}

// 脚の1周期。横軸 0〜1 = 接地中、1〜2 = 空中（スイング）
const SPR = {
  hf: curve([[0,32],[.27,21],[.5,7],[.73,-9],[1,-27],[1.07,-31],[1.15,-23],[1.26,1],[1.36,28],[1.46,52],[1.56,67],[1.64,71],[1.72,67],[1.81,55],[1.9,43]], true),
  kn: curve([[0,20],[.27,33],[.5,36],[.73,27],[1,12],[1.07,27],[1.15,66],[1.26,112],[1.36,130],[1.46,120],[1.56,95],[1.64,78],[1.72,60],[1.81,38],[1.9,21]], true),
  an: curve([[0,-14],[.27,8],[.5,19],[.73,8],[1,-27],[1.07,-32],[1.15,-16],[1.26,0],[1.4,8],[1.6,10],[1.8,4],[1.93,-9]], true),
  to: curve([[0,6],[.4,0],[.75,16],[1,30],[1.1,8],[1.3,0],[1.8,8]], true),
};
const JOG = {
  hf: curve([[0,27],[.25,19],[.5,6],[.75,-8],[1,-20],[1.1,-20],[1.25,-6],[1.42,15],[1.58,33],[1.72,40],[1.86,35]], true),
  kn: curve([[0,12],[.25,34],[.5,38],[.75,28],[1,18],[1.12,48],[1.28,82],[1.44,88],[1.6,66],[1.76,34],[1.9,12]], true),
  an: curve([[0,4],[.2,4],[.5,18],[.75,12],[1,-20],[1.12,-20],[1.35,0],[1.7,6],[1.9,8]], true),
  to: curve([[0,8],[.3,0],[.7,10],[1,26],[1.15,4],[1.7,6]], true),
};
const WLK = {
  hf: curve([[0,24],[.2,18],[.5,3],[.8,-14],[1,-14],[1.2,2],[1.45,22],[1.7,27],[1.9,24]], true),
  kn: curve([[0,4],[.15,14],[.45,7],[.75,8],[1,38],[1.22,62],[1.5,44],[1.75,12],[1.9,3]], true),
  an: curve([[0,2],[.1,-6],[.45,6],[.75,11],[1,-16],[1.2,-6],[1.5,3],[1.9,4]], true),
  to: curve([[0,8],[.2,0],[.75,10],[1,28],[1.2,2],[1.8,6]], true),
};

// 競歩：かかとから、ひざを伸ばしたまま着き、体が真上を通るまで伸ばしておく
const RW = {
  hf: curve([[0,27],[.12,21],[.3,11],[.5,0],[.75,-13],[.92,-20],[1,-22],[1.1,-19],[1.25,-4],[1.45,22],[1.62,37],[1.78,39],[1.9,33]], true),
  kn: curve([[0,1],[.12,0],[.3,-3],[.5,-4],[.66,0],[.82,11],[1,38],[1.12,66],[1.3,92],[1.45,93],[1.6,70],[1.76,35],[1.9,8]], true),
  an: curve([[0,12],[.1,-2],[.22,-7],[.4,2],[.62,10],[.82,8],[1,-17],[1.1,-20],[1.3,-3],[1.55,8],[1.8,14]], true),
  to: curve([[0,16],[.12,4],[.3,0],[.7,6],[.88,20],[1,30],[1.12,8],[1.4,2],[1.75,12]], true),
};

/** 走速度(m/s) → 1秒あたりの歩数（ピッチ） */
export function cadence(v) { return v < 1.2 ? 1.7 + v * .12 : clamp(1.845 + (v - 1.2) * .33 - Math.max(0, v - 6.5) * .085, 1.7, 5.2); }
/** 接地している割合 */
export function stanceFrac(v, drive = 0) { return clamp(lerp(lerp(.60, .36, smooth(1.2, 3.2, v)), .225, smooth(3.5, 9.5, v)) + drive * .07, .2, .62); }

const cos2 = x => Math.cos(x * Math.PI * 2), sin2 = x => Math.sin(x * Math.PI * 2);
const tmpA = new Float32Array(N), tmpB = new Float32Array(N), tmpC = new Float32Array(N);

/** 走りの姿勢。ph=周期の位相(0:左足の接地, 0.5:右足の接地) v=速度 drive=加速姿勢0〜1 fat=力み0〜1 */
export function runPose(out, ph, v, drive = 0, fat = 0) {
  const st = stanceFrac(v, drive), kj = smooth(1.3, 3, v), ks = Math.max(smooth(3.8, 8.5, v), drive * smooth(.3, 2, v));
  out.fill(0);
  for (let s = 0; s < 2; s++) {
    let p = ph + s * .5; p -= Math.floor(p);
    const u = p < st ? p / st : 1 + (p - st) / (1 - st);
    const g = k => { const a = WLK[k](u), b = JOG[k](u), c = SPR[k](u); return lerp(lerp(a, b, kj), c, ks); };
    let hf = g('hf'), kn = g('kn'), an = g('an'), to = g('to');
    if (drive > 0) {               // スタート直後：低く、ピストンのように押す
      const sw = u > 1 ? Math.sin((u - 1) * Math.PI) : 0;
      const td = u <= 1 ? Math.pow(1 - u, 1.3) : smooth(1.62, 2, u);   // 接地の瞬間は脛を前に倒す
      kn += drive * (td * 40 - sw * 26); hf += drive * (sw * 8 + td * 3); an += drive * (td * 24 + (u > 1 ? 5 : 0));
    }
    out[I.hfL + s * 16] = hf; out[I.knL + s * 16] = Math.max(2, kn); out[I.anL + s * 16] = an; out[I.toL + s * 16] = to;
    out[I.haL + s * 16] = lerp(3, .6, ks); out[I.hoL + s * 16] = lerp(5, 2, ks);
    // 腕：同じ側の脚と逆に振る
    const amp = lerp(lerp(14, 26, kj), 50, ks) + drive * 9, mid = lerp(lerp(1, -9, kj), -11, ks) + drive * 10;
    const c = cos2(p - st * .96), d = sin2(p - st * .96);
    out[I.sfL + s * 16] = mid + amp * c;
    out[I.elL + s * 16] = lerp(lerp(16 + 8 * c, 92 + 7 * c, kj), 93 + 13 * c * c * (c > 0 ? 1.1 : .5) - 17 * Math.max(0, d) * (1 - Math.abs(c)) + 9 * Math.max(0, -d) * (1 - Math.abs(c)), ks);
    out[I.saL + s * 16] = lerp(8, 15 - 6 * c, Math.max(kj, ks)) + fat * 6;
    out[I.srL + s * 16] = lerp(4, 17 + 11 * c, Math.max(kj, ks));
    out[I.pnL + s * 16] = lerp(8, 4 + 10 * c, ks); out[I.wfL + s * 16] = 3 + 5 * d;
    out[I.fcL + s * 16] = lerp(28, 19 + fat * 55, ks); out[I.thL + s * 16] = lerp(8, -8 + fat * 26, ks);
    out[I.cuL + s * 16] = 1 + 2.5 * c * ks + fat * 9; out[I.cfL + s * 16] = 7 * c * Math.max(kj * .5, ks);
  }
  const w = cos2(ph - st), sw = lerp(lerp(3.5, 5, kj), 8, ks);       // 骨盤と肩のひねり
  out[I.py] = sw * w; out[I.cy] = -sw * 1.7 * w;                     // 右脚が前 → 骨盤は左へ回る
  out[I.pr] = lerp(2.5, 3.6, ks) * cos2(ph - st * .5); out[I.cr] = -out[I.pr] * .8;
  const lean = lerp(lerp(2, 6, kj), 8, ks);
  out[I.cp] = lean + drive * 36 + 1.5 * cos2(2 * (ph - st * .5)); out[I.pp] = lerp(3, 9, ks) + drive * 33;
  out[I.hp] = lerp(2, 1, ks) + drive * 30 + fat * -7; out[I.hy] = 0; out[I.hr] = 0; out[I.hipY] = -1;
  return out;
}
/** 競歩の姿勢。ph=周期の位相(0:左かかと, .5:右かかと) st=片足が接地している割合（.5より大きい=両足が着く時間がある） bend=ひざの曲がり0〜1 */
export function walkPose(out, ph, v, st = .53, bend = 0, fat = 0) {
  out.fill(0); const k = clamp((v - 2) / 2.6, .25, 1.12), a = lerp(.72, 1, clamp(k, 0, 1));
  for (let s = 0; s < 2; s++) {
    let p = ph + s * .5; p -= Math.floor(p); const u = p < st ? p / st : 1 + (p - st) / (1 - st), i = s * 16;
    const early = u < 1 ? Math.exp(-(((u - .22) / .26) ** 2)) : u > 1.86 ? (u - 1.86) / .14 * .55 : 0;
    out[I.hfL + i] = RW.hf(u) * a + bend * early * 13; out[I.knL + i] = RW.kn(u) * (u > .7 ? lerp(.86, 1, k) : 1) + bend * early * 30; out[I.anL + i] = RW.an(u) + bend * early * 12; out[I.toL + i] = RW.to(u);
    out[I.haL + i] = -1.2; out[I.hoL + i] = 1.5;
    const c = cos2(p - .50), d = sin2(p - .50);                      // 腕は同じ側の脚と逆：ひじは直角、手は胸の前を低く通る
    out[I.sfL + i] = -14 + 37 * k * c; out[I.elL + i] = 84 + 9 * c; out[I.saL + i] = 15 - 5 * c + fat * 5; out[I.srL + i] = 25 + 14 * c;
    out[I.pnL + i] = 8 + 10 * c; out[I.wfL + i] = 2 + 4 * d; out[I.fcL + i] = 58 + fat * 18; out[I.thL + i] = 14; out[I.cuL + i] = 1 + 3 * c + fat * 7; out[I.cfL + i] = 7 * c;
  }
  const w = cos2(ph - .5); out[I.py] = 19 * k * w; out[I.cy] = -15 * k * w;           // 腰を大きく回して歩幅をかせぐ
  out[I.pr] = 8.5 * k * cos2(ph - st * .5); out[I.cr] = -out[I.pr] * .62; out[I.hipX] = 0;                       // 遊んでいる脚の側の腰が下がる
  out[I.pp] = 4; out[I.cp] = 3.5 + 1.2 * k; out[I.hp] = 1 - fat * 6; out[I.hipY] = -1; return out;
}
/** 競歩の姿勢を計算（骨盤の高さまで決める）。lift=両足が浮いている高さ */
export function solveWalk(rig, out, ph, v, st, bend = 0, fat = 0, mod = null, lift = 0) { walkPose(out, ph, v, st, bend, fat); const y = contactY(rig, out) + lift; if (mod) mod(out); out[0] = y * .966 / rig.leg; return out; }
export const runInfo = (ph, v, drive = 0) => { const st = stanceFrac(v, drive); const q = (ph * 2) % 1; return { st, stance: q < st * 2, u: q / (st * 2), fl: (q - st * 2) / (1 - st * 2) }; };

// ───────── 決まった姿勢 ─────────
export const STAND = P({ hf: 1, kn: 3, sf: -2, el: 14, ha: 4, ho: 7, cp: 1, hp: 0 });
export const BREATH = P({ hf: 6, kn: 9, sf: 4, sa: 10, el: 22, ha: 5, ho: 8, cp: 9, pp: 4, hp: 4 });
export const HANDS_KNEES = P({ hipY: -1, hf: 32, kn: 36, an: 4, ha: 8, ho: 8, pp: 32, cp: 58, hp: 38, sf: [58, 58], sa: [6, 6], el: 14, sr: 6, fc: 10 });
export const MARKS = P({ hipY: .585, hipZ: 0, pp: 62, cp: 77, hp: 92, hf: [62, 2], kn: [126, 106], an: [14, -32], to: [30, 48], ha: 3, sf: [80, 80], sa: [9, 9], el: 4, sr: -8, pn: 48, wf: -44, fc: 14, th: -22, cu: 4 });
export const SET = P({ hipY: .815, hipZ: 0, pp: 88, cp: 101, hp: 116, hf: [36, -5], kn: [92, 58], an: [4, -4], to: [32, 40], ha: 3, sf: [101, 101], sa: [8, 8], el: 1, sr: -8, pn: 48, wf: -46, fc: 14, th: -22, cu: 6 });
/** 審判：手を後ろで組んで見る／パドルを上げて示す／旗のように高く示す */
export const JUDGE = P({ hf: [2, -2], kn: [4, 4], ha: 6, ho: 9, cp: 5, hp: 6, sf: [-16, 8], sa: [12, 12], el: [40, 62], sr: [30, 20], fc: [30, 82], th: 20 });
export const JUDGE_UP = P({ hf: [8, -6], kn: [8, 4], ha: 6, ho: 9, cp: 6, hp: 4, cy: 10, sf: [-10, 104], sa: [12, 16], el: [40, 34], sr: [30, 0], pn: [0, 40], fc: [30, 84], th: 24 });
export const WIN = P({ hf: [3, -4], kn: [5, 8], ha: 6, ho: 8, cp: -7, pp: -3, hp: -14, sf: [158, 158], sa: [24, 24], el: [14, 14], pn: 20, fc: [70, 70], cu: 16 });
export const FIST = P({ hf: [10, -6], kn: [14, 10], ha: 6, cp: 4, hp: -4, sf: [36, -20], sa: [16, 12], el: [118, 86], sr: [16, 6], fc: [92, 88], th: 30 });
export const SAD = P({ hf: 4, kn: 8, cp: 16, pp: 5, hp: 34, sf: 2, el: 10, sa: 6 });
export const CLAP0 = P({ hf: 1, kn: 3, ha: 4, ho: 6, sf: 40, sa: 4, sr: 34, el: 88, pn: 20, fc: 8, hp: 0 });
export const CLAP1 = P({ hf: 1, kn: 3, ha: 4, ho: 6, sf: 40, sa: 16, sr: 6, el: 82, pn: 14, fc: 8, hp: 0 });

// ───────── ハードル（左脚リード）  t: 0=踏切 1=着地 ─────────
export const HURDLE = [
  [0,   P({ hf: [84, -31], kn: [92, 7], an: [8, -30], to: [0, 28], ha: [0, 4], cp: 24, pp: 10, hp: 6, cy: 14, py: -10, sf: [-48, 66], el: [92, 58], sa: [16, 8], sr: [16, 22], fc: [20, 14] })],
  [.28, P({ hf: [97, -22], kn: [48, 52], an: [8, -14], ha: [2, 26], cp: 40, pp: 28, hp: 9, cy: 16, py: -8, sf: [-44, 74], el: [88, 26], sa: [18, 5], sr: [16, 12], fc: [20, 10] })],
  [.58, P({ hf: [86, 14], kn: [9, 98], an: [10, 14], ha: [2, 78], ho: [2, 20], cp: 50, pp: 36, hp: 11, cy: 8, py: 4, sf: [-18, 64], el: [84, 30], sa: [16, 20], sr: [16, 10], fc: [20, 12] })],
  [.8,  P({ hf: [58, 58], kn: [5, 106], an: [0, 14], ha: [2, 50], ho: [2, 22], cp: 38, pp: 24, hp: 8, cy: -4, py: 8, sf: [20, 4], el: [90, 66], sa: [12, 30], sr: [18, 10], fc: [20, 14] })],
  [1,   P({ hf: [17, 78], kn: [4, 96], an: [-22, 10], ha: [1, 14], ho: [2, 6], cp: 22, pp: 12, hp: 4, cy: -14, py: 8, sf: [44, -48], el: [94, 92], sa: [9, 18], sr: [22, 14], fc: 20 })],
];
// ───────── 走り幅跳び（右足踏切） t: 0=踏切 1=着地 ─────────
export const LJ = [
  [0,   P({ hf: [80, -30], kn: [88, 6], an: [8, -32], to: [0, 30], cp: 1, pp: 2, hp: -8, py: -6, cy: 10, sf: [-34, 88], el: [80, 84], sa: [18, 14], sr: [12, 14] })],
  [.2,  P({ hf: [36, -34], kn: [34, 44], an: [0, -18], cp: -4, pp: -4, hp: -6, sf: [40, 120], el: [40, 46], sa: [44, 30] })],
  [.42, P({ hf: [-14, -8], kn: [62, 74], an: [-12, -10], cp: -11, pp: -8, hp: -2, sf: [150, 158], el: [24, 24], sa: [28, 26] })],
  [.66, P({ hf: [52, 56], kn: [82, 84], an: [6, 6], cp: 10, pp: 10, hp: 4, sf: [150, 152], el: [16, 16], sa: [18, 18] })],
  [.86, P({ hf: [92, 94], kn: [28, 28], an: [12, 12], cp: 36, pp: 22, hp: 16, sf: [96, 96], el: [10, 10], sa: [14, 14] })],
  [1,   P({ hf: [88, 88], kn: [16, 16], an: [14, 14], cp: 46, pp: 22, hp: 22, sf: [52, 52], el: [10, 10], sa: [16, 16] })],
];
export const LJ_LAND = [
  [0,   P({ hipY: .42, hf: [86, 86], kn: [18, 18], an: [14, 14], cp: 46, pp: 22, hp: 22, sf: [40, 40], el: 12, sa: 18 })],
  [.3,  P({ hipY: .36, hf: [108, 108], kn: [92, 92], an: [16, 16], cp: 56, pp: 34, hp: 26, sf: [10, 10], el: 20, sa: 24 })],
  [.75, P({ hipY: .50, hf: [104, 98], kn: [124, 118], an: [26, 26], cp: 62, pp: 40, hp: 22, sf: [30, 30], el: 24, sa: 20 })],
  [1.3, P({ hipY: -1, hf: 3, kn: 6, cp: 3, hp: 0, sf: 4, el: 20, sa: 9, ha: 5 })],
];
// ───────── やり投げ（右投げ） ─────────
export const JAV_CARRY = P({ sf: [0, 74], sa: [12, 34], el: [84, 132], sr: [16, -30], pn: [6, 60], fc: [20, 78], wf: [0, 0], cu: [0, 10], th: [12, 30] });
export const JAV_BACK  = P({ py: -34, cy: -72, cp: -7, sf: [18, 4], sa: [78, 96], el: [46, 5], sr: [30, 0], pn: [10, 92], fc: [20, 78], cu: [4, 8], th: [12, 30] });
export const JAV_THROW = [
  [0,   P({ hipY: -1, py: -34, cy: -72, cp: -13, pp: -8, hp: -8, hy: 0, hf: [44, 6], kn: [6, 46], an: [-4, 6], ha: [4, 6], sf: [18, 4], sa: [80, 98], el: [40, 5], pn: [10, 92], fc: [20, 78], cu: [4, 8], th: [12, 30] })],
  [.3,  P({ hipY: -1, py: 0, cy: -38, cp: -15, pp: -9, hp: -6, hf: [30, -14], kn: [6, 46], an: [2, -14], to: [0, 20], sf: [-10, -12], sa: [58, 104], el: [70, 48], sr: [10, -60], pn: [10, 80], fc: [20, 78], cu: [4, 12], th: [12, 30] })],
  [.52, P({ hipY: -1, py: 18, cy: 14, cp: 0, pp: -3, hp: -2, hf: [18, -26], kn: [5, 34], an: [6, -24], to: [0, 28], sf: [-46, 112], sa: [30, 44], el: [92, 74], sr: [10, -40], pn: [10, 60], fc: [20, 74], cu: [0, 16], th: [12, 30] })],
  [.62, P({ hipY: -1, py: 24, cy: 30, cp: 14, pp: 2, hp: 2, hf: [10, -26], kn: [5, 34], an: [8, -26], to: [0, 28], sf: [-58, 138], sa: [24, 22], el: [96, 12], sr: [10, -10], pn: [10, 50], fc: [20, 20], cu: [0, 14] })],
  [.85, P({ hipY: -1, py: 26, cy: 46, cp: 42, pp: 20, hp: 14, hf: [2, 34], kn: [16, 52], an: [12, 4], sf: [-60, 62], sa: [28, 8], el: [80, 20], pn: [10, 20], fc: [20, 24] })],
  [1.3, P({ hipY: -1, py: 12, cy: 22, cp: 36, pp: 22, hp: 6, hf: [-16, 40], kn: [34, 44], an: [-6, 6], sf: [-34, 20], sa: [26, 6], el: [60, 34], pn: [10, 10], fc: [20, 24] })],
  [1.9, P({ hipY: -1, hf: [2, 8], kn: [6, 12], cp: 8, pp: 4, hp: -4, sf: 6, el: 24, sa: 12 })],
];
// ───────── リレー ─────────
export const RECV = { sf: -74, sa: 14, el: 4, pn: 86, fc: 6, th: -10, cu: 4 };         // 受け手（後ろに伸ばす）
export const GIVE = { sf: 80, sa: 4, el: 8, pn: 20, fc: 86, th: 30, cu: 6 };           // 渡し手（前に伸ばす）
export const WAIT = P({ hf: [30, -14], kn: [40, 24], an: [12, -6], ha: 4, pp: 24, cp: 34, hp: 8, cy: 8, sf: [26, -30], el: [70, 70], sa: 14 });

/** 時刻つきの姿勢列を補間する  seq=[[t,pose],...] */
export function seqPose(out, seq, t) {
  if (t <= seq[0][0]) { out.set(seq[0][1]); return out; }
  for (let i = 0; i < seq.length - 1; i++) {
    const [t1, b] = seq[i], [t2, c] = seq[i + 1];
    if (t <= t2) {
      const a = i > 0 ? seq[i - 1] : seq[i], d = i + 2 < seq.length ? seq[i + 2] : seq[i + 1];
      const h = t2 - t1, x = (t - t1) / h, x2 = x * x, x3 = x2 * x, q1 = h / Math.max(1e-6, t2 - a[0]), q2 = h / Math.max(1e-6, d[0] - t1);
      const h00 = 2 * x3 - 3 * x2 + 1, h10 = x3 - 2 * x2 + x, h01 = -2 * x3 + 3 * x2, h11 = x3 - x2;
      for (let k = 0; k < N; k++) out[k] = h00 * b[k] + h10 * (c[k] - a[1][k]) * q1 + h01 * c[k] + h11 * (d[1][k] - b[k]) * q2;
      if (b[0] < 0 || c[0] < 0) out[0] = -1;
      return out;
    }
  }
  out.set(seq[seq.length - 1][1]); return out;
}

// ───────── 骨格への適用 ─────────
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, R = Math.PI / 180;
const X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1);
const qa = new Q4(), qb = new Q4(), qc = new Q4(), va = new V3(), vb = new V3();
const rx = (q, d) => q.setFromAxisAngle(X, d * R), ry = (q, d) => q.setFromAxisAngle(Y, d * R), rz = (q, d) => q.setFromAxisAngle(Z, d * R);

function basisQ(d1, h1, d2, h2) { // (d1,h1) の向きを (d2,h2) に合わせる回転
  const m = (d, h) => { const a = d.clone().normalize(), c = new V3().crossVectors(a, h).normalize(), b = new V3().crossVectors(c, a); return new THREE.Matrix4().makeBasis(a, b, c); };
  const A = m(d1, h1), Bm = m(d2, h2); return new Q4().setFromRotationMatrix(Bm.multiply(A.transpose()));
}
const DOWN = new V3(0, -1, 0);

/** 骨格の初期位置から、姿勢計算に使う補正回転などを求める */
export function makeRig(bones) {
  const rest = {}; for (const k in bones) { const b = bones[k]; let p = new V3(); for (let o = b; o && o.isBone; o = o.parent) p.add(o.userData.rest || (o.userData.rest = o.position.clone())); rest[k] = p; }
  const pre = {}, off = {};
  for (const s of ['L', 'R']) {
    const sg = s === 'L' ? 1 : -1, d = (a, b) => rest[b + s].clone().sub(rest[a + s]);
    const u = d('arm', 'fore'), f = d('fore', 'hand'), h = new V3().crossVectors(u, f).normalize(), hx = new V3(-1, 0, 0);
    pre['arm' + s] = basisQ(u, h, DOWN, hx); pre['fore' + s] = basisQ(f, h, DOWN, hx); pre['twist' + s] = pre['fore' + s];
    const g = d('hand', 'fingA'), t = d('hand', 'thumb'); pre['hand' + s] = basisQ(g, t, DOWN, Z);
    pre['fingA' + s] = pre['fingB' + s] = pre['thumb' + s] = pre['hand' + s];
    const th = d('thigh', 'shin'), sh = d('shin', 'foot'); pre['thigh' + s] = basisQ(th, X, DOWN, X); pre['shin' + s] = basisQ(sh, X, DOWN, X);
    const ft = d('foot', 'toe'); pre['foot' + s] = new Q4().setFromAxisAngle(Y, -Math.atan2(ft.x, ft.z)); pre['toe' + s] = pre['foot' + s];
    // 足裏の接地点（かかと・母指球・つま先）
    const a = rest['foot' + s], fw = new V3(ft.x, 0, ft.z).normalize();
    off['foot' + s] = [fw.clone().multiplyScalar(-.055).setY(-a.y), fw.clone().multiplyScalar(ft.length() * .98).setY(-a.y)];
    off['toe' + s] = [fw.clone().multiplyScalar(.075).setY(-rest['toe' + s].y)];
  }
  const o = k => rest[k].clone().sub(k === 'hips' ? new V3() : rest[bones[k].parent.name] || new V3());
  const loc = {}; for (const k in bones) loc[k] = o(k);
  const w = {}; for (const k in bones) w[k] = new Q4();
  return { bones, rest, pre, off, loc, w, pos: Object.fromEntries(Object.keys(bones).map(k => [k, new V3()])), order: Object.keys(bones), leg: rest.thighL.y };
}

const nq = {}; for (const k of ['hips','chest','clavL','clavR','armL','armR','foreL','foreR','handL','handR','thighL','thighR','shinL','shinR','footL','footR']) nq[k] = new Q4();

function legs(rig, p, scale) { // 脚だけのFK。骨盤原点からの最下点を返す
  const { w, pre, loc, off } = rig;
  nq.hips.copy(ry(qa, p[I.py])).multiply(rx(qb, p[I.pp])).multiply(rz(qc, p[I.pr])); w.hips.copy(nq.hips);
  let low = 9;
  for (let s = 0; s < 2; s++) {
    const S = s ? 'R' : 'L', sg = s ? -1 : 1, i = s * 16, T = nq['thigh' + S], K = nq['shin' + S], F = nq['foot' + S];
    T.copy(ry(qa, p[I.py] * .35 + sg * p[I.hoL + i])).multiply(rx(qb, -p[I.hfL + i])).multiply(rz(qc, sg * p[I.haL + i]));
    K.copy(T).multiply(rx(qa, p[I.knL + i])); F.copy(K).multiply(rx(qa, -p[I.anL + i]));
    w['thigh' + S].copy(T).multiply(pre['thigh' + S]); w['shin' + S].copy(K).multiply(pre['shin' + S]); w['foot' + S].copy(F).multiply(pre['foot' + S]);
    w['toe' + S].copy(F).multiply(rx(qa, -p[I.toL + i])).multiply(pre['toe' + S]);
    const P0 = rig.pos['thigh' + S].copy(loc['thigh' + S]).applyQuaternion(w.hips);
    const P1 = rig.pos['shin' + S].copy(loc['shin' + S]).applyQuaternion(w['thigh' + S]).add(P0);
    const P2 = rig.pos['foot' + S].copy(loc['foot' + S]).applyQuaternion(w['shin' + S]).add(P1);
    const P3 = rig.pos['toe' + S].copy(loc['toe' + S]).applyQuaternion(w['foot' + S]).add(P2);
    let m = 9; for (const q of off['foot' + S]) m = Math.min(m, va.copy(q).applyQuaternion(w['foot' + S]).add(P2).y);
    m = Math.min(m, va.copy(off['toe' + S][0]).applyQuaternion(w['toe' + S]).add(P3).y);
    rig['low' + S] = m; low = Math.min(low, m);
  }
  return low;
}
/** いちばん低い足が地面(0)に着くときの骨盤の高さ */
export const contactY = (rig, p) => -legs(rig, p);

/** 姿勢を骨格に反映。戻り値は骨盤の高さ */
export function applyPose(rig, p, lift = 0) {
  const { bones, w, pre, loc } = rig;
  const low = legs(rig, p); let y = p[I.hipY] >= 0 ? p[I.hipY] * rig.leg / .966 : -low; y += lift;
  const C = nq.chest.copy(ry(qa, p[I.cy])).multiply(rx(qb, p[I.cp])).multiply(rz(qc, p[I.cr]));
  w.chest.copy(C); w.spine.copy(nq.hips).slerp(C, .5);
  w.head.copy(ry(qa, p[I.hy])).multiply(rx(qb, p[I.hp])).multiply(rz(qc, p[I.hr])); w.neck.copy(C).slerp(w.head, .45);
  w.tail1.copy(w.head); w.tail2.copy(w.head);
  for (let s = 0; s < 2; s++) {
    const S = s ? 'R' : 'L', sg = s ? -1 : 1, i = s * 16;
    const K = nq['clav' + S].copy(C).multiply(ry(qa, -sg * p[I.cfL + i])).multiply(rz(qb, sg * p[I.cuL + i])); w['clav' + S].copy(K);
    const A = nq['arm' + S].copy(K).multiply(rx(qa, -p[I.sfL + i])).multiply(rz(qb, sg * p[I.saL + i])).multiply(ry(qc, -sg * p[I.srL + i]));
    const F = nq['fore' + S].copy(A).multiply(rx(qa, -p[I.elL + i]));
    w['arm' + S].copy(A).multiply(pre['arm' + S]); w['fore' + S].copy(F).multiply(ry(qa, -sg * p[I.pnL + i] * .25)).multiply(pre['fore' + S]);
    w['twist' + S].copy(F).multiply(ry(qa, -sg * p[I.pnL + i] * .7)).multiply(pre['twist' + S]);
    const H = nq['hand' + S].copy(F).multiply(ry(qa, -sg * p[I.pnL + i])).multiply(rx(qb, 0)).multiply(rz(qc, -sg * p[I.wfL + i]));
    w['hand' + S].copy(H).multiply(pre['hand' + S]);
    const fc = p[I.fcL + i];
    w['fingA' + S].copy(H).multiply(rz(qa, -sg * fc * .75)).multiply(pre['hand' + S]); w['fingB' + S].copy(H).multiply(rz(qa, -sg * fc * 1.75)).multiply(pre['hand' + S]);
    w['thumb' + S].copy(H).multiply(rz(qa, -sg * p[I.thL + i])).multiply(rx(qb, p[I.thL + i] * .5)).multiply(pre['hand' + S]);
  }
  const hb = bones.hips; hb.position.set(p[I.hipX], y, p[I.hipZ]);
  for (const k of rig.order) { const b = bones[k], par = b.parent; if (par && par.isBone) b.quaternion.copy(w[par.name]).invert().multiply(w[k]); else b.quaternion.copy(w[k]); }
  return y;
}

/** 走りの姿勢を計算（骨盤の高さまで決める） */
export function solveRun(rig, out, ph, v, drive = 0, fat = 0, mod = null) {
  const inf = runInfo(ph, v, drive); let y;
  if (!inf.stance) {
    const base = Math.floor(ph * 2) / 2, y0 = contactY(rig, runPose(tmpA, base + inf.st - 1e-3, v, drive)), y1 = contactY(rig, runPose(tmpB, base + .5, v, drive));
    const tf = (.5 - inf.st) * 2 / cadence(v); y = lerp(y0, y1, smooth(0, 1, inf.fl)) + 1.35 * 9.8 * tf * tf / 8 * 4 * inf.fl * (1 - inf.fl);
  }
  runPose(out, ph, v, drive, fat); if (y === undefined) y = contactY(rig, out); if (mod) mod(out);
  out[0] = y * .966 / rig.leg; return out;
}
/** 走りをそのまま反映 */
export function applyRun(rig, ph, v, drive = 0, fat = 0, mod = null) { return applyPose(rig, solveRun(rig, tmpC, ph, v, drive, fat, mod)); }
/** hipY が自動(-1)なら、足が地面に着く高さに置きかえる */
export function resolve(rig, p) { if (p[0] < 0) p[0] = contactY(rig, p) * .966 / rig.leg; return p; }
