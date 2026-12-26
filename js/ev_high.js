// ev_high.js  走り高跳び：助走は自動。ふみきりの瞬間に、スマホを上へふって跳ぶ（ボタンでも遊べる）
import { BarEvent, THREE, V, M, smooth, clamp, COLORS } from './bar.js';
import { judgeOf } from './engine.js';
import { hjT, track } from './moves.js';
const TA = 3.1, R = 8.2, PSI = 50 * Math.PI / 180, STR = 9, L = STR + R * PSI, SLOW = .5;       // 助走の時間・曲がりの半径・向き・直線の長さ
const PX = -.95, PZ = -1.0;                              // ふみきる場所（バーのまん中から）
/** ふみきりのずれ(秒) → 跳べる高さ(m) */
export const liftOf = (err, easy) => 1.12 + 1.41 * Math.exp(-((Math.max(0, Math.abs(err) - .018) / (easy ? .23 : .148)) ** 2));
const S = x => L * (.5 * x + .5 * x * x);                 // 助走の進み（x=0〜1）
const CAD = x => 2.9 + 1.25 * x, STEPS = x => TA * (2.9 * x + .625 * x * x);       // 1秒の歩数と、そこまでの歩数
/** 空中での目線（度）：バーを見上げる → 空 → バーの上を通る自分の足 */
const LOOK = track([[0, 16], [.18, 44], [.34, 34], [.54, -26], [.78, -16], [1, 4]]);
export class HighJump extends BarEvent {
  constructor(app, cfg) {
    super(app, cfg, { Z: 6, start: 1.75, step: [[.42, .20], [.26, .15], [.13, .10], [.06, .05], [.02, .03], [-9, .02]], mat: [5.2, 3.2, .7], matZ: .30, pole: 2.75, len: 4, big: 2.3, tries: 6, recGap: .45, vary: .55 });
    this.title = '走り高跳び'; this.lead = 'ふみきりの瞬間に、スマホを上へ軽くふる'; this.go1 = 'タップで助走スタート'; this.slot = 20; this.gap = 3.1; this.one = true; this.z0 = 0; this.mo = app.motion; this.lagS = app.lagS;
  }
  kind() { return 'lj'; }
  cap(p) { return 1.62 + p * .82; }
  get sensor() { return this.mo.on && this.app.opt.swing !== false; }
  dress(r, x) { // 助走の目印
    const pts = []; for (let i = 0; i <= 9; i++) { const q = this.path(S(i / 9 * .98)); pts.push(q); } for (const q of pts) { const m = this.slab(.16, .06, x + q.x, this.Z + q.z, '#ffffff', .02, { transparent: true, opacity: .7 }); m.rotation.y = q.yaw; } this.slab(.5, .06, x + PX, this.Z + PZ, '#ffd21f', .022).rotation.y = PSI;
    this.slab(this.wide - .3, 9, x, this.Z - 4.4, this.world.theme.track, .010);
  }
  /** 助走の道（バーのまん中を原点に） */
  path(s) { const a = clamp((s - STR) / R, 0, PSI + .1), x1 = PX - R * (1 - Math.cos(PSI)), z1 = PZ - R * Math.sin(PSI); return s < STR ? { x: x1, z: z1 - STR + s, yaw: 0 } : { x: x1 + R * (1 - Math.cos(a)), z: z1 + R * Math.sin(a), yaw: a }; }
  place(r, s) {
    const x = this.laneOf(r); if (s.m === M.HJ) { const u = s.u, k = smooth(0, .42, u), y = PSI + (Math.PI - PSI) * k; r.ath.place(x + PX + (PX * -1 + .35) * u, this.Z + PZ + 2.75 * u, y); return; } if (s.m === M.HJ_LIE) { r.ath.place(x + .35, this.Z + PZ + 2.75, Math.PI); return; }
    if (s.d < 0) { r.ath.place(x + 1.2, this.Z - 3.4, .5); return; } const p = this.path(s.d), c = smooth(STR - 1, STR + 2, s.d); r.ath.place(x + p.x, this.Z + p.z, p.yaw, 0, s.m === M.RUN ? -.17 * c : 0);
  }
  // ── 準備：センサーの許可と、ためしふり ──
  ready() { this.st = 'ready'; this.q = 0; this.inHead = false; this.ui.pads(false); this.sw = null; this.mode(); this.mo.swing = t => this.swing(t); if (!this.mo.ask && !this.mo.on && this.mo.state === 'wait') this.mo.start().then(() => !this.gone && this.st === 'ready' && this.mode()); }
  /** ボタンとセンサーの表示を、いまの状態に合わせる */
  mode() { const ask = this.wait = this.mo.ask && this.app.opt.swing !== false; this.ui.jump(this.sensor ? '上へふる！' : 'ジャンプ'); this.ui.motion(ask ? { t: 'スマホをふって跳ぶ', s: '押すと確認が出るので、「許可」をえらぶ', f: () => this.allow(), alt: '今回はボタンで跳ぶ', g: () => { this.app.opt.swing = false; this.at0 = Math.max(this.at0, this.t - .3); this.mode(); } } : this.sensor ? { t: this.tried ? 'センサーOK' : 'ためしに、上へ軽くふってみよう', s: 'しっかり持って、まわりに気をつけて', m: 1 } : this.mo.state === 'denied' ? { t: 'センサーが許可されていないので、ボタンで跳びます', s: '使うときは、ページを読みこみ直して「許可」', off: 1 } : { t: '黄色い輪が重なる瞬間に、ボタン', off: 1 }); }
  async allow() { const ok = await this.mo.start(); if (this.gone) return; this.at0 = Math.max(this.at0, this.t - .3); this.mode(); if (!ok) this.ui.toast('センサーが使えないので、ボタンで跳びます', 2600); }
  swing(now) { if (this.gone) return; if (this.st === 'ready') { this.tried = true; this.snd.tap(3); this.app.vib(30); this.ui.motion({ t: 'OK！ その調子', s: 'タップで助走スタート', m: 1 }); this.my.S.x = this.t; return; } if (this.st === 'run') this.jump((now - this.app.frameT) / 1000, true); }
  input(e) {
    const U = this.ui, off = clamp((e.t - this.app.frameT) / 1000, -.05, .05); if (e.k === 'up') { U.padDown(2, false); return; } if (this.view !== 'pov' || !this.my) return; if (this.st === 'ready' && !this.wait && this.t > this.at0 + .35) { this.go2(); return; }
    if (this.st === 'run' && (!this.sensor || e.k === 'jump')) { U.padDown(2, true); this.jump(off, false); }
  }
  go2() { this.st = 'run'; this.q = 0; this.ui.msg(''); this.ui.motion(null); this.sn = 0; this.snd.breath(false, .8); this.snd.clapOnce(.8); }
  /** 跳ぶ。sensor=ふった合図（指より少し遅れて届く分は、だんだん覚えて合わせる） */
  jump(off, sensor) {
    const K = sensor ? this.lagS : this.eng.L, err = this.q + off - TA - K.v; if (err < -.42 || this.sw) return; if (Math.abs(err) < .22) { if (sensor) K.v = clamp(K.v + clamp(err, -.08, .08) * .22, -.02, .24); else this.eng.learn(err); } const j = judgeOf(err, this.app.opt.easy); this.sw = { err, j }; this.ui.judge(j, 2, null, err); if (j) this.snd.tap(j); this.takeoff(liftOf(err, this.app.opt.easy));
  }
  takeoff(lift) { this.lift = lift; this.st = 'air'; this.u = 0; this.H = lift + .12; this.T = hjT(this.H); this.snd.step(0, 13, true, 0, 1.8); this.snd.whoosh(.8, .7); this.pov.hit(.6); this.app.vib(45); this.noRing(); this.ui.jump(null); this.ui.hint(''); if (this.sw?.j > 1) this.snd.roarHit(.6); this.hitAt = lift < this.my.B.h ? .40 + Math.random() * .06 : 9; }
  tryStep(dt) {
    this.barsStep(dt); if (!this.my) return; const s = this.my.S, t = this.t, U = this.ui; s.t = t; s.v = 0;
    if (this.st === 'ready') { s.m = t - (s.x || -9) < .5 ? M.FIST : M.STAND; s.d = 0; this.v = 0; if (this.sensor) U.meter(this.mo.level); if (t - this.at0 > (this.wait ? 13 : this.a ? 8 : 11)) { this.wait = false; this.go2(); } if (((t - this.at0) % .62) < dt) this.snd.clapOnce(.6); return; }
    if (this.st === 'run') {
      this.q += dt; const x = this.q / TA, xx = Math.min(1, x), d = S(xx) + (x > 1 ? 7.8 * (this.q - TA) : 0), v = L / TA * (.5 + xx), ph = (STEPS(x) - STEPS(1)) / 2; Object.assign(s, { m: M.RUN, d, v, ph: ((ph % 1) + 1) % 1, dr: 0, fat: 0 }); this.v = v; const n = Math.floor(STEPS(x) - STEPS(1) + 1e-6), left = TA - this.q; if (n !== this.sn) { this.sn = n; if (n < 0) { this.snd.step(n & 1, v + 2); this.pov.step(v); if (n >= -3) this.snd.tick(false); } }
      U.speed(v, xx * .8); U.notes([{ id: 1, s: 2, x: this.sensor ? '上へふる！' : 'ジャンプ', t: left }]); if (left < .05) this.once('tk' + this.a, () => this.snd.tick(true)); if (this.q > TA + .24) this.takeoff(1.05); return;
    }
    if (this.st === 'air') {
      this.u = Math.min(1, this.u + dt * SLOW / this.T); Object.assign(s, { m: M.HJ, u: this.u, x: this.H, w: this.T, d: 0 }); this.v = 4; if (this.u > this.hitAt) { this.hitAt = 9; this.dropBar(this.my); this.net.send({ t: 'e', k: 'drop', i: this.net.id }); this.app.vib(60); } if (this.u >= 1) { this.st = 'land'; this.lt = 0; this.snd.mat(1); this.pov.hit(.9); this.app.vib(70); this.result(this.lift); } return;
    }
    if (this.st === 'land') { this.lt += dt; this.v = 0; U.speed(0, 0); s.m = M.HJ_LIE; s.t = this.lt; s.w = 0; if (this.lt > 1.5) this.view = 'tv'; if (this.lt > 2.6) { s.m = this.recN > 0 ? M.WIN : M.SAD; s.d = -1; } }
    if (this.st === 'out') { s.m = M.CLAP; s.d = -1; }
  }
  cpuStep(r, t, dt) {
    const s = r.S, p = r.pl?.[this.a]; s.t = t; s.v = 0; if (!p) { s.m = M.CLAP; s.d = -1; this.cpuMark(r); return; } const x = t - p.t0; if (x < 0) { s.m = M.STAND; s.d = 0; return; } if (x < TA) { const k = x / TA; Object.assign(s, { m: M.RUN, d: S(k), v: L / TA * (.5 + k), ph: ((((STEPS(k) - STEPS(1)) / 2) % 1) + 1) % 1, dr: 0, fat: 0 }); return; }
    const H = p.lift + .12, T = hjT(H), u = (x - TA) / T; if (u < 1) { Object.assign(s, { m: M.HJ, u, x: H, w: T, d: 0 }); if (!p.ok && u > .42 && !r.B.fall) this.dropBar(r, 0); return; } this.cpuMark(r); const y = x - TA - T; if (y < 2) { s.m = M.HJ_LIE; s.t = y; s.d = 0; } else { s.m = p.ok ? M.FIST : M.SAD; s.d = -1; s.t = t; }
  }
  dispose() { super.dispose(); this.mo.swing = null; this.ui.motion(null); }
  crowdFor() { return this.st === 'air' ? .8 : this.st === 'run' ? .4 : this.st === 'land' && this.recN > 0 ? .9 : .3; }
  camera(dt) {
    const t = this.t, x = this.my ? this.laneOf(this.my) : 0, Z = this.Z; if (t < -50 || this.st === 'intro') { const u = clamp(t / 4.2, 0, 1), k = u * u * (3 - 2 * u); this.look(V(this.cx + 7 - k * 3, 2.4, Z - 7 + k * 2), V(this.cx - .5, 1.3, Z + .5), 46); this.focus.set(this.cx, 0, Z); this.blur = 0; return; }
    if (this.view === 'pov' && this.my) {
      const s = this.my.S; if (this.app.opt.shake === 0 && (this.st === 'air' || this.st === 'land')) return this.calmCam(dt, V(x + 3.3, 1.75, Z - 4.4), V(x - .1, 1.25, Z + .3), 52); if (this.st === 'air' || this.st === 'land') { const u = this.st === 'air' ? this.u : 1, L = this.st === 'land' ? this.lt : 0, k = smooth(.02, .44, u); this.pov.update(dt, this.my.ath, { yaw: PSI + (Math.PI - PSI) * k, pitch: LOOK(u) + 34 * smooth(.2, 1.2, L), v: 0, ph: 0, back: .02, up: .10, quick: 11, bob: 1, roll: .34 * Math.sin(Math.min(1, u / .5) * Math.PI), fovAdd: 14 }); const c = this.cam, q = smooth(.34, .54, u), f = c.getWorldDirection(this._cd ||= V(0, 0, 0)); const w = smooth(.46, .56, u) * (1 - smooth(.60, .74, u)); c.position.addScaledVector(f, .32 * q * (1 - w)); c.position.y += .12 * q + .34 * w; c.updateMatrixWorld(); this.focus.set(x, 0, Z - 4);   /* 自分の首が写らないように、少し前へ */ this.blur = 0; return; } const p = this.path(s.d), look = this.st === 'run' ? clamp((this.toBar(p) - p.yaw) * 180 / Math.PI * .55, -40, 40) : 0; this.pov.update(dt, this.my.ath, { yaw: p.yaw, look, pitch: this.st === 'run' ? -4 + 8 * smooth(TA - .7, TA, this.q) : -4, v: this.v, ph: s.ph, back: .13, up: .04, quick: 6, bob: 1, roll: -.07 * smooth(STR - 1, STR + 2, s.d) }); this.focus.set(x, 0, Z); this.blur = this.v / 16; return;
    }
    this.blur = 0; this.look(V(x + 3.4, 1.7, Z - 5.2), V(x - .3, 1.35, Z + .4), 50, 1 - Math.exp(-dt * 4)); this.focus.set(x, 0, Z);
  }
  /** いまの場所から見た、バーのまん中の向き */
  toBar(p) { return Math.atan2(-p.x + .2, -p.z + .4); }
}
