// rng.js  種番号つき乱数（全員の端末で同じ結果にするため）
export function rng(seed) { let a = (seed >>> 0) + 0x9E3779B9 | 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
