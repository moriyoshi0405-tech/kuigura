/** 送り合う内容の作り方と読み方。届いたものはすべて疑って読む(部屋コードを知る人は誰でも書けるため)。ブラウザの機能は使わない。 */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 見まちがえやすい I O 0 1 は使わない
/** 自分の色の候補(前掛けと提灯の色)。 */
export const COLORS = [0xd9a94e, 0xc2453d, 0x3f74b5, 0x4c9a5b, 0x8a5bb0, 0x2f9aa3, 0xe07fa3, 0xe8e2d2];
export const COLOR_NAMES = ['金', '赤', '青', '緑', '紫', '水色', 'もも', '白'];
/** 決まった言葉。番号だけを送るので、自由な文章は送れない(荒らし対策)。 */
export const PHRASES = ['こっち！', 'にげて！', '名札あった', '助けて！', '静かに…', '鐘に集まろう', 'ありがとう', 'まかせて'];
/** 役の希望。'' おまかせ、r 逃げる、n s o 化け物。 */
export const WISHES = ['', 'r', 'n', 's', 'o'];
/** コンピューターの仲間の名前。 */
export const MATES = ['権六', 'おつる', '佐吉', 'お松', '仁平', 'お駒', '弥助', 'おせん'];
export const newCode = (rnd = Math.random) => Array.from({ length: 6 }, () => ALPHA[Math.floor(rnd() * ALPHA.length)]).join('');
/** 入力された部屋コードを整える。使えなければ ''。全角や小文字も受け取る。 */
export function readCode(s) { const c = String(s ?? '').normalize('NFKC').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === 6 && [...c].every((x) => ALPHA.includes(x)) ? c : ''; }
/** 名前。制御文字を除き、12 文字まで。 */
export function readName(s) { const n = [...String(typeof s === 'string' ? s : '').normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 12).join(''); return n || '名のない人'; }
/** 部屋でまだ誰も使っていない色。 */
export function freeColor(taken, mine) { if (!taken.includes(mine)) return mine; const i = COLORS.findIndex((_, k) => !taken.includes(k)); return i < 0 ? mine : i; }
/** 1 人ぶんの記録を読む。i は名札('色:希望:入った時刻:名前')、t は最後の便り、s は体、e はひとこと。使えなければ null。 */
export function readPerson(p) {
  if (!p || typeof p !== 'object' || !Number.isFinite(p.t) || typeof p.i !== 'string' || p.i.length > 80) return null; const m = /^(\d):([rnso]?):(\d{1,14}):(.*)$/s.exec(p.i); if (!m) return null;
  const e = typeof p.e === 'string' && /^\d{1,2}:\d{1,14}$/.test(p.e) ? p.e.split(':').map(Number) : null;
  return { color: COLORS[Number(m[1])] !== undefined ? Number(m[1]) : 0, wish: m[2], since: Number(m[3]), name: readName(m[4]), t: p.t, s: typeof p.s === 'string' ? p.s : '', say: e && PHRASES[e[0]] ? { i: e[0], n: e[1] } : null };
}
export const packPerson = (w) => `${w.color}:${w.wish ?? ''}:${Math.round(w.since)}:${readName(w.name)}`;
/** 部屋の決まり。lv 強さ、mates コンピューターの仲間の数。 */
export function readRules(v) { const m = /^([012]):([0-7])$/.exec(typeof v === 'string' ? v : ''); return m ? { lv: Number(m[1]), mates: Number(m[2]) } : { lv: 1, mates: 0 }; }
/** 役を決める。@param {{id:string,wish:string,since:number}[]} people @returns {{run:string[],mon:{k:string,by:string}[]}} */
export function cast(people, rules, counts, rnd = Math.random) {
  const l = [...people].sort((a, b) => a.since - b.since || (a.id < b.id ? -1 : 1)).slice(0, 8), mon = [], run = [], free = () => ['n', 's', 'o'].filter((k) => !mon.some((m) => m.k === k));
  for (const p of l) { const k = 'nso'.includes(p.wish) && p.wish ? (free().includes(p.wish) ? p.wish : free()[0]) : ''; if (k) mon.push({ k, by: p.id }); else run.push(p.id); }
  const want = Math.min(8, Math.max(run.length + rules.mates, run.length ? 1 : Math.max(rules.mates, 2 + mon.length))); for (let i = 0; run.length < want; i++) run.push(`c${i}`);
  while (mon.length < counts[run.length]) { const f = free(); mon.push({ k: f[Math.floor(rnd() * f.length)], by: '' }); } return { run, mon };
}
