// ─────────────────────────────────────────────────────────────
//  main.js  アプリ本体（画面の切りかえ・部屋の管理・描画ループ）
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
import { World, THEMES } from './world.js';
import { Post } from './post.js';
import { Pov } from './pov.js';
import { Input } from './input.js';
import { Sound, IOS } from './audio.js';
import { CPU_NAMES } from './voice.js';
import { Net } from './net.js';
import { UI, EVENTS, STAMPS, $, fmt } from './ui.js';
import { COLORS, PICK, KIT, Racer, M } from './racer.js';
import { RECORDS, versus } from './records.js';
import { FONT, canvasTex } from './textures.js';
import { FINISH_Z, laneX, LANES } from './track.js';
import { rng } from './rng.js';
import { Rank, okName } from './rank.js';
import { CAST, TYPES, okType } from './cast.js';
import { Sprint } from './ev_sprint.js';
import { LongJump } from './ev_longjump.js';
import { Javelin } from './ev_javelin.js';
import { Relay } from './ev_relay.js';
import { Walk } from './ev_walk.js';
import { Run800 } from './ev_800.js';
import { TripleJump } from './ev_triple.js';
import { HighJump } from './ev_high.js';
import { PoleVault } from './ev_pole.js';
import { Steeple } from './ev_steeple.js';
import { Motion } from './motion.js';
import { Shot } from './ev_shot.js';
import { Hammer } from './ev_hammer.js';

CanvasRenderingContext2D.prototype.roundRect ||= function (x, y, w, h) { this.rect(x, y, w, h); };
const VER = 6, KEY = 'tfgame';
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(KEY + k) || '{}') }; } catch { return { ...d }; } };
const save = (k, v) => { try { localStorage.setItem(KEY + k, JSON.stringify(v)); } catch { } };
const pickN = a => a[Math.random() * a.length | 0];
const HOME = 'nagai';     // メニューの背景にする競技場
// ランダム対戦で、ニックネームが使えない言葉だったときの名前：番号から自動でつける
const PC = ['あかい', 'あおい', 'しろい', 'くろい', 'きんの', 'ぎんの', 'みどり', 'むらさき'], PA = ['チーター', 'タカ', 'ウサギ', 'ツバメ', 'ダチョウ', 'トラ', 'オオカミ', 'キツネ', 'シカ', 'ペガサス', 'ライオン', 'ハヤブサ'];
const pubName = id => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return PC[h % 8] + PA[(h >>> 5) % 12]; };
/** だれかと対戦で見せる名前 */
const pubShow = (name, id) => okName(String(name ?? '').trim()) ? String(name).trim().slice(0, 8) : pubName(id), AUTO = /^(はやて|つばさ|ひかり|いなずま|かぜ|すばる)\d{2}$/;
const PUB_EV = ['100', '110h', '800', 'lj', 'walk', 'jav', 'sc', 'tj', 'hj', 'pv', 'sp', 'ht'];
const CLS = { '100': Sprint, '110h': Sprint, lj: LongJump, jav: Javelin, relay: Relay, walk: Walk, '800': Run800, sc: Steeple, tj: TripleJump, hj: HighJump, pv: PoleVault, sp: Shot, ht: Hammer };
/** 混成競技の得点表（男子十種競技の計算式） */
const SCORE = { '100': r => 25.4347 * Math.max(0, 18 - r) ** 1.81, '110h': r => 5.74352 * Math.max(0, 28.5 - r) ** 1.92, lj: r => .14354 * Math.max(0, r * 100 - 220) ** 1.4, jav: r => 10.14 * Math.max(0, r - 7) ** 1.08, relay: r => 25.4347 * Math.max(0, 18 - (r / 4 + .35)) ** 1.81, '800': r => .11193 * Math.max(0, 235 - r) ** 1.88, walk: r => .09 * Math.max(0, 230 - r) ** 1.88, sc: r => .11193 * Math.max(0, 290 - r) ** 1.88,
  hj: r => .8465 * Math.max(0, r * 100 - 75) ** 1.42, pv: r => .2797 * Math.max(0, r * 100 - 100) ** 1.35, tj: r => .14354 * Math.max(0, r * 47.5 - 220) ** 1.4, sp: r => 51.39 * Math.max(0, r - 1.5) ** 1.05, ht: r => 13.0449 * Math.max(0, r - 7) ** 1.05 };

