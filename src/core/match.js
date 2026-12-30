/** 1 台の中での試合。自分の体と、進行役ならコンピューターの体を動かし、ほかの人の体は届いたようすから先読みする。描画と通信の中身は知らない。 */
import { BELL, clear, id, LAIRS, of, random, SPAWN, steps, snap, T, VATS, wx, wz, W, H, CX, CY } from './map.js';
import { move, turn } from './body.js';
import { context, Monster, Runner, strikes, tileVat } from './actor.js';
import { MonsterBrain, Pack, RunnerBrain } from './brain.js';
import { pack, State } from './state.js';
import { BUSY, LIGHT, packAll, PULL, readAll, RUN, SALT } from './pose.js';
const hyp = Math.hypot, REACH = { a: (m) => (m.wind + m.hit) * 1000, j: (m, p) => (p.leap.wind + p.leap.time) * 1000, o: () => 620 };

export class Match {
  /** @param {{cfg:object,meta:object,uid:string,now:()=>number,write:(row:string,ok:()=>boolean)=>void,isHost:()=>boolean,hostId?:()=>string,rnd?:()=>number,on?:(e:object)=>void,wary?:number}} o */
  constructor(o) {
    Object.assign(this, { cfg: o.cfg, meta: o.meta, uid: o.uid, now: o.now, write: o.write, isHost: o.isHost, hostId: o.hostId ?? (() => ''), on: o.on ?? (() => {}), rnd: o.rnd ?? random((o.meta.seed ^ 0x9e37) >>> 0) }); this.st = new State(o.cfg, o.meta); this.actors = new Map(); this.runners = []; this.monsters = []; this.pack = new Pack(); this.team = {}; this.o = o; this.shut = new Set(); this.pull = 0; this.asked = new Map(); this.marks = []; this.sent = 0;
    for (const r of this.st.runners.values()) { const p = SPAWN[r.i], a = new Runner(o.cfg, r.id, { ...p, yaw: Math.atan2(-p.x, -p.z) }); a.i = r.i; this.add(a); this.runners.push(a); }
    this.st.monsters.forEach((m, i) => { const p = LAIRS[this.st.lay.lairs[i]], a = new Monster(o.cfg, m.id, m.k, { x: p.x, z: p.z, yaw: Math.atan2(-p.x, -p.z) }); a.powerAt = o.meta.t + 6000; this.add(a); this.monsters.push(a); }); this.lv = o.meta.lv;
  }
  add(a) { a.vx = a.vz = 0; a.flags = LIGHT; a.err = { x: 0, z: 0, yaw: 0 }; a.woken = 0; this.actors.set(a.id, a); }
  /** 自分の体(見ているだけなら null)。 */
  get seat() { return this.st.seat(this.uid); }
  get mine() { return this.actors.get(this.seat) ?? null; }
  /** その体を動かしている端末。 */
  owner(id) { const r = this.st.runners.get(id) ?? this.st.monsters.find((m) => m.id === id); return r?.by || this.hostId(); }
  local(id) { const r = this.st.runners.get(id) ?? this.st.monsters.find((m) => m.id === id); return r ? (r.by ? r.by === this.uid : this.isHost()) : false; }
  /** 帳面の 1 行。 */
  read(row) {
    const now = this.now(); for (const e of this.st.apply(row)) {
      if (e.type === 'barrel') { const b = this.st.barrels[e.i], [x, y] = of(b.tile); this.pack.noise(wx(x), wz(y), 24, e.t); } if (e.type === 'bell') { this.pack.noise(0, 0, 200, e.t); for (const m of this.monsters) m.lock = Math.max(m.lock ?? 0, now); }
      if (e.type === 'caught') { const a = this.actors.get(e.by); this.pack.intel.delete(e.by); if (a) { a.hold = null; a.act = null; a.hist.length = 0; } }
      if (e.type === 'throw' && e.hit.length) for (const h of e.hit) { const a = this.actors.get(h); if (a) a.stunAt = e.t; }
      this.on(e);
    }
  }
  /** ほかの端末から届いたようす。動かしてよい端末からのものだけを使う。 */
  hear(uid, s) { const l = readAll(s, this.meta.t); if (!l) return; for (const p of l) { const a = this.actors.get(p.id); if (!a || this.local(p.id) || this.owner(p.id) !== uid || (a.last && p.t < a.last.t && p.t > a.last.t - 5000)) continue; const x = a.x, z = a.z, y = a.yaw, first = !a.last || a.wasLocal; a.last = p; a.wasLocal = false; this.follow(a, this.now(), 0); if (!first && hyp(x - a.x, z - a.z) < 5) { a.err.x = x - a.x; a.err.z = z - a.z; a.err.yaw = turn(a.yaw, y); a.x = x; a.z = z; a.yaw = y; } else a.err = { x: 0, z: 0, yaw: 0 }; } }
  /** 届いたようすから、今の場所を先読みする。 */
  follow(a, now, dt) {
    const p = a.last; if (!p) return; const m = a.side === 'm' ? this.cfg.monster[a.k] : null, age = Math.max(0, Math.min(this.cfg.room.ahead, now - p.t)) / 1000, b = { x: p.x, z: p.z }, o = { shut: this.shut, crawl: a.k === 's', skip: p.vat }; Object.assign(a, { mode: p.mode, flags: p.flags, vat: p.vat, pitch: p.pitch, act: p.act, vx: p.vx, vz: p.vz }); a.light = !!(p.flags & LIGHT); a.running = !!(p.flags & RUN); let yaw = p.yaw;
    const end = p.act && REACH[p.act.k]?.(m ?? {}, this.cfg.power); if (m && end && now < p.act.t + end && now >= p.act.t) { const q = path(this.cfg, a.k, p.act, now, this.shut); b.x = q.x; b.z = q.z; yaw = p.act.yaw; } else if (p.mode === 'ghost') { b.x += p.vx * age; b.z += p.vz * age; } else if (p.mode !== 'vat' && (p.vx || p.vz)) move(b, p.vx * age, p.vz * age, m ? m.r : this.cfg.runner.r, o);
    const k = Math.exp(-dt * 9); a.err.x *= k; a.err.z *= k; a.err.yaw *= k; a.x = b.x + a.err.x; a.z = b.z + a.err.z; a.yaw = yaw + a.err.yaw; a.speed = hyp(p.vx, p.vz) * (now - p.t > 1200 ? 0 : 1);
  }
  world(now) { return { now, st: this.st, cfg: this.cfg, runners: this.runners, monsters: this.monsters, shut: this.shut, lv: this.lv }; }
  /** 送る文字。動かしている体がなければ空。 */
  say() { const l = [...this.actors.values()].filter((a) => this.local(a.id)); return l.length ? packAll(l, this.now(), this.meta.t) : ''; }
  /** 一度だけ書く。同じことを、答えが来るまで何度も書かない。 */
  once(key, row, ok, wait = 1500) { const now = this.now(); if ((this.asked.get(key) ?? 0) > now) return; this.asked.set(key, now + wait); this.write(row, ok ?? (() => !this.st.over)); }
  /** @param {number} dt 秒 @param {object} input 自分の入力 */
  update(dt, input) {
    const now = this.now(), st = this.st; this.shut = st.shut(now); if (now < st.start) { for (const a of this.actors.values()) if (a.id === this.seat) { a.yaw = input?.yaw ?? a.yaw; a.pitch = input?.pitch ?? 0; } return; } const w = this.world(now), host = this.isHost();
    for (const a of this.runners) { const r = st.runners.get(a.id); if (a.woken !== (r.woke ?? 0)) { a.woken = r.woke ?? 0; if (r.spawn) { a.warp(r.spawn); a.last = null; a.err = { x: 0, z: 0, yaw: 0 }; a.mode = 'free'; } } if (!this.local(a.id)) { this.follow(a, now, dt); a.wasLocal = false; continue; } a.wasLocal = true; if (st.over) continue; this.runner(a, r, dt, w, r.by ? input : null); }
    for (const a of this.monsters) { const m = st.monsters.find((q) => q.id === a.id); if (!this.local(a.id)) { this.follow(a, now, dt); a.brain = null; a.wasLocal = false; continue; } if (!a.wasLocal) { if (a.last && a.mode !== 'vat') a.mode = 'free'; a.wasLocal = true; } if (st.over) { a.speed = 0; continue; } this.monster(a, m, dt, w, m.by ? input : null); }
    this.judge(now); if (host && !st.over) this.host(now, dt); this.marks = this.marks.filter((q) => now < q.until); for (const a of this.runners) if (a.act && a.act.n !== a.heard) { a.heard = a.act.n; this.ghostAct(a, now); }
  }
  runner(a, r, dt, w, input) {
    const now = w.now, st = this.st; if (r.st !== 'up') { if (r.st === 'down' && !st.bellAt && st.selfIn(a.id, now) <= 0) { const k = st.farShrine(this.monsters[0]); this.once(`${a.id}g`, pack('g', a.id, now, k), () => !st.over && !st.up(a.id)); } a.mode = 'ghost'; if (input) this.ghost(a, input, dt, now); else a.vx = a.vz = 0; a.flags = 0; a.running = false; return; } if (a.mode === 'ghost') a.mode = 'free'; a.mode = 'free';
    let i = input; if (!i) { a.brain ??= new RunnerBrain(a, this.team, this.rnd, { wary: this.o.wary, react: this.o.react }); i = a.brain.think(dt, w); } let near = 99; for (const m of this.monsters) if (!m.hidden) { const d = hyp(m.x - a.x, m.z - a.z); if (d < near && clear(a.x, a.z, m.x, m.z)) near = d; } w.danger = near < 10;
    const did = a.step(i, dt, w), live = () => !st.over && st.up(a.id); a.pulling = a.hold?.k === 'bell'; a.flags = (a.light ? LIGHT : 0) | (a.running ? RUN : 0) | (a.pulling ? PULL : 0) | (a.hold ? BUSY : 0) | (r.salt ? SALT : 0);
    if (i.salt && r.salt) this.throwSalt(a, now); if (did) { const k = did.k, row = { tag: ['p', did.i], hang: ['h'], name: ['n', did.who], revive: ['r', did.who, did.i], salt: ['a', did.i], barrel: ['b', did.i] }[k]; if (row) this.once(`${a.id}${k}${did.i}`, pack(row[0], a.id, now, ...row.slice(1)), live, 900); }
    if (st.open(now) && hyp(a.x - st.exit.wx, a.z - st.exit.wz) < 1.75) this.once(`${a.id}e`, pack('e', a.id, now), live);
  }
  throwSalt(a, now) { const c = this.cfg, hit = this.monsters.filter((m) => { const x = m.x - a.x, z = m.z - a.z, d = hyp(x, z); return m.mode !== 'vat' && m.mode !== 'hop' && d < c.saltReach && (d < 1 || Math.abs(turn(a.yaw, Math.atan2(x, z))) < c.saltCone) && clear(a.x, a.z, m.x, m.z); }).map((m) => m.id); this.once(`${a.id}z`, pack('z', a.id, now, ...hit), () => !this.st.over && this.st.up(a.id), 700); a.threw = now; }
  /** 名無しの動き。壁をすりぬけて漂い、灯りを置き、鈴で化け物を呼ぶ。 */
  ghost(a, i, dt, now) {
    const g = this.cfg.ghost, m = Math.min(1, hyp(i.mx, i.mz)); a.yaw = i.yaw; a.pitch = i.pitch ?? 0; a.vx = i.mx * g.speed * (i.run ? 1.5 : 1); a.vz = i.mz * g.speed * (i.run ? 1.5 : 1); a.x = Math.max(wx(0), Math.min(wx(W - 1), a.x + a.vx * dt)); a.z = Math.max(wz(0), Math.min(wz(H - 1), a.z + a.vz * dt)); a.speed = m * g.speed; a.log(now); a.n ??= 0;
    if (i.lure && now >= (a.lureAt ?? 0)) { a.lureAt = now + g.lure * 1000; a.act = { k: 'y', t: Math.round(now), x: a.x, z: a.z, yaw: 0, v: 0, n: ++a.n }; } else if (i.mark && now >= (a.markAt ?? 0)) { a.markAt = now + g.wisp * 1000; a.act = { k: 'q', t: Math.round(now), x: a.x, z: a.z, yaw: 0, v: 0, n: ++a.n }; }
  }
  ghostAct(a, now) { const k = a.act; if (now - k.t > 3000) return; if (k.k === 'y') { this.pack.noise(k.x, k.z, this.cfg.ghost.bell * 1.6, now); this.on({ type: 'lure', by: a.id, x: k.x, z: k.z, t: k.t }); } if (k.k === 'q') { this.marks = this.marks.filter((q) => q.by !== a.id); this.marks.push({ by: a.id, x: k.x, z: k.z, until: k.t + this.cfg.ghost.light * 1000 }); this.on({ type: 'mark', by: a.id, x: k.x, z: k.z, t: k.t }); } }
  monster(a, m, dt, w, input) {
    const x = a.x, z = a.z, c = this.cfg.brain; let i = input; if (!i) { a.brain ??= new MonsterBrain(a, this.pack, this.rnd); a.pace = c.pace[this.st.n] * c.level[this.lv].pace; i = a.brain.think(dt, w); w.hopTo = () => a.brain.bestVat(w); } else { a.brain = null; a.pace = c.pace[this.st.n] * 1.02; w.hopTo = () => this.aimVat(a); }
    const did = a.step(i, dt, w); a.vx = (a.x - x) / dt; a.vz = (a.z - z) / dt; if (hyp(a.vx, a.vz) > 12) a.vx = a.vz = 0; a.flags = i.run && a.speed > 3 ? RUN : 0; if (did && did.smash >= 0) this.once(`k${did.smash}`, pack('k', a.id, w.now, did.smash));
  }
  /** 人が桶棲みをするとき、見ている方の桶を選ぶ。 */
  aimVat(a) { let b = -1, s = 1e9; const me = tileVat(a); VATS.forEach((v, i) => { const x = v.x - a.x, z = v.z - a.z, d = hyp(x, z); if (i === me || d < 4) return; const g = Math.abs(turn(a.yaw, Math.atan2(x, z))); if (g > 0.7) return; const q = g * 30 + d * 0.35; if (q < s) { s = q; b = i; } }); return b; }
  /** つかまえられたかは、つかまる人を動かしている端末が決める。自分の画面で居た場所と、化け物の動作を比べる。 */
  judge(now) {
    if (this.st.over) return; for (const a of this.runners) {
      if (!this.local(a.id) || !this.st.live(a.id, now)) continue; for (const m of this.monsters) { const k = m.act; if (!k || !REACH[k.k] || now - k.t > 1500 || now < k.t || a.judged === `${m.id}${k.n}${k.t}`) continue; if ((m.stunAt ?? 0) >= k.t || k.t < this.st.runners.get(a.id).since) continue;
        if (strikes(this.cfg, m.k, k, a.hist, this.shut)) { a.judged = `${m.id}${k.n}${k.t}`; this.once(`${a.id}c`, pack('c', a.id, now, m.id, a.x * 100, a.z * 100), () => !this.st.over && this.st.up(a.id), 1200); } }
    }
  }
  /** 鐘を引いている人が足りているか。 */
  pullers() { let up = 0, on = 0; for (const a of this.runners) if (this.st.up(a.id)) { up++; if ((a.flags & PULL) && hyp(a.x - BELL.x, a.z - BELL.z) < this.cfg.match.bellR + 0.6) on++; } return { up, on, need: up >= 5 ? up - 1 : up }; }
  /** 進行役の仕事。 */
  host(now, dt) { const st = this.st; if (st.ready && !st.bellAt) { const p = this.pullers(); this.pull = p.on && p.on >= p.need ? this.pull + dt : Math.max(0, this.pull - dt * 2); if (this.pull >= this.cfg.match.bell) this.once('B', pack('B', this.uid, now)); } if (now > st.closing() + 300) this.once('x', pack('x', this.uid, now)); }
}
/** 動作の途中の、今の場所。 */
export function path(cfg, kind, act, now, shut) { const m = cfg.monster[kind], p = cfg.power, s = (now - act.t) / 1000, b = { x: act.x, z: act.z }; let l = 0; if (act.k === 'a') l = s < m.wind ? act.v * s : act.v * m.wind + m.dash * Math.min(1, (s - m.wind) / m.hit); else if (act.k === 'j') l = s < p.leap.wind ? 0 : p.leap.len * Math.min(1, (s - p.leap.wind) / p.leap.time); else l = s < 0.26 ? 0 : 1.1 * Math.min(1, (s - 0.26) / 0.3); if (l > 0) move(b, Math.sin(act.yaw) * l, Math.cos(act.yaw) * l, m.r, { shut: act.k === 'j' ? null : shut, crawl: kind === 's', skip: act.k === 'o' ? tileVat(b) : -1 }); return b; }
export { T, context, steps, snap, id };
