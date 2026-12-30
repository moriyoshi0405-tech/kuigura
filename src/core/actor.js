/** 逃げる人と化け物の、体と動作。だれが動かしても(人・コンピューター)同じ決まりで進む。描画は使わない。 */
import { BARRELS, BELL, BOARD, clear, id, of, SHRINES, tx, ty, VATS, VAT_R, wx, wz, tileOf } from './map.js';
import { face, move, turn } from './body.js';
const hyp = Math.hypot, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), RAD = 0.42;

/** 手を使えることのうち、いちばん大事なもの。danger: 近くに化け物がいる。 */
export function context(st, a, now, cfg, danger = false) {
  const r = st.runners.get(a.id); if (!r || r.st !== 'up' || st.over) return null; const d = (p) => hyp(p.x - a.x, p.z - a.z), R = cfg.runner.reach, home = d(BOARD) < BOARD.reach, out = [];
  if (r.names.length) { let k = home || d(BELL) < 2.4 ? -1 : -2; SHRINES.forEach((s, i) => { if (d(s) < R + 0.2) k = i; }); if (k > -2) out.push([1, { k: 'revive', who: r.names[0], i: k }]); }
  if (home && r.tags.length) out.push([2, { k: 'hang', i: 0 }]);
  if (st.ready && !st.bellAt && d(BELL) < cfg.match.bellR) out.push([3, { k: 'bell', i: 0 }]);
  for (const v of st.runners.values()) { const n = v.id !== a.id && st.nameAt(v.id, now); if (n && d(n) < R) out.push([4, { k: 'name', who: v.id, i: v.i }]); }
  st.tags.forEach((t, i) => { if ((t.st === 'wall' || t.st === 'floor') && r.tags.length < cfg.runner.carry && d(t) < R) out.push([5 + d(t) / 10, { k: 'tag', i }]); });
  st.barrels.forEach((b, i) => { if (!b.st && d(BARRELS[b.b]) < R) out.push([danger ? 0 : 8, { k: 'barrel', i }]); });
  SHRINES.forEach((s, i) => { if (!r.salt && now >= st.salt[i] && d(s) < R) out.push([danger ? 6 : 4.5, { k: 'salt', i }]); });
  return out.sort((x, y) => x[0] - y[0])[0]?.[1] ?? null;
}

export class Runner {
  constructor(cfg, id, p) { this.cfg = cfg; this.side = 'r'; this.id = id; this.x = p.x; this.z = p.z; this.yaw = p.yaw ?? 0; this.pitch = 0; this.speed = 0; this.vx = this.vz = 0; this.stam = 1; this.puffed = false; this.idle = 9; this.light = true; this.running = false; this.hold = null; this.held = 0; this.done = false; this.hist = []; this.woke = 0; }
  warp(p) { this.x = p.x; this.z = p.z; this.vx = this.vz = 0; this.hist.length = 0; this.stam = 1; this.puffed = false; }
  /** @param {{mx:number,mz:number,yaw:number,pitch:number,run:boolean,act:boolean,light?:boolean}} i 入力 @param {object} w { st, now, shut, danger } @returns {object|null} し終えた動作 */
  step(i, dt, w) {
    const c = this.cfg.runner; this.yaw = i.yaw; this.pitch = i.pitch ?? 0; if (i.light) this.light = !this.light; const m = Math.min(1, hyp(i.mx, i.mz)), busy = this.hold && this.hold.k !== 'barrel', go = busy ? 0 : m;
    this.running = i.run && go > 0.3 && !this.puffed && this.stam > 0; if (this.running) { this.stam -= dt / c.stamina; this.idle = 0; if (this.stam <= 0) { this.stam = 0; this.puffed = true; } } else { this.idle += dt; if (this.idle > c.rest) this.stam = Math.min(1, this.stam + (dt * c.regen) / c.stamina * (go > 0.1 ? 0.8 : 1.25)); if (this.puffed && this.stam > c.again) this.puffed = false; }
    const v = (this.running ? c.run : this.puffed ? c.tired : c.walk) * go, back = go > 0.1 ? Math.cos(turn(this.yaw, Math.atan2(i.mx, i.mz))) : 1, slow = back < -0.3 ? 0.72 : 1, tx_ = m > 0.01 ? (i.mx / hyp(i.mx, i.mz)) * v * slow : 0, tz = m > 0.01 ? (i.mz / hyp(i.mx, i.mz)) * v * slow : 0, k = Math.min(1, c.accel * dt / Math.max(0.5, hyp(tx_ - this.vx, tz - this.vz)));
    this.vx += (tx_ - this.vx) * k; this.vz += (tz - this.vz) * k; const lost = move(this, this.vx * dt, this.vz * dt, c.r, { shut: w.shut }); this.speed = Math.max(0, hyp(this.vx, this.vz) - lost / Math.max(dt, 1e-3)); this.log(w.now);
    return this.hands(i, dt, w);
  }
  log(now) { this.hist.push({ t: now, x: this.x, z: this.z }); while (this.hist.length > 2 && this.hist[0].t < now - 1600) this.hist.shift(); }
  hands(i, dt, w) {
    const ctx = context(w.st, this, w.now, this.cfg, w.danger); this.ctx = ctx; if (!i.act) { this.hold = null; this.held = 0; this.done = false; return null; } if (this.done || !ctx) { this.hold = null; this.held = 0; return null; }
    if (!this.hold || this.hold.k !== ctx.k || this.hold.i !== ctx.i) { this.hold = ctx; this.held = 0; } this.held += dt; if (ctx.k === 'bell' || this.held < this.cfg.hold[ctx.k]) return null;
    const act = this.hold; this.hold = null; this.held = 0; this.done = act.k !== 'tag'; return act;
  }
  get progress() { return this.hold && this.cfg.hold[this.hold.k] ? Math.min(1, this.held / this.cfg.hold[this.hold.k]) : 0; }
}

