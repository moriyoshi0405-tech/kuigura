/** 道さがし。マスの道のり(map.js)を使い、次に向かう点を返す。 */
import { CELLS, clear, detour, DIRS, free, id, of, snap, steps, tx, ty, W, wx, wz } from './map.js';
const hyp = Math.hypot;
/** 幅のある体が、まっすぐ通れるか。 */
export function lane(a, b, r, crawl = false) { const dx = b.x - a.x, dz = b.z - a.z, d = hyp(dx, dz); if (d < 0.05) return true; const nx = (-dz / d) * r, nz = (dx / d) * r; if (crawl && steps(snap(a.x, a.z, true), snap(b.x, b.z, true), true) <= 1) return true; return clear(a.x + nx, a.z + nz, b.x + nx, b.z + nz) && clear(a.x - nx, a.z - nz, b.x - nx, b.z - nz); }
/** 目的の点へ行くための、次の一歩の点。field を渡すと、その道のり表(目的地から)を使う。 */
export function next(a, goal, r, o = {}) {
  if (lane(a, goal, r) && !(o.shut?.size && blocked(a, goal, o.shut))) return goal; const from = snap(a.x, a.z, o.crawl), to = snap(goal.x, goal.z, o.crawl); if (from === to) return goal; const f = o.shut?.size ? (o.field ??= detour(to, o.shut)) : null, d = (i) => (f ? f[i] : steps(to, i, o.crawl)); let i = from, best = null;
  if (d(i) === 255) return goal;
  for (let k = 0; k < 6 && i !== to; k++) { const [x, y] = of(i); let n = -1, nd = d(i); for (const [p, q] of DIRS) if (free(x + p, y + q, o.crawl)) { const j = id(x + p, y + q); if (d(j) < nd) { nd = d(j); n = j; } } if (n < 0) break; i = n; const c = { x: wx(of(i)[0]), z: wz(of(i)[1]) }; if (!best || lane(a, c, r, o.crawl)) best = c; else break; }
  return best ?? goal;
}
function blocked(a, b, shut) { const n = Math.ceil(hyp(b.x - a.x, b.z - a.z) / 0.8); for (let k = 1; k <= n; k++) if (shut.has(id(tx(a.x + ((b.x - a.x) * k) / n), ty(a.z + ((b.z - a.z) * k) / n)))) return true; return false; }
export const center = (i) => ({ x: wx(of(i)[0]), z: wz(of(i)[1]) });
/** 自分が化け物より先に着ける所だけを広げ、いちばん安全な行き先を選ぶ。 */
export function refuge(a, foes, shut, depth = 18, ratio = 1) {
  const from = snap(a.x, a.z), far = foes.map((f) => [snap(f.x, f.z, f.crawl), f.crawl]), dm = (i) => { let m = 254; for (const [t, c] of far) m = Math.min(m, steps(t, i, c)); return m; }, seen = new Map([[from, 0]]), q = [from]; let best = from, bs = -1e9;
  for (let k = 0; k < q.length; k++) {
    const i = q[k], g = seen.get(i), m = dm(i), hid = foes.every((f) => !clear(f.x, f.z, wx(i % W), wz(Math.floor(i / W)))), s = Math.min(m - g * ratio, 9) * 1.6 + m * 0.35 + (hid ? 4 : 0) + Math.min(g, 8) * 0.25 - (deg(i) < 2 ? 3 : 0); if (s > bs) { bs = s; best = i; } if (g >= depth) continue; const [x, y] = of(i);
    for (const [p, r] of DIRS) if (free(x + p, y + r)) { const j = id(x + p, y + r); if (seen.has(j) || shut?.has(j)) continue; const n = g + 1; if (dm(j) <= n * ratio) continue; seen.set(j, n); q.push(j); }
  }
  return { tile: best, score: bs };
}
const DEG = new Map(); export const deg = (i) => { let d = DEG.get(i); if (d === undefined) { const [x, y] = of(i); d = DIRS.filter(([a, b]) => free(x + a, y + b)).length; DEG.set(i, d); } return d; };
/** 逃げる人の行く手に、先に着ける場所をさがす(先回り)。 */
export function cutoff(me, prey, chaser, crawl, ratio) {
  const m = snap(me.x, me.z, crawl), p = snap(prey.x, prey.z), c = chaser ? snap(chaser.x, chaser.z) : -1, vx = prey.vx ?? 0, vz = prey.vz ?? 0, v = hyp(vx, vz); let best = -1, bs = -1e9;
  for (const i of CELLS) { const dp = steps(p, i); if (dp < 3 || dp > 15) continue; const dm = steps(m, i, crawl); if (dm * ratio >= dp - 0.5) continue; const x = wx(i % W) - prey.x, z = wz(Math.floor(i / W)) - prey.z, l = hyp(x, z) || 1, ahead = v > 0.5 ? (x * vx + z * vz) / l / v : 0, away = c >= 0 ? Math.min(6, steps(c, i) - dp) : 0, s = ahead * 5 + away * 1.1 - Math.abs(dp - 6) * 0.7 + (deg(i) >= 3 ? 2 : 0) - dm * 0.12; if (s > bs) { bs = s; best = i; } }
  return best;
}
