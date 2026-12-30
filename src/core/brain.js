/** コンピューターの頭脳。化け物どうしは「見たこと」を分け合い、追う・先回り・待ち伏せを分担する。 */
import { BARRELS, BELL, BOARD, CELLS, clear, id, of, SHRINES, snap, SPOTS, steps, tileOf, VATS, wx, wz } from './map.js';
import { center, cutoff, deg, next, refuge } from './nav.js';
import { turn } from './body.js';
import { tileVat } from './actor.js';
const hyp = Math.hypot, STILL = { mx: 0, mz: 0, yaw: 0, run: false }, dist = (a, b) => hyp(a.x - b.x, a.z - b.z);

/** 化け物ぜんぶで分け合う記憶。 */
export class Pack {
  constructor() { this.intel = new Map(); this.noises = []; }
  tell(r, now, seen) { const o = this.intel.get(r.id); this.intel.set(r.id, { id: r.id, x: r.x, z: r.z, vx: r.vx ?? 0, vz: r.vz ?? 0, t: now, seen: seen || (o?.seen && now - o.t < 1200), first: o && now - o.t < 9000 ? o.first : now }); }
  noise(x, z, range, t) { this.noises.push({ x, z, range, t }); if (this.noises.length > 12) this.noises.shift(); }
  /** 覚えている獲物。forget 秒より古いものと、もう逃げていない人は忘れる。 */
  fresh(w, forget) { return [...this.intel.values()].filter((q) => w.now - q.t < forget * 1000 && w.st.live(q.id, w.now)); }
}
export class MonsterBrain {
  constructor(a, pack, rnd) { this.a = a; this.pack = pack; this.rnd = rnd; this.t = 0; this.goal = null; this.prey = null; this.plan = 'roam'; this.stuck = 0; this.last = { x: a.x, z: a.z }; this.side = 0; this.heardT = 0; this.wait = 0; this.vatT = 0; this.out = { ...STILL }; }
  /** @param {object} w { now, st, cfg, runners, monsters, shut, lv } */
  think(dt, w) {
    const a = this.a, L = w.cfg.brain.level[w.lv], now = w.now, solo = w.st.n; this.t -= dt; if (this.t <= 0) { this.t = L.think * (0.8 + this.rnd() * 0.4) + (solo === 1 ? 0.12 : 0); this.sense(w, L); this.decide(w, L); }
    const p = this.prey ? w.runners.find((r) => r.id === this.prey.id) : null, sees = p && w.st.live(p.id, now) && clear(a.x, a.z, p.x, p.z) && dist(a, p) < 24; if (sees && this.plan !== 'lurk') this.goal = { x: p.x + (p.vx ?? 0) * 0.15, z: p.z + (p.vz ?? 0) * 0.15 };
    const o = { mx: 0, mz: 0, yaw: a.yaw, run: this.plan !== 'roam' && this.plan !== 'lurk', hit: false, pow: false, sniff: false };
    if (a.mode === 'vat' || a.mode === 'hide' || a.mode === 'hop') return this.lurk(w, o, L);
    if (this.goal && dist(a, this.goal) > 0.5) { const n = next(a, this.goal, a.m.r * 0.9, { crawl: a.k === 's' }); let x = n.x - a.x, z = n.z - a.z; const d = hyp(x, z) || 1; if (this.side > 0) { this.side -= dt; const s = this.turnSide; [x, z] = [x * 0.3 - z * s, z * 0.3 + x * s]; } o.mx = x / (hyp(x, z) || 1); o.mz = z / (hyp(x, z) || 1); this.jam(dt, w); if (d < 0.4 && n !== this.goal) o.mx *= 0.6; } else if (this.plan === 'roam' || this.plan === 'check') this.goal = null;
    if (sees && a.mode === 'free') { const d = dist(a, p); if (d < 1.5) { o.mx = ((p.x - a.x) / (d || 1)) * 0.4; o.mz = ((p.z - a.z) / (d || 1)) * 0.4; } this.strike(w, p, o, L); }
    if (this.plan === 'hide' && a.k === 'o' && !sees && tileVat(a) >= 0 && now > a.powerAt - 0 && a.mode === 'free') { o.pow = true; o.mx = o.mz = 0; }
    return o;
  }
  jam(dt, w) { this.stuck += dt; if (this.stuck < 0.9) return; const d = dist(this.a, this.last); this.last = { x: this.a.x, z: this.a.z }; this.stuck = 0; if (d < 0.35 && this.a.mode === 'free' && this.a.smashT === 0) { this.side = 0.55; this.turnSide = this.rnd() < 0.5 ? -1 : 1; if (this.plan === 'roam') this.goal = null; } }
  strike(w, p, o, L) {
    const a = this.a, d = dist(a, p), off = Math.abs(turn(a.yaw, Math.atan2(p.x - a.x, p.z - a.z))), away = ((p.vx ?? 0) * Math.sin(a.yaw) + (p.vz ?? 0) * Math.cos(a.yaw)), m = a.m, reach = m.reach + m.dash + a.speed * 0.92 * m.wind - Math.max(0, away) * (m.wind + m.hit * 0.6);
    if (d < Math.max(1.3, reach * 0.94) && off < 0.42) { o.hit = true; return; } if (w.now < a.powerAt) return;
    if (a.k === 'n' && d > 5 && d < 13 && off < 0.16 && a.speed > 3 && this.rnd() < 0.10) o.pow = true; if (a.k === 's' && d > 2.4 && d < 4.4 - Math.max(0, away) * 0.25 && off < 0.2) o.pow = true;
  }
  sense(w, L) {
    const a = this.a, c = w.cfg.brain, now = w.now, dim = w.st.n === 1 ? 0.82 : 1, far = L.see * dim, ear = L.hear * dim * (a.mode === 'vat' ? 1.1 : 1), here = snap(a.x, a.z, true);
    for (const r of w.runners) { if (!w.st.live(r.id, now)) continue; const d = dist(a, r), ang = Math.abs(turn(a.yaw, Math.atan2(r.x - a.x, r.z - a.z))), range = (r.light ? c.lit : c.see) * far; if (a.mode !== 'vat' && d < range && (ang < 1.15 || d < c.behind) && clear(a.x, a.z, r.x, r.z)) { this.pack.tell(r, now, true); continue; } const way = steps(here, snap(r.x, r.z), true) * 2.4, loud = r.speed > 3.6 ? w.cfg.runner.loud : r.speed > 1 ? w.cfg.runner.hush : 0; if (way < loud * ear && now > (this.earT ?? 0)) { this.earT = now + 900; this.pack.tell({ ...r, x: r.x + (this.rnd() - 0.5) * 4, z: r.z + (this.rnd() - 0.5) * 4, vx: 0, vz: 0 }, now, false); } }
    for (const n of this.pack.noises) if (n.t > this.heardT && now - n.t < 3000) { this.heardT = n.t; if (steps(here, snap(n.x, n.z), true) * 2.4 < n.range * (0.8 + L.hear * 0.2)) this.noise = { x: n.x, z: n.z, t: now }; }
  }
  decide(w, L) {
    const a = this.a, now = w.now, here = snap(a.x, a.z, true), crawl = a.k === 's', known = this.pack.fresh(w, L.forget), way = (q) => steps(here, snap(q.x, q.z), crawl); let best = null, bs = 1e9; for (const q of known) { const crowd = w.monsters.filter((m) => m !== a && m.brain?.prey?.id === q.id && m.k === a.k).length, s = way(q) + crowd * 6 + (q.id === this.prey?.id ? -3 : 0) + (now - q.t) / 1000; if (s < bs) { bs = s; best = q; } }
    if (best && !this.prey && best.seen && a.mode === 'free' && now > a.callAt && way(best) > 4 && this.rnd() < 0.7) a.call(now);
    this.prey = best; if (a.mode === 'vat' || a.mode === 'hop') return;
    if (best) {
      const d = way(best), chaser = w.monsters.find((m) => m !== a && m.k === 'n') ?? w.monsters.find((m) => m !== a);
      if (a.k === 's' && d > 4 && (chaser || d > 7)) { const i = cutoff(a, best, chaser, true, w.cfg.runner.run / (a.m.run * a.pace) * 0.92); if (i >= 0) { this.plan = 'flank'; this.goal = center(i); return; } }
      if (a.k === 'o' && d > 9) { this.plan = 'hide'; this.goal = this.nearVat(w, a); return; }
      this.plan = 'hunt'; const q = snap(best.x, best.z); this.goal = d <= 1 && !clear(a.x, a.z, best.x, best.z) ? center(q) : { x: best.x + best.vx * 0.3, z: best.z + best.vz * 0.3 }; if (d <= 1 && now - best.t > 900) { this.pack.intel.delete(best.id); this.goal = this.beyond(best, w); this.plan = 'check'; } return;
    }
    if (this.noise && now - this.noise.t < 14000) { this.plan = 'check'; this.goal = { x: this.noise.x, z: this.noise.z }; if (dist(a, this.noise) < 2) this.noise = null; return; }
    if (a.k === 'o') { this.plan = 'hide'; this.goal = this.nearVat(w, a); return; }
    if (this.plan !== 'roam' && this.plan !== 'check') { this.plan = 'roam'; this.goal = null; } if (!this.goal || dist(a, this.goal) < 1.4) { this.plan = 'roam'; this.goal = this.stroll(w); }
  }
  /** 見失った所の、もう少し先。 */
  beyond(q, w) { const v = hyp(q.vx, q.vz), t = snap(q.x, q.z); let b = t, s = -1e9; for (const i of CELLS) { const d = steps(t, i); if (d < 3 || d > 7) continue; const x = wx(i % 41) - q.x, z = wz(Math.floor(i / 41)) - q.z, k = (v > 0.3 ? ((x * q.vx + z * q.vz) / v / (hyp(x, z) || 1)) * 4 : 0) + this.rnd() * 2; if (k > s) { s = k; b = i; } } return center(b); }
  /** 見回りの行き先。半分は人のいるあたりへ寄り、残りは名札のまわり。 */
  stroll(w) {
    const live = w.runners.filter((r) => w.st.live(r.id, w.now)), k = this.rnd(), a = this.a, here = snap(a.x, a.z, true); if (w.st.bellAt) return center(w.st.exit.tile); let t; if (live.length && k < (w.st.n === 1 ? 0.35 : 0.30)) t = snap(live[Math.floor(this.rnd() * live.length)].x, live[Math.floor(this.rnd() * live.length)].z); else { const g = w.st.tags.filter((q) => q.st === 'wall'); t = g.length && !w.st.ready ? SPOTS[g[Math.floor(this.rnd() * g.length)].spot].tile : id(20, 17); }
    const lo = w.st.n === 1 ? 5 : 3, c = CELLS.filter((i) => { const d = steps(t, i); return d >= lo && d <= lo + 6 && steps(here, i, true) > 5; }); return center(c.length ? c[Math.floor(this.rnd() * c.length)] : t);
  }
  /** 待ち伏せに向く桶の点数。人の行き先の近くほど高い。 */
  rate(w, i) { const v = VATS[i], live = w.runners.filter((r) => w.st.live(r.id, w.now)); let s = 0; const near = Math.min(...live.map((r) => dist(r, v)), 99), seen = live.some((r) => dist(r, v) < 15 && clear(r.x, r.z, v.x, v.z)); if (near < 6 || seen) s -= 14; for (const r of live) { const d = steps(v.tile, snap(r.x, r.z)); s -= Math.abs(Math.min(d, 24) - 8) * 0.25; } if (w.st.bellAt) s -= steps(v.tile, w.st.exit.tile) * 0.9; else if (w.st.ready) s -= steps(v.tile, id(20, 17)) * 0.9; else { let b = 99; for (const g of w.st.tags) if (g.st === 'wall' || g.st === 'floor') b = Math.min(b, steps(v.tile, tileOf(g.x, g.z)) + (live.length ? Math.min(...live.map((r) => steps(snap(r.x, r.z), tileOf(g.x, g.z)))) * 0.25 : 0)); s -= b * 0.8; } return s; }
  bestVat(w) { let b = -1, s = -1e9; VATS.forEach((v, i) => { const q = this.rate(w, i) + this.rnd() * 3; if (q > s) { s = q; b = i; } }); return b; }
  nearVat(w, a) { const h = snap(a.x, a.z); let b = 0, s = 1e9; VATS.forEach((v, i) => { const d = steps(h, v.tile); if (d < s) { s = d; b = i; } }); const v = VATS[b], c = center(v.tile); const x = c.x - v.x, z = c.z - v.z, l = hyp(x, z) || 1; return { x: v.x + (x / l) * 0.98, z: v.z + (z / l) * 0.98 }; }
  lurk(w, o, L) {
    const a = this.a, now = w.now; if (a.mode !== 'vat') { this.vatT = now; return o; } this.plan = 'lurk'; let near = null, d = 99; for (const r of w.runners) if (w.st.live(r.id, now) && clear(a.x, a.z, r.x, r.z)) { const q = dist(a, r); if (q < d) { d = q; near = r; } }
    if (near && now - this.vatT > 700) { const to = Math.atan2(near.x - a.x, near.z - a.z); if (d < 2.75) { a.yaw = to; o.yaw = to; o.hit = true; this.pack.tell(near, now, true); return o; } if (d < 5.5 && ((near.vx ?? 0) * (near.x - a.x) + (near.vz ?? 0) * (near.z - a.z)) > 0.5 && now - this.vatT > 2500) { o.mx = (near.x - a.x) / d; o.mz = (near.z - a.z) / d; a.burst = now + w.cfg.power.vat.burst * 1000; this.pack.tell(near, now, true); return o; } if (d < 9) this.vatT = Math.max(this.vatT, now - 6000); }
    if (now - this.vatT > (w.st.n === 1 ? 13000 : 9000) && now >= a.powerAt && !(near && d < 11)) { const h = this.rate(w, tileVat(a) >= 0 ? tileVat(a) : 0), b = this.bestVat(w); if (this.rate(w, b) > h + 2) o.pow = true; else this.vatT = now - 5000; }
    return o;
  }
}

