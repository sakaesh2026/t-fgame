// ─────────────────────────────────────────────────────────────
//  photo.js  写真判定：フィニッシュラインだけを細い縦すじで撮り続け、
//  横に並べて1枚にする（本物のスリットカメラと同じ仕組み）
// ─────────────────────────────────────────────────────────────
import * as THREE from '../vendor/three.min.js';
import { FONT } from './textures.js';
export async function photoFinish(app, ev, { t0, t1, place, line, rows, recs, title }) {
  const W = 1040, H = 236, CW = 2, n = W / CW, dt = .0022, cv = document.createElement('canvas'); cv.width = W; cv.height = H + 34; const g = cv.getContext('2d'); g.fillStyle = '#e9ebee'; g.fillRect(0, 0, W, H + 34);
  const r = app.renderer, rt = new THREE.WebGLRenderTarget(W, H, { samples: 0 }), sc = new THREE.Scene(); sc.background = new THREE.Color('#dfe3e7').convertSRGBToLinear(); sc.add(new THREE.HemisphereLight('#ffffff', '#b9aaa0', 2.2)); const sun = new THREE.DirectionalLight('#fff', 2.4); sun.position.set(-6, 9, 4); sc.add(sun);
  const gnd = new THREE.Mesh(new THREE.PlaneGeometry(16, 3), new THREE.MeshBasicMaterial({ color: '#b9bcc0' })); gnd.rotation.x = -Math.PI / 2; gnd.position.set(line.x, -.005, line.z); sc.add(gnd);
  const h = 2.35, w = h * CW / H, cam = new THREE.OrthographicCamera(-w / 2, w / 2, h - .28, -.28, .1, 30); cam.position.set(line.x - 9, 1.15, line.z); cam.lookAt(line.x, 1.15 - .12, line.z); cam.position.y = 0; cam.rotation.set(0, -Math.PI / 2, 0); cam.updateMatrixWorld();
  const par = ev.racers.map(x => x.ath.group.parent), tEnd = Math.min(t1, t0 + n * dt); const labels = ev.racers.map(x => x.label?.visible);
  let i = 0; const per = 10; ev.rep = true;
  while (i < n && !ev.gone) {
    const tb = performance.now(); ev.racers.forEach(x => sc.add(x.ath.group)); const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(rt);
    for (let k = 0; k < per && i < n; k++, i++) {
      const t = t0 + i * dt; let any = false; for (const x of ev.racers) { const s = x.at(t), near = Math.abs(s.d - ev.len) < 1.15 && s.v > .5; x.ath.group.visible = near; if (near) { any = true; place(x, s); x.pose(s, 0, { noBlend: true }); x.ath.key = undefined; } }
      const px = W - (i + 1) * CW; rt.viewport.set(px, 0, CW, H); rt.scissor.set(px, 0, CW, H); rt.scissorTest = true; r.setRenderTarget(rt); r.clear(); r.render(sc, cam); if (performance.now() - tb > 7) { i++; break; }
    }
    r.setRenderTarget(null); r.shadowMap.autoUpdate = sh; ev.racers.forEach((x, q) => { par[q]?.add(x.ath.group); x.ath.group.visible = true; }); await new Promise(f => requestAnimationFrame(f));
  }
  if (ev.gone) { rt.dispose(); return null; } ev.rep = false;
  const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px); rt.dispose(); const im = g.createImageData(W, H); const enc = new Uint8ClampedArray(256).map((_, q) => 255 * Math.pow(q / 255, 1 / 2.2)); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const a = ((H - 1 - y) * W + x) * 4, b = (y * W + x) * 4; im.data[b] = enc[px[a]]; im.data[b + 1] = enc[px[a + 1]]; im.data[b + 2] = enc[px[a + 2]]; im.data[b + 3] = 255; } g.putImageData(im, 0, 0);
  // 時刻目盛りと着順の線
  const X = t => W - (t - t0) / dt * CW; g.fillStyle = '#0a1020'; g.fillRect(0, H, W, 34); g.font = '700 15px "Avenir Next Condensed","Arial Narrow",Arial'; g.textAlign = 'center'; const z = ev.tGun || 0;
  for (let c = Math.ceil((t0 - z) * 20); c < (tEnd - z) * 20 + 1; c++) { const x = X(c / 20 + z); if (x < 0 || x > W) continue; g.fillStyle = 'rgba(244,245,240,.8)'; g.fillRect(x, H, 1.5, c % 2 ? 6 : 11); if (c % 2 === 0) g.fillText((c / 20).toFixed(1), x, H + 27); }
  recs.forEach((q, k) => { if (q.t == null) return; const x = X(q.t); if (x < 2 || x > W) return; g.fillStyle = k === 0 ? '#e01e37' : 'rgba(224,30,55,.55)'; g.fillRect(x - .75, 0, k === 0 ? 2 : 1, H); g.save(); g.font = `800 15px ${FONT}`; const s = `${k + 1} ${q.name}`, tw = g.measureText(s).width + 10, y = 6 + (k % 4) * 23; const bx = Math.max(2, x - tw - 3); g.fillStyle = q.me ? '#d8412f' : 'rgba(10,16,32,.86)'; g.fillRect(bx, y, tw, 20); g.fillStyle = '#fff'; g.textAlign = 'left'; g.fillText(s, bx + 5, y + 15); g.restore(); });
  return cv;
}
