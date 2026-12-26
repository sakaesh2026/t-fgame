// ev_longjump.js  走り幅跳び：助走 → 踏切 → 空中 → 着地
import { FieldEvent, THREE, V, M, smooth, clamp, cpuTrace, cpuAt } from './field.js';
import { jumpDistance, CPU_LV } from './engine.js';
import { rng } from './rng.js';
import { metreVoice } from './voice.js';
const B = 38;            // 踏切板のふち（助走開始からの距離）
const Z = 6;             // 踏切板の z
export class LongJump extends FieldEvent {
  constructor(app, cfg) { super(app, cfg); this.title = '走り幅跳び'; this.lead = '白い板の手前で踏み切る。3回のうち、いちばん遠い記録で勝負'; this.go1 = '左右交互にタップして助走スタート'; this.cx = -18; this.z0 = Z - B; this.slot = 24; this.gap = 4.2; }
  kind() { return 'lj'; }
  build() {
    const nz = this.world.noise, sand = nz.clone(); sand.repeat.set(1.6, 5); sand.needsUpdate = true;
    for (const r of this.racers) {
      const x = this.laneOf(r); this.slab(1.42, B + 5, x, Z - (B + 5) / 2 + .3, '#f0f0ec', .010); this.slab(1.26, B + 5, x, Z - (B + 5) / 2 + .3, this.world.theme.track, .014); this.slab(1.24, .20, x, Z - .10, '#ffffff', .020); this.slab(1.24, .07, x, Z + .035, '#ff3b30', .020); this.slab(1.24, 1.0, x, Z - .70, '#39d07a', .018, { transparent: true, opacity: .55 }); this.slab(1.26, 1.0, x, Z + .56, this.world.theme.track, .014);
      this.slab(3.3, 10.4, x, Z + 6.2, '#d9dde0', .012); const pit = this.slab(3.0, 10.1, x, Z + 6.2, '#e3cc9a', .018, { bumpMap: sand, bumpScale: 3.5 }); pit.material.map = null;
      for (let m = 3; m <= 9; m++) { this.slab(3.0, .035, x, Z + m, m === 8 ? '#d8412f' : '#5b7fae', .022, { transparent: true, opacity: .75 }); const s = this.sign(m + 'm', .85, .46, { fg: m === 8 ? '#c02a1c' : '#274b78' }); s.rotation.set(-Math.PI / 2, 0, Math.PI); s.position.set(x - 1.02, .026, Z + m + .27); this.grp.add(s); }
    }
    // 記録モード：世界記録・日本記録の位置に線を引く
    if (this.cfg.recm) for (const r of this.racers) { const x = this.laneOf(r); for (const [k, c, t] of [['w', '#ffd21f', '世界'], ['j', '#ff4a5c', '日本']]) { const v = this.cfg.recm[k].v; this.slab(3.3, .07, x, Z + v, c, .030); const s = this.sign(`${t} ${v.toFixed(2)}`, 1.5, .42, { fg: '#141005', bg: c, k: .7 }); s.rotation.set(-Math.PI / 2, 0, Math.PI); s.position.set(x + .85, .034, Z + v + .27); this.grp.add(s); } }
    // 砂しぶき
    const n = 420; this.sp = { p: Array.from({ length: n }, () => ({ t: 9 })), m: new THREE.InstancedMesh(new THREE.OctahedronGeometry(.0085), new THREE.MeshStandardMaterial({ color: '#e8d2a0', roughness: 1 }), n), i: 0 }; this.sp.m.frustumCulled = false; this.grp.add(this.sp.m); this.hideSand();
  }
  hideSand() { const m = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < this.sp.p.length; i++) this.sp.m.setMatrixAt(i, m); this.sp.m.instanceMatrix.needsUpdate = true; }
  splash(x, z, k = 1) { for (let q = 0; q < 240 * k; q++) { const p = this.sp.p[this.sp.i++ % this.sp.p.length], a = Math.random() * 6.283, s = Math.random(); Object.assign(p, { t: 0, x: x + Math.cos(a) * .2, y: .05, z: z + Math.sin(a) * .2, vx: Math.cos(a) * 1.9 * s, vy: 1.0 + Math.random() * 3.0, vz: Math.sin(a) * 1.5 * s + 1.4, s: .4 + Math.random() * Math.random() * 2.6 }); } }
  sandStep(dt) { const M4 = new THREE.Matrix4(); let live = false; this.sp.p.forEach((p, i) => { if (p.t > 1.6) return; live = true; p.t += dt; p.vy -= 9.8 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .03) { p.y = .03; p.vx = p.vz = p.vy = 0; } const s = p.t > 1.5 ? 0 : p.s; M4.makeScale(s, s, s); M4.setPosition(p.x, p.y, p.z); this.sp.m.setMatrixAt(i, M4); }); if (live) this.sp.m.instanceMatrix.needsUpdate = true; }
  onBegin() { this.ui.jump('ジャンプ'); this.air = null; this.press = null; this.extra = 0; this.landJ = null; this.lastS = -1; }
  /** 踏み切りの帯：板の少し手前が「ぴったり」 */
  actNote() { const E = this.eng; return { id: 1, s: 2, x: 'ジャンプ', t: (B - .22 - E.d) / Math.max(3, E.v) }; }
  crowdFor() { return this.st === 'air' ? .9 : this.st === 'run' ? .45 : this.st === 'land' ? clamp((this.recN || 0) / 9, .3, 1) : .3; }
  input(e) {
    const U = this.ui, E = this.eng, off = clamp((e.t - this.app.frameT) / 1000, -.05, .05); if (e.k === 'down') U.padDown(e.side, true); if (e.k === 'up') { U.padDown(e.side, false); U.padDown(2, false); } if (this.view !== 'pov' || !this.my) return;
    if (this.st === 'ready' && e.k === 'down' && this.t > this.at0 + .3) { E.start(); this.st = 'run'; U.msg(''); this.pov.hit(.3); return; }
    if (this.st === 'run') { if (e.k === 'down') this.runTap(e, off); if (e.k === 'jump') { U.padDown(2, true); if (E.d < 12) return; this.plant(off); } return; }
    if (this.st === 'hold' && e.k === 'up') { this.takeoff(off); return; }
    if (this.st === 'air') { if (e.k === 'jump' && this.landJ == null) { const left = (1 - this.air.u) * this.air.T + (E.L.v - off) * .58, k = this.app.opt.easy ? 2 : 1; this.landJ = left < .13 * k ? 3 : left < .24 * k ? 2 : 1; U.judge(this.landJ, 2, this.landJ === 1 ? 'はやい' : undefined); this.snd.tap(this.landJ); } else if (e.k === 'down' && this.air.u < .7 && e.side !== this.lastS) { this.lastS = e.side; this.extra = Math.min(.12, this.extra + .03); this.snd.whoosh(.16, .16); } }
  }
  /** 板を踏む：画面に見えていた位置で判定する（off=コマ内のずれ、E.L.v=画面と指の遅れ） */
  plant(off = 0) { const E = this.eng; this.st = 'hold'; E.d += E.v * (off - E.L.v); this.pd = E.d; this.pv = E.v; this.ht = 0; this.noRing(); this.snd.step(1, 12, true, 0, 1.6); this.pov.hit(.4); this.app.vib(25); this.foulBy = E.d + .13 - B; if (this.foulBy > 0 && this.foulBy < (this.app.opt.easy ? .30 : .12)) this.foulBy = -.004;   // ほんの少しなら、ぴったり踏んだことにする
    this.ui.msg('ためて… 離す！', false); this.ui.hint(''); this.my.S.m = M.LJ_AIR; }
  takeoff(off = this.eng.L.v) {
    this.ht = Math.max(0, this.ht + off - this.eng.L.v); const deg = this.deg(), v = this.pv, q = jumpDistance(v, deg), D = q.D + (this.wind * .02); this.air = { u: 0, T: q.T, D, deg, t: 0 }; this.st = 'air'; this.ui.gauge(null); this.ui.msg(''); this.ui.jump('着地'); this.snd.whoosh(.8, .7); this.snd.roarHit(.6); this.ui.judge(q.q > .9 ? 3 : q.q > .55 ? 2 : 1, 2, `${Math.round(deg)}°`); if (this.foulBy <= 0 && this.pd + D - B > 7.85) setTimeout(() => !this.gone && this.st === 'air' && this.snd.say('big', { cut: true }), 280);
  }
  deg() { return clamp(5 + this.ht * 48, 5, 50); }
  tryStep(dt) {
    this.sandStep(dt); if (!this.my) return; const E = this.eng, s = this.my.S, t = this.t, U = this.ui; s.t = t;
    if (this.st === 'ready') { s.m = M.STAND; s.d = 0; this.v = 0; if (t - this.at0 > 7.5) { E.start(); this.st = 'run'; U.msg(''); } if (((t - this.at0) % .62) < dt) this.snd.clapOnce(.6); return; }
    if (this.st === 'run') { this.runStep(dt); Object.assign(s, { m: M.RUN, d: E.d, v: E.v, ph: E.ph % 1, dr: E.drive * .6, fat: E.fat }); this.v = E.v; this.zone = E.zone; const left = B - E.d; U.jump('ジャンプ', left < 1.9 && left > -.1); U.hint(left > 0 ? `踏切板まで ${left.toFixed(0)}m` : ''); if (E.d > B + 1.2) { this.foul('踏み切れませんでした'); } return; }
    if (this.st === 'hold') { this.ht += dt; const u = clamp(this.ht / .92, 0, 1); s.m = M.LJ_AIR; s.u = .02 + u * .05; s.d = this.pd + u * .42; s.v = .6; s.w = 0; U.gauge({ v: this.deg() / 50, zone: [12 / 50, 32 / 50], t: Math.round(this.deg()) + '°' }); this.v = 3; if (this.ht > .94) this.takeoff(); return; }
    if (this.st === 'air') {
      const a = this.air; a.t += dt * .58; a.u = clamp(a.t / a.T, 0, 1); const h0 = this.pd + .42, h1 = this.pd + a.D - .74; s.m = M.LJ_AIR; s.u = a.u; s.w = a.T; s.d = h0 + (h1 - h0) * a.u; s.v = (h1 - h0) / a.T * .58; s.x = clamp(this.extra * 9, 0, 1); s.ph = (s.ph + dt * 1.5) % 1; this.v = 9; if (a.u > .62) U.jump('着地', a.u > .84);
      if (a.u >= 1) { const bonus = this.landJ === 3 ? .20 : this.landJ === 2 ? .09 : this.landJ === 1 ? -.02 : -.16; const rec = Math.max(0, this.pd + a.D + bonus + this.extra - B); this.st = 'land'; this.lt = 0; this.snd.sand(); this.pov.hit(1.2); this.app.vib(90); this.app.post.u.uDirt.value = .9; this.splash(this.laneOf(this.my), this.z0 + this.pd + a.D, 1); U.jump(null); U.pads(false); if (this.foulBy > 0) this.foul(`ファウル<small>${(this.foulBy * 100).toFixed(0)}cm ふみこえました</small>`); else this.good(Math.floor(rec * 100) / 100); }
      return;
    }
    if (this.st === 'land') { this.lt += dt; U.speed(0, 0); s.m = M.LJ_LAND; s.t = Math.min(1.3, this.lt); s.v = 0; this.v = 0; this.zone = 0; if (this.lt > 2.1) this.view = 'tv'; }
    if (this.st === 'dead') { this.zone = 0; E.update(dt); s.d = E.d; s.v = E.v; s.m = M.RUN; s.ph = E.ph % 1; this.v = E.v; if (t - this.doneAt > 1.8) this.view = 'tv'; }
  }
  good(rec) { const o = this.best(this.net.id); this.ui.msg(`<span class="num">${rec.toFixed(2)}</span><small>${this.cfg.recm ? this.vs(rec) : o == null || rec > o ? 'ナイスジャンプ！' : 'メートル'}　踏切 ${(-this.foulBy * 100).toFixed(0)}cm手前</small>`); this.snd.roarHit(clamp(rec / 8, .3, 1.1)); if (rec >= 8) { this.world.startWave(); this.app.confetti(this.my); } this.snd.say(metreVoice(rec), { cut: true }); this.flag(this.my, rec); this.mark(rec); }
  foul(m) { if (this.st === 'run') { this.st = 'dead'; this.eng.ease(1.2, .7); this.noRing(); this.ui.jump(null); this.ui.pads(false); } this.ui.msg(m); this.snd.buzz(); this.snd.say('foul', { cut: true }); this.mark(null); }
  flag(r, rec) { if (rec == null) return; const s = this.board2(rec.toFixed(2), .9, .30, { bg: r.me ? '#d8412f' : '#101a33', k: .86 }); s.position.set(this.laneOf(r) + 1.85, .42, Z + rec); s.rotation.y = Math.PI / 2 + .5; this.addFlag(s); const p = this.slab(.04, .04, this.laneOf(r) + 1.6, Z + rec, '#fff', .03); p.scale.set(10, 1, 1); }
  showMark(r, rec) { this.flag(r, rec); if (rec != null) this.snd.roarHit(.3); }
  // ── CPU ──
  cpuStep(r, t, dt) {
    const s = r.S; if (!r.plan || r.plan.a !== this.a) { const q = rng(r.info.seed + this.a * 91), L = CPU_LV[r.info.lv] || CPU_LV.mid, tr = cpuTrace('lj', r.info.seed + this.a * 7, r.info.lv, { len: 90 }), tk = B - .02 - q() * .22; let i = 0; while (tr.rows[i * 4] < tk) i++; const v = tr.rows[i * 4 + 1], deg = 22 + (q() - .5) * 26 * (1.15 - L.p), jd = jumpDistance(v, deg), foul = q() < .1; const fx = r.info.rec?.v, land = fx ? B + fx + .004 : tk + jd.D + (q() - .3) * .16; r.plan = { a: this.a, tr, t0: .8 + q() * 1.6, tk, tt: tr.react + i / 60, jd, rec: fx || (foul ? null : Math.max(0, Math.floor((land - B) * 100) / 100)), land }; }
    const p = r.plan, x = t - p.t0; s.t = t; if (x < 0) { s.m = M.CLAP; s.t = t; s.d = 0; s.v = 0; return; } if (x < p.tt) { cpuAt(p.tr, x, s); s.m = s.wait ? M.STAND : M.RUN; s.dr *= .6; return; }
    const u = (x - p.tt) / p.jd.T; if (u < 1) { s.m = M.LJ_AIR; s.u = u; s.w = p.jd.T; s.d = p.tk + .42 + (p.land - .74 - p.tk - .42) * u; s.v = 8; return; }
    if (!r.done) { r.done = true; this.marks.get(r.info.id)[this.a] = p.rec; this.splash(this.laneOf(r), this.z0 + p.land, .6); this.flag(r, p.rec); if (this.view === 'pov') this.snd.sand(); } s.m = M.LJ_LAND; s.t = Math.min(1.3, x - p.tt - p.jd.T); s.d = p.land - .74; s.v = 0;
  }
  camera(dt) {
    const t = this.t, x = this.my ? this.laneOf(this.my) : this.cx; if (t < -50 || this.st === 'intro') { const u = clamp((t + 0) / 4.2, 0, 1); this.look(V(this.cx + 9 - u * 4, 2.6, Z + 13 - u * 5), V(this.cx - 1, .8, Z - 4), 44); this.focus.set(this.cx, 0, Z); this.blur = 0; return; }
    if (this.view === 'pov' && this.my) { const s = this.my.S; let pitch = -11, back = .13, up = .04, fov = 0; const left = B - s.d; if (this.st === 'run') pitch = -11 - 12 * smooth(12, 2, left); if (this.st === 'hold') { pitch = 4; fov = -8; } if (this.st === 'air') { const u = this.air.u; pitch = 6 - 34 * smooth(.25, .95, u); fov = 9; back = .16; } if (this.st === 'land') { pitch = -30 + 22 * smooth(.6, 1.6, this.lt); } this.pov.update(dt, this.my.ath, { pitch, v: this.v, ph: s.ph, back, up, fovAdd: fov + this.zone * 6, bob: 1, quick: this.st === 'hold' ? 12 : 6 }); this.focus.copy(this.my.ath.group.position); this.focus.z += 3; this.blur = this.st === 'hold' ? .3 : this.v / 12; return; }
    this.blur = 0; this.look(V(x + 5.2, 2.1, Z + 11.5), V(x - 2.0, .5, Z + 5.4), 44, 1 - Math.exp(-dt * 4)); this.focus.set(x, 0, Z + 5);
  }
}
