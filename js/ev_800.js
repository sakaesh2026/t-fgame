// ev_800.js  800m走：位置取り・風よけ・接触・ラストスパートの駆け引き
import { RoundRace, V, M, smooth, clamp } from './race.js';
import { Body, makeCpu, stepCpus, COURSE, onCurve } from './pack.js';
import { Runner, raceCadence, ZONE } from './engine.js';
import { placeOpen, COLORS } from './racer.js';
import { open, FINISH_Z } from './track.js';
import { rng } from './rng.js';
import { timeVoice } from './voice.js';
import { fmt } from './ui.js';
import { pace800, paceSC } from './records.js';
const OUT = {};

export class Run800 extends RoundRace {
  constructor(app, cfg) {
    super(app, cfg); const C = this.C = COURSE[cfg.ev] || COURSE[800]; this.len = C.len; [this.LO, this.HI] = C.bars ? [4.9, 8.1] : [5.8, 9.0]; const r = rng(cfg.seed); this.tMarks = 4.4; this.tGun = this.tMarks + 2.3 + r() * 1.1; this.wind = null; this.limit = 185000; this.endDelay = app.R.solo ? 2600 : 1200; this.repX = -38.4; this.repSide = -1; this.boss = app.R.solo || app.net.isHost;
    this.tap = new Runner('run', { easy: app.opt.easy, lag: app.lag }); this.splits = []; this.cpuB = []; this.want = C.bars ? 5.9 : 7.2; this.n = { hit: 0, draft: 0 };
  }
  get eng() { return this.tap; } get runKey() { return 'runs8'; }
  // ── 種目ごとのちがい（1000m障害は ev_steeple.js で書きかえる） ──
  title() { return ['800m走', '体力・位置取り・風よけ。最後の直線まで、かけひき', 'f800']; }
  tipList() { const k = this.C.brk; return [[14, 'バックストレートまでは、自分のレーンを走る'], [62, '右の指を上下にすべらせて、ペースを変える'], [k + 2, 'ここから内側へ。左の指を左右にすべらせて、位置を取る'], [k + 75, '前の選手のすぐ後ろは、風よけで体力が減りにくい'], [300, '外を回るほど、カーブで長く走ることになる'], [352, '前がつまったら、少し下がって外から抜こう'], [470, '体力の表示が「もたない」なら、ペースを落とす'], [585, '最後の直線の前に、前があいている位置へ']]; }
  /** 通過タイムを出す所：[位置, 表示, 声, 付け足し] */
  get splitAt() { return [[200, 200, null, ''], [400, 400, null, '　ラスト1周！'], [600, 600, 'last200', '　残り200m']]; }
  async load() {
    this.world.setBlocks(null); const E = this.cfg.entries; E.forEach((e, i) => { if (e.rec) e.pace = { t: e.rec.v, f: (this.C.bars ? paceSC : pace800)(e.rec.v) }; else if (e.cpu) e.b = makeCpu(e.seed, e.lv, e.lane, i, E.length, this.cfg.ev); }); await super.load();
    for (const r of this.racers) { const s = r.S; s.d = this.C.start(r.info.lane); s.o = this.C.o0(r.info.lane); s.vo = 0; s.dr = 0; r.q = { s: s.d, o: s.o, v: 0, vo: 0, r }; if (r.info.b) { r.b = r.info.b; r.b.r = r; this.cpuB.push(r.b); } } if (this.my) this.B = Object.assign(new Body({ lane: this.my.info.lane, C: this.C, vc: this.C.me.vc, dp: this.C.me.dp }), { save: this.app.opt.easy ? .9 : 1 });
  }
  remote(r) { return !r.me && !(r.cpu && (this.boss || r.info.pace)); }
  place(r, s) { placeOpen(r, s); }
  cpuRec(e) { if (e.pace) return e.pace.t; const b = e.b; if (!b.done) { let g = this.t - this.tGun, n = 0; const L = this.cpuB; while (L.some(x => !x.done) && n++ < 9000) { g += 1 / 30; stepCpus(L, L, 1 / 30, g); } } return b.done; }
  begin() { this.ui.hud(true, { solo: this.app.R.solo, hint: '', cls: 'pack' }); this.ui.clock(0); }
  // ── 入力 ──
  input(e) {
    const off = clamp((e.t - this.app.frameT) / 1000, -.05, .05), t = this.t + off, U = this.ui, dn = e.k === 'down'; if (e.k !== 'jump') U.padDown(e.side, dn); if (this.view !== 'pov' || !this.my || this.fin) return; const held = this.app.input.held;
    if (!this.going) {
      if (t >= this.tMarks && t < this.tGun && held[0] && held[1]) this.holdOK = true; if (e.k === 'up' && this.holdOK && t > this.tMarks + .5 && t < this.tGun + .1 && this.startAt == null) { this.startAt = this.tGun + .85; this.react = .85; this.fs = true; this.snd.buzz(); U.flash('フライング！<small>スタートが 0.85秒 おくれます</small>', 1500); return; }
      if (e.k === 'up' && t < this.tGun) this.holdOK = held[0] && held[1]; if (t >= this.tGun + .1 && this.startAt == null && ((e.k === 'up' && this.holdOK) || dn)) { this.react = t - this.tGun; this.startAt = t; } return;
    }
    if (this.kick) {
      if (e.k === 'jump' && this.len - this.B.s < 9 && this.leanAt == null) { this.leanAt = this.t; this.snd.whoosh(.5, .25); return; }
      if (dn) { const E = this.tap; E.hold = true; const j = E.tap(e.side, off); if (j) { U.judge(j.j, e.side, null, j.err); if (j.j) this.snd.tap(j.j); if (E.streak === ZONE) { this.snd.zoneIn(); U.flash('ゾーン突入！', 700); } } } if (e.k === 'up') this.tap.hold = held[0] || held[1]; return;
    }
    if (dn && e.side === 1) this.w0 = this.want; if (dn && e.side === 0) this.used = true;
  }
  /** 指のすべらせ方・キーから、横の動きとペースを読む */
  steer(dt) {
    const I = this.app.input, K = I.keys, L = I.drag(0), R = I.drag(1); let u = 0; if (L) { u = clamp(L.x / 42, -1, 1); if (Math.abs(u) < .14) u = 0; } if (K.has('ArrowLeft') || K.has('KeyA')) u = -1; if (K.has('ArrowRight') || K.has('KeyD')) u = 1;
    this.auto = !L && !u; if (R && !K.size) this.want = clamp((this.w0 ?? this.want) - R.y / Math.max(110, innerHeight * .34) * (this.HI - this.LO), this.LO, this.HI); if (K.has('ArrowUp') || K.has('KeyW')) this.want = Math.min(this.HI, this.want + dt * 1.3); if (K.has('ArrowDown') || K.has('KeyS')) this.want = Math.max(this.LO, this.want - dt * 1.3); return u;
  }
  // ── 進行 ──
  update(dt) {
    const t = this.t, U = this.ui, S = this.snd, my = this.my, g = t - this.tGun; if (t < -50) { this.view = 'tv'; return; } this.once('begin', () => this.begin());
    if (t < this.tMarks) { this.crowd = .42; this.view = 'tv'; this.once('title', () => { const T = this.title(); U.msg(`${T[0]}<small>${this.recLine || T[1]}</small>`); S.say(T[2], { cut: true }); this.warmVoice(['lead', 'lap', 'last200', 'home']); }); }
    else if (g < 0) { this.view = my ? 'pov' : 'tv'; this.crowd = .10; this.once('marks', () => { U.msg('位置について<small>両手を画面に置いて待つ。鳴ったら、離す！</small>'); S.say('marks', { cut: true }); this.hb = .5; }); U.padHold(!this.app.input.held[0], !this.app.input.held[1]); this.hb -= dt; if (this.hb < 0) { this.hb = .8; S.heart(.5); } }
    else {
      this.once('gun', () => { S.gun(); S.roarHit(.7); this.world.flash.value = 1; U.flash('<span class="num">BANG!</span>', 420); this.app.vib(40); this.pov.hit(.3); U.padHold(false, false); }); this.world.flash.value = Math.max(.12, this.world.flash.value - dt * .5);
      if (my && !this.going && !this.fin) { if (this.startAt == null && g > .95) { this.startAt = t; this.react = .95; } if (this.startAt != null && t >= this.startAt) this.go800(); } if (g > .9) this.once('goCall', () => S.say('go')); if (!this.fin) U.clock(g); const l = this.lead(); this.crowd = clamp(.42 + (l - this.C.s0) / (this.len - this.C.s0) * .45 + (l > this.C.kick - 100 ? .15 : 0), .4, 1);
    }
    for (const r of this.racers) { const q = r.b || r.q; if (!r.b) { q.s = r.S.d; q.o = r.S.o; q.v = r.S.v; q.vo = r.S.vo; } q.out = q.s > this.len + 6; }
    if (my) this.mine(dt, t, g); this.others(dt, t, g); this.bars(t, g); this.keepFinish(t); if (this.finalRows) this.ending(dt);
  }
  lead() { let m = 0; for (const r of this.racers) m = Math.max(m, r.S.d); return Math.min(m, this.len); }
  go800() {
    this.going = true; this.w0 = this.want; const U = this.ui; U.pads(false); U.pack(true); this.pov.hit(.4); this.snd.breath(true, .9); if (!this.fs) U.flash(`<span class="num">${this.react.toFixed(3)}</span><small>反応時間</small>`, 800); if ((this.app.opt[this.runKey] | 0) < 3) this.tips = this.tipList();
  }
  mine(dt, t, g) {
    const B = this.B, s = this.my.S, U = this.ui; if (!this.going) { if (t < this.tMarks - 1) s.t = t; s.m = M.WAIT; if (t < this.tMarks - .4) s.m = M.STAND; s.x = 0; s.v = 0; s.d = this.C.start(B.lane) - 1.2 * (1 - smooth(this.tMarks - 1.2, this.tMarks - .1, t)); s.t = t; this.v = 0; return; }
    let u = 0; const oth = this.racers.filter(r => !r.me).map(r => r.b || r.q), E = this.tap;
    if (this.fin) { B.want = 2.2; B.boost = 0; B.v += ((t - this.endT > 5 ? 0 : 2.5) - B.v) * (1 - Math.exp(-dt / 1.2)); B.s += B.v * dt; B.ph = (B.ph + (B.v > .3 ? B.cad * .5 * dt : 0)) % 1; B.lean *= Math.exp(-dt * 4); }
    else {
      if (!this.kick && B.s > this.C.kick) this.startKick(); if (this.kick) { u = this.autoLine(B, oth); B.want = 9.5; B.boost = clamp((E.p - .28) / .72, 0, 1) * .82 + E.zone * .10; } else { u = this.steer(dt); B.want = this.want; if (this.auto) u = this.assist(B, oth); } B.steer = u;
      const n = Math.max(1, Math.ceil(dt / .0084)), h = dt / n; for (let i = 0; i < n; i++) { if (this.kick && !B.air) { E.v = B.v; const st = E.update(h); E.v = B.v; if (st) this.foot(st & 1, B); } if (B.C.bars) this.barStep(B); B.step(h, oth, true); if (B.evt) this.barEvt(B); if (!this.kick && !B.air) { const p = B.ph * 2 | 0; if (p !== this.hp) { this.hp = p; this.foot(p, B); } } const pos = B.s + this.leanOff(t); if (!this.fin && pos >= this.len) { this.finish(t - dt + h * (i + 1) - (pos - this.len) / B.v - this.tGun); break; } }
      if (B.hit) this.contact(B.hit, t); this.marks(B, g);
    }
    const kick = this.kick && !this.fin; Object.assign(s, { d: B.s, v: B.v, vo: B.vo, o: B.o, ph: kick ? E.ph % 1 : B.ph, dr: Math.max(0, 1 - (B.s - this.C.start(B.lane)) / 14) * .5, fat: clamp(.9 - B.W * 1.6, 0, 1), m: B.air ? B.air.b.w ? M.WJ : M.HURDLE : M.PACE, x: kick ? raceCadence(B.v) : B.cad, t, u: B.air ? B.air.u : 0, w: 0, lean: B.lean }); if (kick) B.ph = E.ph % 1; this.v = B.v; this.zone = kick ? E.zone : 0; if (this.leanAt != null) s.lean = 0;
    if (this.fin) { if (t - this.endT > 2.7) { this.view = 'tv'; if (B.v < 2.7) { s.m = this.rank === 1 ? M.WIN : M.TIRED; } } return; } this.show(B, u, g, oth);
  }
  /** 左の指を置いていない間：空いていれば、ゆっくり内側へ寄っていく。らくらくモードでは、つまったら外へも出る */
  assist(B, oth) {
    if (!B.free) return 0; const free = o => !oth.some(q => !q.out && q.s - B.s > -1.35 && q.s - B.s < 1.35 && Math.abs(q.o - o) < .68), f = B.block;
    if (this.app.opt.easy && f && f.q.v < B.want - .08) { const o2 = f.q.o + .92; if (free(o2)) return clamp((o2 - B.o) * 2.4, -1, 1); }
    if (B.o > .2) { const o = Math.max(.14, B.o - .7); if (free(o) && !oth.some(q => q.s > B.s && q.s - B.s < 2.4 && Math.abs(q.o - o) < .5 && q.v < B.want - .1)) return clamp((o - B.o) * 1.1, -.55, 0); } return 0;
  }
  foot(side, B) { this.snd.step(side, B.v * .95, true, 0, .85); this.pov.step(B.v * .8); this.fc = (this.fc || 0) + 1; if (this.fc % 4 === 0) this.snd.breath((this.fc >> 2) & 1, clamp(1.15 - B.W, .3, 1)); }
  /** 最後の直線：前がふさがっていたら、空いている外へ自動で出る */
  autoLine(B, oth) { const f = B.block; if (f && f.q.v < B.v + .4) { const o2 = f.q.o + .85; if (!oth.some(q => !q.out && Math.abs(q.s - B.s) < 1.5 && Math.abs(q.o - o2) < .55)) this.line = o2; else this.stuck = this.t; } if (this.line == null) this.line = B.o; return clamp((this.line - B.o) * 2.4, -1, 1); }
  /** 障害の合図（1000m障害だけ） */
  barEvt(B) { B.evt = null; }
  startKick() {
    this.kick = true; const E = this.tap, U = this.ui; E.on = true; E.t = 0; E.v = this.B.v; E.d = 40; E.p = .5; E.ph = 2 + this.B.ph; E.credited = Math.floor(E.ph * 2) + 1; U.pack(false); U.stamTop(true); U.hint(''); this.tips = null; U.pads(true); this.app.input.clear(); U.flash('ラストスパート！<small>左右を、足あとに合わせてタップ</small>', 1500); this.snd.say('home', { cut: true }); this.snd.roarHit(1); this.snd.zoneIn(); this.app.vib(60);
  }
  leanVis(t) { if (this.leanAt == null) return 0; const u = t - this.leanAt; return smooth(0, .13, u) * (1 - smooth(.42, .8, u)); } leanOff(t) { return .27 * this.leanVis(t); }
  contact(h, t) {
    this.B.hit = null; this.n.hit++; const left = h.dir > 0, U = this.ui; this.warn = left ? -1 : 1; this.warnT = t; this.pov.hit(.35 + h.str * .5); this.snd.bump(h.str, left ? -.7 : .7); this.app.vib(30 + h.str * 60); this.net.send({ t: 'e', k: 'hit', i: this.net.id, to: h.q.r?.info.id }); if (t - (this.ht ?? -9) > 3.2 || h.str > .8 && t - this.ht > 1.6) { this.ht = t; U.flash(h.held ? '踏んばった！<small>位置を守った</small>' : `接触！<small>${left ? '← 左' : '右 →'} の選手に押された。押し返せ！</small>`, 900); }
  }
  marks(B, g) { // 通過タイムと鐘
    for (const [at, m, v, x] of this.splitAt) if (B.s >= at && !this.splits.some(x => x.m === m)) { this.splits.push({ m, g }); const p = this.place1(); this.ui.flash(`<span class="num">${fmt(g, 's')}</span><small>${m}m通過　${p}位${x}</small>`, 1700); if (v) this.snd.say([v, this.racers.length > 1 ? 'r' + p : []]); }
    if (this.tips?.length && B.s > this.tips[0][0]) { const x = this.tips.shift(); this.tipT = this.t; this.ui.hint(x[1]); } if (this.tipT && this.t - this.tipT > 4.5) { this.tipT = 0; this.ui.hint(''); }
  }
  place1() { return 1 + this.racers.filter(r => !r.me && r.S.d > this.my.S.d).length; }
  show(B, u, g, oth) {
    const U = this.ui, W = B.W, f = B.forecast(), left = this.len - B.s; if (B.draft > .35) this.n.draft += this.dt; let tx = '', col = ''; if (B.ac > .12) { tx = '足が動かない…'; col = '#ff8f84'; } else if (B.s < this.C.s0 + 60) tx = ''; else if (f < -.015) { const c = (B.W - f) / left, m = W / Math.max(1e-6, c); tx = `あと${Math.max(10, Math.round(m / 10) * 10)}mで切れる`; col = '#ff8f84'; } else if (f > .16) { tx = '余力あり'; col = '#8fd3ff'; } else { tx = 'ゴールまでもつ'; col = '#8df0b5'; } U.stam(W, tx, col);
    const boxed = B.block && B.block.q.v < B.want - .1 && oth.some(q => Math.abs(q.s - B.s) < 1.05 && q.o > B.o + .15 && q.o - B.o < 1.2); if (boxed) this.boxT = this.t; const bx = this.t - (this.boxT ?? -9) < .4;
    if (this.kick) { if (this.t - (this.stuck ?? -9) < .3) U.eye('前がふさがっている', false, 'plain bad'); else U.eye(null); const per = 2 / this.tap.cad, n0 = Math.ceil(this.tap.ph * 2), E = this.tap, q = s => { let n = n0; if ((n & 1) !== s) n++; if (n <= E.credited) n += 2; return E.timeTo(n) / per; }; U.ring(0, q(0)); U.ring(1, q(1)); const lean = left < 14 && this.leanAt == null ? { id: 2, s: 2, x: '胸を出す', t: left / Math.max(3, B.v) - .20 } : this.barNote?.(B); if (left < 14 && this.leanAt == null) U.jump('胸を出す', left < 2.6); else if (!this.barNote) U.jump(null); this.runNotes(E, lean); }
    else { U.stick(u, this.t - (this.warnT ?? -9) < .9 ? this.warn : 0); U.pace((this.want - this.LO) / (this.HI - this.LO)); if (bx) U.eye('ポケット！ 囲まれている', false, 'plain bad'); else if (B.draft > .35) U.eye('風よけ中（体力が減りにくい）', false, 'plain good'); else if (B.free && B.o > 1.5 && onCurve(B.s)) U.eye(`外を回っている（+${(B.o * 3.14).toFixed(0)}m）`, true, 'plain'); else if (B.s > this.C.brk && this.place1() === 1) U.eye('先頭（風を受けて体力が減りやすい）', false, 'plain'); else U.eye(null); if (left < 118) this.once('soon', () => U.hint('もうすぐ最後の直線。左右タップの準備！')); }
    U.speed(B.v, clamp((B.v - this.LO + .8) / 4.6, 0, 1)); if (performance.now() - (this.rd || 0) > 45 && !this.kick) { this.rd = performance.now(); U.radar([...this.racers.map(r => ({ x: r.S.o, y: r.S.d - B.s, col: COLORS[r.info.col % COLORS.length].c[0], me: r.me })).filter(r => Math.abs(r.y) < 12)].sort((a, b) => (a.me | 0) - (b.me | 0)), B.o); }
  }
  finish(rec) {
    this.fin = rec; this.endT = this.finT = this.t; this.rank = 1 + this.racers.filter(r => !r.me && ((r.b?.done ?? r.info.pace?.t ?? this.fins?.get(r.info.id) ?? 1e9) < rec)).length; const U = this.ui; U.clock(rec); U.pads(false); U.pack(false); U.jump(null); U.hint(''); U.eye(null); this.tap.on = false; this.snd.roarHit(this.rank === 1 ? 1 : .6); this.app.vib(80); this.pov.hit(.4); if (this.rank === 1) { this.world.startWave(); this.app.confetti(this.my); } this.app.opt[this.runKey] = (this.app.opt[this.runKey] | 0) + 1;
    U.msg(`<span class="num">${fmt(Math.round(rec * 100) / 100, 's')}</span><small>${this.cfg.recm ? this.vs(rec) : `${this.rank}着でフィニッシュ`}</small>`); this.snd.say(['fin', this.racers.length > 1 && this.humans().length < 2 ? 'p' + this.rank : [], timeVoice(rec)], { cut: true }); this.net.send({ t: 'e', k: 'fin', i: this.net.id, rec }); this.submit(rec, { sp: this.splits });
  }
  msg(o) {
    if (o.k === 'fin') (this.fins ||= new Map()).set(o.i, o.rec); if (o.k === 'hit' && o.to === this.net.id && this.B && !this.fin) { this.pov.hit(.35); this.snd.bump(.6); }
  }
  onState(k, a) { if (k !== '#cpu') return super.onState(k, a); if (!this.boss) for (const [i, x] of a) { const r = this.racers[i]; if (r?.cpu) r.receive(x); } }
  /** CPU：ホスト（ひとりのときは自分）の端末が考えて、ほかの端末へ動きを送る */
  others(dt, t, g) {
    for (const r of this.racers) { const s = r.S; if (!r.cpu) { if (!r.me && t < this.tGun && !r.net) { s.m = t < this.tMarks - .4 ? M.STAND : M.WAIT; s.x = 0; s.t = t; } continue; } s.t = t; if (g < 0) { s.d = this.C.start(r.info.lane) - 1.2 * (1 - smooth(this.tMarks - 1.2, this.tMarks - .1, t)); s.o = this.C.o0(r.info.lane); s.v = 0; s.m = t < this.tMarks - .4 ? M.STAND : M.WAIT; s.x = 0; } else if (r.info.pace) this.pacer(r, g); }
    if (g < 0 || !this.boss || !this.cpuB.length) return; const all = this.racers.map(r => r.b || r.q); if (this.B && this.going) { const q = this.my.q; q.s = this.B.s; q.o = this.B.o; q.v = this.B.v; q.vo = this.B.vo; } const n = Math.max(1, Math.ceil(dt / .02)); for (let i = 0; i < n; i++) stepCpus(this.cpuB, all, dt / n, g - dt + dt * (i + 1) / n);
    for (const b of this.cpuB) { const s = b.r.S; Object.assign(s, { d: b.s, v: b.v, vo: b.vo, o: b.o, ph: b.ph, dr: Math.max(0, 1 - (b.s - this.C.start(b.lane)) / 14) * .5, fat: clamp(.7 - b.W * 1.5, 0, 1), m: b.air ? b.air.b.w ? M.WJ : M.HURDLE : M.PACE, x: b.cad, lean: b.done ? 0 : b.lean, u: b.air ? b.air.u : 0, w: 0 }); b.evt = null; if (b.hit) b.hit = null; if (b.done && b.v < .4) { s.m = M.TIRED; s.v = 0; } if (b.done && !b.told) { b.told = true; this.net.send({ t: 'e', k: 'fin', i: b.r.info.id, rec: b.done }); (this.fins ||= new Map()).set(b.r.info.id, b.done); } }
    if (!this.app.R.solo) { const now = this.net.now(); if (now - (this.cs || 0) > Math.max(95, this.net.rate * 1.5)) { this.cs = now; this.net.state('#cpu', this.racers.map((r, i) => r.cpu ? [i, r.pack(now)] : null).filter(Boolean)); } }
  }
  /** 記録ペースの選手：決まった配分で、いちばん内側を走る */
  pacer(r, g) {
    const C = this.C, s = r.S, P = r.info.pace, k = r.info.lane, N = C.len - C.s0, s0 = C.start(k), f = x => { if (x <= P.t) return P.f(x); const z = x - P.t, v = P.f(P.t + 1) - N; return N + v * 1.7 * (1 - Math.exp(-z / 1.7)) + 1.2 * Math.min(5, z); }, D = f(g), v = Math.max(0, (f(g + .05) - f(Math.max(0, g - .05))) / (g < .05 ? .05 + g : .1)), J = C.bars ? 40 : C.brk; s.d = D < J ? s0 + D * (C.s0 + J - s0) / J : C.s0 + D; const j0 = C.bars ? 4 : C.brk, o = C.o0(k) + (.14 - C.o0(k)) * smooth(j0, j0 + 72, D);
    s.vo = (o - s.o) / Math.max(.004, this.dt); s.o = o; s.v = v; s.x = 2.72 + Math.min(9.5, v) * .085; s.ph = (s.ph + (v > .3 ? s.x * .5 * this.dt : 0)) % 1; s.dr = Math.max(0, 1 - D / 14) * .5; s.fat = 0; s.u = s.w = s.lean = 0; s.m = v < .4 && g > 5 ? M.TIRED : v < .2 ? M.WAIT : M.PACE; if (s.m === M.WAIT) s.x = 0; if (C.bars) this.paceBar(s);
  }
  bars(t, g) {
    if (g < -.5 || this.rep) return; this.ui.bar(this.racers, this.len, this.C.s0); const o = this.order(), l = o[0], Q = this.len - 800; if (l.S.d > (Q ? Q + 20 : this.C.brk)) this.liveBoard('r', o.map((r, i) => ({ n: i + 1, name: r.info.name, col: r.info.col, me: r.me, v: this.time(r) ? fmt(this.time(r), 's') : i && !this.time(l) ? '+' + ((l.S.d - r.S.d) / (Q ? 6.2 : 7.5)).toFixed(1) : '' })));
    if (l.S.d >= Q + 206) this.once('c200', () => this.snd.say(this.leadVoice(l))); if (this.kick && l.S.d > this.C.kick + 20) this.passCall(l, this.len);
    if (l.S.d >= Q + 398 && g > 5) this.once('bell', () => { this.snd.bell(); this.snd.say(['lap', this.leadVoice(l)]); this.snd.roarHit(.5); });
    if (this.my && this.view === 'pov') for (const r of this.racers) if (!r.me && r.S.v > 2) { const h = Math.floor(r.S.ph * 2); if (h !== r.hs) { r.hs = h; const dx = r.S.o - this.my.S.o, d = Math.hypot(dx, r.S.d - this.my.S.d); if (d < 6) this.snd.step(h, r.S.v, false, clamp(dx / 2, -1, 1), 1.5 - d * .2); } }
    if (this.fin && this.view === 'tv' && !this.finalRows) this.ui.msg(`<span class="num">${fmt(this.fin, 's')}</span><small>${this.cfg.recm ? this.vs(this.fin) : 'みんなのフィニッシュを待っています'}</small>`, false);
  }
  /** ゴールした人はタイム順、まだの人は進んだ順 */
  time(r) { return r.me ? this.fin : r.b?.done ?? (r.info.pace && this.t - this.tGun >= r.info.pace.t ? r.info.pace.t : undefined) ?? this.fins?.get(r.info.id); }
  order() { const k = r => { const f = this.time(r); return f ? 1e5 - f : r.S.d; }; return [...this.racers].sort((a, b) => k(b) - k(a)).slice(0, 8); }
  stats() { const f = m => this.splits.find(x => x.m === m)?.g, a = []; if (f(400)) { a.push(['1周目', f(400).toFixed(2)]); if (this.fin) a.push(['2周目', (this.fin - f(400)).toFixed(2)]); } a.push(['風よけ', this.n.draft.toFixed(0) + '秒'], ['接触', this.n.hit + '回']); return a; }
  tidy() { document.querySelector('#hud').className = ''; }
  // ── カメラ ──
  camera(dt) {
    const t = this.t, my = this.my; 
    if (this.view === 'pov' && my?.ready) {
      const s = my.S, B = this.B, p = my.ath.group.position; open(s.d, s.o, OUT); const yaw = OUT.yaw; let pitch = this.going ? -10 - 14 * s.dr - (this.leanVis(t)) * 24 - (B.air ? (B.air.b.w ? 26 : 15) * Math.sin(Math.PI * Math.min(1, B.air.u * 1.1)) : 0) : -8, look = this.going && !this.fin ? clamp(B.vo * 5, -8, 8) * -1 : 0; if (this.fin) { const u = t - this.endT; look = Math.sin(clamp(u - .7, 0, 2) / 2 * Math.PI) * 26; pitch = -8; }
      this.pov.update(dt, my.ath, { yaw, pitch, v: s.v, ph: s.ph, look, roll: -(my.roll || 0) * .9 + s.lean * -.10, back: .13, up: .035, quick: 5, bob: .9, fovAdd: this.zone * 6 }); this.focus.copy(p); this.focus.x += Math.sin(yaw) * 4; this.focus.z += Math.cos(yaw) * 4; this.yaw = yaw; this.blur = s.v / 12; const P = this.app.post.u; if (this.going && !this.fin) P.uVig.value = .34 + clamp(.25 - B.W, 0, .25) * 1.6 + B.ac * .25; return;
    }
    this.yaw = 0; if (t < this.tMarks) { const u = clamp(t / this.tMarks, 0, 1), k = u * u * (3 - 2 * u); open(this.C.s0 + 26 - k * 21, 7.6 - k * 5.2, OUT); const x = OUT.x, z = OUT.z; open(this.C.s0 + 19 - k * 21, 5.2 - k * 4, OUT); this.look(V(x, 1.7 - .2 * k, z), V(OUT.x, 1.05, OUT.z), 46); this.focus.set(OUT.x, 0, OUT.z); this.blur = 0; return; }
    this.blur = .15; const L = this.order().find(r => r.S.d < this.len + 3) || this.order()[0]; if (!L?.ready) return; const p = L.ath.group.position; if (L.S.d > this.len - 34) this.look(V(-46.5, 1.6, FINISH_Z + 5.5), V(-38.4, 1, Math.min(p.z, FINISH_Z + 1)), 42, 1 - Math.exp(-dt * 4)); else { open(L.S.d + 6, L.S.o + 5.5, OUT); this.look(V(OUT.x, 1.9, OUT.z), V(p.x, 1, p.z), 46, 1 - Math.exp(-dt * 7)); } this.focus.copy(p);
  }
}
