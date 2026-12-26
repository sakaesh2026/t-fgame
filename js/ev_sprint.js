// ev_sprint.js  100m走・110mハードル
import { Event, V, M, smooth, clamp } from './event.js';
import { Runner, Hurdler, PLAN, HX, ZONE, cpuTrace, cpuAt } from './engine.js';
import { placeStraight } from './racer.js';
import { photoFinish } from './photo.js';
import { FINISH_Z, laneX } from './track.js';
import { rng } from './rng.js';
import { timeVoice } from './voice.js';
import { fmt } from './ui.js';
import { warp, splitTrace } from './records.js';

export class Sprint extends Event {
  constructor(app, cfg) {
    super(app, cfg); this.H = cfg.ev === '110h'; this.len = this.H ? 110 : 100; const r = rng(cfg.seed); this.tMarks = 4.4; this.tSet = this.tMarks + 2.9; this.tGun = this.tSet + 1.55 + r() * 1.05; this.wind = cfg.wind;
    this.eng = this.H ? new Hurdler({ easy: app.opt.easy, wind: this.wind, lag: app.lag }) : new Runner('run', { easy: app.opt.easy, wind: this.wind, lag: app.lag }); this.tip = (app.opt.runs | 0) < 4; this.holdOK = false; this.leanAt = null; this.endDelay = app.R.solo ? 2600 : 900;
  }
  async load() {
    const lanes = this.cfg.entries.map(e => e.lane); this.world.setBlocks(String(this.len), lanes); this.world.setHurdles(this.H, lanes);
    for (const e of this.cfg.entries) if (e.cpu) e.tr = e.rec?.t10 ? splitTrace(e.rec.t10, e.rec.r) : cpuTrace(this.H ? 'hurdle' : 'run', e.seed, e.lv, { wind: this.wind, len: this.len }); for (const e of this.cfg.entries) if (e.rec && !e.rec.t10) warp(e.tr, e.rec.v);
    await super.load(); for (const r of this.racers) r.S.d = -1.9;
  }
  place(r, s) { placeStraight(r, this.len, s); }
  cpuRec(e) { return e.tr.fin.t; }
  begin() { this.ui.hud(true, { solo: this.app.R.solo, wind: this.wind, jump: this.H ? 'ジャンプ' : null, hint: '' }); this.ui.clock(0); }
  // ── 入力 ──
  input(e) {
    const off = clamp((e.t - this.app.frameT) / 1000, -.05, .05), t = this.t + off, U = this.ui, E = this.eng; if (e.k === 'down') U.padDown(e.side, true); if (e.k === 'up') U.padDown(e.side, false); if (this.view !== 'pov' || !this.my) return; const held = this.app.input.held;
    if (!E.on && !this.fin) { // スタート前
      if (t >= this.tMarks && t < this.tGun && held[0] && held[1]) this.holdOK = true;
      if (e.k === 'up' && this.holdOK && t > this.tSet + .25 && t < this.tGun + .1 && this.startAt == null) { this.foul(t); return; }
      if (e.k === 'up' && t < this.tGun) this.holdOK = held[0] && held[1];
      if (t >= this.tGun + .1 && this.startAt == null && ((e.k === 'up' && this.holdOK) || e.k === 'down')) { this.react = t - this.tGun; this.startAt = t; } return;
    }
    if (e.k === 'jump' && this.H && !this.fin && E.d < 105) { const j = E.jump(off); if (j) { U.judge(j.j, 2, j.j === 3 ? 'PERFECT' : j.j === 2 ? 'GOOD' : j.err < 0 ? 'はやい' : 'おそい'); this.snd.tap(j.j); this.snd.whoosh(.35, .3); } return; }
    if (e.k === 'jump' && !this.fin && this.len - E.d < 9 && this.leanAt == null) { this.leanAt = this.t; this.snd.whoosh(.5, .25); return; }
    if (e.k === 'down' && !this.fin) { E.hold = true; const j = E.tap(e.side, off); if (j) { U.judge(j.j, e.side, null, j.err); if (j.j) this.snd.tap(j.j); if (E.streak === ZONE) { this.snd.zoneIn(); U.flash('ゾーン突入！', 800); } } } if (e.k === 'up') E.hold = held[0] || held[1];
  }
  foul(t) { this.startAt = this.tGun + .85; this.react = .85; this.fs = true; this.snd.buzz(); this.snd.say('false', { cut: true }); this.ui.flash('フライング！<small>スタートが 0.85秒 おくれます</small>', 1500); }
  // ── 進行 ──
  update(dt) {
    const t = this.t, U = this.ui, S = this.snd, my = this.my, E = this.eng; if (t < -50) { this.view = 'tv'; return; } this.once('begin', () => this.begin()); const g = t - this.tGun;
    if (t < this.tMarks) { this.crowd = .42; this.once('title', () => { U.msg(`${this.H ? '110mハードル' : '100m走'}<small>${this.recLine ? this.recLine : this.H ? '左・右・左・ジャンプ。帯が線に来たら跳ぶ' : '足あとが線に、黄色い輪がボタンに重なった瞬間にタップ'}</small>`); S.say(this.H ? 'f110' : 'f100', { cut: true }); this.warmVoice(['mid', 'close', 'false']); }); }
    else if (t < this.tSet) { this.view = my ? 'pov' : 'tv'; this.crowd = .16; this.once('marks', () => { U.msg('位置について<small>両手を画面に置いて、待つ</small>'); S.say('marks', { cut: true }); }); U.padHold(!this.app.input.held[0], !this.app.input.held[1]); }
    else if (g < 0) { this.crowd = .04; this.once('set', () => { U.msg('よーい<small>鳴ったら、離す！</small>'); S.say('set', { cut: true }); U.padHold(false, false); this.hb = 0; }); this.hb -= dt; if (this.hb < 0) { this.hb = .82; S.heart(.55); } }
    else {
      this.once('gun', () => { S.gun(); S.roarHit(.75); this.world.flash.value = 1; U.flash('<span class="num">BANG!</span>', 420); this.app.vib(40); this.pov.hit(.35); }); this.world.flash.value = Math.max(.12, this.world.flash.value - dt * .5);
      if (my && !E.on && !this.fin) { if (this.startAt == null && g > .95) { this.startAt = t; this.react = .95; } if (this.startAt != null && t >= this.startAt) { E.start(); this.pov.hit(.5); S.breath(true, .9); if (!this.fs) U.flash(`<span class="num">${this.react.toFixed(3)}</span><small>${this.react < .16 ? '最高の反応！' : this.react < .25 ? 'いい反応' : '反応時間'}</small>`, 850); } }
      if (g > .8) this.once('go', () => S.say(my && !this.fs && this.react < .165 ? 'fast' : 'go')); if (!this.fin) U.clock(Math.max(0, g)); this.crowd = clamp(.5 + this.lead() / this.len * .5, .5, 1);
    }
    if (my) this.mine(dt, t, g); this.cpus(t, g); this.bars(t, g);
    if (this.finalRows) this.ending(dt);
  }
  lead() { let m = 0; for (const r of this.racers) m = Math.max(m, r.S.d); return m; }
  mine(dt, t, g) {
    const E = this.eng, s = this.my.S, U = this.ui;
    if (!E.on) { const k = smooth(this.tMarks - .35, this.tMarks + .75, t); s.d = -1.9 * (1 - k); s.m = t < this.tMarks - .35 ? M.STAND : t < this.tSet ? M.MARKS : M.SET; s.v = 0; s.t = t; s.ph = .06; s.dr = 1; this.v = 0; return; }
    const n = Math.max(1, Math.ceil(dt / .0084)), h = dt / n; for (let i = 0; i < n; i++) {
      const st = E.update(h); if (st) { this.snd.step(st & 1, E.v); this.pov.step(E.v); if (st % 4 === 0) this.snd.breath((st >> 2) & 1, Math.min(1, E.v / 11)); }
      if (this.H && E.evt) { const v = E.evt; if (v.type === 'crash' || v.type === 'clip') { this.hurdleHit(v); } }
      const pos = E.d + this.leanOff(t - dt + h * (i + 1)); if (!this.fin && pos >= this.len) { const at = t - dt + h * (i + 1) - (pos - this.len) / E.v; this.finish(at - this.tGun); }
    }
    if (E.missedJump) { E.missedJump = false; U.judge(0, 2, 'ジャンプ！'); }
    const air = this.H && E.air; s.m = air ? M.HURDLE : this.fin ? M.END : M.RUN; s.d = E.d; s.v = E.v; s.ph = this.H ? (E.coast ? s.ph + E.cad * .5 * dt : E.gait || 0) % 1 : E.ph % 1; s.dr = E.drive; s.fat = E.fat; s.u = air ? E.air.u : 0; s.w = air ? 3.45 / E.v : 0; s.lean = this.leanVis(t); this.v = E.v; this.zone = this.fin ? 0 : E.zone;
    if (this.leanAt != null && t - this.leanAt > .34 && !this.fin) E.v *= Math.exp(-dt * 1.5);
    if (this.fin && t - this.finT > 2.7 && E.v < 2.9) { this.view = 'tv'; const best = this.rank === 1; s.m = best ? M.WIN : M.TIRED; s.t = t; if (E.v > .1) { E.coastTo = 0; E.coastTau = .4; } }
    this.guides(t); U.speed(E.v, this.fin ? 0 : E.p);
  }
  leanVis(t) { if (this.leanAt == null) return 0; const u = t - this.leanAt; return smooth(0, .13, u) * (1 - smooth(.42, .8, u)); } leanOff(t) { return .27 * this.leanVis(t); }
  hurdleHit(v) { const w = v.type === 'crash'; if (w) { this.snd.crash(); this.world.knock(this.my.info.lane, v.h); this.net.send({ t: 'e', k: 'hit', i: this.net.id, h: v.h }); this.pov.hit(1); this.app.vib(120); this.ui.flash('ガシャン！', 600); } else { this.snd.clip(); this.pov.hit(.35); this.app.vib(30); } }
  msg(o) { if (o.k === 'hit') { const r = this.byId.get(o.i); if (r) { this.world.knock(r.info.lane, o.h); this.snd.clip(); } } if (o.k === 'fin') this.others(o); }
  others(o) { (this.fins ||= new Map()).set(o.i, o.rec); }
  guides(t) { // 足あとのリング
    const E = this.eng, U = this.ui; if (this.fin || !E.on) { U.ring(0, 0); U.ring(1, 0); U.jump(null); U.notes(null); return; } if (this.tip) U.hint(E.d < 32 ? (this.H ? '足あと → タップ　黄色い帯 → ジャンプ' : '足あとが線に、輪がボタンに重なったらタップ') : ''); const lean = this.len - E.d < 14 && this.leanAt == null ? { id: 2, s: 2, x: '胸を出す', t: (this.len - E.d) / Math.max(3, E.v) - .20 } : null;
    if (this.H) { const nj = E.timeToJump(); if (nj && E.d < 105) U.jump('ジャンプ', nj.t < .30 && nj.t > -.1); else if (this.len - E.d < 14) U.jump('胸を出す', this.len - E.d < 2.6); let L = 9, R = 9; const v = Math.max(1.5, E.v), N = []; for (let k = Math.max(0, E.i - 1); k < E.i + 7 && k < PLAN.length; k++) { const c = PLAN[k], t = (c.x - E.d) / v; if (c.jump >= 0) { if (E.jumped < c.jump && E.d < 105) N.push({ id: c.jump, s: 2, x: 'ジャンプ', t }); } else if ((E.doneTo ?? -1) < k) N.push({ id: k, s: c.side, t }); } if (lean) N.push(lean); U.notes(N); for (let k = E.i; k < E.i + 4 && k < PLAN.length; k++) { const c = PLAN[k]; if (c.jump >= 0) break; const q = (c.x - E.d) / v; if (c.side) R = Math.min(R, q); else L = Math.min(L, q); } U.ring(0, L < 9 ? L / .42 : 0); U.ring(1, R < 9 ? R / .42 : 0); return; }
    const per = 2 / E.cad, n0 = Math.ceil(E.ph * 2); const f = s => { let n = n0; if ((n & 1) !== s) n++; if (n <= E.credited) n += 2; return E.timeTo(n) / per; }; U.ring(0, f(0)); U.ring(1, f(1)); const left = this.len - E.d; if (left < 14 && this.leanAt == null) U.jump('胸を出す', left < 2.6); else U.jump(null); this.runNotes(E, lean);
  }
  finish(rec) {
    this.fin = rec; this.finT = this.t; const fins = [...(this.fins?.values() || []), ...this.cfg.entries.filter(e => e.cpu).map(e => e.tr.fin.t)]; this.rank = 1 + fins.filter(x => x < rec).length; this.near = fins.some(x => Math.abs(x - rec) < .045); const E = this.eng; E.ease(2.4, 1.25); const u = this.ui; u.clock(rec); u.pads(false); u.jump(null); u.hint(''); this.snd.roarHit(this.rank === 1 ? 1 : .6); this.app.vib(60); this.pov.hit(.4); if (this.rank === 1) { this.world.startWave(); this.app.confetti(this.my); }
    u.msg(`<span class="num">${fmt(Math.round(rec * 100) / 100, 's')}</span><small>${this.cfg.recm ? this.vs(rec) : this.app.R.solo || !this.multi ? `${this.rank}着でフィニッシュ` : 'フィニッシュ！'}</small>`); this.net.send({ t: 'e', k: 'fin', i: this.net.id, rec }); this.submit(rec, { react: this.react, max: E.maxV, log: E.log, lean: this.leanAt != null, hits: this.H ? E.res.filter(x => x === 0).length : undefined });
  }
  get multi() { return this.humans().length > 1; }
  cpus(t, g) { for (const r of this.racers) if (r.cpu) { const s = r.S, k = smooth(this.tMarks - .35, this.tMarks + .75, t); s.t = t; if (g < 0) { s.d = -1.9 * (1 - k); s.m = t < this.tMarks - .35 ? M.STAND : t < this.tSet ? M.MARKS : M.SET; s.v = 0; continue; } cpuAt(r.info.tr, g, s); if (s.wait) { s.m = M.SET; continue; } if (s.ph >= 10) { s.u = s.ph - 10; s.m = M.HURDLE; } else { s.m = s.d > this.len ? M.END : M.RUN; s.u = 0; s.lean = smooth(this.len - 1.1, this.len - .1, s.d) * (1 - smooth(this.len + 2, this.len + 5, s.d)) * .55; } for (const f of r.info.tr.falls) if (g > f.t && !f.done) { f.done = true; this.world.knock(r.info.lane, f.h); if (this.my && Math.abs(r.S.d - this.my.S.d) < 14) this.snd.clip(); } } }
  bars(t, g) {
    if (g < -.5 || this.rep) return; this.ui.bar(this.racers, this.len); const o = [...this.racers].sort((a, b) => b.S.d - a.S.d); this.liveBoard('r', o.slice(0, 8).map((r, i) => ({ n: i + 1, name: r.info.name, col: r.info.col, me: r.me })));
    // ライバルの足音
    if (this.my && this.view === 'pov') for (const r of this.racers) if (!r.me && r.S.v > 2) { const h = Math.floor(r.S.ph * 2); if (h !== r.hs) { r.hs = h; const dx = laneX(r.info.lane) - laneX(this.my.info.lane), dz = r.S.d - this.my.S.d, d = Math.hypot(dx, dz); if (d < 5) this.snd.step(h, r.S.v, false, clamp(-dx / 3, -1, 1), 1.4 - d * .22); } }
    const l = o[0]; if (l.S.d > this.len * .5) this.once('call', () => this.snd.say(this.leadVoice(l, 'mid'))); this.passCall(l, this.len); if (this.fin) this.once('call2', () => setTimeout(() => !this.gone && this.snd.say(['fin', this.near ? 'close' : [], this.racers.length > 1 && !this.multi ? 'p' + this.rank : [], timeVoice(this.fin)], { cut: true }), 250));
    if (this.fin && this.view === 'tv' && !this.finalRows) this.ui.msg(`<span class="num">${this.fin.toFixed(2)}</span><small>${this.cfg.recm ? this.vs(this.fin) : 'みんなのフィニッシュを待っています'}</small>`, false);
  }
  stats() { const L = this.eng.log, a = [['反応時間', this.react != null ? this.react.toFixed(3) : '―'], ['最高速度', this.eng.maxV.toFixed(1) + 'm/s'], ['PERFECT', L[3]]]; if (this.H) a.push(['倒した台数', this.eng.res.filter(x => x === 0).length]); return a; }
  // ── カメラ ──
  camera(dt) {
    const t = this.t, my = this.my, z0 = FINISH_Z - this.len;  if (this.rep) return;
    if (this.view === 'pov' && my) {
      const E = this.eng, s = my.S; let pitch = -10; const dr = s.dr; if (!E.on) pitch = t < this.tMarks + .2 ? -8 : t < this.tSet ? -52 : -66; else pitch = this.H ? -13 - 26 * dr * dr : -13 - 32 * Math.pow(dr, 1.4); if (this.H && E.air) pitch = -13 - 7 * Math.sin(E.air.u * 3.14); pitch -= s.lean * 26; let look = 0; if (this.fin) { const u = this.t - this.finT; look = Math.sin(clamp(u - .8, 0, 2.2) / 2.2 * Math.PI) * 28; pitch = -6; }
      this.pov.update(dt, my.ath, { yaw: 0, pitch, v: s.v, ph: s.ph, look, back: E.on ? .13 : .16, up: E.on ? .035 : .05, fovAdd: this.zone * 7, quick: E.on ? 5 : 4, bob: 1 }); this.focus.copy(my.ath.group.position); this.focus.z += 4; this.blur = s.v / 12; return;
    }
    this.blur = 0; if (t < this.tMarks) { // 選手紹介：レーンを横切る移動カメラ
      const u = clamp(t / this.tMarks, 0, 1), k = u * u * (3 - 2 * u), x = laneX(1) + 1.5 + (laneX(8) - laneX(1) - 2.2) * k; this.look(V(x + 1.3, 1.42 - .25 * k, z0 + 2.4 + 1.0 * k), V(x - .9, 1.22, z0 - 2.2), 46); this.focus.set(x, 0, z0); return;
    }
    const L = this.racers.filter(r => r.S.d < this.len + 6).sort((a, b) => b.S.d - a.S.d)[0]; const z = L ? z0 + Math.min(L.S.d, this.len) : FINISH_Z; this.look(V(-52.5, 3.1, FINISH_Z + 9), V(-41, .9, Math.max(z - 1, FINISH_Z - 26)), 34, 1 - Math.exp(-dt * 4)); this.focus.set(-41, 0, z);
  }
  // ── 全員フィニッシュ後：リプレイ → 写真判定 → 結果 ──
  closing(rows) { this.fr = rows; }
  ending() { if (this.onair || this.fin && this.t - this.finT < 2.6) return; this.ui.clean(); this.startShow(() => this.finishUp()); }
  async finishUp() {
    this.view = 'tv'; this.app.showResult(this, this.fr); const ok = this.fr.filter(r => r.rec != null); if (!ok.length || !this.my?.hist.length) return; const line = { x: laneX(4.5), z: FINISH_Z };
    const recs = ok.map(r => ({ t: this.tGun + r.raw, name: r.name, me: r.id === this.net.id })); const cv = await photoFinish(this.app, this, { t0: this.tGun + ok[0].raw - .06, t1: 1e9, place: (r, s) => this.place(r, s), line, recs }).catch(e => (console.warn(e), null)); if (cv && !this.gone && this.ui.name === 'result') { this.app.lastPhoto = cv; this.ui.photo(cv, `写真判定　1着 ${ok[0].name} ${ok[0].rec.toFixed(2)}　風 ${this.wind >= 0 ? '+' : '−'}${Math.abs(this.wind).toFixed(1)}m/s`); }
  }
}
