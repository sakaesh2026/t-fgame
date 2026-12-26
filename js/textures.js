// textures.js  プログラムでつくる下地テクスチャ（画像ファイル不要）
import * as THREE from '../vendor/three.min.js';
import { rng } from "./rng.js"; export { rng };
function blurWrap(src, n, r) { // 箱ぼかし（端はつながる）
  const t = new Float32Array(n * n), o = new Float32Array(n * n), w = 2 * r + 1;
  for (let y = 0; y < n; y++) { let s = 0; for (let k = -r; k <= r; k++) s += src[y * n + ((k + n) % n)]; for (let x = 0; x < n; x++) { t[y * n + x] = s / w; s += src[y * n + ((x + r + 1) % n)] - src[y * n + ((x - r + n) % n)]; } }
  for (let x = 0; x < n; x++) { let s = 0; for (let k = -r; k <= r; k++) s += t[((k + n) % n) * n + x]; for (let y = 0; y < n; y++) { o[y * n + x] = s / w; s += t[((y + r + 1) % n) * n + x] - t[((y - r + n) % n) * n + x]; } }
  return o;
}
function norm(a, amp = .28) { let m = 0, v = 0; for (const x of a) m += x; m /= a.length; for (const x of a) v += (x - m) ** 2; const s = Math.sqrt(v / a.length) || 1; return a.map(x => .5 + (x - m) / s * amp * .5); }
/** R:ゴム粒 G:中くらいのムラ B:芝の葉 A:大きなムラ */
export function groundNoise(n = 512) {
  const r = rng(7), w = () => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; };
  const fine = norm(blurWrap(w(), n, 1), .5), f2 = w(); const mid = norm(blurWrap(blurWrap(w(), n, 5), n, 5), .5), big = norm(blurWrap(blurWrap(w(), n, 24), n, 24), .5);
  const gr = new Float32Array(n * n); // 芝：短い線を多数
  for (let i = 0; i < 26000; i++) { let x = r() * n, y = r() * n; const a = r() * 6.283, l = 5 + r() * 9, v = r(); for (let k = 0; k < l; k++) { gr[((y | 0) % n + n) % n * n + ((x | 0) % n + n) % n] = Math.max(gr[((y | 0) % n + n) % n * n + ((x | 0) % n + n) % n] * .6, v * (k / l * .7 + .3)); x += Math.cos(a) * .9; y += Math.sin(a) * .9; } }
  const g2 = norm(blurWrap(gr, n, 1), .6), d = new Uint8Array(n * n * 4);
  for (let i = 0; i < n * n; i++) { d[i * 4] = Math.max(0, Math.min(255, (fine[i] * .72 + f2[i] * .28) * 255)); d[i * 4 + 1] = Math.max(0, Math.min(255, mid[i] * 255)); d[i * 4 + 2] = Math.max(0, Math.min(255, (g2[i] * .7 + gr[i] * .3) * 255)); d[i * 4 + 3] = Math.max(0, Math.min(255, big[i] * 255)); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export function canvasTex(w, h, draw, srgb = true) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); draw(g, w, h); const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData = { g, c }; return t; }
export const FONT = '"Hiragino Sans","Hiragino Kaku Gothic ProN","Yu Gothic UI","Noto Sans JP","Noto Sans CJK JP",Meiryo,sans-serif';
/** やわらかい光の点 */
export const glowTex = () => canvasTex(128, 128, (g, w) => { const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.12, 'rgba(255,255,255,.75)'); r.addColorStop(.35, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, w); });
