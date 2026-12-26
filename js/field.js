// ─────────────────────────────────────────────────────────────
//  field.js  跳躍・投てきの共通部分（全員が同時に3回ずつ試技する）
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
import { Event, V, M, smooth, clamp } from './event.js';
import { Runner, cpuTrace, cpuAt, ZONE } from './engine.js';
import { FONT, canvasTex } from './textures.js';
export const TRIES = 3;
export class FieldEvent extends Event {
  constructor(app, cfg) { super(app, cfg); this.wind = cfg.wind; this.a = -1; this.tries = TRIES; this.marks = new Map(cfg.entries.map(e => [e.id, []])); this.eng = new Runner(this.kind(), { easy: app.opt.easy, wind: this.wind * .5, lag: app.lag }); this.st = 'intro'; this.limit = 200000; this.endDelay = 1200; this.grp = new THREE.Group(); this.scene.add(this.grp); this.flags = []; this.scale = 1; }
  async load() { await super.load(); this.racers.forEach((r, i) => { r.ix = i; r.mk = this.marks.get(r.info.id); }); this.n = this.racers.length; this.build(); }
  dispose() { super.dispose(); this.grp.removeFromParent(); this.grp.traverse(o => { o.geometry?.dispose(); if (o.material?.map && o.material.map !== this.world.noise) o.material.map.dispose(); }); }
  laneOf(r) { const n = this.n, w = n > 5 ? 4.1 : 5; return this.cx - (r.ix - (n - 1) / 2) * w; }
  place(r, s) { r.ath.place(this.laneOf(r), this.z0 + s.d, 0); }
  best(id) { const m = this.marks.get(id).filter(x => x != null); return m.length ? Math.max(...m) : null; }
  cpuRec(e) { return this.best(e.id); }
  // ── 試技の進行（ホストが「つぎ」を配る） ──
  update(dt) {
    const t = this.t; if (t < -50) return; this.once('begin', () => { this.ui.hud(true, { solo: this.app.R.solo, wind: this.wind, nobar: true, cls: 'field' + (this.one ? ' one' : '') }); this.ui.clean(); this.ui.clock('1回目'); this.ui.msg(`${this.title}<small>${this.recLine || this.lead}</small>`); this.snd.say('f' + this.cfg.ev, { cut: true }); this.snd.warm(['a1', 'a2', 'a3', 'foul', 'big', 'fly']); if (this.net.isHost || this.app.R.solo) this.next(0, 4.2); });
    if (this.st === 'intro') { this.crowd = .4; } if (this.at != null && t >= this.at && this.a < this.na) this.begin(this.na);
    if (this.a >= 0) { this.crowd = this.crowdFor ? this.crowdFor() : .45; this.tryStep(dt); for (const r of this.racers) if (r.cpu) this.cpuStep(r, t - this.at0, dt); this.rowsLive(); this.waitNote(t); if ((this.net.isHost || this.app.R.solo) && !this.adv && t - this.at0 > this.slot) this.advance(); }
    this.keepClips(); if (this.finalRows) this.ending(dt);
  }
  /** 自分の試技が終わったあと、何を待っているかを出す */
  waitNote(t) {
    if (this.finalRows || !this.my || this.marks.get(this.net.id)[this.a] === undefined || t - (this.doneAt ?? t) < 2.2) return; const w = this.humans().filter(e => e.id !== this.net.id && this.marks.get(e.id)[this.a] === undefined && !this.app.isGone(e.id));
    this.ui.hint(w.length ? `${w.map(e => e.name).join('、')}さんの試技中` : this.at != null && this.at > t ? `つぎは ${this.na + 1}回目` : this.a + 1 >= this.tries ? '記録をまとめています' : '');
  }
  next(a, wait) { this.na = a; this.at = this.t + wait; if (!this.app.R.solo) this.net.send({ t: 'e', k: 'next', a, T: this.net.now() + wait * 1000 }); }
  begin(a) { this.a = a; this.at0 = this.at; this.at = null; this.adv = false; this.st = 'ready'; this.eng.reset(); this.view = this.my ? 'pov' : 'tv'; this.recN = undefined; this.scale = 1; this.callTry(a); this.ui.pads(true); this.ui.hint(''); document.querySelector('#speed').hidden = false; for (const r of this.racers) { r.S.d = 0; r.S.v = 0; r.S.m = M.STAND; r.S.t = 0; r.S.x = 0; r.done = false; r.plan = null; } this.pov.reset(); this.onBegin?.(); }
  /** 「◯回目」の合図 */
  callTry(a) { this.snd.say('a' + (a + 1), { cut: true }); this.ui.clock(`${a + 1}回目`); this.ui.msg(`${a + 1}回目<small>${this.go1}</small>`); }
  mark(rec, note) { // 自分の1回ぶんの記録
    this.recN = rec; this.marks.get(this.net.id)[this.a] = rec; this.net.send({ t: 'e', k: 'mark', i: this.net.id, a: this.a, rec }); this.doneAt = this.t; if (this.net.isHost || this.app.R.solo) this.checkTry(); }
  msg(o) { if (o.k === 'next') { this.na = o.a; this.at = (o.T - this.T0) / 1000; } if (o.k === 'mark' && o.i !== this.net.id) { const m = this.marks.get(o.i); if (m) { m[o.a] = o.rec; this.showMark?.(this.byId.get(o.i), o.rec); if (this.net.isHost) this.checkTry(); } } this.onMsg?.(o); }
  checkTry() { if (this.adv) return; const w = this.humans().filter(e => this.marks.get(e.id)[this.a] === undefined && !this.app.isGone(e.id)); if (!w.length) this.advance(); }
  advance() { this.adv = true; for (const e of this.humans()) { const m = this.marks.get(e.id); if (m[this.a] === undefined) m[this.a] = null; } if (this.a + 1 < this.tries && !this.over?.()) this.next(this.a + 1, this.gap); else { this.net.send({ t: 'e', k: 'end' }); setTimeout(() => !this.gone && this.sub(), this.gap * 700); } }
  sub() { if (this.mineRec !== undefined) return; this.submit(this.my ? this.best(this.net.id) : null, { note: '記録なし' }); }
  onMsg(o) { if (o.k === 'end') setTimeout(() => !this.gone && this.sub(), this.gap * 700); }
  checkDone(f) { if (this.a >= 0 && !this.adv && (this.net.isHost)) this.checkTry(); super.checkDone(f); }
  closing(rows) { this.fr = rows; this.finAt = this.t; }
  ending() { if (this.onair || this.t - this.finAt < 1.0) return; this.startShow(() => this.app.showResult(this, this.fr)); }
  /** いちばん良い記録が出た試技を、あとでリプレイするためにとっておく */
  keepClips() { for (const r of this.racers) { const b = this.best(r.info.id); if (b != null && b !== r.cb) { r.cb = b; r.ca = this.t + 1.1; r.cx = { fl: r.fl && { ...r.fl }, f0: r.fl ? this.t - r.fl.t : 0, h: r.B?.h, pL: r.pL }; } if (r.ca && this.t >= r.ca) { r.ca = 0; const T = this.t - 13; r.clip = { ...r.cx, hist: r.hist.filter(q => q.T > T) }; } } }
  stats() { const m = this.my ? this.marks.get(this.net.id) : []; return m.map((x, i) => [`${i + 1}回目`, x == null ? 'ファウル' : x.toFixed(2) + 'm']); }
  rowsLive() { const o = this.order(); this.liveBoard('f', o.slice(0, 8).map((r, i) => ({ n: i + 1, name: r.name, col: r.col, me: r.me, v: r.b != null ? r.b.toFixed(2) : '' }))); }
  order() { return this.cfg.entries.map(e => ({ name: e.name, col: e.col, me: e.id === this.net.id, b: this.best(e.id) })).sort((a, b) => (b.b ?? -1) - (a.b ?? -1)); }
  boardRows() { return this.order().map(r => ({ name: r.name, col: r.col, v: r.b != null ? r.b.toFixed(2) : '' })); }
  boardClock() { return this.a >= 0 ? `${this.a + 1}/${this.tries}` : ''; }
  // ── 部品 ──
  slab(w, l, x, z, color, y = .012, o = {}) { const g = new THREE.PlaneGeometry(w, l); g.rotateX(-Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color, roughness: .9, polygonOffset: true, polygonOffsetFactor: -1 - y * 100, polygonOffsetUnits: -1, ...o })); m.position.set(x, y, z); m.receiveShadow = true; this.grp.add(m); return m; }
  sign(txt, w, h, o = {}) { const t = canvasTex(256, Math.round(256 * h / w), (g, W, H) => { if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, W, H); } g.fillStyle = o.fg || '#fff'; g.font = `900 ${Math.round(H * (o.k || .78))}px "Arial Narrow",${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, W / 2, H / 2 + H * .04, W * .96); }); return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: !o.bg, side: THREE.DoubleSide, depthWrite: !!o.bg, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); }
  /** 記録の札（リプレイ中は、着地するまで隠す） */
  addFlag(o) { if (!this.fg) this.grp.add(this.fg = new THREE.Group()); this.fg.add(o); }
  /** 表からも裏からも読める立て札 */
  board2(txt, w, h, o) { const g = new THREE.Group(); for (const k of [0, Math.PI]) { const s = this.sign(txt, w, h, o); s.material.side = THREE.FrontSide; s.rotation.y = k; g.add(s); } return g; }
  /** 走りの入力（助走） */
  runTap(e, off) { const E = this.eng; E.hold = true; const j = E.tap(e.side, off); if (j) { this.ui.judge(j.j, e.side, null, j.err); if (j.j) this.snd.tap(j.j); if (E.streak === ZONE) this.snd.zoneIn(); } }
  runStep(dt) { const E = this.eng, n = Math.max(1, Math.ceil(dt / .0084)), h = dt / n; for (let i = 0; i < n; i++) { const st = E.update(h); if (st) { this.snd.step(st & 1, E.v); this.pov.step(E.v); if (st % 4 === 0) this.snd.breath((st >> 2) & 1, .7); if (st % 2 === 0) this.snd.clapOnce(.55); } } const per = 2 / E.cad, n0 = Math.ceil(E.ph * 2), f = s => { let k = n0; if ((k & 1) !== s) k++; if (k <= E.credited) k += 2; return E.timeTo(k) / per; }; this.ui.ring(0, f(0)); this.ui.ring(1, f(1)); this.ui.speed(E.v, E.p); this.runNotes(E, this.actNote?.()); }
  noRing() { this.ui.ring(0, 0); this.ui.ring(1, 0); this.ui.notes(null); }
}
export { THREE, V, M, smooth, clamp, Runner, cpuTrace, cpuAt };
