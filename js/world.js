// ─────────────────────────────────────────────────────────────
//  world.js  競技場（トラック・芝・スタンド・観客・照明・大型ビジョン）
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
import { HALF, KERB, LANE, LANES, laneX, lapLen, at, FINISH_Z } from './track.js';
import { groundNoise, canvasTex, glowTex, FONT, rng } from './textures.js';

const C = c => new THREE.Color(c);
/** 競技場（name=画面の表示、full=看板の文字、tod=時間帯） */
const DAY = { tod: 'day', sun: [.52, .72, -.46], sunC: '#fff1da', sunI: 4.2, hemi: ['#c8e0ff', '#a08a72', 1.25], sky: ['#1c62c4', '#6fb1ee', '#d9ecfa'], fog: '#cfe2f1', fogD: .0015, expo: 1.36, cloud: .55, stars: 0, crowdL: 1.62, crowdT: '#fff6ea', led: 1.5, lamp: .6, env: .55, flare: 1, stand: '#ffffff' };
const DUSK = { tod: 'dusk', sun: [.62, .30, .72], sunC: '#ffb070', sunI: 3.5, hemi: ['#b9b4e6', '#8f6a5c', 1.25], sky: ['#2a3f86', '#d98a78', '#ffc98a'], fog: '#f0b48c', fogD: .0021, expo: 1.22, cloud: .75, stars: 0, crowdL: 1.1, crowdT: '#ffd9b8', led: 2.0, lamp: 3.5, env: .5, flare: 1.25, stand: '#d8b8a4' };
const NIGHT = { tod: 'night', sun: [-.42, .80, -.42], sunC: '#eaf2ff', sunI: 3.0, hemi: ['#8fa6d8', '#3a4a66', .85], sky: ['#03060f', '#0a1430', '#1b2b52'], fog: '#16233f', fogD: .0019, expo: 1.05, cloud: 0, stars: 1, crowdL: .95, crowdT: '#dfe8ff', led: 2.6, lamp: 9, env: .35, flare: 0, stand: '#8a96ad' };
export const THEMES = {
  tokyo:  { ...DAY, name: '国立競技場（昼）', full: '国立競技場', city: '東京', track: '#a9432d', apron: '#90392b', grass: ['#3f7a2a', '#4f8c34'], roof: '#d6b88f', seats: 1 },
  tokyon: { ...NIGHT, name: '国立競技場（夜）', full: '国立競技場', city: '東京', track: '#a8412c', apron: '#7c3022', grass: ['#2c6b2c', '#38803a'], roof: '#a08058', seats: 1, sunC: '#fff3e2' },
  nagai:  { ...DUSK, name: '長居陸上競技場', full: '長居陸上競技場', city: '大阪', track: '#a8503c', apron: '#86453a', grass: ['#3c6a28', '#4a7a30'], roof: '#c9b3a8' },
  berlin: { ...NIGHT, name: 'ベルリン五輪スタジアム', full: 'OLYMPIASTADION BERLIN', city: 'ベルリン', track: '#1f5fae', apron: '#173f78', grass: ['#2c6b2c', '#38803a'], roof: '#5d6a80' },
  eugene: { ...DUSK, name: 'ヘイワード・フィールド', full: 'HAYWARD FIELD', city: 'ユージン', track: '#9c3f2a', apron: '#6f3426', grass: ['#3f7430', '#4e883a'], roof: '#d9b98c', sun: [-.66, .36, .60], sunC: '#ffc489', stand: '#c9c79a' },
  paris:  { ...DAY, name: 'スタッド・ド・フランス', full: 'STADE DE FRANCE', city: 'パリ', track: '#7d5fc0', apron: '#5b3f9c', grass: ['#43803a', '#539446'], roof: '#e9edf0', sky: ['#3d7fd0', '#8fc0ee', '#e6f0f8'], cloud: .8, sun: [-.50, .66, -.50] },
};
export const themeKey = k => k in THEMES ? k : 'tokyo';

