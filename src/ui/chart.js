/** 絵図(蔵の見取り図)。墨の線で描き、目印と仲間だけをのせる。 */
import { BELL, BOARD, EXITS, free, GRID, H, SHRINES, T, W, wx, wz, CX, CY } from '../core/map.js';
import { COLORS } from '../net/protocol.js';
const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
export class Chart {
  constructor(el) { this.el = el; this.base = null; }
  paper(s) { const c = document.createElement('canvas'); c.width = W * s; c.height = H * s; const g = c.getContext('2d'); g.fillStyle = '#d9c7a0'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#2a2019'; g.fillRect(0, 0, c.width, c.height); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (free(x, y, true)) { const k = GRID[y][x]; g.fillStyle = k === 'h' ? '#8d7a58' : '#d9c7a0'; g.fillRect(x * s - 0.5, y * s - 0.5, s + 1, s + 1); } return c; }
  /** @param {object} m Match @param {object} v { role, me, x, z, yaw, color, now, foes, tags } */
  draw(m, v) {
    const r = Math.min(2, devicePixelRatio || 1), w = this.el.clientWidth, s = Math.max(6, Math.round((w * r) / W)); if (!this.base || this.s !== s) { this.s = s; this.base = this.paper(s); this.el.width = W * s; this.el.height = H * s; } const g = this.el.getContext('2d'), X = (x) => (x / T + CX + 0.5) * s, Y = (z) => (z / T + CY + 0.5) * s; g.drawImage(this.base, 0, 0); g.textAlign = 'center'; g.textBaseline = 'middle';
    const word = (t, x, z, c = '#1b120c', k = 1.5) => { g.font = `600 ${s * k}px "Hiragino Mincho ProN","Yu Mincho",serif`; g.lineWidth = s * 0.35; g.strokeStyle = '#d9c7a0'; g.strokeText(t, X(x), Y(z)); g.fillStyle = c; g.fillText(t, X(x), Y(z)); }, dot = (x, z, k, c, e = '#1b120c') => { g.beginPath(); g.arc(X(x), Y(z), s * k, 0, 7); g.fillStyle = c; g.fill(); if (e) { g.lineWidth = Math.max(1, s * 0.12); g.strokeStyle = e; g.stroke(); } };
    word('鐘', BELL.x, BELL.z, '#7a1e10', 2); word('名札掛け', BOARD.x, BOARD.z + 1.4, '#7a1e10', 1.15); SHRINES.forEach((p) => word('神', p.x, p.z, '#27506e', 1.7)); EXITS.forEach((e, i) => { const on = m.st.bellAt && i === m.st.lay.exit; word('戸', wx(e.x), wz(e.y), on ? '#c93a20' : '#5b4a36', on ? 2.8 : 1.8); });
    for (const b of m.st.barrels) if (b.st === 1) { const x = b.tile % W, y = Math.floor(b.tile / W); g.fillStyle = '#6b3d1d'; g.fillRect(x * s + 1, y * s + 1, s - 2, s - 2); }
    for (const t of v.tags ?? []) dot(t.x, t.z, 0.42, '#4aa3cf'); for (const u of m.st.runners.values()) { const n = m.st.nameAt(u.id, v.now); if (n && v.role !== 'm') { dot(n.x, n.z, 0.6, '#d9452c'); word('名', n.x, n.z, '#fff', 0.9); } } for (const k of m.marks) if (v.role !== 'm') dot(k.x, k.z, 0.5, '#7fd9ff');
    for (const a of v.foes ?? []) { dot(a.x, a.z, 0.75, '#1b120c'); word({ n: '長', s: '逆', o: '桶' }[a.k], a.x, a.z, '#ff7a5c', 1.05); }
    for (const a of v.mates ?? []) dot(a.x, a.z, 0.55, hex(COLORS[v.color(a.id)] ?? 0xffffff)); g.save(); g.translate(X(v.x), Y(v.z)); g.rotate(-v.yaw + Math.PI); g.beginPath(); g.moveTo(0, -s * 1.15); g.lineTo(s * 0.72, s * 0.8); g.lineTo(0, s * 0.4); g.lineTo(-s * 0.72, s * 0.8); g.closePath(); g.fillStyle = '#c93a20'; g.strokeStyle = '#fff6e2'; g.lineWidth = s * 0.18; g.fill(); g.stroke(); g.restore();
  }
}
