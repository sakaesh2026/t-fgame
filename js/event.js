// ─────────────────────────────────────────────────────────────
//  event.js  全種目に共通の進行（選手の読み込み・状態の送受信・記録の集計）
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
import { Racer, M } from './racer.js';
import { fmt, EVENTS } from './ui.js';
import { versus } from './records.js';
import { nameVoice } from './voice.js';
import { Show } from './tv.js';
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export class Event {
  constructor(app, cfg) { this.app = app; this.cfg = cfg; this.world = app.world; this.scene = app.world.scene; this.ui = app.ui; this.snd = app.sound; this.net = app.net; this.pov = app.pov; this.cam = app.cam; this.racers = []; this.T0 = Infinity; this.t = -99; this.crowd = .3; this.v = 0; this.zone = 0; this.sent = 0; this.said = {}; this.view = 'tv'; this.blur = 0; this.focus = V(0, 0, 0); this.off = []; this.unit = EVENTS[cfg.ev].unit; }
  /** 記録モード：題名の下に出す文と、自分の記録との差 */
  get recLine() { const q = this.cfg.recm; if (!q) return ''; const f = x => x.d && this.cfg.ev === 'walk' ? `1周 ${fmt(x.v, 's')}` : fmt(x.v, this.unit); return `世界記録${q.w.d ? 'のペース' : ''} ${f(q.w)}　日本記録${q.j.d ? 'のペース' : ''} ${f(q.j)}`; }
  vs(v) { return versus(this.cfg.recm, Math.round(v * 100) / 100, this.unit).t; }
  async load() { this.racers = this.cfg.entries.map(e => new Racer({ ...e, me: e.id === this.net.id })); await Promise.all(this.racers.map(r => r.load(this.scene))); this.my = this.racers.find(r => r.me); this.byId = new Map(this.racers.map(r => [r.info.id, r])); }
  go(T0) { this.T0 = T0; this.started = true; if (this.ui.name === 'wait') this.ui.hide(); }
  /** 1回だけ実行 */
  once(k, f) { if (!this.said[k]) { this.said[k] = 1; f(); } }
  tick(dt) {
    const now = this.net.now(); this.t = this.started ? (now - this.T0) / 1000 : -99; this.dt = dt; if (this.onair) { this.onair.tick(dt); return; } this.startList(); this.update(dt); if (this.gone || this.onair) return;
    for (const r of this.racers) { if (this.rep || !r.ready) continue; if (this.remote(r)) r.predict(now, dt); this.place(r, r.S); r.pose(r.S, dt, { pov: r === this.my && this.view === 'pov' }); if (!this.recStop) r.record(this.t); r.ath.sway?.(dt, r.S.v * .06 + (r.S.m === M.HURDLE ? .4 : 0), Math.sin(r.S.ph * 6.283) * .35 * Math.min(1, r.S.v / 6)); }
    if (this.my && this.started && !this.app.R.solo && now - this.sent > this.net.rate) { this.sent = now; this.net.state(this.net.id, this.my.pack(now)); }
    this.camera(dt); this._pv = this.view; for (const r of this.racers) if (r.ready) r.setLabel(this.cam, this.labels !== false && !(r.me && this.view === 'pov'));
    if (this.my?.ready) this.my.ath.setPOV(this.view === 'pov' && this.my.ath.bones.head.getWorldPosition(this._hp ||= V(0, 0, 0)).distanceTo(this.cam.position) < .95);       // カメラが体の外にあるときは、頭も写す
  }
  /** 競技が始まる前に、出場選手を中継のように出す */
  startList() { if (this.t < .5 || this.sl === 2) return; if (!this.sl) { this.sl = 1; if (this.t > 3 || this.cfg.ev === 'walk') return; const ln = this.unit === 's' && this.cfg.ev !== 'sc'; this.ui.startList([...this.cfg.entries].filter(e => !e.leg).sort((a, b) => ln ? a.lane - b.lane : 0).map((e, i) => ({ n: ln ? e.lane : i + 1, name: e.name, col: e.col, me: e.id === this.net.id, type: e.type, sub: e.rec?.n ? e.rec.n.split(/[（）]/)[0] : '' })), this.world.theme.full); } else if (this.t > (this.tMarks || 4.2) - .55) { this.sl = 2; this.ui.startList(null); } }
  /** 全員の記録が出たあとの中継（リプレイ → 勝者 → 大型ビジョン）。終わったら after */
  startShow(after) { if (!this.onair) this.onair = new Show(this, this.fr, after); }
  /** ほかの端末から動きが届く選手か */
  remote(r) { return !r.me && !r.cpu; }
  place() { } camera() { } update() { } input() { } msg() { }
  /** 足あとレーン：つぎの接地と、押すタイミングの帯（extra）を並べる */
  runNotes(E, extra) { const L = [], n0 = Math.max(1, Math.floor(E.ph * 2)); for (let n = n0; n < n0 + 7; n++) if (n > E.credited) L.push({ id: n, s: n & 1, t: E.timeTo(n) }); if (extra) L.push(extra); this.ui.notes(L); }
  /** 「先頭は◯◯」。ひとりだけの競技では言わない */
  leadVoice(l, k = 'lead') { return this.racers.length > 1 ? [k, nameVoice(l.info, this.net.id)] : []; }
  /** 中盤のあと、自分が先頭に出た瞬間の実況 */
  passCall(l, len) { if (!this.my || this.fin || l.S.d < len * .5) return; const f = l === this.my; if (this.was === false && f) this.took = 1; if (!f) this.took = 0; this.was = f; if (this.took && len - l.S.d > 7 && !this.snd.talking) this.once('pass', () => { this.snd.say('pass'); this.snd.roarHit(.6); }); }
  /** このあと使う実況を、先に開いておく */
  warmVoice(k = []) { this.snd.warm(['marks', 'set', 'go', 'fast', 'pass', 'fin', ...k, ...this.cfg.entries.map(e => nameVoice(e, this.net.id)), ...this.cfg.entries.map((_, i) => 'p' + (i + 1))]); }
  onState(id, a) { const r = this.byId?.get(id); if (r && !r.me) r.receive(a); }
  // ── 記録 ──
  /** 自分の記録を届ける */
  submit(rec, extra = {}) { this.mineRec = rec; const o = { t: 'res', i: this.net.id, n: this.cfg.n, rec, x: extra }; if (this.net.isHost || this.app.R.solo) this.onResult(o); else this.net.send(o); }
  onResult(o) { this.res ||= new Map(); this.res.set(o.i, o); this.firstRes ||= performance.now(); this.checkDone(); if (!this.hurry && o.rec != null && !this.app.R.solo && (this.net.isHost)) { const w = this.cfg.ev === 'walk' ? 60000 : this.cfg.ev === '800' ? 40000 : this.cfg.ev === 'sc' ? 60000 : this.unit === 'm' ? 0 : 25000; if (w) { this.hurry = setTimeout(() => !this.gone && this.checkDone(true), w); this.off.push(() => clearTimeout(this.hurry)); } } }   /* 最初の人がゴールしてから長くたったら、待たずに結果へ */
  humans() { return this.cfg.entries.filter(e => !e.cpu); }
  checkDone(force) { // ホストだけが判定
    if (this.finalSent || !(this.net.isHost || this.app.R.solo) || !this.res) return; const wait = this.humans().filter(e => !this.res.has(e.id) && !this.app.isGone(e.id)); if (wait.length && !force) return; this.finalSent = true; const rows = this.rows(); setTimeout(() => { if (this.gone) return; this.app.finalize(this, rows); }, this.endDelay ?? 600);
  }
  cpuRec() { return null; }
  rows() { const R = this.cfg.entries.map(e => { const o = this.res.get(e.id), rec = e.cpu ? this.cpuRec(e) : o ? o.rec : null; return { id: e.id, name: e.name, type: e.type, col: e.col, lane: e.lane, rec: rec == null ? null : Math.round(rec * 100) / 100, raw: rec, cpu: !!e.cpu, x: o?.x, note: o ? (o.x?.note || '記録なし') : e.cpu ? (this.cpuNote?.(e) || '記録なし') : '途中棄権' }; }); const s = this.unit === 'm' ? -1 : 1; R.sort((a, b) => (a.raw == null) - (b.raw == null) || s * (a.raw - b.raw)); let k = 0; R.forEach((r, i) => { r.rank = i && R[i - 1].raw === r.raw ? R[i - 1].rank : i + 1; }); return R; }
  onFinal(rows) { this.finalRows = rows; this.finalAt = performance.now(); this.closing?.(rows); }
  /** ピストルや踏切のタイミングをそろえるための補助：表示用の順位 */
  liveBoard(key, rows) { const n = performance.now(); if (n - (this._lb || 0) < 160) return; this._lb = n; this.ui.board(rows); }
  dispose() { this.gone = true; this.onair?.dispose(); this.ui.tv(null); this.ui.startList(null); this.app.boardShow = null; if (this.world.clockG) this.world.clockG.visible = true; for (const r of this.racers) r.dispose(); for (const f of this.off) f(); this.world.setBlocks(null); this.world.setHurdles(false); this.snd.hush(); }
  // ── カメラの共通部品 ──
  look(p, q, fov = 40, k = 1) { const c = this.cam; if (this._pv === 'pov' && this.view !== 'pov') k = 1; if (k >= 1) { c.position.copy(p); this._q = q.clone(); } else { c.position.lerp(p, k); (this._q ||= q.clone()).lerp(q, k); } c.up.set(0, 1, 0); c.lookAt(this._q); c.fov = fov * (c.aspect < 1 ? 1.5 : 1); c.updateProjectionMatrix(); c.updateMatrixWorld(); }
  /** 「画面のゆれ：なし」のとき、空中では体の外から落ち着いて見せる */
  calmCam(dt, p, q, fov) { const k = this._calm === this.a ? 1 - Math.exp(-dt * 5) : 1; this._calm = this.a; this.look(p, q, fov, k); this.focus.copy(this.my.ath.group.position); this.blur = 0; }
  recText(v) { return fmt(v, this.unit); }
}
export { V, M };
