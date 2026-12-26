// ─────────────────────────────────────────────────────────────
//  cast.js  選べる選手（性別・髪型・体つき）
// ─────────────────────────────────────────────────────────────
/** n=画面の名前　g=性別　h=身長(m)　tail=後ろ髪がゆれる */
export const CAST = {
  m1: { n: 'ショート', g: 'm', h: 1.77 }, m4: { n: 'マッシュ', g: 'm', h: 1.71 }, m3: { n: '長身', g: 'm', h: 1.90 }, m2: { n: 'ベリーショート', g: 'm', h: 1.83 }, m5: { n: 'アフロ', g: 'm', h: 1.80 }, m6: { n: 'パワー', g: 'm', h: 1.92 },
  f1: { n: 'ポニーテール', g: 'f', h: 1.66, tail: 1 }, f3: { n: 'ボブ', g: 'f', h: 1.60 }, f4: { n: '三つ編み', g: 'f', h: 1.77, tail: .5 }, f2: { n: 'まとめ髪', g: 'f', h: 1.70, tail: 1 }, f5: { n: 'アフロ', g: 'f', h: 1.72 }, f6: { n: 'パワー', g: 'f', h: 1.80 },
};
export const TYPES = Object.keys(CAST);
export const isType = t => Object.hasOwn(CAST, t);
export const okType = (t, d = 'm1') => isType(t) ? t : d;
/** 顔の画像（assets/athletes/faces.webp）の中の位置：男子6人・女子6人の順 */
export const faceAt = t => { const i = Math.max(0, TYPES.indexOf(t)); return [i % 6, i / 6 | 0]; };
