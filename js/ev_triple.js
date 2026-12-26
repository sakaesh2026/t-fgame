// ev_triple.js  三段跳び：助走 → ふみきり（ホップ）→ ステップ → ジャンプ → 着地。足が着く瞬間にボタン
import { LongJump } from './ev_longjump.js';
import { THREE, V, M, smooth, clamp, cpuTrace, cpuAt } from './field.js';
import { judgeOf, qOf, CPU_LV } from './engine.js';
import { rng } from './rng.js';
import { metreVoice } from './voice.js';
const B = 38, Z = -6, PIT = 9;                          // 助走の長さ、ふみきり板の z、砂場のはじまり（板から）
const T = [.54, .46, .70], SLOW = .52;                  // ホップ・ステップ・ジャンプの滞空時間(秒)と、画面での時間の進み方
const NAME = ['ホップ', 'ステップ', 'ジャンプ', '着地'];
/** 1つずつの長さ(m)。v=助走の速さ q=できばえ */
export const phases = (v, q) => { const k = (v / 10.9) ** 1.22; return [k * 6.30 * (.84 + .16 * q[0]), k * 5.32 * (.66 + .34 * q[1]), k * 6.86 * (.70 + .30 * q[2])]; };
const GC = .11;                                         // 地面に着いている時間
export class TripleJump extends LongJump {
  constructor(app, cfg) { super(app, cfg); this.title = '三段跳び'; this.lead = 'ホップ・ステップ・ジャンプ。足が着く瞬間にボタンを押す'; this.go1 = '左右交互にタップして助走スタート'; this.cx = -8; this.z0 = Z - B; this.slot = 26; this.gap = 4.4; }
  kind() { return 'tj'; }
  build() {
    const nz = this.world.noise, sand = nz.clone(); sand.repeat.set(1.6, 5); sand.needsUpdate = true; const tr = this.world.theme.track, len = B + PIT + 5;
    for (const r of this.racers) {
      const x = this.laneOf(r), zc = Z + PIT - len / 2; this.slab(1.42, len, x, zc, '#f0f0ec', .010); this.slab(1.26, len, x, zc, tr, .014); this.slab(1.24, .20, x, Z - .10, '#ffffff', .020); this.slab(1.24, .07, x, Z + .035, '#ff3b30', .020); this.slab(1.24, 1.0, x, Z - .70, '#39d07a', .018, { transparent: true, opacity: .55 });
      this.slab(3.3, 11.4, x, Z + PIT + 5.6, '#d9dde0', .012); const pit = this.slab(3.0, 11.1, x, Z + PIT + 5.6, '#e3cc9a', .018, { bumpMap: sand, bumpScale: 3.5 }); pit.material.map = null;
      for (let m = 10; m <= 19; m++) { this.slab(3.0, .035, x, Z + m, m === 17 ? '#d8412f' : '#5b7fae', .022, { transparent: true, opacity: .75 }); const s = this.sign(m + 'm', .95, .46, { fg: m === 17 ? '#c02a1c' : '#274b78' }); s.rotation.set(-Math.PI / 2, 0, Math.PI); s.position.set(x - 1.0, .026, Z + m + .27); this.grp.add(s); }
      if (this.cfg.recm) for (const [k, c, t] of [['w', '#ffd21f', '世界'], ['j', '#ff4a5c', '日本']]) { const v = this.cfg.recm[k].v; this.slab(3.3, .07, x, Z + v, c, .030); const s = this.sign(`${t} ${v.toFixed(2)}`, 1.6, .42, { fg: '#141005', bg: c, k: .7 }); s.rotation.set(-Math.PI / 2, 0, Math.PI); s.position.set(x + .85, .034, Z + v + .27); this.grp.add(s); }
    }
    const n = 420; this.sp = { p: Array.from({ length: n }, () => ({ t: 9 })), m: new THREE.InstancedMesh(new THREE.OctahedronGeometry(.0085), new THREE.MeshStandardMaterial({ color: '#e8d2a0', roughness: 1 }), n), i: 0 }; this.sp.m.frustumCulled = false; this.grp.add(this.sp.m); this.hideSand();
  }
  onBegin() { this.ui.one(false); this.ui.jump('ホップ'); this.ph = -1; this.qs = []; this.D = []; }
  actNote() { const E = this.eng; return { id: 1, s: 2, x: 'ホップ', t: (B - .16 - E.d) / Math.max(3, E.v) }; }
  crowdFor() { return this.st === 'air' ? .9 : this.st === 'run' ? .45 : this.st === 'land' ? clamp((this.recN || 0) / 18, .3, 1) : .3; }
  /** つぎに足が着くまでの、画面での秒数 */
  get left() { return ((1 - this.u) * T[this.ph]) / SLOW; }
  input(e) {
    const U = this.ui, E = this.eng, off = clamp((e.t - this.app.frameT) / 1000, -.05, .05); if (e.k === 'down') U.padDown(e.side, true); if (e.k === 'up') { U.padDown(e.side, false); U.padDown(2, false); } if (this.view !== 'pov' || !this.my) return;
    if (this.st === 'ready' && e.k === 'down' && this.t > this.at0 + .3) { E.start(); this.st = 'run'; U.msg(''); this.pov.hit(.3); return; }
    if (this.st === 'run') { if (e.k === 'down') this.runTap(e, off); if (e.k === 'jump') { U.padDown(2, true); if (E.d < 12) return; this.board(off); } return; }
    if (this.st === 'air' && e.k === 'jump') { U.padDown(2, true); const err = off - this.left - E.L.v, k = this.ph + 1; if (this.qs[k] || err < -.40) return; const j = judgeOf(err, this.app.opt.easy); if (Math.abs(err) < .16) E.learn(err); this.qs[k] = { j, q: qOf(j, this.app.opt.easy) }; U.judge(j, 2, null, err); if (j) { this.snd.tap(j); this.app.vib(15); } }
  }
  /** 板をふむ：画面に見えていた位置で判定する */
  board(off) { const E = this.eng; E.d += E.v * (off - E.L.v); const f = E.d + .13 - B; this.foulBy = f > 0 && f < (this.app.opt.easy ? .30 : .12) ? -.004 : f; const e = Math.abs(f + .02), q = clamp(1.08 - e / 1.1, .25, 1); this.pd = E.d; this.pv = E.v; this.qs = [{ j: q > .9 ? 3 : q > .65 ? 2 : 1, q }]; this.ui.judge(this.qs[0].j, 2, f <= 0 ? `板まで${(Math.max(0, -f) * 100).toFixed(0)}cm` : undefined); this.noRing(); this.ui.one(true); this.D = []; this.hop(0, this.pd); }
  /** k番目の跳躍をはじめる（0=ホップ 1=ステップ 2=ジャンプ） */
  hop(k, d0) {
    this.st = 'air'; this.ph = k; this.u = 0; this.gc = 0; this.d0 = d0; const q = this.qs[k]?.q ?? .05, L = phases(this.pv, [0, 1, 2].map(i => i === k ? q : 1))[k]; this.D[k] = L; this.snd.step(k === 1 ? 1 : 0, 13, true, 0, 1.7); this.snd.whoosh(.7, .5); this.pov.hit(k ? 1.0 : .5); this.app.vib(k ? 45 : 25); this.ui.jump(NAME[k + 1]); this.snd.say(['hop', 'stp', 'jmp'][k], { cut: true }); this.ui.flash(`${NAME[k]}！`, 620); if (k) this.snd.clapOnce(.8);
  }
  tryStep(dt) {
    this.sandStep(dt); if (!this.my) return; const E = this.eng, s = this.my.S, t = this.t, U = this.ui; s.t = t;
    if (this.st === 'ready') { s.m = M.STAND; s.d = 0; s.v = 0; this.v = 0; if (t - this.at0 > 7.5) { E.start(); this.st = 'run'; U.msg(''); } if (((t - this.at0) % .62) < dt) this.snd.clapOnce(.6); return; }
    if (this.st === 'run') { this.runStep(dt); Object.assign(s, { m: M.RUN, d: E.d, v: E.v, ph: E.ph % 1, dr: E.drive * .6, fat: E.fat }); this.v = E.v; this.zone = E.zone; const left = B - E.d; U.jump('ホップ', left < 1.7 && left > -.1); U.hint(left > 0 ? `踏切板まで ${left.toFixed(0)}m` : ''); if (E.d > B + 1.2) this.foul('踏み切れませんでした'); return; }
    if (this.st === 'air') {
      U.hint(''); if (this.gc > 0) { this.gc -= dt; this.d0 += this.v * .35 * dt; s.d = this.d0; if (this.gc <= 0) this.hop(this.ph + 1, this.d0); return; }
      const k = this.ph; this.u = Math.min(1, this.u + dt * SLOW / T[k]); const end = k === 2 ? this.D[2] - .74 : this.D[k]; Object.assign(s, { m: M.TJ, x: k, u: this.u, w: T[k], d: this.d0 + end * this.u, v: end / T[k] * SLOW, ph: 0 }); this.v = 9.5; U.notes([{ id: k + 2, s: 2, x: NAME[k + 1], t: this.left }].filter(n => !this.qs[k + 1])); U.speed(end / T[k], this.qs[k]?.q ?? .1);
      if (this.u >= 1) {
        if (k < 2) { this.d0 += this.D[k]; if (this.qs[k + 1]) this.hop(k + 1, this.d0); else { this.gc = .13; this.v = 6; } return; }       // 少し遅れて押しても間に合う
        const j = this.qs[3]?.j, bonus = j === 3 ? .22 : j === 2 ? .10 : j === 1 ? -.02 : -.16, land = this.d0 + this.D[2], rec = Math.max(0, land + bonus - B); this.st = 'land'; this.lt = 0; this.le = land - .74; this.noRing(); this.snd.sand(); this.pov.hit(1.2); this.app.vib(90); this.app.post.u.uDirt.value = .9; this.splash(this.laneOf(this.my), this.z0 + land, 1); U.jump(null); U.pads(false); if (this.foulBy > 0) this.foul(`ファウル<small>${(this.foulBy * 100).toFixed(0)}cm ふみこえました</small>`); else this.good(Math.floor(rec * 100) / 100);
      } return;
    }
    if (this.st === 'land') { this.lt += dt; U.speed(0, 0); s.m = M.LJ_LAND; s.d = this.le; s.t = Math.min(1.3, this.lt); s.v = 0; this.v = 0; this.zone = 0; if (this.lt > 2.6) this.view = 'tv'; }
    if (this.st === 'dead') { this.zone = 0; E.update(dt); s.d = E.d; s.v = E.v; s.m = M.RUN; s.ph = E.ph % 1; this.v = E.v; if (t - this.doneAt > 1.8) this.view = 'tv'; }
  }
  good(rec) { const o = this.best(this.net.id); this.ui.msg(`<span class="num">${rec.toFixed(2)}</span><small>${this.cfg.recm ? this.vs(rec) : o == null || rec > o ? 'ナイスジャンプ！' : 'メートル'}<br>${NAME.slice(0, 3).map((n, i) => `${n} ${this.D[i].toFixed(2)}`).join('　')}</small>`); this.snd.roarHit(clamp(rec / 16, .3, 1.1)); if (rec >= 17) { this.world.startWave(); this.app.confetti(this.my); } this.snd.say(metreVoice(rec), { cut: true }); this.flag(this.my, rec); this.mark(rec); }
  flag(r, rec) { if (rec == null) return; const s = this.board2(rec.toFixed(2), .9, .30, { bg: r.me ? '#d8412f' : '#101a33', k: .86 }); s.position.set(this.laneOf(r) + 1.85, .42, Z + rec); s.rotation.y = Math.PI / 2 + .5; this.addFlag(s); const p = this.slab(.4, .04, this.laneOf(r) + 1.6, Z + rec, '#fff', .03); p.scale.set(1, 1, 1); }
  cpuStep(r, t) {
    const s = r.S; if (!r.plan || r.plan.a !== this.a) { const q = rng(r.info.seed + this.a * 83), L = CPU_LV[r.info.lv] || CPU_LV.mid, tr = cpuTrace('tj', r.info.seed + this.a * 7, r.info.lv, { len: 90 }), tk = B - .04 - q() * .24; let i = 0; while (tr.rows[i * 4] < tk) i++; const v = tr.rows[i * 4 + 1], Q = [0, 1, 2].map(() => clamp(L.p + (q() - .5) * L.sp * 3, .1, 1)), D = phases(v, Q), fx = r.info.rec?.v, foul = !fx && q() < .1; let land = tk + D[0] + D[1] + D[2] + (q() - .4) * .2; if (fx) { const k = (B + fx - tk) / (land - tk); for (let j = 0; j < 3; j++) D[j] *= k; land = B + fx; } r.plan = { a: this.a, tr, t0: .8 + q() * 1.6, tk, tt: tr.react + i / 60, D, rec: fx || (foul ? null : Math.max(0, Math.floor((land - B) * 100) / 100)), land }; }
    const p = r.plan, x = t - p.t0; s.t = t; if (x < 0) { s.m = M.CLAP; s.t = t; s.d = 0; s.v = 0; return; } if (x < p.tt) { cpuAt(p.tr, x, s); s.m = s.wait ? M.STAND : M.RUN; s.dr *= .6; return; }
    let y = x - p.tt, d = p.tk; for (let k = 0; k < 3; k++) { if (y < T[k]) { const end = k === 2 ? p.land - .74 - d : p.D[k]; Object.assign(s, { m: M.TJ, x: k, u: y / T[k], w: T[k], d: d + end * y / T[k], v: end / T[k] }); return; } y -= T[k]; d += p.D[k]; if (k < 2) { if (y < GC) { s.d = d; return; } y -= GC; } }
    if (!r.done) { r.done = true; this.marks.get(r.info.id)[this.a] = p.rec; this.splash(this.laneOf(r), this.z0 + p.land, .6); this.flag(r, p.rec); if (this.view === 'pov') this.snd.sand(); } s.m = M.LJ_LAND; s.t = Math.min(1.3, y); s.d = p.land - .74; s.v = 0;
  }
  camera(dt) {
    const t = this.t, x = this.my ? this.laneOf(this.my) : this.cx; if (t < -50 || this.st === 'intro') { const u = clamp(t / 4.2, 0, 1); this.look(V(this.cx + 9 - u * 4, 2.6, Z + 19 - u * 6), V(this.cx - 1, .8, Z + 1), 44); this.focus.set(this.cx, 0, Z + 4); this.blur = 0; return; }
    if (this.view === 'pov' && this.my) { const s = this.my.S; let pitch = -11, fov = 0, back = .13; const left = B - s.d; if (this.st === 'run') pitch = -11 - 10 * smooth(12, 2, left); if (this.st === 'air') { const u = this.u; pitch = this.ph < 2 ? 2 - 22 * smooth(.35, 1, u) : 6 - 34 * smooth(.25, .95, u); fov = 9; back = .16; } if (this.st === 'land') pitch = -30 + 22 * smooth(.6, 1.6, this.lt); this.pov.update(dt, this.my.ath, { pitch, v: this.v, ph: s.ph, back, up: .04, fovAdd: fov + this.zone * 6, bob: 1, quick: 7 }); this.focus.copy(this.my.ath.group.position); this.focus.z += 3; this.blur = this.v / 12; return; }
    this.blur = 0; const b = this.recN || 14; this.look(V(x + 5.2, 2.1, Z + b + 5.2), V(x - 2.0, .5, Z + b - 1), 44, 1 - Math.exp(-dt * 4)); this.focus.set(x, 0, Z + b);
  }
}
