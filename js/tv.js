// ─────────────────────────────────────────────────────────────
//  tv.js  競技中継の演出
//  全員の記録が出たら、リプレイ（いろいろな角度）→ 勝者 → 大型ビジョンの順位表 と見せてから、結果の画面へ
//  どの場面もタップでつぎへ進める
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
import { M, sampleAt } from './racer.js';
import { fmt, EVENTS } from './ui.js';
import { FINISH_Z, laneX, HALF } from './track.js';
import { RECORDS as REC } from './records.js';
import { nameVoice } from './voice.js';
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, mix = (a, b, k) => a + (b - a) * k;

/** 記録につける印：WR=世界記録 NR=日本記録 PB=自己ベスト */
export function tagsOf(E, r) {
  if (r.rec == null) return []; if (r.id === 'rw') return ['WR']; if (r.id === 'rj') return ['NR']; const g = E.cfg.recm?.g || 'm', q = REC[E.cfg.ev]?.[g], s = E.unit === 'm' ? -1 : 1, a = []; if (q && !r.ids) { if (s * (r.rec - q.w.v) < 0) a.push('WR'); else if (s * (r.rec - q.j.v) < 0) a.push('NR'); } if (r.pbNew) a.push('PB'); return a;
}
/** 順位の1行 → その選手（リレーはアンカー） */
const who = (E, row) => E.teams ? E.teams.find(T => T.id === row.id)?.legs[3] ?? E.cpu.find(T => T.id === row.id)?.R[1] : E.byId.get(row.id);

/** 飛んだ道すじを、光る線で見せる */
class Trail {
  constructor(sc) { const n = this.n = 44, g = this.g = new THREE.BufferGeometry(), I = []; this.p = Array.from({ length: n }, () => V(0, 0, 0)); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 8), 4)); for (let i = 0; i < n - 1; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(I); this.m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })); this.m.frustumCulled = false; this.m.renderOrder = 5; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), q = x.createRadialGradient(32, 32, 2, 32, 32, 32); q.addColorStop(0, 'rgba(255,255,255,1)'); q.addColorStop(.25, 'rgba(255,190,60,.95)'); q.addColorStop(1, 'rgba(255,90,0,0)'); x.fillStyle = q; x.fillRect(0, 0, 64, 64); this.s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, toneMapped: false })); this.s.renderOrder = 6; sc.add(this.m, this.s); }
  /** f(u)=u のときの場所、0〜u まで描く */
  set(f, u, cam) { const { n, p } = this, P = this.g.attributes.position, C = this.g.attributes.color, d = V(0, 0, 0), e = V(0, 0, 0), w = V(0, 0, 0); for (let i = 0; i < n; i++) p[i].copy(f(u * i / (n - 1))); for (let i = 0; i < n; i++) { d.copy(p[Math.min(n - 1, i + 1)]).sub(p[Math.max(0, i - 1)]); e.copy(cam.position).sub(p[i]); const D = e.length(); w.crossVectors(d, e); if (w.lengthSq() < 1e-9) w.set(0, 1, 0); w.normalize().multiplyScalar(D * .0046 * (cam.aspect < 1 ? 1.5 : 1)); P.setXYZ(i * 2, p[i].x + w.x, p[i].y + w.y, p[i].z + w.z); P.setXYZ(i * 2 + 1, p[i].x - w.x, p[i].y - w.y, p[i].z - w.z); const k = i / (n - 1), a = .15 + .8 * k * k; for (const j of [0, 1]) C.setXYZW(i * 2 + j, 1, .50 - .22 * k, .06, a); } P.needsUpdate = C.needsUpdate = true; const q = p[n - 1], D = cam.position.distanceTo(q); this.s.position.copy(q); this.s.scale.setScalar(D * .032); this.m.visible = this.s.visible = true; }
  hide() { this.m.visible = this.s.visible = false; }
  dispose() { this.m.removeFromParent(); this.s.removeFromParent(); this.g.dispose(); this.m.material.dispose(); this.s.material.map.dispose(); this.s.material.dispose(); }
}