const GRAB = { a: 1, j: 1, o: 1 };
/** 動作の道すじ。始めてから s 秒後に、どこまで進んでいるか(m)。 */
function reachAlong(k, m, p, v, s) {
  if (k === 'a') return s < m.wind ? v * s : v * m.wind + m.dash * Math.min(1, (s - m.wind) / m.hit);
  if (k === 'j') return s < p.leap.wind ? 0 : p.leap.len * Math.min(1, (s - p.leap.wind) / p.leap.time);
  return s < 0.26 ? 0 : 1.1 * Math.min(1, (s - 0.26) / 0.3);
}
/** 襲う動作が、その人に当たったか。その人が「ほんとうに居た場所」の控えと比べる。@param {{k:string,t:number,x:number,z:number,yaw:number,v:number}} act @param {{t:number,x:number,z:number}[]} hist */
export function strikes(cfg, kind, act, hist, shut) {
  if (!GRAB[act.k]) return false; const m = cfg.monster[kind], p = cfg.power, [t0, t1] = act.k === 'a' ? [m.wind, m.wind + m.hit] : act.k === 'j' ? [p.leap.wind, p.leap.wind + p.leap.time] : [0.24, 0.62], reach = act.k === 'a' ? m.reach : act.k === 'j' ? 1.05 : p.vat.reach, cone = act.k === 'a' ? m.cone : act.k === 'j' ? 3.2 : 1.25, sx = Math.sin(act.yaw), sz = Math.cos(act.yaw), body = { x: act.x, z: act.z }; let gone = 0;
  for (const h of hist) {
    const s = (h.t - act.t) / 1000; if (s < t0 - 0.02 || s > t1 + 0.02) continue; const l = reachAlong(act.k, m, p, act.v, s); if (l > gone) { move(body, sx * (l - gone), sz * (l - gone), m.r, { shut: act.k === 'j' ? null : shut, crawl: kind === 's' }); gone = l; }
    const ex = h.x - body.x, ez = h.z - body.z, d = hyp(ex, ez); if (d < 0.75 || (d < reach && Math.abs(turn(act.yaw, Math.atan2(ex, ez))) < cone)) if (clear(body.x, body.z, h.x, h.z) && !through(shut, body, h)) return true;
  }
  return false;
}
const through = (shut, a, b) => { if (!shut?.size) return false; for (let k = 1; k < 5; k++) if (shut.has(id(tx(a.x + ((b.x - a.x) * k) / 5), ty(a.z + ((b.z - a.z) * k) / 5)))) return true; return false; };

