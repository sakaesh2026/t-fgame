// ev_shot.js  砲丸投げ：右足でける → 左足をつく → 押し出して、緑の角度ではなす
import { Throw, flight, THREE, V, M, smooth, clamp, D } from './throw.js';
import { SP_YAW, SP_Z } from './moves.js';
const B1 = 1.0, B2 = 1.62, B3 = 2.24;                 // 右足・左足・押し出しの時刻(秒)
export const shotV = (q1, q2, q3) => 8.1 + 6.72 * (.28 * q1 + .30 * q2 + .42 * q3);
/** ゲームの時刻 → 動きの時刻（moves.js の SP） */
const PT = t => t < B1 ? t * 1.0 : t < B2 ? 1.0 + (t - B1) * .85 / .62 : 1.85 + (t - B2) * .27 / .62;
export class Shot extends Throw {
  constructor(app, cfg) { super(app, cfg, { Z: -14, RAD: 1.0675, wide: 5, lines: [8, 24, 1], numSize: 1.0, big: 20, tvX: 7.5, tvY: 2.6, H: 2.12, rest: .06 }); this.title = '砲丸投げ'; this.lead = '右・左・押し出す。3回のうち、いちばん遠い記録で勝負'; this.go1 = 'タップで始める'; this.slot = 17; this.gap = 3.8; this.REL = B3 + .36; }
  makeTool() { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(.062, 24, 16), new THREE.MeshStandardMaterial({ color: '#c9a43a', metalness: .85, roughness: .32 })); m.castShadow = true; g.add(m); return g; }
  dress() { // 足どめ材
    const s = new THREE.Shape(), a = .565, R = this.RAD; s.absarc(0, 0, R + .114, Math.PI / 2 - a, Math.PI / 2 + a, false); s.absarc(0, 0, R + .002, Math.PI / 2 + a, Math.PI / 2 - a, true); const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: false, curveSegments: 20 }); g.rotateX(Math.PI / 2); const m = new THREE.MeshStandardMaterial({ color: '#f4f5f6', roughness: .55 }); for (const r of this.racers) { const b = new THREE.Mesh(g, m); b.position.set(this.laneOf(r), .115, this.Z); b.castShadow = true; this.grp.add(b); r.ball = this.makeTool(); r.ath.attach(r.ball, 'handR', [0, 0, 0]); this.off.push(() => { r.ball?.removeFromParent(); }); const rig = r.ath.rig, inv = rig.pre.handR.clone().invert(), f = rig.rest.fingAR.clone().sub(rig.rest.handR); r.ball.position.copy(f.multiplyScalar(.92)).add(V(.055, 0, 0).applyQuaternion(inv)); }
  }
  hold(r, on) { if (r.ball) r.ball.visible = on; }
  yawOf(s) { return s.m === M.SP ? SP_YAW(s.t) : 0; } zOf(s) { return s.m === M.SP ? SP_Z(s.t) : .30; }
  reset() { this.pt = 0; this.q1 = this.q2 = this.q3 = null; this.ui.jump('押し出す'); }
  input(e) {
    const U = this.ui, off = clamp((e.t - this.app.frameT) / 1000, -.05, .05); if (e.k === 'down') U.padDown(e.side, true); if (e.k === 'up') { U.padDown(e.side, false); U.padDown(2, false); } if (this.view !== 'pov' || !this.my) return;
    if (this.st === 'ready' && (e.k === 'down' || e.k === 'jump') && this.t > this.at0 + .3) { this.go2(); return; }
    if (this.st === 'seq') {
      if (e.k === 'down') { const k = e.side === 1 ? 'q1' : 'q2', b = e.side === 1 ? B1 : B2; if (this[k] != null) return; const r = this.press(b, off); if (r.err < -.34 || r.err > .3) return; this[k] = r.q; U.judge(r.j, e.side, null, r.err); if (r.j) this.snd.tap(r.j); return; }
      if (e.k === 'jump') { U.padDown(2, true); const r = this.press(B3, off); if (r.err < -.34) return; this.push(r); }
      return;
    }
    if (this.st === 'push' && e.k === 'up') this.throwIt(off);
  }
  go2() { this.st = 'seq'; this.q = 0; this.ui.msg(''); this.pov.hit(.2); this.snd.breath(false, .8); }
  push(r) { this.st = 'push'; this.pt = 0; this.q3 = r ? r.q : .05; this.noRing(); this.ui.msg('緑で離す！', false); if (r) { this.ui.judge(r.j, 2, null, r.err); if (r.j) this.snd.tap(r.j); } this.snd.breath(true, 1); this.snd.whoosh(.4, .4); this.pov.hit(.3); this.app.vib(20); }
  deg() { return clamp(12 + this.pt * 64, 12, 62); }
  throwIt(off = this.eng.L.v) {
    this.pt = Math.max(0, this.pt + off - this.eng.L.v); const deg = this.deg(), v = shotV(this.q1 ?? .08, this.q2 ?? .08, this.q3), f = flight(v, deg, this.H), rec = Math.floor((f.R - .12) * 100) / 100, a = Math.abs(deg - 39); this.st = 'throw'; this.tt = 0; this.p = { v: +v.toFixed(3), deg: +deg.toFixed(2), land: rec, az: +(((this.q2 ?? .1) - .6) * 5).toFixed(2) }; this.ui.msg(''); this.ui.gauge(null); this.ui.jump(null); this.ui.judge(a < 5 ? 3 : a < 10 ? 2 : 1, 2, `${Math.round(deg)}°`); this.snd.breath(true, 1.3); this.snd.whoosh(.9, .3);
  }
  tryStep(dt) {
    this.flights(dt); if (!this.my) return; const s = this.my.S, t = this.t, U = this.ui; s.d = 0; s.v = 0; s.x = 0;
    if (this.st === 'ready') { s.m = M.SP; s.t = 0; this.v = 0; U.hint(this.a ? '' : '右 → 左 → 押し出す の順に、線に来たら押す'); if (t - this.at0 > 7.5) this.go2(); if (((t - this.at0) % .66) < dt) this.snd.clapOnce(.6); this.noRing(); return; }
    if (this.st === 'seq') { const o = this.q; this.q += dt; s.m = M.SP; s.t = PT(this.q); this.v = 2 * smooth(.9, 1.5, this.q); U.hint(''); U.speed(8.1 * smooth(.9, 2.3, this.q), .5); this.notesOf([{ id: 1, s: 1, b: B1 }, { id: 2, s: 0, b: B2 }, { id: 3, s: 2, b: B3, x: '押し出す' }].filter(n => !(n.id === 1 && this.q1 != null) && !(n.id === 2 && this.q2 != null))); this.ringAt(1, this.q1, B1); this.ringAt(0, this.q2, B2); if (o < B1 && this.q >= B1) { this.snd.step(1, 7); this.pov.hit(.25); } if (o < 1.42 && this.q >= 1.42) this.snd.step(1, 8); if (o < B2 && this.q >= B2) { this.snd.step(0, 9); this.pov.hit(.3); } if (this.q > B3 + .32) this.push(null); return; }
    if (this.st === 'push') { this.pt += dt; s.m = M.SP; s.t = Math.min(2.44, 2.12 + this.pt * .46); U.gauge({ v: (this.deg() - 0) / 62, zone: [31 / 62, 47 / 62], t: Math.round(this.deg()) + '°' }); if (this.deg() >= 62) { this.st = 'throw'; this.tt = 0; this.p = null; this.ui.msg(''); this.ui.gauge(null); } return; }
    if (this.st === 'throw') { this.tt += dt; s.m = M.SP; s.t = Math.min(2.6, 2.44 + this.tt * 1.9); if (this.tt >= .085) { if (!this.p) { this.st = 'dead'; this.lt = 0; this.ot = s.t; this.my.fl = null; return this.foul('ファウル<small>足が円の外に出ました</small>'); } this.ot = s.t; U.speed(this.p.v, clamp((this.p.v - 8) / 6.8, 0, 1)); this.launch(this.p); } return; }
    if (this.st === 'fly') { s.m = M.SP; s.t = Math.min(4, this.ot + this.f.t * 1.05); this.flyStep(); return; }
    if (this.st === 'land') { this.landStep(dt); s.m = this.recN > 17 ? M.FIST : M.STAND; s.t = this.lt; }
    if (this.st === 'dead') { this.lt += dt; s.m = M.SP; s.t = Math.min(4, this.ot + this.lt); if (this.lt > 1.8) this.view = 'tv'; }
  }
  ringAt(side, done, b) { const k = (b - this.q) / .62; this.ui.ring(side, done == null && k > 0 && k <= 1 ? k : 0); }
  show(r, f, u, p) { r.fly.visible = true; r.fly.position.copy(p); }
  cpuThrow(P, q, fx) { const deg = 39 + (q() - .5) * 12 * (1.3 - P), v = shotV(P, P, P), rec = fx ?? (q() < .08 ? null : Math.floor((flight(v, deg, this.H).R - .12) * 100) / 100), az = (q() - .5) * 14; return { v: fx ? 14.2 : v, deg, land: fx ? fx : rec ?? flight(v, deg, this.H).R, rec, az }; }
  cpuPose(r, s, x) { s.v = 0; s.m = M.SP; const T = this.REL; s.t = x < B3 ? PT(x) : x < T ? 2.12 + (x - B3) / (T - B3) * .48 : Math.min(4, 2.6 + (x - T) * 1.0); if (x > T + 2.2) { s.m = M.STAND; s.t = x; } }
  povCam(dt) {
    const s = this.my.S, T = s.m === M.SP ? s.t : 0, hy = T < 1.4 ? 0 : -46 * smooth(1.4, 1.85, T) * (1 - smooth(1.95, 2.5, T)), yaw = (SP_YAW(T) + hy) * D, pitch = T < .5 ? -8 : T < 1.4 ? -8 - 34 * smooth(.4, 1, T) : -42 + 34 * smooth(1.4, 2.1, T) + 18 * smooth(2.2, 2.6, T); this.pov.update(dt, this.my.ath, { yaw, pitch, v: this.v, ph: 0, back: .12, up: .05, quick: 7, bob: 1, fovAdd: this.st === 'push' ? 6 : 0 }); this.focus.set(this.laneOf(this.my), 0, this.Z + 3); this.blur = this.st === 'push' ? .35 : .1;
  }
  flyCam(dt) {
    const f = this.f, u = clamp(f.t / f.T, 0, 1), c = this.cam, p = this.fpos(f, u, this._p ||= V(0, 0, 0)); this.blur = 0; this.focus.set(f.x1, 0, f.z1);
    if (this.st === 'fly' && u < .62) { const e = this._e ||= V(0, 0, 0); this.my.ath.eye(e); c.position.set(e.x, e.y + .05, e.z - .1); c.up.set(0, 1, 0); const q = this._fq ||= V(0, 0, 0); if (u < .02) q.copy(p); q.lerp(p, 1 - Math.exp(-dt * 14)); c.lookAt(q); c.fov = (c.aspect < 1 ? 84 : 66) - 30 * smooth(.05, .6, u); c.updateProjectionMatrix(); c.updateMatrixWorld(); return; }
    this.landCam(f, this.st === 'land' ? this.lt : 0); c.lookAt(f.x1, .12 + (this.st === 'land' ? 0 : p.y * .42), f.z1 - (1 - u) * 5); c.fov = (c.aspect < 1 ? 74 : 54); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