// ── 楕円のリングをつくる共通関数 ───────────────────────
function stations(nCurve = 40, nStr = 8) {
  const S = [];
  for (let i = 0; i < nStr; i++) S.push({ cx: 0, cz: -HALF + 2 * HALF * i / nStr, dx: -1, dz: 0 });
  for (let i = 0; i < nCurve; i++) { const a = Math.PI * i / nCurve; S.push({ cx: 0, cz: HALF, dx: -Math.cos(a), dz: Math.sin(a), a }); }
  for (let i = 0; i < nStr; i++) S.push({ cx: 0, cz: HALF - 2 * HALF * i / nStr, dx: 1, dz: 0 });
  for (let i = 0; i < nCurve; i++) { const a = Math.PI * i / nCurve; S.push({ cx: 0, cz: -HALF, dx: Math.cos(a), dz: -Math.sin(a), a }); }
  S.push({ ...S[0] }); return S;
}
function arcLen(S, R) { const o = [0]; for (let i = 1; i < S.length; i++) { const p = S[i - 1], q = S[i]; o.push(o[i - 1] + Math.hypot(q.cx + q.dx * R - p.cx - p.dx * R, q.cz + q.dz * R - p.cz - p.dz * R)); } return o; }
/** profile: [[R,y,u明るさ?],...] を軌道に沿って押し出す */
function sweep(profile, S, { uvR, shade } = {}) {
  const pos = [], uv = [], col = [], idx = [], n = profile.length, L = arcLen(S, uvR || profile[0][0]); let v = 0; const vs = [0];
  for (let k = 1; k < n; k++) { v += Math.hypot(profile[k][0] - profile[k - 1][0], profile[k][1] - profile[k - 1][1]); vs.push(v); }
  // 面ごとに法線を分けるため、断面の辺ごとに頂点を持つ
  for (let k = 0; k < n - 1; k++) for (let e = 0; e < 2; e++) { const p = profile[k + e], sh = shade ? shade(p, k) : 1; for (let i = 0; i < S.length; i++) { const s = S[i]; pos.push(s.cx + s.dx * p[0], p[1], s.cz + s.dz * p[0]); uv.push(L[i], vs[k + e]); col.push(sh, sh, sh); } }
  const m = S.length; for (let k = 0; k < n - 1; k++) { const a = k * 2 * m, b = a + m; for (let i = 0; i < m - 1; i++) idx.push(a + i, a + i + 1, b + i, b + i, a + i + 1, b + i + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

const GLSL_LINE = /* glsl */`
float boxLine(float x,float w,float f){ f=max(f,1e-4); return clamp((min(x+f,w)-max(x-f,-w))/(2.*f),0.,1.); }
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }`;

export class World {
  constructor(renderer, quality) {
    this.renderer = renderer; this.q = quality; this.scene = new THREE.Scene(); this.uT = { value: 0 }; this.excite = { value: .25 }; this.focus = { value: new THREE.Vector3(0, 0, 0) }; this.wave = { value: -999 }; this.flash = { value: 0 };
    this.noise = groundNoise(512); this.S = stations(); this.themeKey = '';
    this.ground(); this.stands(); this.crowd(); this.ledBoards(); this.sky(); this.props(); this.lights();
  }
  // ── 地面：線はシェーダーで描くので、どの距離でもくっきり ──
  ground() {
    const m = this.groundMat = new THREE.MeshStandardMaterial({ roughness: .86, metalness: 0 }); const u = this.gu = { tN: { value: this.noise }, cT: { value: C('#a8412c') }, cA: { value: C('#8d3a2a') }, cG1: { value: C('#3f7a2a') }, cG2: { value: C('#4f8c34') }, uGrassAll: { value: 0 } };
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;').replace('#include <project_vertex>', '#include <project_vertex>\nvWp=(modelMatrix*vec4(transformed,1.)).xyz;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vWp; uniform sampler2D tN; uniform vec3 cT,cA,cG1,cG2; float gGran=0.; float gGrass=0.;${GLSL_LINE}`)
        .replace('#include <map_fragment>', /* glsl */`
{ vec2 p=vWp.xz; float az=abs(p.y)-${HALF.toFixed(3)}; float d=(az>0.?length(vec2(p.x,az)):abs(p.x))-${KERB.toFixed(2)};
  float ds=-p.x-${KERB.toFixed(2)}; float W=${(LANE * LANES).toFixed(3)};
  bool chute=(p.y<-${HALF.toFixed(3)} && p.y>-${(HALF + 30).toFixed(1)} && ds>-0.05 && ds<W+.05);
  bool runout=(p.y>${HALF.toFixed(3)} && p.y<${(HALF + 22).toFixed(1)} && ds>-0.05 && ds<W+.05);
  vec4 n1=texture2D(tN,p*1.9), n2=texture2D(tN,p*.31), n3=texture2D(tN,p*.021), n4=texture2D(tN,p*.0053+.3);
  float dist=length(vWp-cameraPosition); float nearK=1.-smoothstep(4.,26.,dist);
  float fd=fwidth(d)*.75, fs=fwidth(ds)*.75;
  // 芝
  float field=step(abs(p.y),52.5)*step(d,-1.6);
  float st=smoothstep(-.08,.08,sin(p.y*3.14159/5.25)); vec3 g=mix(cG1,cG2,st*.75+.25*n3.a); g*=.80+.36*n2.b+.30*(n1.b-.5)*nearK+.22*(n3.g-.5);
  g=mix(g,vec3(.34,.36,.16),smoothstep(.62,.95,n4.a)*.10);
  // 走路
  float gran=(n1.r-.5); float wear=smoothstep(.45,.9,n2.a)*.10; vec3 t=cT*(1.+gran*(.62*nearK+.12)+(n2.g-.5)*.16+(n3.g-.5)*.14-wear);
  t+=cT*step(.80,n1.r)*.55*nearK;
  vec3 a=cA*(1.+gran*(.5*nearK+.1)+(n2.g-.5)*.2+(n3.g-.5)*.16);
  bool on=(d>-.02&&d<W+.02);
  vec3 c=field>.5?g:a; float ln=0.; if(on||chute||runout){ c=t; }
  if(d>-.6&&d<W+.6){ float k=clamp(floor(d/${LANE}+.5),0.,${LANES}.); ln=max(ln,boxLine(d-k*${LANE},.025,fd)); }
  if(chute||runout){ float k=clamp(floor(ds/${LANE}+.5),0.,${LANES}.); ln=max(ln,boxLine(ds-k*${LANE},.025,fs)); }
  // サッカーラインのような白線は入れず、芝のふちだけ締める
  gGrass=field; gGran=gran*nearK*(1.-ln*.6);
  c=mix(c,vec3(.86,.87,.86)*(1.+gran*.18*nearK),ln*.94);
  float edge=smoothstep(0.,.5,abs(d+.25)); c*=mix(.72,1.,edge);
  diffuseColor.rgb=c; }`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(.78-gGran*.5,.96,gGrass);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ vec3 q=dFdx(vWp),r=dFdy(vWp); float hx=dFdx(gGran),hy=dFdy(gGran); float dd=length(vWp-cameraPosition); float k=.0016*(1.-smoothstep(1.5,9.,dd)); vec3 vn=normalize(normal); vec3 sx=dFdx(-vViewPosition), sy=dFdy(-vViewPosition); vec3 R1=cross(sy,vn),R2=cross(vn,sx); float det=dot(sx,R1); vec3 gr=sign(det)*(hx*R1+hy*R2); normal=normalize(abs(det)*vn-gr*k); }`);
    };
    const g = new THREE.PlaneGeometry(260, 330, 1, 1); g.rotateX(-Math.PI / 2); const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.matrixAutoUpdate = false; this.scene.add(me); this.groundMesh = me;
    // 縁石
    const kb = sweep([[KERB - .02, 0], [KERB - .02, .05], [KERB - .07, .05], [KERB - .07, 0]], stations(64, 1)); this.kerbMat = new THREE.MeshStandardMaterial({ color: '#e8eaec', roughness: .5, side: THREE.DoubleSide }); this.scene.add(new THREE.Mesh(kb, this.kerbMat));
    this.paint();
  }
  // ── 路面の白線・番号・目印 ──
  paint() {
    const pos = [], col = [], idx = []; const quad = (a, b, c, d, k) => { const i = pos.length / 3; for (const p of [a, b, c, d]) { pos.push(p[0], .006, p[1]); col.push(k.r, k.g, k.b); } idx.push(i, i + 1, i + 2, i + 2, i + 1, i + 3); };
    const W = C('#e6e8e8'), xi = -KERB, xo = -(KERB + LANE * LANES);
    const cross = (z, w = .05, k = W, a = xi, b = xo) => quad([a, z], [a, z + w], [b, z], [b, z + w], k);
    cross(FINISH_Z); cross(FINISH_Z - 100 - .05); cross(FINISH_Z - 110 - .05);
    for (let l = 1; l <= LANES; l++) { // フィニッシュ手前の小さな目印・ハードル位置
      const x = laneX(l); for (let k = 0; k < 10; k++) { const z = FINISH_Z - 110 + 13.72 + 9.14 * k; quad([x + .57, z], [x + .57, z + .1], [x + .47, z], [x + .47, z + .1], C('#4a8ff0')); quad([x - .47, z], [x - .47, z + .1], [x - .57, z], [x - .57, z + .1], C('#4a8ff0')); }
    }
    // リレー：スタートとテークオーバーゾーン（100mごと 20m手前〜10m先）
    const lp = (l, p, w, k, a0 = -.61, a1 = .61) => { const A = at(l, lapLen(l) - 400 + p), B = at(l, lapLen(l) - 400 + p + w), f = (o, e) => [o.x - Math.cos(o.yaw) * e, o.z + Math.sin(o.yaw) * e]; quad(f(A, a0), f(B, a0), f(A, a1), f(B, a1), k); };
    const zc = C('#f2c230');
    for (let l = 1; l <= LANES; l++) { lp(l, -.05, .05, W); for (const h of [100, 200, 300]) { lp(l, h, .05, W); for (const [p, s] of [[h - 20, 1], [h + 10, -1]]) { lp(l, p, .05 * s, zc); lp(l, p, .8 * s, zc, .53, .61); lp(l, p, .8 * s, zc, -.61, -.53); } } }
    for (let i = 0; i < idx.length; i += 3) { const [a, b, c] = [idx[i] * 3, idx[i + 1] * 3, idx[i + 2] * 3]; if ((pos[b + 2] - pos[a + 2]) * (pos[c] - pos[a]) - (pos[b] - pos[a]) * (pos[c + 2] - pos[a + 2]) < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; } } // 表を上に向ける
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = this.paintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .8, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); const me = new THREE.Mesh(g, m); me.receiveShadow = true; this.scene.add(me);
    // レーン番号
    const tex = canvasTex(1024, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#fff'; g.font = '900 118px "Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; for (let i = 0; i < 8; i++) g.fillText(i + 1, 64 + i * 128, h / 2 + 6); });
    const np = [], nu = [], ni = []; const num = (l, o, sc = 1) => { const i = np.length / 3, hw = .38 * sc, hh = .62 * sc, cy = Math.cos(o.yaw), sy = Math.sin(o.yaw); for (const [a, b, u, v] of [[-1, -1, 1, 0], [1, -1, 0, 0], [-1, 1, 1, 1], [1, 1, 0, 1]]) { const ex = a * hw, ez = b * hh; np.push(o.x + ex * cy + ez * sy, .007, o.z - ex * sy + ez * cy); nu.push((l - 1 + u) / 8, v); } ni.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); };
    for (let l = 1; l <= LANES; l++) { num(l, { x: laneX(l), z: FINISH_Z - 100 + 1.3, yaw: 0 }); num(l, { x: laneX(l), z: FINISH_Z - 110 + 1.3, yaw: 0 }); num(l, { x: laneX(l), z: FINISH_Z + 1.4, yaw: Math.PI }, 1); num(l, at(l, lapLen(l) - 400 + 1.4)); }
    const ng = new THREE.BufferGeometry(); ng.setAttribute('position', new THREE.Float32BufferAttribute(np, 3)); ng.setAttribute('uv', new THREE.Float32BufferAttribute(nu, 2)); ng.setIndex(ni); ng.computeVertexNormals();
    this.scene.add(new THREE.Mesh(ng, this.numMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: .8, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, depthWrite: false })));
  }
  // ── スタンド ──
  stands() {
    const S = this.S, Sc = this.scene; this.t1 = { R0: 53.2, y0: 1.7, rows: 26, dr: .84, dy: .39 }; this.t2 = { R0: 78.5, y0: 18.2, rows: 22, dr: .84, dy: .56 };
    const tier = t => { const p = []; for (let i = 0; i < t.rows; i++) { p.push([t.R0 + i * t.dr, t.y0 + i * t.dy]); p.push([t.R0 + (i + 1) * t.dr, t.y0 + i * t.dy]); } return p; };
    const stepTex = canvasTex(256, 256, (g) => { g.fillStyle = '#848b93'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 900; i++) { const r = 3 + Math.random() * 16, x = Math.random() * 256, y = Math.random() * 256; g.fillStyle = `rgba(${Math.random() < .5 ? '0,0,0' : '255,255,255'},.018)`; for (const dx of [0, -256, 256]) for (const dy of [0, -256, 256]) { g.beginPath(); g.arc(x + dx, y + dy, r, 0, 7); g.fill(); } } g.fillStyle = 'rgba(0,0,0,.16)'; g.fillRect(0, 0, 2, 256); }); stepTex.wrapS = stepTex.wrapT = THREE.RepeatWrapping; stepTex.repeat.set(1 / 4, 1 / 4);
    // 国立競技場の座席：木もれ日のような5色のモザイク
    const seatTex = canvasTex(256, 256, (g) => { const P = ['#eeece2', '#c3cf83', '#a3a69c', '#54704a', '#7d5d45']; for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { g.fillStyle = P[Math.random() * 5 | 0]; g.fillRect(x * 16, y * 16, 16, 16); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(x * 16, y * 16, 2, 16); } }); seatTex.wrapS = seatTex.wrapT = THREE.RepeatWrapping; seatTex.repeat.set(1 / 8, 1 / 8); this.seatTex = [stepTex, seatTex];
    this.standMat = new THREE.MeshLambertMaterial({ map: stepTex, vertexColors: true, side: THREE.DoubleSide });
    const e1 = this.t1.R0 + this.t1.rows * this.t1.dr, y1 = this.t1.y0 + this.t1.rows * this.t1.dy, e2 = this.t2.R0 + this.t2.rows * this.t2.dr, y2 = this.t2.y0 + this.t2.rows * this.t2.dy;
    const g1 = sweep([[52, 0], [52, 1.1], [52.12, 1.1], ...tier(this.t1)], S, { uvR: 60, shade: (p) => .92 - Math.max(0, p[1] - 6) * .04 });
    const g2 = sweep([[e1, y1], [e1, y1 + 3.4], [77.4, y1 + 4.0], [77.4, 17.2], [77.5, 17.2], ...tier(this.t2)], S, { uvR: 80, shade: (p, k) => k < 1 ? .20 : k < 3 ? .5 : .82 - Math.max(0, p[1] - 22) * .025 });
    const g3 = sweep([[e2, y2], [e2, 40]], S, { uvR: 90, shade: () => .42 });
    for (const g of [g1, g2, g3]) { const m = new THREE.Mesh(g, this.standMat); Sc.add(m); }
    // 屋根
    const roofTex = canvasTex(128, 128, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128); g.fillStyle = 'rgba(0,0,0,.28)'; g.fillRect(0, 0, 5, 128); g.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < 4; i++) g.fillRect(0, i * 32, 128, 3); }); roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping; roofTex.repeat.set(1 / 7, 1 / 9);
    this.roofMat = new THREE.MeshLambertMaterial({ map: roofTex, vertexColors: true, side: THREE.DoubleSide, emissive: '#ffffff', emissiveIntensity: .12 });
    Sc.add(new THREE.Mesh(sweep([[e2 + 4, 41], [67, 37.6], [66.4, 38.2], [66.4, 39.6], [e2 + 4, 43.5]], S, { uvR: 80, shade: (p, k) => k === 0 ? .62 + (p[0] < 70 ? .25 : 0) : 1 }), this.roofMat));
    // 屋根の先端の照明列
    this.lampMat = new THREE.MeshBasicMaterial({ color: '#fff', side: THREE.DoubleSide });
    const lampTex = canvasTex(128, 32, (g) => { g.fillStyle = '#000'; g.fillRect(0, 0, 128, 32); g.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { g.beginPath(); g.roundRect(6 + i * 32, 5, 20, 22, 4); g.fill(); } }); lampTex.wrapS = THREE.RepeatWrapping; lampTex.repeat.set(1 / 5, 1 / .62); this.lampMat.map = lampTex;
    Sc.add(new THREE.Mesh(sweep([[67.2, 37.15], [66.6, 37.75]], S, { uvR: 67 }), this.lampMat));
    // 大型ビジョン（両端）
    this.screenMat = new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: true }); const sg = new THREE.PlaneGeometry(35, 12.6);
    const fr = new THREE.MeshLambertMaterial({ color: '#15181d' });
    for (const e of [1, -1]) { const g = new THREE.Group(); const s = new THREE.Mesh(sg, this.screenMat); const f = new THREE.Mesh(new THREE.BoxGeometry(36.4, 14, .8), fr); f.position.z = -.95; g.add(f, s); g.position.set(0, 28.6, e * (HALF + 74)); g.rotation.y = e > 0 ? Math.PI : 0; g.rotation.x = 0; g.children.forEach(o => o.rotation.x = .10); Sc.add(g); }
    // 通路口・記者席の明かり
    const n = 44, im = new THREE.InstancedMesh(new THREE.PlaneGeometry(3.4, 1.7), this.boxLightMat = new THREE.MeshBasicMaterial({ color: '#ffe9c4', side: THREE.DoubleSide }), n), M = new THREE.Matrix4(), L = arcLen(S, e1 - .1), tot = L[L.length - 1];
    for (let i = 0; i < n; i++) { const o = this.onRing(e1 - .12, tot * i / n); M.makeRotationY(Math.atan2(-o.dx, -o.dz)); M.setPosition(o.x, y1 + 1.5, o.z); im.setMatrixAt(i, M); } Sc.add(im);
    // 放送席・手すり
    Sc.add(new THREE.Mesh(sweep([[52.06, 1.1], [52.06, 1.62]], S), new THREE.MeshBasicMaterial({ color: '#aab6c2', transparent: true, opacity: .16, side: THREE.DoubleSide, depthWrite: false })));
  }
  onRing(R, u) { const S = this.S, L = arcLen(S, R); u = ((u % L[L.length - 1]) + L[L.length - 1]) % L[L.length - 1]; let i = 0; while (i < L.length - 2 && L[i + 1] < u) i++; const t = (u - L[i]) / (L[i + 1] - L[i]), a = S[i], b = S[i + 1], x = (a.cx + a.dx * R) * (1 - t) + (b.cx + b.dx * R) * t, z = (a.cz + a.dz * R) * (1 - t) + (b.cz + b.dz * R) * t; return { x, z, dx: a.dx * (1 - t) + b.dx * t, dz: a.dz * (1 - t) + b.dz * t }; }
  // ── 観客：1列=1本の帯。1人ずつ別の動きをシェーダーでつける ──
  crowd() {
    const pos = [], uv = [], row = [], idx = [], S = this.S, H = 2.1; const tiers = [this.t1, this.t2]; let rid = 0;
    for (const t of tiers) for (let i = 0; i < t.rows; i++, rid++) {
      const R = t.R0 + (i + .62) * t.dr, y = t.y0 + i * t.dy, L = arcLen(S, R), n = Math.floor(L[L.length - 1] / .56), k = n / L[L.length - 1], b = pos.length / 3;
      for (let j = 0; j < S.length; j++) { const s = S[j]; for (let e = 0; e < 2; e++) { pos.push(s.cx + s.dx * R, y + e * H, s.cz + s.dz * R); uv.push(L[j] * k, e); row.push(rid, t === this.t1 ? 1 - i * .011 : .78 - i * .012); } }
      for (let j = 0; j < S.length - 1; j++) { const a = b + j * 2; idx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('row', new THREE.Float32BufferAttribute(row, 2)); g.setIndex(idx);
    const tl = new THREE.TextureLoader(), ld = (f, srgb) => { const t = tl.load(new URL('../assets/' + f, import.meta.url).href); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    this.cu = { tC: { value: ld('crowd.webp', true) }, tM: { value: ld('crowd_mask.webp') }, uT: this.uT, uEx: this.excite, uFocus: this.focus, uWave: this.wave, uFlash: this.flash, uL: { value: 1 }, uTint: { value: C('#fff') }, uDens: { value: .94 }, fogColor: { value: C('#fff') }, uFog: { value: .002 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.cu, side: THREE.DoubleSide, alphaToCoverage: true, vertexShader: /* glsl */`
attribute vec2 row; varying vec2 vU; varying vec2 vR; varying vec3 vW; void main(){ vU=uv; vR=row; vW=position; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
      fragmentShader: /* glsl */`
uniform sampler2D tC,tM; uniform float uT,uEx,uWave,uFlash,uL,uDens,uFog; uniform vec3 uFocus,uTint,fogColor; varying vec2 vU,vR; varying vec3 vW;
float h1(vec2 p){ p=fract(p*vec2(.1031,.1030)+.17); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13+p.y*3.71); }
void main(){ float cell=floor(vU.x), rid=floor(vR.x+.5); vec2 id=vec2(cell,rid*17.+3.); float a=h1(id),b=h1(id+71.3),c=h1(id+151.7),e=h1(id+213.1);
  float ais=mod(cell,26.); if(a>uDens||ais<2.) discard;
  vec2 f=vec2(fract(vU.x),vU.y); vec2 dx=dFdx(vU),dy=dFdy(vU); float d2=distance(vW.xz,uFocus.xz);
  float ex=uEx+exp(-d2/16.)*.35+(b-.5)*.55; float an=atan(vW.z,vW.x); float w=abs(mod(an-uWave+3.14159,6.28318)-3.14159); if(uWave>-90.) ex=max(ex,1.25-w*3.2);
  float fr=0.,jump=0.; float ph=uT*(2.1+c*.5)+c*7.;
  if(ex>.78){ fr=b>.45?3.:4.; jump=abs(sin(ph*3.1+b*6.))*.055*(ex); f.x+=sin(ph*2.+c*6.)*.05; } else if(ex>.34){ fr=fract(ph*1.35+b)>.5?1.:2.; } else { fr=fract(uT*.07+c)>.9?1.:0.; f.x+=sin(uT*.6+c*40.)*.02; }
  f.y=(f.y-jump)*(1.02+.10*(e-.5)); f.x=(f.x-.5)*(.98+.12*(b-.5))*(c>.5?1.:-1.)+.5; if(f.x<0.||f.x>1.||f.y<0.||f.y>1.) discard;
  float ty=floor(fract(a*37.7+c*11.3)*16.); vec2 sc=vec2(1./16.,.1992); vec2 uv=vec2((ty+f.x)*sc.x,1.-(fr+1.-f.y)*sc.y-0.);
  vec2 gx=dx*sc,gy=dy*sc; vec4 t=textureGrad(tC,uv,gx,gy); float lod=max(0.,log2(max(length(gx),length(gy))*1024.)); float al=t.a*(1.+lod*.42);
  if(al<.42) discard; float mk=textureGrad(tM,uv,gx*.5,gy*.5).r;
  vec3 col=t.rgb; float lum=dot(col,vec3(.35,.45,.2)); vec3 hue=.5+.5*cos(6.28318*(vec3(0.,.33,.67)+fract(e*5.3+a))); float gv=fract(b*7.7+e); hue=mix(vec3(gv*gv*.9+.06),hue*hue*.95+.035,step(.50,fract(c*9.1+a))*.76); 
  col=mix(col,clamp(hue*(lum*2.4+.05),0.,1.),mk*step(.16,e)); col*=uL*vR.y*uTint*(.62+.45*vU.y);
  float fl=step(.99965-uFlash*.0016,h1(vec2(cell+floor(uT*11.)*13.,rid+floor(uT*11.)))); 
  float fogA=1.-exp(-uFog*uFog*dot(vW-cameraPosition,vW-cameraPosition)); col=mix(col,fogColor,fogA);
  col=mix(col,vec3(.27,.235,.23)*uL*vR.y*uTint,clamp(lod*.09,0.,.34)); col+=fl*uFlash*vec3(5.,5.4,6.); gl_FragColor=vec4(col,al); }` });
    this.crowdMat = m; const me = new THREE.Mesh(g, m); me.frustumCulled = false; this.scene.add(me);
  }
  // ── LED看板 ──
  ledBoards() {
    this.drawLed = place => { const { g } = this.ledTex.userData; draw(g, 4096, 64, place); this.ledTex.needsUpdate = true; };
    const draw = (g, w, h, place) => { const words = ['T&F GAME', place, 'ON YOUR MARKS', 'がんばれ！', 'SPEED', place, 'FINISH!', '最後まで走りぬけ']; const cols = ['#ff3b30', '#0a84ff', '#ffcc00', '#30d158', '#ff9f0a', '#64d2ff', '#ff375f', '#bf5af2'];
      g.fillStyle = '#05070c'; g.fillRect(0, 0, w, h); const s = w / words.length; words.forEach((x, i) => { g.fillStyle = i % 2 ? '#05070c' : cols[i]; g.fillRect(i * s, 0, s, h); g.fillStyle = i % 2 ? cols[i] : '#fff'; g.font = `900 46px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(x, i * s + s / 2, h / 2 + 3, s - 24); }); };
    const t = this.ledTex = canvasTex(4096, 64, (g, w, h) => draw(g, w, h, '国立競技場')); t.wrapS = THREE.RepeatWrapping; t.repeat.set(1 / 64, 1);
    this.ledMat = new THREE.MeshBasicMaterial({ map: t, side: THREE.DoubleSide }); const fix = (g, h) => { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, -u.getX(i), u.getY(i) / h); return g; };
    this.scene.add(new THREE.Mesh(fix(sweep([[51.93, .12], [51.93, 1.06]], this.S), .94), this.ledMat));
    this.scene.add(new THREE.Mesh(fix(sweep([[77.32, 15.9], [77.32, 17.0]], this.S), 1.1), this.ledMat));
    const bk = new THREE.MeshLambertMaterial({ color: '#14161b' }); this.scene.add(new THREE.Mesh(sweep([[51.96, 0], [51.96, 1.12]], this.S), bk));
  }
  sky() {
    this.su = { c0: { value: C('#1c62c4') }, c1: { value: C('#6fb1ee') }, c2: { value: C('#d9ecfa') }, sun: { value: new THREE.Vector3(.4, .6, .6) }, sunC: { value: C('#fff') }, uCloud: { value: .5 }, uStar: { value: 0 }, uT: this.uT, tN: { value: this.noise }, uSunI: { value: 1 } };
    const m = new THREE.ShaderMaterial({ uniforms: this.su, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: /* glsl */`
varying vec3 vD; uniform vec3 c0,c1,c2,sun,sunC; uniform float uCloud,uStar,uT,uSunI; uniform sampler2D tN;
void main(){ vec3 d=normalize(vD); float h=max(d.y,0.); vec3 c=mix(c2,c1,smoothstep(0.,.28,h)); c=mix(c,c0,smoothstep(.18,.85,h)); float s=max(dot(d,sun),0.);
  c+=sunC*(pow(s,6.)*.10+pow(s,60.)*.22)*uSunI; 
  if(uCloud>0.01&&d.y>.02){ vec2 p=d.xz/(d.y+.18); float n=texture2D(tN,p*.045+uT*.0004).a*.55+texture2D(tN,p*.13-uT*.0006).a*.28+texture2D(tN,p*.36).g*.17; float k=smoothstep(.56-uCloud*.12,.80-uCloud*.10,n)*smoothstep(.02,.22,d.y); float sh=texture2D(tN,p*.045+sun.xz*.03+uT*.0004).a; vec3 cl=mix(c2*1.05,sunC*1.1+.12,clamp(.55+(n-sh)*2.2,0.,1.)); c=mix(c,cl,k*.82); }
  if(uStar>0.){ vec2 q=vec2(atan(d.z,d.x)*150.,asin(clamp(d.y,-1.,1.))*150.); vec2 g=floor(q); float r=fract(sin(dot(g,vec2(12.9898,78.233)))*43758.5453); float t=step(.993,r)*smoothstep(.32,.0,length(fract(q)-.5))*(.3+.7*fract(r*97.)); c+=t*uStar*(.5+.5*sin(uT*2.+r*90.))*smoothstep(.1,.5,d.y); }
  c+=sunC*smoothstep(.99955,.99985,s)*22.*uSunI; gl_FragColor=vec4(c,1.); }` });
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(400, 24, 16), m); this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = -10; this.scene.add(this.skyMesh);
    // 照明のにじみ（ナイター）
    const n = 26, gp = new Float32Array(n * 3), L = arcLen(this.S, 66.6), T = L[L.length - 1]; for (let i = 0; i < n; i++) { const o = this.onRing(66.6, T * (i + .5) / n); gp.set([o.x, 37.5, o.z], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(gp, 3)); this.glowMat = new THREE.PointsMaterial({ map: glowTex(), size: 15, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, color: '#cfe0ff', opacity: .5, sizeAttenuation: true, fog: false }); this.glow = new THREE.Points(g, this.glowMat); this.glow.frustumCulled = false; this.scene.add(this.glow);
  }
  // ── 小物：フィニッシュの時計、写真判定カメラ、スターター台など ──
  props() {
    const S = this.scene, lam = c => new THREE.MeshStandardMaterial({ color: c, roughness: .6 }); const box = (w, h, d, m, x, y, z) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); o.castShadow = true; o.receiveShadow = true; S.add(o); return o; };
    const dark = lam('#1a1d22'), wht = lam('#e9ecef'), yel = lam('#f0b400'); const xo = -(KERB + LANE * LANES);
    this.clockTex = canvasTex(256, 96, (g) => { g.fillStyle = '#060606'; g.fillRect(0, 0, 256, 96); }); this.clockTex.generateMipmaps = false; this.clockTex.minFilter = THREE.LinearFilter;
    for (const [x, ry] of [[xo - 1.7, -.0], [-KERB + 2.2, 0]]) { const b = box(.5, .8, 2.0, dark, x, .95, FINISH_Z + .6); const f = new THREE.Mesh(new THREE.PlaneGeometry(1.8, .66), new THREE.MeshBasicMaterial({ map: this.clockTex, color: '#fff' })); b.rotation.y = 0; const g = new THREE.Group(); f.position.set(0, .95, -.0); f.rotation.y = Math.PI; g.add(f); g.position.set(x, 0, FINISH_Z - .42); b.scale.set(4.0, 1, .4); b.position.z = FINISH_Z; if (!this.clockG) S.add(this.clockG = new THREE.Group()); this.clockG.add(b, g, box(.12, .55, .12, dark, x - .6, .27, FINISH_Z), box(.12, .55, .12, dark, x + .6, .27, FINISH_Z)); }
    // フィニッシュの支柱と写真判定カメラ
    box(.10, 1.37, .02, wht, -KERB + .35, .68, FINISH_Z + .02); box(.10, 1.37, .02, wht, xo - .35, .68, FINISH_Z + .02);
    box(.08, 2.6, .08, dark, xo - 3.6, 1.3, FINISH_Z); box(.34, .24, .5, dark, xo - 3.6, 2.65, FINISH_Z);
    // スタートブロック
    const bg = new THREE.BoxGeometry(1, 1, 1), n = LANES; this.blocks = new THREE.Group(); const rail = new THREE.InstancedMesh(bg, lam('#c9ced4'), n), pad = new THREE.InstancedMesh(bg, lam('#d92b2b'), n * 2), spk = new THREE.InstancedMesh(bg, dark, n); const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sx = new THREE.Vector3(); this.blockParts = { rail, pad, spk }; rail.castShadow = pad.castShadow = spk.castShadow = true; this.blocks.add(rail, pad, spk); S.add(this.blocks);
    for (let i = 0; i < n; i++) { const x = laneX(i + 1); M.compose(P.set(x, .035, -.62), Q.identity(), Sx.set(.07, .05, .9)); rail.setMatrixAt(i, M); M.compose(P.set(x, .30, -1.22), Q.identity(), Sx.set(.40, .42, .18)); spk.setMatrixAt(i, M); [[.115, -.60], [-.115, -.92]].forEach(([dx, z], k) => { M.compose(P.set(x + dx, .125, z), Q.setFromEuler(new THREE.Euler(-.75, 0, 0)), Sx.set(.12, .22, .05)); pad.setMatrixAt(i * 2 + k, M); }); }
    this.plates = []; for (let l = 1; l <= n; l++) { const g = new THREE.PlaneGeometry(.30, .36), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setX(i, (l - 1 + .18 + u.getX(i) * .64) / 8); const p = new THREE.Mesh(g, this.numMat); this.blocks.add(p); this.plates.push(p); }
    this.blocks.visible = false;
    // スターター台
    box(1.0, .5, 1.0, yel, xo - 2.6, .25, FINISH_Z - 100 + 4);
    // ハードル（80台）
    const parts = []; const bar = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); const k = C(c), a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) { a[i] = k.r; a[i + 1] = k.g; a[i + 2] = k.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
    parts.push(bar(1.18, .07, .02, 0, 1.032, 0, '#f4f4f2')); for (const x of [-.50, -.25, 0, .25, .50]) parts.push(bar(.125, .072, .022, x, 1.032, 0, '#d5202c'));
    for (const s of [-1, 1]) { parts.push(bar(.035, 1.0, .03, s * .55, .52, .0, '#e6e9ec')); parts.push(bar(.045, .04, .70, s * .55, .03, -.33, '#9aa3ab')); } parts.push(bar(1.1, .03, .03, 0, .62, 0, '#c9ced4'));
    const pos = [], nor = [], col = [], ix = []; for (const g of parts) { const b = pos.length / 3; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); for (const i of g.index.array) ix.push(b + i); } const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); hg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); hg.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); hg.setIndex(ix);
    this.hurdles = new THREE.InstancedMesh(hg, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .45 }), 80); this.hurdles.castShadow = true; this.hurdles.visible = false; this.hurdles.frustumCulled = false; S.add(this.hurdles); this.hurdleFall = new Map();
  }
  setBlocks(kind, lanes) { // kind: '100' | '110' | 'relay' | null
    const { rail, pad, spk } = this.blockParts; this.blocks.visible = !!kind; if (!kind) return; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Q2 = new THREE.Quaternion(), P = new THREE.Vector3(), Sx = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < LANES; i++) { const l = i + 1, o = kind === 'relay' ? at(l, lapLen(l) - 400) : { x: laneX(l), z: FINISH_Z - +kind, yaw: 0 }, vis = lanes.includes(l) ? 1 : 0; Q.setFromAxisAngle(Y, o.yaw); const pl = (x, y, z) => { P.set(x, y, z).applyQuaternion(Q); P.x += o.x; P.z += o.z; return P; };
      M.compose(pl(0, .035, -.62 - .3), Q, Sx.set(.07, .05, .9).multiplyScalar(vis)); rail.setMatrixAt(i, M); M.compose(pl(0, .30, -1.62), Q, Sx.set(.40, .42, .18).multiplyScalar(vis)); spk.setMatrixAt(i, M); const pt = this.plates[i]; pt.visible = !!vis; pl(0, .30, -1.525); pt.position.copy(P); pt.quaternion.copy(Q);
      [[.13, -.72], [-.13, -1.05]].forEach(([dx, z], k) => { Q2.setFromAxisAngle(new THREE.Vector3(1, 0, 0), .85).premultiply(Q); M.compose(pl(dx, .115, z), Q2, Sx.set(.12, .22, .05).multiplyScalar(vis)); pad.setMatrixAt(i * 2 + k, M); }); }
    for (const o of [rail, pad, spk]) { o.instanceMatrix.needsUpdate = true; o.computeBoundingSphere(); }
  }
  setHurdles(on, lanes = []) { this.hurdles.visible = on; this.hurdleFall.clear(); if (!on) return; const M = new THREE.Matrix4(), Z = new THREE.Matrix4().makeScale(0, 0, 0); for (let l = 1; l <= LANES; l++) for (let k = 0; k < 10; k++) { M.makeTranslation(laneX(l), 0, FINISH_Z - 110 + 13.72 + 9.14 * k); this.hurdles.setMatrixAt((l - 1) * 10 + k, lanes.includes(l) ? M : Z); } this.hurdles.instanceMatrix.needsUpdate = true; }
  knock(lane, k, v = 8) { const i = (lane - 1) * 10 + k; if (!this.hurdleFall.has(i)) this.hurdleFall.set(i, { t: 0, v, r: (Math.random() - .5) * .5 }); }
  lights() {
    const s = this.sun = new THREE.DirectionalLight('#fff', 3); s.castShadow = true; const n = this.q.shadow; s.shadow.mapSize.set(n, n); const c = s.shadow.camera; c.left = c.bottom = -13; c.right = c.top = 13; c.near = 1; c.far = 90; s.shadow.bias = -.0004; s.shadow.normalBias = .025; s.shadow.radius = 2; this.scene.add(s, s.target); this.hemi = new THREE.HemisphereLight('#fff', '#888', 1); this.scene.add(this.hemi); this.fill = new THREE.DirectionalLight('#9fb8ff', .5); this.scene.add(this.fill, this.fill.target);
  }
  setTheme(key) {
    key = themeKey(key); const t = THEMES[key], tod = t.tod; if (this.themeKey === key) return; this.theme = t; this.themeKey = key; this.drawLed(t.full); this.standMat.map = this.seatTex[t.seats ? 1 : 0]; const sd = new THREE.Vector3(...t.sun).normalize(); this.sunDir = sd;
    this.sun.color.set(t.sunC); this.sun.intensity = t.sunI; this.hemi.color.set(t.hemi[0]); this.hemi.groundColor.set(t.hemi[1]); this.hemi.intensity = t.hemi[2]; this.fill.position.set(-sd.x * 40, 26, -sd.z * 40); this.fill.intensity = tod === 'night' ? 1.1 : .35;
    this.su.c0.value.set(t.sky[0]); this.su.c1.value.set(t.sky[1]); this.su.c2.value.set(t.sky[2]); this.su.sun.value.copy(sd); this.su.sunC.value.set(t.sunC); this.su.uCloud.value = t.cloud; this.su.uStar.value = t.stars; this.su.uSunI.value = t.flare;
    this.gu.cT.value.set(t.track); this.gu.cA.value.set(t.apron); this.gu.cG1.value.set(t.grass[0]); this.gu.cG2.value.set(t.grass[1]);
    this.scene.fog = new THREE.FogExp2(t.fog, t.fogD); this.cu.fogColor.value.set(t.fog); this.cu.uFog.value = t.fogD; this.cu.uL.value = t.crowdL; this.cu.uTint.value.set(t.crowdT);
    this.ledMat.color.setScalar(t.led); this.lampMat.color.set('#eef4ff').multiplyScalar(t.lamp); this.screenMat.color.setScalar(tod === 'day' ? 1.15 : 1.3); this.roofMat.color.set(t.roof); this.roofMat.emissiveIntensity = tod === 'day' ? .16 : .05; this.standMat.color.set(t.stand); this.boxLightMat.color.set('#ffe2b4').multiplyScalar(tod === 'day' ? .7 : 1.6); this.glow.visible = tod !== 'day'; this.glowMat.opacity = tod === 'night' ? .62 : .22;
    // 環境光マップ（空の色から）
    const pm = new THREE.PMREMGenerator(this.renderer), es = new THREE.Scene(); es.add(new THREE.Mesh(this.skyMesh.geometry, this.skyMesh.material)); const gm = new THREE.Mesh(new THREE.CircleGeometry(300, 24), new THREE.MeshBasicMaterial({ color: C(t.track).multiplyScalar(.45) })); gm.rotation.x = -Math.PI / 2; gm.position.y = -2; es.add(gm); const st = this.uT.value; if (this.envRT) this.envRT.dispose(); const f = this.su.uSunI.value; this.su.uSunI.value = 0; this.envRT = pm.fromScene(es, .04, .1, 1000); this.su.uSunI.value = f; this.scene.environment = this.envRT.texture; this.scene.environmentIntensity = t.env; pm.dispose(); gm.geometry.dispose(); gm.material.dispose();
  }
  setClock(txt) { if (txt === this._ck) return; this._ck = txt; const { g } = this.clockTex.userData; g.fillStyle = '#050505'; g.fillRect(0, 0, 256, 96); g.fillStyle = '#ffd21f'; g.font = '700 76px "DIN Alternate","Avenir Next Condensed","Arial Narrow",Arial,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 128, 52); this.clockTex.needsUpdate = true; }
  update(dt, cam, focus) {
    this.uT.value += dt; this.ledTex.offset.x = (this.ledTex.offset.x + dt * .012) % 1; if (this.wave.value > -90) { this.wave.value += dt * .9; if (this.wave.value > this.waveEnd) this.wave.value = -999; }
    if (focus) { this.focus.value.copy(focus); const s = this.sun, st = s.shadow.mapSize.x / 26; const x = Math.round(focus.x * st) / st, z = Math.round(focus.z * st) / st; s.target.position.set(x, 0, z); s.position.set(x + this.sunDir.x * 45, this.sunDir.y * 45, z + this.sunDir.z * 45); }
    if (this.hurdleFall.size) { const M = new THREE.Matrix4(), R = new THREE.Matrix4(); for (const [i, h] of this.hurdleFall) { if (h.t > 1.4) continue; h.t += dt; const l = Math.floor(i / 10) + 1, k = i % 10, u = Math.min(1, h.t / .55), a = Math.PI / 2 * (1 - Math.pow(1 - u, 2.2)) + Math.sin(Math.min(1, Math.max(0, h.t - .5) / .5) * Math.PI) * -.08; M.makeTranslation(laneX(l), .02, FINISH_Z - 110 + 13.72 + 9.14 * k + (1 - Math.exp(-h.t * 5)) * .5); R.makeRotationX(a); M.multiply(R); R.makeRotationY(h.r * u); M.multiply(R); this.hurdles.setMatrixAt(i, M); } this.hurdles.instanceMatrix.needsUpdate = true; }
  }
  startWave() { this.wave.value = -Math.PI; this.waveEnd = Math.PI * 3; }
}
