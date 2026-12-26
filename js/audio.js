// ─────────────────────────────────────────────────────────────
//  audio.js  効果音・歓声・音楽はその場で合成。実況は assets/voice.bin（VOICEVOX Nemo）
//  ぜんぶ同じ道（Web Audio）を通すので、「歓声は聞こえるのに実況だけ聞こえない」ことが起きない
// ─────────────────────────────────────────────────────────────
import { rng } from './rng.js';
import { PA, gapAfter } from './voice.js';
const AC = window.AudioContext || window.webkitAudioContext;
export const IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1);
const OLD = IOS && +(navigator.userAgent.match(/ OS (\d+)_/)?.[1] || 99) < 17;      // 古い iPhone は、無音を鳴らしつづけておかないと消音スイッチで消える
/** 0.25秒の無音（WAV）。iPhone に「音を出すページ」だと伝えるために使う */
const silence = () => { const n = 2000, b = new Uint8Array(44 + n * 2), d = new DataView(b.buffer), w = (o, t) => { for (let i = 0; i < t.length; i++) b[o + i] = t.charCodeAt(i); }; w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, 8000, true); d.setUint32(28, 16000, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true); return URL.createObjectURL(new Blob([b], { type: 'audio/wav' })); };
export class Sound {
  constructor(opt) { this.opt = opt; this.ok = false; this.crowdLv = .25; this.crowdNow = .2; this.zone = 0; this.clapT = 0; this.vc = new Map(); this.vid = 0; this.talk = 0; this.vs = []; this.fails = 0; }
  // ── 音を出せるようにする ──
  /** 画面に触れたときに呼ぶ。go=false は指を置いただけ（iPhone は、はなした時だけを「操作」と数える） */
  unlock(go = true) {
    if (!AC || !go || this.opt.sound === false) return; const c = this.c; if (!c || c.state === 'closed' || c.state === 'interrupted' || this.stale) return this.start();
    if (c.state !== 'running') { this.session(); c.resume()?.catch?.(() => { }); clearTimeout(this.wt); this.wt = setTimeout(() => { if (c === this.c && c.state !== 'running' && ++this.fails < 4) this.stale = true; }, 700); } else this.fails = 0;
  }
  /** 音の出口をつくる。ほかのアプリから戻ったあとの iPhone は「動いているのに無音」になることがあるので、そのときもここで作り直す */
  start() {
    this.stale = false; this.close(); this.session(); let c; try { c = new AC({ latencyHint: 'interactive' }); } catch { try { c = new AC(); } catch { return; } } this.c = c; c.onstatechange = () => { if (c === this.c && c.state === 'interrupted') this.stale = true; }; this.build();
    try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0); } catch { } if (c.state !== 'running') c.resume()?.catch?.(() => { }); this.lt = -1; this.ln = performance.now();
  }
  close() { const c = this.c; this.ok = false; this.c = null; this.vid++; this.vs = []; this.talk = 0; if (!c) return; c.onstatechange = null; try { c.close()?.catch?.(() => { }); } catch { } }
  /** iPhone の消音スイッチが入っていても、ゲームの音が鳴るようにする */
  session() {
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { } if (!IOS) return;
    try { let a = this.sil; if (!a) { a = this.sil = document.createElement('audio'); a.setAttribute('playsinline', ''); a.disableRemotePlayback = true; a.loop = OLD || !navigator.audioSession; a.src = silence(); } if (a.readyState) a.currentTime = 0; a.play()?.catch?.(() => { }); } catch { }
  }
  /** 画面からはなれた・もどった */
  away() { try { this.sil?.pause(); } catch { } }
  returned() { if (IOS && this.c) this.stale = true; }
  /** 設定の「音」 */
  setSound(on) { if (on) this.start(); else { this.close(); this.away(); try { if (navigator.audioSession) navigator.audioSession.type = 'auto'; } catch { } } }
  /** いまの音の大きさ（0〜1）。「音をためす」で使う */
  level() { const a = this.an; if (!this.ok || !a) return 0; const d = this.ad ||= new Uint8Array(1024); a.getByteTimeDomainData(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v - 128)); return m / 128; }
  /** 歓声・拍手・足音などの元をつくっておく（はじめのタップで画面が止まらないように、先に呼ぶ） */
  prep() {
    if (this.B) return this.B; const r = rng(5), mk = (sec, S, ch, fn) => { const n = sec * S | 0; let b; try { b = new AudioBuffer({ numberOfChannels: ch, length: n, sampleRate: S }); } catch { if (!this.c) throw 0; b = this.c.createBuffer(ch, n, S); } for (let k = 0; k < ch; k++) fn(b.getChannelData(k), S, k); return b; };
    const B = {}, SR = 22050; B.noise = mk(2, 44100, 1, a => { for (let i = 0; i < a.length; i++) a[i] = r() * 2 - 1; });
    // 歓声：たくさんの「ワー」を重ねる
    const loopFade = (a, n) => { for (let i = 0; i < n; i++) { const t = i / n; a[i] = a[i] * t + a[a.length - n + i] * (1 - t); } };
    B.roar = mk(5, SR, 2, (a, S) => { const tmp = new Float32Array(a.length); for (let v = 0; v < 46; v++) { const f0 = (r() < .55 ? 130 + r() * 110 : 230 + r() * 170), st = r() * a.length | 0, L = (.7 + r() * 2.2) * S | 0, vib = 4 + r() * 3, am = .3 + r() * .7, f1 = 620 + r() * 260, f2 = 1050 + r() * 420; let ph = r(), y1 = 0, y2 = 0, z1 = 0, z2 = 0; const w1 = 2 * Math.cos(6.283 * f1 / S) * .965, w2 = 2 * Math.cos(6.283 * f2 / S) * .96; for (let i = 0; i < L; i++) { const e = Math.min(1, i / (S * .12)) * Math.min(1, (L - i) / (S * .35)); ph += f0 * (1 + .02 * Math.sin(i / S * vib * 6.283)) * (1 + .12 * Math.min(1, i / (S * .2)) - .08 * i / L) / S; ph -= ph | 0; const x = (ph * 2 - 1) * .5 + (r() - .5) * .5; const o = x + w1 * y1 - .931 * y2; y2 = y1; y1 = o; const q = x + w2 * z1 - .9216 * z2; z2 = z1; z1 = q; tmp[(st + i) % a.length] += (o * .06 + q * .045) * e * am; } } let l = 0; for (let i = 0; i < a.length; i++) { l += (r() * 2 - 1 - l) * .22; a[i] = Math.tanh(tmp[i] * .5) * .55 + l * .25; } });
    B.murmur = mk(6, SR, 2, (a, S) => { let l = 0, m = 0; for (let i = 0; i < a.length; i++) { const w = r() * 2 - 1; l += (w - l) * .09; m += (l - m) * .012; a[i] = (l - m) * 1.6 * (.75 + .25 * Math.sin(i / S * 1.7) * Math.sin(i / S * .63 + 1)); } loopFade(a, S * .5); });
    const clap = (a, S, t0, am) => { const n = S * .03 | 0, s = t0 | 0, k = .35 + r() * .5; let y = 0; for (let i = 0; i < n; i++) { const x = (r() * 2 - 1) * Math.exp(-i / (S * .0055)); y = x - y * k * .5; if (s + i < a.length) a[s + i] += y * am; } };
    B.applause = mk(4, SR, 2, (a, S) => { for (let i = 0; i < 900; i++) clap(a, S, r() * a.length, (.05 + r() * r() * .5) * .5); });
    B.clap = mk(.35, SR, 2, (a, S) => { for (let i = 0; i < 70; i++) clap(a, S, Math.max(0, (.03 + (r() + r() - 1) * .022)) * S, (.1 + r() * .35) * .6); });
    // 足音：地面をたたく音＋ピンがかむ音＋重さ。小さいスピーカーでも聞こえる高さ（300〜3000Hz）を中心にする
    B.step = [0, 1, 2, 3].map(() => mk(.16, 32000, 1, (a, S) => {
      const bp = (f, q) => { const w = 6.283 * f / S, al = Math.sin(w) / (2 * q), c = 2 * Math.cos(w), n = 1 + al; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; return x => { const y = (al * (x - x2) + c * y1 - (1 - al) * y2) / n; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; };
      const A = bp(620 + r() * 120, .9), C = bp(1750 + r() * 350, 1), D = bp(4300 + r() * 700, .8), off = (.016 + r() * .006) * S; let ph = 0, m = 0; for (let i = 0; i < a.length; i++) { const t = i / S, w = r() * 2 - 1, u = Math.min(1, i / (S * .0008)), k = i > off ? Math.exp(-(i - off) / (S * .012)) : 0; ph += (62 + 150 * Math.exp(-t / .018)) / S; a[i] = u * (A(w * Math.exp(-t / .020)) * 3.4 + C(w * Math.exp(-t / .010)) * 2.3 + D(w * (Math.exp(-t / .006) + k * .45)) * 1.1 + Math.sin(ph * 6.283) * Math.exp(-t / .026) * .75) * Math.min(1, (a.length - i) / (S * .02)); m = Math.max(m, Math.abs(a[i])); } for (let i = 0; i < a.length; i++) a[i] /= m;
    })); return this.B = B;
  }
  build() {
    const c = this.c, B = this.prep(), g = (v, to) => { const n = c.createGain(); n.gain.value = v; n.connect(to); return n; }, lpf = (f, to) => { const n = c.createBiquadFilter(); n.type = 'lowpass'; n.frequency.value = f; n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .002; comp.release.value = .16; this.master = g(.9, comp);
    // 大きすぎる音の角をまるめて、割れた音にしない
    const soft = c.createWaveShaper(), cv = new Float32Array(2049); for (let i = 0; i < 2049; i++) { const v = (i / 1024 - 1) * 2, a = Math.abs(v); cv[i] = Math.sign(v) * (a < .7 ? a : .7 + .28 * Math.tanh((a - .7) / .28)); } soft.curve = cv; soft.connect(c.destination); comp.connect(g(.64, soft)); this.out = soft; this.an = c.createAnalyser(); this.an.fftSize = 1024; soft.connect(this.an);
    this.bed = g(1, this.master); this.lp = lpf(20000, this.bed);        // bed：実況の間、歓声と風を下げる　lp：ゾーン中は外の音がこもる
    this.sfx = g(1, this.master); this.crowdBus = g((this.opt.crowd ?? .8) * .68, this.lp); this.mus = g(0, this.master); this.windG = g(0, this.lp); this.vo = g(1, this.master); this.pa = g(.95, this.master); for (const [t, v] of [[.115, .26], [.27, .13]]) { const d = c.createDelay(.5); d.delayTime.value = t; this.pa.connect(d); d.connect(lpf(2400, g(v, this.master))); }
    const loop = (b, g0) => { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const n = g(g0, this.crowdBus); s.connect(n); s.start(0, Math.random() * b.duration); return n; };
    this.gMur = loop(B.murmur, .35); this.gRoar = loop(B.roar, 0); this.gApp = loop(B.applause, 0);
    const w = c.createBufferSource(); w.buffer = B.noise; w.loop = true; const wf = this.windF = c.createBiquadFilter(); wf.type = 'bandpass'; wf.frequency.value = 500; wf.Q.value = .6; w.connect(wf); wf.connect(this.windG); w.start(); this.ok = true; this.mw = c.currentTime + .05; this.setMusic(this.wantMusic);
  }
  get t() { return this.c ? this.c.currentTime : 0; }
  env(v, a, d, to, when = this.t) { const n = this.c.createGain(); n.gain.setValueAtTime(0.0001, when); n.gain.linearRampToValueAtTime(v, when + a); n.gain.exponentialRampToValueAtTime(.0001, when + a + d); n.connect(to); return n; }
  pan(p, to) { if (!this.c.createStereoPanner) return to; const n = this.c.createStereoPanner(); n.pan.value = Math.max(-1, Math.min(1, p)); n.connect(to); return n; }
  hiss(type, f, q, v, a, d, { when, to, f2, pan = 0 } = {}) { if (!this.ok) return; when ??= this.t; const s = this.c.createBufferSource(); s.buffer = this.B.noise; const b = this.c.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, when); if (f2) b.frequency.exponentialRampToValueAtTime(f2, when + a + d); b.Q.value = q; s.connect(b); b.connect(this.env(v, a, d, pan ? this.pan(pan, to || this.sfx) : to || this.sfx, when)); s.start(when, Math.random() * 1.5, a + d + .05); }
  tone(f, v, a, d, { type = 'sine', when, f2, to, pan = 0 } = {}) { if (!this.ok) return; when ??= this.t; const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, when); if (f2) o.frequency.exponentialRampToValueAtTime(f2, when + a + d); o.connect(this.env(v, a, d, pan ? this.pan(pan, to || this.sfx) : to || this.sfx, when)); o.start(when); o.stop(when + a + d + .05); }
  // ── 効果音 ──
  gun(delay = 0) { if (!this.ok) return; const w = this.t + delay; this.hiss('highpass', 700, .3, .95, .001, .16, { when: w }); this.hiss('bandpass', 1500, .7, .8, .001, .22, { when: w, f2: 500 }); this.tone(170, .9, .001, .24, { f2: 42, when: w }); for (const [d, v] of [[.11, .42], [.21, .30], [.36, .20], [.55, .13], [.80, .08], [1.1, .05]]) this.hiss('lowpass', 1900 - d * 1200, .4, v, .008, .30, { when: w + d }); }
  /** 足音。self=false はとなりの選手 */
  step(side, v = 8, self = true, pan = 0, gain = 1) {
    if (!this.ok) return; const c = this.c, s = c.createBufferSource(), g = c.createGain(), k = Math.min(1, .45 + v / 18) * gain * (self ? 1.05 : .42); s.buffer = this.B.step[Math.random() * 4 | 0]; s.playbackRate.value = (self ? 1 : .92) * (.94 + Math.random() * .12); g.gain.value = k; s.connect(g); g.connect(this.pan(self ? (side ? .3 : -.3) : pan, self ? this.sfx : this.bed)); s.start();
  }
  tap(j) { const f = [0, 520, 780, 1180][j]; if (j) this.tone(f, .05 + j * .014, .001, .05, { type: 'triangle' }); if (j === 3) this.tone(f * 1.5, .035, .001, .07, { type: 'sine' }); }
  breath(out, v = .5) { this.hiss('bandpass', out ? 900 : 1700, 1.1, (.05 + .09 * v) * 2, out ? .03 : .06, out ? .20 : .13, { f2: out ? 520 : 2300 }); }
  heart(v = .5) { for (const [w, k] of [[0, 1], [.15, .7]]) { const when = this.t + w; this.tone(58, .8 * v * k, .005, .10, { f2: 38, when }); this.tone(172, .34 * v * k, .004, .075, { type: 'triangle', f2: 96, when }); this.hiss('bandpass', 330, 1.4, .5 * v * k, .004, .05, { f2: 190, when }); } }
  crash() { for (let i = 0; i < 7; i++) this.hiss('bandpass', 400 + Math.random() * 2600, 6, .5 * Math.exp(-i * .3), .001, .07 + Math.random() * .1, { when: this.t + i * .045 * Math.random() }); this.tone(230, .5, .001, .16, { type: 'square', f2: 90 }); this.tone(900, .16, .001, .3, { type: 'triangle', f2: 760 }); }
  clip() { this.hiss('bandpass', 1500, 4, .4, .001, .06); this.tone(420, .22, .001, .09, { type: 'triangle', f2: 260 }); }
  whoosh(v = .5, d = .35) { this.hiss('bandpass', 420, .9, v, d * .4, d * .6, { f2: 1500 }); }
  sand() { this.hiss('lowpass', 2600, .5, 1.0, .004, .34, { f2: 500 }); this.hiss('highpass', 2600, .4, .3, .02, .5); this.tone(80, .8, .003, .16, { f2: 40 }); }
  stab() { this.tone(130, .9, .001, .12, { f2: 55 }); this.hiss('lowpass', 900, 1, .6, .001, .09); this.tone(310, .16, .002, .5, { type: 'triangle', f2: 296 }); }
  thud(v = 1) { this.tone(92, .95 * v, .002, .20, { f2: 38 }); this.hiss('lowpass', 1300, .8, .75 * v, .002, .16, { f2: 260 }); this.hiss('bandpass', 2400, .8, .22 * v, .003, .12); }
  /** マットに落ちる・バーが落ちる・棒がしなる・水しぶき */
  mat(v = 1) { this.hiss('lowpass', 700, .6, 1.0 * v, .012, .38, { f2: 130 }); this.tone(64, .8 * v, .006, .26, { f2: 34 }); this.hiss('bandpass', 1500, .7, .22 * v, .02, .3); }
  bar(v = 1) { const w = this.t; for (const [t, k] of [[0, 1], [.34, .7], [.52, .45], [.63, .3]]) { this.tone(1180, .20 * v * k, .001, .22, { type: 'triangle', f2: 1120, when: w + t }); this.tone(2630, .08 * v * k, .001, .16, { when: w + t }); this.hiss('bandpass', 3200, 2, .20 * v * k, .001, .05, { when: w + t }); } }
  twang(v = 1) { this.tone(150, .34 * v, .02, .7, { type: 'triangle', f2: 420 }); this.hiss('bandpass', 700, 2, .25 * v, .08, .6, { f2: 1900 }); }
  splash(v = 1) { this.hiss('lowpass', 3800, .4, .95 * v, .006, .42, { f2: 700 }); this.hiss('highpass', 2500, .5, .45 * v, .02, .6); this.tone(120, .4 * v, .004, .14, { f2: 60 }); }
  baton() { this.tone(1500, .3, .001, .06, { type: 'triangle' }); this.tone(2300, .14, .001, .05); }
  click() { this.tone(660, .12, .001, .05, { type: 'triangle' }); } ok_() { this.tone(660, .13, .002, .08, { type: 'triangle' }); this.tone(990, .13, .002, .14, { type: 'triangle', when: this.t + .07 }); }
  back() { this.tone(440, .10, .001, .06, { type: 'triangle', f2: 330 }); } tick(hi) { this.tone(hi ? 1320 : 880, .2, .001, .09, { type: 'square' }); }
  /** 最後の1周の鐘 */
  bell(n = 9) { if (!this.ok) return; for (let i = 0; i < n; i++) { const w = this.t + i * .26, v = .30 * Math.exp(-i * .06); for (const [f, k, d] of [[1046, 1, .9], [2093 * 1.19, .55, .6], [3140, .34, .4], [4186 * 1.02, .2, .22], [622, .4, 1.1]]) this.tone(f, v * k, .002, d, { when: w }); this.hiss('highpass', 5200, .5, v * .5, .001, .03, { when: w }); } }
  /** 体がぶつかる音 */
  bump(v = 1, pan = 0) { this.tone(92, .75 * v, .002, .12, { f2: 46, pan }); this.hiss('lowpass', 900, .7, .5 * v, .002, .09, { pan }); this.hiss('bandpass', 2600, .8, .16 * v, .004, .07, { pan }); this.hiss('bandpass', 620, 2.2, .22 * v, .02, .16, { f2: 380, pan }); }
  buzz() { this.tone(150, .35, .004, .5, { type: 'sawtooth' }); this.tone(157, .3, .004, .5, { type: 'sawtooth' }); }
  zoneIn() { if (!this.ok) return; for (const [i, f] of [392, 523, 659, 784].entries()) this.tone(f, .10, .02, .7, { when: this.t + i * .05 }); this.whoosh(.4, .6); }
  join() { this.tone(523, .12, .004, .12, { type: 'triangle' }); this.tone(784, .12, .004, .2, { type: 'triangle', when: this.t + .1 }); }
  stamp() { this.tone(880, .12, .002, .09, { f2: 1320 }); }
  fanfare(win) { if (!this.ok) return; const n = win ? [[523, 0], [523, .14], [523, .28], [698, .42], [880, .7], [784, .92], [880, 1.06]] : [[523, 0], [587, .16], [659, .32], [523, .6]]; for (const [f, d] of n) { this.tone(f, .20, .008, win ? .34 : .22, { type: 'sawtooth', when: this.t + d }); this.tone(f * 1.26, .11, .008, .3, { type: 'sawtooth', when: this.t + d }); this.tone(f / 2, .17, .008, .3, { type: 'square', when: this.t + d }); } }
  clapOnce(v = .8) { if (!this.ok) return; const s = this.c.createBufferSource(); s.buffer = this.B.clap; const g = this.c.createGain(); g.gain.value = v; s.connect(g); g.connect(this.crowdBus); s.start(); }
  roarHit(v = 1) { if (!this.ok) return; this.surge = Math.max(this.surge || 0, v); }
  // ── 毎フレーム ──
  update(dt, { v = 0, crowd = .25, zone = 0 } = {}) {
    if (!this.ok) return; const now = performance.now(), ct = this.c.currentTime; if (ct !== this.lt) { this.lt = ct; this.ln = now; } else if (this.c.state === 'running' && now - this.ln > 1200 && !document.hidden) { this.stale = true; this.ln = now; }   // 時計が止まっている＝音が出ていない
    this.surge = Math.max(0, (this.surge || 0) - dt * .42); const tgt = Math.min(1.25, crowd + this.surge); this.crowdNow += (tgt - this.crowdNow) * (1 - Math.exp(-dt * (tgt > this.crowdNow ? 5 : 1.2))); const k = this.crowdNow, t = this.t, s = (p, x, c = .08) => p.setTargetAtTime(x, t, c);
    s(this.gMur.gain, .22 + k * .25); s(this.gRoar.gain, Math.max(0, k - .22) ** 1.2 * 1.05); s(this.gApp.gain, Math.max(0, k - .45) * .55); s(this.windG.gain, Math.min(1, v / 13) ** 2 * .34 * (1 - zone * .4)); s(this.windF.frequency, 260 + v * 62); s(this.lp.frequency, zone > .05 ? 20000 * Math.pow(.028, zone) : 20000, .15);
  }
  // ── 音楽（メニュー用の軽いビート） ──
  setMusic(on) { this.wantMusic = on; if (!this.ok) return; this.mus.gain.setTargetAtTime(on && this.opt.bgm !== false ? .8 : 0, this.t, .4); if (on && !this.mt) { this.mn = 0; this.mw = this.t + .05; this.mt = setInterval(() => this.beat(), 60); } if (!on && this.mt) { clearInterval(this.mt); this.mt = null; } }
  beat() { const S = 60 / 126 / 4, o = { to: this.mus }; if (this.mw < this.t - .3) this.mw = this.t; while (this.mw < this.t + .16) { const n = this.mn++, w = this.mw, b = n % 16, bar = (n / 16 | 0) % 4; if (b % 4 === 0) this.tone(120, .5, .002, .13, { ...o, f2: 42, when: w }); if (b === 4 || b === 12) this.hiss('bandpass', 1700, .8, .22, .001, .09, { ...o, when: w }); if (b % 2 === 0) this.hiss('highpass', 7500, .5, b % 4 === 2 ? .075 : .035, .001, .035, { ...o, when: w }); const R = [55, 55, 65.41, 49][bar]; if ([0, 3, 6, 10, 14].includes(b)) this.tone(R, .26, .004, .15, { ...o, type: 'triangle', when: w }); const P = [0, 7, 12, 15, 19, 15, 12, 7]; if (b % 2 === 0) this.tone(R * 4 * Math.pow(2, P[(b / 2 + bar * 3) % 8] / 12), .035, .003, .16, { ...o, type: 'square', when: w }); this.mw += S; } }
  // ── 声 ──
  /** 実況の声を読みこむ（ゲームの読みこみが終わってから、うしろで） */
  async loadVoice() {
    if (this.vx || this.vl || this.opt.voice === false || this.opt.sound === false) return; this.vl = true;
    for (let i = 0; i < 5 && !this.vx; i++) try { const q = await fetch(new URL('../assets/voice.bin', import.meta.url)); if (!q.ok) throw 0; const b = await q.arrayBuffer(), n = new DataView(b).getUint32(4, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 8, n))), m = new Map(); for (const k in h) m.set(k, { o: 8 + n + h[k][0], n: h[k][1], d: h[k][2] / 1000 }); this.vb = b; this.vx = m; } catch { await new Promise(r => setTimeout(r, 2000 * (i + 1))); } this.vl = false;
  }
  dec(k) { const x = this.vx.get(k), a = this.vb.slice(x.o, x.o + x.n), c = this.c; return new Promise((ok, ng) => { const p = c.decodeAudioData(a, ok, ng); p?.catch?.(ng); }); }
  /** mp3 は端末によって頭に入る無音の長さがちがう。目印の入った音を1つ開いて、ずれを測る */
  shift() { return this.vd ||= this.dec('_').then(b => { const a = b.getChannelData(0); let m = 0, p = 0; for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > m) { m = v; p = i; } } return Math.max(0, p / b.sampleRate - .2002); }).catch(e => { this.vd = null; throw e; }); }
  word(k) {
    let p = this.vc.get(k); if (p) return p; p = Promise.all([this.dec(k), this.shift()]).then(([b, o]) => ({ b, o, d: Math.min(this.vx.get(k).d, b.duration - o) })); p.catch(() => { if (this.vc.get(k) === p) this.vc.delete(k); }); this.vc.set(k, p); if (this.vc.size > 80) this.vc.delete(this.vc.keys().next().value); return p;
  }
  /** 使いそうな言葉を先に開いておく */
  warm(k) { if (this.ok && this.vx && this.opt.voice !== false) for (const n of k.flat(9)) if (this.vx.has(n)) this.word(n).catch(() => { }); }
  /** 実況。k：voice.bin の見出しの並び。つづけて読む。cut=true は、いまの声を止めて読む */
  say(k, { cut = false } = {}) {
    if (!this.ok || !this.vx || this.opt.voice === false) return; const L = [k].flat(9).filter(n => this.vx.has(n)); if (!L.length || (!cut && performance.now() < this.talk)) return; if (cut) this.hush(); const id = ++this.vid, c = this.c; this.talk = performance.now() + 1500;
    Promise.all(L.map(n => this.word(n))).then(B => {
      if (id !== this.vid || c !== this.c || !this.ok) return; const t0 = c.currentTime + .02, G = c.createGain(); let w = t0; G.connect(PA.has(L[0]) ? this.pa : this.vo); this.vg = G; this.vs = B.map((b, i) => { const s = c.createBufferSource(); s.buffer = b.b; s.connect(G); s.start(w, b.o, b.d); w += b.d + gapAfter(L[i]); return s; });
      this.talk = performance.now() + (w - t0) * 1000; const q = this.bed.gain; q.cancelScheduledValues(t0); q.setTargetAtTime(.5, t0, .05); q.setTargetAtTime(1, w - .05, .22);
    }).catch(() => { if (id === this.vid) this.talk = 0; });
  }
  get talking() { return performance.now() < this.talk; }
  hush() { this.vid++; this.talk = 0; if (!this.ok || !this.vs.length) return; const t = this.t; try { this.vg.gain.setTargetAtTime(0, t, .012); for (const s of this.vs) s.stop(t + .06); } catch { } this.vs = []; const q = this.bed.gain; q.cancelScheduledValues(t); q.setTargetAtTime(1, t, .1); }
}