// ───────── リプレイの場面 ─────────
/** 場面：t0〜t1=競技の時刻 k=再生の速さ cam=カメラ cap=説明 val=記録の表示 */
function shots(E, row, r) {
  const L = (p, q, f) => E.look(p, q, f), U = (T, a, b) => smooth(a, b, T);
  // ── 走る種目：ゴールの前後 ──
  if (E.tGun != null) {
    const T = E.tGun + row.raw, N = E.repLen ?? E.len ?? 400, back = r.hist.length ? T - r.hist[0].T : 0; if (back < .9 || r.hist[r.hist.length - 1].T < T + .15) return []; const X = E.repX ?? -41.2, z = t => { E.place(r, r.at(t)); return r.ath.group.position; }, near = (q, t) => { const s = q.at(t); return Math.abs(s.d - N) < 46 ? s : null; }, val = t => t < T ? fmt(Math.max(0, t - E.tGun), 's') : fmt(row.rec, 's'), hit = t => t >= T, A = [];
    if (back > 2) A.push({ t0: T - Math.min(back, 2.35), t1: T + .22, k: t => mix(.80, .46, U(t, T - 1.1, T - .1)), pose: near, val, hit, cap: '正面から', cam: t => { const p = z(t); L(V(X + .5, 1.12, FINISH_Z + 17), V(mix(p.x, X, .35), 1.12, p.z), 13 + 3 * U(t, T - 1.6, T)); E.focus.set(X, 0, p.z); } });
    const nx = E.fr?.filter(q => q.rec != null)[1], ex = clamp(nx ? nx.raw - row.raw + .22 : .5, .5, 1.05); A.push({ t0: T - Math.min(back, .95), t1: T + ex, k: t => t < T + .18 ? mix(.60, .25, U(t, T - .45, T - .12)) : .45, pose: near, val, hit, cap: 'フィニッシュ', cam: t => { const p = z(t), u = U(t, T - 1.05, T + .6), q = E.repSide || 1; L(V(X + q * (6.1 + u * .6), .60 + u * .45, FINISH_Z + 2.9 - u * 1.1), V(X, 1.02, Math.min(p.z, FINISH_Z + 1.1) - .35), 37); E.focus.set(X, 0, p.z); } }); return A;
  }
  // ── フィールド種目：いちばん良かった試技 ──
  const c = r.clip; if (!c?.hist.length) return []; const H = c.hist, pose = (q, t) => q === r ? sampleAt(H, t) : r.B ? null : { m: M.CLAP, d: q.B ? -1 : 0, v: 0, ph: .06, dr: 0, fat: 0, u: 0, t: t + q.ix, x: 0, lean: 0, w: 0 }, P = t => { E.place(r, sampleAt(H, t)); return r.ath.group.position.clone(); }, when = (f, a = -1e9) => H.find(q => q.T > a && f(q))?.T, x = E.laneOf(r), ev = E.cfg.ev, done = t => fmt(row.rec, 'm'), S = { pose, clip: c, r }, me = () => r.ath.group.position;
  if (ev === 'lj' || ev === 'tj') {
    const a = when(q => q.m === (ev === 'lj' ? M.LJ_AIR : M.TJ)), j = ev === 'lj' ? a : when(q => q.m === M.TJ && q.x === 2), b = when(q => q.m === M.LJ_LAND, j); if (!a || !b) return []; const p1 = P(b), z0 = P(a).z, val = t => { if (t >= b) return done(); const d = P(t).z - z0; return d > .3 ? fmt(Math.min(row.rec - .01, d + .7), 'm') : ''; }, hit = t => t >= b;
    return [{ ...S, t0: Math.max(H[0].T, a - .95), t1: b + .25, k: t => t < a ? .95 : ev === 'lj' ? .45 : .78, val, hit, cap: '横から', cam: t => { const p = me(); L(V(p.x - 5.4, 1.15, p.z + 1.1 + .8 * U(t, a, b)), V(p.x, 1.0, p.z + .35), 42); E.focus.copy(p); } },
      { ...S, t0: j - .20, t1: b + .42, k: t => t > b ? .55 : mix(.70, .40, U(t, j, j + .15)), val, hit, cap: '正面から', cam: t => { const p = me(); L(V(p1.x + 1.0, .50 + .25 * U(t, j, b), p1.z + 5.6), V(mix(p.x, p1.x, .3), .95, p.z + .4), 34); E.focus.copy(p); } }];
  }
  if (ev === 'hj') {
    const a = when(q => q.m === M.HJ), b = when(q => q.m === M.HJ_LIE, a); if (!a || !b) return []; const h = c.h, Z = E.Z, val = done, hit = t => t > a + (b - a) * .55;
    return [{ ...S, t0: Math.max(H[0].T, a - .8), t1: b + .18, k: t => t < a - .1 ? 1 : .55, val, hit, cap: 'マット側から', cam: t => { const p = me(); L(V(x + 1.9 - .5 * U(t, a, b), 1.15, Z + 5.3), V(mix(x, p.x, .35), h * .70, Z), 46); E.focus.copy(p); } },
      { ...S, t0: a + (b - a) * .10, t1: a + (b - a) * .92, k: .36, val, hit, cap: 'バーの高さ', cam: t => { const p = me(), u = (t - a) / (b - a); L(V(x - 1.95 + u * .25, h + .36, Z + 2.15 - u * .45), V(x + .30, h - .08, Z - .05), 48); E.focus.copy(p); } }];
  }
  if (ev === 'pv') {
    const a = when(q => q.m === M.PV), f = when(q => q.m === M.PV_FALL, a), b = when(q => q.m === M.HJ_LIE, f); if (!a || !b) return []; const h = c.h, Z = E.Z, val = done, hit = t => t > f, sd = x >= (E.cx || 0) ? 1 : -1, y = t => { const s = sampleAt(H, t); return s.m === M.PV ? mix(1.2, h, smooth(.1, .95, s.u)) : s.m === M.PV_FALL ? mix(h, .9, s.u * s.u) : 1.1; };
    return [{ ...S, t0: Math.max(H[0].T, a - .6), t1: b + .15, k: t => t < a ? 1 : t < f ? .78 : 1.1, val, hit, cap: '横から', cam: t => { const p = me(), Y = y(t); L(V(x + sd * (6.2 - .5 * U(t, a, f)), mix(1.35, h * .50, U(t, a, f)), Z - 5.2 + 2.6 * U(t, a - .8, f)), V(p.x, mix(1.4, Y, .82), mix(p.z, Z, .3)), 58); E.focus.copy(p); } },
      { ...S, t0: a + (f - a) * .56, t1: f + (b - f) * .42, k: .36, val, hit, cap: 'バーの上', cam: t => { const p = me(); L(V(x + 2.7 - .8 * U(t, a, b), h + .95, Z + 4.6), V(x - .1, h - .12, Z - .1), 46); E.focus.copy(p); } }];
  }
  // 投げる種目
  const F = c.fl, T0 = c.f0, T1 = F && T0 + F.T; if (!F) return []; const val = t => t >= T1 ? done() : t > T0 ? fmt(row.rec * clamp((t - T0) / F.T, 0, .999), 'm') : '', hit = t => t >= T1, big = ev === 'ht' || ev === 'jav', end = V(F.x1 ?? F.x, 0, F.z1 ?? F.z + F.R), run = ev === 'jav';
  return [{ ...S, t0: Math.max(H[0].T, T0 - (ev === 'ht' ? 2.3 : 1.45)), t1: T0 + .42, k: t => ev === 'ht' && t < T0 - .5 ? .85 : t < T0 - .35 ? .62 : .30, val, hit, cap: run ? '横から' : '円の前から', cam: t => { const p = me(), k = U(t, T0 - 1.4, T0 + .4); if (run) L(V(p.x - 4.9, 1.25, p.z + 2.0), V(p.x, 1.25, p.z + .3), 42); else if (ev === 'ht') L(V(x - 4.6 + k, 1.55, E.Z + 7.4), V(x, 1.35, E.Z + .2), 36); else L(V(x + 3.3 - k * .7, 1.30, E.Z + 4.4), V(x, 1.25, E.Z + .1), 36); E.focus.copy(p); } },
    { ...S, t0: big ? Math.max(T0 + .1, T1 - 2.5) : T0 + .05, t1: T1 + .55, k: t => t > T1 - .25 ? .5 : big ? 1 : .7, val, hit, cap: '落ちる所', cam: (t, o) => { const q = o || end, k = U(t, T1 - 1.5, T1), s = big ? 2.4 : 1; L(V(end.x + 2.6 * s, mix(1.6 * s, .65 * s, k), end.z + 4.6 * s), V(mix(q.x, end.x, .2), Math.max(.1, q.y), q.z), big ? 44 : 40); E.focus.copy(end); } }];
}

