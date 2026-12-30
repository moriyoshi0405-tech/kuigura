/**
 * 1 回の試合の進み。「したこと」を 1 行ずつ並べた帳面を、全員が同じ順に読み、同じ答えになる。
 * 乱数と時計は使わない(時刻は行の中に書いてある)。1 行 = '<種類>:<だれ>:<いつ>:<ほか>'
 *   p 名札を取る(番号)  h 名札を掛ける  c 喰われた(化け物,x,z)  n 落ちた名を拾う(だれの)  r 名を返す(だれの,神棚の番号 -1 は名札掛け)
 *   g 時がたって自力でもどる(神棚)  b 樽をくずす(番号)  k 樽をこわす(番号)  a 塩を取る(神棚)  z 塩をまく(ひるんだ化け物…)  B 鐘  e 外へ出た  l 抜けた人をコンピューターが引きつぐ  j コンピューターの役を人が代わる  x 時間切れ
 */
import { BARRELS, EXITS, layout, SHRINES, SPOTS, steps, tileOf, id, wx, wz, of, SPAWN } from './map.js';
const ROW = /^([phcnrbkazBeljxg]):([\w-]{1,64}):(\d{1,14}):([\w,.-]{0,90})$/, int = (v) => (/^-?\d{1,6}$/.test(v ?? '') ? Number(v) : NaN);
export const pack = (type, by, t, ...rest) => `${type}:${by}:${Math.round(t)}:${rest.map((v) => (typeof v === 'number' ? Math.round(v) : v)).join(',')}`;
/** 部屋に書かれた試合の決まりを、疑って読む。 @returns {object|null} */
export function readMeta(m) {
  if (!m || typeof m !== 'object' || !Number.isFinite(m.t) || m.t <= 0) return null; const ok = (s) => typeof s === 'string' && /^[\w-]{1,64}$/.test(s), run = Object.values(m.run ?? {}).filter(ok).slice(0, 8), mon = Object.values(m.mon ?? {}).filter((q) => q && 'nso'.includes(q.k) && q.k.length === 1 && (q.by === '' || ok(q.by))).slice(0, 3).map((q) => ({ k: q.k, by: q.by }));
  return run.length && mon.length ? { id: Math.floor(m.t), t: Math.floor(m.t), seed: Number.isInteger(m.seed) ? m.seed >>> 0 : 1, lv: [0, 1, 2].includes(m.lv) ? m.lv : 1, run: [...new Set(run)], mon } : null;
}
export class State {
  /** @param {object} cfg CONFIG @param {object} meta readMeta の答え */
  constructor(cfg, meta) {
    this.cfg = cfg; this.meta = meta; const n = meta.run.length, c = cfg.match; this.n = n; this.lay = layout(meta.seed, c, n); this.start = meta.t; this.spare = c.spare[n]; this.spareUsed = 0; this.need = Math.ceil(n / 2); this.bellAt = 0; this.over = null; this.rows = 0;
    this.runners = new Map(meta.run.map((r, i) => [r, { id: r, i, st: 'up', t: meta.t, since: 0, cpu: /^c\d$/.test(r), by: /^c\d$/.test(r) ? '' : r, tags: [], names: [], salt: false, name: null, got: 0, saved: 0, thrown: 0, falls: 0, outAt: 0 }]));
    this.monsters = meta.mon.map((m, i) => ({ id: `m${i}`, k: m.k, by: m.by, eaten: 0, stun: 0 })); this.tags = this.lay.tags.map((s) => ({ st: 'wall', spot: s, x: SPOTS[s].x, z: SPOTS[s].z, by: '' }));
    this.barrels = this.lay.barrels.map((b) => ({ b, tile: BARRELS[b].tile, st: 0, t: 0 })); this.salt = SHRINES.map(() => 0);
  }
  get hung() { let k = 0; for (const t of this.tags) if (t.st === 'hung') k++; return k; }
  get ready() { return this.hung >= this.tags.length; }
  get exit() { return EXITS[this.lay.exit]; }
  /** その端末の人が受け持っている役。逃げる人の id か、化け物の番号。 */
  seat(uid) { return uid ? [...this.runners.values()].find((r) => r.by === uid)?.id ?? this.monsters.find((m) => m.by === uid)?.id ?? '' : ''; }
  up(id) { return this.runners.get(id)?.st === 'up'; }
  /** その人が今、動けて、つかまえられる状態か(もどった直後は少しのあいだ守られる)。 */
  live(id, now) { const r = this.runners.get(id); return !!r && r.st === 'up' && now >= r.since; }
  standing() { let k = 0; for (const r of this.runners.values()) if (r.st === 'up') k++; return k; }
  /** 落ちている名札の場所。長く拾われないと、水に流されて、大蔵に近い場所へ移る。 */
  nameAt(id, now) { const r = this.runners.get(id), n = r?.name; if (r?.st !== 'down' || !n || n.by) return null; if (now - n.t < this.cfg.match.float * 1000) return n; const s = SPOTS[this.floatTo(r, n)]; return { ...n, x: s.x, z: s.z, moved: true }; }
  floatTo(r, n) { const from = tileOf(n.x, n.z), home = id(20, 17); let best = 0, bs = 1e9; SPOTS.forEach((s, i) => { const d = steps(s.tile, home), f = steps(s.tile, from), q = Math.abs(d - 9) + (f < 10 ? 20 - f : 0) + ((i * 7 + r.i * 5 + r.falls * 3) % 9) * 0.7; if (q < bs) { bs = q; best = i; } }); return best; }
  /** 今、樽でふさがっているマス。 */
  shut(now) { const s = new Set(), last = this.cfg.barrelLast * 1000; for (const b of this.barrels) if (b.st === 1 && now - b.t < last) s.add(b.tile); return s; }
  /** 出口が開いたか。 */
  open(now) { return this.bellAt > 0 && now >= this.bellAt + this.cfg.match.open * 1000; }
  closing() { return this.bellAt ? this.bellAt + (this.cfg.match.open + this.cfg.match.escape) * 1000 : this.start + this.cfg.match.limit * 1000; }
  awake(now) { return now - this.start > this.cfg.match.length * 1000; }
  /** 帳面の 1 行を読む。起きたことを返す(効かなかった行は空)。 */
  apply(row) {
    this.rows++; const m = ROW.exec(typeof row === 'string' ? row : ''); if (!m || this.over) return []; const [, type, by, ts, rest] = m, t = Number(ts), a = rest.split(','), r = this.runners.get(by), out = [], say = (e) => out.push({ by, t, ...e }), up = r?.st === 'up';
    if (type === 'p') { const i = int(a[0]), g = this.tags[i]; if (!up || !g || (g.st !== 'wall' && g.st !== 'floor') || r.tags.length >= this.cfg.runner.carry) return []; g.st = 'held'; g.by = by; r.tags.push(i); say({ type: 'tag', i }); }
    else if (type === 'h') { if (!up || !r.tags.length) return []; const l = r.tags.splice(0); for (const i of l) { this.tags[i].st = 'hung'; this.tags[i].by = by; } r.got += l.length; say({ type: 'hang', n: l.length, ready: this.ready }); }
    else if (type === 'c') { const mo = this.monsters.find((q) => q.id === a[0]), x = int(a[1]) / 100, z = int(a[2]) / 100; if (!up || !mo || !Number.isFinite(x + z) || t < r.since - 300) return []; mo.eaten++; mo.fedAt = t; r.falls++; this.drop(r, x, z, t); r.salt = false; r.t = t; if (this.bellAt) { r.st = 'out'; r.name = null; } else { r.st = 'down'; r.name = { x, z, t, by: '' }; } say({ type: 'caught', m: mo.id, x, z, out: r.st === 'out' }); this.settle(t, out); }
    else if (type === 'n') { const v = this.runners.get(a[0]); if (!up || v?.st !== 'down' || !v.name || v.name.by) return []; v.name.by = by; r.names.push(v.id); say({ type: 'name', who: v.id }); }
    else if (type === 'r') { const v = this.runners.get(a[0]), k = int(a[1]); if (!up || v?.st !== 'down' || !r.names.includes(v.id)) return []; r.names = r.names.filter((q) => q !== v.id); r.saved++; this.wake(v, t, k); say({ type: 'saved', who: v.id }); }
    else if (type === 'g') { if (r?.st !== 'down' || this.bellAt || t < r.t + this.cfg.match.self * 1000 - 500 || !SHRINES[int(a[0])]) return []; for (const v of this.runners.values()) v.names = v.names.filter((q) => q !== r.id); this.wake(r, t, int(a[0])); say({ type: 'saved', who: r.id, self: true }); }
    else if (type === 'b') { const b = this.barrels[int(a[0])]; if (!up || !b || b.st) return []; b.st = 1; b.t = t; say({ type: 'barrel', i: int(a[0]) }); }
    else if (type === 'k') { const b = this.barrels[int(a[0])]; if (!b || b.st !== 1) return []; b.st = 2; b.t = t; say({ type: 'smash', i: int(a[0]) }); }
    else if (type === 'a') { const k = int(a[0]); if (!up || r.salt || this.salt[k] === undefined || t < this.salt[k]) return []; this.salt[k] = t + this.cfg.saltBack * 1000; r.salt = true; say({ type: 'salt', k }); }
    else if (type === 'z') { if (!up || !r.salt) return []; r.salt = false; const hit = this.monsters.filter((q) => a.includes(q.id)); for (const q of hit) q.stun = t + this.cfg.stun * 1000; if (hit.length) r.thrown++; say({ type: 'throw', hit: hit.map((q) => q.id) }); }
    else if (type === 'B') { if (this.bellAt || !this.ready) return []; this.bellAt = t; for (const v of this.runners.values()) if (v.st === 'down') { this.wake(v, t, -1); out.push({ type: 'saved', who: v.id, by: '', t }); } for (const v of this.runners.values()) v.names = []; say({ type: 'bell' }); }
    else if (type === 'e') { if (!up || !this.open(t)) return []; r.st = 'free'; r.outAt = t; say({ type: 'escape' }); this.settle(t, out); }
    else if (type === 'l') { const mo = this.monsters.find((q) => q.by === a[0] && a[0]); if (mo) { mo.left = mo.by; mo.by = ''; say({ type: 'taken', m: mo.id }); } const v = [...this.runners.values()].find((q) => q.by && q.by === a[0]); if (v) { v.left = v.by; v.cpu = true; v.by = ''; say({ type: 'taken', who: v.id }); } }
    else if (type === 'j') { const mo = this.monsters.find((q) => q.id === a[0] && !q.by); if (mo && !this.seat(by)) { mo.by = by; mo.byAt = t; say({ type: 'joined', m: mo.id }); return out; } const v = this.runners.get(a[0]); if (!v || !v.cpu || this.seat(by)) return []; v.cpu = false; v.by = by; v.byAt = t; say({ type: 'joined', who: v.id }); }
    else if (type === 'x') { if (t < this.closing() - 1500) return []; for (const v of this.runners.values()) if (v.st !== 'free') v.st = 'out'; this.end(t, out); }
    return out;
  }
  /** 持っていた物を、その場に落とす。 */
  drop(r, x, z, t) { r.tags.splice(0).forEach((i, k) => Object.assign(this.tags[i], { st: 'floor', x: x + Math.cos(k * 2.1 + 1) * 0.35, z: z + Math.sin(k * 2.1 + 1) * 0.35, by: '' })); for (const q of r.names.splice(0)) { const v = this.runners.get(q); if (v?.name) v.name = { x, z, t, by: '' }; } }
  /** 名無しから、もどる。 */
  wake(v, t, k) { v.st = 'up'; v.t = t; v.since = t + this.cfg.match.back * 1000; v.name = null; const s = SHRINES[k], [x, y] = s ? of(s.tile) : [0, 0]; v.spawn = s ? { x: wx(x), z: wz(y) } : { ...SPAWN[v.i] }; v.woke = (v.woke ?? 0) + 1; }
  /** 全員が動けなくなったら、身代わり札を使うか、終わる。 */
  settle(t, out) {
    if (this.standing()) return; const all = [...this.runners.values()];
    if (!this.bellAt && this.spare > 0) { this.spare--; this.spareUsed++; all.forEach((v) => { if (v.st === 'down') this.wake(v, t + 2600, v.i === 0 || this.n < 3 ? this.farShrine(all[0].name ?? { x: 0, z: 0 }) : v.i % SHRINES.length); }); out.push({ type: 'spare', by: '', t }); return; }
    this.end(t, out);
  }
  /** 自力でもどるまでの残り(秒)。 */
  selfIn(id, now) { const r = this.runners.get(id); return r?.st === 'down' ? Math.max(0, this.cfg.match.self - (now - r.t) / 1000) : 0; }
  farShrine(p) { const f = tileOf(p.x, p.z); return SHRINES.map((s, i) => [steps(s.tile, f), i]).sort((a, b) => b[0] - a[0])[0][1]; }
  end(t, out) { const free = [...this.runners.values()].filter((v) => v.st === 'free').length; this.over = { t, free, win: free >= this.need, all: free === this.n }; out.push({ type: 'over', by: '', t, ...this.over }); }
}
