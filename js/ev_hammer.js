// ev_hammer.js  ハンマー投げ：回るたびに、いちばん低い所でボタン → 最後に「はなす」
import { Throw, flight, THREE, V, M, smooth, clamp, D } from './throw.js';
import { canvasTex } from './textures.js';
import { track } from './moves.js';
import { COLORS } from './racer.js';
const WIND = 1.9, CUE = [WIND, WIND + .95, WIND + 1.75, WIND + 2.43], REL = WIND + 3.14;       // 4回の「回す」と、はなす時刻(秒)
const K = [[CUE[0], 0, .92], [CUE[1], 1, 1.16], [CUE[2], 2, 1.36], [CUE[3], 3, 1.60], [REL, 4.25, 1.96]];     // [時刻, 回った数, 回る速さ]
/** 時刻 → 回った数 */
export const turns = t => { if (t <= K[0][0]) return 0; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [a, A, m] = K[i - 1], [b, B, n] = K[i], h = b - a, u = (t - a) / h; return A * (1 + 2 * u) * (1 - u) ** 2 + h * m * u * (1 - u) ** 2 + B * u * u * (3 - 2 * u) - h * n * u * u * (1 - u); } return 4.25 + (t - REL) * 1.96; };
export const hammerV = q => 18.6 + 10.75 * (q[0] * .17 + q[1] * .2 + q[2] * .22 + q[3] * .22 + q[4] * .19);
const WIRE = 1.19;
export class Hammer extends Throw {
  constructor(app, cfg) { const n = cfg.entries.length; super(app, cfg, { Z: -44, RAD: 1.0675, wide: n > 5 ? 7 : 8.5, lines: [30, 90, 10], numSize: 2.6, big: 80, tvX: 20, tvY: 9, H: 1.6, rest: .06 }); this.title = 'ハンマー投げ'; this.lead = '4回まわって投げる。黄色い輪が重なる瞬間に押す'; this.go1 = 'タップで始める'; this.slot = 24; this.gap = 4.4; this.REL = REL; this.spin = (app.opt.shake ?? 1) > .7; this.one = true; }
  makeTool(r) { const g = new THREE.Group(), mt = (c, m, q) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: q }), b = new THREE.Mesh(new THREE.SphereGeometry(.060, 20, 14), mt('#c3c8cf', .9, .3)); const w = new THREE.Mesh(new THREE.CylinderGeometry(.0042, .0042, WIRE, 5), mt('#d8dde2', .8, .35)); w.rotation.x = Math.PI / 2; w.position.z = -WIRE / 2; const h = new THREE.Mesh(new THREE.TorusGeometry(.06, .009, 6, 3), mt(COLORS[r.info.col % COLORS.length].c[2], .3, .5)); h.position.z = -WIRE - .03; h.rotation.set(0, Math.PI / 2, 0); for (const m of [b, w, h]) { m.castShadow = true; g.add(m); } return g; }   // +z が鉄球の向き
  dress() { // 囲いの網
    const t = canvasTex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(240,244,248,.85)'; g.lineWidth = 3; for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 6); const net = new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: .55 }), pole = new THREE.MeshStandardMaterial({ color: '#4a5563', roughness: .5, metalness: .4 }), R = Math.min(3.9, this.wide / 2 - .15), g = new THREE.PlaneGeometry(1, 5.2), pg = new THREE.CylinderGeometry(.05, .05, 5.4, 8); this.cage = [];
    for (const r of this.racers) { const x = this.laneOf(r), P = [48, 88, 132, 180, 228, 272, 312].map(a => [x + Math.sin(a * D) * R, this.Z + Math.cos(a * D) * R * 1.05]); const G = new THREE.Group(); P.forEach((p, i) => { const q = new THREE.Mesh(pg, pole); q.position.set(p[0], 2.7, p[1]); G.add(q); if (i) { const o = P[i - 1], m = new THREE.Mesh(g, net); m.scale.x = Math.hypot(p[0] - o[0], p[1] - o[1]); m.position.set((p[0] + o[0]) / 2, 2.7, (p[1] + o[1]) / 2); m.rotation.y = Math.atan2(-(p[1] - o[1]), p[0] - o[0]); G.add(m); } }); this.grp.add(G); this.cage.push(G); r.ham = this.makeTool(r); this.scene.add(r.ham); this.off.push(() => { r.ham.removeFromParent(); r.ham.traverse(o => { o.geometry?.dispose(); }); }); }
  }
  hold(r, on) { if (r.ham) r.ham.visible = on; }
  // s.ph=体の向き（1で1回転。0=後ろ向き） s.u=勢い0〜1　s.w は使わない
  yawOf(s) { return s.m === M.HT_WIND ? 180 : s.m === M.HT_TURN ? 180 + 360 * s.ph : s.m === M.HT_END ? track([[0, 270], [.35, 368], [1.2, 360]])(s.t) : 0; } zOf(s) { return s.m === M.HT_WIND ? -.55 : s.m === M.HT_TURN ? -.55 + s.dr * 1.1 : s.m === M.HT_END ? .55 : .3; }
  reset() { this.hit = []; this.p = null; this.ui.jump('回す'); this.ui.pads(false); }
  input(e) {
    const U = this.ui, off = clamp((e.t - this.app.frameT) / 1000, -.05, .05); if (e.k === 'up') U.padDown(2, false); if (this.view !== 'pov' || !this.my || e.k === 'up') return; if (this.st === 'ready' && this.t > this.at0 + .3) { this.go2(); return; } if (this.st !== 'seq') return; U.padDown(2, true);
    // いちばん近い「回す」か「はなす」に当てはめる
    const T = [...CUE, REL], q = this.q + off - this.eng.L.v; let k = 0; for (let i = 1; i < 5; i++) if (Math.abs(q - T[i]) < Math.abs(q - T[k])) k = i; if (this.hit[k] || Math.abs(q - T[k]) > .32) return; const r = this.press(T[k], off); if (k === 4) return this.letGo(r); this.hit[k] = r; U.judge(r.j, 2, null, r.err); if (r.j) { this.snd.tap(r.j); this.pov.hit(.12 + r.j * .08); this.app.vib(12 + r.j * 8); } this.snd.whoosh(.35 + k * .15, .3);
  }
  go2() { this.st = 'seq'; this.q = 0; this.ui.msg(''); this.snd.breath(false, .8); }
  letGo(r) {
    const q = [0, 1, 2, 3].map(i => this.hit[i]?.q ?? .06), v = hammerV([...q, r.q]), az = r.err / .15 * (this.app.opt.easy ? 7 : 12.5), out = Math.abs(az) > 17.46, cage = Math.abs(az) > 24, deg = 42.2, f = flight(v, deg, this.H), rec = Math.floor(f.R * .984 * 100) / 100; this.ui.judge(r.j, 2, null, r.err); if (r.j) this.snd.tap(r.j); this.snd.whoosh(1.1, .5); this.snd.breath(true, 1.5); this.app.vib(60); this.pov.hit(.8); this.ui.speed(v, clamp((v - 18) / 11, 0, 1)); this.net.send({ t: 'e', k: 'rel', i: this.net.id }); this.my.S.m = M.HT_END; this.my.S.t = 0; this.launch({ v: +v.toFixed(3), deg, land: rec, az: +az.toFixed(2), x: -.75, z: .3, ...(cage ? { cage: 1 } : {}), ...(out ? { out: 1 } : {}) });
  }
  tryStep(dt) {
    this.flights(dt); if (!this.my) { this.aim(); return; } const s = this.my.S, t = this.t, U = this.ui; s.d = 0; s.v = 0; s.x = 0;
    if (this.st === 'ready') { s.m = M.HT_WIND; s.ph = 0; s.t = t; this.v = 0; U.hint(this.a ? '' : '黄色い輪がボタンに重なるたびに押す。4回まわったら「はなす」'); this.noRing(); if (t - this.at0 > 7.5) this.go2(); if (((t - this.at0) % .66) < dt) this.snd.clapOnce(.6); }
    if (this.st === 'seq') {
      this.q += dt; const q = this.q, A = turns(q), n = Math.floor(A + .02), P = this.hit.filter(Boolean).reduce((a, h) => a + h.q, 0) / 4; U.hint(''); if (q < WIND) { s.m = M.HT_WIND; s.ph = (q / WIND * 2) % 1; if (Math.floor(q / WIND * 2) !== this.wq) { this.wq = Math.floor(q / WIND * 2); this.snd.whoosh(.3, .6); } } else { s.m = M.HT_TURN; s.ph = A % 1; s.u = clamp(A / 4.2, 0, 1); s.dr = clamp(A / 4, 0, 1); if (n !== this.tn) { this.tn = n; this.snd.step(n & 1, 7); this.snd.whoosh(.4 + n * .14, .34); } }
      s.v = .31; s.x = q < WIND ? 2 * 2 / WIND : 2 * (turns(q + .03) - turns(q - .03)) / .06; this.v = 2 + 9 * smooth(WIND, REL, q); U.speed(q < WIND ? 0 : 12 + (hammerV([1, 1, 1, 1, 1]) * (.45 + .5 * P) - 12) * smooth(WIND, REL, q), P); U.jump(q > CUE[3] + .2 ? 'はなす' : '回す'); this.notesOf([...CUE.map((b, i) => ({ id: i, s: 2, b, x: `${i + 1}回転` })), { id: 4, s: 2, b: REL, x: 'はなす' }].filter(x => !this.hit[x.id]));
      if (q > REL + .30) { this.net.send({ t: 'e', k: 'rel', i: this.net.id }); s.m = M.HT_END; s.t = 0; this.launch({ v: 20, deg: 30, land: 5, az: 60, cage: 1, x: .75, z: 0 }); }
    }
    if (this.st === 'fly') { s.m = M.HT_END; s.t = this.f.t; s.v = 0; this.flyStep(); } if (this.st === 'land') { this.landStep(dt); s.m = this.recN > 70 ? M.FIST : M.STAND; s.t = this.lt; s.v = 0; } this.aim();
  }
  foul(m) { super.foul(m); this.st = 'land'; }
  /** 手の中のハンマーを、腕の先の向きにそろえる */
  aim() {
    for (const r of this.racers) { const h = r.ham; if (!h?.visible || !r.ready) continue; const s = r.S, b = r.ath.bones, a = this._a ||= V(0, 0, 0), c = this._c ||= V(0, 0, 0); r.ath.group.updateMatrixWorld(true); b.fingAL.getWorldPosition(a); b.fingAR.getWorldPosition(c); a.add(c).multiplyScalar(.5); let az, el; if (s.m === M.HT_WIND) { const q = s.ph * 6.283; az = Math.PI + q; el = (-22 - 20 * Math.cos(q) + 26 * (1 - Math.cos(q)) / 2) * D; if (this.st === 'ready' && r.me || s.v === 0) { az = Math.PI; el = -62 * D; } } else if (s.m === M.HT_TURN) { az = Math.PI + s.ph * 6.283; el = (-6 + 6 * s.u - (22 + 13 * s.u) * Math.cos(s.ph * 6.283)) * D; } else { h.visible = s.m !== M.HT_END && s.m !== M.STAND && s.m !== M.FIST; az = Math.PI; el = -1.2; }
      const y = Math.max(.07, a.y + Math.sin(el) * (WIRE + .03)); el = Math.asin(clamp((y - a.y) / (WIRE + .03), -1, 1)); const k = Math.cos(el) * (WIRE + .03); h.position.set(a.x + Math.sin(az) * k, y, a.z + Math.cos(az) * k); h.rotation.set(-el, az, 0, 'YXZ'); }
  }
  show(r, f, u, p) { const h = r.fly; h.visible = true; h.position.copy(p); const v = this._v ||= V(0, 0, 0); this.fpos(f, Math.min(1, u + .012), v); const dy = v.y - p.y, dz = v.z - p.z, dx = v.x - p.x; if (u < .985 && dx * dx + dz * dz > 1e-9) h.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ'); else h.rotation.x = .9; }
  onMsg(o) { super.onMsg(o); if (o.k === 'rel') { const r = this.byId.get(o.i); if (r && !r.me) this.hold(r, false); } }
  cpuThrow(P, q, fx) { const v = hammerV([P, P, P, P, P]), deg = 42 + (q() - .5) * 5, R = flight(v, deg, this.H).R * .984, bad = !fx && q() < .1, rec = fx ?? (bad ? null : Math.floor(R * 100) / 100); return { v: fx ? 29 : v, deg, land: rec ?? 5, rec, az: (q() - .5) * 18, x: -.75, z: .3, ...(bad ? { cage: 1 } : {}) }; }
  cpuPose(r, s, x) { s.v = 0; if (x < WIND) { s.m = M.HT_WIND; s.ph = (x / WIND * 2) % 1; s.v = .01; } else if (x < REL) { const A = turns(x); s.m = M.HT_TURN; s.ph = A % 1; s.u = clamp(A / 4.2, 0, 1); s.dr = clamp(A / 4, 0, 1); } else if (x < REL + 2.4) { s.m = M.HT_END; s.t = x - REL; } else { s.m = M.STAND; s.t = x; } }
  cpuStep(r, t, dt) { super.cpuStep(r, t, dt); if (r.S.m === M.STAND && r.ham) r.ham.visible = false; else if (r.S.m === M.HT_WIND && r.ham) r.ham.visible = true; }
  povCam(dt) {
    const s = this.my.S, x = this.laneOf(this.my), k = this.cage?.[this.my.ix]; if (this.spin && s.m === M.HT_TURN) { this.pov.update(dt, this.my.ath, { yaw: (180 + 360 * s.ph) * D, pitch: -9 + 9 * -Math.cos(s.ph * 6.283), v: this.v, ph: 0, back: .05, up: .06, quick: 14, bob: .6, fovAdd: 8 * s.u }); this.pov.yaw = (180 + 360 * s.ph) * D; const c = this.cam; c.rotation.y = Math.PI + this.pov.yaw - .06; c.updateMatrixWorld(); this.focus.set(x, 0, this.Z + 4); this.blur = .3 + .6 * s.u; return; }
    if (this.spin) { this.pov.update(dt, this.my.ath, { yaw: Math.PI, pitch: -12, v: 0, ph: 0, back: .12, up: .05, quick: 6, bob: 1 }); this.focus.set(x, 0, this.Z - 6); this.blur = .1; return; }
    const w = smooth(WIND - .4, REL, this.q); this.look(V(x + .9 - w * .5, 2.5, this.Z - 5.4), V(x - .1, 1.15 + w * .5, this.Z + 1.5), 52, 1 - Math.exp(-dt * 6)); this.focus.set(x, 0, this.Z + 5); this.blur = .1;
  }
  flyCam(dt) {
    const f = this.f, u = clamp(f.t / f.T, 0, 1), c = this.cam, p = this.fpos(f, u, this._p ||= V(0, 0, 0)); this.focus.set(p.x, 0, p.z + 6); if (f.cage) { this.look(V(f.x0 + 1.5, 1.9, f.z0 - 4.2), V(p.x, Math.max(.4, p.y), p.z), 56, 1 - Math.exp(-dt * 7)); this.blur = 0; return; }
    if (this.st === 'fly' && u < .84) { const v = this.fpos(f, Math.min(1, u + .02), this._v2 ||= V(0, 0, 0)), dx = v.x - p.x, dy = v.y - p.y, dz = v.z - p.z, l = Math.hypot(dx, dy, dz) || 1, k = smooth(0, .1, u), sh = (Math.random() - .5) * .02; c.position.set(p.x - dx / l * (1.2 + 1.1 * k) + sh + .16, Math.max(.5, p.y - dy / l * (1.2 + 1.1 * k) + .42), p.z - dz / l * (1.2 + 1.1 * k)); c.up.set(0, 1, 0); c.lookAt(p.x + dx / l * 6, p.y + dy / l * 6 - .8 - 2 * u, p.z + dz / l * 6); c.fov = (c.aspect < 1 ? 86 : 68) + 12 * k; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.blur = .75 * k; return; }
    this.blur = 0; this.landCam(f, this.st === 'land' ? this.lt : 0); c.lookAt(f.x1, .3 + (this.st === 'land' ? 0 : p.y * .5), f.z1 - (1 - u) * 14); c.fov = (c.aspect < 1 ? 74 : 54); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
