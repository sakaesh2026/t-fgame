// ─────────────────────────────────────────────────────────────
//  track.js  400mトラックの寸法と座標（日本陸連／WA の標準トラック）
//  x: ホームストレートは x<0 側、インフィールドは中央
//  z: ホームストレートは +z 方向に走る。フィニッシュは z=+42.195
//  反時計回り（左手が内側）
// ─────────────────────────────────────────────────────────────
export const HALF = 42.195;            // 直線 84.39m の半分
export const KERB = 36.5;              // 縁石の半径
export const LANE = 1.22, LANES = 8;
export const FINISH_Z = HALF;
export const laneX = lane => -(KERB + (lane - .5) * LANE);         // 直線部でのレーン中央
export const measureR = lane => lane === 1 ? KERB + .30 : KERB + (lane - 1) * LANE + .20;
export const lapLen = lane => 4 * HALF + 2 * Math.PI * measureR(lane);

/** レーン lane を、フィニッシュラインから走る向きに d m 進んだ位置と向き */
export function at(lane, d, out = {}) {
  const r = measureR(lane), rc = KERB + (lane - .5) * LANE, L = lapLen(lane), arc = Math.PI * r, S = 2 * HALF;
  let s = ((d % L) + L) % L; out.curve = 0;
  if (s < arc) { const a = s / r; out.x = -rc * Math.cos(a); out.z = HALF + rc * Math.sin(a); out.yaw = a; out.curve = 1; }           // 第1・2曲走路
  else if (s < arc + S) { out.x = rc; out.z = HALF - (s - arc); out.yaw = Math.PI; }                                                 // バックストレート
  else if (s < 2 * arc + S) { const a = (s - arc - S) / r; out.x = rc * Math.cos(a); out.z = -HALF - rc * Math.sin(a); out.yaw = Math.PI + a; out.curve = 1; } // 第3・4曲走路
  else { out.x = -rc; out.z = -HALF + (s - 2 * arc - S); out.yaw = Math.PI * 2; }                                                    // ホームストレート
  return out;
}
/** 直線種目（100m・110mH）：スタートから d m の位置 */
export function straight(lane, len, d, out = {}) { out.x = laneX(lane); out.z = FINISH_Z - len + d; out.yaw = 0; out.curve = 0; return out; }
/** 4×100mリレー：スタートから p m（0〜400） */
export function relay(lane, p, out = {}) { return at(lane, lapLen(lane) - 400 + p, out); }
/** レーン lane をフィニッシュラインから q m 進んだ所は、1レーンでいうと何 m の所か（曲走路は角度でそろえる） */
export function norm(lane, q) { const r = measureR(lane), r1 = measureR(1), arc = Math.PI * r, S = 2 * HALF, L = lapLen(lane), n = Math.floor(q / L), s = q - n * L; return n * lapLen(1) + (s < arc ? s / r * r1 : s < arc + S ? Math.PI * r1 + s - arc : s < 2 * arc + S ? Math.PI * r1 + S + (s - arc - S) / r * r1 : 2 * Math.PI * r1 + S + s - 2 * arc - S); }
/** 1レーンの測定線から外側へ o m はなれた所を、フィニッシュラインから s m（1レーンの長さで）進んだ位置と向き */
export function open(s, o, out = {}) {
  const r = 36.8, rc = r + o, arc = Math.PI * r, S = 2 * HALF, L = 2 * arc + 2 * S; s = ((s % L) + L) % L; out.curve = 0;
  if (s < arc) { const a = s / r; out.x = -rc * Math.cos(a); out.z = HALF + rc * Math.sin(a); out.yaw = a; out.curve = 1; }
  else if (s < arc + S) { out.x = rc; out.z = HALF - (s - arc); out.yaw = Math.PI; }
  else if (s < 2 * arc + S) { const a = (s - arc - S) / r; out.x = rc * Math.cos(a); out.z = -HALF - rc * Math.sin(a); out.yaw = Math.PI + a; out.curve = 1; }
  else { out.x = -rc; out.z = -HALF + (s - 2 * arc - S); out.yaw = Math.PI * 2; }
  return out;
}
