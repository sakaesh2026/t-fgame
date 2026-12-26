// ─────────────────────────────────────────────────────────────
//  racer.js  出場選手1人ぶん（自分・通信相手・CPU）
//  S = いまの状態（数値だけ）。S から見た目がすべて決まる。
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
import { Athlete, makeBaton, makeJavelin, trash } from './athlete.js';
import * as PO from './pose.js';
import * as MV from './moves.js';
import { straight, relay, open } from './track.js';
import { raceCadence } from './engine.js';
import { CAST } from './cast.js';
const { I, N, P, seqPose, solveRun, smooth, mix } = PO;
/** M = 動きの種類 */
export const M = { STAND: 0, MARKS: 1, SET: 2, RUN: 3, HURDLE: 4, END: 5, WIN: 6, FIST: 7, SAD: 8, TIRED: 9, LJ_AIR: 10, LJ_LAND: 11, JAV_RUN: 12, JAV_BACK: 13, JAV_THROW: 14, WAIT: 15, RECV: 16, GIVE: 17, CLAP: 18, WALK: 19, PACE: 20, HIT: 21, SP: 22, HT_WIND: 23, HT_TURN: 24, HT_END: 25, TJ: 26, HJ: 27, HJ_LIE: 28, PV_RUN: 29, PV: 30, PV_FALL: 31, WJ: 32 };
const STILL = { [M.STAND]: PO.STAND, [M.MARKS]: PO.MARKS, [M.SET]: PO.SET, [M.WIN]: PO.WIN, [M.FIST]: PO.FIST, [M.SAD]: PO.SAD, [M.TIRED]: PO.HANDS_KNEES, [M.WAIT]: PO.WAIT };
const PVARM = ['cy','sfR','saR','elR','srR','pnR','fcR','thR','cuR','sfL','saL','elL','srL','pnL','fcL','thL','cuL'];
const ARM_R = ['sfR','saR','elR','srR','pnR','fcR','cuR','thR'], BACK = ['py','cy','cp','sfR','saR','elR','srR','pnR','fcR','cuR','thR','sfL','saL','elL','srL','pnL'];
export const COLORS = [ // ユニフォーム [上, 下, 差し色, ふち]
  { n: 'ネイビー', c: ['#0b2a6b', '#0d1220', '#ff3b30', '#ffffff'], p: 1 }, { n: 'レッド', c: ['#d3122c', '#3a0710', '#ffffff', '#ffffff'], p: 0 }, { n: 'イエロー', c: ['#ffc400', '#111111', '#141414', '#111111'], p: 1 }, { n: 'グリーン', c: ['#0b8f4d', '#06301c', '#ffd60a', '#ffffff'], p: 1 },
  { n: 'オレンジ', c: ['#ff6a00', '#1c1c1e', '#1c1c1e', '#ffffff'], p: 0 }, { n: 'ホワイト', c: ['#f1f3f6', '#c4142b', '#c4142b', '#c4142b'], p: 1 }, { n: 'パープル', c: ['#5b2bd6', '#170c3a', '#22e0ff', '#ffffff'], p: 1 }, { n: 'スカイ', c: ['#19a9f5', '#06263d', '#ffffff', '#ffffff'], p: 0 },
  { n: 'ピンク', c: ['#ff3d8b', '#26101c', '#ffe14d', '#ffffff'], p: 1 }, { n: 'ブラック', c: ['#15171c', '#15171c', '#b6ff00', '#b6ff00'], p: 1 },
  { n: '世界記録', c: ['#e2a90f', '#4a3204', '#fff0b8', '#fff7d8'], p: 1 }, { n: '日本', c: ['#fbfbfb', '#d5001c', '#d5001c', '#d5001c'], p: 1 },   // ここから下は記録モード専用（国の色）
  { n: 'ジャマイカ', c: ['#ffcf00', '#101a12', '#0a8f3c', '#0a8f3c'], p: 1 }, { n: 'アメリカ', c: ['#14296b', '#14296b', '#d3122c', '#ffffff'], p: 1 }, { n: 'ケニア', c: ['#c8102e', '#101610', '#0a7a3b', '#ffffff'], p: 1 }, { n: 'エチオピア', c: ['#08913a', '#08913a', '#fcdd09', '#da121a'], p: 1 },
  { n: 'チェコ', c: ['#f4f6fa', '#14488a', '#d7141a', '#14488a'], p: 1 }, { n: 'スウェーデン', c: ['#ffcd00', '#0b5aa5', '#0b5aa5', '#0b5aa5'], p: 1 }, { n: 'イギリス', c: ['#f4f6fa', '#0a2a66', '#c8102e', '#0a2a66'], p: 1 }, { n: 'ウクライナ', c: ['#ffd500', '#0b5bbb', '#0b5bbb', '#0b5bbb'], p: 1 },
  { n: 'ロシア・ソ連', c: ['#d0182a', '#d0182a', '#ffffff', '#ffffff'], p: 1 }, { n: 'ポーランド', c: ['#f6f7fa', '#dc143c', '#dc143c', '#dc143c'], p: 1 }, { n: 'ベネズエラ', c: ['#7d1330', '#10214f', '#ffcc00', '#ffcc00'], p: 1 }, { n: 'キューバ', c: ['#c8102e', '#0a2a8a', '#f4f6fa', '#0a2a8a'], p: 1 },
  { n: 'チェコスロバキア', c: ['#d7141a', '#f4f6fa', '#14488a', '#ffffff'], p: 1 }, { n: '中国', c: ['#d0182a', '#d0182a', '#ffde00', '#ffde00'], p: 1 },
];
/** 国の記号 → 色の番号 */
export const KIT = Object.fromEntries('GOLD JPN JAM USA KEN ETH CZE SWE GBR UKR RUS POL VEN CUB TCH CHN'.split(' ').map((k, i) => [k, i + 10]));
/** 自分で選べる色の数 */
export const PICK = 10;
const buf = new Float32Array(N), buf2 = new Float32Array(N), OUT = {};

