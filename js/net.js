// ─────────────────────────────────────────────────────────────
//  net.js  通信（部屋番号でつながる・時計あわせ・自動再接続）
//
//  1) まず WebRTC（PeerJS）で端末どうしを直接つなぐ … 速い
//  2) つながらない回線では MQTT の公開中継サーバーに自動で切りかえる
//  どちらもアカウント登録・費用は不要。送るのはニックネームと走りの数値だけ。
// ─────────────────────────────────────────────────────────────
const NS = 'tfgame-pov-v1-';
const Q = new URLSearchParams(location.search);
// テスト用：?signal=127.0.0.1:9000 で手元のサーバーを使う
const LOCAL = Q.get('signal');
const ICE = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }, { urls: 'stun:stun.cloudflare.com:3478' }, { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478'], username: 'peerjs', credential: 'peerjsp' }];
const BROKERS = LOCAL ? (Q.get('mqtt') ? ['ws://' + Q.get('mqtt') + '/mqtt'] : []) : ['wss://broker.emqx.io:8084/mqtt', 'wss://broker.hivemq.com:8884/mqtt', 'wss://test.mosquitto.org:8081/mqtt', 'wss://mqtt.eclipseprojects.io/mqtt'];
const rid = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let peerLib; const loadPeer = () => peerLib ||= new Promise((ok, ng) => { if (window.Peer) return ok(window.Peer); const s = document.createElement('script'); s.src = new URL('../vendor/peerjs.min.js', import.meta.url).href; s.onload = () => ok(window.Peer || window.peerjs?.Peer); s.onerror = ng; document.head.append(s); });

// ── とても小さな MQTT クライアント ───────────────────────
class Mqtt {
  constructor(url) { this.url = url; this.subs = new Map(); this.wild = []; this.wait = new Map(); this.pid = 0; this.open = false; }
  connect(ms = 7000) {
    return new Promise((ok, ng) => {
      let ws; try { ws = this.ws = new WebSocket(this.url, 'mqtt'); } catch (e) { return ng(e); } ws.binaryType = 'arraybuffer'; const to = setTimeout(() => { ng(new Error('timeout')); this.close(); }, ms);
      ws.onopen = () => { const id = this.str('tf' + rid(12)); this.raw(0x10, [...this.str('MQTT'), 4, 2, 0, 40, ...id]); };
      ws.onerror = () => { clearTimeout(to); ng(new Error('ws')); }; ws.onclose = () => { this.open = false; clearInterval(this.ka); this.onclose?.(); };
      ws.onmessage = e => { this.buf = this.buf?.length ? this.cat(this.buf, new Uint8Array(e.data)) : new Uint8Array(e.data); for (; ;) { const p = this.take(); if (!p) break; const t = p.h >> 4; if (t === 13) this.pong = true; if (t === 2) { clearTimeout(to); if (p.b[1]) { ng(new Error('refused')); this.close(); } else { this.open = true; this.ka = setInterval(() => this.raw(0xC0, []), 25000); ok(this); } } else if (t === 4) { const id = p.b[0] << 8 | p.b[1]; this.wait.get(id)?.(true); this.wait.delete(id); } else if (t === 9) this.onsub?.(); else if (t === 3) this.got(p); } };
    });
  }
  got(p) {
    const l = p.b[0] << 8 | p.b[1], tp = new TextDecoder().decode(p.b.subarray(2, 2 + l)), f = this.subs.get(tp) || this.wild.find(w => tp.startsWith(w[0]))?.[1]; if (!f) return;
    let o; const u = p.b.subarray(2 + l); try { o = u.length ? JSON.parse(new TextDecoder().decode(u)) : null; } catch { return; } try { f(o, tp, !!(p.h & 1)); } catch (e) { console.error(e); }
  }
  cat(a, b) { const c = new Uint8Array(a.length + b.length); c.set(a); c.set(b, a.length); return c; }
  take() { const b = this.buf; if (!b || b.length < 2) return null; let l = 0, m = 1, i = 1; for (; ;) { if (i >= b.length) return null; const x = b[i++]; l += (x & 127) * m; m *= 128; if (!(x & 128)) break; } if (b.length < i + l) return null; const p = { h: b[0], b: b.subarray(i, i + l) }; this.buf = b.slice(i + l); return p; }
  str(s) { const u = new TextEncoder().encode(s); return [u.length >> 8, u.length & 255, ...u]; }
  raw(h, body) { if (this.ws?.readyState !== 1) return false; const L = []; let n = body.length; do { let x = n % 128; n = n / 128 | 0; if (n) x |= 128; L.push(x); } while (n); this.ws.send(new Uint8Array([h, ...L, ...body])); return true; }
  /** 受けとる。最後が '+' の題名は、その階層ぜんぶ */
  sub(t, f) { if (t.endsWith('+')) this.wild.push([t.slice(0, -1), f]); else this.subs.set(t, f); this.raw(0x82, [0, 1, ...this.str(t), 0]); }
  pub(t, o) { return this.raw(0x30, [...this.str(t), ...new TextEncoder().encode(JSON.stringify(o))]); }
  /** 中継サーバーに残しておく知らせ（o=null で消す）。とどいたら true */
  keep(t, o, ms = 5000) { const id = this.pid = this.pid % 65000 + 1; return new Promise(ok => { this.wait.set(id, ok); setTimeout(() => { this.wait.delete(id); ok(false); }, ms); if (!this.raw(0x33, [...this.str(t), id >> 8, id & 255, ...(o == null ? [] : new TextEncoder().encode(JSON.stringify(o)))])) ok(false); }); }
  get busy() { return (this.ws?.bufferedAmount || 0) > 8000; }
  /** 生きているか確かめる（返事がなければ閉じる → onclose でつなぎ直し） */
  check() { this.pong = false; this.raw(0xC0, []); setTimeout(() => { if (!this.pong) this.close(); }, 2500); }
  close() { clearInterval(this.ka); try { this.ws?.close(); } catch { } }
}

// ── だいじな知らせを「順番どおり・1回だけ・かならず」とどける ─────
//  スマホの回線は、一瞬切れたり遅れたりする。番号をつけて送り、受けとった返事が来るまで送り直す。
//  つなぎ直したときも続きから送るので、「つぎの試技」や「結果」の知らせが消えて止まることがない。
class Mail {
  constructor(put, got, rto) { this.put = put; this.got = got; this.rto = rto; this.n = 0; this.q = []; this.i = 0; this.w = new Map(); }
  send(o) { this.q.push({ n: ++this.n, o, t: -1e9, c: 0 }); this.flush(); }
  /** 返事のない知らせを送り直す。all：つなぎ直した直後など、すぐ全部 */
  flush(all) { const now = performance.now(), r = this.rto(); for (const m of this.q.slice(0, 30)) if (all || now - m.t > Math.min(2500, r * 1.5 ** Math.min(6, m.c - 1))) { if (this.put({ t: 'm', n: m.n, a: this.i, o: m.o }) === false) return; m.t = now; m.c++; } }
  recv(p) {
    this.ack(p.a); if (p.n > this.i && p.n < this.i + 400) this.w.set(p.n, p.o); const L = []; while (this.w.has(this.i + 1)) { L.push(this.w.get(++this.i)); this.w.delete(this.i); } this.put({ t: 'k', a: this.i }); for (const o of L) try { this.got(o); } catch (e) { console.error(e); } }
  ack(a) { while (this.q.length && this.q[0].n <= a) this.q.shift(); }
}

export { Mqtt, BROKERS, ICE, loadPeer, NS, rid };
export class Net {
  constructor() { this.h = {}; this.links = new Map(); this.mails = new Map(); this.st = new Map(); this.sv = 0; this.id = sessionStorage.getItem('tf_id') || rid(); try { sessionStorage.setItem('tf_id', this.id); } catch { } this.isHost = false; this.off = 0; this.rtt = 0; this.sync = []; this.up = null; this.mb = null; this.code = ''; this.mode = ''; setInterval(() => { this.mb?.flush(); for (const m of this.mails.values()) m.flush(); }, 150); setInterval(() => this.pump(), 24); }
  on(k, f) { (this.h[k] ||= []).push(f); return this; }
  emit(k, ...a) { for (const f of this.h[k] || []) f(...a); }
  get connected() { return this.isHost || !!this.up; }
  /** 全員共通の時計（ミリ秒） */
  now() { return performance.now() + performance.timeOrigin % 1e9 + this.off; }

  // ── ホスト ────────────────────────────────
  /** fixed を渡すと、その番号の部屋になる（先に使われていたら 'taken' を返す） */
  async host(fixed) {
    this.isHost = true; this.off = 0; this.closed = false; this.yielded = false; this.pub = !!fixed; this.sid = rid(6); this.mails.clear(); this.clearState(); const Peer = await loadPeer().catch(() => null); let okP = false;
    for (let k = 0; k < 6 && !this.closed; k++) {
      this.code = fixed || LOCAL && Q.get('code') || String(1000 + Math.floor(Math.random() * 9000)); if (!Peer) break; const r = await this.hostPeer(Peer, this.code); if (r === true) { okP = true; break; } if (r !== 'taken') break; if (fixed) { this.isHost = false; return 'taken'; }
    }
    if (fixed && !okP) { this.isHost = false; return 'nosignal'; }
    const br = BROKERS.map(u => this.hostMqtt(u)); if (!okP) { const any = await Promise.any(br.map(p => p.then(x => x || Promise.reject()))).catch(() => false); if (!any) { this.isHost = false; throw new Error('offline'); } }
    clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 1000); return this.code;
  }
  /**
   * ランダム対戦：決まった番号の部屋（q版-1, q版-2 …）を順に見ていく。
   * あいていれば自分がその部屋になって待ち、だれかがいれば中に入る。戻り値 {role:'host'|'join', n} か null
   */
  async quick(ver, profile, stop = () => false, status = () => { }) {
    for (let n = 1; n <= 8 && !stop(); n++) {
      const code = `q${ver}-${n}`; status(n); let h = await this.host(code); if (stop()) return null; if (h === code) return { role: 'host', n, code };
      if (h === 'nosignal') return this.quickRelay(ver, profile, stop);
      this.full = false; try { await this.join(code, profile(), () => { }, { p: 5200, m: 3000 }); if (!this.full) return { role: 'join', n, code }; } catch { } this.leave(); if (stop()) return null;      // 満員か、返事がない部屋 → つぎへ
    }
    return null;
  }
  /** 直接つなぐ仲立ちのサーバーが使えない回線：中継サーバーだけで同じことをする */
  async quickRelay(ver, profile, stop) {
    for (let n = 1; n <= 3 && !stop(); n++) {
      const code = `q${ver}-${n}`; this.full = false; this.closed = false; this.code = code; this.profile = profile(); this.unavail = true; this.fresh(); const link = await this.first(BROKERS.map(u => this.joinMqtt(u, code))); if (stop()) { link?.close(); return null; } if (link) { this.adopt(link); await this.settle(); if (!this.full) return { role: 'join', n, code }; this.leave(); continue; }
      if (!link) { this.isHost = true; this.closed = false; this.yielded = false; this.pub = true; this.peer = null; this.sid = rid(6); this.mails.clear(); this.clearState(); const ok = await Promise.any(BROKERS.map(u => this.hostMqtt(u)).map(p => p.then(x => x || Promise.reject()))).catch(() => false); if (!ok) { this.isHost = false; return null; } clearInterval(this.timer); this.timer = setInterval(() => this.tick(), 1000); return { role: 'host', n, code }; }
    }
    return null;
  }
  /** 直接つなぐ回線1本。大事な知らせ用（順番どおり）と、走りの数値用（遅れたら捨てる）の2つの道をつくる */
  p2p(c, destroy) {
    let f = null; const pc = c.peerConnection; try { f = pc.createDataChannel('fast', { negotiated: true, id: 77, ordered: false, maxRetransmits: 0 }); } catch { }
    const link = {
      kind: 'p2p', send: o => { if (!c.open) return false; try { c.send(o); } catch { return false; } return true; },
      fast: o => { if (f?.readyState === 'open') { if (f.bufferedAmount < 20000) try { f.send(JSON.stringify(o)); } catch { } } else if (c.open && (c.dataChannel?.bufferedAmount || 0) < 6000) try { c.send(o); } catch { } },
      close: () => { try { c.close(); } catch { } destroy?.(); }, data: g => { c.on('data', g); if (f) f.onmessage = e => { let o; try { o = JSON.parse(e.data); } catch { return; } g(o); }; }, gone: g => { c.on('close', g); let t; pc?.addEventListener('iceconnectionstatechange', () => { const s = pc.iceConnectionState; clearTimeout(t); if (s === 'failed') g(); else if (s === 'disconnected') t = setTimeout(g, 3500); }); },
    }; return link;
  }
  hostPeer(Peer, code) {
    return new Promise(res => {
      const p = new Peer(NS + code, this.popt()); let done = false; const fin = r => { if (!done) { done = true; clearTimeout(t); res(r); } }; const t = setTimeout(() => { fin(false); }, 9000);
      p.on('open', () => { this.peer = p; fin(true); }); p.on('error', e => { if (e.type === 'unavailable-id') { p.destroy(); fin('taken'); } else if (!done) { p.destroy(); fin(false); } });
      p.on('disconnected', () => { if (!this.closed && this.peer === p) setTimeout(() => { try { if (p.disconnected && !p.destroyed) p.reconnect(); } catch { } }, 700); });
      p.on('connection', c => { c.on('open', () => this.wire(this.p2p(c))); });
    });
  }
  async hostMqtt(url) {
    const m = new Mqtt(url); try { await m.connect(); } catch { return false; } if (this.closed) { m.close(); return false; } (this.mq ||= []).push(m); const up = `${NS}${this.code}/up`, hs = `${NS}${this.code}/hs`, seen = new Map(), say = () => m.pub(hs, { s: this.sid, p: this.peer ? 1 : 0, n: this.links.size ? 1 : 0 });
    // 直接つなぐ仲立ちのサーバーが使えないと、同じ番号の部屋が2つできることがある。気づいたら片方がゆずって、もう片方に入り直す
    if (this.pub) { m.sub(hs, o => { if (!o?.s || o.s === this.sid || this.closed) return; const me = [this.peer ? 1 : 0, this.links.size ? 1 : 0], q = [o.p | 0, o.n | 0], w = me[0] - q[0] || me[1] - q[1] || (this.sid < o.s ? 1 : -1); if (w > 0) say(); else if (!this.yielded) { this.yielded = true; this.emit('closed'); } }); for (const t of [300, 1600, 4000, 9000]) setTimeout(() => !this.closed && m.open && say(), t); }
    m.sub(up, o => {
      if (!o?.f || (o.h && o.h !== this.sid)) return; let l = seen.get(o.f); if (!l || l.dead) { let g = () => { }; const put = x => m.pub(`${NS}${this.code}/dn/${o.f}`, x); l = { kind: 'relay', send: put, fast: x => { if (!m.busy) put(x); }, close: () => { l.dead = true; }, data: f => g = f, gone: () => { }, feed: x => g(x) }; seen.set(o.f, l); this.wire(l); } l.feed(o.m);
    });
    m.onclose = () => { this.mq = (this.mq || []).filter(x => x !== m); if (!this.closed) setTimeout(() => { if (!this.closed) this.hostMqtt(url); }, 2500); }; return true;
  }
  /** 参加者1人ぶんの回線 */
  wire(link) {
    link.t = performance.now(); link.data(o => {
      link.t = performance.now(); if (!o || typeof o !== 'object') return; if (o.t === 'hello') { link.hi = o; link.send({ t: 'wel', hs: this.sid, q: o.q }); return; } if (o.t === 'use') { if (link.hi && o.h === this.sid) this.enter(link, link.hi); return; } if (!link.id) { link.send({ t: 'who' }); return; } const m = this.mails.get(link.id);
      switch (o.t) {
        case 'm': m?.recv(o); break; case 'k': m?.ack(o.a); break; case 'ping': link.fast({ t: 'pong', a: o.a, h: this.now() }); break; case 'bye': this.drop(link, true); break;
        case 's': this.st.set(o.k, { a: o.a, v: ++this.sv, f: link.id }); this.emit('state', o.k, o.a); break;
      }
    }); link.gone(() => this.drop(link));
  }
  /** 参加者が「この部屋の、この回線を使う」と決めた */
  enter(link, o) {
    const id = o.id, old = this.links.get(id); if (old === link && link.id === id) return; link.id = id; this.links.set(id, link); if (old && old !== link) setTimeout(() => { if (this.links.get(id) !== old) old.close(); }, 6000);
    let m = this.mails.get(id); const fresh = !m || m.sid !== o.sid; if (fresh) { m = new Mail(x => { const l = this.links.get(id); return l ? l.send(x) : false; }, x => this.emit('msg', x, id), () => this.links.get(id)?.kind === 'relay' ? 1300 : 450); m.sid = o.sid; this.mails.set(id, m); }
    link.sv = 0; if (!fresh) m.flush(true); this.emit('join', id, o.profile, link.kind, !!old || !fresh, fresh);
  }
  drop(link, bye) { const id = link.id; if (!id || this.links.get(id) !== link) return; this.links.delete(id); link.close(); if (bye) this.mails.delete(id); else setTimeout(() => { if (!this.links.has(id)) this.mails.delete(id); }, 30000); this.emit('leave', id, bye); }
  /** この人への知らせをやめる（版ちがい・満員） */
  forget(id) { this.mails.delete(id); const l = this.links.get(id); this.links.delete(id); if (l) setTimeout(() => l.close(), 1500); }
  tick() { const n = performance.now(); if (this.isHost) for (const l of [...this.links.values()]) if (n - l.t > (l.kind === 'relay' ? 12000 : 9000)) this.drop(l); }
  /** 走りの数値を、参加者ごとにまとめて送る。前に送ってから変わったものだけ */
  pump() { if (!this.isHost || !this.links.size || !this.st.size) return; const n = performance.now(); for (const l of this.links.values()) { if (n - (l.pt || 0) < (l.kind === 'relay' ? 105 : 46)) continue; const L = []; for (const [k, s] of this.st) if (s.v > (l.sv || 0) && s.f !== l.id) L.push([k, s.a]); if (L.length) { l.pt = n; l.sv = this.sv; l.fast({ t: 'S', L }); } } }
  clearState() { this.st.clear(); }

  // ── 参加 ─────────────────────────────────
  /** 新しく部屋に入るとき。つなぎ直しのときは呼ばず、知らせの番号を続きから使う */
  fresh() { this.isHost = false; this.sid = rid(6); this.hs = ''; this.mb = new Mail(x => this.up ? this.up.send(x) : false, x => this.emit('msg', x, 'host'), () => this.mode === 'relay' ? 1300 : Math.max(320, this.rtt * 2.2 + 120)); }
  /** いちばん早く返事が来た回線を使い、残りは閉じる */
  async first(P) { const w = await Promise.any(P.map(p => p.then(x => x || Promise.reject()))).catch(() => null); for (const p of P) p.then(x => { if (x && x !== w) x.close(); }).catch(() => { }); return w; }
  async join(code, profile, status = () => { }, lim = {}, again = false) {
    const n = this.jn = (this.jn || 0) + 1; this.isHost = false; this.closed = false; this.code = code; this.profile = profile; this.sync = []; this.unavail = false; this.full = false; if (!again) this.fresh();
    status('p2p'); const a = this.joinPeer(code); let link = await Promise.race([a, sleep(lim.p || (LOCAL ? 6000 : 7500)).then(() => null)]);
    if (!link && BROKERS.length && !this.closed && this.jn === n) { status('relay'); link = await this.first([a.then(x => x || sleep(6e4)), ...BROKERS.map(u => this.joinMqtt(u, code, lim.m))]); }
    if (!link || this.closed || this.jn !== n) { link?.close(); throw new Error('notfound'); }
    this.adopt(link); await this.settle(); return true;
  }
  /** 時計あわせと、部屋からの最初の知らせ（または満員の返事）を待つ */
  async settle() { await sleep(400); for (let t = 0; t < (this.mode === 'relay' ? 3000 : 1200) && !this.full && !this.mb?.i; t += 50) await sleep(50); }
  /** この回線を使うと決めて、時計あわせを始める */
  adopt(link) {
    this.up = link; this.mode = link.kind; link.t = performance.now(); this.bind(link); clearInterval(this.timer); const ping = () => { const u = this.up; if (!u) return; u.fast({ t: 'ping', a: performance.now() }); if (performance.now() - u.t > (u.kind === 'relay' ? 10000 : 7000)) this.lost(); };
    this.timer = setInterval(ping, 1000); for (let i = 0; i < 6; i++) setTimeout(ping, 60 * i);
  }
  /** 使う回線と、その先の部屋（hs）を決めて知らせる。部屋の人が変わっていたら、知らせの番号をはじめから */
  bind(link) { if (this.hs && this.hs !== link.hs) { const s = this.sid; this.fresh(); this.sid = s; } this.hs = link.hs; link.send({ t: 'use', h: link.hs }); this.mb.flush(true); }
  /** 参加をやめて、すぐにつぎの部屋へ行けるようにする */
  leave() { clearInterval(this.timer); const u = this.up, p = this.peer; this.up = null; this.mb = null; this.peer = null; this.jn = (this.jn || 0) + 1; try { u?.send({ t: 'bye' }); u?.close(); p?.destroy(); } catch { } }
  popt() { return LOCAL ? { host: LOCAL.split(':')[0], port: +LOCAL.split(':')[1], path: '/', secure: false, debug: 0, config: { iceServers: [] } } : { debug: 0, config: { iceServers: ICE, sdpSemantics: 'unified-plan' } }; }
  async joinPeer(code) {
    const Peer = await loadPeer().catch(() => null); if (!Peer) return null;
    return new Promise(res => {
      try { this.peer?.destroy(); } catch { } const p = this.peer = new Peer(this.popt()); let link = null, tries = 0; p.on('error', e => { if (link) return; if (e.type === 'peer-unavailable') { this.unavail = true; if (tries < 2) { setTimeout(go, 700); return; } } res(null); });
      const go = () => { tries++; const c = p.connect(NS + code, { reliable: true, serialization: 'json' }); if (!c) return res(null); c.on('open', () => { if (link) return; link = this.p2p(c, () => p.destroy()); this.client(link); link.send(this.hi(link)); link.first.then(() => res(link)); }); };
      p.on('open', go);
    });
  }
  hi(link) { return { t: 'hello', id: this.id, sid: this.sid, q: link.q ||= rid(4), profile: this.profile }; }
  async joinMqtt(url, code, ms) {
    const m = new Mqtt(url); await m.connect(); let g = () => { }, cl; const put = x => m.pub(`${NS}${code}/up`, { f: this.id, h: link.hs, m: x }), link = { kind: 'relay', send: put, fast: x => { if (!m.busy) put(x); }, close: () => { m.onclose = null; m.close(); }, data: f => g = f, gone: f => cl = f };
    m.sub(`${NS}${code}/dn/${this.id}`, o => g(o)); m.onclose = () => cl?.(); this.client(link); await sleep(200); link.send(this.hi(link)); const rs = setInterval(() => { if (link.q) link.send(this.hi(link)); }, 900);       // 相手がちょうど部屋をつくっている最中でも届くように、くり返し呼ぶ
    const ok = await Promise.race([link.first.then(() => true), sleep(ms || (this.unavail ? 3200 : 5500))]); clearInterval(rs); if (!ok) { link.close(); throw new Error('nohost'); } return link;
  }
  client(link) {
    let ok; link.first = new Promise(r => ok = r); link.data(o => {
      link.t = performance.now(); if (!o || typeof o !== 'object') return; if (o.t === 'wel') { if (!link.q || o.q !== link.q) return; link.q = ''; link.hs = o.hs; ok(); if (this.up === link) this.bind(link); return; } if (this.up !== link) return;       // 同じ番号の部屋が2つあっても、先に返事をくれたほうだけを使う
      switch (o.t) {
        case 'pong': this.onPong(o); break; case 'who': link.send(this.hi(link)); break;                                  // 中継がつなぎ直されたとき、名のり直す
        case 'm': this.mb?.recv(o); break; case 'k': this.mb?.ack(o.a); break; case 'S': for (const [k, a] of o.L) this.emit('state', k, a); break; case 'hb': break; default: this.emit('msg', o, 'host');
      }
    }); link.gone(() => { if (this.up === link) this.lost(); });
  }
  onPong(o) {
    const n = performance.now(), rtt = n - o.a, off = o.h + rtt / 2 - (n + performance.timeOrigin % 1e9); if (this.sync.length && Math.abs(off - this.off) > 250 + rtt) this.sync.length = 0;   // 端末が眠って時計が飛んだら、測り直す
    this.sync.push({ rtt, off }); if (this.sync.length > 16) this.sync.shift(); const s = [...this.sync].sort((a, b) => a.rtt - b.rtt), k = s.slice(0, Math.max(1, Math.ceil(s.length / 4))); this.off = k.reduce((a, b) => a + b.off, 0) / k.length; this.rtt = s[s.length >> 1].rtt; }
  async lost() {
    if (this.closed || this.re) return; this.up?.close(); this.up = null; this.re = true; this.emit('status', 'lost');
    for (let i = 0; i < (this.tries || 5) && !this.closed; i++) { try { await this.join(this.code, this.profile, () => { }, {}, true); this.re = false; this.emit('status', 'back'); return; } catch { await sleep(900); } } this.re = false; if (!this.closed) { this.emit('closed'); this.close(); }
  }
  /** この参加者から何も届いていない時間（ミリ秒）。ホスト用 */
  quiet(id) { const l = this.links.get(id); return l ? performance.now() - l.t : 9999; }
  /** 相手から何も届いていない時間（ミリ秒） */
  get silent() { return this.up ? performance.now() - this.up.t : this.re ? 9999 : 0; }

  /** 画面にもどってきたとき：眠っている間（ミリ秒）に切れた回線をつなぎ直す */
  wakeUp(ms) {
    const n = performance.now(); for (const l of this.links.values()) l.t = n; if (this.up) this.up.t = Math.min(Math.max(this.up.t, n - 4000), n); if (!this.isHost || ms < 2500) return;
    const p = this.peer; if (p && !p.destroyed) try { if (p.disconnected) p.reconnect(); else p.disconnect(); } catch { }       // disconnect すると、上の 'disconnected' で同じ番号のままつながり直す
    for (const m of this.mq || []) m.check();
  }

  // ── 送る ─────────────────────────────────
  /** だいじな知らせ（かならずとどく）。ホスト→全員（または to）、参加者→ホスト */
  send(o, to) { if (this.isHost) { if (to) this.mails.get(to)?.send(o); else for (const m of this.mails.values()) m.send(o); } else this.mb?.send(o); }
  relay(o, from) { for (const [id, m] of this.mails) if (id !== from) m.send(o); }
  /** 番号なしの短い返事（版ちがい・満員など） */
  raw(o, to) { if (this.isHost) this.links.get(to)?.send(o); else this.up?.send(o); }
  /** 走りの数値。新しいものだけが大事なので、とどかなくても送り直さない */
  state(k, a) { if (this.isHost) this.st.set(k, { a, v: ++this.sv }); else this.up?.fast({ t: 's', k, a }); }
  /** 状態を送る間隔（ミリ秒） */
  get rate() { return !this.isHost && this.mode === 'relay' ? 110 : 48; }
  close() { this.closed = true; clearInterval(this.timer); if (this.up) { this.up.send({ t: 'bye' }); const u = this.up; setTimeout(() => u.close(), 150); } this.up = null; this.mb = null; for (const l of this.links.values()) l.send({ t: 'closed' }); const p = this.peer, mq = this.mq || []; setTimeout(() => { try { p?.destroy(); } catch { } mq.forEach(m => { m.onclose = null; m.close(); }); }, 300); this.links.clear(); this.mails.clear(); this.clearState(); this.peer = null; this.mq = []; this.isHost = false; this.off = 0; }
}