export class Monster {
  constructor(cfg, id, kind, p) { this.cfg = cfg; this.side = 'm'; this.id = id; this.k = kind; this.m = cfg.monster[kind]; this.x = p.x; this.z = p.z; this.yaw = p.yaw ?? 0; this.pitch = 0; this.speed = 0; this.mode = 'free'; this.since = 0; this.until = 0; this.act = null; this.powerAt = 0; this.sniffAt = 0; this.callAt = 0; this.vat = -1; this.pace = 1; this.v = 0; this.smashT = 0; this.sniffing = 0; this.n = 0; this.fed = 0; this.burst = 0; }
  get hidden() { return this.mode === 'vat' || (this.mode === 'hop'); }
  enter(mode, now, s) { this.mode = mode; this.since = now; this.until = now + s * 1000; }
  begin(k, now, v = 0) { this.act = { k, t: Math.round(now), x: this.x, z: this.z, yaw: this.yaw, v, n: ++this.n }; }
  /** 襲う。桶の中からなら、飛び出して襲う。 */
  attack(now) { if (this.mode === 'vat') { this.begin('o', now); this.enter('burst', now, 0.62); this.burst = now + this.cfg.power.vat.burst * 1000; this.vat = -1; this.powerAt = now + this.m.cool * 1000; return true; } if (this.mode !== 'free' || now < this.lock) return false; this.v = Math.min(this.speed, this.m.run * 1.05) * 0.92; this.begin('a', now, this.v); this.enter('wind', now, this.m.wind); return true; }
  power(now, w) {
    const p = this.cfg.power; if (now < this.powerAt || (this.mode !== 'free' && this.mode !== 'vat')) return false;
    if (this.k === 'n') { this.begin('r', now); this.enter('rush', now, p.rush.time); this.powerAt = now + (this.m.cool + p.rush.time) * 1000; return true; }
    if (this.k === 's') { this.begin('j', now); this.enter('leap', now, p.leap.wind + p.leap.time); this.powerAt = now + this.m.cool * 1000; return true; }
    if (this.mode === 'free') { this.begin('v', now); this.enter('hide', now, p.vat.hide); return true; }
    const to = w.hopTo?.(this) ?? -1; if (to < 0) return false; this.begin('w', now); this.enter('hop', now, p.vat.hop); this.vat = to; this.powerAt = now + this.m.cool * 1000; return true;
  }
  sniff(now) { if (now < this.sniffAt || this.mode === 'feed' || this.mode === 'stun') return false; this.sniffAt = now + this.cfg.power.sniff.cool * 1000; this.sniffing = now + this.cfg.power.sniff.time * 1000; if (this.mode === 'free') this.begin('s', now); return true; }
  call(now) { if (this.mode !== 'free' || now < this.callAt) return false; this.callAt = now + 18000; this.begin('c', now); return true; }
  /** @param {{mx:number,mz:number,yaw:number,run:boolean,hit?:boolean,pow?:boolean,sniff?:boolean}} i @param {object} w { st, now, shut, hopTo } @returns {object|null} こわした樽 */
  step(i, dt, w) {
    const now = w.now, m = this.m, p = this.cfg.power, me = w.st.monsters.find((q) => q.id === this.id), rage = (w.st.bellAt ? this.cfg.match.rage : 1) * (w.st.awake(now) ? this.cfg.match.wake : 1) * this.pace * (this.fed && now - this.fed < (this.cfg.feed + this.cfg.full) * 1000 ? this.cfg.fullPace : 1); let out = null; this.pitch = i.pitch ?? 0;
    if (me?.stun > now && this.mode !== 'stun') { this.enter('stun', now, (me.stun - now) / 1000); this.act = null; this.vat = -1; } if (me?.fedAt > this.fed) { this.fed = me.fedAt; if (now - me.fedAt < this.cfg.feed * 1000 && this.mode !== 'stun') this.enter('feed', me.fedAt, this.cfg.feed); }
    if (this.mode !== 'free' && this.mode !== 'vat' && now >= this.until) this.next(now, w);
    if (i.sniff) this.sniff(now); if (i.hit) this.attack(now); else if (i.pow) this.power(now, w); if (this.mode === 'vat' && !i.hit && hyp(i.mx, i.mz) > 0.6 && now > this.since + 500) { this.begin('u', now); this.enter('out', now, p.vat.out); this.vat = -1; this.powerAt = Math.max(this.powerAt, now + 2500); }
    let vx = 0, vz = 0, o = { shut: w.shut, crawl: this.k === 's', skip: this.vat }, sx = Math.sin(this.yaw), sz = Math.cos(this.yaw); const go = Math.min(1, hyp(i.mx, i.mz));
    if (this.mode === 'free' || this.mode === 'miss') {
      const lim = this.mode === 'miss' ? 0.28 : 1, dir = go > 0.05 ? Math.atan2(i.mx, i.mz) : this.yaw; if (i.look) face(this, i.yaw, 12, dt); else if (go > 0.05) face(this, dir, m.turn * (this.mode === 'miss' ? 0.5 : 1), dt);
      const top = (now < this.burst ? p.vat.speed : i.run ? m.run : m.walk) * rage * go * lim, bend = i.look ? (Math.cos(turn(this.yaw, dir)) < -0.2 ? 0.6 : 1) : Math.max(0.25, Math.cos(turn(this.yaw, dir))), want = top * bend; this.speed += clamp(want - this.speed, -14 * dt, 9 * dt); const a = i.look ? dir : this.yaw; vx = Math.sin(a) * this.speed; vz = Math.cos(a) * this.speed;
    } else if (this.mode === 'wind') { if (i.look) face(this, i.yaw, 1.2, dt); vx = Math.sin(this.act.yaw) * this.act.v; vz = Math.cos(this.act.yaw) * this.act.v; this.speed = this.act.v; if (now >= this.act.t + m.wind * 1000) { const q = m.dash / m.hit; vx = Math.sin(this.act.yaw) * q; vz = Math.cos(this.act.yaw) * q; } }
    else if (this.mode === 'hit') { const q = m.dash / m.hit; vx = Math.sin(this.act.yaw) * q; vz = Math.cos(this.act.yaw) * q; }
    else if (this.mode === 'rush') { if (go > 0.05 || i.look) face(this, i.look ? i.yaw : Math.atan2(i.mx, i.mz), p.rush.turn, dt); this.speed += clamp(p.rush.speed * rage - this.speed, -20 * dt, 16 * dt); sx = Math.sin(this.yaw); sz = Math.cos(this.yaw); vx = sx * this.speed; vz = sz * this.speed; }
    else if (this.mode === 'leap') { const s = (now - this.act.t) / 1000; if (s >= p.leap.wind) { const q = p.leap.len / p.leap.time; vx = Math.sin(this.act.yaw) * q; vz = Math.cos(this.act.yaw) * q; o = { ...o, shut: null }; this.speed = q; } else this.speed = 0; }
    else if (this.mode === 'burst') { const s = (now - this.act.t) / 1000; if (s > 0.26 && s < 0.56) { vx = (Math.sin(this.act.yaw) * 1.1) / 0.3; vz = (Math.cos(this.act.yaw) * 1.1) / 0.3; } o.skip = tileVat(this); this.speed = 0; }
    else this.speed = 0;
    if (this.vat >= 0 && this.mode === 'vat') { this.x = VATS[this.vat].x; this.z = VATS[this.vat].z; } else if (vx || vz) { if (this.unvat === undefined) this.unvat = -1; if (this.unvat >= 0) { const v = VATS[this.unvat]; if (hyp(this.x - v.x, this.z - v.z) > VAT_R + m.r) this.unvat = -1; else o.skip = this.unvat; } const lost = move(this, vx * dt, vz * dt, m.r, o); if (lost > 0) { const sp = hyp(vx, vz); if (this.mode === 'rush' && lost > sp * dt * 0.6 && now > this.since + 250) { this.enter('stagger', now, p.rush.stun); this.speed = 0; } else if (this.mode === 'free') this.speed = Math.max(0, this.speed - (lost / dt) * 0.5); out = this.bash(w, dt, go, i); } else this.smashT = Math.max(0, this.smashT - dt); }
    return out;
  }
  /** 倒れた樽に押しあたっている間、こわしていく。 */
  bash(w, dt, go, i) { if (!w.shut?.size || (this.mode !== 'free' && this.mode !== 'rush') || go < 0.3) return null; const a = i.look ? Math.atan2(i.mx, i.mz) : this.yaw, t = id(tx(this.x + Math.sin(a) * (this.m.r + 0.7)), ty(this.z + Math.cos(a) * (this.m.r + 0.7))); if (!w.shut.has(t)) return null; if (this.smashT === 0) this.begin('m', w.now); this.smashT += dt * (this.mode === 'rush' ? 4 : 1); if (this.smashT < this.cfg.smash) return null; this.smashT = 0; return { smash: w.st.barrels.findIndex((b) => b.tile === t && b.st === 1) }; }
  next(now, w) {
    const m = this.m, p = this.cfg.power, was = this.mode;
    if (was === 'wind') return this.enter('hit', this.until, m.hit); if (was === 'hit') return this.enter('miss', this.until, m.miss); if (was === 'leap') return this.enter('miss', this.until, p.leap.miss); if (was === 'burst') { this.mode = 'free'; this.unvat = tileVat(this); this.lock = now + 700; return; }
    if (was === 'hide') { this.vat = tileVat(this); this.enter('vat', now, 1e6); return; } if (was === 'hop') { const v = VATS[this.vat]; this.x = v.x; this.z = v.z; const [a, b] = of(v.tile); this.yaw = Math.atan2(wx(a) - v.x, wz(b) - v.z); this.enter('vat', now, 1e6); return; }
    if (was === 'out') this.unvat = tileVat(this); this.mode = 'free'; this.lock = now + (was === 'feed' ? 500 : 0); this.act = was === 'miss' ? this.act : null;
  }
}
/** いま重なっている、ふつうの桶(なければ -1)。 */
export function tileVat(a) { let b = -1, d = 1.2; VATS.forEach((v, i) => { const q = hyp(v.x - a.x, v.z - a.z); if (q < d) { d = q; b = i; } }); return b; }
export const canSee = (a, b, far) => hyp(a.x - b.x, a.z - b.z) < far && clear(a.x, a.z, b.x, b.z); export { RAD, tileOf };
