// ev_shot.js  砲丸投げ：長おしでパワーをためる → MAXではなす → 左足をつく → 緑の角度で押し出す
import { Throw, flight, THREE, V, M, smooth, clamp, D } from './throw.js';
import { SP_YAW, SP_Z } from './moves.js';
const B1 = 1.0, B2 = 1.62, B3 = 2.24;                 // CPU の、右足・左足・押し出しの時刻(秒)
const KICK = .13, PLANT = .75;                        // 自分：はなしてから、右足でける・左足をつくまで
/** はなす速さ：パワー・左足・押し出しの角度 */
export const shotV = (pw, q2, qa) => 7.6 + 7.24 * (.60 * pw + .17 * q2 + .23 * qa);
/** ゲームの時刻 → 動きの時刻（moves.js の SP） */
const PT = t => t < B1 ? t * 1.0 : t < B2 ? 1.0 + (t - B1) * .85 / .62 : 1.85 + (t - B2) * .27 / .62;
export class Shot extends Throw {
  constructor(app, cfg) { super(app, cfg, { Z: -14, RAD: 1.0675, wide: 5, lines: [8, 24, 1], numSize: 1.0, big: 20, tvX: 7.5, tvY: 2.6, H: 2.12, rest: .06 }); this.title = '砲丸投げ'; this.lead = 'パワーをためて、MAXではなす → 左足 → 緑の角度で押し出す'; this.go1 = 'まん中のボタンを長おし'; this.one = true; this.slot = 22; this.gap = 3.8; this.REL = B3 + .36; }
  makeTool() { const g = new THREE.Group(), m = new THREE.Mesh(new THREE.SphereGeometry(.062, 24, 16), new THREE.MeshStandardMaterial({ color: '#c9a43a', metalness: .85, roughness: .32 })); m.castShadow = true; g.add(m); return g; }
  dress() { // 足どめ材
    const s = new THREE.Shape(), a = .565, R = this.RAD; s.absarc(0, 0, R + .114, Math.PI / 2 - a, Math.PI / 2 + a, false); s.absarc(0, 0, R + .002, Math.PI / 2 + a, Math.PI / 2 - a, true); const g = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: false, curveSegments: 20 }); g.rotateX(Math.PI / 2); const m = new THREE.MeshStandardMaterial({ color: '#f4f5f6', roughness: .55 }); for (const r of this.racers) { const b = new THREE.Mesh(g, m); b.position.set(this.laneOf(r), .115, this.Z); b.castShadow = true; this.grp.add(b); r.ball = this.makeTool(); r.ath.attach(r.ball, 'handR', [0, 0, 0]); this.off.push(() => { r.ball?.removeFromParent(); }); const rig = r.ath.rig, inv = rig.pre.handR.clone().invert(), f = rig.rest.fingAR.clone().sub(rig.rest.handR); r.ball.position.copy(f.multiplyScalar(.92)).add(V(.055, 0, 0).applyQuaternion(inv)); }
  }
  hold(r, on) { if (r.ball) r.ball.visible = on; }
  yawOf(s) { return s.m === M.SP ? SP_YAW(s.t) : 0; } zOf(s) { return s.m === M.SP ? SP_Z(s.t) : .30; }
  // ── パワーメーター：長おしでためて、上がりきった所ではなす ──
  reset() { this.pt = 0; this.pw = this.q2 = this.qa = null; this.dn = null; this.idle = 0; this.ui.jump('長おしでパワー'); this.ui.pads(false); this.ui.power({ v: 0, t: 0, u: '%', n: 'パワー' }); }
  input(e) {
    const U = this.ui, off = clamp((e.t - this.app.frameT) / 1000, -.05, .05); if (e.k === 'up') U.padDown(2, false); if (this.view !== 'pov' || !this.my) return; if (e.k !== 'up') U.padDown(2, true);
    if (e.k === 'up') { if (this.st === 'charge' && e.side === this.dn) this.fire(off); return; }
    if (this.st === 'ready' && this.t > this.at0 + .3) { this.dn = e.side; this.go2(); return; }
    if (this.st === 'seq' && this.q2 == null) { const r = this.press(PLANT, off); if (r.err < -.34) return; this.q2 = r.q; U.judge(r.j, 2, null, r.err); if (r.j) { this.snd.tap(r.j); this.app.vib(20); } U.jump('押し出す'); return; }
    if (this.st === 'push' && this.pt > .06) this.throwIt(off);
  }
  go2() { this.st = 'charge'; this.ct = 0; this.ui.msg(''); this.ui.hint(''); this.ui.jump('MAXではなす'); this.pov.hit(.15); this.snd.breath(false, 1); }
  /** ためている時間 → パワー 0〜1（上がって、下がってをくり返す） */
  charge(t) { const c = this.app.opt.easy ? 1.2 : .92, u = Math.abs(t / c - (2 * Math.floor(t / c / 2) + 1)); return 1 - u ** 1.2; }
  /** はなした：パワーが決まる → すべるように動いて、左足をつく */
  fire(off) { const E = this.eng, c = this.app.opt.easy ? 1.2 : .92, t = Math.max(0, this.ct + off - E.L.v), p = this.pw = t < .12 ? .12 : this.charge(t), e = t - c * (2 * Math.floor(t / c / 2) + 1), j = p > .94 ? 3 : p > .84 ? 2 : p > .66 ? 1 : 0; if (Math.abs(e) < .16) E.learn(e); this.st = 'seq'; this.q = 0; this.s0 = this.my.S.t; this.dn = null; this.ui.power({ v: p, t: Math.round(p * 100), u: '%', n: 'パワー' }); this.ui.powerHit(j); this.ui.judge(j, 2, j === 3 ? 'MAX！' : `${Math.round(p * 100)}%`, e); if (j) this.snd.tap(j); this.snd.whoosh(.4 + p * .5, .5); this.app.vib(15 + 35 * p); this.pov.hit(.15 + .25 * p); this.ui.jump('左足をつく'); }
  deg() { return clamp(12 + this.pt * 64, 12, 62); }
  throwIt(off = this.eng.L.v) {
    this.pt = Math.max(0, this.pt + off - this.eng.L.v); const deg = this.deg(), a = Math.abs(deg - 39), ea = this.app.opt.easy, w = ea ? 1.5 : 1, j = a < 5 * w ? 3 : a < 10 * w ? 2 : a < 16 * w ? 1 : 0; this.qa = clamp(1.04 - a / (15 * w), .1, 1); const v = shotV(this.pw, this.q2 ?? .08, this.qa), f = flight(v, deg, this.H), rec = Math.floor((f.R - .12) * 100) / 100; this.st = 'throw'; this.tt = 0; this.p = { v: +v.toFixed(3), deg: +deg.toFixed(2), land: rec, az: +(((this.q2 ?? .1) - .6) * 5).toFixed(2) }; this.noRing(); this.ui.msg(''); this.ui.gauge(null); this.ui.jump(null); this.ui.judge(j, 2, `${Math.round(deg)}°`); if (j) this.snd.tap(j); this.snd.breath(true, 1.5); this.snd.whoosh(1, .3); this.app.vib(45);
  }
  tryStep(dt) {
    this.flights(dt); if (!this.my) return; const s = this.my.S, t = this.t, U = this.ui; s.d = 0; s.v = 0; s.x = 0;
    if (this.st === 'ready') { s.m = M.SP; s.t = 0; this.v = 0; U.hint(this.a ? '' : '長おしでため、MAXではなす'); if (((t - this.at0) % .66) < dt) this.snd.clapOnce(.6); this.noRing(); if ((this.idle += dt) > 12) { this.idle = 0; U.power(null); this.st = 'dead'; this.lt = 0; this.ot = 0; this.foul('時間切れ<small>まん中を長おしして、パワーをためよう</small>'); } return; }
    if (this.st === 'charge') {
      const o = this.charge(this.ct); this.ct += dt; const p = this.charge(this.ct), c = clamp(this.ct / .9, 0, 1); s.m = M.SP; s.t = .10 + .66 * smooth(0, 1, c) + (p > .9 ? Math.sin(t * 70) * .006 : 0); this.v = 0; U.power({ v: p, t: Math.round(p * 100), u: '%', n: 'パワー' }); if (o < .955 && p >= .955) this.snd.tick?.(true); if (((this.ct * 9) | 0) !== this.cq) { this.cq = (this.ct * 9) | 0; this.snd.whoosh(.08 + .22 * p, .12); } if (this.ct > 5.4) this.fire(0); return;
    }
    if (this.st === 'seq') {
      const o = this.q; this.q += dt; const q = this.q; s.m = M.SP; s.t = q < KICK ? this.s0 + (1 - this.s0) * smooth(0, KICK, q) : 1 + (q - KICK) * .85 / .62; this.v = 3 * smooth(.05, .6, q); U.speed(8.1 * smooth(0, PLANT, q), this.pw); this.notesOf(this.q2 == null ? [{ id: 2, s: 2, b: PLANT, x: '左足' }] : []); if (o < KICK && q >= KICK) { this.snd.step(1, 8); this.pov.hit(.25); } if (o < KICK + .42 && q >= KICK + .42) this.snd.step(1, 8); if (o < PLANT && q >= PLANT) { this.snd.step(0, 10); this.pov.hit(.35); this.app.vib(20); }
      if (q > PLANT + .13) { this.st = 'push'; this.pt = 0; if (this.q2 == null) { this.q2 = .08; U.judge(0, 2, 'おそい'); } U.jump('押し出す'); this.ui.msg('緑で押す！', false); } return;
    }
    if (this.st === 'push') { this.pt += dt; s.m = M.SP; s.t = Math.min(2.44, 1.98 + this.pt * .62); const d = this.deg(); U.gauge({ v: d / 62, zone: [29 / 62, 49 / 62], t: Math.round(d) + '°' }); U.notes(null); U.band((39 - d) / 64); if (d >= 62) { this.st = 'throw'; this.tt = 0; this.p = null; this.ui.msg(''); this.ui.gauge(null); } return; }
    if (this.st === 'throw') { this.tt += dt; s.m = M.SP; s.t = Math.min(2.6, 2.44 + this.tt * 1.9); if (this.tt >= .085) { U.power(null); if (!this.p) { this.st = 'dead'; this.lt = 0; this.ot = s.t; this.my.fl = null; return this.foul('ファウル<small>足が円の外に出ました</small>'); } this.ot = s.t; U.speed(this.p.v, clamp((this.p.v - 8) / 6.8, 0, 1)); this.launch(this.p); } return; }
    if (this.st === 'fly') { s.m = M.SP; s.t = Math.min(4, this.ot + this.f.t * 1.05); this.flyStep(); return; }
    if (this.st === 'land') { this.landStep(dt); s.m = this.recN > 17 ? M.FIST : M.STAND; s.t = this.lt; }
    if (this.st === 'dead') { this.lt += dt; s.m = M.SP; s.t = Math.min(4, this.ot + this.lt); if (this.lt > 1.8) this.view = 'tv'; }
  }
  dispose() { this.ui.power(null); super.dispose(); }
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
