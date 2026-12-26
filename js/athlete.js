// ─────────────────────────────────────────────────────────────
//  athlete.js  選手（3Dモデル・ユニフォーム・ゼッケン）
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
import { makeRig, applyPose, applyRun, resolve, mix, N } from './pose.js';
import { canvasTex, FONT } from './textures.js';
import { CAST } from './cast.js';

const url = f => new URL('../assets/athletes/' + f, import.meta.url).href;
const gl = new THREE.GLTFLoader(), tl = new THREE.TextureLoader(), cache = new Map();
const once = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const tex = (f, srgb) => once('t' + f, () => tl.loadAsync(url(f)).then(t => { t.flipY = false; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; }));

const FRAG_HEAD = /* glsl */`uniform sampler2D uMask,uFold; uniform vec3 cShirt,cShort,cAcc,cTrim; uniform float uPanel,uSelf; uniform vec3 uRim; varying float vRest;\n`;
function patch(m, u) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, u);
    s.fragmentShader = FRAG_HEAD.replace('varying float vRest;', '') + s.fragmentShader
      .replace('#include <map_fragment>', /* glsl */`#include <map_fragment>
vec4 mk=texture2D(uMask,vMapUv); float bodyUv=step(vMapUv.x,.5); float fo=mix(.5,texture2D(uFold,vMapUv*vec2(2.,1.)).r,bodyUv); float sh=clamp(1.+(fo-.5)*1.7,.45,1.5);
float tr=smoothstep(.5,.95,min(mk.r,mk.g)); float cloth=clamp(max(max(mk.r,mk.g),mk.b),0.,1.);
diffuseColor.rgb=mix(diffuseColor.rgb,cShirt*sh,mk.r); diffuseColor.rgb=mix(diffuseColor.rgb,cShort*sh,mk.g*(1.-mk.r*.999));
vec3 ac=mix(cAcc*diffuseColor.rgb*2.3,cAcc*sh,bodyUv); diffuseColor.rgb=mix(diffuseColor.rgb,ac,mk.b*mix(1.,uPanel,bodyUv)); diffuseColor.rgb=mix(diffuseColor.rgb,cTrim*sh,tr*bodyUv);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.72,cloth*bodyUv);')
      .replace('#include <opaque_fragment>', `{ float rim=pow(1.-clamp(dot(normalize(vViewPosition),normal),0.,1.),3.5); outgoingLight+=uRim*rim*diffuseColor.rgb; }\n#include <opaque_fragment>`)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a=1.-uSelf;');
  };
  m.customProgramCacheKey = () => 'athlete1';
}

