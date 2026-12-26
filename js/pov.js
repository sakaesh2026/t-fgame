// ─────────────────────────────────────────────────────────────
//  pov.js  主観カメラ（目の高さ・頭のゆれ・スピードで広がる画角）
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
const R = Math.PI / 180, clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Pov {
  constructor(cam, opt) { this.cam = cam; this.opt = opt; this.p = new THREE.Vector3(); this.e = new THREE.Vector3(); this.reset(); }
  reset() { this.pitch = -8; this.yaw = 0; this.kick = 0; this.shake = 0; this.fov = 74; this.first = true; this.lookYaw = 0; this.lookPitch = 0; this.roll = 0; this.h = 0; }
  /** 衝撃（着地・ハードル接触など） */
  hit(k) { this.shake = Math.max(this.shake, k); } step(v) { this.kick = Math.min(1.4, this.kick + .35 + v * .05); }
  update(dt, ath, { yaw = 0, pitch = -11, v = 0, ph = 0, fovAdd = 0, back = .08, up = .045, look = 0, lookP = 0, roll = 0, bob = 1, quick = 7 } = {}) {
    const c = this.cam, k = this.opt.shake ?? 1, port = c.aspect < 1; if (!Number.isFinite(this.pitch + this.yaw + this.h + this.fov + this.roll + this.lookYaw)) this.reset(); if (!Number.isFinite(pitch)) pitch = -11; ath.eye(this.e); const run = clamp(v / 9, 0, 1);
    // 上下動は残しつつ、左右の細かいゆれは少しおさえる
    if (this.first) { this.h = this.e.y; this.yaw = yaw; this.pitch = pitch; this.first = false; } this.h += (this.e.y - this.h) * (1 - Math.exp(-dt * 9)); const y = this.h + (this.e.y - this.h) * (.35 + .65 * k) * bob;
    let dy = yaw - this.yaw; dy -= Math.round(dy / (2 * Math.PI)) * 2 * Math.PI; this.yaw += dy * (1 - Math.exp(-dt * 12)); const a = 1 - Math.exp(-dt * quick); this.pitch += (pitch + lookP - this.pitch) * a; this.lookYaw += (look - this.lookYaw) * a; this.roll += (roll - this.roll) * (1 - Math.exp(-dt * 5));
    this.kick *= Math.exp(-dt * 14); this.shake *= Math.exp(-dt * 4.2); const t = performance.now() / 1000, sh = this.shake * k, n = (s) => (Math.sin(t * 43 + s * 7) + Math.sin(t * 71 + s * 13)) * .5, w = Math.sin(ph * 2 * Math.PI);
    const yw = this.yaw + this.lookYaw * R; this.p.set(this.e.x - Math.sin(yaw) * back, y + up, this.e.z - Math.cos(yaw) * back); c.position.copy(this.p); c.position.x += n(1) * sh * .05; c.position.y += n(2) * sh * .06 - this.kick * .012 * k;
    c.rotation.set((this.pitch - this.kick * 1.15 * k * run + n(3) * sh * 3.2) * R, Math.PI + yw + (w * .55 * run * k + n(4) * sh * 2) * R, (w * 1.15 * run * k + n(5) * sh * 3.4) * R + this.roll, 'YXZ');
    const base = port ? 86 : c.aspect < 1.5 ? 78 : 71; this.fov += (base + v * (port ? .5 : .85) + fovAdd - this.fov) * (1 - Math.exp(-dt * 5)); c.fov = clamp(this.fov, 40, 108); c.updateProjectionMatrix(); c.updateMatrixWorld();
  }
  /** 進行方向の消失点（画面上の位置） */
  foe(yaw, out) { const c = this.cam; this.p.set(c.position.x + Math.sin(yaw) * 200, c.position.y - 2, c.position.z + Math.cos(yaw) * 200).project(c); out.set(this.p.x * .5 + .5, this.p.y * .5 + .5); if (this.p.z > 1) out.set(.5, .5); return out; }
}
