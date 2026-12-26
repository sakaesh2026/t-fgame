// ─────────────────────────────────────────────────────────────
//  bar.js  バーを跳びこえる種目（走り高跳び・棒高跳び）の共通部分
//  全員が同時に、それぞれ自分のバーに挑戦する。こえると自動で高くなり、3回続けて失敗したら終わり
// ─────────────────────────────────────────────────────────────
import { FieldEvent, THREE, V, M, smooth, clamp } from './field.js';
import { metreVoice } from './voice.js';
import { CPU_LV } from './engine.js';
import { COLORS } from './racer.js';
import { rng } from './rng.js';
export class BarEvent extends FieldEvent {
  /** Z=バーの z　start=はじめの高さ　step=[[余裕, 上げる幅], …]　mat=[幅, 奥行き, 高さ] */
  constructor(app, cfg, o) { super(app, cfg); Object.assign(this, { cx: 0, tries: 7, limit: 290000 }, o); this.wide = cfg.entries.length > 5 ? 5.9 : 6.8; this.miss = 0; this.wind = null; if (cfg.recm) this.start = Math.min(this.start, Math.round((cfg.recm.j.v - this.recGap) * 20) / 20); }
  laneOf(r) { return this.cx - (r.ix - (this.n - 1) / 2) * this.wide; }
  build() {
    const lam = (c, r = .6, m = 0) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), pm = lam('#e6eaee', .35, .5), [mw, md, mh] = this.mat, bt = new THREE.CylinderGeometry(.015, .015, this.len, 10); this.bars = [];
    for (const r of this.racers) {
      const x = this.laneOf(r), C = COLORS[r.info.col % COLORS.length].c, box = (w, h, d, m, X, Y, Zz) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(X, Y, Zz); b.castShadow = b.receiveShadow = true; this.grp.add(b); return b; };
      const side = lam('#17294f', .8), top = lam('#3f7fd6', .85); box(mw, mh - .06, md, side, x, (mh - .06) / 2, this.Z + this.matZ + md / 2); box(mw + .02, .06, md + .02, top, x, mh - .03, this.Z + this.matZ + md / 2); box(mw + .03, .10, .02, lam(C[0], .6), x, mh * .55, this.Z + this.matZ - .012);
      for (const k of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(.03, .035, this.pole, 10), pm); p.position.set(x + k * (this.len / 2 + .07), this.pole / 2, this.Z); p.castShadow = true; this.grp.add(p); box(.10, .05, .9, pm, x + k * (this.len / 2 + .07), .03, this.Z - .1); }
      const b = new THREE.Group(), seg = [['#ffd21f', 0]]; const m = new THREE.Mesh(bt, new THREE.MeshStandardMaterial({ color: '#ffe04a', roughness: .4, emissive: '#7a5a00', emissiveIntensity: .7 })); m.rotation.z = Math.PI / 2; m.castShadow = true; b.add(m); for (const k of [-1.5, -.5, .5, 1.5]) { const s = new THREE.Mesh(new THREE.CylinderGeometry(.0158, .0158, .32, 10), lam('#15171c', .5)); s.rotation.z = Math.PI / 2; s.position.x = k * this.len / 4; b.add(s); } this.grp.add(b);
      const cv = document.createElement('canvas'); cv.width = 192; cv.height = 96; const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; const led = new THREE.Mesh(new THREE.PlaneGeometry(.92, .46), new THREE.MeshBasicMaterial({ map: t })); led.position.set(x - this.len / 2 - .62, 1.05, this.Z - .15); led.rotation.y = Math.PI; this.grp.add(led); box(.96, .5, .05, lam('#0d1016'), x - this.len / 2 - .62, 1.05, this.Z - .118); box(.05, .85, .05, pm, x - this.len / 2 - .62, .42, this.Z - .1);
      r.B = { m: b, h: this.start, y: this.start, led: [cv.getContext('2d'), t], fall: null, miss: 0, out: false }; this.setBar(r, this.start, true); this.dress?.(r, x);
    }
  }
  /** バーの高さを変える */
  setBar(r, h, now) { const B = r.B; B.h = h; if (now) B.y = h; B.fall = null; const [g, t] = B.led; g.fillStyle = '#05070c'; g.fillRect(0, 0, 192, 96); g.fillStyle = '#ffd21f'; g.font = '800 76px "Arial Narrow",Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(h.toFixed(2), 96, 52); t.needsUpdate = true; }
  barsStep(dt) { for (const r of this.racers) { const B = r.B, x = this.laneOf(r); if (B.fall) { const f = B.fall; f.t += dt; f.vy -= 9.8 * dt; f.y += f.vy * dt; f.z += f.vz * dt; f.a += f.w * dt; const lo = f.z > this.Z + this.matZ - .1 ? this.mat[2] + .02 : .02; if (f.y < lo) { f.y = lo; f.vy *= -.22; f.vz *= .5; f.w *= .3; } B.m.position.set(x + f.x, f.y, f.z); B.m.rotation.set(0, f.b, f.a); } else { B.y += (B.h - B.y) * (1 - Math.exp(-dt * 5)); B.m.position.set(x, B.y, this.Z); B.m.rotation.set(0, 0, 0); } } }
  dropBar(r, v = 1) { const B = r.B; if (B.fall) return; B.fall = { t: 0, y: B.y, vy: -.3, z: this.Z, vz: .7, a: 0, w: (r.ix % 2 ? 1 : -1) * .5, b: .12, x: .05 }; if (r.me || v === 1) this.snd.bar?.(r.me ? 1 : .3); }
  // ── 記録：＋＝成功、−＝失敗、null＝試技なし ──
  best(id) { const m = this.marks.get(id).filter(x => x > 0); return m.length ? Math.max(...m) : null; }
  misses(id) { return this.marks.get(id).filter(x => x < 0).length; }
  /** 高さごとの ○× */
  table(id) { const T = new Map(); for (const x of this.marks.get(id)) if (x) { const h = Math.abs(x).toFixed(2); T.set(h, (T.get(h) || '') + (x > 0 ? '○' : '×')); } return [...T]; }
  stats() { return this.my ? this.table(this.net.id).map(([h, s]) => [h + 'm', s]) : []; }
  order() { return this.cfg.entries.map(e => ({ name: e.name, col: e.col, me: e.id === this.net.id, b: this.best(e.id), ms: this.misses(e.id) })).sort((a, b) => (b.b ?? -1) - (a.b ?? -1) || a.ms - b.ms); }
  rows() { const R = super.rows(); for (const r of R) r.ms = this.misses(r.id); R.sort((a, b) => (a.raw == null) - (b.raw == null) || b.raw - a.raw || a.ms - b.ms); R.forEach((r, i) => { const p = R[i - 1]; r.rank = i && p.raw === r.raw && p.ms === r.ms ? p.rank : i + 1; }); return R; }
  rowsLive() { this.liveBoard('f', this.order().slice(0, 8).map((r, i) => ({ n: i + 1, name: r.name, col: r.col, me: r.me, v: r.b != null ? r.b.toFixed(2) : '' }))); }
  over() { return this.humans().every(e => { const m = this.marks.get(e.id); return this.app.isGone(e.id) || m.length >= 3 && m.slice(-3).every(x => x == null || x < 0); }); }
  /** つぎの高さ：余裕があるほど大きく上げる */
  nextH(h, lift) { const m = lift - h; for (const [k, s] of this.step) if (m > k) return Math.round((h + s) * 100) / 100; return Math.round((h + this.step[this.step.length - 1][1]) * 100) / 100; }
  callTry(a) { const r = this.my; if (r && !r.B.out) { const h = r.B.nx || r.B.h, m = r.B.miss; this.ui.clock(`${h.toFixed(2)}m`); this.ui.msg(`<span class="num">${h.toFixed(2)}</span><small>${m ? `${m + 1}回目の挑戦${m === 2 ? '　あとがない！' : ''}` : 'に挑戦'}　${this.go1}</small>`); this.snd.say(['bar', metreVoice(h)], { cut: true }); } else { this.ui.clock(`${a + 1}/${this.tries}`); this.ui.msg(''); } }
  onBegin() {
    for (const r of this.racers) { const B = r.B; if (r.cpu) { if (this.a === 0) this.cpuPlan(r); const p = r.pl[this.a]; if (p) this.setBar(r, p.h); } else if (!r.me) { if (B.nx) this.setBar(r, B.nx); else this.setBar(r, B.h); } r.done = false; }
    const B = this.my?.B; if (!B) return; if (B.nx) { this.setBar(this.my, B.nx); B.nx = 0; } else this.setBar(this.my, B.h); this.net.send({ t: 'e', k: 'bar', i: this.net.id, h: B.h }); if (B.out) { this.st = 'out'; this.view = 'tv'; this.ui.pads(false); this.ui.jump(null); this.noRing(); this.mark(null); return; } this.ready();
  }
  onMsg(o) { super.onMsg(o); if (o.k === 'bar') { const r = this.byId.get(o.i); if (r && !r.me) this.setBar(r, o.h); } if (o.k === 'drop') { const r = this.byId.get(o.i); if (r && !r.me) this.dropBar(r); } }
  /** 跳んだ結果。lift=跳べた高さ */
  result(lift) {
    const B = this.my.B, h = B.h, ok = lift >= h - 1e-6, d = Math.abs(lift - h) * 100; if (ok) { B.miss = 0; B.nx = this.nextH(h, lift); const best = this.best(this.net.id); this.ui.msg(`<span class="num">${h.toFixed(2)}</span><small>クリア！${this.cfg.recm ? '　' + this.vs(h) : d >= 1 ? `　${d.toFixed(0)}cm 余裕があった` : ''}</small>`); this.snd.roarHit(clamp(.4 + (h - this.start) / (this.big - this.start) * .7, .4, 1.1)); this.snd.say(['clr', metreVoice(h)], { cut: true }); if (h >= this.big) { this.world.startWave(); this.app.confetti(this.my); } this.mark(h); }
    else { B.miss++; if (B.miss >= 3) B.out = true; this.ui.msg(`しっぱい<small>${lift > this.start * .6 ? `あと ${Math.max(1, d).toFixed(0)}cm` : ''}${B.out ? '　3回失敗したので、ここまで' : `　（失敗${B.miss}回目）`}</small>`); this.snd.say(B.out ? 'out' : 'miss', { cut: true }); this.snd.roarHit(.25); this.mark(-h); }
  }
  showMark() { }
  /** CPU：どの高さを何回目で跳ぶかを、はじめに決めておく（どの端末でも同じ） */
  cpuPlan(r) {
    const q = rng(r.info.seed ^ 5077), L = CPU_LV[r.info.lv] || CPU_LV.mid, fx = r.info.rec?.v, P = r.pl = []; let h = this.start, miss = 0;
    if (fx) { const n = this.tries; for (let i = 0; i < n; i++) { const u = i / (n - 1); P.push({ h: Math.round((this.start + (fx - this.start) * (1 - (1 - u) ** 1.7)) * 100) / 100, ok: true, t0: .6 + q() * 1.8, lift: 0 }); } P[n - 1].h = fx; for (const p of P) p.lift = p.h + .03 + q() * .05; return; }
    const cap = this.cap(L.p); for (let i = 0; i < this.tries; i++) { if (miss >= 3) { P.push(null); continue; } const lift = cap * (1 + (q() - .62) * L.sp * this.vary), ok = lift >= h; P.push({ h, ok, lift: ok ? lift : Math.min(lift, h - .02), t0: .8 + q() * 2.4 }); if (ok) { miss = 0; h = this.nextH(h, lift); } else miss++; }
  }
  cpuMark(r) { const p = r.pl[this.a]; if (r.done) return; r.done = true; this.marks.get(r.info.id)[this.a] = p ? (p.ok ? p.h : -p.h) : null; }
  cpuRec(e) { const r = this.byId.get(e.id); if (r?.pl) this.marks.set(e.id, r.pl.map(p => p ? (p.ok ? p.h : -p.h) : null)); return this.best(e.id); }       // 早く終わったときも、決めてあった試技をぜんぶ数える
  /** 頭の向きのまま見る（空中で、空やバーが回って見える） */
  headCam(dt, k = 9, fov = 82) {
    const c = this.cam, A = this.my.ath, e = this._e ||= V(0, 0, 0), q = this._hq ||= new THREE.Quaternion(), f = this._fl ||= new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), Math.PI), s = this.app.opt.shake ?? 1; A.eye(e, q); q.multiply(f); if (!this.inHead) { this.inHead = true; this._cq = c.quaternion.clone(); this._cp = c.position.clone(); } this._cq.slerp(q, 1 - Math.exp(-dt * k * (.45 + .55 * s))); c.quaternion.copy(this._cq); const u = V(0, .05, .07).applyQuaternion(this._cq); this._cp.lerp(u.add(e), 1 - Math.exp(-dt * 30)); c.position.copy(this._cp); c.fov += ((c.aspect < 1 ? fov + 14 : fov) - c.fov) * (1 - Math.exp(-dt * 6)); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.focus.copy(A.group.position);
  }
}
export { THREE, V, M, smooth, clamp, rng, COLORS };
