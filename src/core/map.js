/**
 * 蔵の地下の見取り図。1 マス 2.4m。# 壁、h 逆這いだけが通れる抜け穴、小文字 x 大きな桶や棚(通れない)。
 * O 大蔵(鐘と名札掛け) V 仕込み蔵 K 麹室 T 樽置き場 S 蔵人部屋 W 水路 . 廊下 n くぼみ
 */
export const T = 2.4, W = 41, H = 33, CX = 20, CY = 16;
const RAW = `
#########################################
#.............#.........................#
#.###.#######.h.#.#########h#.#########.#
#.#VVVVVVVVV#.#.#...........#KKKKKKK....#
#.#VVVVVVVVV#.#.#.#.#.#####.#KKKKKKK#.###
#.#VVVVVVVVV#.#...#...#.....#KKKKKKK#...#
#.#VVVVVVVVV..#.#####.#.###.#KKKKKKK#.#.#
#.#VVVVVVVVV#.#.......h......KKKKKKK#...#
#.#VVVVVVVVV#.###.#####.####h######.###.#
#..VVVVVVVVV#.#.......#.#.......#.......#
#.######.####.#.###.#.#.#.#.###.#.#####.#
#.............#...........#.#...#.#.....#
#.###.#.#####h######.######.#.###.#.###.#
#.....#.......##OOOOOOOOO##.#.....#.....#
#.#####.#.###.n#OOOOOOOOO#n.#.#.#.##h####
#.........#...##OOOOOOOOO##.#...#.......#
#.#.#.#####.#.##OOOOOOOOO##.#.#####.###.#
#.#.#.......#.##OOOOOOOOO##.#..SSSSSSS#.#
#.#.#.#####.#.n#OOOOOOOOO#n.#.#SSSSSSS#.#
#.#TTTTTTT#.#.##OOOOOOOOO##...#SSSSSSS#.#
#.#TTTTTTT..#.#####.####.##.#.#SSSSSSS#.#
#.#TTTTTTT#.................#.#SSSSSSS#.#
#.#TTTTTTT#h#######.#########.#.#####.#.#
#.#TTTTTTT#.........#.........#.........#
#..TTTTTTT#.#######.#.#####h###.#####h#.#
#.#TTTTTTT#...........................#.#
#.#####.#############.#########.#.#.#.#.#
#.#.............................#.#.#.#.#
#.#.#.#.#.######.######.#####.###.#.#.#.#
#.#...#.#WWWWWWWWWWWWWWWWWWWWWWW#.#...#.#
#.#h###.#WWWWWWWWWWWWWWWWWWWWWWW#.##h##.#
#.......#########################.......#
#########################################`.trim().split('\n');
const BLOCK = [[5, 4], [7, 4], [9, 4], [5, 6], [7, 6], [9, 6], [5, 8], [7, 8], [9, 8], [4, 20], [5, 20], [7, 20], [8, 20], [4, 22], [6, 22], [8, 22], [4, 24], [5, 24], [7, 24], [8, 24], [31, 4], [31, 6], [33, 4], [33, 6], [33, 18], [33, 20], [35, 18], [35, 20], [18, 14], [22, 14], [18, 18], [22, 18]];
export const GRID = RAW.map((r) => [...r]), BLOCKS = BLOCK.map(([x, y]) => ({ x, y, c: GRID[y][x] })); for (const [x, y] of BLOCK) GRID[y][x] = 'x';
export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export const at = (tx, ty) => GRID[ty]?.[tx] ?? '#', wx = (tx) => (tx - CX) * T, wz = (ty) => (ty - CY) * T, tx = (x) => Math.round(x / T) + CX, ty = (z) => Math.round(z / T) + CY, id = (x, y) => y * W + x, of = (i) => [i % W, Math.floor(i / W)];
/** 通れるか。crawl: 逆這いは抜け穴も通る。 */
export const free = (x, y, crawl = false) => { const c = at(x, y); return c !== '#' && c !== 'x' && (c !== 'h' || crawl); };
export const zone = (x, y) => { const c = at(x, y); return c === 'x' ? BLOCKS.find((b) => b.x === x && b.y === y).c : c; };
export const tileOf = (x, z) => id(tx(x), ty(z));

