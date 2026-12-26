// ─────────────────────────────────────────────────────────────
//  ui.js  画面（タイトル・待合室・結果・競技中の表示）
// ─────────────────────────────────────────────────────────────
import qrcode from '../vendor/qrcode.min.js';
import { COLORS, PICK } from './racer.js';
import { RECORDS } from './records.js';
import { CAST, TYPES, faceAt } from './cast.js';
import { THEMES } from './world.js';
import { CPU_LV } from './engine.js';
import { TOP, okName } from './rank.js';
import { evPic, stPic, setPic, clip, still, STAD, LEVEL } from './preview.js';
export const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const EVENTS = {
  '100':  { name: '100m走', sub: 'リズムで加速', unit: 's', hint: '足あとが線に、黄色い輪がボタンに重なった瞬間にタップ' },
  '110h': { name: '110mハードル', sub: '4拍目でジャンプ', unit: 's', hint: '足あとは左右のタップ、黄色い帯が線に来たらジャンプ' },
  'lj':   { name: '走り幅跳び', sub: '板の手前で踏み切る', unit: 'm', hint: '助走 → 黄色い帯が線に来たらジャンプを長おし → 緑で離す' },
  'jav':  { name: 'やり投げ', sub: 'やりの視点で飛ぶ', unit: 'm', hint: '助走 → 黄色い帯が線に来たら「投げる」を長おし → 緑で離す' },
  'walk': { name: '400m競歩', sub: '指が足になる', unit: 's', hint: '反対の指を置いてから、はなす。両方はなれると反則' },
  '800':  { name: '800m走', sub: '駆け引きと位置取り', unit: 's', hint: '右でペース、左で位置取り。体力を残して最後の直線へ' },
  'sc':   { name: '1000m障害', sub: '障害5台×2周と水濠', unit: 's', hint: '黄色い帯が線に来たらジャンプ。右の指でペース、左の指で位置取り' },
  'hj':   { name: '走り高跳び', sub: 'スマホを上にふって跳ぶ', unit: 'm', hint: 'ふみきりの瞬間に、スマホを上へ軽くふる' },
  'pv':   { name: '棒高跳び', sub: '棒をしならせて空へ', unit: 'm', hint: '助走 → 突っこむ → 引き上げる → こえる' },
  'tj':   { name: '三段跳び', sub: 'ホップ・ステップ・ジャンプ', unit: 'm', hint: '助走のあと、足が地面に着く瞬間にボタン' },
  'sp':   { name: '砲丸投げ', sub: 'パワーをためて押し出す', unit: 'm', hint: 'まん中を長おしでため、MAXではなす → 左足 → 緑の角度で押し出す' },
  'ht':   { name: 'ハンマー投げ', sub: '指でぐるぐる回す', unit: 'm', hint: '指で円をかいて、だんだん速く回す → 4回まわって、指が上へ向いたらはなす' },
  'relay':{ name: '4×100mリレー', sub: 'みんなで1チーム', unit: 's', hint: '合図でダッシュ、バトンは両手タップで渡す' },
};
/** 画面に並べる順番 */
export const ORDER = ['100', '110h', '800', 'sc', 'walk', 'relay', 'lj', 'tj', 'hj', 'pv', 'sp', 'ht', 'jav'];
export const STAMPS = ['👏', '🔥', '💪', '😆', 'がんばれ！', 'まけない！', 'ナイス！', 'もう一回！'];
/** あそびかたの、種目ごとの説明 */
const HOW = {
  '100': 'ゴールの直前に両手タップで胸を突き出します。',
  '110h': '着地から左・右・左と踏んで、4拍目にジャンプ。',
  '800': '右の指を上下にすべらせてペース、左の指を左右にすべらせて位置取り。前の選手の真後ろは風よけになって体力が減りにくく、外を回ると長く走ることになります。体がぶつかったら、相手の側へ押し返して踏んばります。最後の直線は左右タップの勝負です。',
  sc: '800m走と同じ操作に、まん中のボタンのジャンプが加わります。黄色い帯が線に来たら跳びます。10台のうち2回は水濠です。',
  walk: '指が足になります。画面に置いている間、その足が地面に着いています。反対の指を置いてから、はなします。両方の指がはなれると「ロス・オブ・コンタクト」、輪が満ちる前にはなすと「ベント・ニー」の反則です。審判が見ている区間でくり返すと注意、赤カード。3枚で失格です。',
  relay: '仲間が黄色い印に来たらダッシュ。追いついたら両手タップでバトンを渡します。',
  lj: '板の手前でジャンプを押し、緑の角度で離します。着地で両手タップ。',
  tj: '板の手前で「ホップ」。そのあとは足が着く瞬間に「ステップ」「ジャンプ」「着地」と押します。',
  hj: '助走は自動です。ふみきりの瞬間に、<strong>スマホを上へ軽くふります</strong>。はじめに「許可」をえらんでください。ボタンでも跳べます。しっかり持って、まわりに気をつけてください。',
  pv: '助走は左右タップ。「突っこむ」「引き上げる」「こえる」の3回で押します。',
  sp: 'まん中のボタンを長おしすると、パワーメーターが上がります。<strong>MAXではなし</strong>、左足が着く瞬間に1回、針が緑の角度に来たらもう1回押します。',
  ht: '画面のどこでもよいので指をおき、<strong>円をかくようにぐるぐる回します</strong>。速く回すほどスピードが上がります。4回まわったら、指が上へ向かう瞬間にはなします。右回りでも左回りでも投げられます。',
  jav: '「投げる」を押して構え、緑の角度で離します。飛んでいる間は長おしで先を上げられます。',
};
const JD = [{ opacity: 1, transform: 'scale(1.3)' }, { transform: 'scale(1)', offset: .3 }, { opacity: 1, offset: .7 }, { opacity: 0, transform: 'translateY(-10px)' }], TG = s => [{ transform: `scale(${s * 1.45})`, background: 'rgba(255,230,107,.95)' }, { transform: `scale(${s})`, background: 'rgba(5,10,22,.5)' }];
export const fmt = (v, u) => v == null ? '―' : u === 'm' ? v.toFixed(2) + 'm' : v >= 60 ? `${Math.floor(v / 60)}:${(v % 60).toFixed(2).padStart(5, '0')}` : v.toFixed(2);
/** だいたいの記録（CPU の目安） */
const about = (v, u) => v == null ? '―' : u === 'm' ? v.toFixed(v < 10 ? 2 : 1) + 'm' : v >= 60 ? `${Math.floor(v / 60)}分${String(Math.round(v % 60)).padStart(2, '0')}秒` : v.toFixed(1) + '秒';
const pen = t => `<button type="button" class="pen" data-a="nick" aria-label="ニックネームを変える"><svg viewBox="0 0 16 16"><path d="M11.6 1.2l3.2 3.2-9.3 9.3-4.2 1 1-4.2z"/></svg>${t}</button>`;
const dot = col => `<span class="dot" style="background:${COLORS[col % COLORS.length].c[0]}"></span>`;
/** 選手の顔（うしろの色＝ユニフォーム）。col=-1 は色なし */
export const face = (t, col) => { const [x, y] = faceAt(t); return `<span class="fc" style="background-position:${x * 20}% ${y * 100}%;${col < 0 ? '' : `background-color:${COLORS[col % COLORS.length].c[0]}`}"></span>`; };

