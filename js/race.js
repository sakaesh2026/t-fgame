// ─────────────────────────────────────────────────────────────
//  race.js  トラックを回る種目（競歩・800m）に共通：ゴール後のリプレイと写真判定
// ─────────────────────────────────────────────────────────────
import { Event, V, M, smooth, clamp } from './event.js';
import { photoFinish } from './photo.js';
import { FINISH_Z, laneX } from './track.js';
export class RoundRace extends Event {
  /** 先頭がゴールした前後だけを残して記録を止める（長い種目でも、最初のゴールをあとで再生できるように） */
  keepFinish(t) { if (this.recStop) return; if (this.firstT == null) { if (this.racers.some(r => r.S.d >= this.len)) this.firstT = t; } else if (t > this.firstT + 2.4) this.recStop = true; }
  closing(rows) { this.fr = rows; }
  ending() { if (this.onair || this.endT && this.t - this.endT < 2.8) return; this.ui.clean(); this.tidy?.(); this.startShow(() => this.finishUp(true)); }
  async finishUp(photo) {
    this.view = 'tv'; this.app.showResult(this, this.fr); const ok = this.fr.filter(r => r.rec != null); if (!photo || !ok.length) return; const recs = ok.map(r => ({ t: this.tGun + r.raw, name: r.name, me: r.id === this.net.id }));
    const cv = await photoFinish(this.app, this, { t0: this.tGun + ok[0].raw - .06, t1: 1e9, place: (r, s) => this.place(r, s), line: { x: laneX(4.5), z: FINISH_Z }, recs }).catch(e => (console.warn(e), null)); if (cv && !this.gone && this.ui.name === 'result') { this.app.lastPhoto = cv; this.ui.photo(cv, `写真判定　1着 ${ok[0].name} ${this.recText(ok[0].rec)}`); }
  }
}
export { V, M, smooth, clamp };
