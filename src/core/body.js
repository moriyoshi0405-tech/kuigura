/** 体の動き: 円と、壁のマス・桶・倒れた樽。描画は使わない。 */
import { at, free, T, tx, ty, VATS, VAT_R, wx, wz, id, BELL } from './map.js';

const near = new Map(); VATS.forEach((v, i) => { for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const k = v.tile + a + b * 41; if (!near.has(k)) near.set(k, []); near.get(k).push(i); } });
/** 円 p(半径 r)を (dx,dz) だけ動かす。壁にそってすべる。shut: 通れないマス(倒れた樽)、skip: 当たらない桶。ぶつかって動けなかった長さを返す。 */
export function move(p, dx, dz, r, o = {}) {
  const len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / 0.16)), x0 = p.x, z0 = p.z; const inside = o.shut?.has(id(tx(p.x), ty(p.z)));
  for (let k = 0; k < n; k++) { p.x += dx / n; p.z += dz / n; push(p, r, o, inside); }
  return Math.max(0, len - Math.hypot(p.x - x0, p.z - z0));
}
function push(p, r, o, inside) {
  for (let pass = 0; pass < 2; pass++) {
    const a = tx(p.x), b = ty(p.z);
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
      const u = a + i, v = b + j, stop = !free(u, v, o.crawl) || (!inside && o.shut?.has(id(u, v))); if (!stop) continue;
      const h = T / 2, cx = Math.max(wx(u) - h, Math.min(wx(u) + h, p.x)), cz = Math.max(wz(v) - h, Math.min(wz(v) + h, p.z)); let ex = p.x - cx, ez = p.z - cz, d = Math.hypot(ex, ez);
      if (d >= r) continue; if (d < 1e-6) { ex = p.x - wx(u); ez = p.z - wz(v); if (Math.abs(ex) > Math.abs(ez)) p.x = wx(u) + Math.sign(ex || 1) * (h + r); else p.z = wz(v) + Math.sign(ez || 1) * (h + r); continue; } p.x = cx + (ex / d) * r; p.z = cz + (ez / d) * r;
    }
    for (const i of near.get(id(tx(p.x), ty(p.z))) ?? []) { if (i === o.skip) continue; const v = VATS[i], ex = p.x - v.x, ez = p.z - v.z, d = Math.hypot(ex, ez), m = VAT_R + r * 0.85; if (d < m && d > 1e-6) { p.x = v.x + (ex / d) * m; p.z = v.z + (ez / d) * m; } }
    { const ex = p.x - BELL.x, ez = p.z - BELL.z, d = Math.hypot(ex, ez), m = BELL.r + r; if (d < m) { const k = d > 1e-6 ? d : 1; p.x = BELL.x + ((d > 1e-6 ? ex : 1) / k) * m; p.z = BELL.z + (ez / k) * m; } }
  }
}
export const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
/** 向きを、決まった速さまでで近づける。 */
export const face = (p, yaw, rate, dt) => { const d = turn(p.yaw, yaw), m = rate * dt; p.yaw += Math.max(-m, Math.min(m, d)); };
