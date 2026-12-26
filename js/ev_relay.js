// ev_relay.js  4×100mリレー：参加者みんなで1チーム（5人以上は2チーム）
import { Event, V, M, smooth, clamp } from './event.js';
import * as THREE from '../vendor/three.min.js';
import { Runner, CPU_LV, SPEC, ZONE, raceCadence } from './engine.js';
import { Racer, placeRelay, COLORS, PICK, KIT } from './racer.js';
import { trash } from './athlete.js';
import { photoFinish } from './photo.js';
import { relay, FINISH_Z, laneX } from './track.js';
import { rng } from './rng.js';
import { timeVoice, TEAMS } from './voice.js';
import { fmt } from './ui.js';
import { TYPES } from './cast.js';
const LEN = 400, WAITP = k => k ? 100 * k - 19 : 0, MARK = 12.5, OUT = {};

export class Relay extends Event {
  constructor(app, cfg) {
    super(app, cfg); this.len = LEN; this.wind = null; const r = rng(cfg.seed); this.tMarks = 4.6; this.tSet = this.tMarks + 2.9; this.tGun = this.tSet + 1.55 + r(); this.limit = 95000; this.endDelay = 1500; this.holdOK = false;
    const H = cfg.entries, nt = Math.ceil(H.length / 4); this.teams = []; for (let t = 0; t < nt; t++) { const m = H.filter((_, i) => i % nt === t); this.teams.push({ i: t, id: 'T' + t, lane: t ? 6 : 4, col: m[0].col, m, name: m.length > 1 ? m.map(x => x.name).join('・') : m[0].name + 'チーム', c: 0, legs: [] }); }
    const lanes = nt > 1 ? [5, 3, 7] : [5, 3, 6, 2]; this.cpu = cfg.cpu === '0' ? [] : lanes.map((lane, i) => ({ i, id: 'C' + i, lane, col: (H[0].col + 2 + i * 2) % PICK, name: TEAMS[i], cpu: 1, tr: this.trace(r() * 1e9 | 0, cfg.cpu), R: [] }));
    if (cfg.recm) this.cpu = [['w', 5, '世界記録 '], ['j', 3, '日本記録 ']].map(([k, lane, t], i) => { const q = cfg.recm[k], col = KIT[q.l[2]], tr = this.trace(77 + i, 'world'), z = (q.v - tr.react) / (tr.fin - tr.react); tr.F = 60 / z; tr.te = tr.te.map(x => tr.react + (x - tr.react) * z); tr.fin = q.v; return { i, id: 'r' + k, lane, col, look: q.l, name: t + q.n.replace(/（.*/, ''), cpu: 1, tr, R: [] }; });
  }
  /** CPUチーム：バトンの位置 p(t) */
  trace(seed, lv) { const r = rng(seed), L = CPU_LV[lv] || CPU_LV.mid, K = SPEC.relay, rows = [0]; const q = [0, 1, 2, 3].map(() => clamp(L.p + (r() - .5) * 2.2 * L.sp, .1, 1)); let p = 0, v = 1.4, t = 0; const react = .13 + r() * .08, te = []; let fin = 0; while (t < 90 && p < 430) { const k = Math.min(3, Math.floor((p + 4) / 100)), z = (p + 14) % 100, dip = p > 80 && p < 310 && z < 16 ? .90 : 1, V = (K.lo + (K.hi - K.lo) * q[k]) * dip; v += (V - v) * (1 - Math.exp(-1 / 60 / K.tau)); const o = p; p += v / 60; t += 1 / 60; rows.push(p); for (let j = 1; j < 4; j++) if (o < 100 * j - 4 && p >= 100 * j - 4) te[j] = react + t; if (o < LEN && p >= LEN) fin = react + t - (p - LEN) / v; } return { react, rows, te, fin }; }
  bp(T, g) { const x = (g - T.tr.react) * (T.tr.F || 60); if (x <= 0) return 0; const i = Math.min(T.tr.rows.length - 2, x | 0); return T.tr.rows[i] + (T.tr.rows[i + 1] - T.tr.rows[i]) * Math.min(1, x - i); }
  async load() {
    const S = this.scene, all = [], alt = Object.fromEntries(TYPES.map((t, i) => [t, TYPES[(i / 6 | 0) * 6 + (i % 6 + 3) % 6]]));
    for (const T of this.teams) for (let k = 0; k < 4; k++) { const o = T.m[k % T.m.length], r = new Racer({ id: `${T.i}:${k}`, name: o.name, type: k < T.m.length ? o.type : k % 2 ? alt[o.type] : o.type, col: T.col, lane: T.lane, num: k + 1, me: o.id === this.net.id, owner: o.id }); r.k = k; r.T = T; r.st = 'idle'; r.S.d = WAITP(k); r.S.x = k % 2 ? 0 : 1; T.legs.push(r); all.push(r); }
    const ty = ['m2', 'f1', 'm1', 'f2']; for (const T of this.cpu) for (let k = 0; k < 2; k++) { const r = new Racer({ id: `c${T.i}:${k}`, name: T.name, type: T.look ? T.look[k ? 3 : 0] : ty[(T.i + k) % 4], col: T.col, lane: T.lane, num: T.lane, cpu: 1 }); r.k = k; r.T = T; r.S.x = k % 2 ? 0 : 1; T.R.push(r); all.push(r); }
    this.racers = all; this.byId = new Map(all.map(r => [r.info.id, r])); await Promise.all(all.map(r => r.load(S))); for (const r of all) if (r.label && r.cpu) r.label.visible = false;
    for (const r of all) r.giveBaton(r.cpu ? ['#ff3b30', '#34c759', '#0a84ff', '#ff9f0a'][r.T.i] : r.T.i ? '#ff4fa3' : '#ffd21f', r.S.x ? 'R' : 'L'); this.myT = this.teams.find(T => T.m.some(m => m.id === this.net.id)); this.world.setBlocks('relay', [...this.teams, ...this.cpu].map(T => T.lane)); this.marks(); this.my = null;
  }
  marks() { // 走り出しの合図になる黄色いマーク
    const g = this.grp = new THREE.Group(), m = new THREE.MeshBasicMaterial({ color: '#ffe11a', polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }); for (const T of this.teams) for (let k = 1; k < 4; k++) { relay(T.lane, WAITP(k) - MARK, OUT); const b = new THREE.Mesh(new THREE.PlaneGeometry(1.1, .55), m); b.rotation.set(-Math.PI / 2, 0, OUT.yaw, 'YXZ'); b.rotation.order = 'YXZ'; b.rotation.y = OUT.yaw; b.rotation.x = -Math.PI / 2; b.rotation.z = 0; b.position.set(OUT.x, .012, OUT.z); g.add(b); } this.scene.add(g); this.off.push(() => trash(g)); }
  own(r) { return !!r && (r.info.owner === this.net.id || (this.auto(r) && (this.net.isHost || this.app.R.solo))); }
  auto(r) { return r.info.owner !== this.net.id && this.app.isGone(r.info.owner); }
  place(r, s) { placeRelay(r, r.info.lane, s, r.k % 2 ? .2 : -.2); }
  carrier(T) { return T.legs[T.c]; } nextOf(T) { return T.legs[T.c + 1]; }
  humans() { return this.cfg.entries; }
  eng(r) { if (!r.eng) { r.eng = new Runner('relay', { easy: this.app.opt.easy, lag: this.app.lag }); r.eng.p0 = WAITP(r.k); } return r.eng; }
  // ── 入力 ──
  input(e) {
    const U = this.ui, off = clamp((e.t - this.app.frameT) / 1000, -.05, .05), t = this.t + off; if (e.k === 'down') U.padDown(e.side, true); if (e.k === 'up') { U.padDown(e.side, false); U.padDown(2, false); } const T = this.myT; if (!T || T.done || this.rep) return;
    const c = this.carrier(T), n = this.nextOf(T), held = this.app.input.held;
    if (!T.go) { if (T.c || c.info.owner !== this.net.id) return; if (t >= this.tMarks && t < this.tGun && held[0] && held[1]) this.holdOK = true; if (e.k === 'up' && this.holdOK && t > this.tSet + .25 && t < this.tGun + .1 && this.startAt == null) { this.startAt = this.tGun + .85; this.react = .85; this.fs = true; this.snd.buzz(); U.flash('フライング！<small>スタートが 0.85秒 おくれます</small>', 1500); return; } if (e.k === 'up' && t < this.tGun) this.holdOK = held[0] && held[1]; if (t >= this.tGun + .1 && this.startAt == null && ((e.k === 'up' && this.holdOK) || e.k === 'down')) { this.react = t - this.tGun; this.startAt = t; } return; }
    if (e.k === 'jump') U.padDown(2, true);
    if (n && n.info.owner === this.net.id && n.st === 'wait' && c.info.owner !== this.net.id && e.k === 'down') { this.goRun(n); return; }             // 受け手：ダッシュ
    if (c.info.owner === this.net.id) {
      if (e.k === 'jump') { if (n && n.info.owner === this.net.id && n.st === 'wait') { if (WAITP(n.k) - c.S.d < 45) this.goRun(n); return; } if (n && (n.st === 'go')) { this.tryPass(T); return; } if (!n && LEN - c.S.d < 9 && this.leanAt == null) { this.leanAt = this.t; this.snd.whoosh(.5, .25); } return; }
      if (e.k === 'down') { const E = this.eng(c); E.hold = true; const j = E.tap(e.side, off); if (j) { U.judge(j.j, e.side, null, j.err); if (j.j) this.snd.tap(j.j); if (E.streak === ZONE) { this.snd.zoneIn(); U.flash('ゾーン突入！', 700); } } } return;
    }
    if (n && n.info.owner === this.net.id && n.st === 'go' && e.k === 'down') { const j = this.eng(n).tap(e.side, off); if (j) { U.judge(j.j, e.side, null, j.err); if (j.j) this.snd.tap(j.j); } return; }
    if (e.k === 'down') { this.cheer = Math.min(1, (this.cheer || 0) + .12); this.snd.clapOnce(.4); }                                                    // 見ているあいだは手拍子で応援
  }
  goRun(n, quiet) { if (n.st !== 'wait' && n.st !== 'idle') return; n.st = 'go'; const E = this.eng(n); E.start(); E.p = .6; this.net.send({ t: 'e', k: 'go', T: n.T.i, n: n.k }); if (!quiet) { this.ui.flash('ゴー！', 500); this.snd.ok_(); this.pov.hit(.3); } }
  tryPass(T, auto) {
    const c = this.carrier(T), n = this.nextOf(T); if (!n || n.st !== 'go' || (this.t - (this.lastTry ?? -9) < .4 && !auto)) return; const gap = n.S.d - c.S.d; this.lastTry = this.t; c.gt = this.t; if (gap > 2.35 && !auto) { this.ui.judge(0, 2, 'とどかない！'); this.snd.whoosh(.2, .2); this.eng(c).v *= .985; return; } const q = auto ? 1 : gap > .65 && gap < 1.95 ? 3 : 2; this.doPass(T, T.c + 1, q); this.net.send({ t: 'e', k: 'pass', T: T.i, n: T.c, q }); }
  doPass(T, k, q) {
    if (T.c >= k) return; const c = this.carrier(T), n = T.legs[k]; T.c = k; c.st = 'out'; n.st = 'carry'; n.rt = undefined; if (this.own(c)) this.eng(c).ease(1.0, 1.5); const mine = T === this.myT;
    if (this.own(n)) { const E = this.eng(n); if (!E.on) { E.start(); } E.p = Math.max(E.p, q === 3 ? .9 : .7); E.fat = 0; E.credited = Math.floor(E.ph * 2) + 1; E.v += q === 3 ? .55 : q === 2 ? .15 : -.6; } if (mine) { this.snd.baton(); this.snd.whoosh(.5, .3); this.snd.roarHit(.5); this.app.vib(50); this.ui.judge(q, 2, q === 3 ? 'ナイスバトン！' : q === 2 ? 'バトンOK' : 'つまった…'); this.passes = (this.passes || []).concat(q); this.hop = this.t; this.snd.say('b' + (k + 1)); } }
  msg(o) { const T = this.teams[o.T]; if (!T) return; if (o.k === 'go') { const n = T.legs[o.n]; if (n.st !== 'carry') n.st = 'go'; } if (o.k === 'pass') this.doPass(T, o.n, o.q); if (o.k === 'gun') T.go = true; if (o.k === 'fin') this.teamFin(T, o.rec); }
  onState(id, a) { const r = this.byId?.get(id); if (r && !this.own(r)) r.receive(a); }
  // ── 進行 ──
  tick(dt) {
    const now = this.net.now(); this.t = this.started ? (now - this.T0) / 1000 : -99; this.dt = dt; if (this.onair) { this.onair.tick(dt); return; } this.startList(); this.update(dt); if (this.gone || this.onair) return; const cam = this.cam.position;
    if (!this.rep) for (const r of this.racers) { if (!r.ready) continue; if (!r.cpu && !this.own(r)) r.predict(now, dt); this.place(r, r.S); const g = r.ath.group; g.visible = g.position.distanceTo(cam) < 95; if (g.visible || r === this.act) r.pose(r.S, dt, { pov: r === this.act && this.view === 'pov' }); if (r.baton) r.baton.visible = r.cpu ? r.has : r.T.legs[r.T.c] === r; r.record(this.t); r.ath.sway?.(dt, r.S.v * .06, Math.sin(r.S.ph * 6.283) * .35 * Math.min(1, r.S.v / 6)); }
    if (this.started && !this.app.R.solo && now - this.sent > this.net.rate) { this.sent = now; for (const T of this.teams) for (const r of T.legs) if (this.own(r) && r.st !== 'idle') this.net.state(r.info.id, r.pack(now)); }
    this.camera(dt); for (const r of this.racers) if (r.ready) { r.setLabel(this.cam, !r.cpu && !(r === this.act && this.view === 'pov') && r.st !== 'out' ); r.ath.setPOV(r === this.act && this.view === 'pov'); }
  }
  update(dt) {
    const t = this.t, U = this.ui, S = this.snd, g = t - this.tGun; if (t < -50) return; const T = this.myT;
    this.once('begin', () => { U.hud(true, { solo: this.app.R.solo }); U.jump(null); U.pads(false); });
    if (t < this.tMarks) { this.crowd = .42; this.once('title', () => { U.msg(`4×100mリレー<small>${this.recLine || ''}${this.recLine ? '' : T ? (T.m.length > 1 ? T.legs.map((r, i) => `${i + 1}走 ${r.info.name}`).join('　') : '4人ぶんを、ひとりでつなぐ') : ''}</small>`); S.say('frelay', { cut: true }); this.warmVoice(['b2', 'b3', 'b4', 'lead', 'team', 'g0', 'g1', 'g2', 'g3']); }); }
    else if (t < this.tSet) { this.crowd = .16; this.once('marks', () => { U.msg(this.iStart ? '位置について<small>両手を画面に置いて、待つ</small>' : '位置について'); S.say('marks', { cut: true }); if (this.iStart) U.pads(true); }); if (this.iStart) U.padHold(!this.app.input.held[0], !this.app.input.held[1]); }
    else if (g < 0) { this.crowd = .04; this.once('set', () => { U.msg(this.iStart ? 'よーい<small>鳴ったら、離す！</small>' : 'よーい'); S.say('set', { cut: true }); U.padHold(false, false); this.hb = 0; }); this.hb -= dt; if (this.hb < 0) { this.hb = .82; S.heart(.5); } }
    else { this.once('gun', () => { S.gun(); S.roarHit(.7); this.world.flash.value = 1; U.flash('<span class="num">BANG!</span>', 420); this.app.vib(40); this.pov.hit(.3); }); this.world.flash.value = Math.max(.12, this.world.flash.value - dt * .5); this.crowd = clamp(.55 + .4 * (T ? this.carrier(T).S.d / LEN : .5) + (this.cheer || 0) * .2, .5, 1); if (g > .8) this.once('goCall', () => S.say('go')); if (T && !T.done) U.clock(g); }
    this.cheer = Math.max(0, (this.cheer || 0) - dt * .35); for (const q of this.teams) this.team(q, dt, t, g); for (const q of this.cpu) this.cpuTeam(q, t, g); this.guides(g); this.bars(g); if (this.finalRows) this.ending(dt);
  }
  get iStart() { return this.myT && this.myT.legs[0].info.owner === this.net.id; }
  team(T, dt, t, g) {
    const mine = T === this.myT; if (T.go === undefined && g > 0 && !this.own(T.legs[0]) && T.legs[0].S.v > .5) T.go = true;
    for (const r of T.legs) {
      const s = r.S; if (!this.own(r)) { if (r.k > T.c && s.m < 3 && r.st === 'idle') { s.d = WAITP(r.k); s.m = M.STAND; } this.prep(T, r); continue; }
      const E = this.eng(r), auto = this.auto(r); s.t = t;
      if (r.k === 0 && !E.on) { const k = smooth(this.tMarks - .35, this.tMarks + .75, t); s.d = -1.9 * (1 - k); s.m = t < this.tMarks - .35 ? M.STAND : t < this.tSet ? M.MARKS : M.SET; s.v = 0; s.ph = .06; s.dr = 1; if (g > 0) { if (this.startAt == null && (g > .95 || auto)) { this.startAt = this.tGun + (auto ? .2 : .95); this.react = .95; } if (this.startAt != null && t >= this.startAt) { E.start(); r.st = 'carry'; T.go = true; this.net.send({ t: 'e', k: 'gun', T: T.i }); if (mine && !this.fs && !auto) this.ui.flash(`<span class="num">${this.react.toFixed(3)}</span><small>反応時間</small>`, 850); } } continue; }
      if (r.st === 'idle' || r.st === 'wait') { this.prep(T, r); if (r.st === 'wait' && T.c === r.k - 1) { const gap = s.d - this.carrier(T).S.d; if (auto ? gap < MARK : gap < 3.2) this.goRun(r, !mine || auto); } s.v = 0; s.d = WAITP(r.k); s.m = r.st === 'wait' ? M.WAIT : M.STAND; s.x = r.k % 2 ? 0 : 1; continue; }
      if (r.st === 'out' && E.v < 1.4 && t - (r.ot ??= t) > 3) { s.m = M.TIRED; s.v = 0; continue; }
      // 走っている
      const ai = auto || (r.st === 'go' && this.carrier(T).info.owner === r.info.owner); if (ai) { E.p += (.84 - E.p) * .05; E.credited = 1e9; }
      const n = Math.max(1, Math.ceil(dt / .0084)), h = dt / n; for (let i = 0; i < n; i++) { const st = E.update(h); if (st && r === this.act) { this.snd.step(st & 1, E.v); this.pov.step(E.v); if (st % 4 === 0) this.snd.breath((st >> 2) & 1, Math.min(1, E.v / 11)); } }
      let p = WAITP(r.k) + E.d; if (r.st === 'go') { const end = 100 * r.k + 9.2; if (p > end - 7) { const vm = Math.sqrt(Math.max(.0, 2 * 5.2 * (end - p))); if (E.v > vm) { E.v = Math.max(.6, vm); if (mine) this.once('over' + r.k, () => this.ui.flash('待って！<small>バトンゾーンが終わります</small>', 900)); } } if (p > end) { E.d = end - WAITP(r.k); p = end; E.v = .5; } }
      if (r.st === 'carry' && r.k < 3) { const q = T.legs[r.k + 1], gap = q.S.d - p; if (q.st === 'go' && gap < 1.0) { E.v = Math.min(E.v, Math.max(1.5, q.S.v + (gap - .55) * 5)); } if (q.st === 'go' && (gap < .62 || ((this.app.opt.easy || auto) && gap < 1.35))) { r.wt ??= t; if (t - r.wt > (this.app.opt.easy || auto ? .02 : .75)) this.tryPass(T, true); } else r.wt = undefined; }
      const near = r.st === 'go' && s.d - this.carrier(T).S.d < 4.2, give = r.st === 'carry' && r.k < 3 && T.legs[r.k + 1].st === 'go' && T.legs[r.k + 1].S.d - p < 2.3; if (near) r.rt ??= t; if (give) r.vt ??= t; else r.vt = undefined;
      Object.assign(s, { d: p, v: E.v, ph: E.ph % 1, dr: r.k ? Math.max(0, 1 - E.d / 16) * .7 : E.drive, fat: E.fat, m: near ? M.RECV : give ? M.GIVE : r.st === 'out' || (T.done && r.k === 3) ? M.END : M.RUN, t: near ? t - r.rt : give ? t - r.vt : t, x: r.k % 2 ? 0 : 1, lean: r.k === 3 ? this.leanVis(t) : 0 });
      if (r.k === 3 && r.st === 'carry' && !T.done) { const q = p + .27 * s.lean; if (q >= LEN) { const rec = g - (q - LEN) / E.v; this.teamFin(T, rec); this.net.send({ t: 'e', k: 'fin', T: T.i, rec }); const o = { t: 'res', i: this.net.id, n: this.cfg.n, rec, x: { T: T.i } }; if (this.net.isHost || this.app.R.solo) this.onResult(o); else this.net.send(o); E.ease(2.4, 1.3); } }
    }
  }
  prep(T, r) { if (r.st === 'idle' && T.go && T.c === r.k - 1 && WAITP(r.k) - this.carrier(T).S.d < 62) r.st = 'wait'; }
  leanVis(t) { if (this.leanAt == null) return 0; const u = t - this.leanAt; return smooth(0, .13, u) * (1 - smooth(.42, .8, u)); }
  teamFin(T, rec) { if (T.done) return; T.done = true; T.rec = rec; T.fT = this.t; if (T === this.myT) { const rk = 1 + [...this.cpu.map(c => c.tr.fin), ...this.teams.filter(q => q !== T && q.done).map(q => q.rec)].filter(x => x < rec).length; this.rank = rk; this.fin = rec; this.ui.clock(rec); this.ui.pads(false); this.ui.jump(null); this.snd.roarHit(rk === 1 ? 1 : .6); this.app.vib(80); if (rk === 1) { this.world.startWave(); this.app.confetti(T.legs[3]); } this.ui.msg(`<span class="num">${fmt(Math.round(rec * 100) / 100, 's')}</span><small>${this.cfg.recm ? this.vs(rec) : `${rk}着でフィニッシュ`}</small>`); this.snd.say(['fin', this.teams.length < 2 && this.cpu.length ? 'p' + rk : [], timeVoice(rec)], { cut: true }); } }
  cpuTeam(T, t, g) {
    const p = this.bp(T, g), te = T.tr.te; let k = 0; while (k < 3 && g > te[k + 1]) k++; T.p = p; for (const r of T.R) {
      const s = r.S, i = r.k; s.t = t; r.has = k % 2 === i; if (g < 0) { if (i === 0) { const q = smooth(this.tMarks - .35, this.tMarks + .75, t); s.d = -1.9 * (1 - q); s.m = t < this.tMarks - .35 ? M.STAND : t < this.tSet ? M.MARKS : M.SET; } else { s.d = WAITP(1); s.m = M.STAND; } s.v = 0; r.has = i === 0; continue; }
      const v = p <= 0 ? 0 : (this.bp(T, g + .05) - this.bp(T, g - .05)) / .1; const run = (d, vv, m = M.RUN) => { s.ph = (s.ph + raceCadence(vv) * .5 * this.dt) % 1; s.d = d; s.v = vv; s.m = m; };
      if (r.has) { const since = k ? g - te[k] : 9; run(p + (k ? 1 - smooth(0, 1.5, since) : 0), v, p > LEN ? M.END : M.RUN); s.dr = k ? 0 : Math.max(0, 1 - p / 27); if (p > LEN + 12) { s.m = M.TIRED; s.v = 0; } if (k < 3 && te[k + 1] - g < .3) { s.m = M.GIVE; s.t = .3 - (te[k + 1] - g); } }
      else { const nx = k + 1; if (nx > 3) { const a = g - te[k]; run(100 * k - 4 + 9 * 1.6 * (1 - Math.exp(-a / 1.6)), Math.max(.2, 9 * Math.exp(-a / 1.6)), M.END); if (a > 4) { s.m = M.TIRED; s.v = 0; } continue; } const since = k ? g - te[k] : 9; if (since < 4.5) { run(100 * k - 4 + 9 * 1.6 * (1 - Math.exp(-since / 1.6)), Math.max(.2, 9 * Math.exp(-since / 1.6)), M.END); continue; } const u = 1 - (te[nx] - g) / 2.6; if (u <= 0) { s.d = WAITP(nx); s.v = 0; s.m = te[nx] - g < 6 ? M.WAIT : M.STAND; } else { const L = 100 * nx - 3 - WAITP(nx); run(WAITP(nx) + L * Math.pow(u, 1.8), L * 1.8 / 2.6 * Math.pow(u, .8), u > .72 ? M.RECV : M.RUN); s.dr = .5 * (1 - u); s.t = (u - .72) * 2.6; } }
    }
  }
  guides(g) {
    const T = this.myT, U = this.ui; if (!T || T.done || this.rep) { U.ring(0, 0); U.ring(1, 0); U.notes(null); return; } let ex = null; const c = this.carrier(T), n = this.nextOf(T), me = this.net.id, mc = c.info.owner === me, mn = n && n.info.owner === me; let act = null;
    if (g > -99 && T.c === 0 && !T.go) act = mc ? c : null; else if (mc) act = c; else if (mn && (n.st === 'wait' || n.st === 'go')) act = n; this.act = act; this.view = act && this.t > this.tMarks - .05 ? 'pov' : 'tv'; if (!T.go || !act) { U.ring(0, 0); U.ring(1, 0); U.notes(null); this.v = act ? 0 : 4; this.zone = 0; if (T.go && !act) { U.pads(false); U.jump(null); U.speed(c.S.v, 0); const my = T.legs.find(r => r.k > T.c && r.info.owner === me); U.hint(my ? `あなたは${my.k + 1}走。出番まで ${Math.max(0, WAITP(my.k) - c.S.d).toFixed(0)}m（タップで手拍子）` : '仲間を手拍子で応援しよう（タップ）'); } return; }
    U.pads(true); const E = this.eng(act); this.v = act.S.v; this.zone = E.on ? E.zone : 0; U.speed(act.S.v, E.on ? E.p : 0);
    if (act === n) { const gap = n.S.d - c.S.d; if (n.st === 'wait') { U.ring(0, 0); U.ring(1, 0); U.hint(gap < MARK + 1.2 ? 'いま！' : '仲間が黄色いマークに来たら、タップ'); U.jump('ダッシュ', gap < MARK + 1.2); U.notes([{ id: 0, s: 2, x: 'ダッシュ', t: (gap - MARK) / Math.max(2, c.S.v) }]); return; } U.jump(null); U.hint(gap < 4.2 ? '手をのばして待つ' : ''); }
    else if (n) { const left = WAITP(n.k) - c.S.d, gap = n.S.d - c.S.d; if (n.st === 'go') { ex = { id: 1, s: 2, x: 'バトン', t: (gap - 1.4) / Math.max(.5, c.S.v - n.S.v) }; U.jump('バトン', gap < 2.2); U.hint(gap < 9 ? `あと ${Math.max(0, gap).toFixed(1)}m` : ''); } else if (mn) { ex = { id: 0, s: 2, x: 'ゴー！', t: (left - MARK) / Math.max(2, c.S.v) }; U.jump(left < 46 ? 'ゴー！' : null, left < MARK + 1.4 && left > MARK - 2.5); U.hint(left < 46 ? '黄色いマークで「ゴー！」' : ''); } else { U.jump(null); U.hint(left < 40 ? '仲間が前で待っています' : ''); } }
    else { const l = LEN - c.S.d; if (l < 14 && this.leanAt == null) ex = { id: 2, s: 2, x: '胸を出す', t: l / Math.max(3, c.S.v) - .20 }; U.hint(''); if (l < 14 && this.leanAt == null) U.jump('胸を出す', l < 2.4); else U.jump(null); }
    if (E.on && !(act === n && false)) { const per = 2 / E.cad, n0 = Math.ceil(E.ph * 2), f = s => { let k = n0; if ((k & 1) !== s) k++; if (k <= E.credited) k += 2; return E.timeTo(k) / per; }; U.ring(0, f(0)); U.ring(1, f(1)); this.runNotes(E, ex); }
  }
  prog() { return [...this.teams.map(T => ({ T, d: T.done ? LEN + 50 - T.rec : this.carrier(T).S.d })), ...this.cpu.map(T => ({ T, d: T.p >= LEN ? LEN + 50 - T.tr.fin : T.p || 0 }))].sort((a, b) => b.d - a.d); }
  bars(g) { if (g < -.5 || this.rep) return; const o = this.prog(), L = o[0]?.T; if (L && (L.cpu ? L.p || 0 : this.carrier(L).S.d) > 245 && o.length > 1) this.once('c3', () => this.snd.say(['lead', L === this.myT ? 'team' : this.cfg.recm ? L.id : L.cpu ? 'g' + TEAMS.indexOf(L.name) : 'l' + L.lane])); this.br ||= [...this.teams, ...this.cpu].map(T => ({ T, info: { col: T.col }, me: T === this.myT, S: { d: 0 } })); for (const b of this.br) b.S.d = Math.min(LEN, b.T.cpu ? b.T.p || 0 : this.carrier(b.T).S.d); this.ui.bar(this.br, LEN); this.liveBoard('r', o.map((x, i) => ({ n: i + 1, name: x.T.name, col: x.T.col, me: x.T === this.myT }))); if (this.act && this.view === 'pov') for (const r of this.racers) if (r !== this.act && r.S.v > 2) { const h = Math.floor(r.S.ph * 2); if (h !== r.hs) { r.hs = h; const d = r.ath.group.position.distanceTo(this.act.ath.group.position); if (d < 5) this.snd.step(h, r.S.v, false, 0, 1.3 - d * .22); } } }
  boardRows() { return this.prog().map(x => ({ name: x.T.name, col: x.T.col, v: x.T.cpu ? (x.T.p >= LEN ? x.T.tr.fin.toFixed(2) : '') : x.T.done ? x.T.rec.toFixed(2) : '' })); }
  stats() { const T = this.myT, a = []; if (this.passes) a.push(['ナイスバトン', `${this.passes.filter(q => q === 3).length}/3`]); const E = T?.legs.filter(r => r.info.owner === this.net.id && r.eng).map(r => r.eng) || []; if (E.length) { a.push(['最高速度', Math.max(...E.map(e => e.maxV)).toFixed(1) + 'm/s']); a.push(['PERFECT', E.reduce((s, e) => s + e.log[3], 0)]); } return a; }
  // ── 集計 ──
  onResult(o) { (this.trec ||= new Map()).set(o.x.T, o.rec); this.checkDone(); }
  checkDone(force) { if (this.finalSent || !(this.net.isHost || this.app.R.solo)) return; if (!force && (!this.trec || this.teams.some(T => !this.trec.has(T.i)))) return; this.finalSent = true; const f = () => { if (!this.gone) this.app.finalize(this, this.rows()); }; setTimeout(f, this.endDelay); }
  rows() { const R = [...this.teams.map(T => ({ id: T.id, ids: T.m.map(m => m.id), name: T.name, col: T.col, lane: T.lane, raw: this.trec?.get(T.i) ?? null, note: '途中棄権' })), ...this.cpu.map(T => ({ id: T.id, name: T.name, col: T.col, lane: T.lane, raw: T.tr.fin, cpu: true }))].sort((a, b) => (a.raw == null) - (b.raw == null) || a.raw - b.raw); R.forEach((r, i) => { r.rank = i + 1; r.rec = r.raw == null ? null : Math.round(r.raw * 100) / 100; }); return R; }
  submit(rec, x) { if (rec == null && this.myT && !this.app.R.solo) { this.mineRec = null; this.ui.toast('リレーは仲間といっしょに最後まで走ろう'); this.mineRec = undefined; } }
  closing(rows) { this.fr = rows; }
  ending() { const T = this.myT; if (this.onair || T?.done && this.t - T.fT < 2.8) return; this.ui.clean(); this.repLen = LEN; this.startShow(() => this.finishUp()); }
  async finishUp() { this.app.showResult(this, this.fr); const ok = this.fr.filter(r => r.rec != null); if (!ok.length) return; const all = this.racers; this.racers = [...this.teams.map(T => T.legs[3]), ...this.cpu.map(T => T.R[1])]; const recs = ok.map(r => ({ t: this.tGun + r.raw, name: r.name, me: !!r.ids?.includes(this.net.id) })); const cv = await photoFinish(this.app, this, { t0: this.tGun + ok[0].raw - .06, t1: 1e9, place: (r, s) => this.place(r, s), line: { x: laneX(4.5), z: FINISH_Z }, recs }).catch(() => null); this.racers = all; if (cv && !this.gone && this.ui.name === 'result') this.ui.photo(cv, `写真判定　1着 ${ok[0].name} ${ok[0].rec.toFixed(2)}`); }
  // ── カメラ ──
  camera(dt) {
    const t = this.t; 
    const T = this.myT || this.teams[0], c = this.carrier(T); if (t < this.tMarks || t < -50) { const u = clamp(t / this.tMarks, 0, 1); relay(4, 6 - u * 2, OUT); this.look(V(OUT.x + 4 - u * 2.4, 1.5, OUT.z + 5 - u), V(-41.2, 1.1, FINISH_Z + .5), 48); this.focus.set(-41, 0, FINISH_Z); this.blur = 0; this.yaw = 0; return; }
    const a = this.act; if (this.view === 'pov' && a?.ready) {
      relay(a.info.lane, a.S.d, OUT); const s = a.S; let yaw = OUT.yaw, pitch = -13 - 30 * Math.pow(s.dr, 1.4) * (a.k ? .45 : 1), look = 0; const E = this.eng(a); if (!E.on && a.k === 0) pitch = t < this.tSet ? -52 : -66; if (a.st === 'wait') { const q = c.ath.group.position, m = a.ath.group.position; let d = Math.atan2(q.x - m.x, q.z - m.z) - yaw; d -= Math.round(d / 6.28318) * 6.28318; look = d * 57.3; pitch = -7; } pitch -= s.lean * 26; if (T.done) { const u = t - T.fT; look = Math.sin(clamp(u - .8, 0, 2.2) / 2.2 * Math.PI) * 28; pitch = -6; }
      if (this.last !== a) { this.last = a; this.pov.reset(); this.pov.lookYaw = look; this.app.post.u.uFlash.value = this.hop === this.t || this.t - (this.hop ?? -9) < .1 ? .35 : 0; }
      this.pov.update(dt, a.ath, { yaw, pitch, v: s.v, ph: s.ph, look, roll: -(a.roll || 0) * .9, back: E.on || a.k ? .13 : .16, up: E.on || a.k ? .035 : .05, fovAdd: this.zone * 6 + (a.st === 'wait' ? -14 : 0), quick: 6 }); this.focus.copy(a.ath.group.position); this.focus.x += Math.sin(yaw) * 4; this.focus.z += Math.cos(yaw) * 4; this.yaw = yaw; this.blur = s.v / 12; return;
    }
    this.last = null; this.blur = .15; const r = T.done ? T.legs[3] : c; if (!r.ready) return; relay(r.info.lane, r.S.d, OUT); const n = OUT.yaw + Math.PI / 2, p = r.ath.group.position; this.look(V(p.x + Math.sin(n) * 4.6 + Math.sin(OUT.yaw) * 4.2, 1.9, p.z + Math.cos(n) * 4.6 + Math.cos(OUT.yaw) * 4.2), V(p.x, 1.05, p.z), 50, 1 - Math.exp(-dt * 9)); this.focus.copy(p); this.yaw = 0;
  }
}
