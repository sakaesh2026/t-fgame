// ─────────────────────────────────────────────────────────────
//  rank.js  みんなのランキング（全プレーヤー共通の上位10人）
//
//  専用のサーバーは使わず、公開の中継サーバー（MQTT）4つに、種目ごとの上位の一覧を「残る知らせ」として置く。
//  だれかが画面を開くたびに、それぞれの一覧と自分の端末の控えを1つにまとめ、足りないところへ書き足すので、
//  1つのサーバーから消えても、ほかのサーバーか、だれかの端末の控えから元にもどる。
//  送るのは、ニックネーム・記録・選手の種類と色・端末ごとのでたらめな番号だけ。
// ─────────────────────────────────────────────────────────────
import { Mqtt, BROKERS, NS, rid } from './net.js';
import { EVENTS } from './ui.js';
export const TOP = 10;
const KEEP = 24, T = NS + 'rank1/', WAIT = 1500;
/** ゲームの中でありえる記録の範囲。外れたものは、いたずらとみなして読まない */
const LIM = { '100': [9.2, 40], '110h': [12, 60], '800': [95, 400], walk: [70, 600], relay: [35, 160], sc: [140, 500], lj: [.5, 9.8], tj: [1, 19.5], hj: [.5, 2.7], pv: [1, 6.7], sp: [1, 25], ht: [5, 92], jav: [5, 108] };
const read = (k, d) => { try { return JSON.parse(localStorage.getItem('tfgame' + k)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem('tfgame' + k, JSON.stringify(v)); } catch { } };
const norm = s => String(s).normalize('NFKC').toLowerCase().replace(/[ァ-ヶ]/g, c => String.fromCharCode(c.charCodeAt(0) - 96)).replace(/[\s\-_.・。、,!！?？*＊/\\|~〜ー]/g, '');
// 人を傷つける言葉などを名前に出さない（読める形では書かないように、記号に直してある）。前＝ふくまれていたらだめ、後＝その言葉だけならだめ
const words = b => new TextDecoder().decode(Uint8Array.from(atob(b), c => c.charCodeAt(0))).split(',');
const NG = words('44GT44KN44GZ44GeLOOBtuOBk+OCjeOBmSzjgaHjgpPjgZMs44Gh44KT44G9LOOBoeOCk+OBoeOCkyzjgb7jgpPjgZMs44Gb44GP44GZLOOCjOOBhOOBtyzjgYrjgbHjgYQs44GN44Gh44GM44GELOOBjOOBhOOBmCzjgZfjga3jgogs44GX44Gt44KELOOBl+OCh+OBhuOBueOCkyxmdWNrLG5pZ2cscG9ybixwZW5pcyx2YWdpbmEsaGl0bGVyLOOBsuOBqOOCiSzmrbvjga0s5rCP44GtLOOBn+OBsuOBrSzmrrrjgZks5q6644GXLOW8t+Wnpiznl7TmvKIs5rerLOeyvuWtkCzmgKflmags5Lmz6aaWLOW3qOS5syzmj7TkuqQs5aOy5pilLOWfuuWcsOWkliznn6XmgbXpgYXjgows5YyF6IyOLGFzc2hvbGUsYml0Y2gsZmFnZ290LHJldGFyZCxyYXBpc3Qsd2hvcmUsc2x1dCxuaWdnZXI='), NG1 = words('44GX44GtLOOBk+OCjeOBmSzjgaHjgofjgpMs44GP44GdLOOBhuOCk+OBkyzjgYbjgpPjgaEsc2V4LGtpbGwsZGllLHJhcGUsc2hpdCxuYXppLGN1bnQsZGljayxiaXRjaCzjgarjgaEs44Gw44GLLOOBguOBuyzjgbbjgZks44GM44GE44GYLOauuizmrbssY29jayxhc3MsZmFnLHNleHk=');
export const okName = n => { const s = norm(n).replace(/っ/g, ''); return !!s && !NG1.includes(s) && !NG.some(w => s.includes(w)); };

export class Rank {
  constructor(app) { this.app = app; this.L = {}; this.br = []; this.tm = new Map(); this.sent = 0; let u = read('uid', ''); if (!/^[a-z0-9]{8,14}$/.test(u)) write('uid', u = rid(10)); this.uid = u; const C = read('rank', {}); for (const ev in EVENTS) this.L[ev] = this.merge(ev, [this.dec(ev, C[ev])]); }
  get on() { return this.app.opt.rank !== false; }
  sign(ev) { return EVENTS[ev].unit === 'm' ? -1 : 1; }
  // ── 一覧の形：[[番号, 名前, 記録×100, 選手, 色, 日時(秒)], …] ──
  enc(L) { return L.map(e => [e.u, e.n, Math.round(e.v * 100), e.c, e.k, e.t]); }
  dec(ev, a) {
    const [lo, hi] = LIM[ev] || [0, 0], now = Date.now() / 1000 + 86400; if (!Array.isArray(a)) return []; const cut = ev === 'relay' ? 40 : 8, max = ev === 'relay' ? 60 : 14;
    return a.slice(0, 60).map(x => Array.isArray(x) ? { u: String(x[0]), n: String(x[1] ?? '').slice(0, cut), v: x[2] / 100, c: String(x[3] || 'm1').slice(0, 4), k: (x[4] | 0) % 10, t: +x[5] || 0 } : null).filter(e => e && /^[a-z0-9.]{6,60}$/.test(e.u) && e.u.length <= max && e.v >= lo && e.v <= hi && e.t > 1.7e9 && e.t < now && e.n && okName(e.n));
  }
  /** いくつかの一覧を1つにする。同じ人（同じ端末・同じニックネーム）は、いちばん良い記録だけを残す */
  merge(ev, lists) {
    const s = this.sign(ev), M = new Map(); for (const e of lists.flat()) { const o = M.get(e.u); if (!o) { M.set(e.u, { ...e }); continue; } if (s * (e.v - o.v) < 0) o.v = e.v; if (e.t > o.t) { o.n = e.n; o.t = e.t; o.c = e.c; o.k = e.k; } }
    const ids = new Set(), names = new Set(), out = []; for (const e of [...M.values()].sort((a, b) => s * (a.v - b.v) || a.t - b.t)) { const n = norm(e.n), us = e.u.split('.'); if (names.has(n) || us.some(u => ids.has(u))) continue; names.add(n); us.forEach(u => ids.add(u)); out.push(e); if (out.length >= KEEP) break; } return out;
  }
  /** 自分の自己ベストを一覧に入れる */
  self() {
    if (!this.on) return; const { me, pb } = this.app, tm = read('rankt', {}); let ch = false; if (!okName(me.name)) return;
    for (const ev in EVENTS) { if (ev === 'relay' || pb[ev] == null) continue; const v = Math.round(pb[ev] * 100) / 100, k = v + me.name + me.type + me.col; if (tm[ev]?.k !== k) { tm[ev] = { k, t: Math.floor(Date.now() / 1000) }; ch = true; } this.take(ev, this.dec(ev, [[this.uid, me.name, v * 100, me.type, me.col, tm[ev].t]])); } if (ch) write('rankt', tm);
  }
  /** 届いた一覧を取りこむ */
  take(ev, L) { const o = JSON.stringify(this.L[ev]); this.L[ev] = this.merge(ev, [this.L[ev], L]); if (JSON.stringify(this.L[ev]) === o) return; clearTimeout(this.sv); this.sv = setTimeout(() => { const C = {}; for (const e in this.L) if (this.L[e].length) C[e] = this.enc(this.L[e]); write('rank', C); }, 300); this.change?.(ev); }
  /** 対戦でつながった相手とも、控えている一覧を見せ合う（中継サーバーにつながらない回線でも広まるように） */
  share() { this.self(); const o = {}; for (const ev in this.L) if (this.L[ev].length) o[ev] = this.enc(this.L[ev].slice(0, TOP)); return o; }
  heard(o) { if (o && typeof o === 'object') for (const ev in EVENTS) if (o[ev]) this.take(ev, this.dec(ev, o[ev])); }
  // ── 中継サーバーとのやりとり ──
  /** つなぐ（すでにつながっていれば何もしない）。しばらく使わなければ自動で切る */
  open(ms = 60000) { clearTimeout(this.idle); this.idle = setTimeout(() => this.close(), ms); this.self(); if (!this.go) { this.go = Promise.all(BROKERS.map(u => this.link(u))).then(r => { this.state = r.some(Boolean) ? 'ok' : 'off'; if (this.state === 'off') this.go = null; this.change?.(); }); this.state = 'wait'; } else for (const b of this.br) if (b.ready) for (const ev in EVENTS) this.fix(b, ev); return this.go; }
  close() { clearTimeout(this.idle); this.go = null; for (const b of this.br) { b.m.onclose = null; b.m.close(); } this.br = []; }
  async link(url) {
    const m = new Mqtt(url), b = { m, got: new Map(), tm: new Map(), n: 0 }; try { await m.connect(6500); } catch { return null; } if (!this.go) { m.close(); return null; } this.br.push(b); m.onclose = () => { this.br = this.br.filter(x => x !== b); if (!this.br.length) this.go = null; };
    // 残っている一覧が届くのを待ってから、足りないところを書き足す
    await new Promise(ok => { m.onsub = () => setTimeout(ok, WAIT); setTimeout(ok, 5000); m.sub(T + '+', (o, topic) => { const ev = topic.slice(T.length); if (!(ev in EVENTS)) return; const L = this.dec(ev, o); b.got.set(ev, L); this.take(ev, L); if (b.ready) this.fix(b, ev); }); }); b.ready = true; for (const ev in EVENTS) this.fix(b, ev); return b;
  }
  /** この中継サーバーの一覧に、手もとより足りないものがあるか */
  lacks(b, ev) { const G = new Map((b.got.get(ev) || []).map(e => [e.u, e])), s = this.sign(ev); return this.L[ev].some(e => { const g = G.get(e.u); return !g || s * (e.v - g.v) < -.001 || e.t > g.t; }); }
  fix(b, ev, ms = 250 + Math.random() * 1400) {
    if (b.tm.has(ev) || b.n > 40 || !this.lacks(b, ev)) return; b.tm.set(ev, setTimeout(async () => { b.tm.delete(ev); if (!this.lacks(b, ev)) return; b.n++; const L = this.L[ev]; if (await b.m.keep(T + ev, this.enc(L))) b.got.set(ev, L); }, ms));
  }
  /** 自分の記録を出す。戻り値＝順位（上位に入らなければ null） */
  async submit(ev, rec, team) {
    if (!this.on || rec == null) return null; if (team) { if (!okName(team.n)) return null; this.take(ev, this.dec(ev, [[team.u, team.n, Math.round(rec * 100), this.app.me.type, this.app.me.col, Math.floor(Date.now() / 1000)]])); }
    await Promise.race([this.open(), new Promise(r => setTimeout(r, 9000))]); for (const b of this.br) if (b.ready) this.fix(b, ev, 30); return this.place(ev);
  }
  list(ev) { return this.L[ev].slice(0, TOP); }
  mine(e) { return e.u.split('.').includes(this.uid) || norm(e.n) === norm(this.app.me.name); }
  /** いまの自分の順位（控えている上位の中） */
  place(ev) { const i = this.L[ev].findIndex(e => this.mine(e)); return i < 0 ? null : i + 1; }
}
