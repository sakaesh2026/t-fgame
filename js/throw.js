// ─────────────────────────────────────────────────────────────
//  throw.js  円の中から投げる種目（砲丸投げ・ハンマー投げ）の共通部分
//  飛び方は「はなした速さ・角度・高さ」から計算する
// ─────────────────────────────────────────────────────────────
import { FieldEvent, THREE, V, M, smooth, clamp } from './field.js';
import { judgeOf, qOf, CPU_LV } from './engine.js';
import { trash } from './athlete.js';
import { rng } from './rng.js';
import { metreVoice } from './voice.js';
const G = 9.81, D = Math.PI / 180;
/** v=速さ(m/s) deg=角度 h=はなす高さ(m) → 飛ぶ距離と時間 */
export const flight = (v, deg, h) => { const s = Math.sin(deg * D), q = Math.sqrt(s * s + 2 * G * h / (v * v)); return { R: v * v * Math.cos(deg * D) / G * (s + q), T: v * (s + q) / G }; };

export class Throw extends FieldEvent {
  /** Z=円の中心　RAD=円の半径　wide=となりとの間　lines=[はじめ,おわり,間] */
  constructor(app, cfg, o) { super(app, cfg); Object.assign(this, { cx: 0, wide: 5, big: 20 }, o); this.z0 = this.Z; this.edge = this.Z + this.RAD; this.q = 0; this.wind = null; }
  kind() { return 'jav'; }
  laneOf(r) { return this.cx - (r.ix - (this.n - 1) / 2) * this.wide; }
  place(r, s) { r.ath.place(this.laneOf(r), this.Z + this.zOf(s), this.yawOf(s) * D); }
  yawOf() { return 0; } zOf() { return 0; }
  build() {
    const w = this.world, my = this.my || this.racers[0]; for (const r of this.racers) {
      const x = this.laneOf(r), g = new THREE.CircleGeometry(this.RAD, 40); g.rotateX(-Math.PI / 2); const c = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: '#a7a9ab', roughness: .95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, bumpMap: w.noise, bumpScale: 1 })); c.position.set(x, .014, this.Z); c.receiveShadow = true; this.grp.add(c);
      const q = new THREE.RingGeometry(this.RAD, this.RAD + .07, 48); q.rotateX(-Math.PI / 2); const k = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ color: '#f7f8f8', roughness: .6, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); k.position.set(x, .018, this.Z); this.grp.add(k); this.slab(1.1, .06, x + this.RAD + .6, this.Z, '#ffffff', .016); this.slab(1.1, .06, x - this.RAD - .6, this.Z, '#ffffff', .016);
      r.fly = this.makeTool(r); r.fly.visible = false; this.scene.add(r.fly); this.off.push(() => trash(r.fly));
    }
    const [a, b, d] = this.lines, W = this.n * this.wide + 6, x0 = this.laneOf(my); for (let m = a; m <= b; m += d) { const h = m % (d * 5) === 0; this.slab(W + m * .3, h ? .10 : .05, this.cx, this.edge + m, '#ffffff', .016, { transparent: true, opacity: h ? .95 : .7 }); if (d < 5 && m % 2) continue; for (const sx of [-1, 1]) { const S = this.numSize, s = this.sign(String(m), S * 2, S, { fg: m === this.big ? '#ffd21f' : '#ffffff' }); s.rotation.set(-Math.PI / 2, 0, Math.PI); s.position.set(x0 + sx * (this.wide * .42 + m * .12), .03, this.edge + m + S * .62); this.grp.add(s); } }
    const L = b + 4, an = 17.46 * D; for (const k of [-1, 1]) { const s = this.slab(.06, L, x0 + k * L / 2 * Math.sin(an), this.Z + L / 2 * Math.cos(an), '#ffffff', .017); s.rotation.y = k * an; }
    if (this.cfg.recm) for (const [k, c, t] of [['w', '#ffd21f', '世界記録'], ['j', '#ff4a5c', '日本記録']]) { const v = this.cfg.recm[k].v, S = this.numSize; this.slab(W + v * .3, S * .10, this.cx, this.edge + v, c, .022); for (const sx of [-1, 1]) { const s = this.sign(`${t} ${v.toFixed(2)}`, S * 3.6, S * .8, { fg: '#141005', bg: c, k: .7 }); s.rotation.set(-Math.PI / 2, 0, Math.PI); s.position.set(this.cx + sx * W * .30, .035, this.edge + v - S * .55); this.grp.add(s); } }
    // 落ちたときの土けむり
    const n = 160; this.du = { p: Array.from({ length: n }, () => ({ t: 9 })), m: new THREE.InstancedMesh(new THREE.OctahedronGeometry(.012), new THREE.MeshStandardMaterial({ color: '#6b5a3c', roughness: 1 }), n), i: 0 }; this.du.m.frustumCulled = false; this.grp.add(this.du.m); const M4 = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < n; i++) this.du.m.setMatrixAt(i, M4); this.dress?.();
  }
  dust(x, z, k = 1) { for (let q = 0; q < 60 * k; q++) { const p = this.du.p[this.du.i++ % this.du.p.length], a = Math.random() * 6.283, s = Math.random(); Object.assign(p, { t: 0, x, y: .04, z, vx: Math.cos(a) * 1.6 * s, vy: 1.2 + Math.random() * 2.6 * k, vz: Math.sin(a) * 1.3 * s + .6, s: .5 + Math.random() * 2.2 }); } }
  dustStep(dt) { const M4 = this._m ||= new THREE.Matrix4(); let live = false; this.du.p.forEach((p, i) => { if (p.t > 1.3) return; live = true; p.t += dt; p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .02) { p.y = .02; p.vx = p.vz = p.vy = 0; } const s = p.t > 1.2 ? 0 : p.s; M4.makeScale(s, s, s); M4.setPosition(p.x, p.y, p.z); this.du.m.setMatrixAt(i, M4); }); if (live) this.du.m.instanceMatrix.needsUpdate = true; }
  // ── タイミング：決まった時刻 b に押す（off=コマの中のずれ） ──
  press(b, off) { const E = this.eng, raw = this.q + off - b - E.L.v, j = judgeOf(raw, this.app.opt.easy); if (Math.abs(raw) < .16) E.learn(raw); return { err: raw, j, q: qOf(j, this.app.opt.easy) - (j === 3 ? .05 * Math.min(1, Math.abs(raw) / .055) : 0) }; }   /* PERFECT の中でも、ぴったりなほど少し良い */
  notesOf(L) { this.ui.notes(L.map((x, i) => ({ id: x.id ?? i, s: x.s, x: x.x, t: x.b - this.q + this.eng.L.v * 0 })).filter(x => x.t > -.16)); }
  onBegin() { this.q = 0; for (const r of this.racers) { r.fl = null; r.fly.visible = false; this.hold?.(r, true); } this.reset?.(); }
  crowdFor() { return this.st === 'fly' ? .85 : this.st === 'seq' ? .5 : .3; }
  // ── 飛ぶ ──
  release(r, p) { const x = this.laneOf(r) + (p.x || 0), z = this.Z + this.zOf(r.S) + (p.z ?? .6), f = flight(p.v, p.deg, this.H), zl = p.cage ? z + 3.2 : this.edge + p.land; this.hold?.(r, false); return r.fl = { ...p, t: 0, T: p.cage ? .55 : f.T, x0: x, z0: z, x1: x + Math.tan((p.az || 0) * D) * (zl - this.Z), z1: zl, h: this.H, vy: p.cage ? 1.2 : p.v * Math.sin(p.deg * D), hit: false }; }
  fpos(f, u, o = this._o ||= V(0, 0, 0)) { const t = u * f.T; return o.set(f.x0 + (f.x1 - f.x0) * u, Math.max(this.rest, f.h + f.vy * t - (f.cage ? 7 : f.h + f.vy * f.T) / (f.T * f.T) * t * t * (f.cage ? 1 : 1)), f.z0 + (f.z1 - f.z0) * u); }
  flights(dt) { this.dustStep(dt); for (const r of this.racers) { const f = r.fl; if (!f) continue; f.t += dt; const u = clamp(f.t / f.T, 0, 1), p = this.fpos(f, u); this.show(r, f, u, p); if (u >= 1 && !f.hit) { f.hit = true; if (!f.cage) { this.dust(p.x, p.z, this.dk || 1); this.snd.thud?.(r.me ? 1 : .35); } if (!r.me && f.rec !== undefined) this.flag(r, f.rec); } } }
  good(rec) { const o = this.best(this.net.id); this.ui.msg(`<span class="num">${rec.toFixed(2)}</span><small>${this.cfg.recm ? this.vs(rec) : o == null || rec > o ? 'ナイススロー！' : 'メートル'}</small>`); this.snd.roarHit(clamp(rec / this.big, .3, 1.1)); if (rec >= this.big) { this.world.startWave(); this.app.confetti(this.my); } this.snd.say(metreVoice(rec), { cut: true }); this.flag(this.my, rec); this.mark(rec); }
  foul(m) { this.noRing(); this.ui.gauge(null); this.ui.jump(null); this.ui.pads(false); this.ui.msg(m); this.snd.buzz(); this.snd.say('foul', { cut: true }); this.mark(null); }
  flag(r, rec) { if (rec == null) return; const S = this.numSize, x = r.fl ? r.fl.x1 : this.laneOf(r), s = this.board2(`${r.info.name} ${rec.toFixed(2)}`, S * 1.5, S * .33, { bg: r.me ? '#d8412f' : '#101a33', k: .72 }); s.position.set(x - S * .95, S * .42, this.edge + rec + .1); this.addFlag(s); }
  showMark(r, rec) { if (r.fl) { r.fl.rec = rec; if (r.fl.hit) this.flag(r, rec); } }
  onMsg(o) { super.onMsg(o); if (o.k === 'thr') { const r = this.byId.get(o.i); if (r && !r.me) this.release(r, o.p); } }
  /** 自分の投てき：記録を計算して、みんなに送る */
  launch(p) { this.net.send({ t: 'e', k: 'thr', i: this.net.id, p }); this.f = this.release(this.my, p); this.st = 'fly'; this.world.flash.value = .6; this.snd.roarHit(.7); this.ui.pads(false); this.ui.jump(null); this.ui.gauge(null); this.noRing(); if (p.land > this.big * .97) setTimeout(() => !this.gone && this.st === 'fly' && this.snd.say('fly', { cut: true }), 500); }
  flyStep() { const f = this.f, u = clamp(f.t / f.T, 0, 1); if (!f.cage) this.ui.clock(`${Math.max(0, f.z0 + (f.z1 - f.z0) * u - this.edge).toFixed(1)}m`); this.v = 0; if (u >= 1) { this.st = 'land'; this.lt = 0; this.app.vib(90); this.ui.clock(`${this.a + 1}回目`); f.cage || f.out ? this.foul(f.cage ? 'ファウル<small>ネットに当たりました</small>' : 'ファウル<small>線の外に落ちました</small>') : this.good(f.land); } }
  landStep(dt) { this.lt += dt; this.v = 0; this.ui.speed(0, 0); if (this.lt > 2.4) this.view = 'tv'; }
  // ── CPU ──
  cpuStep(r, t) {
    const s = r.S; if (!r.plan || r.plan.a !== this.a) { const q = rng(r.info.seed + this.a * 71), L = CPU_LV[r.info.lv] || CPU_LV.mid, P = clamp(L.p * .92 + (q() - .5) * L.sp * 2.2, .08, 1), fx = r.info.rec?.v; r.plan = { a: this.a, t0: .8 + q() * 3, p: this.cpuThrow(P, q, fx, L) }; } const p = r.plan, x = t - p.t0;
    if (x < 0) { s.m = M.STAND; s.t = t; s.v = 0; return; } this.cpuPose(r, s, x, p); if (x >= this.REL && !r.done) { r.done = true; this.release(r, p.p); r.fl.rec = p.p.rec; setTimeout(() => { if (!this.gone) this.marks.get(r.info.id)[p.a] = p.p.rec; }, r.fl.T * 1000); }
  }
  cpuRec(e) { const r = this.byId.get(e.id); if (r?.plan && this.marks.get(e.id)[this.a] === undefined) this.marks.get(e.id)[this.a] = r.plan.p.rec; return this.best(e.id); }
  // ── カメラ ──
  camera(dt) {
    const t = this.t, x = this.my ? this.laneOf(this.my) : this.cx, Z = this.Z; if (t < -50 || this.st === 'intro') { const u = clamp(t / 4.2, 0, 1), k = u * u * (3 - 2 * u), S = this.numSize; this.look(V(this.cx + 7 - k * 3, 2.6 - k * .8, Z + 9 - k * 3), V(this.cx - .5, 1.0, Z), 44); this.focus.set(this.cx, 0, Z); this.blur = 0; return; }
    if (this.view === 'pov' && this.my) {
      if (this.st === 'fly' || this.st === 'land') return this.flyCam(dt); this.povCam(dt); return;
    }
    this.blur = 0; const b = clamp(this.recN || this.big * .7, this.big * .4, this.big * 1.2); this.look(V(x + this.tvX, this.tvY, this.edge + b * .62), V(x - 1.5, .3, this.edge + b * .86), 46, 1 - Math.exp(-dt * 3)); this.focus.set(x, 0, this.edge + b * .8);
  }
  /** 落ちた所を、低い位置から写す */
  landCam(f, lt) { const c = this.cam, k = smooth(0, 2.2, lt), sh = Math.exp(-lt * 6) * .05 * (this.app.opt.shake ?? 1), S = Math.min(1.35, this.numSize); c.position.set(f.x1 + 1.5 * S + k * .5 * S, .5 * S + k * .35 * S + Math.sin(lt * 70) * sh, f.z1 + 1.5 * S - k * .4); c.up.set(0, 1, 0); return c; }
}
export { THREE, V, M, smooth, clamp, rng, D };
