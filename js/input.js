// input.js  タッチ・キーボード・マウスを「左足・右足・ジャンプ」に変換する
export class Input {
  constructor(el) {
    this.raw = null; this.held = [false, false, false]; this.last = [-1e9, -1e9]; this.on = null; this.pt = new Map(); this.keys = new Set(); this.anyDown = 0;
    const T = e => (e.timeStamp && Math.abs(e.timeStamp - performance.now()) < 500) ? e.timeStamp : performance.now();
    const down = (id, x, y, t) => { const side = this.hitJump?.(x, y) ? 2 : x < innerWidth / 2 ? 0 : 1; this.pt.set(id, { side, x, y, t, cx: x, cy: y }); if (this.raw) { this.raw('down', id, x, y, t); return; } this.press(side, t); };
    const move = (id, x, y, t) => { const p = this.pt.get(id); if (p) { p.cx = x; p.cy = y; } if (this.raw) { if (p) this.raw('move', id, x, y, t); return; } if (p && !p.sw && p.y - y > 38 && t - p.t < 260) { p.sw = true; this.fire('jump', p.side, t); } };
    const up = (id, t) => { const p = this.pt.get(id); if (!p) return; this.pt.delete(id); if (this.raw) { this.raw('up', id, p.cx, p.cy, t); return; } if (![...this.pt.values()].some(q => q.side === p.side)) this.release(p.side, t); };
    if ('ontouchstart' in window) {
      el.addEventListener('touchstart', e => { e.preventDefault(); this.touch?.(false); for (const c of e.changedTouches) down(c.identifier, c.clientX, c.clientY, T(e)); }, { passive: false });
      el.addEventListener('touchmove', e => { e.preventDefault(); for (const c of e.changedTouches) move(c.identifier, c.clientX, c.clientY, T(e)); }, { passive: false });
      for (const k of ['touchend', 'touchcancel']) el.addEventListener(k, e => { e.preventDefault(); this.touch?.(k === 'touchend'); for (const c of e.changedTouches) up(c.identifier, T(e)); }, { passive: false });
    }
    el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') return; this.touch?.(true); down('m', e.clientX, e.clientY, T(e)); }); addEventListener('pointerup', e => { if (e.pointerType !== 'touch') up('m', T(e)); }); addEventListener('pointermove', e => { if (e.pointerType !== 'touch') { const p = this.pt.get('m'); if (p) { p.cx = e.clientX; p.cy = e.clientY; if (this.raw) this.raw('move', 'm', e.clientX, e.clientY, T(e)); } } });
    const K = { ArrowLeft: 0, KeyF: 0, KeyA: 0, KeyZ: 0, ArrowRight: 1, KeyJ: 1, KeyD: 1, KeyX: 1, Space: 2, ArrowUp: 2, KeyW: 2 };
    addEventListener('keydown', e => { if (/INPUT|TEXTAREA/.test(e.target.tagName)) return; this.keys.add(e.code); if (this.on && /^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; if (e.code in K) { if (this.on) e.preventDefault(); this.touch?.(true); this.press(K[e.code], T(e)); } });
    addEventListener('keyup', e => { this.keys.delete(e.code); if (e.code in K) this.release(K[e.code], T(e)); }); addEventListener('blur', () => this.clear()); addEventListener('contextmenu', e => e.preventDefault());
  }
  clear() { this.pt.clear(); this.keys.clear(); this.raw?.('cancel'); for (const s of [0, 1, 2]) if (this.held[s]) this.release(s, performance.now()); }
  press(s, t) { this.held[s] = true; if (s < 2) { const o = this.last[1 - s]; this.last[s] = t; this.fire('down', s, t); if (t - o < 105 && this.held[1 - s]) { this.last = [-1e9, -1e9]; this.fire('jump', s, t); } } else this.fire('jump', 2, t); }
  /** 指をすべらせた量（px）。side の側で最初に置いた指。なければ null */
  drag(side) { for (const p of this.pt.values()) if (p.side === side) return { x: p.cx - p.x, y: p.cy - p.y, p }; return null; }
  release(s, t) { if (!this.held[s]) return; this.held[s] = false; this.fire('up', s, t); }
  fire(k, side, t) { this.on?.({ k, side, t }); }
}