/** 決まった種から同じ並びを作る乱数。 */
export function random(seed) { let s = (seed >>> 0) || 1; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// --- 道のり: すべてのマスどうしを先に計算しておく(770×770)
const cells = []; for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (free(x, y, true)) cells.push(id(x, y));
export const CELLS = cells.filter((i) => GRID[Math.floor(i / W)][i % W] !== 'h');
function field(from, crawl, shut) { const d = new Uint8Array(W * H).fill(255), q = [from]; d[from] = 0; for (let k = 0; k < q.length; k++) { const i = q[k], x = i % W, y = (i - x) / W; for (const [a, b] of DIRS) { const j = i + a + b * W; if (d[j] === 255 && free(x + a, y + b, crawl) && !shut?.has(j)) { d[j] = Math.min(254, d[i] + 1); q.push(j); } } } return d; }
const WALK = new Map(), CRAWL = new Map(); for (const i of cells) { CRAWL.set(i, field(i, true)); WALK.set(i, field(i, false)); }
/** マスどうしの道のり(マスの数)。届かなければ 255。 */
export const steps = (a, b, crawl = false) => (crawl ? CRAWL : WALK).get(a)?.[b] ?? 255;
/** ふさがった樽をよけた道のり。 */
export const detour = (from, shut) => (shut?.size ? field(from, false, shut) : WALK.get(from));
/** いちばん近い、通れるマス。壁ぎわで少しめりこんだ位置でも答えを返す。 */
export function snap(x, z, crawl = false) { const a = tx(x), b = ty(z); if (free(a, b, crawl)) return id(a, b); let best = -1, d = 1e9; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (free(a + i, b + j, crawl)) { const q = Math.hypot(wx(a + i) - x, wz(b + j) - z); if (q < d) { d = q; best = id(a + i, b + j); } } return best < 0 ? id(CX, CY + 1) : best; }

/** 見通し。壁・抜け穴・大きな桶でさえぎられる。 */
export function clear(x0, z0, x1, z1) {
  let a = tx(x0), b = ty(z0); const ex = tx(x1), ey = ty(z1), dx = x1 - x0, dz = z1 - z0, sx = Math.sign(dx), sy = Math.sign(dz); let mx = sx ? (wx(a) + (sx * T) / 2 - x0) / dx : Infinity, my = sy ? (wz(b) + (sy * T) / 2 - z0) / dz : Infinity; const ix = sx ? T / Math.abs(dx) : Infinity, iy = sy ? T / Math.abs(dz) : Infinity;
  for (let k = 0; k < 90; k++) { if (a === ex && b === ey) return true; if (mx < my) { a += sx; mx += ix; } else { b += sy; my += iy; } if (!free(a, b)) return a === ex && b === ey; }
  return true;
}

// --- 物の置き場所(いつも同じ)
const N4 = (i) => { const [x, y] = of(i); return DIRS.map(([a, b]) => free(x + a, y + b)); }, wallSide = (i) => { const [x, y] = of(i); return DIRS.findIndex(([a, b]) => at(x + a, y + b) === '#'); };
function spread(list, n, gap, seed, start = []) { const r = random(seed), out = [...start], l = list.map((i) => [r(), i]).sort((a, b) => a[0] - b[0]).map((q) => q[1]); for (const i of l) if (out.length < n + start.length && out.every((j) => steps(i, j) > gap)) out.push(i); return out.slice(start.length); }
const place = (i, k, d) => { const [x, y] = of(i), [a, b] = DIRS[k]; return { tile: i, x: wx(x) + a * (T / 2 - d), z: wz(y) + b * (T / 2 - d), dir: k }; };
const plain = CELLS.filter((i) => '.n'.includes(zone(...of(i)))), corner = plain.filter((i) => { const n = N4(i); return n.filter(Boolean).length === 2 && !(n[0] && n[2]) && !(n[1] && n[3]); });
/** ふつうの大きさの桶。桶棲みは、このどれかにまぎれこむ。 */
export const VATS = [...spread(corner, 15, 5, 11).map((i) => { const n = N4(i), sx = n[0] ? -1 : 1, sz = n[1] ? -1 : 1, [x, y] = of(i); return { tile: i, x: wx(x) + sx * 0.60, z: wz(y) + sz * 0.60 }; }), ...[[3, 9], [11, 3], [11, 9], [3, 19], [9, 25], [29, 7], [35, 3], [31, 21], [37, 17], [16, 13], [24, 19], [10, 30], [21, 29], [30, 30]].map(([x, y]) => { const sx = free(x + 1, y) && !free(x - 1, y) ? -1 : 1, sz = free(x, y + 1) && !free(x, y - 1) ? -1 : 1; return { tile: id(x, y), x: wx(x) + sx * 0.6, z: wz(y) + sz * 0.6 }; })];
export const VAT_R = 0.52;
/** 倒せる樽の山。まっすぐな廊下の片がわに積んである。 */
export const BARRELS = spread(plain.filter((i) => { const n = N4(i); return (n[0] && n[2] && !n[1] && !n[3]) || (n[1] && n[3] && !n[0] && !n[2]); }), 16, 8, 23, VATS.map((v) => v.tile)).map((i) => { const n = N4(i), k = n[0] ? 1 : 0; return { ...place(i, i % 2 ? k : k + 2, 0.34), along: n[0] ? 'x' : 'z' }; });
/** 盛り塩の神棚。名無しになった仲間を、ここでも呼びもどせる。 */
export const SHRINES = [[14, 7], [1, 25], [39, 9], [27, 27], [27, 14]].map(([x, y]) => { let best = null; for (const i of plain) if (wallSide(i) >= 0 && ![...VATS, ...BARRELS].some((v) => v.tile === i)) { const [a, b] = of(i), d = Math.hypot(a - x, b - y); if (!best || d < best.d) best = { d, i }; } return place(best.i, wallSide(best.i), 0.22); });
/** 名札のかかる場所の候補。 */
export const SPOTS = (() => { const no = new Set([...VATS, ...BARRELS, ...SHRINES].map((v) => v.tile)); const l = CELLS.filter((i) => !no.has(i) && wallSide(i) >= 0 && zone(...of(i)) !== 'O'); return spread(l, 46, 4, 31).map((i) => place(i, wallSide(i), 0.07)); })();
/** 天井の電球(焼きこみの明かり)。c: 色の種類 0 だいだい 1 青白い 2 緑がかった */
export const LAMPS = [...spread(CELLS.filter((i) => !'x'.includes(at(...of(i))) && zone(...of(i)) !== 'O'), 30, 6, 47).map((i, k) => ({ x: wx(of(i)[0]), z: wz(of(i)[1]), tile: i, c: k % 7 === 3 ? 2 : k % 5 === 1 ? 1 : 0, p: 0.7 + ((k * 37) % 10) / 16, flick: k % 4 === 0 })), { x: 0, z: -3.6, tile: id(20, 14), c: 0, p: 1.5, flick: false }, { x: 0, z: 4.4, tile: id(20, 18), c: 0, p: 1.2, flick: false }];
/** 鐘と名札掛け(大蔵のまん中)。 */
export const BELL = { x: 0, z: 0, r: 0.85 }, BOARD = { x: 0, z: wz(13) - T / 2 + 0.12, reach: 2.6 };
/** 出口の候補。どれが開くかは鐘が鳴るまで分からない。 */
export const EXITS = [{ name: '北の石段', x: 20, y: 0, d: 3 }, { name: '東の荷揚げ口', x: 40, y: 16, d: 0 }, { name: '南の水門', x: 4, y: 32, d: 1 }].map((e) => ({ ...e, wx: wx(e.x), wz: wz(e.y), tile: id(e.x - DIRS[e.d][0], e.y - DIRS[e.d][1]) }));
export const SPAWN = Array.from({ length: 8 }, (_, k) => { const a = (k / 8) * Math.PI * 2 + 0.4; return { x: Math.cos(a) * 3.1, z: Math.sin(a) * 3.1 }; });
export const LAIRS = [[5, 1], [38, 25], [3, 29], [37, 3], [12, 27]].map(([x, y]) => { let b = null; for (const i of plain) { const [u, v] = of(i), d = Math.hypot(u - x, v - y); if (!b || d < b.d) b = { d, i }; } const [u, v] = of(b.i); return { x: wx(u), z: wz(v), tile: b.i }; });

/** この試合の名札の場所・樽・出口。みんな同じ種から同じ答えになる。 */
export function layout(seed, cfg, n) {
  const r = random(seed), want = cfg.tags[n], near = cfg.near[n], home = id(CX, CY + 1), s = SPOTS.map((p, i) => ({ i, d: steps(p.tile, home), k: r() })).filter((p) => p.d <= near && p.d > 6).sort((a, b) => a.k - b.k), tags = [];
  for (let gap = 12; tags.length < want && gap >= 0; gap -= 3) for (const p of s) if (tags.length < want && !tags.includes(p.i) && tags.every((q) => steps(SPOTS[q].tile, SPOTS[p.i].tile) >= gap)) tags.push(p.i);
  const barrels = BARRELS.map((_, i) => [r(), i]).sort((a, b) => a[0] - b[0]).slice(0, 12).map((q) => q[1]).sort((a, b) => a - b);
  return { tags, barrels, exit: Math.floor(r() * EXITS.length), lairs: LAIRS.map((_, i) => [r(), i]).sort((a, b) => a[0] - b[0]).map((q) => q[1]) };
}