export class UI {
  constructor(app) {
    this.app = app; this.root = $('#screens'); this.name = '';
    this.root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; app.sound.unlock(); app.sound.click(); app.act(b.dataset.a, b.dataset.v, b); });
    $('#stampBtn').addEventListener('click', e => { e.stopPropagation(); $('#stamps').hidden = !$('#stamps').hidden; }); $('#stamps').innerHTML = STAMPS.map((s, i) => `<button type="button" data-i="${i}">${s}</button>`).join(''); $('#stamps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { app.act('stamp', +b.dataset.i); $('#stamps').hidden = true; } }); $('#quit').addEventListener('click', () => app.act('quit')); $('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') { this.nickOff(); return; } const b = e.target.closest('[data-a]'); if (b) { app.sound.unlock(); app.sound.click(); app.act(b.dataset.a, b.dataset.v); } });
  }
  show(name, html, cls) { if (name === this.name) cls = (cls || '') + ' same'; this.name = name; this.cover = /solid/.test(cls || ''); this.full = /lobby/.test(cls || ''); this.root.innerHTML = html ? `<section class="scr ${cls || ''}">${html}</section>` : ''; }
  hide() { this.show('', ''); }
  /** ニックネームの入力。next=決めたあとに進む先（空なら、変えるだけ） */
  nick(next = '') {
    const p = this.app.me, b = $('#sheet'); this.nx = next; b.innerHTML = `<div class="card"><h2>ニックネーム</h2><div class="nr">${face(p.type, p.col)}<input id="nk" maxlength="8" value="${esc(p.name)}" autocomplete="off" enterkeyhint="done" aria-label="ニックネーム"><button type="button" class="btn red" data-a="nickok">${next ? '決定して進む' : '決定'}</button></div><p class="cap" id="nkc">${next === 'quick' ? '対戦する相手に、この名前と選手の見た目が見えます。' : 'いっしょに遊ぶ人と、ランキングを見る人に出ます。'}<b>本名はさけてください</b><span>（8文字まで）。</span></p></div>`; b.hidden = false; const i = $('#nk');
    i.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { i.blur(); this.app.act('nickok'); } }); i.addEventListener('blur', () => scrollTo(0, 0)); if (!next || !this.app.me.named) setTimeout(() => { if (matchMedia('(pointer:fine)').matches) { i.focus(); i.select(); } }, 60);
  }
  nickNo(t) { const c = $('#nkc'); if (c) { c.textContent = t; c.classList.add('no'); } }
  nickOff() { const b = $('#sheet'); b.hidden = true; b.innerHTML = ''; }
  toast(t, ms = 2600) { const o = $('#toast'); o.textContent = t; o.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => o.classList.remove('on'), ms); }
  feed(name, i) { const d = document.createElement('div'); d.innerHTML = `${esc(name)}<strong>${STAMPS[i] || ''}</strong>`; const f = $('#feed'); f.append(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 2850); }

  title() {
    const p = this.app.me; const L = [['quick', 'だれかと対戦', 'オンラインの相手を自動でさがす'], ['make', '部屋をつくる', '番号を教えて友だちと（最大8人）'], ['join', '部屋にはいる', '4けたの番号を入れる'], ['solo', 'ひとりで走る', 'CPUとレース・練習'], ['record', '記録に挑戦', '世界記録・日本記録と勝負'], ['rank', 'みんなのランキング', '全プレーヤーのトップ10'], ['pick', '選手をえらぶ', '名前とユニフォーム']];
    this.show('title', `<div><p class="logo"><span>T&amp;F</span><span>GAME</span></p><p class="sub">選手の目線で走る・跳ぶ・投げる</p></div><ul class="lanes">${L.map((x, i) => `<li><button type="button" data-a="${x[0]}"><b>${i + 1}</b><span><strong>${x[1]}</strong><small>${x[2]}</small></span></button></li>`).join('')}</ul><div class="row"><button type="button" class="me" data-a="nick" aria-label="ニックネームを変える">${face(p.type, p.col)}${esc(p.name)}<span class="pen"><svg viewBox="0 0 16 16"><path d="M11.6 1.2l3.2 3.2-9.3 9.3-4.2 1 1-4.2z"/></svg></span></button><div class="minor"><button type="button" data-a="help">あそびかた</button><button type="button" data-a="settings">設定</button></div></div>`, 'title shade');
  }
  /** 選手えらび：顔をタップすると、その選手が大きく出る（3Dは main.js の pickTick） */
  pick() {
    const p = this.app.me, sw = COLORS.slice(0, PICK).map((c, i) => `<button type="button" class="sw" data-a="col" data-v="${i}" aria-label="${c.n}" aria-pressed="${p.col === i}"><i style="background:${c.c[0]}"></i><u style="background:${c.c[1]}"></u><s style="background:${c.p ? c.c[2] : 'transparent'}"></s></button>`).join('');
    if (this.name === 'pick') { for (const b of document.querySelectorAll('.th')) b.setAttribute('aria-pressed', b.dataset.v === p.type); for (const b of document.querySelectorAll('.sws .sw')) b.setAttribute('aria-pressed', +b.dataset.v === p.col); $('.pkn').textContent = CAST[p.type].n; return; }
    const row = g => `<h3>${g === 'm' ? '男子' : '女子'}</h3><div class="ths">${TYPES.filter(t => CAST[t].g === g).map(t => `<button type="button" class="th" data-a="type" data-v="${t}" aria-pressed="${p.type === t}" aria-label="${CAST[t].n}">${face(t, -1)}</button>`).join('')}</div>`;
    this.show('pick', `<div class="pkt"><button type="button" class="back" data-a="title">もどる</button><h2>選手をえらぶ</h2></div><p class="pkn">${CAST[p.type].n}</p><div class="pkl"><div class="pkg">${row('m')}${row('f')}</div><div class="field pkc"><h3>ユニフォーム</h3><div class="sws">${sw}</div></div><div class="pkb"><label class="field"><h3>ニックネーム（相手とランキングに出ます。本名はさけてね）</h3><input id="nm" maxlength="8" value="${esc(p.name)}" autocomplete="off" enterkeyhint="done"></label><button type="button" class="btn red" data-a="title">この選手で決定</button></div></div>`, 'pick');
    const i = $('#nm'); i.addEventListener('input', () => this.app.act('name', i.value)); i.addEventListener('keydown', e => e.key === 'Enter' && i.blur()); i.addEventListener('blur', () => scrollTo(0, 0));
  }
  join(d = '', msg = '') {
    this.jd = d; this.show('join', `<button type="button" class="back" data-a="title">もどる</button><div class="l"><h2>部屋番号</h2><div class="digits" style="margin-top:12px">${[0, 1, 2, 3].map(i => `<span class="${i === d.length ? 'on' : ''}">${d[i] ?? ''}</span>`).join('')}</div><p class="cap" style="min-height:22px;margin-top:12px;font-size:14px">${esc(msg) || 'ホストの画面に出ている4けたの番号'}</p></div><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-a="dig" data-v="${n}">${n}</button>`).join('')}<button type="button" class="t" data-a="dig" data-v="x">けす</button><button type="button" data-a="dig" data-v="0">0</button><span></span></div>`, 'join solid');
  }
  /** 競技中の小さな知らせ（ほかの選手の注意・赤カードなど）。mark＝四角の中の文字 */
  news(name, txt, mark = '', cls = '') { const d = document.createElement('div'); d.innerHTML = `${mark ? `<i class="${cls}">${esc(mark)}</i>` : ''}${esc(name)}　${esc(txt)}`; const n = $('#news'); n.append(d); while (n.children.length > 3) n.firstChild.remove(); setTimeout(() => d.remove(), 3550); }
  /** 通信が止まっているときの知らせ */
  netbar(t) { if (this._nb === t) return; this._nb = t; const e = $('#netbar'); e.hidden = !t; e.textContent = t || ''; }
  waitText(s) { const e = this.name === 'wait' && document.querySelector('.waitbox .cap'); if (e && e.textContent !== s) e.textContent = s; }
  /** 待つ画面。pv={n,ev,theme} があるときは、つぎの種目と競技場を見せる */
  wait(t, s = '', cancel = 'title', pv = null) {
    if (pv && this.name === 'wait' && this.wpv === pv.n) { this.waitText(t); return; } this.wpv = pv?.n; const no = `<button type="button" class="btn ghost" data-a="${cancel}">やめる</button>`;
    if (!pv) { this.show('wait', `<div class="spin"></div><h2>${esc(t)}</h2><p class="cap" style="font-size:14px">${esc(s)}</p>${no}`, 'waitbox solid'); return; }
    const e = EVENTS[pv.ev], T = THEMES[pv.theme]; this.show('wait', `<i class="pst wbg" style="${stPic(pv.theme)}"></i><div class="wl"><div class="sv">${this.pvPic('ev', pv.ev)}</div><div class="wt"><small>${T ? T.name : ''}</small><h2>${e.name}</h2><p>${esc(s || e.hint)}</p><div class="row"><div class="spin"></div><p class="cap">${esc(t)}</p></div>${no}</div></div>`, 'waitbox solid load');
  }
  // ── プレビュー（種目・競技場・CPU） ──
  /** 中身が変わったところだけ書きかえる（動くプレビューが最初にもどらず、画面もちらつかない） */
  put(sel, html) { const e = this.root.querySelector(sel); if (e && e._h !== html) { e._h = html; e.innerHTML = html; } }
  /** 絵：種目は実際の画面の短い動画、競技場は写真 */
  pvPic(k, v, lazy) { return k === 'theme' ? v === 'auto' ? '<i class="pst all"></i>' : `<i class="pst" style="${stPic(v)}"></i><button type="button" class="pen" data-a="fly" data-v="${v}"><svg viewBox="0 0 16 16"><path d="M3 1.5l11 6.5-11 6.5z"/></svg>まわりを見る</button>` : `<i class="pev" style="${evPic(v)}"></i>${still ? '' : `<img src="${clip(v)}" alt=""${lazy ? ' loading="lazy"' : ''} onload="this.classList.add('on')">`}<small>プレイ画面</small>`; }
  /** 絵のとなりの説明 */
  pvTxt(k, s) {
    const e = EVENTS[s.ev], q = RECORDS[s.ev]?.m, pb = this.app.pb[s.ev + (this.app.opt.easy ? 'E' : '')];
    if (k === 'theme') { if (!(s.theme in THEMES)) return '<strong>おまかせ</strong><p>毎回ちがう競技場になります。</p>'; const S = STAD[s.theme]; return `<strong>${THEMES[s.theme].name}</strong><p class="pl">${S.t}</p><p>${S.d}</p>`; }
    if (k === 'cpu') { const L = LEVEL[s.ev]; if (s.cpu === '0' || !L) return `<strong>CPU${s.cpu === '0' ? 'なし' : '：' + CPU_LV[s.cpu].name}</strong><p>${s.cpu === '0' ? '人だけで競います。ひとりのときは記録への挑戦になります。' : e.name}</p>`; return `<strong class="lt">CPUの強さ（目安の記録）</strong><ul class="lv">${Object.entries(CPU_LV).map(([c, l], i) => `<li class="${s.cpu === c ? 'on' : ''}"><span>${l.name}</span><b>${about(L[i], e.unit)}</b></li>`).join('')}${pb == null ? '' : `<li class="pb"><span>自己ベスト</span><b>${fmt(pb, e.unit)}</b></li>`}</ul>`; }
    return `<strong>${e.name}</strong><p>${e.hint}</p><ul class="rl">${[[q?.w.d ? '世界ペース' : '世界記録', q?.w.v], [q?.j.d ? '日本ペース' : '日本記録', q?.j.v], ['自己ベスト', pb]].map(([n, v], i) => `<li class="${i === 2 ? 'o' : ''}"><small>${n}</small><b>${v == null ? '―' : fmt(v, e.unit)}</b></li>`).join('')}</ul>`;
  }
  /** 参加者の一覧。自分の行には、名前を変えるボタン */
  plist(L) { return L.map(p => { const me = p.id === this.app.net.id; return `<li>${face(p.type, p.col)}<span>${esc(p.name)}</span>${me ? pen('名前') : ''}<span class="t">${me ? '' : p.host && !this.lbR?.pub ? 'ホスト' : p.off ? '接続まち' : ''}</span>${p.pts ? `<b class="pt">${p.pts}</b>` : ''}</li>`; }).join(''); }
  lobby(R) { // R: {code, players, set, host, solo}
    const s = R.set, can = R.host, tile = (a, v, pic, n) => `<button type="button" class="ev" data-a="${a}" data-v="${v}" ${can ? '' : 'disabled'}><i class="${pic[0]}" style="${pic[1]}"></i><strong>${n}</strong></button>`;
    if (this.name !== 'lobby' || this.lbR !== R) {
      const back = this.name === 'fly' ? this.lbT : -1; this.lbR = R; if (back < 0) this.pk = 'ev'; this.lbS = null; const stage = '<div class="stage"><div class="sv"></div><div class="st"></div></div>', me = R.players[0];
      this.show('lobby', `<div class="bar"><button type="button" class="back" data-a="leave">${R.solo ? 'もどる' : '部屋を出る'}</button>${R.solo ? '<h2>ひとりで走る</h2>' : ''}<span class="sp"></span><div class="go"></div></div><div class="cols"><div class="opts side">${R.solo ? stage : `<div><h3>部屋番号</h3><div class="code"><b>${R.code}</b>${R.host ? `<div class="qr">${this.qr(R.url)}</div>` : ''}</div></div>${R.host ? '<button type="button" class="btn ghost" data-a="share">招待リンクを送る</button>' : ''}<div><h3 class="pn"></h3><ul class="plist"></ul></div>`}</div><div class="opts main">${R.solo ? '' : stage}<div><h3>種目</h3><div class="events">${ORDER.map(k => tile('ev', k, ['pev', evPic(k)], EVENTS[k].name)).join('')}</div></div><div><h3>競技場</h3><div class="stads">${tile('theme', 'auto', ['pst all', ''], 'おまかせ')}${Object.keys(THEMES).map(k => tile('theme', k, ['pst', stPic(k)], STAD[k].s)).join('')}</div></div><div><h3>CPU選手</h3><div class="chips cpus"></div></div></div></div>`, `lobby solid${R.solo ? ' solo' : ''}`); if (back > 0) requestAnimationFrame(() => { const l = this.root.querySelector('.lobby'); if (l) l.scrollTop = back; });
    }
    const o = this.lbS; if (!can && o) for (const k of ['cpu', 'theme', 'ev']) if (o[k] !== s[k]) this.pk = k; this.lbS = { ...s }; const th = s.theme in THEMES ? s.theme : 'auto', k = this.pk, L = LEVEL[s.ev], u = EVENTS[s.ev].unit;
    for (const b of this.root.querySelectorAll('.ev')) b.setAttribute('aria-pressed', b.dataset.v === (b.dataset.a === 'ev' ? s.ev : th)); this.put('.sv', k === 'theme' ? this.pvPic('theme', th) : this.pvPic('ev', s.ev)); this.put('.st', this.pvTxt(k, { ...s, theme: th }));
    this.put('.cpus', [['0', { name: 'なし' }], ...Object.entries(CPU_LV)].map(([c, l], i) => `<button type="button" class="chip" data-a="cpu" data-v="${c}" aria-pressed="${s.cpu === c}" ${can ? '' : 'disabled'}>${l.name}${L ? `<small>${i ? about(L[i - 1], u) : '人だけ'}</small>` : ''}</button>`).join(''));
    this.put('.pn', `参加者 ${R.players.length}人${R.players.some(p => p.pts) ? '（右は通算ポイント）' : ''}`); this.put('.plist', this.plist(R.players)); this.put('.go', can ? `<button type="button" class="btn red" data-a="start">${EVENTS[s.ev].name}をはじめる</button>` : '<p class="cap" style="font-size:14px">ホストがスタートするまで待ってね</p>');
  }
  /** 競技場の見学（カメラは main.js の flyTick が動かす） */
  fly(th) { this.lbT = this.root.querySelector('.lobby')?.scrollTop || 0; this.show('fly', `<div class="ft"><strong>${THEMES[th].name}</strong><p>${STAD[th].t}　${STAD[th].d}</p></div><button type="button" class="btn" data-a="flyend">もどる</button>`, 'fly'); }
  /** 記録に挑戦：種目と、世界記録・日本記録の一覧 */
  record(g) {
    const pb = this.app.pb, ach = this.app.ach ||= this.app.loadAch(), E = this.app.opt.easy ? 'E' : '', sc = this.root.querySelector('.recs')?.scrollTop || 0;
    const L = ORDER.map(k => [k, RECORDS[k]]).filter(([, d]) => d?.[g]).map(([k, d]) => { const q = d[g], u = EVENTS[k].unit, a = ach[k + g] || {}, f = x => fmt(x.v, u), n = x => esc(x.n.replace(/（.*/, '')); return `<button type="button" class="rc" data-a="recgo" data-v="${k}"><i class="pev" style="${evPic(k)}"></i><strong>${EVENTS[k].name}</strong><span class="w"><i>世界</i><b>${f(q.w)}</b><u>${n(q.w)} ${q.w.y}</u></span><span class="j"><i>日本</i><b>${f(q.j)}</b><u>${n(q.j)} ${q.j.y}</u></span><small>${pb[k + E] != null ? `自己ベスト ${fmt(pb[k + E], u)}` : 'まだ記録なし'}${a.w ? '<em class="gw">世界記録ごえ</em>' : a.j ? '<em>日本記録ごえ</em>' : ''}</small></button>`; }).join('');
    this.show('record', `<div class="row"><button type="button" class="back" data-a="title">もどる</button><h2>記録に挑戦</h2><span class="sp"></span><div class="chips">${[['m', '男子の記録'], ['f', '女子の記録']].map(([k, n]) => `<button type="button" class="chip" data-a="recg" data-v="${k}" aria-pressed="${g === k}">${n}</button>`).join('')}</div></div><div class="rcs">${L}</div><p class="cap">2026年12月に確認した記録です。400m競歩は公認記録がないため、長い距離の記録を1周のペースに直しています。いっしょに競うのは、国の色のユニフォームと、体つき・髪の長さを近づけた選手です。本人の顔を再現したものではありません。</p>`, 'recs solid'); this.root.querySelector('.recs').scrollTop = sc;
  }
  /** みんなのランキング：種目ごとの上位10人 */
  rank(ev = this.rkEv || '100') {
    this.rkEv = ev; const K = this.app.rank, top = this.root.querySelector('.rks')?.scrollTop || 0, sx = this.root.querySelector('.rkt')?.scrollLeft, me = this.app.me, u = EVENTS[ev].unit, L = K.list(ev), p = K.place(ev), pb = this.app.pb[ev], R = RECORDS[ev], tab = ORDER.map(k => `<button type="button" class="chip" data-a="rkev" data-v="${k}" aria-pressed="${k === ev}">${EVENTS[k].name}</button>`).join('');
    const li = L.map((e, i) => `<li class="${K.mine(e) ? 'me' : ''}${i < 3 ? ' g' + (i + 1) : ''}"><b>${i + 1}</b>${face(e.c, e.k)}<span>${esc(e.n)}</span><b class="rec">${fmt(e.v, u)}</b></li>`).join(''), st = K.state === 'wait' && !L.length ? '読みこんでいます…' : K.state === 'off' ? 'ランキングにつながりませんでした。前に見た内容を出しています。' : '';
    const mine = !K.on ? '「設定」でランキングに「のせない」を選んでいます。' : !okName(me.name) ? 'このニックネームはランキングにのせられません。選手をえらぶ画面で変えられます。' : pb == null ? 'あなたの記録はまだありません。' : `あなた：<b class="num">${fmt(pb, u)}</b>　${p ? p + '位' : L.length >= TOP ? `10位まで あと ${fmt(Math.abs(pb - L[TOP - 1].v), u === 'm' ? 'm' : '')}${u === 'm' ? '' : '秒'}` : ''}`;
    this.show('rank', `<div class="row"><button type="button" class="back" data-a="title">もどる</button><h2>みんなのランキング</h2></div><div class="chips rkt">${tab}</div><div class="cols"><div class="opts">${li ? `<ol class="rank rk">${li}</ol>` : `<p class="rk0">${st || 'まだ記録がありません。最初のひとりになろう！'}</p>`}</div><div class="opts"><p class="rkm">${mine}</p>${R ? `<p class="rkw">${[['m', '男子'], ['f', '女子']].filter(([g]) => R[g]).map(([g, n]) => `<span>${n}</span>世界記録 <b>${fmt(R[g].w.v, u)}</b>　日本記録 <b>${fmt(R[g].j.v, u)}</b>`).join('<br>')}</p>` : ''}<button type="button" class="btn red" data-a="rkgo" data-v="${ev}">この種目に挑戦</button><p class="cap">${li && st ? st + '<br>' : ''}同じ人（同じスマホ・同じニックネーム）は、いちばん良い記録だけがのります。「らくらく」の記録はのりません。ニックネームは全員に見えるので、本名はさけてください。</p></div></div>`, 'rks solid'); const s = this.root.querySelector('.rks'); s.scrollTop = top; const t = this.root.querySelector('.rkt'); if (sx != null) t.scrollLeft = sx; const on = t.querySelector('[aria-pressed=true]'); if (on.offsetLeft < t.scrollLeft || on.offsetLeft + on.offsetWidth > t.scrollLeft + t.clientWidth) t.scrollLeft = on.offsetLeft - 40;
  }
  /** だれかと対戦：集まった人と、開始までの秒読み */
  pubRoom(R, busy) {
    const L = R.players.filter(p => !p.off), n = L.length, ev = R.set.ev in EVENTS ? R.set.ev : '100';
    if (this.name !== 'pub' || this.lbR !== R) { this.lbR = R; this.show('pub', `<div class="bar"><button type="button" class="back" data-a="leave">やめる</button><h2>だれかと対戦</h2><span class="sp"></span><div class="go nb"></div></div><div class="cols"><div class="opts side"><h3 class="pn"></h3><ul class="plist"></ul><p class="cap">ニックネームと選手の見た目が、相手に見えます。</p></div><div class="opts main"><div class="nx"></div><p class="cnt" id="cnt"></p><div class="stage"><div class="sv"></div><div class="st"></div></div><div class="stp">${STAMPS.map((s, i) => `<button type="button" data-a="stamp" data-v="${i}">${s}</button>`).join('')}</div></div></div>`, 'lobby pub solid'); }
    this.put('.pn', `参加者 ${n}人（8人まで）`); this.put('.plist', this.plist(L)); this.put('.nx', busy ? `<h3>いま${EVENTS[ev].name}の最中です</h3><p>終わったら、つぎの種目からいっしょに走れます。</p>` : n > 1 ? '<h3>つぎの種目</h3>' : '<h3>相手を待っています</h3><p>だれかが来ると、自動ではじまります。それまでCPUと走って待てます。</p>');
    this.put('.nb', R.host && !busy ? `<button type="button" class="btn red" data-a="now">${n > 1 ? 'すぐにはじめる' : 'CPUと走って待つ'}</button>` : ''); this.root.querySelector('.stage').hidden = !!busy; if (!busy) { this.put('.sv', this.pvPic('ev', ev)); this.put('.st', this.pvTxt('ev', { ...R.set, ev })); }
  }
  count(R, sec) { const c = $('#cnt'); if (!c) return; const e = EVENTS[R.set.ev]?.name || '', n = R.players.filter(p => !p.off).length, t = sec == null ? (this.name === 'result' ? 'つぎの種目を決めています' : '') : this.name === 'result' ? `つぎは ${e}　${sec}秒後` : n > 1 ? `開始まで ${sec}秒` : `あと ${sec}秒で、CPUとのレースへ`; if (c.textContent !== t) c.textContent = t; const b = $('#nxp'), v = sec == null ? '' : R.set.ev; if (b && b._v !== v) { b._v = v; b.innerHTML = v ? `<div class="stage"><div class="sv">${this.pvPic('ev', v)}</div><div class="st"><strong>${EVENTS[v].name}</strong><p>${EVENTS[v].hint}</p></div></div>` : ''; } }
  qr(url) { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
  result(r) { // {ev, rows, host, solo, me:{...}}
    const e = EVENTS[r.ev]; const rows = r.rows.map((x, i) => `<li class="${x.me ? 'me' : ''}"><b>${x.rec == null ? '–' : x.rank}</b>${x.type ? face(x.type, x.col) : dot(x.col)}<span>${esc(x.name)}${x.pb ? '<span class="tag">自己ベスト</span>' : ''}${x.sub ? `<small class="sb">${esc(x.sub)}</small>` : ''}</span><b class="rec">${x.rec == null ? esc(x.note || '記録なし') : fmt(x.rec, e.unit)}</b><span class="pt">${x.pts ? x.pts + '点' : ''}</span></li>`).join('');
    const mine = (r.mine || []).map(m => `<span><b>${m[1]}</b>${m[0]}</span>`).join('');
    this.show('result', `<div class="row"><h2>${e.name}　結果</h2><span class="sp"></span><span class="cap">${esc(r.info || '')}</span></div><div class="cols"><div class="opts">${r.vs ? `<p class="vs ${r.vs.w ? 'gw' : r.vs.j ? 'gj' : ''}">${esc(r.vs.t)}</p>` : ''}<ol class="rank">${rows}</ol><p id="rkln" class="rkln" hidden></p><div class="mine">${mine}</div></div><div class="opts"><div id="photoBox"></div>${r.pub ? `<p class="cnt" id="cnt"></p><div id="nxp"></div><div class="stp">${STAMPS.map((s, i) => `<button type="button" data-a="stamp" data-v="${i}">${s}</button>`).join('')}</div>` : r.host || r.solo ? `<div class="row"><button type="button" class="btn red" data-a="again">もう一度</button><button type="button" class="btn" data-a="tolobby">${this.app.R.rec ? '記録をえらぶ' : '種目をえらぶ'}</button></div>` : `<p class="cap" style="font-size:15px">ホストがつぎの種目をえらんでいます。</p>`}<div class="row"><button type="button" class="back" data-a="leave">${r.solo ? 'タイトルへ' : r.pub ? '対戦をやめる' : '部屋を出る'}</button></div></div></div>`, 'result solid');
  }
  photo(cv, cap) { const b = $('#photoBox'); if (!b) return; b.innerHTML = ''; cv.className = 'photo'; b.append(cv); const c = document.createElement('p'); c.className = 'cap'; c.textContent = cap; b.append(c); }
  help() {
    this.show('help', `<div class="in"><button type="button" class="back" data-a="title">もどる</button><h2>あそびかた</h2><h3>基本：左右の足あとをタップ</h3><p>画面の左半分が左足（青）、右半分が右足（オレンジ）です。トラックの上を足あとが近づいてきます。<strong>足あとが手前の白い線に重なった瞬間</strong>に、同じ側をタップするとスピードが出ます。同じときに、ボタンの外側から迫ってくる<strong>黄色い輪も、ボタンにぴったり重なります</strong>。見やすいほうに合わせてください。黄色い帯が線に来たら、まん中のボタンを押します。ただの連打は力んで遅くなります。ぴったりが続くと「ゾーン」に入ります。</p><h3>スタート</h3><p>「位置について」で両手を画面に置いたまま待ち、ピストルが鳴ったら離します。鳴る前に離すとフライングです。</p><div class="hvs">${ORDER.map(k => `<div class="hv"><div class="sv">${this.pvPic('ev', k, 1)}</div><p><strong>${EVENTS[k].name}</strong><br>${HOW[k]}</p></div>`).join('')}</div><h3>パソコン</h3><p>左足：← または F／右足：→ または J／ジャンプ：スペース<br>800m走・1000m障害：←→で位置取り、↑↓でペース<br>ハンマー投げ：→を押している間は回り、はなすと投げる</p><h3>高さの上がりかた（走り高跳び・棒高跳び）</h3><p>こえると自動で高くなります。余裕があったときほど大きく上がります。3回続けて失敗したら終わりです。</p><h3>スマホをふると「取り消す」と出るとき</h3><p>iPhoneの設定アプリで「アクセシビリティ → タッチ → シェイクで取り消し」を切ると出なくなります。</p><h3>だれかと対戦</h3><p>オンラインにいる人と自動でつながり、種目もおまかせで続けて走れます。相手にはニックネームと選手の見た目が見えます。本名はさけてください。文字のやりとりはスタンプだけです。端末どうしを直接つなぐしくみなので、通信のためにIPアドレスが相手の端末に伝わります。</p><h3>つなぎかた</h3><p>1人が「部屋をつくる」を押し、出てきた4けたの番号かQRコードを相手に伝えます。離れた場所でも遊べます。</p><p>公共のWi-Fiなどで使えるかは、<a href="check.html" style="color:var(--sky)">通信チェック</a>で確かめられます。</p><h3>音が聞こえないとき</h3><p>音量を上げて、画面を1回タップしてください。ほかのアプリからもどったあとも、1回タップすると音がもどります。「設定」の<strong>音をためす</strong>で、実況と走る音をたしかめられます。</p><h3>使っている素材</h3><p>実況の声：VOICEVOX Nemo<br>選手の3Dモデル：MakeHuman の素材を加工</p></div>`, 'doc solid');
  }
  settings() {
    const o = this.app.opt, sc = this.name === 'settings' ? this.root.querySelector('.doc').scrollTop : 0, c = (k, a) => `<div class="chips">${a.map(([v, n]) => `<button type="button" class="chip" data-a="opt" data-v="${k}:${v}" aria-pressed="${String(o[k]) === String(v)}">${n}</button>`).join('')}</div>`, pic = (i, t, on) => `<figure class="${on ? 'on' : ''}"><i class="pse" style="${setPic(i)}"></i><figcaption>${t}</figcaption></figure>`;
    const tm = (n, W, on) => `<div class="${on ? 'on' : ''}"><span>${n}</span><p>${W.map((w, i) => `<i class="w${i}" style="width:${w}%"></i>`).join('')}<u></u></p></div>`, full = o.show !== 'short', sk = o.shake ?? 1;
    this.show('settings', `<div class="in"><button type="button" class="back" data-a="title">もどる</button><h2>設定</h2><div class="set"><h3>操作のしやすさ（自分だけに効きます）</h3>${c('easy', [[false, 'ふつう'], [true, 'らくらく']])}<div class="tm">${tm('ふつう', [43, 28, 16], !o.easy)}${tm('らくらく', [69, 49, 29], o.easy)}</div><p class="cap">黄色が PERFECT、緑が GREAT、青が OK になる幅です。らくらくは、左右を気にせず好きなリズムのタップで走れます。</p></div><div class="set"><h3>画面のゆれ（酔いやすい人は「なし」）</h3>${c('shake', [[1, 'つよい'], [.45, 'よわい'], [0, 'なし']])}<div class="shk"><i class="pse ${sk > .7 ? 's2' : sk > .1 ? 's1' : ''}" style="${setPic(0)}"></i></div></div><div class="set"><h3>結果の前の中継（リプレイや順位表）</h3>${c('show', [['full', 'じっくり'], ['short', 'リプレイだけ']])}<div class="pics">${pic(1, 'リプレイ', true)}${pic(2, '勝者', full)}${pic(3, '大型ビジョン', full)}</div></div><div class="set"><h3>画質</h3>${c('quality', [['auto', '自動'], ['high', '高い'], ['low', '軽い']])}<div class="pics">${pic(4, '高い', o.quality !== 'low')}${pic(5, '軽い', o.quality !== 'high')}</div><p class="cap">「自動」は、端末が重くなったときだけ軽くします。</p></div><div class="set"><h3>みんなのランキングに自分の記録を</h3>${c('rank', [[true, 'のせる'], [false, 'のせない']])}<p class="cap">のせると、ニックネームと記録が、遊んでいる全員に見えます。</p></div><div class="set"><h3>ゲームの音</h3>${c('sound', [[true, 'あり'], [false, 'なし']])}</div>${o.sound === false ? '' : `<div class="set"><h3>音が出るかたしかめる</h3><div class="chips"><button type="button" class="chip" data-a="sndtest">音をためす</button></div><p class="cap" id="snd" aria-live="polite">実況の声と、走る音が出ます。</p></div><div class="set"><h3>実況の声</h3>${c('voice', [[true, 'あり'], [false, 'なし']])}<p class="cap">声：VOICEVOX Nemo</p></div><div class="set"><h3>メニューの音楽</h3>${c('bgm', [[true, 'あり'], [false, 'なし']])}</div>`}</div>`, 'doc solid'); this.root.querySelector('.doc').scrollTop = sc;
  }
  // ── 競技中 ──
  hud(on, o = {}) { this.geo = null; this.notes(null); $('#hud').hidden = !on; $('#hud').className = o.cls || ''; this.form(null); this.cards(null); this.eye(null); this.motion(null); this._e = this._st = null; this.pack(false); $('#news').textContent = ''; if (!on) { $('#stamps').hidden = true; return; } $('#stampBtn').hidden = !!o.solo; $('#jump').hidden = !o.jump; if (o.jump) $('#jump b').textContent = o.jump; $('#gauge').hidden = true; $('#speed').hidden = false; $('#lanebar').hidden = !!o.nobar; this._b = this._h = this._m = this._j = null; this.pads(true); this.msg(''); $('#judge').className = ''; $('#hint').textContent = o.hint || ''; this.wind(o.wind); $('#board').innerHTML = ''; this.bar(null); this.clock(0); }
  clean() { this.dial(null); this.power(null); this.pads(false); this.pack(false); this.form(null); this.cards(null); this.eye(null); this.jump(null); $('#speed').hidden = true; this.board([]); $('#lanebar').hidden = true; }
  clock(t, dec = 2) { const s = typeof t === 'string' ? t : t >= 60 ? `${Math.floor(t / 60)}:${(t % 60).toFixed(dec).padStart(3 + dec, '0')}` : t.toFixed(dec); if (s !== this._c) $('#clk').textContent = this._c = s; }
  wind(w) { $('#wind').textContent = w == null ? '' : `風 ${w >= 0 ? '+' : '−'}${Math.abs(w).toFixed(1)}`; }
  hint(t) { if (this._h !== t) $('#hint').textContent = this._h = t; }
  msg(h, pop = true) { const m = $('#msg'); if (this._m === h) return; this._m = h; m.innerHTML = h ? `<div>${h}</div>` : ''; m.classList.toggle('pop', pop); clearTimeout(this.mt); }
  flash(h, ms = 900) { this._m = null; this.msg(h); this.mt = setTimeout(() => this.msg(''), ms); }
  /** 判定。err（秒）を渡すと「はやい・おそい」も出す */
  judge(j, side, txt, err) {
    // 左右のタップは、足あとをかくさないように線の横（縦画面ではボタンの上）へ出す
    const c = side < 2 && !$('#hud').classList.contains('walk'), e = c ? $(side ? '#jdR' : '#jdL') : $('#judge'), s = txt || ['おしい', 'OK', 'GOOD', 'PERFECT'][j], w = !txt && err != null && j < 3 ? (err < 0 ? 'はやい' : 'おそい') : ''; if (e._t !== s + w) { e._t = s + w; e.textContent = s; if (w) { const q = document.createElement('small'); q.textContent = w; e.append(q); } }
    e.className = c ? `jd ${side ? 'r' : 'l'} j${j}` : 'j' + j; e.animate?.(JD, { duration: 460, easing: 'ease-out' }); if (j && side < 2) $(side ? '#lane .r' : '#lane .l').animate?.(TG(this.geo?.s || 1), { duration: 200 }); if (side < 2) { const p = side ? $('#padR') : $('#padL'); p.classList.remove('j0', 'j1', 'j2', 'j3'); p.classList.add('j' + j); clearTimeout(p._t); p._t = setTimeout(() => p.classList.remove('j' + j), 170); } }
  // ── 足あとレーン：足あと（左は青・右はオレンジ）や黄色い帯が、手前の線に重なった瞬間に押す ──
  /** list: [{ id, s:0左 1右 2帯, t:あと何秒, x:帯の文字 }]　null で消す */
  notes(list) {
    const L = this.L ||= $('#lane'); if (!list) { this.band(null); if (!L.hidden) L.hidden = true; return; } if (L.hidden) L.hidden = false;
    const P = this.np ||= Array.from({ length: 13 }, (_, i) => { const e = document.createElement('i'); e.className = i < 10 ? 'nt' : 'bar'; if (i < 10) e.innerHTML = `<svg viewBox="-4 -3 48 70">${[['fl', 'M20 2c9 0 13 9 12 20-1 9-4 12-4 19 0 8 3 9 2 15-1 5-6 7-11 7s-9-3-9-9c0-7 1-10-1-18C6 26 5 2 20 2z'], ['fr', 'M20 2C11 2 7 11 8 22c1 9 4 12 4 19 0 8-3 9-2 15 1 5 6 7 11 7s9-3 9-9c0-7-1-10 1-18C34 26 35 2 20 2z']].map(([c, d]) => `<g class="${c}"><path class="o" d="${d}"/><path class="w" d="${d}"/><path d="${d}"/></g>`).join('')}</svg>`; L.append(e); return { e, k: '', on: 0 }; }), G = this.geo ||= this.laneGeo(); for (const p of P) p.on = 0; let b = null;
    for (const n of list) {
      const bar = n.s === 2, far = bar ? 1.3 : .95; if (bar && n.t > -.08 && (b == null || n.t < b)) b = n.t; if (n.t > far || n.t < -.16) continue; const p = P[bar ? 10 + n.id % 3 : n.id % 10], z = n.t >= 0 ? 1 + n.t * 3 : 1 + n.t * 1.6, y = G.h + (G.l - G.h) / z, x = bar ? 0 : (n.s ? 1 : -1) * G.w / z, k = bar ? 'b' + n.x : 's' + n.s; p.on = 1; if (p.k !== k) { p.k = k; if (bar) p.e.textContent = n.x; else p.e.className = 'nt ' + (n.s ? 'r' : 'l'); }
      p.e.style.transform = `translate3d(${(G.c + x).toFixed(1)}px,${y.toFixed(1)}px,0) scale(${(G.s / z).toFixed(3)})`; p.e.style.opacity = n.t < 0 ? 1 + n.t / .16 : Math.min(1, (far - n.t) / .22) * Math.min(1, 1.3 - n.t * (bar ? .3 : 1));
    }
    for (const p of P) if (!p.on && p.k !== '') { p.k = ''; p.e.style.opacity = 0; } this.band(b);
  }
  /** 線の場所。横画面は画面のまん中、縦画面は左右のボタンのあいだ */
  laneGeo() {
    const W = innerWidth, H = innerHeight, port = W / H < .8, a = $('#padL').getBoundingClientRect(), b = $('#padR').getBoundingClientRect(), ok = a.width > 0, S = $('#hud').style; let l, w, s;
    if (port) { const gap = ok ? b.left - a.right : 112; l = ok ? a.top + a.height / 2 : H - 179; w = gap * .25; s = Math.min(1.1, gap / 128); } else { l = (ok ? a.bottom + 16 : H) - (H < 430 ? 100 : 128); s = Math.min(1.4, Math.max(1, H / 520)); w = Math.min(90, Math.max(52, W * .072)); }
    S.setProperty('--y', l + 'px'); S.setProperty('--w', w + 'px'); S.setProperty('--s', s); return { c: W / 2, l, h: H * .37, w, s, r: port ? .66 : 1.15 };
  }
  /** まん中のボタンに外側から迫る黄色い帯（t：押すまでの秒） */
  band(t) { const j = this.jb ||= $('#jump'), r = this.br ||= j.querySelector('.ring'); if (t == null || t > .95 || j.hidden) { if (this._bd) { this._bd = 0; r.style.opacity = 0; j.classList.remove('near'); } return; } this._bd = 1; j.classList.toggle('near', t < .06); const g = Math.max(0, t) * 64; r.style.inset = `${(-g).toFixed(1)}px`; r.style.borderRadius = `${(10 + g).toFixed(1)}px`; r.style.opacity = Math.min(1, (.95 - t) * 3); }
  // ── 中継の表示 ──
  tv(o) { const t = $('#tv'); t.hidden = !o; if (!o) { this.bug(null); this.l3(null); return; } t.querySelector('.skip').onclick = e => { e.stopPropagation(); o.skip(); }; }
  /** 場面を切りかえるときの帯 */
  wipe(txt) { const w = $('#tv .wipe'); w.lastElementChild.textContent = txt || 'T&F GAME'; w.classList.remove('go'); void w.offsetWidth; w.classList.add('go'); }
  bug(cap) { const b = $('#tv .bug'); b.hidden = cap == null; if (cap != null) b.lastElementChild.textContent = cap; }
  /** 下の帯：{ rank, name, sub, rec, tags, col, mini } */
  l3(o) { const e = $('#tv .l3'); this._l3 = null; if (!o) { e.hidden = true; return; } const [k, n, v] = e.children; k.textContent = o.rank; k.style.setProperty('--c', COLORS[o.col % COLORS.length]?.c[0] || '#fff'); n.children[0].textContent = o.sub || ''; n.children[1].textContent = o.name; v.children[0].textContent = o.rec || ''; v.children[1].innerHTML = (o.tags || []).map(t => `<em class="${t}">${t === 'PB' ? '自己ベスト' : (t === 'WR' ? '世界記録' : '日本記録') + (o.own ? '' : 'ごえ')}</em>`).join(''); v.hidden = !o.rec && !o.mini; e.className = 'l3' + (o.mini ? ' mini' : ''); e.hidden = false; void e.offsetWidth; e.classList.add('on'); }
  l3val(t, hit) { if (this._l3 === t + hit) return; this._l3 = t + hit; const v = $('#tv .l3').children[2]; v.children[0].textContent = t; v.classList.toggle('hit', !!hit); v.hidden = !t; }
  startList(rows, place) { const e = $('#slist'); $('#hud').classList.toggle('sl', !!rows); if (!rows) { if (!e.hidden && !e.classList.contains('bye')) { e.classList.add('bye'); setTimeout(() => { if (e.classList.contains('bye')) { e.hidden = true; e.className = ''; } }, 320); } return; } e.className = ''; e.innerHTML = `<p><b>START LIST</b><span>${esc(place)}</span></p><ol class="${rows.length > 4 ? 'two' : ''}">${rows.map((r, i) => `<li class="${r.me ? 'me' : ''}" style="--i:${i}"><b>${r.n}</b>${r.type ? face(r.type, r.col) : dot(r.col)}<span>${esc(r.name)}${r.sub ? `<small>${esc(r.sub)}</small>` : ''}</span></li>`).join('')}</ol>`; e.hidden = false; }
  /** まん中のボタンだけを使う場面：左右のボタンと的を消す */
  one(on) { $('#hud').classList.toggle('one', !!on); }
  pads(on) { $('#padL').hidden = $('#padR').hidden = !on; $('#hud').classList.toggle('np', !on); if (!on) this.notes(null); } padHold(l, r) { $('#padL').classList.toggle('hold', l); $('#padR').classList.toggle('hold', r); } padDown(s, d) { (s === 2 ? $('#jump') : s ? $('#padR') : $('#padL')).classList.toggle('dn', d); }
  ring(s, k) { const r = (s ? $('#padR') : $('#padL')).firstElementChild; if (k <= 0 || k > 1) { r.style.opacity = 0; return; } r.style.opacity = Math.min(1, (1 - k) * 1.9); r.style.transform = `scale(${(1 + k * (this.geo ||= this.laneGeo()).r).toFixed(3)})`; }
  jump(txt, near) { const j = $('#jump'); if (txt === null) { j.hidden = true; return; } j.hidden = false; if (txt && this._j !== txt) j.lastElementChild.textContent = this._j = txt; if (!this._bd) j.classList.toggle('near', !!near); }
  jumpHit(x, y) { const j = $('#jump'); if (j.hidden) return false; const r = j.getBoundingClientRect(); return x > r.left - 6 && x < r.right + 6 && y > r.top - 14 && y < r.bottom + 30; }
  // ── 走り高跳び：スマホをふる ──
  /** o={t:見出し, s:説明, f:押したとき, alt/g:もう1つのボタン, m:目もりを出す}　null で消す */
  motion(o) { const p = $('#motion'); p.hidden = !o; if (!o) return; const [b, t, m, q] = p.children; b.hidden = !o.f; t.hidden = !!o.f; (o.f ? b : t).innerHTML = `<strong>${o.t}</strong>${o.s ? `<small>${o.s}</small>` : ''}`; b.onclick = o.f ? () => { b.onclick = null; o.f(); } : null; m.hidden = !o.m; q.hidden = !o.alt; q.textContent = o.alt || ''; q.onclick = o.g || null; }
  meter(v) { const i = $('#motion').children[2].firstElementChild; i.style.transform = `scaleX(${v.toFixed(3)})`; }
  // ── 競歩 ──
  /** 足の輪：k=満ち具合 lab=置く/はなす */
  foot(s, k, lab = '') { const p = s ? $('#padR') : $('#padL'), q = p.lastK, L = p.children[2]; if (q !== k) { p.style.setProperty('--k', p.lastK = k); p.classList.toggle('full', k >= 1); } if (p.lastL !== lab) { p.lastL = lab; if (lab) L.textContent = lab; L.className = 'lab' + (lab ? ' on' : '') + (lab === 'はなす' ? ' off' : ''); } }
  /** 両足が着いていた秒数（マイナス＝浮いていた秒数） */
  form(ov) { const f = $('#form'); if (ov === null) { f.hidden = true; return; } f.hidden = false; f.firstElementChild.lastElementChild.style.left = Math.max(1, Math.min(99, 45 + (ov - .03) * 175)).toFixed(1) + '%'; }
  cards(l, n = 3) { const c = $('#cards'); if (!l) { c.hidden = true; return; } c.hidden = false; const r = l.filter(x => x.red), z = l.length ? l[l.length - 1].j : -1, y = l.filter(x => !x.red && x.j === z && !r.some(q => q.j === z)).slice(-2); c.innerHTML = y.map(x => `<i class="y">${x.m}</i>`).join('') + Array.from({ length: n }, (_, i) => r[i] ? `<i class="r">${r[i].m}</i>` : '<i></i>').join(''); }
  eye(t, hot, cls) { const e = $('#eye'); if (!t) { if (!e.hidden) e.hidden = true; return; } if (e.hidden) e.hidden = false; if (this._e !== t) e.lastElementChild.textContent = this._e = t; const c = (hot ? 'hot ' : '') + (cls || ''); if (e.className !== c) e.className = c; }
  // ── 800m ──
  pack(on) { for (const k of ['#stick', '#pace', '#stam']) $(k).hidden = !on; $('#stam').className = ''; }
  /** 最後の直線：体力の帯だけを上に出す */
  stamTop() { const s = $('#stam'); s.hidden = false; s.className = 'top'; }
  stick(u, warn = 0) { const s = $('#stick'); s.children[1].style.transform = `translateX(${(u * 34).toFixed(1)}px)`; const c = warn < 0 ? 'wl' : warn > 0 ? 'wr' : ''; if (s.className !== c) s.className = c; }
  pace(k) { $('#pace').children[1].firstElementChild.style.bottom = (k * 100).toFixed(1) + '%'; }
  stam(w, txt, col) { const i = $('#stam').children[1].firstElementChild; i.style.width = Math.max(0, Math.min(100, w * 100)).toFixed(1) + '%'; i.style.background = w > .35 ? '#54e08c' : w > .15 ? '#ffd21f' : '#ff5a4c'; const t = $('#stam').lastElementChild.lastElementChild; if (this._st !== txt) t.textContent = this._st = txt; t.style.color = col || ''; }
  /** まわりの選手（上から見た図）：list=[{x:横のずれm, y:前後m, col, me}] o=自分の内側の線からの距離 */
  radar(list, o) {
    const c = $('#radar'), g = c.getContext('2d'), W = 300, H = 190, k = 24, ky = 11.5, cy = 116, X = q => W / 2 + (q - o) * k; g.clearRect(0, 0, W, H); g.fillStyle = 'rgba(10,16,32,.62)'; g.beginPath(); g.roundRect(0, 0, W, H, 16); g.fill(); g.save(); g.clip(); g.fillStyle = 'rgba(216,65,47,.42)'; g.fillRect(X(-.3), 0, 1.22 * 8 * k, H); g.fillStyle = 'rgba(60,160,80,.40)'; g.fillRect(0, 0, Math.max(0, X(-.3)), H); g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i <= 8; i++) { const x = X(-.3 + i * 1.22); if (x > -4 && x < W + 4) g.fillRect(x - 1, 0, i ? 1.5 : 4, H); }
    for (const r of list) { const x = X(r.x), y = cy - r.y * ky; if (y < -20 || y > H + 20) continue; if (r.y > .4 && !r.me) { const f = g.createLinearGradient(0, y, 0, y + 36); f.addColorStop(0, 'rgba(120,220,255,.55)'); f.addColorStop(1, 'rgba(120,220,255,0)'); g.fillStyle = f; g.fillRect(x - 9, y, 18, 36); } g.fillStyle = r.col; g.strokeStyle = r.me ? '#ffd21f' : '#fff'; g.lineWidth = r.me ? 5 : 2.5; g.beginPath(); g.roundRect(x - 7, y - 9, 14, 18, 6); g.fill(); g.stroke(); } g.restore();
  }
  /** 角度の目もり。t に「39°」のような角度があるときは、本当の角度の形で見せる */
  gauge(o) { if (!o || o.t) { this.arc(o); o = null; } const g = $('#gauge'); g.hidden = !o; if (!o) return; const [z, n, b] = g.children; if (o.zone) { z.style.left = o.zone[0] * 100 + '%'; z.style.width = (o.zone[1] - o.zone[0]) * 100 + '%'; } n.style.left = o.v * 100 + '%'; b.textContent = o.t || ''; }
  arc(o) {
    const e = $('#arc'); if (!o) { if (!e.hidden) e.hidden = true; this._az = ''; return; } e.hidden = false; const d = parseFloat(o.t), [bg, zn, ok, nd] = e.firstElementChild.children, z = o.zone.map(q => q / o.v * d), P = (a, r) => { const q = a * Math.PI / 180; return `${(Math.cos(q) * r).toFixed(1)} ${(-Math.sin(q) * r).toFixed(1)}`; }, A = (a, b, r) => `M${P(a, r)}A${r} ${r} 0 0 0 ${P(b, r)}`, k = o.zone.join() + o.m;
    if (this._az !== k && o.v > 0) { this._az = k; const m = (z[0] + z[1]) / 2, h = (z[1] - z[0]) / 2; bg.setAttribute('d', A(0, 72, 92)); zn.setAttribute('d', A(z[0], z[1], 92)); ok.setAttribute('d', A(m - h * .42, m + h * .42, 92)); } nd.setAttribute('transform', `rotate(${(-d).toFixed(1)})`); e.lastElementChild.textContent = o.t; e.classList.toggle('in', o.v >= o.zone[0] && o.v <= o.zone[1]);
  }
  /** たてのパワーメーター：{ v:0〜1, top:いま出せる上限, t:数字, u:単位, n:名前, side:1=左, hot }　null で消す */
  power(o) { const e = $('#pw'); if (!o) { if (!e.hidden) { e.hidden = true; $('#speed').style.visibility = ''; } return; } if (e.hidden) { e.hidden = false; e.className = ''; $('#speed').style.visibility = 'hidden'; } const [m, tr, b, n] = e.children, [i, u, s] = tr.children, v = Math.max(0, Math.min(1, o.v)); e.classList.toggle('l', !!o.side); i.style.clipPath = `inset(${(100 - v * 100).toFixed(1)}% 0 0 0)`; s.style.bottom = `${(v * 100).toFixed(1)}%`; u.hidden = o.top == null; if (o.top != null) u.style.height = `${(100 - Math.min(1, o.top) * 100).toFixed(1)}%`; e.classList.toggle('mx', v > .955); const t = o.t + '|' + (o.u || ''); if (this._pw !== t) { this._pw = t; b.innerHTML = `${o.t}<small>${o.u || ''}</small>`; } if (n.textContent !== o.n) n.textContent = o.n; }
  /** 決まった瞬間に、メーターを光らせる */
  powerHit(j) { const e = $('#pw'); e.classList.remove('h0', 'h1', 'h2', 'h3'); void e.offsetWidth; e.classList.add('h' + j); }
  /** 指で回す輪：{ x,y:まん中 a:1周の中の位置 dir:回る向き w:速さ0〜1 n:回った数 go:はなす合図 t:文 idle:お手本 }　null で消す */
  dial(o) {
    const e = $('#dial'); if (!o) { if (!e.hidden) e.hidden = true; return; } if (e.hidden) e.hidden = false; const id = o.idle != null, W = innerWidth, H = innerHeight, r = Math.min(86, H * .26), [svg, b, p] = e.children, [bs, zn, sp, arm] = svg.children; if (id) { o = { ...o, x: W / 2, y: H - r - (W < H ? 96 : 30), a: o.idle * .8, dir: 1, w: 0, n: '', t: '指をおいて、ぐるぐる回す' }; }
    const cx = Math.max(r, Math.min(W - r, o.x)), cy = Math.max(r, Math.min(H - r, o.y)); e.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`; e.style.setProperty('--r', r + 'px'); e.style.setProperty('--dx', (Math.max(108, Math.min(W - 108, cx)) - cx).toFixed(0) + 'px'); arm.style.opacity = o.a == null ? .35 : 1; if (o.a != null) { const q = 90 - o.a * 360; arm.setAttribute('transform', `scale(${o.dir} 1) rotate(${q.toFixed(1)})`); } zn.setAttribute('transform', `scale(${o.dir} 1) rotate(45)`); sp.style.strokeDashoffset = (100 - o.w * 100).toFixed(1); sp.style.stroke = o.w > .92 ? '#ff5a3c' : o.w > .7 ? '#ffd21f' : '#5cc8ff'; const c = (id ? 'id' : '') + (o.go ? ' go' : ''); if (e.className !== c) e.className = c; if (this._dn !== o.n) b.textContent = this._dn = o.n; if (this._dt !== o.t) p.textContent = this._dt = o.t;
  }
  speed(v, p) { const s = v.toFixed(1); if (s !== this._s) $('#speed b').textContent = this._s = s; $('#speed i').style.width = Math.round(p * 100) + '%'; }
  bar(rs, len, s0 = 0) { const b = $('#lanebar'); if (!rs) { b.innerHTML = '<div class="fin"></div>'; this.bs = null; return; } if (!this.bs) { this.bs = rs.map(r => { const s = document.createElement('span'); s.style.background = COLORS[r.info.col % COLORS.length].c[0]; if (r.me) s.className = 'me'; b.append(s); return s; }); } rs.forEach((r, i) => { this.bs[i].style.left = Math.min(100, Math.max(0, (r.S.d - s0) / (len - s0) * 100)) + '%'; }); }
  board(rows) { const h = rows.map(r => `<li class="${r.me ? 'me' : ''}"><b>${r.n}</b>${dot(r.col)}<span>${esc(r.name)}</span>${r.v ? `<em>${r.v}</em>` : ''}</li>`).join(''); if (h === this._b) return; $('#board').innerHTML = this._b = h; const c = $('#hud').classList; c.toggle('bd', rows.length > 0); c.toggle('b5', rows.length > 4); }
}
