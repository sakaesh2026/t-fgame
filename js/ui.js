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
  'sp':   { name: '砲丸投げ', sub: '右・左・押し出す', unit: 'm', hint: '右・左とタップ →「押し出す」を長おし → 緑の角度で離す' },
  'ht':   { name: 'ハンマー投げ', sub: '4回まわって投げる', unit: 'm', hint: '黄色い輪が重なるたびに押して、最後に「はなす」' },
  'relay':{ name: '4×100mリレー', sub: 'みんなで1チーム', unit: 's', hint: '合図でダッシュ、バトンは両手タップで渡す' },
};
/** 画面に並べる順番 */
export const ORDER = ['100', '110h', '800', 'sc', 'walk', 'relay', 'lj', 'tj', 'hj', 'pv', 'sp', 'ht', 'jav'];
export const STAMPS = ['👏', '🔥', '💪', '😆', 'がんばれ！', 'まけない！', 'ナイス！', 'もう一回！'];
const JD = [{ opacity: 1, transform: 'scale(1.3)' }, { transform: 'scale(1)', offset: .3 }, { opacity: 1, offset: .7 }, { opacity: 0, transform: 'translateY(-10px)' }], TG = s => [{ transform: `scale(${s * 1.45})`, background: 'rgba(255,230,107,.95)' }, { transform: `scale(${s})`, background: 'rgba(5,10,22,.5)' }];
export const fmt = (v, u) => v == null ? '―' : u === 'm' ? v.toFixed(2) + 'm' : v >= 60 ? `${Math.floor(v / 60)}:${(v % 60).toFixed(2).padStart(5, '0')}` : v.toFixed(2);
const dot = col => `<span class="dot" style="background:${COLORS[col % COLORS.length].c[0]}"></span>`;
/** 選手の顔（うしろの色＝ユニフォーム）。col=-1 は色なし */
export const face = (t, col) => { const [x, y] = faceAt(t); return `<span class="fc" style="background-position:${x * 20}% ${y * 100}%;${col < 0 ? '' : `background-color:${COLORS[col % COLORS.length].c[0]}`}"></span>`; };

