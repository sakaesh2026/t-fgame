// ev_javelin.js  やり投げ：助走 → 構え → 投げ → やりの視点で飛ぶ
import { FieldEvent, THREE, V, M, smooth, clamp, cpuTrace, cpuAt } from './field.js';
import { throwDistance, CPU_LV } from './engine.js';
import { makeJavelin, trash } from './athlete.js';
import { COLORS } from './racer.js';
import { rng } from './rng.js';
import { metreVoice } from './voice.js';
const B = 30, Z = -46, REL = .30;      // 助走路の長さ・スローイングラインのz・離すまでの秒
export class Javelin extends FieldEvent {
  constructor(app, cfg) { super(app, cfg); this.title = 'やり投げ'; this.lead = '線の手前で投げる。投げたあとは、やりの視点になる'; this.go1 = '左右交互にタップして助走スタート'; this.cx = 0; this.z0 = Z - B; this.slot = 30; this.gap = 4.6; }
  kind() { return 'jav'; }
  laneOf(r) { return this.cx - (r.ix - (this.n - 1) / 2) * 5.4; }
  build() {
    for (const r of this.racers) { const x = this.laneOf(r); this.slab(4.1, B + 4, x, Z - (B + 4) / 2 + .1, '#f0f0ec', .010); this.slab(4.0, B + 4, x, Z - (B + 4) / 2 + .1, this.world.theme.track, .014); this.slab(4.0, .07, x, Z, '#ffffff', .020); r.giveJavelin(COLORS[r.info.col % COLORS.length].c[2]); r.fly = makeJavelin(COLORS[r.info.col % COLORS.length].c[2]); r.fly.visible = false; this.scene.add(r.fly); this.off.push(() => trash(r.fly)); }
    const W = 30 + this.n * 3; for (let m = 20; m <= 100; m += 10) { if (Z + m > 58) break; this.slab(W + m * .45, .09, this.cx, Z + m, '#ffffff', .016); for (const sx of [-1, 0, 1]) { const s = this.sign(String(m), 5.0, 2.5, { fg: m === 80 ? '#ffd21f' : '#ffffff' }); s.rotation.set(-Math.PI / 2, 0, Math.PI); s.position.set(this.cx + sx * (W * .5 + m * .16) * .8, .03, Z + m + 1.6); this.grp.add(s); } }
    if (this.cfg.recm) for (const [k, c, t] of [['w', '#ffd21f', '世界記録'], ['j', '#ff4a5c', '日本記録']]) { const v = this.cfg.recm[k].v; this.slab(W + v * .4, .28, this.cx, Z + v, c, .022); for (const sx of [-1, 1]) { const s = this.sign(`${t} ${v.toFixed(2)}`, 7.5, 1.7, { fg: '#141005', bg: c, k: .7 }); s.rotation.set(-Math.PI / 2, 0, Math.PI); s.position.set(this.cx + sx * 9, .035, Z + v - 1.15); this.grp.add(s); } }
    for (const k of [-1, 1]) { const l = 100, a = .16; const s = this.slab(.09, l, this.cx + k * (W * .5 + l * .5 * Math.sin(a)), Z + l * .5, '#ffffff', .016); s.rotation.y = k * a; }
  }
  onBegin() { this.ui.jump('投げる'); this.f = null; for (const r of this.racers) { r.jav.visible = true; if (r.fly.userData.st !== this.a) { r.fly.visible = false; } r.fl = null; } }
  /** 投げる帯：ここで押すと、緑の角度まで待っても線をこえない */
  actNote() { const E = this.eng; return { id: 1, s: 2, x: '投げる', t: (B - 8.6 - E.d) / Math.max(3, E.v) }; }
  crowdFor() { return this.st === 'fly' ? .85 : this.st === 'run' ? .45 : .3; }
  input(e) {
    const U = this.ui, E = this.eng, off = clamp((e.t - this.app.frameT) / 1000, -.05, .05); if (e.k === 'down') U.padDown(e.side, true); if (e.k === 'up') { U.padDown(e.side, false); U.padDown(2, false); } if (this.view !== 'pov' || !this.my) return;
    if (this.st === 'ready' && e.k === 'down' && this.t > this.at0 + .3) { E.start(); this.st = 'run'; U.msg(''); return; }
    if (this.st === 'run') { if (e.k === 'down') this.runTap(e, off); if (e.k === 'jump') { U.padDown(2, true); if (E.d < 7) return; this.st = 'back'; this.bt = 0; this.noRing(); this.snd.whoosh(.25, .4); E.p = Math.max(E.p, .6); this.ui.msg('かまえ… 離す！', false); } return; }
    if (this.st === 'back' && e.k === 'up') this.throwIt(off);
  }
  deg() { return clamp(10 + this.bt * 40, 10, 60); }
  throwIt(off = this.eng.L.v) { this.st = 'throw'; this.ui.hint(''); this.tt = 0; this.bt = Math.max(0, this.bt + off - this.eng.L.v); this.td = this.deg(); this.tv = this.eng.v; this.ui.gauge(null); this.ui.msg(''); this.ui.jump(null); this.snd.breath(true, 1); this.snd.whoosh(.9, .35); const q = Math.abs(this.td - 36); this.ui.judge(q < 5 ? 3 : q < 11 ? 2 : 1, 2, `${Math.round(this.td)}°`); this.eng.ease(.6, .32); }
  /** 飛んでいるやりの位置と向き */
  path(f, u) { const H = f.R * Math.tan(f.deg * Math.PI / 180) / 4 * .92, y = 1.9 * (1 - u) + H * 4 * u * (1 - u), dy = (-1.9 + H * 4 * (1 - 2 * u)) / f.R; return { z: f.z + f.R * u, y, a: Math.atan(dy) }; }
  show(r, f, u, nose = 0) { const p = this.path(f, u), j = r.fly; j.visible = true; j.position.set(f.x, Math.max(.0, p.y), p.z); j.rotation.set(-(p.a + nose), 0, 0, 'YXZ'); if (u >= 1) { j.position.set(f.x, .78 * Math.sin(.75), p.z - .78 * Math.cos(.75)); j.rotation.set(.75, 0, 0); } return p; }
  release(r, v, deg, R, x) { const T = Math.max(1.6, 2 * (18.2 + 1.66 * v) * Math.sin(deg * Math.PI / 180) / 9.81 * .93 + .3); r.jav.visible = false; return { t: 0, T, R, deg, v, z: this.z0 + r.S.d + .7, x: this.laneOf(r) + .25 }; }
  tryStep(dt) {
    for (const r of this.racers) if (r.fl && !r.me) { const f = r.fl; f.t += dt; const u = clamp(f.t / f.T, 0, 1); this.show(r, f, u); if (u >= 1 && !f.hit) { f.hit = true; r.fly.userData.st = this.a; if (f.rec !== undefined) this.flag(r, f.rec); } }
    if (!this.my) return; const E = this.eng, s = this.my.S, t = this.t, U = this.ui; s.t = t;
    if (this.st === 'ready') { s.m = M.JAV_RUN; s.d = 0; s.v = 0; s.ph = .1; this.v = 0; if (t - this.at0 > 7.5) { E.start(); this.st = 'run'; U.msg(''); } if (((t - this.at0) % .66) < dt) this.snd.clapOnce(.6); return; }
    if (this.st === 'run' || this.st === 'back') {
      this.runStep(dt); if (this.st === 'back') { this.noRing(); this.bt += dt; E.credited = 1e9; E.p = Math.max(.35, E.p - dt * .22); U.gauge({ v: this.deg() / 60, zone: [27 / 60, 45 / 60], t: Math.round(this.deg()) + '°' }); s.t = this.bt; if (this.deg() >= 60) this.throwIt(); }
      Object.assign(s, { m: this.st === 'back' ? M.JAV_BACK : M.JAV_RUN, d: E.d, v: E.v, ph: E.ph % 1, dr: 0, fat: 0 }); this.v = E.v; this.zone = E.zone; const left = B - E.d; if (this.st === 'run') U.jump('投げる', left < 10 && left > 6.8); U.hint(left > 0 ? `線まで ${left.toFixed(0)}m` : ''); if (E.d > B + .1) this.foul('ファウル<small>線をふみこえました</small>'); return;
    }
    if (this.st === 'throw') { E.update(dt); this.tt += dt; s.m = M.JAV_THROW; s.t = this.tt / REL * .62; s.d = E.d; s.v = E.v; this.v = E.v; if (this.tt >= REL) { if (E.d + .5 > B) return this.foul('ファウル<small>線をふみこえました</small>'); const v = this.tv, R0 = throwDistance(v, this.td, .5) + this.wind * .5; this.f = this.my.fl = this.release(this.my, v, this.td, R0, 0); this.f.v0 = v; this.st = 'fly'; this.zone = 0; this.gl = .35; this.nose = .45; this.nt = 0; this.net.send({ t: 'e', k: 'thr', i: this.net.id, v, deg: this.td, R: R0, d: E.d }); this.snd.roarHit(.7); if (R0 > 76) setTimeout(() => !this.gone && this.st === 'fly' && this.snd.say('fly', { cut: true }), 1300); this.world.flash.value = .6; this.ui.pads(false); U.msg('長おしで先を上げる<small>緑の中をキープ！</small>', false); setTimeout(() => !this.gone && this.st === 'fly' && U.msg(''), 1500); } return; }
    if (this.st === 'fly') {
      const f = this.f; E.update(dt); s.t = Math.min(1.9, .62 + (f.t + .001) * 1.0); s.d = E.d; s.v = 0; f.t += dt; const u = clamp(f.t / f.T, 0, 1), hold = this.app.input.held.some(Boolean); this.nt += dt; this.nose = clamp(this.nose + (hold ? .95 : -.62) * dt + Math.sin(this.nt * 2.3) * .10 * dt, 0, 1); const c = .5 + .20 * Math.sin(this.nt * 1.7 + 1) * (this.app.opt.easy ? .4 : 1), w = this.app.opt.easy ? .26 : .18, ok = Math.abs(this.nose - c) < w; this.gl += ((ok ? 1 : 0) - this.gl) * dt * .85; f.R = throwDistance(f.v0, f.deg, this.gl) + this.wind * .5;
      if (u < .93) U.gauge({ v: this.nose, zone: [c - w * 1.25, c + w * 1.25], t: '' }); else U.gauge(null); const p = this.show(this.my, f, u, (this.nose - .5) * .3 * (1 - u)); U.hint(''); U.clock(`${Math.max(0, p.z - Z).toFixed(1)}m`); this.v = 24; U.speed((18.2 + 1.66 * f.v0) * (1 - u * .22), this.gl); if (((this.nt * 8) | 0) !== this.wq) { this.wq = (this.nt * 8) | 0; this.snd.whoosh(.10, .2); }
      if (u >= 1) { const rec = Math.floor((p.z - Z) * 100) / 100; this.st = 'land'; this.lt = 0; this.my.fly.userData.st = this.a; this.snd.stab(); this.pov.shake = 1; this.app.vib(110); U.gauge(null); U.clock(`${this.a + 1}回目`); this.good(rec); } return;
    }
    if (this.st === 'land') { this.lt += dt; this.v = 0; this.zone = 0; U.speed(0, 0); s.m = this.recN > 60 ? M.FIST : M.STAND; if (this.lt > 2.4) this.view = 'tv'; }
    if (this.st === 'dead') { this.zone = 0; E.update(dt); s.d = E.d; s.v = E.v; s.m = E.v > .8 ? M.RUN : M.SAD; s.ph = E.ph % 1; this.v = E.v; if (t - this.doneAt > 1.7) this.view = 'tv'; }
  }
  good(rec) { const o = this.best(this.net.id); this.ui.msg(`<span class="num">${rec.toFixed(2)}</span><small>${this.cfg.recm ? this.vs(rec) : o == null || rec > o ? 'ナイススロー！' : 'メートル'}</small>`); this.snd.roarHit(clamp(rec / 80, .3, 1.1)); if (rec >= 80) this.world.startWave(); this.snd.say(metreVoice(rec), { cut: true }); this.flag(this.my, rec); this.mark(rec); }
  foul(m) { this.st = 'dead'; this.eng.ease(.4, .5); this.noRing(); this.ui.gauge(null); this.ui.jump(null); this.ui.pads(false); this.ui.msg(m); this.snd.buzz(); this.snd.say('foul', { cut: true }); this.mark(null); }
  flag(r, rec) { if (rec == null) return; const s = this.board2(`${r.info.name} ${rec.toFixed(1)}`, 2.0, .48, { bg: r.me ? '#d8412f' : '#101a33', k: .72 }); s.position.set(this.laneOf(r) + .25, 1.75, Z + rec + .3); s.rotation.y = Math.PI; this.addFlag(s); }
  showMark(r, rec) { if (r.fl) { r.fl.rec = rec; if (rec != null) r.fl.R = rec + Z - r.fl.z; if (r.fl.hit) this.flag(r, rec); } }
  onMsg(o) { super.onMsg(o); if (o.k === 'thr') { const r = this.byId.get(o.i); if (r && !r.me) { r.S.d = o.d; r.fl = this.release(r, o.v, o.deg, o.R); } } }
  cpuStep(r, t) {
    const s = r.S; if (!r.plan || r.plan.a !== this.a) { const q = rng(r.info.seed + this.a * 53), L = CPU_LV[r.info.lv] || CPU_LV.mid, tr = cpuTrace('jav', r.info.seed + this.a * 5, r.info.lv, { len: 90 }), td = B - 2.6 - q() * 2; let i = 0; while (tr.rows[i * 4] < td) i++; const v = tr.rows[i * 4 + 1] * .97, deg = 36 + (q() - .5) * 26 * (1.2 - L.p), foul = q() < .08, R = throwDistance(v, deg, L.p * .9 + q() * .1); r.plan = { a: this.a, tr, t0: .8 + q() * 2, tt: tr.react + i / 60, td, v, deg, R, foul }; }
    const p = r.plan, x = t - p.t0; if (x < 0) { s.m = M.CLAP; s.t = t; s.d = 0; s.v = 0; r.jav.visible = false; return; } if (x < .3) r.jav.visible = true;
    if (x < p.tt) { cpuAt(p.tr, x, s); s.dr = 0; const b = x - (p.tt - .8); s.m = s.wait ? M.STAND : b > 0 ? M.JAV_BACK : M.JAV_RUN; s.t = Math.max(0, b); return; }
    const w = x - p.tt; s.v = 0; s.d = p.td + .9 * (1 - Math.exp(-w * 4)); s.m = w < 1.6 ? M.JAV_THROW : M.STAND; s.t = w < 1.6 ? w / REL * .62 : t; if (w >= REL && !r.done) { r.done = true; const fx = r.info.rec?.v; if (fx) { p.R = fx + .004 - (this.z0 + p.td + .9 * (1 - Math.exp(-REL * 4)) + .7 - Z); p.foul = false; p.deg = 34; } r.fl = this.release(r, p.v, p.deg, p.R); r.fl.z = this.z0 + p.td + .9 * (1 - Math.exp(-REL * 4)) + .7; const rec = p.foul ? null : Math.floor((r.fl.z + p.R - Z) * 100) / 100; r.fl.rec = rec; setTimeout(() => { if (!this.gone) this.marks.get(r.info.id)[p.a] = rec; }, r.fl.T * 1000); this.cpuMarks ||= []; }
  }
  cpuRec(e) { const r = this.byId.get(e.id); if (r?.fl?.rec != null && this.marks.get(e.id)[this.a] === undefined) this.marks.get(e.id)[this.a] = r.fl.rec; return this.best(e.id); }
  camera(dt) {
    const t = this.t, x = this.my ? this.laneOf(this.my) : 0; if (t < -50 || this.st === 'intro') { const u = clamp(t / 4.2, 0, 1); this.look(V(8 - u * 3, 3.4 - u, Z + 12 - u * 3), V(-1, 1.2, Z - 12), 44); this.focus.set(0, 0, Z - 10); this.blur = 0; return; }
    if (this.view === 'pov' && this.my) {
      if (this.st === 'fly') { const f = this.f, u = clamp(f.t / f.T, 0, 1), p = this.path(f, u), k = smooth(0, .12, u), a = p.a + (this.nose - .5) * .22, c = this.cam, sh = .012; const bx = f.x + .02, by = p.y - Math.sin(a) * 1.55 + Math.cos(a) * .30, bz = p.z - Math.cos(a) * 1.55; c.position.set(bx + (Math.random() - .5) * sh, Math.max(.35, by), bz); c.up.set(0, 1, 0); const la = a * .85 - .10 - .14 * u; c.rotation.set(la, Math.PI, Math.sin(this.nt * 1.3) * .05, 'YXZ'); c.fov = (c.aspect < 1 ? 86 : 68) + 14 * k; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.focus.set(f.x, 0, p.z + 6); this.blur = .78 * k; return; }
      if (this.st === 'land') { const z = Z + this.recN, k = smooth(0, 2.2, this.lt), c = this.cam, sh = Math.exp(-this.lt * 5) * .06; c.position.set(x + .5 + k * 2.6, 1.0 + k * .7 + Math.sin(this.lt * 70) * sh, z - 2.6 - k * 1.4); c.up.set(0, 1, 0); c.lookAt(x + .25, .75, z); c.fov = 58; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.focus.set(x, 0, z); this.blur = 0; return; }
      const s = this.my.S; let pitch = -9; if (this.st === 'back') pitch = 2; if (this.st === 'throw') pitch = 8; this.pov.update(dt, this.my.ath, { pitch, v: this.v, ph: s.ph, back: this.st === 'throw' ? .22 : .15, up: .06, fovAdd: this.zone * 5, quick: 5 }); this.focus.copy(this.my.ath.group.position); this.focus.z += 3; this.blur = this.v / 13; return;
    }
    this.blur = 0; const b = Math.max(45, this.recN || 50); this.look(V(this.cx + 21, 11, Z + b * .55), V(this.cx - 2, 0, Z + b * .82), 46, 1 - Math.exp(-dt * 3)); this.focus.set(x, 0, Z + b * .8);
  }
}
