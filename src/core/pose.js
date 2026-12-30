/** 体のようすを短い文字にする。1 台が動かしている体を全部まとめて 1 本で送る。'<時刻>|<体>|<体>…'。時刻は試合の始まりからの ms。 */
const MODES = { free: 'f', wind: 'w', hit: 'h', miss: 'm', rush: 'r', leap: 'l', stagger: 'g', stun: 's', feed: 'e', hide: 'i', vat: 'v', hop: 'p', out: 'o', burst: 'b', ghost: 'y' }, BACK = Object.fromEntries(Object.entries(MODES).map(([k, v]) => [v, k]));
const c = (v) => Math.round(v * 100), fin = (v, m) => Number.isFinite(v) && Math.abs(v) <= m;
export function packBody(a, t0) { const k = a.act && a.act.t > t0 - 1e4 ? `${a.act.k}.${Math.round(a.act.t - t0)}.${c(a.act.x)}.${c(a.act.z)}.${c(a.act.yaw)}.${c(a.act.v)}.${a.act.n % 1000}` : ''; return `${a.id},${c(a.x)},${c(a.z)},${c(a.vx)},${c(a.vz)},${c(Math.atan2(Math.sin(a.yaw), Math.cos(a.yaw)))},${c(a.pitch)},${a.flags ?? 0},${MODES[a.mode] ?? 'f'},${a.vat ?? -1},${k}`; }
export const packAll = (list, now, t0) => `${Math.round(now - t0)}|${list.map((a) => packBody(a, t0)).join('|')}`;
export function readAll(s, t0) {
  if (typeof s !== 'string' || s.length > 1600) return null; const [ts, ...l] = s.split('|'), t = Number(ts); if (!/^-?\d{1,8}$/.test(ts)) return null; const out = [];
  for (const q of l.slice(0, 12)) {
    const f = q.split(','); if (f.length !== 11 || !/^[\w-]{1,64}$/.test(f[0])) continue; const n = f.slice(1, 8).map((v) => (/^-?\d{1,6}$/.test(v) ? Number(v) : NaN)), vat = /^-?\d{1,2}$/.test(f[9]) ? Number(f[9]) : NaN; if (!fin(n[0], 6000) || !fin(n[1], 6000) || !fin(n[2], 1500) || !fin(n[3], 1500) || !fin(n[4], 400) || !fin(n[5], 200) || !fin(n[6], 1023) || !BACK[f[8]] || !fin(vat, 40)) continue;
    let act = null; if (f[10]) { const g = f[10].split('.'), v = g.slice(1).map((e) => (/^-?\d{1,8}$/.test(e) ? Number(e) : NaN)); if (g.length === 7 && /^[a-z]$/.test(g[0]) && v.every(Number.isFinite) && fin(v[1], 6000) && fin(v[2], 6000) && fin(v[4], 900)) act = { k: g[0], t: v[0] + t0, x: v[1] / 100, z: v[2] / 100, yaw: v[3] / 100, v: v[4] / 100, n: v[5] }; }
    out.push({ id: f[0], t: t + t0, x: n[0] / 100, z: n[1] / 100, vx: n[2] / 100, vz: n[3] / 100, yaw: n[4] / 100, pitch: n[5] / 100, flags: n[6], mode: BACK[f[8]], vat, act });
  }
  return out;
}
export const LIGHT = 1, RUN = 2, PULL = 4, BUSY = 8, SALT = 16, HOLD = 32;