export class Athlete {
  constructor() { this.group = new THREE.Group(); this.pose = new Float32Array(N); this.from = new Float32Array(N); this.ready = false; this.visible = true; this.tail = { x: 0, z: 0, vx: 0, vz: 0 }; }
  /** type: m1/f1/m2/f2  hi: 自分用の高精細モデル */
  async load({ type = 'm1', hi = false, colors = ['#0b2a6b', '#101522', '#ff3b30', '#ffffff'], panel = 1, name = '', num = 1, scale = 1, shadow = true }) {
    const [g, map, mask, fold] = await Promise.all([gl.loadAsync(url(type + (hi ? '' : '_lod') + '.glb')), tex(type + '.webp', true), tex(type + '_mask.webp'), tex('fold.webp')]);
    this.type = type; this.num = num; this.name = name; this.colors = colors;
    this.u = { uMask: { value: mask }, uFold: { value: fold }, cShirt: { value: new THREE.Color(colors[0]) }, cShort: { value: new THREE.Color(colors[1]) }, cAcc: { value: new THREE.Color(colors[2]) }, cTrim: { value: new THREE.Color(colors[3]) }, uPanel: { value: panel }, uSelf: { value: .86 }, uRim: { value: new THREE.Color('#223') } };
    const mk = () => { const m = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: .45, side: THREE.DoubleSide, roughness: .5, metalness: 0 }); patch(m, this.u); return m; };
    this.mat = mk(); this.headMat = mk(); this.bibMat = new THREE.MeshStandardMaterial({ map: this.makeBib(name, num, colors), vertexColors: true, roughness: .85, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    this.bibMat.onBeforeCompile = s => { s.uniforms.uSelf = this.u.uSelf; s.fragmentShader = 'uniform float uSelf;\n' + s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.a=1.-uSelf;'); };
    const bones = {}; this.root = g.scene;
    g.scene.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isMesh) { o.frustumCulled = false; o.castShadow = shadow; o.receiveShadow = hi; const k = o.name.replace(/_\d+$/, ''); o.material = k === 'bib' ? this.bibMat : k === 'head' ? this.headMat : this.mat; this[k + 'Mesh'] = o; } });
    this.bones = bones; this.rig = makeRig(bones); this.group.add(g.scene); this.group.scale.setScalar(scale); this.scale = scale; this.ready = true; return this;
  }
  makeBib(name, num, colors) {
    const t = canvasTex(384, 296, (g, w, h) => { g.fillStyle = '#fdfdfb'; g.fillRect(0, 0, w, h); g.fillStyle = colors[2]; g.fillRect(0, 0, w, 46); g.fillStyle = '#fff'; g.font = `900 30px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('T&F GAME', w / 2, 24);
      const n = (name || '').slice(0, 8); g.fillStyle = '#0c0f14'; g.font = `900 ${n ? 150 : 190}px "Arial Narrow",Arial,sans-serif`; g.fillText(num, w / 2, n ? 128 : 172); if (n) { let s = 62; do { g.font = `900 ${s}px ${FONT}`; s -= 3; } while (g.measureText(n).width > w - 30 && s > 18); g.fillText(n, w / 2, 248); }
      g.fillStyle = 'rgba(0,0,0,.35)'; for (const [x, y] of [[14, 60], [w - 14, 60], [14, h - 14], [w - 14, h - 14]]) { g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill(); } });
    t.flipY = false; return t;
  }
  /** 自分視点：頭を見えなくする（影だけ残す） */
  setPOV(on) { this.u.uSelf.value = on ? 1 : .86; this.headMat.colorWrite = !on; this.headMat.depthWrite = !on; this.bibMesh.visible = true; }
  place(x, z, yaw, y = 0, roll = 0) { this.group.position.set(x, y, z); this.group.rotation.set(0, yaw, roll, 'YXZ'); }
  run(ph, v, drive, fat, mod) { this.y = applyRun(this.rig, ph, v, drive, fat, mod); }
  set(p, lift) { this.y = applyPose(this.rig, p, lift); }
  /** 姿勢 p を反映。key が変わったら time 秒かけてなめらかに移る */
  to(p, key, dt, time = .14, lift = 0) {
    resolve(this.rig, p); if (key !== this.key) { if (this.key !== undefined && time > 0) { this.from.set(this.cur || p); this.bt = 0; this.bl = time; } else this.bt = this.bl = 1; this.key = key; }
    const c = this.cur ||= new Float32Array(N); if (this.bt < this.bl) { this.bt += dt; const u = Math.min(1, this.bt / this.bl); mix(c, this.from, p, u * u * (3 - 2 * u)); } else c.set(p); this.y = applyPose(this.rig, c, lift);
  }
  /** ポニーテールの揺れ */
  sway(dt, ax, ay) { const b = this.bones.tail1; const g = CAST[this.type]?.tail; if (!b || !g) return; const t = this.tail; dt = Math.min(dt, .04); t.vx += (-t.x * 130 + ax * 24 - t.vx * 6) * dt; t.x += t.vx * dt; t.vz += (-t.z * 110 + ay * 24 - t.vz * 5) * dt; t.z += t.vz * dt; const e = new THREE.Euler(Math.max(-.2, Math.min(1.3, t.x)) * g, 0, Math.max(-.7, Math.min(.7, t.z)) * g); b.quaternion.setFromEuler(e); this.bones.tail2.quaternion.setFromEuler(new THREE.Euler(e.x * .6, 0, e.z * .7)); }
  /** 目の位置と頭の向き（ワールド） */
  eye(pos, quat) { this.group.updateMatrixWorld(true); const h = this.bones.head; pos.set(0, .088, .088); h.localToWorld(pos); if (quat) h.getWorldQuaternion(quat); return pos; }
  attach(obj, bone, pos, rot) { obj.position.set(...pos); if (rot) obj.rotation.set(...rot); this.bones[bone].add(obj); }
  dispose() { this.group.removeFromParent(); this.root?.traverse(o => { if (o.isMesh) o.geometry.dispose(); if (o.isSkinnedMesh) o.skeleton.dispose(); }); this.bibMat?.map?.dispose(); this.mat?.dispose(); this.headMat?.dispose(); this.bibMat?.dispose(); }
}

/** 使い終わった小物を片づける */
export function trash(g) { if (!g) return; g.removeFromParent(); g.traverse(o => { o.geometry?.dispose(); for (const m of [o.material].flat()) if (m) { m.map?.dispose(); m.dispose(); } }); }
/** やり */
export function makeJavelin(color = '#ff3b30') {
  const g = new THREE.Group(), c = canvasTex(8, 256, (x, w, h) => { x.fillStyle = '#eef1f4'; x.fillRect(0, 0, w, h); x.fillStyle = color; for (const [a, b] of [[.08, .16], [.20, .23], [.62, .68], [.72, .90]]) x.fillRect(0, a * h, w, (b - a) * h); x.fillStyle = '#20242a'; x.fillRect(0, .43 * h, w, .09 * h); x.fillStyle = '#8d949b'; x.fillRect(0, 0, w, .03 * h); });
  const pts = [[0, -1.30], [.006, -1.28], [.011, -.9], [.0145, -.35], [.0165, -.08], [.0165, .08], [.0148, .4], [.012, .85], [.007, 1.15], [.0035, 1.26], [0, 1.32]].map(p => new THREE.Vector2(...p));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 12), new THREE.MeshStandardMaterial({ map: c, roughness: .35, metalness: .15 })); m.rotation.x = Math.PI / 2; m.castShadow = true; g.add(m); g.userData.mesh = m; return g; // 先端が +z
}
/** バトン */
export function makeBaton(color = '#ffcc00') { const m = new THREE.Mesh(new THREE.CylinderGeometry(.0195, .0195, .29, 14), new THREE.MeshStandardMaterial({ color, roughness: .3, metalness: .45 })); m.castShadow = true; const g = new THREE.Group(); g.add(m); return g; }
