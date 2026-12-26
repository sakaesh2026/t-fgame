// ev_walk.js  400m競歩：指が足。6人の審判と、最後の100mの主任審判が見ている
import { RoundRace, V, M, smooth, clamp } from './race.js';
import { Walker, walkTrace, walkAt } from './walker.js';
import { placeRelay } from './racer.js';
import { Judge, zoneMesh, MARK, FAULT } from './judge.js';
import { lapLen, norm, open, relay, FINISH_Z } from './track.js';
import { rng } from './rng.js';
import { timeVoice } from './voice.js';
import { fmt } from './ui.js';
const LEN = 400, OUT = {}, SEE = 24;
/** 審判の場所：s=1レーンの長さで何mの所か o=内側の線からの横（マイナス＝内側の芝生） */
const PLACES = [{ s: 92, o: -1.9 }, { s: 146, o: -1.9 }, { s: 198, o: 10.6 }, { s: 246, o: -1.9 }, { s: 292, o: -1.9 }, { s: 334, o: 10.6 }, { s: 386, o: -1.9, chief: true }];
const DEMO = { T: .62, ov: .16 };

export class Walk extends RoundRace {
  constructor(app, cfg) {
    super(app, cfg); this.len = LEN; const r = rng(cfg.seed); this.tMarks = 7.2; this.tGun = this.tMarks + 2.5 + r() * 1.0; this.wind = null; this.limit = 215000; this.eng = new Walker({ easy: app.opt.easy }); this.endDelay = app.R.solo ? 2600 : 1200;
    this.J = PLACES.map(p => ({ ...p, loc: 0, knee: 0, y: {}, red: false })); this.cards = new Map(cfg.entries.map(e => [e.id, []])); this.tip = -99;
  }
  async load() {
    this.world.setBlocks(null); for (const e of this.cfg.entries) if (e.cpu) this.plan(e); this.zone3 = zoneMesh(PLACES.map(p => p.chief ? [300, 400] : [p.s - SEE, p.s])); this.scene.add(this.zone3); this.off.push(() => { this.zone3.removeFromParent(); this.zone3.geometry.dispose(); this.zone3.material.dispose(); });
    this.figs = PLACES.map((p, i) => { open(p.s, p.o, OUT); const yaw = OUT.yaw + (p.o < 0 ? -Math.PI * .5 - .55 : Math.PI * .5 + .55); return new Judge(this.scene, OUT.x, OUT.z, yaw, i); }); this.off.push(() => this.figs.forEach(f => f.dispose())); await Promise.all([super.load(), ...this.figs.map(f => f.load())]);
  }
  /** CPU の歩きと、審判に出される注意・カードを決める（種番号が同じなら全員の画面で同じ） */
  plan(e) {
    const tr = e.tr = walkTrace(e.seed, e.lv, { lap: e.rec?.v }), r = tr.r, q0 = lapLen(e.lane) - LEN; e.cd = []; let reds = 0; PLACES.forEach((p, j) => { if (p.chief || reds > 2) return; const x = r(), ty = r() < .62 ? 'loc' : 'knee'; if (x > tr.risk * 1.5) return; let lo = 0, hi = tr.fin.t; for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; walkAt(tr, m, OUT); norm(e.lane, q0 + OUT.d) < p.s - 7 ? lo = m : hi = m; } const red = x < tr.risk * .62; if (red) reds++; e.cd.push({ t: lo, j, type: ty, red }); if (reds === 3) e.dq = lo + 1.6; });
  }
  place(r, s) { placeRelay(r, r.info.lane, s); }
  cpuRec(e) { return e.dq ? null : e.tr.fin.t; }
  cpuNote(e) { return e.dq ? '失格' : null; }
  sOf(r) { return norm(r.info.lane, lapLen(r.info.lane) - LEN + r.S.d); }
  begin() { const U = this.ui; U.hud(true, { solo: this.app.R.solo, hint: '', cls: 'walk demo' }); U.clock(0); U.form(null); U.pads(true); }
  // ── 入力：指を置く＝足を着く、はなす＝足を上げる ──
  input(e) {
    if (e.k === 'jump') return; const off = clamp((e.t - this.app.frameT) / 1000, -.05, .05), t = this.t + off, U = this.ui, E = this.eng, dn = e.k === 'down'; if (t < this.tMarks - .3) return; U.padDown(e.side, dn); if (this.view !== 'pov' || !this.my || this.fin || this.dq) return;
    if (!dn && !E.on && this.startAt == null && this.both && t > this.tMarks + .8 && t < this.tGun + .08) { this.startAt = this.tGun + .9; this.snd.buzz(); U.flash('フライング！<small>スタートが 0.9秒 おくれます</small>', 1500); }
    dn ? E.press(e.side, off) : E.release(e.side, off); this.both = E.f[0].on && E.f[1].on;
  }
  // ── 進行 ──
  update(dt) {
    const t = this.t, U = this.ui, S = this.snd, my = this.my, E = this.eng, g = t - this.tGun; if (t < -50) { this.view = 'tv'; return; } this.once('begin', () => this.begin());
    if (t < this.tMarks) { this.crowd = .4; this.view = 'tv'; this.once('title', () => { U.flash(`400m競歩<small>${this.recLine || '指が、足になる'}</small>`, this.cfg.recm ? 2400 : 1500); S.say('fwalk', { cut: true }); this.warmVoice(['half', 'lead', 'judge', 'red1', 'red2', 'dq']); }); this.demo(t); }
    else if (g < 0) { this.view = my ? 'pov' : 'tv'; this.crowd = .12; this.once('marks', () => { document.querySelector('#hud').classList.remove('demo'); U.foot(0, 0); U.foot(1, 0); U.padDown(0, false); U.padDown(1, false); U.hint(''); U.msg('位置について<small>両手の指を画面に置いて、待つ</small>'); S.say('marks', { cut: true }); this.hb = .5; }); U.padHold(!E.f[0].on, !E.f[1].on); this.hb -= dt; if (this.hb < 0) { this.hb = .8; S.heart(.5); } }
    else {
      this.once('gun', () => { S.gun(); S.roarHit(.6); this.world.flash.value = 1; U.flash('<span class="num">BANG!</span>', 420); this.app.vib(40); this.pov.hit(.25); U.padHold(false, false); U.form(.03); U.cards([]); }); this.world.flash.value = Math.max(.12, this.world.flash.value - dt * .5);
      if (my && !E.on && !this.fin && !this.dq && t >= (this.startAt ?? this.tGun)) E.start(); if (g > .8) this.once('goCall', () => S.say('go')); if (!this.fin && !this.dq) U.clock(g); this.crowd = clamp(.46 + this.lead() / LEN * .5, .4, 1);
    }
    if (my) this.mine(dt, t, g); this.others(t, g); this.bars(t, g); this.keepFinish(t); const f = this.focus; for (const j of this.figs) j.update(dt, this.cam, my?.ready && !this.rep ? my.ath.group.position : f); if (this.finalRows) this.ending(dt);
  }
  lead() { let m = 0; for (const r of this.racers) m = Math.max(m, r.S.d); return Math.min(m, LEN); }
  /** スタート前：選手が歩いてくる足に合わせて、指の動きをお手本で見せる */
  demo(t) {
    const U = this.ui, T = DEMO.T, q = t / T, n = Math.floor(q), x = (q - n) * T, s = n & 1, stop = t > this.tMarks - .9; for (const r of this.racers) { const S = r.S, me = r === this.my, k = smooth(this.tMarks - .9, this.tMarks - .3, t); S.d = -.35 - Math.max(0, this.tMarks - .6 - t) * 1.45; S.v = 1.75 * (1 - k); S.m = stop ? M.STAND : M.WALK; S.dr = .5 + DEMO.ov / 2 / T; S.u = 0; S.x = 1 / T; S.t = t; S.ph = me ? (q * .5 + (0)) % 1 : (q * .5 + r.info.lane * .13) % 1; }
    if (stop) { this.once('d1', () => { U.foot(0, 0); U.foot(1, 0); U.padDown(0, false); U.padDown(1, false); U.hint(''); }); return; } if (t < .8) return; U.hint(t < 3.4 ? 'お手本：足が地面に着いている間、指を置く' : t < 5 ? '反対の指を置いてから、はなす（両方はなれると反則）' : '輪が満ちるまで、はなさない（早いと、ひざの反則）');
    const up = x < DEMO.ov, a = s, b = 1 - s; U.padDown(a, true); U.padDown(b, up); U.foot(a, Math.min(1, x / (T * .78)), ''); U.foot(b, up ? 1 : 0, up ? 'はなす' : x > T * .72 ? '置く' : '');
  }
  mine(dt, t, g) {
    const E = this.eng, s = this.my.S, U = this.ui; if (t < this.tMarks) return; if (!E.on) { s.m = M.STAND; s.d = -.35; s.v = 0; s.t = t; s.ph = 0; this.v = 0; return; }
    const n = Math.max(1, Math.ceil(dt / .0084)), h = dt / n; for (let i = 0; i < n; i++) { E.update(h); if (!this.fin && !this.dq && E.d >= LEN) this.finish(t - dt + h * (i + 1) - (E.d - LEN) / E.v - this.tGun); }
    for (const e of E.take()) this.event(e, t); const run = E.d;
    Object.assign(s, { d: E.d, v: E.v, ph: E.ph % 1, dr: E.st, u: E.bend, fat: E.fat * .6, x: E.coast ? Math.max(.8, E.v / 1.3) : Math.min(4.5, 1 / E.T), m: M.WALK, t, lean: 0, w: 0 }); this.v = E.v; const S1 = this.sOf(this.my); this.watch(S1, t);
    if (this.fin && t - this.endT > 2.6) { this.view = 'tv'; if (E.v < 1.5) { s.m = this.rank === 1 ? M.WIN : M.TIRED; E.coastTo = 0; } } if (this.dq && t - this.endT > .9 && E.v < .5) s.m = M.SAD; if (this.dq && t - this.endT > 3) this.view = 'tv';
    if (this.fin || this.dq) return; U.speed(E.v, clamp(E.p, 0, 1)); this.guides(E, run); const left = LEN - run; if (left < 101) this.once('last', () => { U.flash('ラスト100m！<small>主任審判が見ています</small>', 1500); this.snd.say('judge'); this.snd.roarHit(.5); });
  }
  guides(E, d) { // 指の合図：輪が満ちたら反対の足を「置く」、置いたら前の足を「はなす」
    const U = this.ui, a = E.f; for (let s = 0; s < 2; s++) { const k = E.fill(s), o = a[1 - s], me = a[s]; let lab = ''; if (me.on && o.on && E.last !== s && E.steps && k >= .8) lab = 'はなす'; else if (!me.on && o.on && E.last === 1 - s && E.fill(1 - s) > .82) lab = '置く'; else if (!E.steps && me.on && o.on && s === 0) lab = 'はなす'; else if (!E.steps && !me.on && o.on) lab = '置く'; U.foot(s, me.on ? k : 0, d < 130 || this.app.opt.easy || this.t - this.tip < 6 ? lab : ''); }
  }
  /** 1歩ごとの出来事 */
  event(e, t) {
    const U = this.ui, E = this.eng; if (e.k === 'step') { this.snd.step(e.side, E.v * 1.2, true, 0, .75); this.pov.step(E.v * .7); if (E.steps % 6 === 0) this.snd.breath((E.steps / 6) & 1, .5 + E.fat * .5); if (E.steps % 8 === 0) this.snd.clapOnce(.35); return; } if (this.fin || this.dq) return;
    if (e.k === 'judge') { U.form(e.ov); if (!e.loc) { U.judge(e.j, e.side, e.j === 0 ? '長すぎ' : null); if (e.j > 1) this.snd.tap(e.j); const j = this.eye; if (j) j.loc = Math.max(0, j.loc - .3); } return; }
    if (e.k === 'same') { this.tip = t; U.hint('左右の指を、交互に置こう'); return; }
    if (e.k === 'fault') {
      const lo = e.type === 'loc'; U.judge(0, e.side, lo ? '浮いた！' : 'ひざ！'); this.tip = t; this.app.vib(18); if (lo) U.form(e.sev === 1 ? -.16 : -.08); (this.nf ||= { loc: 0, knee: 0 })[e.type]++;
      if (e.sev === 1 && this.nf[e.type] <= 2 && t - (this.ft ?? -9) > 2.5) { this.ft = t; U.flash(lo ? '両方の指がはなれた！<small>反対の指を置いてから、はなす</small>' : 'はなすのが早い！<small>輪が満ちるまで、置いておく</small>', 1500); }
      const j = this.eye; if (!j) return; j[e.type] += e.sev; const k = this.app.opt.easy ? 1.7 : 1; if (j.chief) { if (lo && e.sev === 1 && j.loc >= 4.5 * k) this.disq('loc', this.J.indexOf(j), true); return; }
      if (!j.red && j[e.type] >= 3.4 * k && t - (j.y[e.type] || t) > 1.8) { j.red = true; this.card(this.J.indexOf(j), e.type, true); } else if (!j.y[e.type] && !j.red && j[e.type] >= 1.5 * k) { j.y[e.type] = t; this.card(this.J.indexOf(j), e.type, false); }
    }
  }
  /** いま自分を見ている審判 */
  watch(s1, t) {
    let j = null, near = 1e9; for (const q of this.J) { const a = q.chief ? 300 : q.s - SEE, b = q.chief ? 400 : q.s + 2; if (s1 >= a && s1 <= b) j = q; if (a > s1) near = Math.min(near, a - s1); } if (j !== this.eye && !this.eye && j && !j.chief) this.snd.tick(false); this.eye = this.fin || this.dq ? null : j; const U = this.ui;
    if (this.fin || this.dq) { U.eye(null); return; } if (j) U.eye(j.chief ? '主任審判が見ている' : '審判が見ている', true); else if (near < 24) U.eye(`審判の区間まで ${Math.ceil(near)}m`); else U.eye(null);
  }
  card(j, type, red) {
    const id = this.net.id, L = this.cards.get(id); L.push({ type, red, m: MARK[type], j }); this.figs[j].show(type, red); this.net.send({ t: 'e', k: 'card', i: id, j, y: type, r: red ? 1 : 0 }); this.lookT = this.t; this.lookJ = j; const n = L.filter(c => c.red).length, U = this.ui; U.cards(L); this.app.vib(red ? 160 : 60);
    if (red) { this.snd.buzz(); if (n >= 3) return this.disq(type, j, false); U.flash(`赤カード ${n}枚目<small>${FAULT[type]}　3枚で失格</small>`, 1900); this.snd.say('red' + n, { cut: true }); } else { this.snd.tone?.(700, .3, .004, .25, { type: 'triangle', f2: 520 }); U.flash(`注意<small>${FAULT[type]}（${type === 'loc' ? '両足が浮いて見えた' : 'ひざが曲がって見えた'}）</small>`, 1500); }
  }
  disq(type, j, chief) {
    if (this.dq) return; this.dq = true; this.endT = this.t; if (chief) { const id = this.net.id, L = this.cards.get(id); L.push({ type, red: true, m: MARK[type], j }); this.figs[j].show(type, true); this.net.send({ t: 'e', k: 'card', i: id, j, y: type, r: 1, dq: 1 }); this.ui.cards(L); this.snd.buzz(); } this.eng.ease(0, .7); const U = this.ui; U.pads(false); U.form(null); U.eye(null); U.hint(''); U.msg(`失格<small>${chief ? '主任審判の判定：走ってしまった' : '赤カードが3枚になりました'}</small>`); this.snd.say('dq', { cut: true });
    this.net.send({ t: 'e', k: 'out', i: this.net.id }); this.submit(null, { note: '失格', reds: 3 });
  }
  finish(rec) {
    this.fin = rec; this.endT = this.finT = this.t; const F = [...(this.fins?.values() || []), ...this.cfg.entries.filter(e => e.cpu && !e.dq).map(e => e.tr.fin.t)]; this.rank = 1 + F.filter(x => x < rec).length; const E = this.eng, U = this.ui; E.ease(1.2, 1.3); U.clock(rec); U.pads(false); U.form(null); U.eye(null); U.hint(''); this.snd.roarHit(this.rank === 1 ? 1 : .6); this.app.vib(60); if (this.rank === 1) { this.world.startWave(); this.app.confetti(this.my); }
    U.msg(`<span class="num">${fmt(Math.round(rec * 100) / 100, 's')}</span><small>${this.cfg.recm ? this.vs(rec) : this.app.R.solo ? `${this.rank}着でフィニッシュ` : 'フィニッシュ！'}</small>`); this.snd.say(['fin', timeVoice(rec, false)], { cut: true }); this.net.send({ t: 'e', k: 'fin', i: this.net.id, rec }); this.submit(rec, { reds: this.cards.get(this.net.id).filter(c => c.red).length });
  }
  msg(o) { if (o.k === 'fin') (this.fins ||= new Map()).set(o.i, o.rec); if (o.k === 'card' && MARK[o.y] && this.cards.has(o.i) && o.i !== this.net.id) this.gotCard(o.i, { type: o.y, red: !!o.r, m: MARK[o.y], j: o.j }); if (o.k === 'out') { (this.outs ||= new Set()).add(o.i); this.ui.news(this.nameOf(o.i), '失格', '×', 'r'); } }
  nameOf(id) { return this.cfg.entries.find(e => e.id === id)?.name || ''; }
  /** ほかの選手に出た注意・赤カード。順位表と、右の知らせ、審判のパドルに出す */
  gotCard(id, c) { const L = this.cards.get(id); if (L.some(x => x.j === c.j && x.type === c.type && x.red === c.red)) return; L.push(c); this.figs[c.j]?.show(c.type, c.red, 2.2); const n = this.reds(id).length, cpu = this.byId.get(id)?.cpu; if (!this.rep && (!cpu || c.red)) this.ui.news(this.nameOf(id), c.red ? `赤カード ${n}枚目` : `注意（${FAULT[c.type]}）`, c.m, c.red ? 'r' : ''); if (c.red && !cpu) this.snd.tone?.(520, .16, .004, .18, { type: 'triangle', f2: 390 }); }
  others(t, g) {
    if (t < this.tMarks) return; for (const r of this.racers) if (r.cpu) {
      const s = r.S, e = r.info; s.t = t; if (g < 0) { s.d = -.35; s.v = 0; s.m = M.STAND; continue; } for (const c of e.cd) if (g > c.t && !c.done) { c.done = true; this.gotCard(e.id, { type: c.type, red: c.red, m: MARK[c.type], j: c.j }); }
      const q = e.dq && g > e.dq ? g - e.dq : 0; walkAt(e.tr, q ? e.dq : g, s); if (q) { const v = s.v; s.d += v * .7 * (1 - Math.exp(-q / .7)); s.v = v * Math.exp(-q / .7); s.ph = (s.ph + q * .8) % 1; s.m = q > 2.4 ? M.SAD : M.WALK; s.x = 2; if (s.v < .4) s.v = 0; continue; }
      s.dr = .515; s.u = 0; s.x = s.v / Math.min(1.42, .92 + s.v * .1); s.m = M.WALK; if (s.d > LEN + 9 && s.v < 1.15) { r.rest ??= t; if (t - r.rest > 1) { s.m = M.TIRED; s.v = 0; } }
    }
  }
  reds(id) { return this.cards.get(id).filter(c => c.red); }
  bars(t, g) {
    if (g < -.5 || this.rep) return; this.ui.bar(this.racers, LEN); const o = this.order(); this.liveBoard('r', o.map((r, i) => ({ n: this.isOut(r) ? '×' : i + 1, name: r.info.name, col: r.info.col, me: r.me, v: this.cards.get(r.info.id).map(c => `<span class="${c.red ? 'r' : 'y'}">${c.m}</span>`).join('') })));
    if (this.fin && this.view === 'tv' && !this.finalRows) this.ui.msg(`<span class="num">${fmt(this.fin, 's')}</span><small>${this.cfg.recm ? this.vs(this.fin) : 'みんなのフィニッシュを待っています'}</small>`, false); if (this.dq && this.view === 'tv' && !this.finalRows) this.ui.msg('失格<small>みんなのフィニッシュを待っています</small>', false);
    if (this.my && this.view === 'pov') for (const r of this.racers) if (!r.me && r.S.v > 1.5) { const h = Math.floor(r.S.ph * 2); if (h !== r.hs) { r.hs = h; const d = r.ath.group.position.distanceTo(this.my.ath.group.position); if (d < 5) this.snd.step(h, r.S.v, false, 0, 1.1 - d * .2); } } const l = o[0]; if (l && l.S.d > 200) this.once('call', () => this.snd.say(['half', this.leadVoice(l)]));
  }
  isOut(r) { return r.me ? !!this.dq : r.cpu ? !!r.info.dq && this.t - this.tGun > r.info.dq : !!this.outs?.has(r.info.id); }
  time(r) { return r.me ? this.fin : r.cpu ? (!r.info.dq && this.t - this.tGun >= r.info.tr.fin.t ? r.info.tr.fin.t : undefined) : this.fins?.get(r.info.id); }
  order() { const k = r => { const f = this.time(r); return f ? 1e5 - f : r.S.d; }; return [...this.racers].sort((a, b) => this.isOut(a) - this.isOut(b) || k(b) - k(a)).slice(0, 8); }
  boardRows() { return this.order().map(r => ({ name: r.info.name, col: r.info.col, v: this.reds(r.info.id).map(c => c.m).join('') })); }
  tidy() { this.zone3.visible = false; document.querySelector('#hud').className = ''; }
  stats() { const E = this.eng, a = [['最高速度', E.maxV.toFixed(1) + 'm/s'], ['PERFECT', E.log[3]], ['浮いた歩数', E.locN], ['ひざの曲がり', E.kneeN]]; return a; }
  // ── カメラ ──
  camera(dt) {
    const t = this.t, my = this.my; 
    if (this.view === 'pov' && my?.ready) {
      const s = my.S, E = this.eng, q0 = lapLen(my.info.lane) - LEN; relay(my.info.lane, s.d, OUT); const yaw = OUT.yaw, p = my.ath.group.position; let look = 0, pitch = E.on ? -13 : -9; const jj = this.lookT != null && t - this.lookT < 1.1 ? this.figs[this.lookJ] : this.eye ? this.figs[this.J.indexOf(this.eye)] : null;
      if (jj && !this.fin) { let a = Math.atan2(jj.x - p.x, jj.z - p.z) - yaw; a -= Math.round(a / 6.28318) * 6.28318; const d = Math.hypot(jj.x - p.x, jj.z - p.z), k = this.lookT != null && t - this.lookT < 1.1 ? .55 : .26 * smooth(26, 10, d); if (Math.abs(a) < 1.6) look = clamp(a * 57.3 * k, -30, 30); } if (this.fin) { const u = t - this.endT; look = Math.sin(clamp(u - .7, 0, 2) / 2 * Math.PI) * 26; pitch = -6; } if (this.dq) pitch = -26;
      this.pov.update(dt, my.ath, { yaw, pitch, v: s.v, ph: s.ph, look, roll: -(my.roll || 0) * .8, back: .13, up: .04, quick: 4, bob: .8 }); this.focus.copy(p); this.focus.x += Math.sin(yaw) * 4; this.focus.z += Math.cos(yaw) * 4; this.yaw = yaw; this.blur = s.v / 14; return;
    }
    this.yaw = 0; if (t < this.tMarks && my?.ready) { // お手本：歩いてくる自分の選手を、ななめ前の低い位置から
      const p = my.ath.group.position; relay(my.info.lane, my.S.d, OUT); const u = clamp(t / this.tMarks, 0, 1), a = OUT.yaw + 1.02 + u * .25, port = this.cam.aspect < 1, D = port ? 5.2 : 4.9; this.look(V(p.x + Math.sin(a) * D, .95 + u * .25, p.z + Math.cos(a) * D), V(p.x, port ? .80 : 1.10, p.z), port ? 34 : 34, 1); this.focus.copy(p); this.blur = 0; return;
    }
    this.blur = .1; const L = this.order().find(r => r.S.d < LEN + 4 && !this.isOut(r)) || this.order()[0]; if (!L?.ready) return; relay(L.info.lane, L.S.d, OUT); const n = OUT.yaw + Math.PI / 2, p = L.ath.group.position; if (L.S.d > LEN - 32) { this.look(V(-34.6, 1.7, FINISH_Z + 5), V(-41, 1, Math.min(p.z, FINISH_Z + 1)), 40, 1 - Math.exp(-dt * 4)); } else this.look(V(p.x + Math.sin(n) * 4.8 + Math.sin(OUT.yaw) * 5, 1.8, p.z + Math.cos(n) * 4.8 + Math.cos(OUT.yaw) * 5), V(p.x, 1, p.z), 46, 1 - Math.exp(-dt * 7)); this.focus.copy(p);
  }
}