export class UI {
  constructor(app) {
    this.app = app; this.root = $('#screens'); this.name = '';
    this.root.addEventListener('click', e => { const b = e.target.closest('[data-a]'); if (!b || b.disabled) return; app.sound.unlock(); app.sound.click(); app.act(b.dataset.a, b.dataset.v, b); });
    $('#stampBtn').addEventListener('click', e => { e.stopPropagation(); $('#stamps').hidden = !$('#stamps').hidden; }); $('#stamps').innerHTML = STAMPS.map((s, i) => `<button type="button" data-i="${i}">${s}</button>`).join(''); $('#stamps').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { app.act('stamp', +b.dataset.i); $('#stamps').hidden = true; } }); $('#quit').addEventListener('click', () => app.act('quit'));
  }
  show(name, html, cls) { this.name = name; this.cover = /solid/.test(cls || ''); this.root.innerHTML = html ? `<section class="scr ${cls || ''}">${html}</section>` : ''; }
  hide() { this.show('', ''); }
  toast(t, ms = 2600) { const o = $('#toast'); o.textContent = t; o.classList.add('on'); clearTimeout(this.tt); this.tt = setTimeout(() => o.classList.remove('on'), ms); }
  feed(name, i) { const d = document.createElement('div'); d.innerHTML = `${esc(name)}<strong>${STAMPS[i] || ''}</strong>`; const f = $('#feed'); f.append(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 2850); }

  title() {
    const p = this.app.me; const L = [['quick', 'だれかと対戦', 'オンラインの相手を自動でさがす'], ['make', '部屋をつくる', '番号を教えて友だちと（最大8人）'], ['join', '部屋にはいる', '4けたの番号を入れる'], ['solo', 'ひとりで走る', 'CPUとレース・練習'], ['record', '記録に挑戦', '世界記録・日本記録と勝負'], ['rank', 'みんなのランキング', '全プレーヤーのトップ10'], ['pick', '選手をえらぶ', '名前とユニフォーム']];
    this.show('title', `<div><p class="logo"><span>T&amp;F</span><span>GAME</span></p><p class="sub">選手の目線で走る・跳ぶ・投げる</p></div><ul class="lanes">${L.map((x, i) => `<li><button type="button" data-a="${x[0]}"><b>${i + 1}</b><span><strong>${x[1]}</strong><small>${x[2]}</small></span></button></li>`).join('')}</ul><div class="row"><span class="me">${face(p.type, p.col)}${esc(p.name)}</span><div class="minor"><button type="button" data-a="help">あそびかた</button><button type="button" data-a="settings">設定</button></div></div>`, 'title shade');
  }
  /** 選手えらび：顔をタップすると、その選手が大きく出る（3Dは main.js の pickTick） */
  pick() {
    const p = this.app.me, sw = COLORS.slice(0, PICK).map((c, i) => `<button type="button" class="sw" data-a="col" data-v="${i}" aria-label="${c.n}" aria-pressed="${p.col === i}"><i style="background:${c.c[0]}"></i><u style="background:${c.c[1]}"></u><s style="background:${c.p ? c.c[2] : 'transparent'}"></s></button>`).join('');
    if (this.name === 'pick') { for (const b of document.querySelectorAll('.th')) b.setAttribute('aria-pressed', b.dataset.v === p.type); for (const b of document.querySelectorAll('.sws .sw')) b.setAttribute('aria-pressed', +b.dataset.v === p.col); $('.pkn').textContent = CAST[p.type].n; return; }
    const row = g => `<h3>${g === 'm' ? '男子' : '女子'}</h3><div class="ths">${TYPES.filter(t => CAST[t].g === g).map(t => `<button type="button" class="th" data-a="type" data-v="${t}" aria-pressed="${p.type === t}" aria-label="${CAST[t].n}">${face(t, -1)}</button>`).join('')}</div>`;
    this.show('pick', `<div class="pkt"><button type="button" class="back" data-a="title">もどる</button><h2>選手をえらぶ</h2></div><p class="pkn">${CAST[p.type].n}</p><div class="pkl"><div class="pkg">${row('m')}${row('f')}</div><div class="field pkc"><h3>ユニフォーム</h3><div class="sws">${sw}</div></div><div class="pkb"><label class="field"><h3>ニックネーム（ランキングに出ます。本名はさけてね）</h3><input id="nm" maxlength="8" value="${esc(p.name)}" autocomplete="off" enterkeyhint="done"></label><button type="button" class="btn red" data-a="title">この選手で決定</button></div></div>`, 'pick');
    const i = $('#nm'); i.addEventListener('input', () => this.app.act('name', i.value)); i.addEventListener('keydown', e => e.key === 'Enter' && i.blur());
  }
  join(d = '', msg = '') {
    this.jd = d; this.show('join', `<button type="button" class="back" data-a="title">もどる</button><div class="l"><h2>部屋番号</h2><div class="digits" style="margin-top:12px">${[0, 1, 2, 3].map(i => `<span class="${i === d.length ? 'on' : ''}">${d[i] ?? ''}</span>`).join('')}</div><p class="cap" style="min-height:22px;margin-top:12px;font-size:14px">${esc(msg) || 'ホストの画面に出ている4けたの番号'}</p></div><div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-a="dig" data-v="${n}">${n}</button>`).join('')}<button type="button" class="t" data-a="dig" data-v="x">けす</button><button type="button" data-a="dig" data-v="0">0</button><span></span></div>`, 'join solid');
  }
  /** 競技中の小さな知らせ（ほかの選手の注意・赤カードなど）。mark＝四角の中の文字 */
  news(name, txt, mark = '', cls = '') { const d = document.createElement('div'); d.innerHTML = `${mark ? `<i class="${cls}">${esc(mark)}</i>` : ''}${esc(name)}　${esc(txt)}`; const n = $('#news'); n.append(d); while (n.children.length > 3) n.firstChild.remove(); setTimeout(() => d.remove(), 3550); }
  /** 通信が止まっているときの知らせ */
  netbar(t) { if (this._nb === t) return; this._nb = t; const e = $('#netbar'); e.hidden = !t; e.textContent = t || ''; }
  waitText(s) { const e = this.name === 'wait' && document.querySelector('.waitbox .cap'); if (e && e.textContent !== s) e.textContent = s; }
  wait(t, s = '', cancel = 'title') { this.show('wait', `<div class="spin"></div><h2>${esc(t)}</h2><p class="cap" style="font-size:14px">${esc(s)}</p><button type="button" class="btn ghost" data-a="${cancel}">やめる</button>`, 'waitbox solid'); }
  lobby(R) { // R: {code, players, set, host, solo}
    const s = R.set, canPick = R.host, ev = ORDER.map(k => [k, EVENTS[k]]).map(([k, e]) => `<button type="button" class="ev" data-a="ev" data-v="${k}" aria-pressed="${s.ev === k}" ${canPick ? '' : 'disabled'}><strong>${e.name}</strong><small>${e.sub}</small></button>`).join('');
    const ch = (a, o, v) => `<div class="chips">${o.map(([k, n]) => `<button type="button" class="chip" data-a="${a}" data-v="${k}" aria-pressed="${String(v) === String(k)}" ${canPick ? '' : 'disabled'}>${n}</button>`).join('')}</div>`; const pl = R.players.map(p => `<li>${face(p.type, p.col)}<span>${esc(p.name)}</span><span class="t">${p.id === this.app.net.id ? 'あなた' : p.host ? 'ホスト' : p.off ? '接続まち' : ''}</span>${p.pts ? `<b class="pt">${p.pts}</b>` : ''}</li>`).join('');
    const left = R.solo ? `<h2>ひとりで走る</h2><ul class="plist">${pl}</ul>` : `<div><h3>部屋番号</h3><div class="code"><b>${R.code}</b>${R.host ? `<div class="qr">${this.qr(R.url)}</div>` : ''}</div></div>${R.host ? `<button type="button" class="btn ghost" data-a="share">招待リンクを送る</button>` : ''}<div><h3>参加者 ${R.players.length}人${R.players.some(p => p.pts) ? '（右は通算ポイント）' : ''}</h3><ul class="plist">${pl}</ul></div>`;
    const sc = this.root.querySelector('.lobby')?.scrollTop || 0;
    this.show('lobby', `<div class="row"><button type="button" class="back" data-a="leave">${R.solo ? 'もどる' : '部屋を出る'}</button><span class="sp"></span></div><div class="cols"><div class="opts">${left}</div><div class="opts"><div><h3>種目</h3><div class="events" style="margin-top:6px">${ev}</div></div><div><h3>競技場</h3>${ch('theme', [['auto', 'おまかせ'], ...Object.entries(THEMES).map(([k, t]) => [k, t.name])], s.theme in THEMES ? s.theme : 'auto')}</div><div><h3>CPU選手</h3>${ch('cpu', [['0', 'なし'], ...Object.entries(CPU_LV).map(([k, t]) => [k, t.name])], s.cpu)}</div></div></div><div class="go">${canPick ? `<button type="button" class="btn red" data-a="start">${EVENTS[s.ev].name}をはじめる</button>` : `<p class="cap" style="font-size:14px">ホストがスタートするまで待ってね</p>`}</div>`, 'lobby solid'); this.root.querySelector('.lobby').scrollTop = sc;
  }
  /** 記録に挑戦：種目と、世界記録・日本記録の一覧 */
  record(g) {
    const pb = this.app.pb, ach = this.app.ach ||= this.app.loadAch(), E = this.app.opt.easy ? 'E' : '', sc = this.root.querySelector('.recs')?.scrollTop || 0;
    const L = ORDER.map(k => [k, RECORDS[k]]).filter(([, d]) => d?.[g]).map(([k, d]) => { const q = d[g], u = EVENTS[k].unit, a = ach[k + g] || {}, f = x => fmt(x.v, u), n = x => esc(x.n.replace(/（.*/, '')); return `<button type="button" class="rc" data-a="recgo" data-v="${k}"><strong>${EVENTS[k].name}</strong><span class="w"><i>世界</i><b>${f(q.w)}</b><u>${n(q.w)} ${q.w.y}</u></span><span class="j"><i>日本</i><b>${f(q.j)}</b><u>${n(q.j)} ${q.j.y}</u></span><small>${pb[k + E] != null ? `自己ベスト ${fmt(pb[k + E], u)}` : 'まだ記録なし'}${a.w ? '<em class="gw">世界記録ごえ</em>' : a.j ? '<em>日本記録ごえ</em>' : ''}</small></button>`; }).join('');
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
    const pl = R.players.filter(p => !p.off).map(p => `<li>${face(p.type, p.col)}<span>${esc(p.name)}</span><span class="t">${p.id === this.app.net.id ? 'あなた' : ''}</span>${p.pts ? `<b class="pt">${p.pts}</b>` : ''}</li>`).join(''), n = R.players.filter(p => !p.off).length;
    this.show('pub', `<div class="row"><button type="button" class="back" data-a="leave">やめる</button><h2>だれかと対戦</h2></div><div class="cols"><div class="opts"><h3>参加者 ${n}人（8人まで）</h3><ul class="plist">${pl}</ul><p class="cap">相手には、自動でつく名前と選手の見た目だけが見えます。</p></div><div class="opts"><div class="nx">${busy ? `<h3>いま${EVENTS[R.set.ev]?.name || ''}の最中です</h3><p>終わったら、つぎの種目からいっしょに走れます。</p>` : n > 1 ? `<h3>つぎの種目</h3><strong>${EVENTS[R.set.ev].name}</strong><p>${EVENTS[R.set.ev].hint}</p>` : `<h3>相手を待っています</h3><p>だれかが来ると、自動ではじまります。それまでCPUと走って待てます。</p>`}<p class="cnt" id="cnt"></p></div>${R.host && !busy ? `<button type="button" class="btn red" data-a="now">${n > 1 ? 'すぐにはじめる' : 'CPUと走って待つ'}</button>` : ''}<div class="stp">${STAMPS.map((s, i) => `<button type="button" data-a="stamp" data-v="${i}">${s}</button>`).join('')}</div></div></div>`, 'lobby pub solid');
  }
  count(R, sec) { const c = $('#cnt'); if (!c) return; const e = EVENTS[R.set.ev]?.name || '', n = R.players.filter(p => !p.off).length, t = sec == null ? (this.name === 'result' ? 'つぎの種目を決めています' : '') : this.name === 'result' ? `つぎは ${e}　${sec}秒後` : n > 1 ? `開始まで ${sec}秒` : `あと ${sec}秒で、CPUとのレースへ`; if (c.textContent !== t) c.textContent = t; }
  qr(url) { const q = qrcode(0, 'M'); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true }); }
  result(r) { // {ev, rows, host, solo, me:{...}}
    const e = EVENTS[r.ev]; const rows = r.rows.map((x, i) => `<li class="${x.me ? 'me' : ''}"><b>${x.rec == null ? '–' : x.rank}</b>${x.type ? face(x.type, x.col) : dot(x.col)}<span>${esc(x.name)}${x.pb ? '<span class="tag">自己ベスト</span>' : ''}${x.sub ? `<small class="sb">${esc(x.sub)}</small>` : ''}</span><b class="rec">${x.rec == null ? esc(x.note || '記録なし') : fmt(x.rec, e.unit)}</b><span class="pt">${x.pts ? x.pts + '点' : ''}</span></li>`).join('');
    const mine = (r.mine || []).map(m => `<span><b>${m[1]}</b>${m[0]}</span>`).join('');
    this.show('result', `<div class="row"><h2>${e.name}　結果</h2><span class="sp"></span><span class="cap">${esc(r.info || '')}</span></div><div class="cols"><div class="opts">${r.vs ? `<p class="vs ${r.vs.w ? 'gw' : r.vs.j ? 'gj' : ''}">${esc(r.vs.t)}</p>` : ''}<ol class="rank">${rows}</ol><p id="rkln" class="rkln" hidden></p><div class="mine">${mine}</div></div><div class="opts"><div id="photoBox"></div>${r.pub ? `<p class="cnt" id="cnt"></p><div class="stp">${STAMPS.map((s, i) => `<button type="button" data-a="stamp" data-v="${i}">${s}</button>`).join('')}</div>` : r.host || r.solo ? `<div class="row"><button type="button" class="btn red" data-a="again">もう一度</button><button type="button" class="btn" data-a="tolobby">${this.app.R.rec ? '記録をえらぶ' : '種目をえらぶ'}</button></div>` : `<p class="cap" style="font-size:15px">ホストがつぎの種目をえらんでいます。</p>`}<div class="row"><button type="button" class="back" data-a="leave">${r.solo ? 'タイトルへ' : r.pub ? '対戦をやめる' : '部屋を出る'}</button></div></div></div>`, 'result solid');
  }
  photo(cv, cap) { const b = $('#photoBox'); if (!b) return; b.innerHTML = ''; cv.className = 'photo'; b.append(cv); const c = document.createElement('p'); c.className = 'cap'; c.textContent = cap; b.append(c); }
  help() {
    this.show('help', `<div class="in"><button type="button" class="back" data-a="title">もどる</button><h2>あそびかた</h2><h3>基本：左右の足あとをタップ</h3><p>画面の左半分が左足（青）、右半分が右足（オレンジ）です。トラックの上を足あとが近づいてきます。<strong>足あとが手前の白い線に重なった瞬間</strong>に、同じ側をタップするとスピードが出ます。同じときに、ボタンの外側から迫ってくる<strong>黄色い輪も、ボタンにぴったり重なります</strong>。見やすいほうに合わせてください。黄色い帯が線に来たら、まん中のボタンを押します。ただの連打は力んで遅くなります。ぴったりが続くと「ゾーン」に入ります。</p><h3>スタート</h3><p>「位置について」で両手を画面に置いたまま待ち、ピストルが鳴ったら離します。鳴る前に離すとフライングです。</p><ul><li><strong>100m走</strong>：ゴールの直前に両手タップで胸を突き出します。</li><li><strong>110mハードル</strong>：着地から左・右・左と踏んで、4拍目にジャンプ。</li><li><strong>走り幅跳び</strong>：板の手前でジャンプを押し、緑の角度で離します。着地で両手タップ。</li><li><strong>三段跳び</strong>：板の手前で「ホップ」。そのあとは足が着く瞬間に「ステップ」「ジャンプ」「着地」と押します。</li><li><strong>走り高跳び</strong>：助走は自動です。ふみきりの瞬間に、<strong>スマホを上へ軽くふります</strong>。はじめに「許可」をえらんでください。ボタンでも跳べます。しっかり持って、まわりに気をつけてください。</li><li><strong>棒高跳び</strong>：助走は左右タップ。「突っこむ」「引き上げる」「こえる」の3回で押します。</li><li><strong>砲丸投げ</strong>：右・左と踏んで、「押し出す」を長おしし、緑の角度で離します。</li><li><strong>ハンマー投げ</strong>：1回転ごとに、黄色い輪が重なる瞬間に押します。4回まわったら「はなす」。</li><li><strong>やり投げ</strong>：「投げる」を押して構え、緑の角度で離します。飛んでいる間は長おしで先を上げられます。</li><li><strong>400m競歩</strong>：指が足になります。画面に置いている間、その足が地面に着いています。反対の指を置いてから、はなします。両方の指がはなれると「ロス・オブ・コンタクト」、輪が満ちる前にはなすと「ベント・ニー」の反則です。審判が見ている区間でくり返すと注意、赤カード。3枚で失格です。</li><li><strong>800m走</strong>：右の指を上下にすべらせてペース、左の指を左右にすべらせて位置取り。前の選手の真後ろは風よけになって体力が減りにくく、外を回ると長く走ることになります。体がぶつかったら、相手の側へ押し返して踏んばります。最後の直線は左右タップの勝負です。</li><li><strong>1000m障害</strong>：800m走と同じ操作に、まん中のボタンのジャンプが加わります。黄色い帯が線に来たら跳びます。10台のうち2回は水濠です。</li><li><strong>リレー</strong>：仲間が黄色い印に来たらダッシュ。追いついたら両手タップでバトンを渡します。</li></ul><h3>パソコン</h3><p>左足：← または F／右足：→ または J／ジャンプ：スペース<br>800m走・1000m障害：←→で位置取り、↑↓でペース</p><h3>高さの上がりかた（走り高跳び・棒高跳び）</h3><p>こえると自動で高くなります。余裕があったときほど大きく上がります。3回続けて失敗したら終わりです。</p><h3>スマホをふると「取り消す」と出るとき</h3><p>iPhoneの設定アプリで「アクセシビリティ → タッチ → シェイクで取り消し」を切ると出なくなります。</p><h3>だれかと対戦</h3><p>オンラインにいる人と自動でつながり、種目もおまかせで続けて走れます。相手には自動でつく名前だけが見え、文字のやりとりはスタンプだけです。端末どうしを直接つなぐしくみなので、通信のためにIPアドレスが相手の端末に伝わります。</p><h3>つなぎかた</h3><p>1人が「部屋をつくる」を押し、出てきた4けたの番号かQRコードを相手に伝えます。離れた場所でも遊べます。</p><p>公共のWi-Fiなどで使えるかは、<a href="check.html" style="color:var(--sky)">通信チェック</a>で確かめられます。</p><h3>音が聞こえないとき</h3><p>音量を上げて、画面を1回タップしてください。ほかのアプリからもどったあとも、1回タップすると音がもどります。「設定」の<strong>音をためす</strong>で、実況と走る音をたしかめられます。</p><h3>使っている素材</h3><p>実況の声：VOICEVOX Nemo<br>選手の3Dモデル：MakeHuman の素材を加工</p></div>`, 'doc solid');
  }
  settings() {
    const o = this.app.opt, c = (k, a) => `<div class="chips">${a.map(([v, n]) => `<button type="button" class="chip" data-a="opt" data-v="${k}:${v}" aria-pressed="${String(o[k]) === String(v)}">${n}</button>`).join('')}</div>`;
    this.show('settings', `<div class="in"><button type="button" class="back" data-a="title">もどる</button><h2>設定</h2><div class="set"><h3>操作のしやすさ（自分だけに効きます）</h3>${c('easy', [[false, 'ふつう'], [true, 'らくらく']])}<p class="cap">らくらく：左右を気にせず、好きなリズムのタップで走れます。</p></div><div class="set"><h3>画面のゆれ（酔いやすい人は「なし」）</h3>${c('shake', [[1, 'つよい'], [.45, 'よわい'], [0, 'なし']])}</div><div class="set"><h3>結果の前の中継（リプレイや順位表）</h3>${c('show', [['full', 'じっくり'], ['short', 'リプレイだけ']])}</div><div class="set"><h3>画質</h3>${c('quality', [['auto', '自動'], ['high', '高い'], ['low', '軽い']])}</div><div class="set"><h3>みんなのランキングに自分の記録を</h3>${c('rank', [[true, 'のせる'], [false, 'のせない']])}<p class="cap">のせると、ニックネームと記録が、遊んでいる全員に見えます。</p></div><div class="set"><h3>ゲームの音</h3>${c('sound', [[true, 'あり'], [false, 'なし']])}</div>${this.app.opt.sound === false ? '' : `<div class="set"><h3>音が出るかたしかめる</h3><div class="chips"><button type="button" class="chip" data-a="sndtest">音をためす</button></div><p class="cap" id="snd" aria-live="polite">実況の声と、走る音が出ます。</p></div><div class="set"><h3>実況の声</h3>${c('voice', [[true, 'あり'], [false, 'なし']])}<p class="cap">声：VOICEVOX Nemo</p></div><div class="set"><h3>メニューの音楽</h3>${c('bgm', [[true, 'あり'], [false, 'なし']])}</div>`}</div>`, 'doc solid');
  }
  // ── 競技中 ──
  hud(on, o = {}) { this.geo = null; this.notes(null); $('#hud').hidden = !on; $('#hud').className = o.cls || ''; this.form(null); this.cards(null); this.eye(null); this.motion(null); this._e = this._st = null; this.pack(false); $('#news').textContent = ''; if (!on) { $('#stamps').hidden = true; return; } $('#stampBtn').hidden = !!o.solo; $('#jump').hidden = !o.jump; if (o.jump) $('#jump b').textContent = o.jump; $('#gauge').hidden = true; $('#speed').hidden = false; $('#lanebar').hidden = !!o.nobar; this._b = this._h = this._m = this._j = null; this.pads(true); this.msg(''); $('#judge').className = ''; $('#hint').textContent = o.hint || ''; this.wind(o.wind); $('#board').innerHTML = ''; this.bar(null); this.clock(0); }
  clean() { this.pads(false); this.pack(false); this.form(null); this.cards(null); this.eye(null); this.jump(null); $('#speed').hidden = true; this.board([]); $('#lanebar').hidden = true; }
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
  gauge(o) { const g = $('#gauge'); g.hidden = !o; if (!o) return; const [z, n, b] = g.children; if (o.zone) { z.style.left = o.zone[0] * 100 + '%'; z.style.width = (o.zone[1] - o.zone[0]) * 100 + '%'; } n.style.left = o.v * 100 + '%'; b.textContent = o.t || ''; }
  speed(v, p) { const s = v.toFixed(1); if (s !== this._s) $('#speed b').textContent = this._s = s; $('#speed i').style.width = Math.round(p * 100) + '%'; }
  bar(rs, len, s0 = 0) { const b = $('#lanebar'); if (!rs) { b.innerHTML = '<div class="fin"></div>'; this.bs = null; return; } if (!this.bs) { this.bs = rs.map(r => { const s = document.createElement('span'); s.style.background = COLORS[r.info.col % COLORS.length].c[0]; if (r.me) s.className = 'me'; b.append(s); return s; }); } rs.forEach((r, i) => { this.bs[i].style.left = Math.min(100, Math.max(0, (r.S.d - s0) / (len - s0) * 100)) + '%'; }); }
  board(rows) { const h = rows.map(r => `<li class="${r.me ? 'me' : ''}"><b>${r.n}</b>${dot(r.col)}<span>${esc(r.name)}</span>${r.v ? `<em>${r.v}</em>` : ''}</li>`).join(''); if (h === this._b) return; $('#board').innerHTML = this._b = h; const c = $('#hud').classList; c.toggle('bd', rows.length > 0); c.toggle('b5', rows.length > 4); }
}