/** 動きの記録から、時刻 t の状態を取り出す（前後のコマのあいだをなめらかに） */
export function sampleAt(h, t) { if (!h.length) return null; let lo = 0, hi = h.length - 1; if (t <= h[0].T) return h[0]; if (t >= h[hi].T) return h[hi]; while (hi - lo > 1) { const m = lo + hi >> 1; h[m].T <= t ? lo = m : hi = m; } const a = h[lo], b = h[hi], f = (t - a.T) / (b.T - a.T), o = { ...a }; const same = a.m === b.m || (a.m === M.RUN && b.m === M.END); if (same) { for (const k of ['d', 'v', 'dr', 'fat', 'u', 't', 'x', 'lean']) o[k] = a[k] + (b[k] - a[k]) * f; let p = b.ph - a.ph; p -= Math.round(p); o.ph = (a.ph + p * f + 1) % 1; if (a.o !== undefined) o.o = a.o + (b.o - a.o) * f; } else if (f > .5) return b; else { o.d = a.d + (b.d - a.d) * f; } return o; }
export class Racer {
  constructor(info) { this.info = info; this.S = { m: M.STAND, d: 0, v: 0, ph: .06, dr: 1, fat: 0, u: 0, t: 0, x: 0, lean: 0, w: 0 }; this.hist = []; this.finish = null; this.me = !!info.me; this.cpu = !!info.cpu; this.ath = new Athlete(); this.label = null; this.baton = null; }
  async load(scene) {
    const c = COLORS[this.info.col % COLORS.length]; await this.ath.load({ type: this.info.type, hi: this.info.hi ?? this.me, colors: c.c, panel: c.p, name: this.info.name, num: this.info.num ?? this.info.lane, scale: this.info.h ? this.info.h / CAST[this.info.type].h : .985 + ((this.info.lane * 37) % 7) * .006 });
    if (this.gone) return this.ath.dispose(); scene.add(this.ath.group); if (!this.me) this.makeLabel(scene); this.ready = true; return this;
  }
  makeLabel(scene) {
    const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'), col = COLORS[this.info.col % COLORS.length].c; g.font = '800 34px "Hiragino Sans","Noto Sans JP","Noto Sans CJK JP",sans-serif'; const n = this.info.name, w = Math.min(240, g.measureText(n).width + 44); g.fillStyle = 'rgba(8,12,20,.62)'; g.beginPath(); g.roundRect(128 - w / 2, 8, w, 46, 23); g.fill(); g.fillStyle = col[0]; g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(128 - w / 2 + 22, 31, 9, 0, 7); g.fill(); g.stroke(); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(n, 138, 33, 196);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; this.label = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true, fog: false, toneMapped: false })); this.label.scale.set(.86, .215, 1); this.label.renderOrder = 20; scene.add(this.label);
  }
  // ── 通信相手の動き：届いた値から「いま」を予測して表示する ──
  receive(a) { if (!this.net || a[0] >= this.net[0]) this.net = a; }                                   // a=[時刻,m,d,v,ph,dr,fat,u,t,x,lean,w]
  pack(now) { const s = this.S, r = (x, k = 1000) => Math.round(x * k) / k; const a = [Math.round(now), s.m, r(s.d), r(s.v), r(s.ph % 1), r(s.dr, 100), r(s.fat, 100), r(s.u), r(s.t), r(s.x), r(s.lean, 100), r(s.w)]; if (s.o !== undefined) a.push(r(s.o), r(s.vo)); return a; }
  predict(now, dt) {
    const a = this.net, s = this.S; if (!a) return; const age = Math.min(.7, Math.max(0, (now - a[0]) / 1000)), run = a[3]; s.m = a[1]; const d = a[2] + run * age, e = d - s.d;
    if (Math.abs(e) > 4 || s.m !== this.pm && s.m < 3) s.d = d; else { s.d += run * dt; s.d += (d - s.d) * (1 - Math.exp(-dt * 7)); } s.v = run; const cad = a[1] >= M.WALK ? a[9] : raceCadence(run); let ph = (a[4] + cad * .5 * age) % 1, pe = ph - s.ph % 1; pe -= Math.round(pe); s.ph = (s.ph + (run > .3 ? cad * .5 * dt : 0) + pe * (1 - Math.exp(-dt * 9)) + 1) % 1;   /* 競歩・800m は歩数（x）も届く */
    s.dr = a[5]; s.fat = a[6]; s.u = Math.min(1, a[7] + (a[11] ? age / a[11] : 0)); s.t = a[8] + age; s.x = a[9]; s.lean = a[10]; s.w = a[11]; if (a.length > 13) { s.vo = a[13]; s.o += a[13] * dt; s.o += (a[12] + a[13] * Math.min(.3, age) - s.o) * (1 - Math.exp(-dt * 8)); } this.pm = s.m;
  }
  record(t) { const s = this.S, h = this.hist; if (h.length && t - h[h.length - 1].T < .0155) return; h.push({ ...s, T: t }); if (h.length > 1500) h.splice(0, 300); }
  at(t) { return sampleAt(this.hist, t) || this.S; }

