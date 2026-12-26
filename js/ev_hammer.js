// ev_hammer.js  ハンマー投げ：指で円をかいて回す → だんだん速く、4回まわる → 指が上へ向かう瞬間にはなす
import { Throw, flight, THREE, V, M, smooth, clamp, D } from './throw.js';
import { canvasTex } from './textures.js';
import { track } from './moves.js';
import { COLORS } from './racer.js';
import { judgeOf } from './engine.js';
import { Dial } from './dial.js';
const WIND = 1.9, CUE = [WIND, WIND + .95, WIND + 1.75, WIND + 2.43], REL = WIND + 3.14;       // CPU の時刻(秒)：スイング → 4回転 → はなす
const K = [[CUE[0], 0, .92], [CUE[1], 1, 1.16], [CUE[2], 2, 1.36], [CUE[3], 3, 1.60], [REL, 4.25, 1.96]];     // [時刻, 回った数, 回る速さ]
/** 時刻 → 回った数（CPU） */
export const turns = t => { if (t <= K[0][0]) return 0; for (let i = 1; i < K.length; i++) if (t <= K[i][0]) { const [a, A, m] = K[i - 1], [b, B, n] = K[i], h = b - a, u = (t - a) / h; return A * (1 + 2 * u) * (1 - u) ** 2 + h * m * u * (1 - u) ** 2 + B * u * u * (3 - 2 * u) - h * n * u * u * (1 - u); } return 4.25 + (t - REL) * 1.96; };
export const hammerV = P => 18.6 + 10.75 * P;
const WAIT = 12;                                                        // 何もしないで待てる秒数
const WIRE = 1.19, SW = 2, VMAX = 29.45;                                 // SW=体が回り出すまでのスイングの数
/** 指の速さ（1秒に何周）→ ハンマーの速さ(m/s) */
export const spinV = track([[0, 5], [.4, 10.5], [.8, 16], [1.2, 20.6], [1.6, 24.2], [2, 27], [2.3, 28.6], [2.6, 29.45], [4, 29.45]]);
/** 回った数 → 出せる速さの上限：いきなり最高速にはならない */
const limit = n => 14.5 + 4.6 * clamp(n, 0, 3.4);
export class Hammer extends Throw {
  constructor(app, cfg) { const n = cfg.entries.length; super(app, cfg, { Z: -44, RAD: 1.0675, wide: n > 5 ? 7 : 8.5, lines: [30, 90, 10], numSize: 2.6, big: 80, tvX: 20, tvY: 9, H: 1.6, rest: .06 }); this.title = 'ハンマー投げ'; this.lead = '指をおいて、ぐるぐる回す。だんだん速く、4回まわったらはなす'; this.go1 = ''; this.slot = 26; this.gap = 4.4; this.REL = REL; this.spin = (app.opt.shake ?? 1) > .7; this.one = true; this.dial = new Dial(); }
  makeTool(r) { const g = new THREE.Group(), mt = (c, m, q) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: q }), b = new THREE.Mesh(new THREE.SphereGeometry(.060, 20, 14), mt('#c3c8cf', .9, .3)); const w = new THREE.Mesh(new THREE.CylinderGeometry(.0055, .0055, WIRE, 5), mt('#eef2f6', .25, .4)); w.rotation.x = Math.PI / 2; w.position.z = -WIRE / 2; const h = new THREE.Mesh(new THREE.TorusGeometry(.06, .009, 6, 3), mt(COLORS[r.info.col % COLORS.length].c[2], .3, .5)); h.position.z = -WIRE - .03; h.rotation.set(0, Math.PI / 2, 0); for (const m of [b, w, h]) { m.castShadow = true; g.add(m); } return g; }   // +z が鉄球の向き
  dress() { // 囲いの網
    const t = canvasTex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(240,244,248,.85)'; g.lineWidth = 3; for (let i = 0; i <= 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 256); g.moveTo(0, i); g.lineTo(256, i); g.stroke(); } }); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 6); const net = new THREE.MeshBasicMaterial({ map: t, transparent: true, side: THREE.DoubleSide, depthWrite: false, opacity: .55 }), pole = new THREE.MeshStandardMaterial({ color: '#4a5563', roughness: .5, metalness: .4 }), R = Math.min(3.9, this.wide / 2 - .15), g = new THREE.PlaneGeometry(1, 5.2), pg = new THREE.CylinderGeometry(.05, .05, 5.4, 8); this.cage = [];
    for (const r of this.racers) { const x = this.laneOf(r), P = [48, 88, 132, 180, 228, 272, 312].map(a => [x + Math.sin(a * D) * R, this.Z + Math.cos(a * D) * R * 1.05]); const G = new THREE.Group(); P.forEach((p, i) => { const q = new THREE.Mesh(pg, pole); q.position.set(p[0], 2.7, p[1]); G.add(q); if (i) { const o = P[i - 1], m = new THREE.Mesh(g, net); m.scale.x = Math.hypot(p[0] - o[0], p[1] - o[1]); m.position.set((p[0] + o[0]) / 2, 2.7, (p[1] + o[1]) / 2); m.rotation.y = Math.atan2(-(p[1] - o[1]), p[0] - o[0]); G.add(m); } }); this.grp.add(G); this.cage.push(G); r.ham = this.makeTool(r); this.scene.add(r.ham); this.off.push(() => { r.ham.removeFromParent(); r.ham.traverse(o => { o.geometry?.dispose(); }); }); }
    if (!this.spin && this.my) for (const i of [5, 6, 8]) this.cage[this.my.ix].children[i].visible = false;      // うしろから見るときは、手前の網をはずす
  }
  hold(r, on) { if (r.ham) r.ham.visible = on; }
  // s.ph=体の向き（1で1回転。0=後ろ向き） s.u=勢い0〜1　s.w は使わない
  yawOf(s) { return s.m === M.HT_WIND ? 180 : s.m === M.HT_TURN ? 180 + 360 * s.ph : s.m === M.HT_END ? track([[0, 270], [.35, 368], [1.2, 360]])(s.t) : 0; } zOf(s) { return s.m === M.HT_WIND ? -.55 : s.m === M.HT_TURN ? -.55 + s.dr * 1.1 : s.m === M.HT_END ? .55 : .3; }
  // ── 指で回す ──
  reset() { this.r0 = this.at0; this.f = null; this.dial.clear(); this.p = null; this.av = 0; this.V = 5; this.tn = -1; this.key = 0; this.late = 0; this.say = -1; this.pwl = true; this.ui.jump(null); this.ui.pads(false); this.app.input.raw = (k, id, x, y, t) => this.touch(k, id, x, y, t); }
  touch(k, id, x, y, t) {
    const d = this.dial; if (k === 'cancel') { if (d.on && this.st === 'seq') this.back(); d.clear(); return; } if (this.view !== 'pov' || !this.my) return;
    if (k === 'down') { this.app.acts++; if ((this.st === 'ready' && this.t > this.r0 + .3 || this.st === 'seq' && !d.on) && d.down(id, x, y, t)) { this.pwl = x > innerWidth * .4; this.go2(); } return; }
    if (this.st !== 'seq') return; if (k === 'move') d.move(id, x, y, t); else if (id === d.id) this.lift(d.up(id, t));
  }
  /** キーボード：左右どちらかのキーを押している間は回り、はなすと投げる */
  input(e) { if (this.view !== 'pov' || !this.my || this.app.input.pt.size) return; const d = this.dial; if (e.k !== 'up') { if (this.st === 'ready' && this.t > this.r0 + .3) { d.down('key', innerWidth / 2, innerHeight * .7, e.t); d.dir = 1; d.w = .7; this.key = 1; this.go2(); } else if (this.key && e.k === 'jump') this.lift(d.up('key', e.t)); } else if (this.key && this.st === 'seq') this.lift(d.up('key', e.t)); }
  go2() { if (this.st !== 'ready') return; this.st = 'seq'; this.av = 0; this.V = 5; this.tn = -1; this.ui.msg(''); this.ui.hint(''); this.snd.breath(false, .8); }
  /** 回し足りないまま指がはなれた：もう一度はじめから */
  back() { this.st = 'ready'; this.r0 = this.t - .1; this.dial.clear(); this.key = 0; this.av = 0; this.ui.power(null); this.ui.msg('指をはなさずに、ぐるぐる<small>円をかくように回し続けよう</small>'); }
  /** はなした：r.d = 指が「上へ向かう」向きからのずれ（周） */
  lift(r) {
    if (!r || this.st !== 'seq') return; if (!this.dial.dir || r.A < SW + .6) { this.back(); return; } const w = Math.max(.9, r.w), raw = r.d / w - this.eng.L.v; if (Math.abs(raw) < .14) this.eng.learn(raw); this.r = { raw, w }; this.goal = r.A - r.d; while (this.goal < this.av - .5) this.goal++; this.st = 'rel'; this.ui.dial(null); this.ui.msg('');
  }
  letGo() {
    const ea = this.app.opt.easy, { raw } = this.r, j = judgeOf(raw, ea), k = [.935, .965, .985, 1][j] - (j === 3 ? .005 * Math.min(1, Math.abs(raw) / .055) : 0), v = Math.min(VMAX, this.V) * k, q = raw * this.r.w, lim = ea ? .47 : .37, a = Math.abs(q), out = a > lim - .05, cage = a > lim, az = Math.sign(q) * (cage ? 26 : out ? 19.5 : 15 * a / lim),       /* はなす向きが反対なら網、少し外れたら線の外 */
      deg = 42.2, f = flight(v, deg, this.H), rec = Math.floor(f.R * .984 * 100) / 100;
    this.ui.judge(j, 2, null, raw); if (j) this.snd.tap(j); this.snd.whoosh(1.1, .5); this.snd.breath(true, 1.5); this.app.vib(60); this.pov.hit(.8); this.ui.speed(v, clamp((v - 14) / 15.4, 0, 1)); this.ui.power(null); this.net.send({ t: 'e', k: 'rel', i: this.net.id }); this.late = clamp((this.av - this.goal) * 1.28, 0, .3); this.my.S.m = M.HT_END; this.my.S.t = this.late; this.launch({ v: +v.toFixed(3), deg, land: rec, az: +az.toFixed(2), x: -.75, z: .3, ...(cage ? { cage: 1 } : {}), ...(out ? { out: 1 } : {}) });
  }
  tryStep(dt) {
    this.flights(dt); if (!this.my) { this.aim(); return; } const s = this.my.S, t = this.t, U = this.ui, d = this.dial; s.d = 0; s.v = 0; s.x = 0;
    if (this.st === 'ready') { s.m = M.HT_WIND; s.ph = 0; s.t = t; this.v = 0; this.noRing(); U.dial({ idle: t }); U.speed(0, 0); if (((t - this.at0) % .66) < dt) this.snd.clapOnce(.6); if (t - this.at0 > WAIT) this.foul('時間切れ<small>指をおいて、ぐるぐる回そう</small>'); }
    if (this.st === 'seq' || this.st === 'rel') {
      const ea = this.app.opt.easy, rel = this.st === 'rel'; if (this.key && !rel) { d.w = Math.min(2.62, d.w + dt * .46); d.A += d.w * dt; d.t = this.app.frameT; } d.step(dt, this.app.frameT); const w = (rel ? this.r.w : d.rps) * (ea ? 1.35 : 1), to = rel ? this.goal + .001 : d.dir ? d.A : 0, o = this.av; this.av = rel ? Math.min(to, o + Math.max(1.3, this.r.w) * dt) : o + clamp((to - o) / .055, 0, 3.5) * dt; if (this.av > to) this.av = Math.max(o, to); const T = this.av - SW, n = Math.floor(T + .02), top = limit(T); if (!rel) this.V += (Math.min(spinV(w), top) - this.V) * (1 - Math.exp(-dt / .17));
      s.v = .31; s.x = 2 * (this.av - o) / Math.max(.004, dt); this.v = 2 + 9 * clamp(T / 4, 0, 1);
      if (T < 0) { s.m = M.HT_WIND; s.ph = this.av % 1; if (Math.floor(this.av * 1) !== this.wq) { this.wq = Math.floor(this.av); if (this.av > .1) this.snd.whoosh(.3 + .1 * w, .5); } }
      else { s.m = M.HT_TURN; s.ph = T % 1; s.u = clamp(T / 4.2, 0, 1); s.dr = clamp(T / 4, 0, 1); if (n !== this.tn) { this.tn = n; this.snd.step(n & 1, 7); this.snd.whoosh(.4 + Math.min(4, n) * .14, .34); this.pov.hit(.1 + n * .06); this.app.vib(14 + n * 6); if (n > 0 && n < 5 && !rel) this.turned(n, w); } if (Math.floor(T * 2) !== this.hn) { this.hn = Math.floor(T * 2); if (this.hn & 1) this.snd.step(1, 6); } }
      if (rel) { if (this.av >= this.goal) this.letGo(); this.aim(); return; }
      const go = T > 3.55; U.speed(this.V, clamp((this.V - 14) / 15.4, 0, 1)); U.power({ v: (this.V - 5) / (VMAX - 5), top: (Math.min(top, VMAX) - 5) / (VMAX - 5), t: this.V.toFixed(0), u: 'm/s', n: 'スピード', side: this.pwl }); U.dial({ x: d.cx, y: d.cy, a: d.dir ? d.A : null, dir: d.dir || 1, w: clamp(w / 2.6, 0, 1), n: T < 0 ? '' : Math.min(4, n + 1), go, t: go ? '上へ向いたら はなす！' : t < this.say ? this.sayT : T < 0 ? '回して 回して！' : w < 1.1 ? 'もっと速く！' : 'だんだん速く' }); if (T > 5.45) this.foul('ファウル<small>回りすぎて、円の外に出ました</small>'); else if (t - this.at0 > WAIT + 7.5) this.foul('時間切れ<small>もう少し速く回そう</small>');
    }
    if (this.st === 'dead') { this.lt += dt; if (this.av > SW + .5) { s.m = M.HT_END; s.t = this.lt; } else { s.m = M.HT_WIND; s.ph = 0; } if (this.lt > 1.8) this.view = 'tv'; }
    if (this.st === 'fly') { s.m = M.HT_END; s.t = this.f.t + this.late; s.v = 0; this.flyStep(); } if (this.st === 'land') { this.landStep(dt); s.m = this.recN > 70 ? M.FIST : M.STAND; s.t = this.lt; s.v = 0; } this.aim();
  }
  /** 1回転ごとの声かけ */
  turned(n, w) { const k = this.V / limit(n); this.say = this.t + .45; this.sayT = `${n}回転！${k > .93 ? ' いいぞ' : ''}`; if (k > .93) this.snd.tap(3); }
  foul(m) { super.foul(m); this.ui.dial(null); this.ui.power(null); this.dial.on = false; this.key = 0; if (this.st !== 'land') { this.st = 'dead'; this.lt = 0; if (this.av > SW + .5) this.hold(this.my, false); } }
  dispose() { this.app.input.raw = null; this.ui.dial(null); this.ui.power(null); super.dispose(); }
  /** 手の中のハンマーを、腕の先の向きにそろえる */
  aim() {
    for (const r of this.racers) { const h = r.ham; if (!h?.visible || !r.ready) continue; const s = r.S, b = r.ath.bones, a = this._a ||= V(0, 0, 0), c = this._c ||= V(0, 0, 0); r.ath.group.updateMatrixWorld(true); b.fingAL.getWorldPosition(a); b.fingAR.getWorldPosition(c); a.add(c).multiplyScalar(.5); let az, el; if (s.m === M.HT_WIND) { const q = s.ph * 6.283; az = Math.PI + q; el = (-22 - 20 * Math.cos(q) + 26 * (1 - Math.cos(q)) / 2) * D; if (this.st === 'ready' && r.me || s.v === 0) { az = Math.PI; el = -62 * D; } } else if (s.m === M.HT_TURN) { az = Math.PI + s.ph * 6.283; el = (-6 + 6 * s.u - (22 + 13 * s.u) * Math.cos(s.ph * 6.283)) * D; } else { h.visible = s.m !== M.HT_END && s.m !== M.STAND && s.m !== M.FIST; az = Math.PI; el = -1.2; }
      const y = Math.max(.07, a.y + Math.sin(el) * (WIRE + .03)); el = Math.asin(clamp((y - a.y) / (WIRE + .03), -1, 1)); const k = Math.cos(el) * (WIRE + .03); h.position.set(a.x + Math.sin(az) * k, y, a.z + Math.cos(az) * k); h.rotation.set(-el, az, 0, 'YXZ'); }
  }
  show(r, f, u, p) { const h = r.fly; h.visible = true; h.position.copy(p); const v = this._v ||= V(0, 0, 0); this.fpos(f, Math.min(1, u + .012), v); const dy = v.y - p.y, dz = v.z - p.z, dx = v.x - p.x; if (u < .985 && dx * dx + dz * dz > 1e-9) h.rotation.set(-Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(dx, dz), 0, 'YXZ'); else h.rotation.x = .9; }
  onMsg(o) { super.onMsg(o); if (o.k === 'rel') { const r = this.byId.get(o.i); if (r && !r.me) this.hold(r, false); } }
  cpuThrow(P, q, fx) { const v = hammerV(P), deg = 42 + (q() - .5) * 5, R = flight(v, deg, this.H).R * .984, bad = !fx && q() < .1, rec = fx ?? (bad ? null : Math.floor(R * 100) / 100); return { v: fx ? 29 : v, deg, land: rec ?? 5, rec, az: (q() - .5) * 18, x: -.75, z: .3, ...(bad ? { cage: 1 } : {}) }; }
  cpuPose(r, s, x) { s.v = 0; if (x < WIND) { s.m = M.HT_WIND; s.ph = (x / WIND * 2) % 1; s.v = .01; } else if (x < REL) { const A = turns(x); s.m = M.HT_TURN; s.ph = A % 1; s.u = clamp(A / 4.2, 0, 1); s.dr = clamp(A / 4, 0, 1); } else if (x < REL + 2.4) { s.m = M.HT_END; s.t = x - REL; } else { s.m = M.STAND; s.t = x; } }
  cpuStep(r, t, dt) { super.cpuStep(r, t, dt); if (r.S.m === M.STAND && r.ham) r.ham.visible = false; else if (r.S.m === M.HT_WIND && r.ham) r.ham.visible = true; }
  povCam(dt) {
    const s = this.my.S, x = this.laneOf(this.my), k = this.cage?.[this.my.ix]; if (this.spin && s.m === M.HT_TURN) { this.pov.update(dt, this.my.ath, { yaw: (180 + 360 * s.ph) * D, pitch: -9 + 9 * -Math.cos(s.ph * 6.283), v: this.v, ph: 0, back: .05, up: .06, quick: 14, bob: .6, fovAdd: 8 * s.u }); this.pov.yaw = (180 + 360 * s.ph) * D; const c = this.cam; c.rotation.y = Math.PI + this.pov.yaw - .06; c.updateMatrixWorld(); this.focus.set(x, 0, this.Z + 4); this.blur = .3 + .6 * s.u; return; }
    if (this.spin) { this.pov.update(dt, this.my.ath, { yaw: s.m === M.HT_END ? this.yawOf(s) * D : Math.PI, pitch: -12, v: 0, ph: 0, back: .12, up: .05, quick: 6, bob: 1 }); this.focus.set(x, 0, this.Z - 6); this.blur = .1; return; }
    const w = smooth(SW - .4, SW + 4, this.av); this.look(V(x + .9 - w * .5, 2.5, this.Z - 5.4), V(x - .1, 1.15 + w * .5, this.Z + 1.5), 52, 1 - Math.exp(-dt * 6)); this.focus.set(x, 0, this.Z + 5); this.blur = .1;
  }
  flyCam(dt) {
    const f = this.f, u = clamp(f.t / f.T, 0, 1), c = this.cam, p = this.fpos(f, u, this._p ||= V(0, 0, 0)); this.focus.set(p.x, 0, p.z + 6); if (f.cage) { this.look(V(f.x0 + 1.5, 1.9, f.z0 - 4.2), V(p.x, Math.max(.4, p.y), p.z), 56, 1 - Math.exp(-dt * 7)); this.blur = 0; return; }
    if (this.st === 'fly' && u < .84) { const v = this.fpos(f, Math.min(1, u + .02), this._v2 ||= V(0, 0, 0)), dx = v.x - p.x, dy = v.y - p.y, dz = v.z - p.z, l = Math.hypot(dx, dy, dz) || 1, k = smooth(0, .1, u), sh = (Math.random() - .5) * .02; c.position.set(p.x - dx / l * (1.2 + 1.1 * k) + sh + .16, Math.max(.5, p.y - dy / l * (1.2 + 1.1 * k) + .42), p.z - dz / l * (1.2 + 1.1 * k)); c.up.set(0, 1, 0); c.lookAt(p.x + dx / l * 6, p.y + dy / l * 6 - .8 - 2 * u, p.z + dz / l * 6); c.fov = (c.aspect < 1 ? 86 : 68) + 12 * k; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.blur = .75 * k; return; }
    this.blur = 0; this.landCam(f, this.st === 'land' ? this.lt : 0); c.lookAt(f.x1, .3 + (this.st === 'land' ? 0 : p.y * .5), f.z1 - (1 - u) * 14); c.fov = (c.aspect < 1 ? 74 : 54); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
}
