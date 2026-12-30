/** 帳面。「したこと」を 1 行ずつ、次の番号に書く。番号は先に書いた人だけが取れるので、全員が同じ順に読む。 */
const key = (n) => `n${String(n).padStart(5, '0')}`;
export class Ledger {
  /** @param {{claim:(path:string,v:string)=>Promise<string>}} store @param {string} path 帳面の場所 @param {(row:string)=>void} read 1 行を読む */
  constructor(store, path, read) { this.store = store; this.path = path; this.read = read; this.next = 1; this.wait = new Map(); this.queue = []; this.busy = false; this.dead = false; }
  /** 届いた行。番号がとんで届いたら、間がうまるまで待つ。 */
  take(k, row) { const n = Number(/^n(\d{5})$/.exec(k)?.[1]); if (!n || n < this.next || this.dead) return; this.wait.set(n, row); while (this.wait.has(this.next)) { const r = this.wait.get(this.next); this.wait.delete(this.next); this.next++; this.read(r); } }
  /** 書く。ok() が false になったら(もう済んだ・状況が変わった)書かずにやめる。 */
  write(row, ok = () => true) { if (this.dead) return; this.queue.push({ row, ok }); this.pump(); }
  async pump() {
    if (this.busy) return; this.busy = true;
    while (this.queue.length && !this.dead) {
      const q = this.queue[0]; if (!q.ok()) { this.queue.shift(); continue; }
      const n = this.next; let got = null; try { got = await this.store.claim(`${this.path}/${key(n)}`, q.row); } catch { await new Promise((r) => setTimeout(r, 400)); continue; }
      if (got === q.row) this.queue.shift(); if (typeof got === 'string') this.take(key(n), got); else await new Promise((r) => setTimeout(r, 200));
    }
    this.busy = false;
  }
  stop() { this.dead = true; this.queue.length = 0; }
}
