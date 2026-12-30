/** 形を1つにまとめていく箱。絵は4×4の1枚(assets/kura_*.webp)のどのマスを使うかで選ぶ。glow: 焼きこんだ明かり。 */
import * as THREE from 'three';
export const CELL = { earth: 0, planks: 1, mat: 2, flag: 3, plaster: 4, lath: 5, boards: 6, rock: 7, ceil: 8, cedar: 9, stave: 10, komo: 11, rope: 12, paper: 13, iron: 14, grain: 15 };
const PAD = 1.6 / 512;
export class Geo {
  constructor(light = null) { this.p = []; this.n = []; this.u = []; this.g = []; this.c = []; this.i = []; this.light = light; this.tint = [1, 1, 1]; }
  vert(x, y, z, nx, ny, nz, cell, u, v) { const cx = cell % 4, cy = Math.floor(cell / 4); this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push((cx + PAD + Math.min(1, Math.max(0, u)) * (1 - 2 * PAD)) / 4, 1 - (cy + 1 - PAD - Math.min(1, Math.max(0, v)) * (1 - 2 * PAD)) / 4); const g = this.light ? this.light(x, y, z, nx, ny, nz) : [0, 0, 0]; this.g.push(g[0], g[1], g[2]); this.c.push(...this.tint); return this.p.length / 3 - 1; }
  /** 四角い面を m×n に分けて置く。o 左下、a 右へ、b 上へ(長さつき)。 */
  quad(o, a, b, cell, m = 1, n = 1, uv = [0, 0, 1, 1]) { const N = new THREE.Vector3(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]).normalize(), s = this.p.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= m; i++) { const u = i / m, v = j / n; this.vert(o[0] + a[0] * u + b[0] * v, o[1] + a[1] * u + b[1] * v, o[2] + a[2] * u + b[2] * v, N.x, N.y, N.z, cell, uv[0] + (uv[2] - uv[0]) * u, uv[1] + (uv[3] - uv[1]) * v); } for (let j = 0; j < n; j++) for (let i = 0; i < m; i++) { const q = s + j * (m + 1) + i; this.i.push(q, q + 1, q + m + 2, q, q + m + 2, q + m + 1); } }
  /** 直方体。c 中心、s 大きさ、yaw 向き。skip: 描かない面('d' 下)。 */
  box(c, s, cell, yaw = 0, uv = null) { const [w, h, d] = s, cs = Math.cos(yaw), sn = Math.sin(yaw), R = (x, y, z) => [c[0] + x * cs + z * sn, c[1] + y, c[2] - x * sn + z * cs], V = (x, y, z) => [x * cs + z * sn, y, -x * sn + z * cs], f = (l) => Math.min(1, l / 2.4); const q = (o, a, b, l, m) => this.quad(R(...o), V(...a), V(...b), cell, 1, 1, uv ?? [0, 0, f(l), f(m)]); q([-w / 2, -h / 2, d / 2], [w, 0, 0], [0, h, 0], w, h); q([w / 2, -h / 2, -d / 2], [-w, 0, 0], [0, h, 0], w, h); q([w / 2, -h / 2, d / 2], [0, 0, -d], [0, h, 0], d, h); q([-w / 2, -h / 2, -d / 2], [0, 0, d], [0, h, 0], d, h); q([-w / 2, h / 2, d / 2], [w, 0, 0], [0, 0, -d], w, d); q([-w / 2, -h / 2, -d / 2], [w, 0, 0], [0, 0, d], w, d); }
  /** 回した形。prof [[半径, 高さ], …] 下から上へ。vv で絵のたて位置を決める。 */
  lathe(c, prof, cell, seg = 16, wrap = 1, axis = null) { const s = this.p.length / 3, k = prof.length, H = prof.at(-1)[1] - prof[0][1] || 1; const A = axis ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]], T = (x, y, z) => [A[0][0] * x + A[1][0] * y + A[2][0] * z, A[0][1] * x + A[1][1] * y + A[2][1] * z, A[0][2] * x + A[1][2] * y + A[2][2] * z];
    for (let j = 0; j < k; j++) { const a = prof[Math.max(0, j - 1)], b = prof[Math.min(k - 1, j + 1)], tx = b[0] - a[0], ty = b[1] - a[1], l = Math.hypot(tx, ty) || 1; for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2, x = Math.sin(t), z = Math.cos(t), q = T(x * prof[j][0], prof[j][1], z * prof[j][0]), m = T((x * ty) / l, -tx / l, (z * ty) / l), u = Math.abs((((i / seg) * wrap * 2) % 2) - 1); this.vert(c[0] + q[0], c[1] + q[1], c[2] + q[2], m[0], m[1], m[2], cell, wrap === 1 ? i / seg : u, prof[j][2] ?? (prof[j][1] - prof[0][1]) / H); } }
    for (let j = 0; j < k - 1; j++) for (let i = 0; i < seg; i++) { const q = s + j * (seg + 1) + i; this.i.push(q, q + 1, q + seg + 2, q, q + seg + 2, q + seg + 1); } }
  /** ふた(円い面)。 */
  disc(c, r, cell, seg = 16, up = 1, axis = null) { const s = this.p.length / 3, A = axis ?? [[1, 0, 0], [0, 1, 0], [0, 0, 1]], T = (x, y, z) => [A[0][0] * x + A[1][0] * y + A[2][0] * z, A[0][1] * x + A[1][1] * y + A[2][1] * z, A[0][2] * x + A[1][2] * y + A[2][2] * z], n = T(0, up, 0), k = Math.min(0.5, r / 2.4); this.vert(...c, ...n, cell, 0.5, 0.5); for (let i = 0; i <= seg; i++) { const t = (i / seg) * Math.PI * 2, q = T(Math.sin(t) * r, 0, Math.cos(t) * r); this.vert(c[0] + q[0], c[1] + q[1], c[2] + q[2], ...n, cell, 0.5 + Math.sin(t) * k, 0.5 + Math.cos(t) * k); } for (let i = 0; i < seg; i++) up > 0 ? this.i.push(s, s + 1 + i, s + 2 + i) : this.i.push(s, s + 2 + i, s + 1 + i); }
  get empty() { return !this.i.length; }
  build() { const g = new THREE.BufferGeometry(), m = Math.max(1, ...this.g); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('glow', new THREE.Float32BufferAttribute(this.g, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g; }
}
/** みんなで使う値。flick 明かりのゆらぎ、boost 焼きこみの明るさ、sight 役ごとの見え方。 */
export const U = { flick: { value: 1 }, boost: { value: 1 }, pulse: { value: 0 } };
/** 焼きこんだ明かりを足す材質。inst: 並べて置く物は、置き場所ごとの明かり(iGlow)を使う。 */
export function kuraMaterial(color, shape, o = {}) {
  const m = new THREE.MeshStandardMaterial({ map: color, normalMap: shape, roughness: 1, metalness: o.metal ?? 0, vertexColors: true, normalScale: new THREE.Vector2(o.bump ?? 1.5, o.bump ?? 1.5), side: o.side ?? THREE.FrontSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uFlick = U.flick; s.uniforms.uBoost = U.boost; s.uniforms.uSelf = { value: o.self ?? 0 };
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec3 ${o.inst ? 'iGlow' : 'glow'};\nvarying vec3 vGlow;`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvGlow=${o.inst ? 'iGlow' : 'glow'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGlow;uniform float uFlick,uBoost,uSelf;')
      .replace('#include <normal_fragment_maps>', 'vec4 shp=texture2D(normalMap,vNormalMapUv);vec3 mapN=vec3(shp.xy*2.-1.,0.);mapN.xy*=normalScale;mapN.z=1.;normal=normalize(tbn*normalize(mapN));')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*texture2D(normalMap,vNormalMapUv).b;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance+=diffuseColor.rgb*vGlow*uFlick*uBoost+diffuseColor.rgb*uSelf;');
  };
  m.customProgramCacheKey = () => `kura${o.inst ? 'i' : 'm'}`; return m;
}
