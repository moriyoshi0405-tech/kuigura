/** 部屋と試合をつなぐ。支度部屋 → 試合 → 結果 → もう一度。画面は使わないので、練習相手や試験も同じものを使う。 */
import { Match } from './match.js';
import { Ledger } from './ledger.js';
import { pack, readMeta } from './state.js';
import { cast } from '../net/protocol.js';
export class Room {
  /** @param {object} cfg CONFIG @param {object} net Session @param {{on?:(e:object)=>void,onMatch?:(m:object|null)=>void}} o */
  constructor(cfg, net, o = {}) { this.cfg = cfg; this.net = net; this.o = o; this.match = null; this.book = null; this.stop = null; net.onMeta = (v) => this.meta(v); net.onPose = (u, s) => this.match?.hear(u, s); this.kept = ''; this.actN = ''; }
  /** 試合の決まりが届いた。 */
  meta(v) {
    const m = readMeta(v); if (m && this.match?.meta.id === m.id) return; this.close(); if (!m) { this.o.onMatch?.(null); return; } const net = this.net, path = `${net.root}/v/l/${m.id}`;
    this.match = new Match({ cfg: this.cfg, meta: m, uid: net.uid, now: () => net.now(), isHost: () => net.hosting, hostId: () => net.lease.uid, write: (row, ok) => this.book.write(row, ok), on: (e) => this.o.on?.(e, this.match), rnd: this.o.rnd, react: this.o.react, wary: this.o.wary });
    const match = this.match; this.book = new Ledger({ claim: (p, q) => net.db.claim(p, q) }, path, (row) => match.read(row)); this.stop = net.db.onChild(path, (k, row) => this.book?.take(k, row)); this.o.onMatch?.(this.match); for (const [u, p] of net.others) if (p.s) this.match.hear(u, p.s);
  }
  close() { this.stop?.(); this.book?.stop(); this.stop = this.book = this.match = null; this.kept = ''; }
  people() { const n = this.net; return [{ id: n.uid, me: true, ...n.who, name: n.who.name, bubble: n.bubble }, ...n.others.values()].sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1)); }
  /** 試合を始める(だれが押してもよい。同時に押しても 1 つだけ始まる)。 */
  async start(rnd = Math.random) { const n = this.net, prev = n.meta?.t ?? 0; if (this.match && !this.match.st.over) return; const c = cast(this.people(), n.rules, this.cfg.match.monsters, rnd); await n.begin({ t: Math.round(n.now() + this.cfg.match.count), seed: Math.floor(rnd() * 0xffffffff), lv: n.rules.lv, run: c.run, mon: c.mon }, prev); }
  /** 支度部屋へもどる。 */
  async lobby() { if (this.match) await this.net.clear(this.match.meta.t); }
  /** @param {number} dt @param {object|null} input 自分の入力 */
  update(dt, input) {
    const n = this.net, m = this.match; if (!n.code) return; n.tend(dt); if (!m) return; m.update(dt, input); const now = n.now(), me = m.mine, k = me?.act ? `${me.act.k}${me.act.n}` : '', soon = k !== this.actN; this.actN = k; n.pose(dt, m.say(), soon); if (m.st.over) return;
    if (!m.seat && !this.kept) this.kept = [...m.st.runners.values(), ...m.st.monsters].find((q) => !q.by && q.left === n.uid)?.id ?? ''; // ページを開き直した人
    if (m.seat) this.kept = m.seat; else if (this.kept && now > m.meta.t) { const id = this.kept, r = m.st.runners.get(id) ?? m.st.monsters.find((q) => q.id === id); if (r && !r.by) m.once(`j${id}`, pack('j', n.uid, now, id)); } // 席を外していた間に代わられた役へもどる
    if (n.hosting) for (const q of [...m.st.runners.values(), ...m.st.monsters]) { const u = q.by; if (!u || u === n.uid) continue; const p = n.others.get(u), seen = Math.max(p?.posed ?? 0, q.byAt ?? 0, m.meta.t, this.hostAt ??= now); if (now - seen > this.cfg.room.back) m.once(`l${u}`, pack('l', n.uid, now, u)); } else this.hostAt = undefined;
  }
  /** 途中から、コンピューターの役に代わって入る。 */
  take(id) { const m = this.match; if (m && !m.seat) { this.kept = id; m.once(`j${id}`, pack('j', this.net.uid, this.net.now(), id)); } }
  async leave() { this.close(); await this.net.leave(); this.o.onMatch?.(null); }
}
