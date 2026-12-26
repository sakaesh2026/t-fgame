// ─────────────────────────────────────────────────────────────
//  judge.js  競歩の審判（人のモデル・黄色いパドル・赤いカード・見ている区間の色）
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
import { makeRig, applyPose, mix, N, JUDGE, JUDGE_UP, I } from './pose.js';
import { canvasTex } from './textures.js';
import { open } from './track.js';
const url = f => new URL('../assets/athletes/' + f, import.meta.url).href;
/** 記号：〜=ロス・オブ・コンタクト　＞=ベント・ニー */
export const MARK = { loc: '〜', knee: '＞' }, FAULT = { loc: 'ロス・オブ・コンタクト', knee: 'ベント・ニー' };
let src; const model = () => src ||= Promise.all([new THREE.GLTFLoader().loadAsync(url('judge.glb')), new THREE.TextureLoader().loadAsync(url('judge.webp'))]).then(([g, t]) => { t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return { g: g.scene, mat: new THREE.MeshStandardMaterial({ map: t, vertexColors: true, alphaTest: .4, side: THREE.DoubleSide, roughness: .75 }) }; });
function clone(a) { // 骨つきモデルの複製（形のデータは共有する）
  const c = a.clone(true), A = [], B = []; a.traverse(o => A.push(o)); c.traverse(o => B.push(o)); const m = new Map(A.map((o, i) => [o, B[i]]));
  A.forEach((o, i) => { if (!o.isSkinnedMesh) return; const q = B[i]; q.skeleton = new THREE.Skeleton(o.skeleton.bones.map(b => m.get(b)), o.skeleton.boneInverses); q.bindMatrix.copy(o.bindMatrix); q.bindMatrixInverse.copy(o.bindMatrixInverse); }); return c;
}
const sym = (type, bg, fg) => canvasTex(192, 192, (g, w, h) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); g.strokeStyle = fg; g.lineWidth = 21; g.lineCap = g.lineJoin = 'round'; g.beginPath(); if (type === 'loc') { g.moveTo(36, 108); g.bezierCurveTo(62, 52, 84, 64, 100, 96); g.bezierCurveTo(116, 128, 136, 134, 156, 84); } else { g.moveTo(66, 46); g.lineTo(132, 96); g.lineTo(66, 146); } g.stroke(); });
let pm; const paddles = () => pm ||= Object.fromEntries([['loc0', 'loc', '#ffd21f', '#111'], ['knee0', 'knee', '#ffd21f', '#111'], ['loc1', 'loc', '#e0202f', '#fff'], ['knee1', 'knee', '#e0202f', '#fff']].map(([k, t, b, f]) => [k, new THREE.MeshBasicMaterial({ map: sym(t, b, f), side: THREE.DoubleSide })]));
const p0 = new Float32Array(N), v = new THREE.Vector3();

export class Judge {
  constructor(scene, x, z, yaw, i) { this.scene = scene; this.x = x; this.z = z; this.yaw = yaw; this.i = i; this.k = 0; this.up = 0; this.T = i * 1.7; }
  async load() {
    const { g, mat } = await model(); if (this.gone) return; const r = this.root = clone(g), bones = {}; r.traverse(o => { if (o.isBone) bones[o.name] = o; if (o.isMesh) { o.material = mat; o.castShadow = true; o.frustumCulled = false; } }); this.bones = bones; this.rig = makeRig(bones); this.group = new THREE.Group(); this.group.add(r); this.group.position.set(this.x, 0, this.z); this.group.rotation.y = this.yaw; this.scene.add(this.group);
    const P = this.pad = new THREE.Group(), st = new THREE.Mesh(new THREE.CylinderGeometry(.011, .011, .22, 8), new THREE.MeshStandardMaterial({ color: '#d9dde2' })); st.position.y = .06; this.disc = new THREE.Mesh(new THREE.CircleGeometry(.125, 28), paddles().loc0); this.disc.position.y = .27; P.add(st, this.disc); P.visible = false; this.scene.add(P); this.ready = true;
  }
  /** パドル（黄）か赤カードを示す */
  show(type, red, ms = 2.8) { this.up = ms; if (this.ready) this.disc.material = paddles()[type + (red ? 1 : 0)]; }
  update(dt, cam, focus) {
    if (!this.ready) return; const d = Math.hypot(cam.position.x - this.x, cam.position.z - this.z), on = this.group.visible = d < 75; if (!on) { this.pad.visible = false; return; }
    this.T += dt; this.up = Math.max(0, this.up - dt); this.k += ((this.up > 0 ? 1 : 0) - this.k) * (1 - Math.exp(-dt * 9)); let a = Math.atan2(focus.x - this.x, focus.z - this.z) - this.yaw; a -= Math.round(a / 6.28318) * 6.28318; const near = Math.hypot(focus.x - this.x, focus.z - this.z) < 30; const ty = near ? Math.max(-1.1, Math.min(1.1, a)) : Math.sin(this.T * .4) * .4; this.hy = (this.hy || 0) + (ty - (this.hy || 0)) * (1 - Math.exp(-dt * 5));
    mix(p0, JUDGE, JUDGE_UP, this.k); p0[I.hy] = this.hy * 57.3; p0[I.cy] += this.hy * 26; p0[I.cp] += Math.sin(this.T * 1.6) * .8; applyPose(this.rig, p0); const P = this.pad; P.visible = this.k > .15; if (P.visible) { this.group.updateMatrixWorld(true); this.bones.handR.getWorldPosition(v); P.position.set(v.x, v.y + .02, v.z); P.rotation.set(0, Math.atan2(cam.position.x - v.x, cam.position.z - v.z) * .8 + (this.yaw) * .2, 0); if (d < 60) P.rotation.y = Math.atan2(cam.position.x - v.x, cam.position.z - v.z); P.scale.setScalar(Math.min(1.8, 1 + Math.max(0, d - 6) * .05)); }
  }
  dispose() { this.gone = true; this.group?.removeFromParent(); this.pad?.removeFromParent(); this.pad?.traverse(o => o.geometry?.dispose()); this.root?.traverse(o => { if (o.isSkinnedMesh) o.skeleton.dispose(); }); }
}
/** 審判が見ている区間：s0〜s1（1レーンの長さ）、内側の線から o0〜o1 */
export function zoneMesh(list, o0 = -.3, o1 = 9.46) {
  const pos = [], col = [], ix = [], A = {}, add = (a, b, k0, k1, al) => { const n = Math.max(1, Math.ceil((b - a) / 1.5)), b0 = pos.length / 3; for (let i = 0; i <= n; i++) { const s = a + (b - a) * i / n; for (const o of [o0, o1]) { open(s, o, A); pos.push(A.x, .014, A.z); const f = k0 + (k1 - k0) * i / n; col.push(1, .80, .10, al * f); } } for (let i = 0; i < n; i++) { const q = b0 + i * 2; ix.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } };
  for (const [a, b] of list) { add(a, b, .55, 1, .20); add(a, a + .16, 1, 1, .9); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(ix); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.frustumCulled = false; m.renderOrder = 2; return m;
}