export class Show {
  /** done=演出のあとに呼ぶ（結果の画面を出す） */
  constructor(E, rows, done) {
    const A = this.app = E.app; Object.assign(this, { E, rows, done, ui: E.ui, snd: E.snd, i: -1, age: 0, s: null, cut: 0 }); E.rep = true; E.view = 'tv'; E.labels = false; E.v = 0; E.zone = 0; E.blur = 0; E.act = null; E.ui.msg(''); E.ui.hud(false); A.post.u.uDirt.value = 0; for (const r of E.racers) if (r.label) r.label.visible = false; if (A.world.clockG) A.world.clockG.visible = false;
    const kp = A.keepResult(E, rows); if (kp.pb && kp.me) kp.me.pbNew = true;
    const q = E.cfg.recm; if (q) for (const r of rows) { const z = r.id === 'rw' ? q.w : r.id === 'rj' ? q.j : null; if (z) r.tvName = z.n.split(/[（）]/)[0]; } this.top = rows.filter(r => r.rec != null); const f = this.top[0], w = this.win = f && who(E, f); let S = []; if (w?.ready) { try { S = shots(E, f, w).map(s => ({ ...s, type: 'rep', row: f })); } catch (e) { console.warn('replay', e); } }
    const pub = A.R.pub; if (A.opt.show === 'short') this.steps = S.slice(-1); else { this.steps = pub ? S.slice(-1) : [...S]; if (w?.ready) this.steps.push({ type: 'hero', T: pub ? 3 : 3.7 }); if (f) this.steps.push({ type: 'board', T: (pub ? 2.6 : 3.3) + Math.min(8, rows.length) * .17 }); }
    A.input.raw = null; A.input.on = e => { if (e.k === 'down' || e.k === 'jump') this.next(false); }; this.ui.tv({ skip: () => this.finish() }); this.next(true); if (S.length) this.snd.say('rep', { cut: true });
  }
  name(r) { return r.tvName || r.name; }
  next(auto) {
    if (this.over || this.cut > 0 || (!auto && this.age < .4)) return; const a = this.s, b = this.steps[this.i + 1]; if (!b) return this.finish(); if (a && a.type === 'rep' && b.type === 'rep') return this.enter(); this.cut = .30; this.ui.wipe(b.type === 'rep' ? 'REPLAY' : ''); this.snd.whoosh(.45, .55);
  }
  enter() {
    const s = this.s = this.steps[++this.i], E = this.E, U = this.ui; this.age = 0; if (!s) return; this.shut = false; U.bug(s.type === 'rep' ? s.cap : null); if (E.fg) E.fg.visible = s.type !== 'rep'; if (s.type !== 'rep') this.tr?.hide(); if (s.type !== 'board') this.app.boardShow = null;
    if (s.type === 'rep') { s.tau = s.t0; if (s.clip && s.r.B) E.setBar(s.r, s.clip.h, true); if (E.poles) { s.r.pf = 0; s.r.pL = s.clip.pL; } U.l3({ rank: s.row.rank, name: this.name(s.row), sub: EVENTS[E.cfg.ev].name, rec: '', col: s.row.col, mini: 1 }); }
    if (s.type === 'hero') { this.setHero(); const f = this.top[0]; U.l3({ rank: 1, name: this.name(f), sub: `${EVENTS[E.cfg.ev].name}　優勝`, rec: fmt(f.rec, E.unit), tags: tagsOf(E, f), own: f.id === 'rw' || f.id === 'rj', col: f.col }); this.snd.roarHit(1); this.app.world.startWave(); this.app.confetti(this.win); this.app.world.flash.value = 1; this.snd.say(['win', this.win.info && !E.teams ? nameVoice(this.win.info, E.net.id) : []], { cut: true }); }
    if (s.type === 'board') { U.l3(null); const L = this.rows, i0 = L.findIndex(r => r.id === E.net.id || r.ids?.includes(E.net.id)); this.brow = E.cam.aspect < 1 && L.length > 4 ? [...L.slice(0, 3), L[Math.max(3, i0)]] : L; this.app.boardShow = { rows: this.brow, E, t: 0, tags: r => tagsOf(E, r), name: r => this.name(r) }; this.app.drawScreen(); this.snd.whoosh(.3, .8); }
  }
  // ── 勝者 ──
  setHero() { const E = this.E, r = this.win, ev = E.cfg.ev; let x, z, yaw = 0; if (E.tGun != null) { x = laneX(4.5); z = FINISH_Z + 7; } else if (r.B) { x = E.laneOf(r); z = E.Z - 3.4; yaw = Math.PI; } else if (E.fpos) { x = E.laneOf(r); z = E.Z + 3.2; } else { x = E.laneOf(r); z = E.z0 + 31; } this.sp = { x, z, yaw }; for (const q of E.racers) { if (q.jav) q.jav.visible = false; if (q.fly) q.fly.visible = false; if (q.baton) q.baton.visible = false; if (q.pole) q.pole.visible = false; E.hold?.(q, false); } this.pals = this.top.slice(1, 3).map(q => who(E, q)).filter(q => q?.ready); this.ht = 0; }
  heroStep(dt) {
    const E = this.E, { x, z, yaw } = this.sp, t = this.ht += dt, fx = Math.sin(yaw), fz = Math.cos(yaw), put = (r, a, b, m, k) => { r.ath.group.visible = true; r.ath.place(x + fz * a + fx * b, z - fx * a + fz * b, yaw + k); r.pose({ m, t: t + (r.ix || 0), d: 0, v: 0, ph: .06, dr: 0, fat: 0, u: 0, x: 0, lean: 0, w: 0 }, dt, { noBlend: t <= dt * 1.5 }); r.ath.setPOV(false); }; for (const r of E.racers) if (r.ready) r.ath.group.visible = false; put(this.win, 0, 0, t < 1.25 ? M.FIST : M.WIN, 0); this.pals.forEach((r, i) => put(r, i ? -1.35 : 1.3, -2.1 - i * .4, M.CLAP, i ? .3 : -.3));
    const u = smooth(0, 4.5, t), w = t * .06, a = (-30 + 52 * u + w * 20) * Math.PI / 180, d = mix(3.7, 2.55, smooth(0, 2.6, t)), sx = Math.sin(yaw + a), sz = Math.cos(yaw + a), port = E.cam.aspect < 1; E.look(V(x + sx * d, mix(.75, 1.42, u), z + sz * d), V(x, port ? 1.22 : 1.30, z), 37); E.focus.set(x, 0, z);
  }
  // ── 大型ビジョン ──
  boardStep(dt) {
    const E = this.E, t = this.age, k = smooth(0, 1.7, t), B = this.app.boardShow, d = mix(74, 45, k), as = E.cam.aspect, zb = HALF + 74, f = 2 * Math.atan(Math.max(18.7 / as, 7.4) / d) * 57.3; E.look(V(mix(16, 0, k), mix(5, 21, k), zb - d), V(0, mix(24, 28.6, k), zb), (as < 1 ? 1 / 1.5 : 1) * Math.min(100, f * mix(1.25, 1, k))); E.focus.set(0, 0, zb - d + 20); if (B) { B.t += dt; const n = clamp(Math.floor((t - .75) / .17), 0, this.brow.length); if (n !== B.n || t - (B.dt || 0) > .09 && t < 3.2) { if (n > (B.n || 0)) this.snd.tick?.(false); B.n = n; B.dt = t; this.app.drawScreen(); } }
  }
  repStep(dt) {
    const E = this.E, s = this.s, k = typeof s.k === 'function' ? s.k(s.tau) : s.k, h = dt * k; s.tau += h; const t = Math.min(s.tau, s.t1); let o = null; for (const r of E.racers) { if (!r.ready) continue; const q = s.pose(r, t); r.ath.group.visible = !!q; if (!q) continue; if (E.poles) Object.assign(r.S, q); E.place(r, q); r.pose(q, 0, { noBlend: true }); r.ath.setPOV(false); }
    const c = s.clip; if (c) { const r = s.r; if (r.B) { r.B.fall = null; r.B.m.position.set(E.laneOf(r), c.h, E.Z); r.B.m.rotation.set(0, 0, 0); } if (E.poles) E.poles(h); if (c.fl) { const on = t >= c.f0; if (r.jav) r.jav.visible = !on; E.hold?.(r, !on); r.fly.visible = on; if (on) { const u = clamp((t - c.f0) / c.fl.T, 0, 1), p = E.fpos ? E.fpos(c.fl, u) : 0; E.show(r, c.fl, u, p); o = r.fly.position; } } }
    if (c?.fl && this.tr && t < c.f0) this.tr.hide();
    s.cam(t, o); if (o && c?.fl) { const F = c.fl, q = this._tp ||= V(0, 0, 0); (this.tr ||= new Trail(E.scene)).set(E.fpos ? u => E.fpos(F, u, q) : u => { const k = E.path(F, u); return q.set(F.x, k.y, k.z); }, clamp((t - c.f0) / F.T, 0, 1), E.cam); } this.ui.l3val(s.val(t), s.hit(t)); if (s.hit(t) && !this.shut) { this.shut = true; this.app.world.flash.value = .8; if (E.tGun != null) this.snd.roarHit(.6); } if (s.tau >= s.t1) this.next(true);
  }
  tick(dt) {
    const E = this.E; this.age += dt; E.v = 0; E.crowd = this.s?.type === 'hero' ? .95 : .62; if (this.cut > 0) { this.cut -= dt; if (this.cut <= 0) { this.cut = 0; if (this.over) { this.done(); this.ui.tv(null); if (this.win?.ready && this.app.opt.show !== 'short') { this.setHero(); this.ht = 3; this.bg = true; } } else this.enter(); } }
    if (this.over && !this.cut) { if (this.bg) { this.heroStep(dt * .5); this.app.boardShow ||= null; } return; } const s = this.s; if (!s) return; if (s.type === 'rep') return this.repStep(dt); if (s.type === 'hero') this.heroStep(dt); else this.boardStep(dt); if (this.age > s.T) this.next(true);
  }
  dispose() { this.tr?.dispose(); this.tr = null; }
  finish() { if (this.over) return; this.tr?.hide(); this.over = true; this.app.input.on = null; this.cut = .30; this.ui.wipe(''); this.snd.whoosh(.4, .5); this.ui.bug(null); }
}
