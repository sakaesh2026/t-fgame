// ev_steeple.js  1000m障害：800m走のかけひきに、障害10台（うち水濠2回）が加わる
import * as THREE from '../vendor/three.min.js';
import { Run800 } from './ev_800.js';
import { V, M, smooth, clamp } from './race.js';
import { BARS, TAKE, LAND, WLAND, BARW } from './pack.js';
import { judgeOf } from './engine.js';
import { canvasTex, FONT } from './textures.js';
import { open } from './track.js';
const OUT = {}, HB = .914, PL = 3.66, CO = BARW / 2 - .10, DROPS = 260;      // 障害の高さ・水濠の長さ・障害のまん中（内側の線から）

export class Steeple extends Run800 {
  constructor(app, cfg) { super(app, cfg); this.limit = 290000; this.jn = [0, 0, 0, 0]; this.grp = new THREE.Group(); this.scene.add(this.grp); this.late = []; }
  get runKey() { return 'runsSc'; }
  title() { return ['1000m障害', '障害10台のうち、2回は水濠。黄色い帯が線に来たらジャンプ', 'fsc']; }
  get splitAt() { return [[400, 200, null, ''], [800, 600, null, '　ラスト1周！'], [1000, 800, 'last200', '　残り200m']]; }
  tipList() { return [[206, '左の指を左右にすべらせて、位置を取る'], [262, '右の指を上下にすべらせて、ペースを変える'], [330, '前の選手のすぐ後ろは、風よけで体力が減りにくい'], [396, 'もうすぐ最初の障害。まん中のボタンでジャンプ'], [470, 'タイミングが合うほど、速さと体力が落ちない'], [622, 'つぎは水濠。遠くまで跳ぶと、速く抜けられる'], [700, '体力の表示が「もたない」なら、ペースを落とす'], [860, '前がつまったら、少し下がって外から抜こう'], [1010, 'つぎの水濠をこえたら、最後の直線']]; }
  async load() { await super.load(); this.build(); }
  // ── 障害と水濠 ──
  /** コースにそって曲がった四角（s0〜s1、内側から o0〜o1） */
  strip(s0, s1, o0, o1, y, mat, n = 8) { const P = [], U = [], I = []; for (let i = 0; i <= n; i++) for (const k of [0, 1]) { open(s0 + (s1 - s0) * i / n, k ? o1 : o0, OUT); P.push(OUT.x, y, OUT.z); U.push(k, i / n); } for (let i = 0; i < n; i++) { const a = i * 2; I.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; g.setIndex(I); g.computeVertexNormals(); } const m = new THREE.Mesh(g, mat); m.receiveShadow = true; return m; }
  build() {
    const tex = (a, b, t) => canvasTex(512, 32, (g, W, H) => { for (let i = 0; i < 8; i++) { g.fillStyle = i & 1 ? b : a; g.fillRect(i * W / 8, 0, W / 8 + 1, H); } if (t) { g.fillStyle = '#fff'; g.font = `900 ${H * .8}px "Arial Narrow",${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, W / 2, H * .54); } });
    const S = o => new THREE.MeshStandardMaterial({ roughness: .55, ...o }), beam = S({ map: tex('#ffd21f', '#14181f') }), beamW = S({ map: tex('#e8372c', '#ffffff') }), leg = S({ color: '#e9edf1', metalness: .35, roughness: .4 }), box = (g, w, h, l, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; g.add(b); return b; }, flat = { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -2 };
    for (const b of BARS.slice(0, 5)) {
      const g = new THREE.Group(), w = b.w ? 3.66 : 3.94; open(b.s, CO, OUT); g.position.set(OUT.x, 0, OUT.z); g.rotation.y = OUT.yaw; box(g, w, .127, .127, 0, HB - .0635, 0, b.w ? beamW : beam);
      if (b.w) { for (const x of [-1.62, 0, 1.62]) box(g, .10, HB - .12, .10, x, (HB - .12) / 2, 0, leg); for (const k of [0, 1]) { const p = new THREE.Mesh(new THREE.PlaneGeometry(3.1, .34), new THREE.MeshStandardMaterial({ map: canvasTex(640, 70, (c, W, H) => { c.fillStyle = '#0d5fae'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.font = `900 ${H * .72}px "Arial Narrow",${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('T&F GAME   水濠   T&F GAME', W / 2, H * .54, W * .94); }), roughness: .6 })); p.position.set(0, .52, k ? .065 : -.065); p.rotation.y = k ? 0 : Math.PI; g.add(p); } }
      else for (const x of [-1.72, 1.72]) { box(g, .09, HB - .10, .07, x, (HB - .10) / 2, 0, leg); box(g, .09, .07, 1.25, x, .035, .28, leg); }
      const parts = [g]; if (b.w) {
        const nz = this.world.noise.clone(); nz.repeat.set(1.2, 1.6); nz.needsUpdate = true; this.wn = nz; const wm = S({ color: '#2a8fc9', roughness: .16, bumpMap: nz, bumpScale: 2.6, map: canvasTex(16, 128, (c, W, H) => { const q = c.createLinearGradient(0, H, 0, 0); q.addColorStop(0, '#3f7fa8'); q.addColorStop(.55, '#9fd3ea'); q.addColorStop(1, '#e6f6fb'); c.fillStyle = q; c.fillRect(0, 0, W, H); }), ...flat });
        parts.push(this.strip(b.s - .02, b.s + PL + .14, CO - PL / 2 - .12, CO + PL / 2 + .12, .012, S({ color: '#f4f6f7', ...flat })), this.strip(b.s + .10, b.s + PL, CO - PL / 2, CO + PL / 2, .017, wm));
      }
      for (const p of parts) this.grp.add(p); if (b.s % 400 > 200) for (const p of parts) { p.visible = false; this.late.push(p); }        // 最初の半周は、水濠とホームストレートの障害を置かない
    }
    const m = this.dm = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.016, 0), new THREE.MeshStandardMaterial({ color: '#dff3ff', roughness: .12, emissive: '#5d93b5', emissiveIntensity: .35 }), DROPS); m.frustumCulled = false; this.grp.add(m); this.dp = Array.from({ length: DROPS }, () => ({ t: 9 })); this.di = 0; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < DROPS; i++) m.setMatrixAt(i, z);
  }
  /** 水しぶき */
  spray(x, z, yaw, k, v) { for (let i = 0, n = Math.round(34 + 46 * k); i < n; i++) { const d = this.dp[this.di = (this.di + 1) % DROPS], a = Math.random() * 6.283, r = .5 + Math.random() * 1.6 * k, f = v * (.25 + Math.random() * .5); Object.assign(d, { t: 0, x: x + Math.cos(a) * .15, y: .06, z: z + Math.sin(a) * .15, u: Math.cos(a) * r + Math.sin(yaw) * f, w: Math.sin(a) * r + Math.cos(yaw) * f, v: 1.4 + Math.random() * (2.2 + 1.8 * k), s: .5 + Math.random() * 1.1 }); } this.dl = 1.6; }
  sprayStep(dt) { if (!(this.dl > 0)) return; this.dl -= dt; const q = this._m4 ||= new THREE.Matrix4(); this.dp.forEach((d, i) => { if (d.t > 1.5) { this.dm.setMatrixAt(i, q.makeScale(0, 0, 0)); return; } d.t += dt; d.v -= 9.8 * dt; d.x += d.u * dt; d.y += d.v * dt; d.z += d.w * dt; if (d.y < 0) d.t = 9; q.makeScale(d.s, d.s * 1.5, d.s).setPosition(d.x, d.y, d.z); this.dm.setMatrixAt(i, q); }); this.dm.instanceMatrix.needsUpdate = true; }
  begin() { super.begin(); this.ui.one(true); document.querySelector('#hud').classList.add('sc'); }
  // ── ジャンプ ──
  input(e) {
    if (e.k === 'jump' && this.view === 'pov' && this.my && this.going && !this.fin && this.B.bar) { if (e.side === 2) { this.ui.padDown(2, true); this.hop(clamp((e.t - this.app.frameT) / 1000, -.05, .05)); } return; } super.input(e);
  }
  hop(off) { const B = this.B, E = this.tap, tb = B.toBar, U = this.ui; if (tb == null || B.jq != null) return; const err = off - tb - E.L.v; if (err < -.42) return; const ea = this.app.opt.easy, j = judgeOf(err, ea); if (Math.abs(err) < .16) E.learn(err); this.jn[j]++; U.judge(j, 2, null, err); if (j) { this.snd.tap(j); this.app.vib(16); } B.jq = ea ? Math.max(1, j) : j; if (tb <= 0) B.jump(B.jq); }
  /** 1コマごと：ふみきりの場所に来たら跳ぶ。押していなければ、障害に足をかけて越える */
  barStep(B) { const tb = B.toBar; if (tb == null) return; if (B.jq != null) { if (tb <= 0) B.jump(B.jq); } else if (tb < -.10 - Math.max(0, this.tap.L.v)) { const ea = this.app.opt.easy; if (!ea) { this.jn[0]++; this.ui.judge(0, 2, 'おそい'); } B.jump(ea ? 1 : 0); } }
  barEvt(B) {
    const { k, b, j } = B.evt; B.evt = null; const E = this.tap, S = this.snd; if (k === 'up') { S.step(1, 11, true, 0, 1.4); S.whoosh(.45, .35); this.pov.hit(j ? .3 : .9); if (!j) { S.thud(.8); this.app.vib(60); this.ui.flash(b.w ? '足をかけて、水の中へ…' : 'ひっかかった！<small>障害に足をかけて越える</small>', 900); } else if (b.w) S.thud(.35); return; }
    S.step(0, b.w ? 8 : 11, true, 0, 1.4); this.pov.hit(b.w ? .7 : .45); this.app.vib(b.w ? 45 : 25); if (this.kick) { E.ph = Math.floor(E.ph) + 1.02; E.credited = Math.floor(E.ph * 2) + 1; } if (b.w) { S.splash([1.2, 1, .8, .6][j]); this.app.post.u.uDC.value.set(.80, .92, 1); this.app.post.u.uDirt.value = [.9, .75, .5, .32][j]; if (j === 3) this.ui.flash('水濠クリア！', 700); }
  }
  /** 最後の直線：左右タップのあいだに、もう1台 */
  barNote(B) { const tb = B.toBar; if (tb == null || tb > 3) { this.ui.jump(null); return null; } this.ui.jump('ジャンプ', tb < .06); return { id: 4, s: 2, x: 'ジャンプ', t: tb }; }
  startKick() { this.ui.one(false); super.startKick(); this.ui.flash('ラストスパート！<small>左右タップ＋最後の障害</small>', 1500); }
  show(B, u, g, oth) {
    super.show(B, u, g, oth); const U = this.ui; if (this.kick) return; const b = B.bar, tb = B.toBar; if (!b || B.s < 385) { U.jump(null); return; } U.jump(b.w ? '水濠ジャンプ' : 'ジャンプ', tb != null && tb < .06); U.notes(tb != null && tb < 1.4 ? [{ id: b.i, s: 2, x: b.w ? '水濠！' : 'ジャンプ', t: tb }] : null); const d = b.s - B.s; if (b.w && d < 48 && d > 5) U.eye(`水濠まで ${d.toFixed(0)}m`, d < 16, 'plain');
  }
  // ── 進行 ──
  update(dt) {
    super.update(dt); if (this.t < -50) return; this.sprayStep(dt); if (this.wn) this.wn.offset.set(Math.sin(this.t * .7) * .06, this.t * .05 % 1);
    if (this.late.length && this.racers.every(r => r.S.d > 392 || r.S.v < 1 && this.t > this.tGun + 90) && (!this.my || this.my.S.d > 392)) { for (const p of this.late) p.visible = true; this.late = []; }
    for (const r of this.racers) { const m = r.S.m; if (r.pm === M.WJ && m !== M.WJ && r.ready) { const p = r.ath.group.position; this.spray(p.x, p.z, r.ath.group.rotation.y, r.me ? .9 : .7, r.S.v); if (!r.me && this.my) { const d = Math.hypot(r.S.o - this.my.S.o, r.S.d - this.my.S.d); if (d < 14) this.snd.splash(.5 * (1 - d / 14)); } } r.pm = m; }
  }
  /** 記録ペースの選手：障害の場所に来たら跳ぶ */
  paceBar(s) { for (const b of BARS) { const a = b.s - TAKE, e = b.s + (b.w ? WLAND[3] : LAND); if (s.d > a && s.d < e) { s.m = b.w ? M.WJ : M.HURDLE; s.u = (s.d - a) / (e - a); s.ph = .02; return; } } }
  stats() { const n = this.jn, a = [['ジャンプ', `PERFECT ${n[3]}・GOOD ${n[2]}`], ['ミス', n[0] + '回']]; return [...a, ...super.stats().filter(x => !/周目/.test(x[0]))]; }
  camera(dt) { super.camera(dt); if (this.view === 'pov' && this.B?.air && !this.fin) { const a = this.B.air; this.cam.position.y += (a.b.w ? .05 : .10) * Math.sin(Math.PI * a.u); } }
  dispose() { super.dispose(); this.app.post.u.uDC.value.set(.62, .50, .34); this.app.post.u.uDirt.value = 0; this.grp.removeFromParent(); this.grp.traverse(o => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); }
}
