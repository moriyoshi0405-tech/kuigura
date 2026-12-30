/**
 * みんなで入る部屋ひとつ。
 *   islands/kui_<コード>/p/<uid>/{i,t,s,e}  その人の名札・最後の便り・体のようす・ひとこと。抜けると消える
 *   islands/kui_<コード>/h                  進行役の印 '<uid>:<時刻>'
 *   islands/kui_<コード>/v/{m,o}            試合の決まり、部屋の決まり
 *   islands/kui_<コード>/v/l/<試合>/n00001  帳面
 */
import { packPerson, readPerson, readRules } from './protocol.js';
const quiet = (p) => Promise.resolve(p).catch(() => {});
export class Session {
  constructor(cfg, open) { this.cfg = cfg; this.open = open; this.db = null; this.code = ''; this.others = new Map(); this.stops = []; this.online = false; this.bubble = null; this.sent = ''; this.wait = 0; this.quietT = 0; this.lease = { uid: '', t: 0 }; this.leaseT = 0; this.asking = false; this.rules = readRules(null); this.meta = null; this.onChange = () => {}; this.onMeta = () => {}; this.onPose = () => {}; }
  get root() { return `islands/${this.cfg.prefix}_${this.code}`; }
  get mine() { return `${this.root}/p/${this.db.uid}`; }
  get uid() { return this.db?.uid ?? ''; }
  now() { return this.db ? this.db.serverNow() : Date.now(); }
  /** 部屋に入る。だれもいなければ作る。読める言葉の Error を投げる。 @returns {Promise<{colors:number[],alone:boolean}>} */
  async join(code, who) {
    if (this.code) await this.leave(); const root = `islands/${this.cfg.prefix}_${code}`; let timer, here = [];
    const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error('つながりませんでした。通信の状態を確かめて、もう一度押してください。')), this.cfg.timeout); });
    try {
      await Promise.race([late, (async () => {
        this.db ??= await this.open(); const all = (await this.db.get(`${root}/p`)) ?? {}, now = this.now(); here = Object.entries(all).map(([u, p]) => [u, readPerson(p)]).filter(([u, p]) => u !== this.uid && p && now - p.t < this.cfg.stale);
        if (here.length >= this.cfg.players) throw new Error(`この部屋は満員です（${this.cfg.players}人まで）。`); for (const [u, p] of Object.entries(all)) if (u !== this.uid && !(now - (p?.t ?? 0) < 60000)) quiet(this.db.remove(`${root}/p/${u}`)); // 落ちた端末の置き土産
        const mine = readPerson(all[this.uid]); who.since = mine ? mine.since : now; if (!here.length && !(mine && now - mine.t < 30000)) await this.db.remove(`${root}/v`); // だれもいない部屋に残った、前の試合
      })()]);
    } finally { clearTimeout(timer); }
    this.code = code; this.who = who; this.sent = ''; this.wait = 0; await quiet(this.tell());
    this.stops = [
      this.db.onConnected((on) => { this.online = on; if (on && this.code) { quiet(this.db.onDisconnectRemove(this.mine)); quiet(this.tell()); } this.onChange(); }), // つなぎ直すたびに予約し直す
      this.db.onValue(`${this.root}/p`, (v) => this.read(v ?? {})), this.db.onValue(`${this.root}/h`, (v) => { const m = /^([\w-]{1,64}):(\d{1,14})$/.exec(typeof v === 'string' ? v : ''); this.lease = m ? { uid: m[1], t: Number(m[2]) } : { uid: '', t: 0 }; }),
      this.db.onValue(`${this.root}/v/o`, (v) => { this.rules = readRules(v); this.onChange(); }), this.db.onValue(`${this.root}/v/m`, (v) => { this.meta = v; this.onMeta(v); }),
    ];
    this.beat = setInterval(() => { if (this.code) quiet(this.db.set(`${this.mine}/t`, this.now())); this.sweep(); }, this.cfg.keepAlive); this.onChange(); return { colors: here.map(([, p]) => p.color), alone: !here.length };
  }
  /** 自分の名札・便りを全部書く。 */
  tell() { return this.db.set(this.mine, { i: packPerson(this.who), t: this.now(), ...(this.sent ? { s: this.sent } : {}), ...(this.said ? { e: this.said } : {}) }); }
  change(w) { Object.assign(this.who, w); if (this.code) quiet(this.db.set(`${this.mine}/i`, packPerson(this.who))); this.onChange(); }
  setRules(r) { if (this.code) quiet(this.db.set(`${this.root}/v/o`, `${r.lv}:${r.mates}`)); }
  read(all) {
    let changed = false; const now = this.now(); if (this.code && this.online && !all[this.uid] && now > (this.toldAt ?? 0)) { this.toldAt = now + 3000; quiet(this.tell()); }
    for (const [u, raw] of Object.entries(all).slice(0, 40)) {
      if (u === this.uid) continue; const p = readPerson(raw); if (!p || now - p.t > this.cfg.stale) continue; let o = this.others.get(u); if (!o) { if (this.others.size >= this.cfg.players - 1) continue; this.others.set(u, (o = { id: u, heard: 0, bubble: null })); changed = true; }
      if (o.name !== p.name || o.color !== p.color || o.wish !== p.wish) changed = true; const s = o.s; Object.assign(o, p); if (p.s && p.s !== s) { o.posed = now; this.onPose(u, p.s); } if (p.say && p.say.n !== o.heard) { o.heard = p.say.n; o.bubble = { i: p.say.i, until: p.say.n + this.cfg.bubble }; } // 時刻で決めるので、入る前の古いひとことは出ない
    }
    for (const u of [...this.others.keys()]) if (!all[u]) { this.others.delete(u); changed = true; } if (changed) this.onChange();
  }
  /** 便りのない人を外す。 */
  sweep() { let gone = false; for (const [u, o] of this.others) if (this.now() - Math.max(o.t, o.posed ?? 0) > this.cfg.stale) { this.others.delete(u); gone = true; } if (gone) this.onChange(); }
  /** 毎コマ呼ぶ。変わったときだけ、決まった回数で送る。soon: 襲う・鈴など、すぐ知らせたいとき。 */
  pose(dt, s, soon) { if (!this.code || !s) return; this.wait -= dt; this.quietT += dt; const body = s.slice(s.indexOf('|')); if ((this.wait > 0 && !soon) || (body === this.body && this.quietT < 1)) return; this.wait = 1 / this.cfg.rate; this.quietT = 0; this.body = body; this.sent = s; quiet(this.db.set(`${this.mine}/s`, s)); }
  /** 進行役の印を、持ち続けるか、切れていたら引きつぐ。 */
  tend(dt) { if (!this.code) return; this.leaseT -= dt; if (this.leaseT > 0 || this.asking) return; const now = this.now(), mine = `${this.uid}:${Math.round(now)}`; if (this.lease.uid === this.uid && now - this.lease.t < this.cfg.lease) { this.leaseT = 0.8; this.lease.t = now; quiet(this.db.set(`${this.root}/h`, mine)); return; } this.leaseT = 0.3; if (now - this.lease.t < this.cfg.lease) return; this.asking = true; quiet(this.db.transaction(`${this.root}/h`, (cur) => { const t = Number(String(cur ?? '').split(':')[1] ?? 0) || 0; return now - t < this.cfg.lease && !String(cur).startsWith(`${this.uid}:`) ? undefined : mine; })).then(() => { this.asking = false; }); }
  get hosting() { return !!this.code && this.lease.uid === this.uid && this.now() - this.lease.t < this.cfg.lease; }
  /** 新しい試合を置く。前の試合(prev)がまだそのままのときだけ。 */
  async begin(meta, prev) { const v = await this.db.transaction(`${this.root}/v/m`, (cur) => ((cur?.t ?? 0) === (prev ?? 0) ? meta : undefined)); if (prev && v?.t === meta.t) quiet(this.db.remove(`${this.root}/v/l/${Math.floor(prev)}`)); }
  /** 試合をやめて、支度部屋へもどす。 */
  async clear(prev) { await quiet(this.db.transaction(`${this.root}/v/m`, (cur) => ((cur?.t ?? 0) === prev ? 0 : undefined))); }
  say(i) { if (!this.code) return; const now = this.now(); this.said = `${i}:${Math.round(now)}`; this.bubble = { i, until: now + this.cfg.bubble }; quiet(this.db.set(`${this.mine}/e`, this.said)); }
  /** 部屋を出て、自分の記録を消す。 */
  async leave() {
    if (!this.code) return; clearInterval(this.beat); for (const f of this.stops) f?.(); this.stops = []; const mine = this.mine, root = this.root, last = !this.others.size, host = this.lease.uid === this.uid; this.code = ''; this.others.clear(); this.said = this.bubble = null; this.sent = this.body = ''; this.lease = { uid: '', t: 0 }; this.meta = null; this.onChange();
    // 消してから予約を取り消す。逆にすると、ページを閉じる途中で通信が切れたとき、抜けた人の記録が残ってしまう
    try { await this.db.remove(mine); if (last) { await this.db.remove(`${root}/v`); await this.db.remove(`${root}/h`); } else if (host) await this.db.remove(`${root}/h`); await this.db.cancelOnDisconnect(mine); } catch { /* 切れていれば、予約のほうが消してくれる */ }
  }
}