class App {
  constructor() {
    this.opt = load('opt', { easy: false, shake: 1, quality: 'auto', sound: true, voice: true, bgm: true, crowd: .8, rank: true, show: 'full' }); this.lag = load('lag', { v: 'ontouchstart' in window ? .035 : .02 }); this.me = load('me', { name: '', type: pickN(TYPES), col: Math.random() * 8 | 0 }); this.me.type = okType(this.me.type); if (!this.me.name) this.me.name = pickN(['はやて', 'つばさ', 'ひかり', 'いなずま', 'かぜ', 'すばる']) + (Math.random() * 90 + 10 | 0); this.me.named ??= AUTO.test(this.me.name) ? 0 : 1; save('me', this.me); this.pb = load('pb', {});
    this.R = { solo: true, host: true, players: [], set: { ev: '100', theme: 'auto', cpu: 'mid' } }; this.frameT = 0; this.n = 0; this.scale = 1; this.ft = []; this.focus = new THREE.Vector3();
  }
  async boot() {
    const q = this.Q = this.quality(); const r = this.renderer = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: false, powerPreference: 'high-performance', stencil: false, depth: false });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.LinearSRGBColorSpace; r.info.autoReset = false;
    this.world = new World(r, q); this.cam = new THREE.PerspectiveCamera(70, 1, .06, 620); this.world.scene.add(this.cam); this.post = new Post(r, q); this.pov = new Pov(this.cam, this.opt); this.sound = new Sound(this.opt); this.net = new Net(); this.motion = new Motion(); this.lagS = load('lagS', { v: .09 }); this.rank = new Rank(this); this.rank.change = ev => { if (this.ui.name === 'rank' && (!ev || ev === this.ui.rkEv)) this.ui.rank(); }; this.ui = new UI(this); this.input = new Input($('#touch')); this.input.touch = go => this.sound.unlock(go); for (const k of ['touchend', 'click', 'keydown']) addEventListener(k, () => this.sound.unlock(), { capture: true, passive: true }); this.input.hitJump = (x, y) => this.ui.jumpHit(x, y); this.input.on = null;
    addEventListener('resize', () => this.size()); addEventListener('orientationchange', () => setTimeout(() => this.size(), 250)); document.addEventListener('visibilitychange', () => { if (document.hidden) { this.hidAt = Date.now(); this.sound.away(); return; } this.last = 0; this.sound.returned(); if (IOS && this.sound.c && !this.ev && ['lobby', 'pub'].includes(this.ui.name)) this.ui.toast('画面を1回タップすると、音がもどります', 3000); this.wake(); this.net.wakeUp(Date.now() - (this.hidAt || Date.now())); }); addEventListener('pagehide', () => { if (this.net.connected && !this.R.solo && !this.net.isHost) this.net.up?.send({ t: 'bye' }); });
    this.makeScreen(); this.setTheme(HOME); this.size(); this.netEvents(); this.makeConfetti(); window.__tf = this;
    setInterval(() => { this.pubTick(); this.netTick(); }, 250); setTimeout(() => { try { this.sound.prep(); } catch { } this.sound.loadVoice(); for (const n of ['ev', 'st']) new Image().src = `assets/pv/${n}.webp`; }, 900); const room = new URLSearchParams(location.search).get('room'); await this.attract(); requestAnimationFrame(t => this.loop(t)); $('#boot').classList.add('off'); setTimeout(() => $('#boot').remove(), 700);
    if (/^\d{4}$/.test(room || '')) this.invited(room); else this.ui.title();
  }
  quality() { const m = this.opt.quality, small = Math.min(screen.width, screen.height) < 500, touch = navigator.maxTouchPoints > 1, weak = (navigator.hardwareConcurrency || 4) <= 2; if (m === 'low' || (m === 'auto' && weak)) return { shadow: 1024, msaa: 2, blur: 5, dpr: 1.2, live: 0 }; if (m === 'high') return { shadow: 2048, msaa: 4, blur: 12, dpr: 2.2, live: 1 }; return { shadow: touch ? 1280 : 2048, msaa: 4, blur: touch ? 6 : 10, dpr: small ? 1.7 : 1.45, live: touch ? 0 : 1 }; }
  size() { const w = innerWidth, h = innerHeight, d = Math.min(devicePixelRatio || 1, this.Q.dpr) * this.scale; this.renderer.setPixelRatio(d); this.renderer.setSize(w, h, false); this.post.size(Math.max(2, Math.round(w * d)), Math.max(2, Math.round(h * d))); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); if (this.ui) this.ui.geo = null; }
  /** 重いときは、描く細かさ（post.u.uRS）だけをその場で下げる。作り直しがないので引っかからない */
  adapt(ms) {
    if (document.hidden || ms > 200 || this.skip) return; const F = this.ft; F.push(ms); if (F.length < 24) return; const s = [...F].sort((x, y) => x - y), med = s[12], hi = s[18], R = this.post.u.uRS, now = performance.now(); F.length = 0;
    if (this.cap && Math.abs(med - this.cap) < 3) return;                                      // 省電力モードなど、端末側で30コマに止められている
    if (hi > 21.5 && R.value > .55) {
      if (!this.cut) { this.cut = 0; this.cutMs = med; this.cutFrom = R.value; } if (this.upAt && now - this.upAt < 2500) this.hold = Math.min(60000, (this.hold || 4000) * 2);
      if (this.cut >= 3 && med > 30 && med < 37 && Math.abs(med - this.cutMs) < 1.6) { this.cap = med; this.cut = 0; R.value = this.cutFrom; return; }     // 下げても変わらない → 画質のせいではないので元にもどす
      this.cut++; R.value = Math.max(.55, R.value * (med > 30 ? .80 : .90)); this.lowAt = now;
    } else { if (med <= 21.5) { this.cut = 0; this.cap = 0; } if (med < 17.9 && R.value < 1 && now - (this.lowAt || 0) > (this.hold || 4000)) { R.value = Math.min(1, R.value * 1.07); this.lowAt = this.upAt = now; } }
  }
  /** 種目の切りかわり（画面がかくれている間）に、重かった端末は土台の解像度も下げておく */
  rebase() { const R = this.post.u.uRS; if (R.value < .72 && this.scale > .62) { this.scale = Math.max(.62, this.scale * .86); R.value = Math.min(1, R.value / .86); this.size(); } }
  setTheme(k) { this.world.setTheme(k); this.post.u.uExpo.value = this.world.theme.expo; this.post.u.uBloom.value = { night: .75, dusk: .6, day: .38 }[this.world.theme.tod]; }
  loadAch() { return load('ach', {}); }
  vib(ms) { try { navigator.vibrate?.(ms); } catch { } }
  async wake() { try { if (this.ev && !document.hidden) this.wl = await navigator.wakeLock?.request('screen'); } catch { } }

  // ── 描画ループ ──
  loop(now) {
    requestAnimationFrame(t => this.loop(t)); const raw = this.last ? now - this.last : 16; this.last = now; const dt = Math.min(.12, Math.max(.001, raw / 1000)); this.adapt(raw); this.frameT = performance.now(); this.step(dt);
    // 画面の下にかくれている間は、背景をたまにだけ描く（発熱と電池をおさえる）
    this.nf = (this.nf | 0) + 1; this.skip = !!this.ui.cover; if (!this.skip || (this.nf % 4 === 0 && !this.ui.full)) this.draw();
  }
  step(dt) {
    let v = 0, crowd = .25, zone = 0, blur = 0; const E = this.ev, P = this.post.u;
    if (E) { E.tick(dt); v = E.v; crowd = E.crowd; zone = E.zone || 0; blur = E.blur || 0; this.focus.copy(E.focus); this.pov.foe(E.yaw || 0, P.uFoe.value); if (E.view !== 'pov') P.uFoe.value.set(.5, .5); }
    else { this.attractTick(dt); crowd = .34; blur = .12; }
    this.world.excite.value += (Math.min(1, crowd) * .95 - this.world.excite.value) * (1 - Math.exp(-dt * 2.2)); this.world.update(dt, this.cam, this.focus); this.sound.update(dt, { v, crowd, zone }); this.tickConfetti(dt); this.screenT = (this.screenT || 0) - dt; if (this.screenT < 0) { this.screenT = v > 5 ? .5 : .3; this.drawScreen(); }
    const k = this.opt.shake ?? 1; P.uTime.value = (P.uTime.value + dt) % 1000; P.uBlur.value = blur * blur * .30 * (.35 + .65 * k); P.uZone.value += ((zone > .05 ? zone : 0) - P.uZone.value) * Math.min(1, dt * 5); P.uLines.value = Math.max(0, (blur - .62) * 1.0) * k + zone * .35; P.uLens.value = E && E.view === 'pov' ? .20 : .05; P.uFlash.value = Math.max(0, P.uFlash.value - dt * 3); P.uDirt.value = Math.max(0, P.uDirt.value - dt * .32); P.uVig.value = .34 + zone * .25;
  }
  draw() { this.renderer.info.reset(); this.post.render(this.world.scene, this.cam); }

  // ── タイトルの背景：夕焼けの直線を走る選手たち ──
  async attract() {
    const r = rng(Date.now() & 0xffff), T = ['m2', 'f1', 'm1', 'f2']; const att = this.att = T.map((t, i) => new Racer({ id: 'a' + i, name: '', type: t, col: (i * 3 + (r() * 9 | 0)) % COLORS.length, lane: 3 + i, num: 3 + i })); await Promise.all(att.map(x => x.load(this.world.scene))); if (this.att !== att) return; att.forEach((x, i) => { x.label.visible = false; x.o = [0, .55, -.25, .2][i]; x.S.m = M.RUN; x.S.ph = i * .23; }); this.attD = 0; }
  /** 選手えらび：選んだ1人が大きく立って、ゆっくり左右に向きを変える */
  pickTick(dt) {
    const me = this.me, c = this.cam, port = c.aspect < 1, x0 = laneX(4.5), z0 = FINISH_Z - 30; if (!this.pickK) { this.pickK = 1; this.pickT = 0; for (const x of this.att) { x.ath.group.visible = false; if (x.label) x.label.visible = false; } } this.pickT += dt;
    // 種類が変わったら読みこみ、用意できたら入れかえる（読みこむ間は前の選手を出しておく）
    if (this.pkw !== me.type) { const t = this.pkw = me.type, r = new Racer({ id: 'pk', name: me.name, type: t, col: me.col, lane: 4, num: 1, me: true, hi: false }); r.load(this.world.scene).then(() => { if (this.pkw !== t || !this.pickK) { r.dispose(); return; } this.pk?.dispose(); this.pk = r; this.pickT = 0; r.lk = ''; }).catch(() => { if (this.pkw === t) this.pkw = ''; }); }
    const W = innerWidth, H = innerHeight, r = this.pk, av = H - 372, ph = port ? Math.max(.3, Math.min(.46, av * .93 / H)) : .93, vis = 2.12 / ph, fov = 22, D = vis / 2 / Math.tan(fov * Math.PI / 360);          // 選手の背たけが、画面のこの割合になる距離
    c.fov = fov; c.setViewOffset(W, H, port ? -W * .15 : -W * .325, port ? H * .5 - Math.max(av, H * .3) * .52 - 6 : 0, W, H); c.position.set(x0, 1.0, z0 + D); c.up.set(0, 1, 0); c.lookAt(x0, .98, z0); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.focus.set(x0, 0, z0);
    if (!this.pickRing) { const t = canvasTex(256, 256, (g, w, h) => { g.clearRect(0, 0, w, h); const q = g.createRadialGradient(128, 128, 20, 128, 128, 126); q.addColorStop(0, 'rgba(255,214,60,.75)'); q.addColorStop(.62, 'rgba(255,214,60,.30)'); q.addColorStop(.66, 'rgba(255,230,120,1)'); q.addColorStop(.74, 'rgba(255,230,120,1)'); q.addColorStop(.8, 'rgba(255,214,60,.25)'); q.addColorStop(1, 'rgba(255,214,60,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); }); const m = this.pickRing = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 1.7), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false })); m.rotation.x = -Math.PI / 2; this.world.scene.add(m); } this.pickRing.visible = true; this.pickRing.position.set(x0, .02, z0);
    if (!r) return; const k = me.col + me.name; if (r.lk !== k) { r.lk = k; const C = COLORS[me.col % COLORS.length], u = r.ath.u; ['cShirt', 'cShort', 'cAcc', 'cTrim'].forEach((q, i) => u[q].value.set(C.c[i])); u.uPanel.value = C.p; r.ath.bibMat.map.dispose(); r.ath.bibMat.map = r.ath.makeBib(me.name, 1, C.c); }
    const s = r.S; s.m = this.pickT < 1.3 ? M.FIST : M.STAND; s.t = this.pickT; s.v = s.x = 0; r.ath.setPOV(false); r.ath.place(x0, z0, Math.sin(this.pickT * .7) * .75); r.pose(s, dt); r.ath.sway(dt, 0, Math.sin(this.pickT * .7) * .2); r.ath.group.visible = true;
  }
  /** 選手えらびを終えて、背景の走る選手たちにもどす */
  endPick() { if (!this.pickK) return; this.pickK = 0; this.pkw = ''; this.pk?.dispose(); this.pk = null; this.cam.clearViewOffset(); if (this.pickRing) this.pickRing.visible = false; if (this.att) { this.endAttract(); this.attract(); } }
  /** 競技場の見学：その競技場にして、カメラがぐるりと回る */
  flyAt(th) { if (!(th in THEMES) || this.ev) return; this.setTheme(th); const V = (x, y, z) => new THREE.Vector3(x, y, z), C = L => new THREE.CatmullRomCurve3(L, true, 'catmullrom', .5); this.fl = { t: 0, p: C([V(-43.6, 1.7, -46), V(-42.4, 2.3, -6), V(-39, 5.5, 34), V(-14, 14, 66), V(24, 16, 58), V(41, 9, 18), V(37, 6, -26), V(14, 15, -64), V(-18, 11, -76), V(-41, 4, -72)]), q: C([V(-39, 6, 40), V(-34, 9, 70), V(8, 13, 84), V(58, 12, 24), V(20, 4, -30), V(-22, 8, -46), V(-60, 13, 8), V(-46, 9, 24), V(-30, 11, 50), V(-36, 8, 40)]) }; this.ui.fly(th); }
  flyTick(dt) { const F = this.fl, c = this.cam, u = (F.t += dt) / 34 % 1; F.p.getPoint(u, c.position); F.q.getPoint(u, F.o ||= new THREE.Vector3()); c.up.set(0, 1, 0); c.lookAt(F.o); c.fov = c.aspect < 1 ? 78 : 60; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.focus.set(F.o.x * .5 + c.position.x * .5, 0, F.o.z * .5 + c.position.z * .5); }
  attractTick(dt) { if (this.fl && this.ui.name !== 'fly') { this.fl = null; this.setTheme(HOME); } if (!this.att || !this.att.every(x => x.ready)) return; if (this.ui.name === 'pick') return this.pickTick(dt); if (this.pickK) return this.endPick(); const c = this.cam, port = c.aspect < 1; this.attD += dt * 4.6; if (this.attD > 74) { this.attD = 0; } const z0 = FINISH_Z - 88, z = z0 + this.attD; this.att.forEach((x, i) => { const s = x.S; s.v = 10.4; s.dr = 0; s.d = this.attD; s.ph = (s.ph + dt * .47 * 2.24) % 1; x.ath.place(laneX(x.info.lane), z + x.o, 0); x.pose(s, dt); x.ath.sway(dt, .5, Math.sin(s.ph * 6.28) * .3); }); if (this.fl) return this.flyTick(dt); const w = Math.sin(this.attD * .05); if (port) { c.position.set(-39.6, 1.05 + w * .2, z + 6); c.up.set(0, 1, 0); c.lookAt(-40.6, .6, z + .3); } else { c.position.set(-45.3, 1.0 + w * .2, z + 6.2); c.up.set(0, 1, 0); c.lookAt(-44.0, 1.12, z + .3); } c.fov = port ? 58 : 42; c.updateProjectionMatrix(); c.updateMatrixWorld(); this.focus.set(-41, 0, z); }
  endAttract() { this.att?.forEach(x => x.dispose()); this.att = null; }

  // ── 大型ビジョン ──
  makeScreen() { this.scr = canvasTex(1024, 368, (g, w, h) => { g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h); }); this.scr.generateMipmaps = false; this.scr.minFilter = THREE.LinearFilter; this.world.screenMat.map = this.scr; this.world.screenMat.needsUpdate = true; }
  drawScreen() {
    if (this.boardShow) return this.drawResults(this.boardShow);
    const { g } = this.scr.userData, W = 1024, H = 368, E = this.ev; g.fillStyle = '#070b16'; g.fillRect(0, 0, W, H); g.fillStyle = '#d8412f'; g.fillRect(0, 0, W, 64); g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.font = `900 40px ${FONT}`; g.fillText(E ? EVENTS[E.cfg.ev].name : 'T&F GAME', 28, 35);
    if (!E) { g.font = `italic 900 150px "Arial Narrow",Arial`; g.textAlign = 'center'; g.fillText('T&F GAME', W / 2, 222); this.scr.needsUpdate = true; return; }
    const num = '800 76px "DIN Condensed","Avenir Next Condensed","Arial Narrow",Arial'; g.textAlign = 'right'; g.font = `700 28px ${FONT}`; if (E.wind != null) g.fillText(`風 ${E.wind >= 0 ? '+' : '−'}${Math.abs(E.wind).toFixed(1)}`, W - 28, 35); const c = E.boardClock ? E.boardClock() : Math.max(0, Math.min(E.fin ?? 1e9, E.t - (E.tGun ?? 0))); g.font = num; g.fillStyle = '#ffd21f'; const ct = typeof c === 'string' ? c : c > 60 ? '' : c.toFixed(1); if (ct) g.fillText(ct, W - 28, 116); this.world.setClock(ct || 'T&F');
    const o = E.boardRows ? E.boardRows() : [...E.racers].sort((a, b) => b.S.d - a.S.d).map(r => ({ name: r.info.name, col: r.info.col })); g.textAlign = 'left'; o.slice(0, 8).forEach((r, i) => { const x = 28 + (i >> 2) * 380, y = 108 + (i & 3) * 66; g.fillStyle = '#ffd21f'; g.font = '800 50px "Arial Narrow",Arial'; g.fillText(i + 1, x, y); g.fillStyle = COLORS[r.col % COLORS.length].c[0]; g.fillRect(x + 42, y - 19, 14, 36); g.fillStyle = '#fff'; g.font = `800 36px ${FONT}`; g.fillText(r.name, x + 68, y, 190); if (r.v) { g.fillStyle = '#ffd21f'; g.fillText(r.v, x + 262, y, 110); } }); this.scr.needsUpdate = true;
  }
  /** 中継の順位表：1行ずつめくれて出る */
  drawResults(o) {
    const { g } = this.scr.userData, W = 1024, H = 368, E = o.E, n = o.n || 0, R = o.rows.slice(0, 8), h = Math.min(58, 290 / R.length), y0 = 78, NF = '"DIN Condensed","Avenir Next Condensed","Arial Narrow",Arial'; const bg = g.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#0a1a44'); bg.addColorStop(1, '#050b1e'); g.fillStyle = bg; g.fillRect(0, 0, W, H); g.fillStyle = '#d8412f'; g.fillRect(0, 0, W, 66); g.fillStyle = '#ffd21f'; g.fillRect(0, 66, W, 5); g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `900 42px ${FONT}`; g.fillText(EVENTS[E.cfg.ev].name, 24, 36, 420); g.font = `italic 900 44px ${NF}`; g.textAlign = 'right'; g.fillText('RESULT', W - 24, 36); if (E.wind != null) { g.font = `700 26px ${FONT}`; g.fillText(`風 ${E.wind >= 0 ? '+' : '−'}${Math.abs(E.wind).toFixed(1)}`, W - 210, 36); }
    R.forEach((r, i) => {
      if (i >= n) return; const y = y0 + i * h, me = r.id === this.net.id || r.ids?.includes(this.net.id), c = y + h / 2; g.fillStyle = me ? 'rgba(216,65,47,.88)' : i & 1 ? 'rgba(255,255,255,.05)' : 'rgba(255,255,255,.11)'; g.fillRect(14, y + 1.5, W - 28, h - 3); if (i === n - 1 && o.t < 3) { g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(14, y + 1.5, W - 28, h - 3); }
      g.fillStyle = i === 0 && r.rec != null ? '#ffd21f' : '#fff'; g.font = `900 ${h * .82}px ${NF}`; g.textAlign = 'center'; g.fillText(r.rec == null ? '–' : r.rank, 52, c + 1); g.fillStyle = COLORS[r.col % COLORS.length].c[0]; g.fillRect(92, y + h * .16, 16, h * .68); g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = `800 ${h * .62}px ${FONT}`; g.fillText(o.name(r), 124, c + 1, 430);
      g.fillStyle = r.rec == null ? '#9fb0d0' : '#ffd21f'; g.textAlign = 'right'; g.font = r.rec == null ? `700 ${h * .5}px ${FONT}` : `900 ${h * .88}px ${NF}`; g.fillText(r.rec == null ? r.note || '記録なし' : E.recText(r.rec), 840, c + 1, 270); let x = 860; g.font = `900 ${h * .5}px ${NF}`; for (const t of o.tags(r)) { g.fillStyle = t === 'WR' ? '#ffd21f' : t === 'NR' ? '#fff' : '#5cc8ff'; g.fillRect(x, y + h * .2, 62, h * .6); g.fillStyle = t === 'NR' ? '#c4001a' : '#0a1020'; g.textAlign = 'center'; g.fillText(t, x + 31, c + 1); x += 70; }
    }); this.scr.needsUpdate = true;
  }
  // ── 紙ふぶき ──
  makeConfetti() { const n = 260, g = new THREE.PlaneGeometry(.05, .085), m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), n); m.frustumCulled = false; m.visible = false; const c = new THREE.Color(), P = ['#ff3b30', '#ffd21f', '#34c759', '#0a84ff', '#ffffff', '#ff2d92']; for (let i = 0; i < n; i++) m.setColorAt(i, c.set(P[i % 6])); this.cf = { m, p: Array.from({ length: n }, () => ({})), t: 9 }; this.world.scene.add(m); }
  confetti(r) { const C = this.cf, g = r.ath.group.position, y = r.ath.group.rotation.y; for (const p of C.p) { const a = Math.random() * 6.283, d = 2 + Math.random() * 7; p.x = g.x + Math.cos(a) * d; p.z = g.z + Math.cos(y) * 9 + Math.sin(a) * d; p.y = 4 + Math.random() * 6; p.r = Math.random() * 6; p.s = 1 + Math.random() * 6; p.w = Math.random() * 6; } C.t = 0; C.m.visible = true; }
  tickConfetti(dt) { const C = this.cf; if (!C?.m.visible) return; C.t += dt; if (C.t > 7) { C.m.visible = false; return; } const M4 = this._m4 ||= new THREE.Matrix4(), E = this._eu ||= new THREE.Euler(), Q = this._qu ||= new THREE.Quaternion(), V1 = this._v1 ||= new THREE.Vector3(), O = this._v2 ||= new THREE.Vector3(1, 1, 1); C.p.forEach((p, i) => { p.y = Math.max(.02, p.y - dt * 1.5); p.x += Math.sin(C.t * 2 + p.w) * dt * .5; p.r += dt * p.s; E.set(p.r, p.w, p.r * .7); M4.compose(V1.set(p.x, p.y, p.z), Q.setFromEuler(E), O); C.m.setMatrixAt(i, M4); }); C.m.instanceMatrix.needsUpdate = true; }

  // ── ボタン ──
  async act(a, v) {
    const U = this.ui, R = this.R;
    switch (a) {
      case 'title': this.cancel = true; this.pub = false; this.qk = (this.qk || 0) + 1; if (this.net.connected || this.joining) { this.net.close(); this.joining = false; } U.title(); this.sound.setMusic(true); break;
      case 'record': this.R = { solo: true, host: true, code: '', players: [this.prof(true)], set: { ev: '100', theme: 'auto', cpu: '0' }, rec: { g: this.R.rec?.g || 'm' } }; U.record(this.R.rec.g); this.sound.setMusic(true); break;
      case 'recg': if (R.rec) { R.rec.g = v; U.record(v); } break; case 'recgo': if (R.rec) { R.set.ev = v; this.startEvent(); } break;
      case 'rank': this.rank.open(180000); U.rank(); break; case 'rkev': U.rank(v); break; case 'rkgo': this.R = { solo: true, host: true, code: '', players: [this.prof(true)], set: { ...this.R.set, ...load('set', {}), ev: v } }; if (this.R.set.cpu === '0') this.R.set.cpu = 'mid'; U.lobby(this.R); break;
      case 'quick': if (!this.me.pubok) { U.nick('quick'); break; } this.quick(); break; case 'nick': U.nick(); break; case 'nickok': this.nickOk(); break; case 'now': if (R.pub && R.host && !this.ev && R.at) R.at = Math.min(R.at, this.net.now()); break;
      case 'pick': U.pick(); break; case 'name': this.me.name = (v || '').trim().slice(0, 8) || 'ななし'; this.me.named = 1; save('me', this.me); break; case 'type': this.me.type = v; save('me', this.me); U.pick(); break; case 'col': this.me.col = +v; save('me', this.me); U.pick(); break;
      case 'help': U.help(); break; case 'settings': U.settings(); break;
      case 'sndtest': this.soundTest(); break;
      case 'opt': { const [k, x] = v.split(':'); this.opt[k] = x === 'true' ? true : x === 'false' ? false : isNaN(+x) ? x : +x; save('opt', this.opt); U.settings(); if (k === 'bgm') this.sound.setMusic(true); if (k === 'sound') { this.sound.setSound(this.opt.sound); this.sound.setMusic(true); } if (k === 'voice' || k === 'sound') this.sound.loadVoice(); if (k === 'quality') U.toast('画質は、つぎに開いたときに変わります'); if (k === 'rank' && this.opt.rank === false) U.toast('これからの記録はのせません（すでにのった記録は残ります）', 3600); break; }
      case 'join': if (!this.me.named) { U.nick('join'); break; } U.join(); break;
      case 'dig': { let d = U.jd || ''; d = v === 'x' ? d.slice(0, -1) : (d + v).slice(0, 4); U.join(d); if (d.length === 4) this.joinRoom(d); break; }
      case 'enter': this.joinRoom(v, true); break;
      case 'solo': this.R = { solo: true, host: true, code: '', players: [this.prof(true)], set: { ...this.R.set, ...load('set', {}) } }; if (this.R.set.cpu === '0') this.R.set.cpu = 'mid'; U.lobby(this.R); this.sound.setMusic(true); break;
      case 'make': if (!this.me.named) { U.nick('make'); break; } this.makeRoom(); break;
      case 'share': { const d = { title: 'T&F GAME', text: `いっしょに走ろう！ 部屋番号は ${R.code}`, url: R.url }; try { if (navigator.share) await navigator.share(d); else { await navigator.clipboard.writeText(R.url); U.toast('リンクをコピーしました'); } } catch { } break; }
      case 'fly': this.flyAt(v); break; case 'flyend': this.fl = null; this.setTheme(HOME); U.lobby(R); break;
      case 'ev': case 'theme': case 'cpu': if (!R.host) break; U.pk = a; R.set[a] = v; if (R.solo) save('set', R.set); this.pushRoom(); break;
      case 'start': if (R.host) this.startEvent(); break; case 'again': if (R.host) this.startEvent(); break;
      case 'tolobby': if (R.host) { this.net.send({ t: 'lobby' }); this.toLobby(); } break;
      case 'leave': this.cancel = true; this.pub = false; this.qk = (this.qk || 0) + 1; this.endEvent(); this.net.close(); this.R = { solo: true, host: true, players: [], set: R.set }; if (!this.att) this.attract(); this.setTheme(HOME); U.title(); this.sound.setMusic(true); break;
      case 'quit': if (this.quitAsk && performance.now() - this.quitAsk < 2500) { this.quitAsk = 0; this.quitEvent(); } else { this.quitAsk = performance.now(); U.toast('やめるときは、もう一度 × を押してください', 2200); } break;
      case 'stamp': { const o = { t: 'st', i: this.net.id, v }; U.feed(R.pub ? 'あなた' : this.me.name, v); this.sound.stamp(); if (!R.solo) this.net.send(o); break; }
    }
  }
  prof(host) { return { id: this.net.id, u: this.rank.uid, name: this.pub ? pubShow(this.me.name, this.net.id) : this.me.name, type: this.me.type, col: this.me.col, host: !!host, pts: 0, ver: VER }; }
  /** ニックネームが決まった。next があれば進み、部屋の中なら、みんなの画面の名前も変える */
  nickOk() {
    const U = this.ui, n = ($('#nk')?.value || '').trim().slice(0, 8), nx = U.nx, R = this.R; if (!n) { U.nickNo('ニックネームを入れてください。'); return; } if ((nx === 'quick' || U.name === 'pub') && !okName(n)) { U.nickNo('この名前は「だれかと対戦」では使えません。ほかの名前にしてください。'); return; }
    this.act('name', n); if (nx === 'quick') { this.me.pubok = 1; save('me', this.me); } U.nickOff(); if (nx) { this.act(nx); return; } if (U.name === 'title') { U.title(); return; } const p = R.players?.find(p => p.id === this.net.id); if (!p || this.ev) return;
    if (R.host) { p.name = this.shown(n, p.id); this.pushRoom(); } else { this.net.profile = this.prof(false); this.net.send({ t: 'me', name: n }); }
  }
  /** 部屋の中で見せる名前 */
  shown(name, id) { return this.R.pub ? pubShow(name, id) : String(name || 'ななし').trim().slice(0, 8) || 'ななし'; }
  get url() { return location.origin + location.pathname.replace(/index\.html$/, ''); }
  invited(code) { this.R.invite = code; const U = this.ui; U.show('inv', `<h2>部屋 <b class="num" style="font-size:44px;color:var(--time)">${code}</b> への招待</h2><label class="field" style="width:min(320px,90%)"><h3>ニックネーム（8文字まで・本名はさけてね）</h3><input id="nm" maxlength="8" value="" autocomplete="off"></label><button type="button" class="btn red big" data-a="enter" data-v="${code}">部屋にはいる</button><button type="button" class="back" data-a="title">タイトルへ</button>`, 'waitbox solid'); const i = $('#nm'); i.value = this.me.name; i.addEventListener('input', () => this.act('name', i.value)); }

  // ── ランダム対戦（だれかと対戦） ──
  async quick(msg) {
    // 部屋を受け持つ人が抜けたとき：残った人が順番にさがし直すと、同じ部屋にまた集まれる
    const old = this.R.pub && msg ? this.R.players.map(p => p.id).filter(id => id !== this.R.players.find(p => p.host)?.id).sort() : [], turn = Math.max(0, old.indexOf(this.net.id)), U = this.ui, k = this.qk = (this.qk || 0) + 1, stop = () => this.cancel || this.qk !== k; this.endEvent(); if (!this.att) this.attract(); this.setTheme(HOME); if (this.net.connected || this.net.peer) this.net.close(); this.cancel = false; this.pub = true; this.net.tries = 1; this.sound.setMusic(true); this.R = { solo: false, host: false, pub: true, players: [], set: { ev: '100', theme: 'auto', cpu: 'mid' } };
    U.wait('対戦相手をさがしています', msg || `${pubShow(this.me.name, this.net.id)} として参加します`); await new Promise(r => setTimeout(r, msg ? 900 + turn * 1500 : 350)); if (stop()) return; const r = await this.net.quick(VER, () => this.prof(false), stop).catch(() => null); if (stop()) { if (this.qk === k) this.net.close(); return; }
    if (!r) { this.pub = false; this.net.close(); U.title(); U.toast('通信サーバーにつながりませんでした。電波を確かめて、もう一度ためしてください', 4200); return; }
    if (r.role === 'host') { this.R = { solo: false, host: true, pub: true, code: r.code, slot: r.n, players: [this.prof(true)], set: { ev: '100', theme: 'auto', cpu: 'mid' }, at: 0 }; U.pubRoom(this.R); this.pubTick(); }
    else { this.R.code = r.code; this.sound.join(); this.net.send({ t: 'rk', L: this.rank.share() }); if (this.pendRoom) { this.onRoom(this.pendRoom); this.pendRoom = null; } }
  }
  /** つぎの種目：同じものが続かないように選ぶ。ひとりで待つ間は短い種目だけ */
  nextEv(alone) { const last = this.lastEv, L = (alone ? ['100', '110h'] : PUB_EV).filter(e => e !== last); return pickN(L); }
  /** 部屋を受け持つ人の端末が、開始までの秒読みと種目えらびをする（1秒に4回） */
  /** 通信のようすを見て、待っている理由を画面に出す */
  netTick() {
    const R = this.R, N = this.net, U = this.ui; let t = ''; if (R && !R.solo && (N.connected || N.re)) { if (!N.isHost) { if (N.silent > 2600) t = N.re ? 'つなぎ直しています…' : '電波を待っています…'; } else if (this.ev) { const p = R.players.find(p => p.id !== N.id && !this.isGone(p.id) && N.quiet(p.id) > 2600); if (p) t = `${p.name}さんの電波を待っています…`; } } U.netbar(t);
  }
  /** 準備がまだの人の名前を出す */
  waiting(L) { const E = this.ev; if (!E || E.started || !L.length) return; const n = L.filter(i => i !== this.net.id).map(i => E.cfg.entries.find(e => e.id === i)?.name).filter(Boolean); if (n.length) this.ui.waitText(`${n.join('、')}さんの準備を待っています`); }
  pubTick() {
    const R = this.R; if (!R?.pub) return; const now = this.net.now(), pn = performance.now(), E = this.ev, onRes = E && this.ui.name === 'result'; if (!document.hidden) this.away = 0; else if (pn - (this.away ||= pn) > 45000) { this.act('leave'); return; }   /* 画面を閉じたままの人は抜ける */
    if (R.host) {
      const H = R.players.filter(p => !p.off).length, idle = !E || onRes || (E.finalRows && pn - E.finalAt > 22000); if (E && !onRes && !E.finalRows) { R.at = 0; R.why = ''; }
      if (idle) {
        const why = H > 1 ? 'go' : 'cpu'; if (!R.at || (R.why !== why)) { const first = !this.lastEv; R.why = why; R.at = Math.round(now + (E ? 13000 : why === 'go' ? 9000 : 10000)); R.set.ev = this.nextEv(H < 2); if (first && H > 1) R.set.ev = '100'; this.pushRoom(); }
        if (now >= R.at) { R.at = 0; this.lastEv = R.set.ev; if (H < 2 && R.slot > 1 && R.ran) { this.quick('相手をさがし直しています'); return; } R.ran = true; this.startEvent(); return; }
      }
    } else if ((R.at && now > R.at + 16000 && (!E || onRes)) || (onRes && !R.at && pn - this.resAt > 45000)) { this.quick('ほかの相手をさがしています'); return; }
    this.ui.count(R, R.at ? Math.max(0, Math.ceil((R.at - now) / 1000)) : null);
  }

  // ── 部屋 ──
  async makeRoom() {
    const U = this.ui; this.cancel = false; this.pub = false; this.net.tries = 5; U.wait('部屋をつくっています'); this.sound.setMusic(true); const keep = this.R.set;
    try { const code = await this.net.host(); if (this.cancel) { this.net.close(); return; } this.R = { solo: false, host: true, code, url: `${this.url}?room=${code}`, players: [this.prof(true)], set: { ev: keep.ev, theme: keep.theme, cpu: keep.cpu } }; U.lobby(this.R); }
    catch (e) { if (this.cancel) return; U.title(); U.toast('通信サーバーにつながりませんでした。電波を確かめて、もう一度ためしてください', 4200); }
  }
  /** link=true（招待リンク・QR）のとき：ホストが LINE などを開いていて画面が止まっていることが多いので、もどるまで待つ */
  async joinRoom(code, link = false) {
    const U = this.ui, k = this.jk = (this.jk || 0) + 1, t0 = performance.now(), stop = () => this.cancel || this.jk !== k; let again = false; this.cancel = false; this.pub = false; this.net.tries = 5; this.joining = true; this.pend = []; this.sound.setMusic(true); const say = t => { if (!stop() && this.joining) U.wait('部屋をさがしています', t); }; say(`番号 ${code}`);
    for (; ;) {
      try { await this.net.join(code, this.prof(false), x => { if (x === 'relay' && !again) say('別の回線でつないでいます'); }); if (stop()) { if (this.jk === k) this.net.close(); return; } break; }
      catch (e) {
        if (stop()) return; if (link && performance.now() - t0 < 90000) { if (!again) { again = true; say('部屋をつくった人がゲームの画面にもどると、つながります'); } await new Promise(r => setTimeout(r, 900)); if (stop()) return; continue; }
        this.joining = false; U.join('', '見つかりませんでした。番号と、部屋をつくった人がゲームの画面を開いているかを確かめてください'); return;
      }
    }
    this.joining = false; this.sound.join(); this.R = { solo: false, host: false, code, players: [], set: this.R.set }; this.pendRoom = null; for (const o of this.pend.splice(0)) this.onMsg(o, 'host'); this.net.send({ t: 'rk', L: this.rank.share() });
  }
  netEvents() {
    const N = this.net, U = this.ui; N.on('state', (k, a) => this.ev?.onState(k, a)); N.on('join', (id, p, kind, again, fresh) => { const R = this.R; if (!p || p.ver !== VER) { N.raw({ t: 'ver' }, id); N.forget(id); return; } const old = R.players.find(x => x.id === id); if (old) { old.off = false; Object.assign(old, { name: this.shown(p.name, id), type: okType(p.type), col: (+p.col | 0) % PICK }); } else { if (R.players.length >= 8) { N.raw({ t: 'full' }, id); N.forget(id); return; } p.name = this.shown(p.name, id); R.players.push({ id, u: /^[a-z0-9]{8,14}$/.test(p.u) ? p.u : '', name: p.name, type: okType(p.type), col: (+p.col | 0) % PICK, pts: 0 }); if (!this.ev || R.pub) this.sound.join(); U.toast(R.pub ? `${p.name} がきました！${this.ev ? ' つぎの種目で対戦' : ''}` : `${p.name} がはいりました`); if (R.pub && R.at) R.at = Math.max(R.at, Math.round(N.now() + 6000)); } if (this.ev && fresh) { (this.ev.out ||= new Set()).add(id); this.ev.checkDone?.(); } if (fresh) N.send({ t: 'rk', L: this.rank.share() }, id); this.pushRoom(); });       // 種目の途中でページを開き直した人は、この種目では待たない
    N.on('leave', (id, bye) => { const R = this.R, p = R.players.find(x => x.id === id); if (!p) return; if (bye) R.players = R.players.filter(x => x !== p); else { p.off = true; setTimeout(() => { if (p.off && !this.ev && R.players.includes(p)) { R.players = R.players.filter(x => x !== p); this.pushRoom(); } }, 25000); } U.toast(`${p.name} の接続が切れました`); this.pushRoom(); this.ev?.checkDone?.(); });
    N.on('msg', (o, from) => this.onMsg(o, from)); N.on('status', s => { if (s === 'lost') U.toast('接続が切れました。つなぎ直しています', 6000); if (s === 'back') U.toast('つながりました'); }); N.on('closed', () => { if (this.R.pub) { this.quick('相手との接続が切れたので、ほかの相手をさがしています'); return; } U.toast('部屋との接続が切れました', 4000); this.act('leave'); });
  }
  isGone(id) { const p = this.R.players.find(x => x.id === id); return !p || !!p.off || !!this.ev?.out?.has(id); }
  pushRoom() { const R = this.R; if (R.host && !R.solo) this.net.send({ t: 'room', players: R.players, set: R.set, code: R.code, busy: !!this.ev && !(R.pub && R.at), at: R.at || 0 }); if (R.pub) { if (!this.ev) this.ui.pubRoom(R); return; } if (!this.ev && (this.ui.name === 'lobby' || this.ui.name === 'wait')) this.ui.lobby(R); }
  onRoom(o) { const R = this.R; R.players = o.players; R.set = o.set; R.code = o.code; R.at = o.at || 0; if (!(R.set?.ev in EVENTS)) R.set = { ...R.set, ev: '100' }; if (R.pub) { for (const p of R.players) p.name = pubShow(p.name, p.id); if (!this.ev) this.ui.pubRoom(R, o.busy); return; } if (this.ev || ['result', 'fly'].includes(this.ui.name) && !o.busy) return; if (o.busy) this.ui.wait('いま競技中です', 'つぎの種目からいっしょに走れます', 'leave'); else this.ui.lobby(R); }
  onMsg(o, from) {
    const H = this.net.isHost; if (H && !['rdy', 'res', 'rk', 'me'].includes(o.t)) this.net.relay(o, from);
    if (this.joining && !H && !['full', 'ver', 'closed', 'kick'].includes(o.t)) { this.pend.push(o); return; }       // 部屋に入りきるまでは、ためておいて順に読む
    switch (o.t) {
      case 'e': this.ev?.msg(o); break; case 'rk': this.rank.heard(o.L); break;
      case 'st': { const p = this.R.players.find(x => x.id === o.i); if (p) { this.ui.feed(p.name, o.v | 0); this.sound.stamp(); } break; }
      case 'room': if (!this.net.up) this.pendRoom = o; else { this.pendRoom = null; this.onRoom(o); } break; case 'cfg': if (!(o.cfg?.ev in CLS)) break; if (this.R.pub) for (const e of o.cfg.entries) e.name = e.cpu ? (CPU_NAMES.includes(e.name) ? e.name : 'CPU') : pubShow(e.name, e.id); this.R.at = 0; this.runEvent(o.cfg); break; case 'go': if (this.ev?.cfg.n === o.n) this.ev.go(o.T0); else this.pendGo = o; break;
      case 'wt': this.waiting(o.L || []); break; case 'me': { const p = H && this.R.players.find(x => x.id === from); if (p) { p.name = this.shown(o.name, from); this.pushRoom(); } break; }
      case 'rdy': if (H && this.rdy && o.n === this.n) { this.rdy.add(from); this.tryGo(); } break; case 'res': if (H && this.ev && o.n === this.ev.cfg.n) { o.i = from; this.ev.onResult(o); } break;
      case 'final': if (this.ev?.cfg.n === o.n) { this.R.players = o.players; if (this.R.pub) { for (const p of o.players) p.name = pubShow(p.name, p.id); for (const r of o.rows) r.name = this.ev.cfg.entries.find(e => e.id === r.id)?.name || 'CPU'; } this.ev.onFinal(o.rows); } break; case 'lobby': this.toLobby(); break; case 'busy': break;
      case 'full': if (this.R.pub) { this.net.full = true; break; } this.net.close(); this.ui.title(); this.ui.toast('この部屋は満員です（8人まで）'); break; case 'ver': this.net.close(); this.ui.title(); this.ui.toast('ページを再読み込みしてから、もう一度はいってください', 4000); break;
      case 'kick': case 'closed': if (this.R.pub) { if (this.net.up) this.quick('相手が抜けたので、ほかの相手をさがしています'); break; } this.ui.toast('ホストが部屋を閉じました', 4000); this.act('leave'); break;
    }
  }
  // ── 競技 ──
  /** 設定の「音をためす」：実況と足音を鳴らし、ゲームから音が出ているかを文で伝える */
  async soundTest() {
    const S = this.sound, k = this.stk = (this.stk || 0) + 1, live = () => this.stk === k && this.ui.name === 'settings', say = t => { const e = $('#snd'); if (e && live()) e.textContent = t; }, wait = ms => new Promise(r => setTimeout(r, ms)), home = navigator.standalone ? 'ホーム画面のアイコンから開いているときは、Safariで開くと出ることがあります。' : ''; S.start(); S.setMusic(false); say('鳴らしています…'); S.loadVoice(); for (let i = 0; i < 25 && !S.vx && live(); i++) await wait(200); if (!live()) return;
    S.say('test', { cut: true }); for (let i = 0; i < 9; i++) setTimeout(() => live() && S.step(i & 1, 10), 2300 + i * 215); let m = 0; const t0 = performance.now(); while (performance.now() - t0 < 4400) { await wait(50); m = Math.max(m, S.level()); } if (!live()) return; S.setMusic(true);
    say(m < .02 ? `音を出せませんでした。ページを読みこみなおして、もう一度ためしてください。${home}` : S.vx ? `ゲームからは音が出ています。聞こえないときは、本体の消音スイッチ、音量ボタン、イヤホンやBluetoothのつながりをたしかめてください。${home}` : '走る音は出ています。実況の声は読みこめなかったので、通信をたしかめてください。');
  }
  /** 記録モード：世界記録と日本記録のペースの選手と、となりのレーンで走る */
  recCfg() {
    const R = this.R, ev = R.set.ev, D = RECORDS[ev], g = D[R.rec.g] ? R.rec.g : 'm', q = D[g], me = R.players[0], E = [{ id: me.id, name: me.name, type: me.type, col: me.col % PICK, lane: 5, num: 5 }];
    if (ev !== 'relay') E.push({ id: 'rw', name: q.w.d ? '世界記録ペース' : '世界記録', type: q.w.l[0], h: q.w.l[1], col: KIT[q.w.l[2]], lane: 4, num: 'WR', cpu: 1, seed: 11, lv: 'world', rec: q.w }, { id: 'rj', name: q.j.d ? '日本記録ペース' : '日本記録', type: q.j.l[0], h: q.j.l[1], col: KIT[q.j.l[2]], lane: 6, num: 'NR', cpu: 1, seed: 23, lv: 'world', rec: q.j });
    return { n: ++this.n * 10 + (Math.random() * 10 | 0), ev, seed: Math.random() * 1e9 | 0, theme: D.th, wind: 0, cpu: 'world', entries: E, names: [], recm: { g, w: q.w, j: q.j } };
  }
  makeCfg() {
    if (this.R.rec) return this.recCfg(); const R = this.R, set = R.set, seed = Math.random() * 1e9 | 0, r = rng(seed), P = R.players.filter(p => !p.off), field = EVENTS[set.ev].unit === 'm', relay = set.ev === 'relay'; const order = [4, 5, 3, 6, 2, 7, 1, 8], names = [...CPU_NAMES].sort(() => r() - .5), used = new Set(); const col = () => { for (let k = 0; k < 40; k++) { const c = r() * PICK | 0; if (!used.has(c)) { used.add(c); return c; } } return r() * PICK | 0; };
    const sh = P.map(p => [r(), p]).sort((a, b) => a[0] - b[0]).map(x => x[1]); for (const p of sh) { p.c = used.has(p.col % PICK) ? -1 : p.col % PICK; if (p.c >= 0) used.add(p.c); } const E = sh.map((p, i) => ({ id: p.id, name: p.name, type: p.type, col: p.c < 0 ? col() : p.c, lane: order[i], num: order[i] })); for (const p of sh) delete p.c; const max = relay ? 0 : field ? Math.max(P.length, Math.min(4, P.length + 3)) : 8;
    const pool = [...TYPES].map(t => [r(), t]).sort((a, b) => a[0] - b[0]).map(x => x[1]).slice(0, 4);       // 読みこむ量をおさえるため、CPUの見た目は1回に4種類まで
    if (set.cpu !== '0' && !relay) for (let i = E.length; i < max; i++) E.push({ id: 'c' + i, name: names[i], type: pool[i % 4], col: col(), lane: order[i], num: order[i], cpu: 1, seed: r() * 1e9 | 0, lv: set.cpu });
    return { n: ++this.n * 10 + (Math.random() * 10 | 0), ev: set.ev, seed, theme: set.theme in THEMES ? set.theme : pickN(Object.keys(THEMES)), wind: Math.round((r() * 3.7 - 1.7) * 10) / 10, cpu: set.cpu, entries: E, names };
  }
  startEvent() { const cfg = this.makeCfg(); this.n = cfg.n; this.rdy = new Set(); if (!this.R.solo) this.net.send({ t: 'cfg', cfg }); this.runEvent(cfg); clearTimeout(this.rt); if (!this.R.solo) this.rt = setTimeout(() => this.tryGo(true), 20000); }
  async runEvent(cfg) {
    this.endEvent(); this.endAttract(); this.rebase(); this.pendGo = null; this.net.clearState(); this.sound.setMusic(false); this.sound.hush(); this.setTheme(cfg.theme); const pv = { n: cfg.n, ev: cfg.ev, theme: this.world.themeKey }; this.ui.nickOff(); this.ui.wait('競技場へ移動しています', '', 'leave', pv); this.pov.reset(); this.post.u.uDirt.value = 0; const E = this.ev = new CLS[cfg.ev](this, cfg); this.wake();
    try { await E.load(); } catch (e) { console.error(e); if (this.ev === E) { this.ui.toast('読み込みに失敗しました。電波を確かめてください', 4000); this.act('leave'); } return; } if (this.ev !== E) { E.dispose(); return; }
    // 1度描いてシェーダーを用意してから開始（開始直後のカクつき防止）
    E.warm?.(); this.renderer.compile(this.world.scene, this.cam); this.input.clear(); this.acts = 0; this.input.on = e => { this.acts++; E.input(e); };
    if (this.R.solo) this.ui.hide(); else this.ui.wait('みんなの準備を待っています', '', 'leave', pv);   // 始まると event.go() が閉じる
    if (this.R.solo) { E.go(this.net.now() + 350); } else if (this.net.isHost) { this.rdy.add(this.net.id); this.tryGo(); this.ui.hud(false); } else { this.net.send({ t: 'rdy', n: cfg.n }); if (this.pendGo?.n === cfg.n) E.go(this.pendGo.T0); }
  }
  tryGo(force) { const E = this.ev; if (!E || E.started || !this.rdy?.has(this.net.id)) return; const w = E.humans().filter(e => !this.rdy.has(e.id) && !this.isGone(e.id)); if (w.length && !force) { const L = w.map(e => e.id); this.waiting(L); this.net.send({ t: 'wt', L }); return; } clearTimeout(this.rt); const T0 = Math.round(this.net.now() + 900); this.net.send({ t: 'go', n: E.cfg.n, T0 }); E.go(T0); clearTimeout(this.ot); this.ot = setTimeout(() => { if (this.ev === E) E.checkDone(true); }, E.limit || 60000); }
  finalize(E, rows) { // ホスト：得点をつけて全員に配る
    const f = SCORE[E.cfg.ev]; for (const r of rows) { r.pts = r.rec == null ? 0 : Math.max(0, Math.floor(f(r.rec))); for (const p of this.R.players) if (p.id === r.id || r.ids?.includes(p.id)) p.pts = (p.pts || 0) + r.pts; delete r.x; } if (!this.R.solo) this.net.send({ t: 'final', n: E.cfg.n, rows, players: this.R.players }); E.onFinal(rows); }
  /** 自己ベストの保存とランキングへの登録。中継の演出より先にすませる（途中で閉じても記録が残るように） */
  keepResult(E, rows) {
    if (E.kept) return E.kept; const ev = E.cfg.ev, s = E.unit === 'm' ? -1 : 1, mine = r => r.id === this.net.id || !!r.ids?.includes(this.net.id), me = rows.find(mine), key = ev + (this.opt.easy ? 'E' : ''), old = this.pb[key]; let pb = false; if (me?.rec != null && (old == null || s * (me.rec - old) < 0)) { pb = old != null; this.pb[key] = me.rec; save('pb', this.pb); }
    E.kept = { mine, me, key, pb, rk: this.rankIn(E, me) }; return E.kept;
  }
  showResult(E, rows) {
    this.resAt = performance.now(); const ev = E.cfg.ev, unit = EVENTS[ev].unit, { mine, me, key, pb } = this.keepResult(E, rows);
    const q = E.cfg.recm; let vs = null; if (q && me) { me.name = this.me.name; for (const r of rows) { const z = r.id === 'rw' ? q.w : r.id === 'rj' ? q.j : null; if (z) { const [n, m] = z.n.split(/[（）]/); r.name = n; r.sub = `${r.id === 'rw' ? '世界記録' : '日本記録'}　${z.c ? z.c + ' ' : ''}${z.y}年${z.p ? ' ' + z.p : ''}${z.d ? '　' + z.d : ''}${m ? '　' + m : ''}`; } } if (me.rec != null) { vs = versus(q, me.rec, unit); const A = this.ach ||= load('ach', {}), a = A[ev + q.g] ||= {}; if (vs.w) a.w = 1; if (vs.j) a.j = 1; save('ach', A); if (vs.w || vs.j) this.world.startWave(); } }
    if (this.R.pub) { this.afk = this.acts ? 0 : (this.afk || 0) + 1; if (this.afk > 1) { this.afk = 0; this.act('leave'); this.ui.toast('操作がなかったので、対戦から抜けました', 5000); return; } }
    const x = E.stats?.() || []; if (this.pb[key] != null) x.push([this.opt.easy ? '自己ベスト（らくらく）' : '自己ベスト', fmt(this.pb[key], unit)]); this.ui.hud(false); this.ui.result({ ev, rows: rows.map(r => ({ ...r, me: mine(r), pb: mine(r) && pb })), host: this.R.host, solo: this.R.solo, pub: this.R.pub, vs, mine: x, info: q ? '' : E.wind != null ? `風 ${E.wind >= 0 ? '+' : '−'}${Math.abs(E.wind).toFixed(1)}m/s` : '' }); this.toRank(E, me); this.sound.fanfare(me?.rank === 1); this.input.on = null; if (me?.rec != null) this.sound.say(vs?.w ? (q.w.d ? 'wrp' : 'wr') : vs?.j ? (q.j.d ? 'jrp' : 'jr') : [rows.length > 1 ? 'r' + me.rank : [], pb ? 'pb' : 'end'], { cut: true });
  }
  /** 結果をみんなのランキングへ。順位が分かったら結果の画面に書く */
  /** 記録をランキングへ。結果は { p:順位, n:人数 } */
  async rankIn(E, me) {
    if (this.opt.easy || me?.rec == null || !this.rank.on) return null; const ev = E.cfg.ev; let team = null; if (ev === 'relay') { const H = this.R.players.filter(p => me.ids?.includes(p.id)); if (!H.length || H.some(p => !p.u)) return null; H.sort((a, b) => a.u < b.u ? -1 : 1); team = { u: H.map(p => p.u).join('.'), n: H.map(p => p.name).join('・') }; }
    const p = await this.rank.submit(ev, me.rec, team).catch(() => null); return { p, n: this.rank.list(ev).length };
  }
  async toRank(E) {
    const box = () => this.ev === E && this.ui.name === 'result' && $('#rkln'), put = t => { const b = box(); if (b) { b.hidden = !t; b.innerHTML = t; } }; let ok = false; const w = setTimeout(() => !ok && put('みんなのランキングを確認中…'), 250), q = await E.kept.rk; ok = true; clearTimeout(w); if (!q || this.rank.state === 'off') { put(''); return; } const { p, n } = q; if (p && p <= 10) setTimeout(() => box() && this.sound.say('rkin'), 2600); put(p && p <= 10 ? `<b>みんなのランキング ${p}位</b>${p === 1 && n > 1 ? '　トップ！' : ''}` : p ? `みんなのランキング ${p}位（10位まで表示）` : '');
  }
  toLobby() { this.endEvent(); if (!this.att) this.attract(); this.setTheme(HOME); if (this.R.rec) this.ui.record(this.R.rec.g); else if (this.R.pub) this.ui.pubRoom(this.R); else this.ui.lobby(this.R); this.sound.setMusic(true); }
  endEvent() { const E = this.ev; if (!E) return; this.ev = null; if (E.fin) { this.opt.runs = (this.opt.runs | 0) + 1; save('opt', this.opt); } save('lag', { v: +this.lag.v.toFixed(4) }); save('lagS', { v: +this.lagS.v.toFixed(4) }); if (this.R.host) this.R.players = this.R.players.filter(p => !p.off); clearTimeout(this.ot); clearTimeout(this.rt); this.input.on = this.input.raw = null; this.ui.hud(false); this.ui.msg(''); E.dispose(); this.wl?.release?.().catch(() => { }); this.world.flash.value = 0; this.post.u.uZone.value = 0; }
  quitEvent() { const E = this.ev; if (!E) return; if (this.R.pub) this.act('leave'); else if (this.R.solo) this.toLobby(); else if (E.mineRec === undefined) { E.submit(null, { note: '棄権' }); E.retired = true; this.ui.toast('棄権しました'); } }
}
const app = new App(); app.boot().catch(e => { console.error(e); const m = $('#bootmsg'); if (m) m.textContent = /webgl/i.test(e.message) ? 'この端末では3D表示が使えません。別のブラウザでためしてください。' : '読み込みに失敗しました。電波を確かめて、ページを開き直してください。'; });
