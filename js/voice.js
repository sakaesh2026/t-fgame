// ─────────────────────────────────────────────────────────────
//  voice.js  実況の組み立て。assets/voice.bin（VOICEVOX Nemo）の見出しの並びを返す
//  人の名前は前もって録っておけないので、「あなた」「◯レーン」と読む
// ─────────────────────────────────────────────────────────────
export const CPU_NAMES = ['ハヤテ', 'ソラ', 'レン', 'アオイ', 'ケニー', 'ナオミ', 'マルコ', 'サクラ', 'カイ', 'リオ', 'ミナト', 'エマ', 'ジン', 'ルナ', 'タケル', 'ノア'];
export const TEAMS = ['チーム風神', 'チーム雷神', 'チーム隼', 'チーム銀河'];
const frac = d => d < 20 || d % 10 === 0 ? ['d' + String(d).padStart(2, '0')] : ['t' + (d / 10 | 0), 'e' + d % 10];
/** 9.58 →「9秒 58」／105.74 →「1分 45秒 74」 */
export function timeVoice(v, dec = true) {
  let c = Math.round(v * 100); const m = Math.min(4, c / 6000 | 0); c -= m * 6000; const s = c / 100 | 0, K = m ? ['M' + m] : [];
  if (s) K.push(...(s < 10 ? [s === 9 && !m ? 's9x' : 's' + s] : s < 20 || s % 10 === 0 ? ['s' + s] : ['t' + (s / 10 | 0), 's' + s % 10])); return dec ? K.concat(frac(c % 100)) : K;
}
/** 8.95 →「8メートル 95」 */
export function metreVoice(v) {
  const c = Math.round(v * 100); let m = c / 100 | 0; const K = []; if (m > 100 && m < 200) { K.push('mh'); m -= 100; }
  if (m === 100) K.push('m100'); else if (m) K.push(...(m < 10 ? [(K.length ? 'm' : 'mx') + m] : m < 20 || m % 10 === 0 ? ['m' + m] : ['t' + (m / 10 | 0), 'm' + m % 10])); return K.concat(frac(c % 100));
}
/** 選手の呼び方。me：自分の id */
export function nameVoice(e, me) { if (e.id === me) return 'you'; if (e.id === 'rw' || e.id === 'rj') return e.id; const i = e.cpu ? CPU_NAMES.indexOf(e.name) : -1; return i >= 0 ? 'n' + i : 'l' + e.lane; }
/** 場内放送とスターターの声（スタジアムに少しひびかせる） */
export const PA = new Set(['f100', 'f110', 'f800', 'fwalk', 'frelay', 'flj', 'fjav', 'fsp', 'fht', 'ftj', 'fhj', 'fpv', 'fsc', 'judge', 'red1', 'red2', 'dq', 'foul', 'false', 'a1', 'a2', 'a3', 'marks', 'set']);
/** つぎの言葉までの間（秒）。十の位はすぐ一の位へつなぐ */
export const gapAfter = k => /^(t\d|mh)$/.test(k) ? -.010 : /^(s\d|m\d|mx|M\d)/.test(k) ? .05 : /^(mid|lead)$/.test(k) ? .03 : .11;