  // ── 状態 → 姿勢 ──
  pose(s, dt, { pov = false, amp = 1, noBlend = false } = {}) {
    const A = this.ath, rig = A.rig; let key = s.m, time = .14, lift = 0, p = buf;
    const arms = pov ? q => { for (const S of [0, 16]) { const f = Math.max(0, (q[I.sfL + S] + 26) / 62); q[I.sfL + S] += amp * f * 27; q[I.elL + S] += amp * f * 13; q[I.saL + S] += amp * f * 4; q[I.srL + S] -= amp * f * 14; } } : null;
    const run = mod => solveRun(rig, p, s.ph, Math.max(.05, s.v), s.dr, s.fat, q => { arms?.(q); mod?.(q); });
    switch (s.m) {
      case M.RUN: case M.END: run(s.lean > 0 ? q => { q[I.cp] += 34 * s.lean; q[I.pp] += 14 * s.lean; q[I.hp] += 10 * s.lean; q[I.sfL] += (-60 - q[I.sfL]) * s.lean * .8; q[I.sfR] += (-60 - q[I.sfR]) * s.lean * .8; q[I.elL] += (20 - q[I.elL]) * s.lean * .7; q[I.elR] += (20 - q[I.elR]) * s.lean * .7; } : null); key = 3; if (s.d < 2) time = .2; else time = .09; break;
      case M.WALK: { const st = s.dr || .53, q = (s.ph * 2) % 1, a = st * 2, f = a < 1 && q > a ? (q - a) / (1 - a) : 0; lift = 1.1 * Math.max(0, .5 - st) * 4 * f * (1 - f); PO.solveWalk(rig, p, s.ph, Math.max(.4, s.v), st, s.u, s.fat, pov ? q => { for (const S of [0, 16]) { const g = Math.max(0, (q[I.sfL + S] + 30) / 54); q[I.sfL + S] += g * 32; q[I.elL + S] += g * 16; q[I.saL + S] += g * 5; q[I.srL + S] -= g * 6; } } : null, lift); lift = 0; time = .16; break; }
      case M.PACE: case M.HIT: run(s.m === M.HIT || s.lean !== 0 ? q => { const k = s.lean, e = Math.abs(k), S = k > 0 ? 'L' : 'R'; q[I.cr] += 13 * k; q[I.pr] += 5 * k; q[I.hr] -= 8 * k; q[I['sa' + S]] += 34 * e; q[I['el' + S]] += 14 * e; q[I['sr' + S]] += 10 * e; q[I.cy] += 9 * k; } : null); key = M.PACE; time = .16; break;
      case M.HURDLE: { const w = s.u; seqPose(p, PO.HURDLE, w); arms?.(p); const y = rig.leg / .966; p[0] = 1.035 * (1 + 0) + .205 * 4 * w * (1 - w); time = .06; break; }
      case M.LJ_AIR: { const w = s.u; seqPose(p, PO.LJ, w); if (s.x > 0) { const k = s.x * smooth(0, .15, w) * (1 - smooth(.6, .8, w)); solveRun(rig, buf2, s.ph, 8, 0, 0); for (const q of ['hfL', 'hfR', 'knL', 'knR', 'anL', 'anR']) p[I[q]] += (buf2[I[q]] - p[I[q]]) * k; } const T = s.w || .85, g = 9.81, y0 = 1.04, y1 = .45, vy = (y1 - y0 + .5 * g * T * T) / T, t = w * T; p[0] = y0 + vy * t - .5 * g * t * t; time = .08; break; }
      case M.LJ_LAND: seqPose(p, PO.LJ_LAND, s.t); time = .05; break;
      case M.JAV_RUN: run(q => { for (const k of ARM_R) q[I[k]] = PO.JAV_CARRY[I[k]]; q[I.sfR] += 3 * Math.sin(s.ph * 12.566); }); break;
      case M.JAV_BACK: { const k = smooth(0, .35, s.t); run(q => { for (const n of BACK) q[I[n]] += ((ARM_R.includes(n) ? PO.JAV_BACK[I[n]] : PO.JAV_BACK[I[n]]) - q[I[n]]) * k; }); time = .2; break; }
      case M.JAV_THROW: seqPose(p, PO.JAV_THROW, s.t); time = .10; break;
      case M.RECV: run(q => { const S = s.x ? 'R' : 'L', k = smooth(0, .25, s.t); for (const n in PO.RECV) q[I[n + S]] += (PO.RECV[n] - q[I[n + S]]) * k; q[I.hy] = 0; }); key = 3; time = .12; break;
      case M.GIVE: run(q => { const k = smooth(0, .16, s.t); for (const n in PO.GIVE) { const j = I[n + (s.x ? 'R' : 'L')]; q[j] += (PO.GIVE[n] - q[j]) * k; } }); key = 3; time = .1; break;
      case M.SP: seqPose(p, MV.SP, s.t); time = .2; break;
      case M.HT_WIND: MV.hammerWind(p, s.v ? s.ph * 360 : 0); time = .25; break;
      case M.HT_TURN: MV.hammerTurn(p, s.ph, (4 + 9 * s.u) - (10 + 12 * s.u) * Math.cos(s.ph * 6.283), s.u); time = .15; break;
      case M.HT_END: seqPose(p, MV.HT_END, s.t); time = .07; break;
      case M.TJ: { const w = s.u, T = s.w || .5, h = 1.226 * T * T; if (s.x < 2) seqPose(p, s.x ? MV.TJ_STEP : MV.TJ_HOP, w); else p.set(PO.mirror(seqPose(buf2, PO.LJ, w))); p[0] = (s.x < 2 ? 1.0 + 4 * h * w * (1 - w) : (() => { const g = 9.81, y1 = .45, vy = (y1 - 1 + .5 * g * T * T) / T, t = w * T; return 1 + vy * t - .5 * g * t * t; })()); key = 100 + s.x; time = .07; break; }
      case M.HJ: seqPose(p, MV.HJ, s.u); p[0] = this.hy(MV.hjY(s.u, s.x, s.w)); time = .09; break;
      case M.HJ_LIE: seqPose(p, MV.HJ_LIE, s.t); p[0] = this.hy(.92 - .06 * Math.exp(-s.t * 6)); time = .08; break;
      case M.PV_RUN: run(q => { const k = 1 - s.u; for (const n of PVARM) q[I[n]] += (MV.PV_CARRY[I[n]] - q[I[n]]) * k; if (s.u > 0) for (const n of PVARM) q[I[n]] += (MV.PV[0][1][I[n]] - q[I[n]]) * s.u; q[I.sfR] += 4 * Math.sin(s.ph * 12.566) * k; }); key = M.PV_RUN; break;
      case M.PV: seqPose(p, MV.PV, s.u); p[0] = this.hy(MV.pvY(s.u, s.x)); time = .08; break;
      case M.PV_FALL: seqPose(p, MV.PV_FALL, s.u); p[0] = this.hy(MV.pvFallY(s.u, s.x)); time = .1; break;
      case M.WJ: seqPose(p, MV.WJ, s.u); p[0] = this.hy(MV.WJ_Y(s.u)); time = .07; break;
      case M.CLAP: { const k = .5 + .5 * Math.sin(s.t * 15); mix(p, PO.CLAP0, PO.CLAP1, k); break; }
      default: p.set(STILL[s.m] || PO.STAND); time = s.m === M.SET ? .5 : s.m === M.MARKS ? .8 : .4; if (s.m === M.TIRED || s.m === M.STAND) p[I.cp] += Math.sin(s.t * 5) * 2; if (s.m === M.WIN || s.m === M.FIST) lift = 0; if (s.m === M.WAIT) p[I.hy] = s.x;
    }
    A.to(p, key, dt, noBlend ? 0 : time, lift); if (this.jav?.visible) this.aimJav(s.m === M.JAV_BACK ? 9 + 25 * smooth(0, .4, s.t) : s.m === M.JAV_THROW ? 34 : 9);
  }
  /** 骨盤の高さ(m) → 姿勢の値 */
  hy(y) { return y * .966 / this.ath.rig.leg / this.ath.scale; }
  setLabel(cam, show = true) { const L = this.label; if (!L) return; L.visible = show && this.ath.group.visible; if (!L.visible) return; const g = this.ath.group.position; L.position.set(g.x, g.y + (this.ath.y || 1) + .98, g.z); const d = cam.position.distanceTo(L.position), k = Math.max(.55, Math.min(4.5, d * .16)); L.scale.set(.86 * k, .215 * k, 1); L.material.opacity = Math.min(1, Math.max(0, (d - .9) / .8)) * .95; }
  giveBaton(color, side = 'R') { if (!this.baton) { this.baton = makeBaton(color); this.ath.attach(this.baton, 'hand' + side, [0, 0, 0]); this.fitHand(this.baton, side, .0); } this.baton.visible = true; }
  /** 手の中に物を握らせる：手の骨の向きに合わせる */
  fitHand(obj, side, along = 0, axis = 'baton') { const rig = this.ath.rig, inv = rig.pre['hand' + side].clone().invert(), f = rig.rest['fingA' + side].clone().sub(rig.rest['hand' + side]); obj.quaternion.copy(inv); if (axis === 'baton') obj.children[0].rotation.set(Math.PI / 2, 0, 0); const palm = new THREE.Vector3(side === 'L' ? -.028 : .028, 0, along).applyQuaternion(inv); obj.position.copy(f.multiplyScalar(.98)).add(palm); }
  giveJavelin(color) { if (!this.jav) { this.jav = makeJavelin(color); this.ath.attach(this.jav, 'handR', [0, 0, 0]); this.fitHand(this.jav, 'R', 0, 'jav'); } this.jav.visible = true; }
  /** やりを走る向きにそろえる（pitch=上向きの角度） */
  aimJav(pitch) { const h = this.ath.bones.handR; h.updateWorldMatrix(true, false); const q = h.getWorldQuaternion(new THREE.Quaternion()).invert(), w = new THREE.Quaternion().setFromEuler(new THREE.Euler(-pitch * Math.PI / 180, this.ath.group.rotation.y, 0, 'YXZ')); this.jav.quaternion.copy(q.multiply(w)); }
  dispose() { this.gone = true; trash(this.jav); trash(this.baton); this.ath.dispose(); this.label?.removeFromParent(); this.label?.material.map.dispose(); this.label?.material.dispose(); }
}
export function placeStraight(r, len, s = r.S) { straight(r.info.lane, len, s.d - .14 - .33 * (1 - smooth(0, 6, s.d)), OUT); r.ath.place(OUT.x, OUT.z, 0); return OUT; }
/** オープンレーン（800m）：s.d=1レーンの長さで進んだ距離 s.o=内側の線からの横のずれ */
export function placeOpen(r, s = r.S, side = s.o) { open(s.d, side, OUT); const roll = OUT.curve ? -Math.min(.14, s.v * s.v / 9.81 / 40 * .55) : 0; r.roll = (r.roll || 0) + (roll - (r.roll || 0)) * .08; r.ath.place(OUT.x, OUT.z, OUT.yaw, 0, -r.roll); return OUT; }
export function placeRelay(r, lane, s = r.S, side = 0) { relay(lane, s.d, OUT); const x = OUT.x - Math.cos(OUT.yaw) * side, z = OUT.z + Math.sin(OUT.yaw) * side; const roll = OUT.curve ? -Math.min(.16, s.v * s.v / 9.81 / 40 * .55) : 0; r.roll = (r.roll || 0) + (roll - (r.roll || 0)) * .08; r.ath.place(x, z, OUT.yaw, 0, -r.roll); OUT.x = x; OUT.z = z; return OUT; }
