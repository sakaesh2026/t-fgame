// ev_pole.js  棒高跳び：助走 → 突っこむ → 引き上げる → こえる。棒は、両はしの間でしなった弓の形を計算して描く
import { BarEvent, THREE, V, M, smooth, clamp } from './bar.js';
import { cpuTrace, cpuAt } from './field.js';
import { judgeOf, qOf } from './engine.js';
import { pvFallT, track } from './moves.js';
const B = 36, TO = -4.6;                                 // 助走の長さ、ふみきった時の体の位置（バーから）
const TV = 1.5, SLOW = .50, C2 = .42, C3 = .87;          // ふみきりからバーの上までの時間、画面での進み方、2回目・3回目に押す所
const PZ = track([[0, TO], [.14, -4.2], [.30, -3.45], [.46, -2.65], [.60, -1.85], [.74, -1.15], [.87, -.55], [1, .12]]);
/** 跳べる高さ(m)。v=助走の速さ q=[突っこむ, 引き上げる, こえる] */
export const poleLift = (v, q) => 1.66 + .0412 * v * v * (.80 + .20 * q[0]) + .44 * q[1] + .37 * q[2];
const PITCH = track([[0, 10], [.18, 40], [.44, 58], [.62, 30], [.76, -22], [.9, -50], [1, -56]]), YAW = track([[0, 0], [.6, 0], [.88, 180], [1, 180]]);
const SEG = 22, SID = 6;
/** にぎる高さ（棒の下からの長さ） */
const poleL = H => clamp(H * .74, 4.5, 4.9);
export class PoleVault extends BarEvent {
  constructor(app, cfg) {
    super(app, cfg, { Z: 9, start: 4.0, step: [[.9, .60], [.5, .40], [.28, .25], [.14, .12], [.06, .06], [-9, .04]], mat: [4.2, 6.2, .8], matZ: -.3, pole: 6.9, len: 4.5, big: 5.6, tries: 6, recGap: .9, vary: .55 });
    this.title = '棒高跳び'; this.lead = '突っこむ → 引き上げる → こえる の3回で押す'; this.go1 = '左右交互にタップして助走スタート'; this.slot = 28; this.gap = 3.4; this.z0 = this.Z + TO - B;
  }
  kind() { return 'pv'; }
  cap(p) { return 3.7 + p * 2.35; }
  dress(r, x) {
    const tr = this.world.theme.track, len = B + 4.4; this.slab(1.30, len, x, this.Z - .7 - len / 2, '#f0f0ec', .010); this.slab(1.16, len, x, this.Z - .7 - len / 2, tr, .014); this.slab(.62, 1.05, x, this.Z - 1.12, '#20242c', .020); this.slab(.44, .8, x, this.Z - 1.16, '#c9ced4', .024); this.slab(.9, .07, x, this.Z + TO, '#ffd21f', .020); for (const m of [2, 3, 4, 5]) this.slab(.22, .05, x + .62, this.Z - .6 - m, '#ffffff', .02);
    for (const k of [-1, 1]) { const b = new THREE.Mesh(new THREE.BoxGeometry(1.5, .72, 1.5), new THREE.MeshStandardMaterial({ color: '#17294f', roughness: .8 })); b.position.set(x + k * 1.34, .36, this.Z - 1.05); b.castShadow = b.receiveShadow = true; this.grp.add(b); }
    const g = new THREE.BufferGeometry(), n = (SEG + 1) * SID, ix = []; g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); for (let i = 0; i < SEG; i++) for (let j = 0; j < SID; j++) { const a = i * SID + j, b = i * SID + (j + 1) % SID; ix.push(a, a + SID, b, b, a + SID, b + SID); } g.setIndex(ix); r.pole = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#f2c84b', roughness: .35, metalness: .1, side: THREE.DoubleSide })); r.pole.frustumCulled = false; r.pole.castShadow = true; this.grp.add(r.pole);
  }
  place(r, s) { const x = this.laneOf(r), Z = this.Z; if (s.m === M.PV) return r.ath.place(x, Z + PZ(s.u) + s.d * (1 - smooth(0, .3, s.u)), 0); if (s.m === M.PV_FALL) return r.ath.place(x, Z + .12 + 2.5 * s.u, 0); if (s.m === M.HJ_LIE) return r.ath.place(x, Z + 2.62, Math.PI); if (s.d < 0) return r.ath.place(x + 1.0, Z - 5.2, .2); r.ath.place(x, this.z0 + s.d, 0); }
  // ── 棒 ──
  /** a=下のはし g=にぎっている所 L=その間の棒の長さ：しなりを円の弧で計算 */
  bend(r, a, g, L) {
    const d = this._d ||= V(0, 0, 0), n = this._n ||= V(0, 0, 0), o = this._o ||= V(0, 0, 0), t = this._t ||= V(0, 0, 0), b = this._b ||= V(0, 0, 0), P = r.pole.geometry.attributes.position, N = r.pole.geometry.attributes.normal; d.copy(g).sub(a); const c = Math.min(L * .9999, d.length()); d.normalize(); n.set(0, -d.z, d.y).normalize(); const q = c / L; let x = Math.sqrt(6 * (1 - q)); for (let i = 0; i < 3 && x > .01; i++) { const f = Math.sin(x) / x - q; x -= f / ((Math.cos(x) * x - Math.sin(x)) / (x * x)); } const top = L + .28; b.crossVectors(d, n);
    for (let i = 0; i <= SEG; i++) { const s = i / SEG * top / L; if (x > .012 && s <= 1) { const R = L / (2 * x), f = -x + 2 * x * s; o.copy(a).addScaledVector(d, R * (Math.sin(f) + Math.sin(x))).addScaledVector(n, R * (Math.cos(f) - Math.cos(x))); t.copy(d).multiplyScalar(Math.cos(f)).addScaledVector(n, -Math.sin(f)); } else if (x > .012) { t.copy(d).multiplyScalar(Math.cos(x)).addScaledVector(n, -Math.sin(x)); o.copy(a).addScaledVector(d, c).addScaledVector(t, (s - 1) * L); } else { t.copy(d); o.copy(a).addScaledVector(d, s * L); }
      const w = this._w ||= V(0, 0, 0); w.crossVectors(b, t).normalize(); for (let j = 0; j < SID; j++) { const an = j / SID * 6.283, k = i * SID + j, rad = .021, cx = Math.cos(an), sy = Math.sin(an); N.setXYZ(k, w.x * cx + b.x * sy, w.y * cx + b.y * sy, w.z * cx + b.z * sy); P.setXYZ(k, o.x + (w.x * cx + b.x * sy) * rad, o.y + (w.y * cx + b.y * sy) * rad, o.z + (w.z * cx + b.z * sy) * rad); } } P.needsUpdate = N.needsUpdate = true;
  }
  poles(dt) {
    const A = this._A ||= V(0, 0, 0), G = this._G ||= V(0, 0, 0); for (const r of this.racers) {
      if (!r.ready || !r.pole) continue; const s = r.S, x = this.laneOf(r), L = r.pL || 4.7; if (s.m === M.PV_RUN || s.m === M.PV) { r.ath.group.updateMatrixWorld(true); r.ath.bones.fingAR.getWorldPosition(G); A.set(x, .02, this.Z - .72); }
      if (s.m === M.PV_RUN) { r.pf = 0; const e = (62 * (1 - smooth(4, B - 5, s.d)) + 5) * Math.PI / 180, l = L, T = this._T ||= V(0, 0, 0); T.set(G.x + .05, G.y + Math.sin(e) * l, G.z + Math.cos(e) * l); T.lerp(A, s.u * s.u); const k = l / Math.max(.1, T.distanceTo(G)); if (s.u < .98) T.sub(G).multiplyScalar(k).add(G); T.y = Math.max(.03, T.y); this.bend(r, T, G, l); r.pole.visible = true; }
      else if (s.m === M.PV && !r.pf) { this.bend(r, A, G, L); r.pole.visible = true; if (s.u > .5 && A.distanceTo(G) > L * .995) { r.pf = 1e-3; r.pa = Math.atan2(G.z - A.z, G.y - A.y); } if (s.u > .93) { r.pf = 1e-3; r.pa = Math.atan2(G.z - A.z, G.y - A.y); } }
      else if (r.pf) { r.pf += dt; r.pw = (r.pf < .02 ? -.25 : r.pw - (1.4 + Math.abs(r.pa) * 2.4) * dt); r.pa = Math.max(-1.53, r.pa + r.pw * dt); G.set(x + .1 * r.pf, .03 + Math.cos(r.pa) * L, this.Z - .72 + Math.sin(r.pa) * L); A.set(x, .02, this.Z - .72); this.bend(r, A, G, L); if (r.pf > 3.2) r.pole.visible = false; } else r.pole.visible = false;
    }
  }
  // ── 自分の試技 ──
  ready() { this.st = 'ready'; this.qs = []; this.pt = 0; this.ui.jump('突っこむ'); this.ui.pads(true); this.my.pL = poleL(this.my.B.h + .5); this.my.pf = 0; }
  actNote() { const E = this.eng; return { id: 1, s: 2, x: '突っこむ', t: (B - E.d) / Math.max(3, E.v) }; }
  input(e) {
    const U = this.ui, E = this.eng, off = clamp((e.t - this.app.frameT) / 1000, -.05, .05); if (e.k === 'down') U.padDown(e.side, true); if (e.k === 'up') { U.padDown(e.side, false); U.padDown(2, false); return; } if (this.view !== 'pov' || !this.my) return;
    if (this.st === 'ready' && e.k === 'down' && this.t > this.at0 + .3) { E.start(); this.st = 'run'; U.msg(''); this.pov.hit(.3); return; } if (this.st === 'run') { if (e.k === 'down') this.runTap(e, off); if (e.k === 'jump') { U.padDown(2, true); this.plant(off); } return; }
    if (this.st === 'air' && e.k === 'jump') { U.padDown(2, true); const k = this.qs[1] ? 2 : 1, err = (this.u - [0, C2, C3][k]) * TV / SLOW + off - E.L.v; if (this.qs[k] || err < -.42) return; this.hitQ(k, err); }
  }
  hitQ(k, err) { const E = this.eng, j = judgeOf(err, this.app.opt.easy); if (Math.abs(err) < .16) E.learn(err); this.qs[k] = { j, q: qOf(j, this.app.opt.easy) }; this.ui.judge(j, 2, null, err); if (j) { this.snd.tap(j); this.app.vib(18); } this.snd.whoosh(.5 + j * .12, .4); this.ui.jump(k === 1 ? 'こえる' : null); if (k === 1) this.snd.twang(.8); }
  /** 突っこむ：早く押しても、ふみきりの場所までは走る */
  plant(off) { const E = this.eng, err = (E.d - B) / Math.max(3, E.v) + off - E.L.v; if (this.pt || err < -.40) return; this.pt = 1; const j = judgeOf(err, this.app.opt.easy); if (Math.abs(err) < .16) E.learn(err); this.qs = [{ j, q: qOf(j, this.app.opt.easy) }]; this.ui.judge(j, 2, null, err); if (j) { this.snd.tap(j); this.app.vib(18); } this.noRing(); this.ui.pads(false); this.ui.one(true); this.ui.hint(''); this.ui.jump('引き上げる'); if (E.d > B - .2) this.leave(); }
  leave() { const E = this.eng; this.pv = E.v; this.od = E.d - B; this.st = 'air'; this.u = 0; this.snd.step(0, 13, true, 0, 1.7); this.snd.clip(); this.snd.twang(1); this.pov.hit(.9); this.app.vib(60); this.H = this.lift3() + .16; this.hz = this.H; this.my.pL = poleL(this.H); }
  lift3() { return poleLift(this.pv, [0, 1, 2].map(i => this.qs[i]?.q ?? (i ? .55 : .1))); }
  tryStep(dt) {
    this.barsStep(dt); this.poles(dt); if (!this.my) return; const E = this.eng, s = this.my.S, t = this.t, U = this.ui; s.t = t; s.w = 0;
    if (this.st === 'ready') { s.m = M.PV_RUN; s.d = 0; s.v = .05; s.u = 0; s.ph = .06; this.v = 0; if (t - this.at0 > 7.5) { E.start(); this.st = 'run'; U.msg(''); } if (((t - this.at0) % .62) < dt) this.snd.clapOnce(.6); return; }
    if (this.st === 'run') { this.runStep(dt); Object.assign(s, { m: M.PV_RUN, d: E.d, v: E.v, ph: E.ph % 1, dr: E.drive * .5, fat: E.fat, u: smooth(B - 9, B - .3, E.d) }); this.v = E.v; this.zone = E.zone; const left = B - E.d; if (this.pt) { if (left < .1) this.leave(); return; } U.jump('突っこむ', left < 1.2 && left > -.3); U.hint(left > 0 ? `ふみきりまで ${left.toFixed(0)}m` : ''); if (E.d > B + 1.5) { this.st = 'dead'; this.lt = 0; E.ease(.8, .6); this.noRing(); U.jump(null); U.pads(false); this.result(0); } return; }
    if (this.st === 'air') {
      this.u = Math.min(1, this.u + dt * SLOW / TV); const u = this.u; for (const k of [1, 2]) if (!this.qs[k] && u > [0, C2, C3][k] + .115) { this.qs[k] = { j: 0, q: .05 }; this.ui.judge(0, 2); U.jump(k === 1 ? 'こえる' : null); } this.H = this.lift3() + .16; this.hz += (this.H - this.hz) * (1 - Math.exp(-dt * 7)); Object.assign(s, { m: M.PV, u, x: this.hz, d: this.od, v: 0 }); this.v = 5; U.speed(this.pv * (1 - .5 * u), 1 - u * .5);
      const N = []; if (!this.qs[1]) N.push({ id: 2, s: 2, x: '引き上げる', t: (C2 - u) * TV / SLOW }); if (!this.qs[2]) N.push({ id: 3, s: 2, x: 'こえる', t: (C3 - u) * TV / SLOW }); U.notes(N); U.clock(`${Math.max(0, 1.1 + (this.hz - 1.1) * smooth(.1, 1, u)).toFixed(1)}m`);
      if (u >= 1) { this.lift = this.lift3(); this.st = 'fall'; this.fu = 0; this.fT = pvFallT(this.hz); this.noRing(); U.jump(null); U.clock(`${this.my.B.h.toFixed(2)}m`); if (this.lift < this.my.B.h) { this.dropBar(this.my); this.net.send({ t: 'e', k: 'drop', i: this.net.id }); this.app.vib(60); } else this.snd.roarHit(.8); } return;
    }
    if (this.st === 'fall') { this.fu = Math.min(1, this.fu + dt * .68 / this.fT); Object.assign(s, { m: M.PV_FALL, u: this.fu, x: this.hz, d: 0, v: 0 }); this.v = 12 * this.fu; if (((this.t * 6) | 0) !== this.wq) { this.wq = (this.t * 6) | 0; this.snd.whoosh(.12 + .3 * this.fu, .2); } if (this.fu >= 1) { this.st = 'land'; this.lt = 0; this.snd.mat(1.2); this.pov.hit(1.1); this.app.vib(90); this.result(this.lift); } return; }
    if (this.st === 'land') { this.lt += dt; this.v = 0; this.zone = 0; U.speed(0, 0); s.m = M.HJ_LIE; s.t = this.lt; if (this.lt > 1.7) this.view = 'tv'; if (this.lt > 2.8) { s.m = this.recN > 0 ? M.WIN : M.SAD; s.d = -1; } }
    if (this.st === 'dead') { this.lt += dt; this.zone = 0; E.update(dt); Object.assign(s, { m: E.v > .8 ? M.RUN : M.SAD, d: Math.min(B + 2.2, E.d), v: E.v, ph: E.ph % 1, u: 0 }); this.v = E.v; if (this.lt > 1.8) this.view = 'tv'; }
    if (this.st === 'out') { s.m = M.CLAP; s.d = -1; }
  }
  onBegin() { this.ui.one(false); super.onBegin(); }
  cpuStep(r, t, dt) {
    const s = r.S, p = r.pl?.[this.a]; s.t = t; s.w = 0; if (!p) { s.m = M.CLAP; s.d = -1; s.v = 0; this.cpuMark(r); return; } if (!p.tr) { p.tr = cpuTrace('pv', r.info.seed + this.a * 7, r.info.lv, { len: 90 }); let i = 0; while (p.tr.rows[i * 4] < B) i++; p.tt = p.tr.react + i / 60; } r.pL = poleL(p.lift + .16); const x = t - p.t0;
    if (x < 0) { s.m = M.STAND; s.d = -1; s.v = 0; r.pf = 0; return; } if (x < p.tt) { cpuAt(p.tr, x, s); s.m = M.PV_RUN; s.dr *= .5; s.u = smooth(B - 9, B - .3, s.d); return; } const H = p.lift + .16, u = (x - p.tt) / TV; if (u < 1) { Object.assign(s, { m: M.PV, u, x: H, d: 0, v: 0 }); return; }
    const f = (x - p.tt - TV) / pvFallT(H); if (f < 1) { if (!p.ok) this.dropBar(r, 0); Object.assign(s, { m: M.PV_FALL, u: f, x: H, d: 0, v: 0 }); return; } this.cpuMark(r); const y = x - p.tt - TV - pvFallT(H); s.v = 0; if (y < 2) { s.m = M.HJ_LIE; s.t = y; } else { s.m = p.ok ? M.FIST : M.SAD; s.d = -1; }
  }
  crowdFor() { return this.st === 'air' || this.st === 'fall' ? .85 : this.st === 'run' ? .5 : this.st === 'land' && this.recN > 0 ? .9 : .3; }
  camera(dt) {
    const t = this.t, x = this.my ? this.laneOf(this.my) : 0, Z = this.Z; if (t < -50 || this.st === 'intro') { const u = clamp(t / 4.2, 0, 1), k = u * u * (3 - 2 * u); this.look(V(this.cx + 9 - k * 4, 2.2 + k * 2.4, Z - 9 + k * 2), V(this.cx - .5, 2.6, Z + .5), 50); this.focus.set(this.cx, 0, Z); this.blur = 0; return; }
    if (this.view === 'pov' && this.my) {
      const s = this.my.S, D = Math.PI / 180, P = o => { this.pov.update(dt, this.my.ath, { v: 0, ph: 0, back: -.04, up: .06, quick: 9, bob: 1, fovAdd: 14, ...o }); this.focus.set(x, 0, Z - 3); this.blur = 0; }; if (this.app.opt.shake === 0 && this.st !== 'run' && this.st !== 'ready' && this.st !== 'dead') { const y = this.my.ath.bones.head.getWorldPosition(this._cy ||= V(0, 0, 0)).y; return this.calmCam(dt, V(x + 6.6, 1.6 + y * .35, Z - 6.4), V(x, Math.max(1.2, y * .92), Z - 1.4), 56); } if (this.st === 'air') { P({ yaw: YAW(this.u) * D, pitch: PITCH(this.u), roll: .3 * Math.sin(smooth(.55, .95, this.u) * Math.PI) }); const c = this.cam, q = smooth(.52, .68, this.u), f = c.getWorldDirection(this._cd ||= V(0, 0, 0)); c.position.x += f.x * .42 * q; c.position.z += f.z * .42 * q; c.position.y -= .10 * q; c.updateMatrixWorld(); return; } if (this.st === 'fall') { P({ yaw: Math.PI, pitch: -56 + 104 * smooth(.05, .9, this.fu), back: -.10 }); this.blur = .3 * this.fu; return; } if (this.st === 'land') { P({ yaw: Math.PI, pitch: 48, quick: 5 }); return; }
      const left = B - s.d; this.pov.update(dt, this.my.ath, { pitch: this.st === 'run' ? -8 + 12 * smooth(9, 1, left) : -8, v: this.v, ph: s.ph, back: .13, up: .04, fovAdd: this.zone * 6, bob: 1, quick: 6 }); this.focus.copy(this.my.ath.group.position); this.focus.z += 3; this.blur = this.v / 12; return;
    }
    this.blur = 0; const h = this.my?.B.h || 4; this.look(V(x + 6.6, h * .55, Z - 7.6), V(x - .3, h * .62, Z + .2), 54, 1 - Math.exp(-dt * 4)); this.focus.set(x, 0, Z);
  }
}