/** コンピューターの仲間。名札をさがし、逃げ、助け、鐘を鳴らす。 */
export class RunnerBrain {
  constructor(a, team, rnd, o = {}) { this.a = a; this.team = team; this.rnd = rnd; this.t = 0; this.goal = null; this.act = false; this.why = ''; this.flee = 0; this.wary = o.wary ?? 1; this.react = o.react ?? 0.3; this.last = { x: a.x, z: a.z, t: 0 }; this.yaw = a.yaw; this.side = 0; this.alarm = 0; team.goals ??= new Map(); team.known ??= new Set(); team.seen ??= new Set(); }
  think(dt, w) {
    const a = this.a, now = w.now, st = w.st, r = st.runners.get(a.id); this.t -= dt; if (this.t <= 0) { this.t = 0.2 + this.rnd() * 0.12; this.look(w); this.choose(w, r); }
    const o = { mx: 0, mz: 0, yaw: this.yaw, pitch: 0, run: this.flee > 0 ? this.dash : this.hurry, act: false, salt: false, light: false };
    if (r.salt && this.foe && dist(a, this.foe) < 3.2 && this.foe.mode !== 'stun' && clear(a.x, a.z, this.foe.x, this.foe.z) && now > this.alarm + this.react * 1000) { o.yaw = Math.atan2(this.foe.x - a.x, this.foe.z - a.z); this.yaw = o.yaw; o.salt = true; return o; }
    if (this.goal) { const d = dist(a, this.goal); if (d > (this.stop ?? 0.5)) { const n = next(a, this.goal, 0.34, { shut: w.shut }), e = dist(a, n) || 1; let x = (n.x - a.x) / e, z = (n.z - a.z) / e; if (this.side > 0) { this.side -= dt; [x, z] = [x * 0.3 - z * this.turnSide, z * 0.3 + x * this.turnSide]; } for (const q of w.runners) if (q.id !== a.id) { const l = dist(a, q); if (l < 0.7 && l > 0.01) { const k = (0.7 - l) * 0.9, s = a.id > q.id ? 1 : -1; x += ((a.x - q.x) / l) * k - ((a.z - q.z) / l) * k * s; z += ((a.z - q.z) / l) * k + ((a.x - q.x) / l) * k * s; } } const l = hyp(x, z) || 1; o.mx = x / l; o.mz = z / l; this.yaw += turn(this.yaw, Math.atan2(o.mx, o.mz)) * Math.min(1, dt * 8); o.yaw = this.yaw; if (now - this.last.t > 900) { if (hyp(a.x - this.last.x, a.z - this.last.z) < 0.35) { this.side = 0.5; this.turnSide = this.rnd() < 0.5 ? 1 : -1; } this.last = { x: a.x, z: a.z, t: now }; } } else this.last.t = now; }
    const c = a.ctx; if (c && (this.flee <= 0 || c.k === 'barrel')) o.act = c.k === 'barrel' ? this.flee > 0 && this.foe && dist(a, this.foe) < 9 && dist(a, this.foe) > 2 && this.behind(w) : true; if (this.flee > 0) this.flee -= dt; if (o.act && c.k !== 'barrel' && c.k !== 'bell') { o.mx = o.mz = 0; } if (c?.k === 'bell' && this.flee <= 0) { o.act = true; o.mx = o.mz = 0; } return o;
  }
  behind(w) { const a = this.a, f = this.foe; return (a.vx * (a.x - f.x) + a.vz * (a.z - f.z)) > 0; }
  look(w) {
    const a = this.a, now = w.now, here = snap(a.x, a.z); let foe = null, d = 1e9; this.foes = [];
    for (const m of w.monsters) { if (m.hidden || m.mode === 'stun' || m.mode === 'feed') { if (m.hidden || dist(a, m) > 4) continue; } const q = dist(a, m), way = steps(snap(m.x, m.z, true), here, m.k === 's') * 2.4, sees = q < 24 && clear(a.x, a.z, m.x, m.z) && (Math.abs(turn(this.yaw, Math.atan2(m.x - a.x, m.z - a.z))) < 1.5 || q < 6), hears = way < (m.speed > 3.5 ? 15 : 8); if (sees || hears) { this.foes.push({ x: m.x, z: m.z, crawl: m.k === 's', way, sees, k: m.k, mode: m.mode, speed: m.speed }); const s = Math.min(way, q * 1.4); if (s < d) { d = s; foe = m; } } }
    if (foe && !this.foe) this.alarm = now; this.foe = foe; this.near = d;
    w.st.tags.forEach((t, i) => { if ((t.st === 'wall' || t.st === 'floor') && !this.team.known.has(i) && (steps(here, tileOf(t.x, t.z)) <= 5 || (dist(a, t) < 13 && clear(a.x, a.z, t.x * 0.98, t.z * 0.98)))) this.team.known.add(i); }); SPOTS.forEach((s, i) => { if (!this.team.seen.has(i) && dist(a, s) < 6 && steps(here, s.tile) < 5) this.team.seen.add(i); });
  }
  choose(w, r) {
    const a = this.a, now = w.now, st = w.st, here = snap(a.x, a.z); this.stop = 0.5; this.hurry = false; const L = 13 * this.wary, hot = this.foe && now > this.alarm + this.react * 1000 && (this.near < L || this.foes.some((f) => f.sees && f.speed > 3.2 && f.way < 22));
    if (hot) { const m = this.foes.filter((f) => f.way < 26), b = [1, 0.7, 0.35, 0.05].reduce((v, k) => (v && v.tile !== here ? v : refuge(a, m, w.shut, 18, k)), null); this.goal = b.tile === here && this.near < 4 && this.foe ? { x: a.x + (a.x - this.foe.x) * 2, z: a.z + (a.z - this.foe.z) * 2 } : center(b.tile); this.flee = this.near < 12 || this.foes.some((f) => f.sees && f.speed > 3.2) ? 1.0 : 0; this.dash = this.near < 8.5 || this.foes.some((f) => f.sees && f.speed > 3 && f.way < 17); this.why = 'flee'; this.team.goals.delete(a.id); if (st.open(now) && steps(here, st.exit.tile) < Math.min(...m.map((f) => steps(snap(f.x, f.z), st.exit.tile)))) { this.goal = { x: st.exit.wx, z: st.exit.wz }; this.stop = 0; } return; }
    const go = (p, why, stop = 0.8, key = why) => { this.goal = { x: p.x, z: p.z }; this.why = why; this.stop = stop; this.team.goals.set(a.id, key); }, free = (key) => ![...this.team.goals].some(([k, v]) => k !== a.id && v === key && st.up(k)), way = (p) => steps(here, snap(p.x, p.z));
    if (st.bellAt) { this.hurry = true; const e = st.exit; if (st.open(now)) return go({ x: e.wx, z: e.wz }, 'exit', 0); return go(center(e.tile), 'exit', 1.2); }
    if (r.names.length) { const s = [...SHRINES, BOARD].sort((p, q) => way(p) - way(q))[0]; this.hurry = a.stam > 0.6; return go(s, 'revive', 1.2); }
    let nm = null; for (const v of st.runners.values()) { const n = st.nameAt(v.id, now); if (n && free(`n${v.id}`)) { const q = way(n) + this.risk(n, w) * 1.5; if (!nm || q < nm.q) nm = { q, n, v }; } } if (nm && nm.q < 40) { this.hurry = a.stam > 0.7; return go(nm.n, 'name', 0.9, `n${nm.v.id}`); }
    if (st.ready) return dist(a, BELL) < 2.6 ? go(a, 'bell', 0.3) : go({ x: Math.sin(a.id.charCodeAt(a.id.length - 1) * 2) * 2.1, z: Math.cos(a.id.charCodeAt(a.id.length - 1) * 2) * 2.1 }, 'bell', 0.7);
    const left = st.tags.map((t, i) => ({ t, i })).filter(({ t }) => t.st === 'wall' || t.st === 'floor'), mine = left.filter(({ i }) => this.team.known.has(i) && free(`t${i}`)).map((q) => ({ ...q, d: way(q.t) + this.risk(q.t, w) * 1.2 })).sort((p, q) => p.d - q.d)[0];
    if (r.tags.length && (r.tags.length >= w.cfg.runner.carry || !left.length || way(BOARD) < 5 || (r.tags.length > 1 && (!mine || way(BOARD) < mine.d)))) return go({ x: BOARD.x + ((a.id.charCodeAt(a.id.length - 1) % 3) - 1) * 0.9, z: BOARD.z + 1.1 }, 'hang', 0.9);
    if (!r.salt) for (let k = 0; k < SHRINES.length; k++) if (now >= st.salt[k] && way(SHRINES[k]) < 7 && free(`s${k}`)) return go(SHRINES[k], 'salt', 1.0, `s${k}`);
    if (mine && r.tags.length < w.cfg.runner.carry) return go(mine.t, 'tag', 0.95, `t${mine.i}`);
    if (!left.length) return go({ x: 1.8, z: 2.4 }, 'wait', 0.8);
    let e = null; SPOTS.forEach((s, i) => { if (this.team.seen.has(i) || !free(`e${i}`)) return; const h = steps(s.tile, id(20, 17)); if (h > w.cfg.match.near[st.n] || h <= 6) return; const q = way(s) + this.risk(s, w) * 1.4 + ((i * 13 + a.id.charCodeAt(a.id.length - 1) * 7) % 5) * 0.8; if (!e || q < e.q) e = { q, s, i }; }); if (e) return go(e.s, 'seek', 2.2, `e${e.i}`); this.team.seen.clear();
  }
  /** その場所が、いま見えている化け物に近いほど大きい。 */
  risk(p, w) { let r = 0; for (const f of this.foes ?? []) r += Math.max(0, 11 - steps(snap(f.x, f.z), snap(p.x, p.z))); return r; }
}
