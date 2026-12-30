/** 化け物と蔵人の体。動きは assets/*.glb の中のものを、いまの動作に合わせて選び、足の運びを速さにそろえる。 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
import { COLORS } from '../net/protocol.js';
import { BUSY, LIGHT, PULL } from '../core/pose.js';
import { ambientAt } from './level.js';
import { U } from './geo.js';
const FILES = { n: 'nagate', s: 'sakabai', o: 'okezumi', r: 'kurabito' }, store = {};
export async function loadFigures(url, onStep = () => {}, small = false) {
  const L = new GLTFLoader(); await Promise.all(Object.entries(FILES).map(async ([k, f]) => { const [g, j] = await Promise.all([L.loadAsync(`${url}${f}.glb`), fetch(`${url}${f}.json`).then((r) => r.json())]); g.scene.traverse((o) => { if (!o.isMesh) return; o.frustumCulled = false; const m = o.material; if (small) for (const t of [m.map, m.normalMap]) if (t) shrink(t, 1024); for (const t of [m.map, m.normalMap]) if (t) t.anisotropy = 4; }); store[k] = { scene: g.scene, clips: Object.fromEntries(g.animations.map((a) => [a.name, a])), info: j }; onStep(); }));
}
/** スマホ用に、絵を小さくしてから渡す。 */
function shrink(t, max) { const i = t.image; if (!i || i.width <= max) return; const c = document.createElement('canvas'); c.width = c.height = max; c.getContext('2d').drawImage(i, 0, 0, max, max); t.image = c; t.needsUpdate = true; }
export const info = (k) => store[k]?.info;
/** 焼きこみの明かりを、体にも足す。 */
function lit(m, glow, o = {}) { const q = m.clone(); q.onBeforeCompile = (s) => { s.uniforms.uGlow = glow; s.uniforms.uFlick = U.flick; s.uniforms.uBoost = U.boost; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uGlow;uniform float uFlick,uBoost;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance+=diffuseColor.rgb*uGlow*uFlick*uBoost*(.55+.45*vNormal.y);'); }; q.customProgramCacheKey = () => `lit${o.key ?? ''}`; return q; }
let halo = null; const haloTex = () => { if (halo) return halo; const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.18, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); halo = new THREE.CanvasTexture(c); return halo; };
export function glowSprite(color, size, o = {}) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex(), color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, depthTest: !o.through, fog: !o.through, opacity: o.opacity ?? 1, sizeAttenuation: true })); s.scale.setScalar(size); return s; }
/** 頭や手が床に沈む動きだけ、少し持ち上げる(dev の low() で測った値)。 */
const LOW = { s: { search: 0.16, attack: 0.11, stun: 0.10, run: 0.05, walk: 0.04 }, n: { run: 0.04, walk: 0.04 }, r: { run: 0.03, walk: 0.02 } };
const EYE = { n: 0xffb45a, s: 0xff4a2a, o: 0xe8ff9a };
export class Figure {
  constructor(kind, o = {}) {
    const S = store[kind]; this.kind = kind; this.info = S.info; this.root = new THREE.Group(); this.body = clone(S.scene); this.body.scale.setScalar(S.info.scale); this.root.add(this.body); this.glow = { value: new THREE.Color(0, 0, 0) }; this.mix = new THREE.AnimationMixer(this.body); this.act = {}; this.now = ''; this.shake = 0; this.meshes = []; this.bones = {};
    this.body.traverse((m) => { if (m.isBone) this.bones[m.name.replace(/\./g, '')] = m; if (!m.isMesh) return; this.meshes.push(m); const n = m.material.name; if (n === 'Eyes' || n === 'Glow') { m.material = m.material.clone(); m.material.emissiveIntensity = n === 'Eyes' ? 5 : 3; if (n === 'Glow') this.lampMat = m.material; } else { m.material = lit(m.material, this.glow, { key: n }); if (n === 'Skin') m.material.color.setScalar(0.62); if (n === 'Tint') m.material.color.setHex(COLORS[o.color ?? 0]); if (n === 'Hair') { m.material.side = THREE.DoubleSide; } } m.castShadow = n !== 'Hair' && n !== 'Eyes' && !o.noShadow; m.receiveShadow = false; m.frustumCulled = false; });
    for (const [n, c] of Object.entries(S.clips)) { const a = this.mix.clipAction(c); a.enabled = true; a.setEffectiveWeight(0); this.act[n] = a; } if (kind !== 'r' && !o.arms) this.eyes(); if (o.arms) this.onlyArms(kind); this.play('idle', 0); this.mix.update(Math.random() * 2);
  }
  setColor(c) { for (const m of this.meshes) if (m.material.name === 'Tint') m.material.color.setHex(COLORS[c] ?? COLORS[0]); }
  /** 遠くの闇でも光る目。 */
  eyes() { const e = this.meshes.find((m) => m.material.name === 'Eyes'), head = this.bones.head; if (!e || !head) return; const p = e.geometry.attributes.position, s = [new THREE.Vector3(), new THREE.Vector3()], n = [0, 0], v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = v.x > 0 ? 0 : 1; s[k].add(v); n[k]++; } const inv = e.skeleton.boneInverses[e.skeleton.bones.indexOf(head)]; this.eye = s.map((q, k) => { q.divideScalar(n[k]).applyMatrix4(inv); const g = glowSprite(EYE[this.kind], 0.07, { opacity: 0.9 }); g.position.copy(q); head.add(g); return g; }); }
  /** 一人称用: 腕だけを残す。 */
  onlyArms(kind) { const keep = /^(upperarm|lowerarm|hand|f\d)/; for (const m of this.meshes) { if (!m.isSkinnedMesh) continue; const g = m.geometry.clone(), ok = m.skeleton.bones.map((b) => keep.test(b.name) && (kind !== 'r' || /R$/.test(b.name))), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, good = (i) => { let w = 0; for (let k = 0; k < 4; k++) if (ok[si.getComponent(i, k)]) w += sw.getComponent(i, k); return w > 0.6; }, ix = g.index.array, out = []; for (let i = 0; i < ix.length; i += 3) if (good(ix[i]) && good(ix[i + 1]) && good(ix[i + 2])) out.push(ix[i], ix[i + 1], ix[i + 2]); g.setIndex(out); m.geometry = g; m.visible = out.length > 0; m.castShadow = false; } }
  play(n, fade = 0.2, o = {}) { if (!this.act[n] || this.now === n) return this.act[n]; const a = this.act[n], b = this.act[this.now]; a.reset(); a.setLoop(o.once ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = true; a.paused = !!o.still; a.play(); if (fade && b) { a.setEffectiveWeight(1); b.crossFadeTo(a, fade, false); } else { a.setEffectiveWeight(1); if (b) b.stop(); } this.now = n; return a; }
  /** @param {number} dt @param {object} a 体(core/actor) @param {number} now @param {object} cfg */
  pose(dt, a, now, cfg) {
    if (a.side === 'm') this.monster(dt, a, now, cfg); else this.runner(dt, a); this.mix.update(dt); this.up = (this.up ?? 0) + ((LOW[this.kind]?.[this.now] ?? 0) - (this.up ?? 0)) * Math.min(1, dt * 9); this.root.position.set(a.x, (this.lift ?? 0) + this.up, a.z); this.root.rotation.y = a.yaw; const g = ambientAt(a.x, a.z), k = 1 - Math.exp(-dt * 6); this.glow.value.r += (g[0] - this.glow.value.r) * k; this.glow.value.g += (g[1] - this.glow.value.g) * k; this.glow.value.b += (g[2] - this.glow.value.b) * k;
  }
  move(speed, walk, run) { const s = this.info.scale, I = this.info.speed; if (speed < 0.25) { this.play('idle', 0.28); this.act.idle.timeScale = 1; } else if (speed < walk * 1.25) { this.play('walk', 0.22).timeScale = speed / (I.walk * s); } else this.play('run', 0.18).timeScale = Math.min(2.4, speed / (I.run * s)); }
  runner(dt, a) { const f = a.flags ?? 0; if (f & PULL) this.play('pull', 0.2); else if (f & BUSY) this.play('act', 0.18); else if (a.scared && a.speed < 0.3) this.play('fear', 0.25); else this.move(a.speed, 2.9, 5); if (this.lampMat) this.lampMat.emissiveIntensity = f & LIGHT ? 4 : 0; }
  monster(dt, a, now, cfg) {
    const m = cfg.monster[a.k], md = a.mode, k = a.act, s = k ? (now - k.t) / 1000 : 9; this.lift = 0; this.body.visible = md !== 'vat' && md !== 'hop'; const at = (n, p) => { const c = this.play(n, 0.10, { still: true }); c.paused = true; c.time = Math.max(0, Math.min(0.999, p)) * c.getClip().duration; };
    if (md === 'wind' || md === 'hit' || md === 'miss') { const p = md === 'miss' && s > m.wind + m.hit ? 0.62 + 0.38 * Math.min(1, (s - m.wind - m.hit) / m.miss) : s < m.wind ? 0.40 * (s / m.wind) : 0.40 + 0.22 * Math.min(1, (s - m.wind) / m.hit); if (k?.k === 'j') return at('attack', 0.62 + 0.38 * Math.min(1, (s - 0.8) / cfg.power.leap.miss)); return at('attack', p); }
    if (md === 'leap') { const w = cfg.power.leap; if (s < w.wind) return at('attack', 0.38 * (s / w.wind)); const q = Math.min(1, (s - w.wind) / w.time); this.lift = Math.sin(q * Math.PI) * 0.75; return at('attack', 0.40 + 0.22 * q); }
    if (md === 'stun' || md === 'stagger') { this.play('stun', 0.12).timeScale = md === 'stun' ? 0.7 : 1.3; return; } if (md === 'feed') { this.play('grab', 0.12, { once: true }).timeScale = 0.75; return; }
    if (md === 'hide') return at('hide', s / cfg.power.vat.hide); if (md === 'burst' || md === 'out') return at('emerge', s / (md === 'burst' ? 0.62 : cfg.power.vat.out)); if (md === 'vat' || md === 'hop') return at('hide', 1);
    if (md === 'rush') { this.play('run', 0.12).timeScale = 2.1; return; } if (k?.k === 'c' && s < 1.7 && a.speed < 1.2) { this.play('call', 0.15); return; } if (k?.k === 'm' && s < 2.2 && a.speed < 0.8) { this.play('attack', 0.1).timeScale = 1.6; return; }
    if (a.speed < 0.25) { this.still = (this.still ?? 0) + dt; this.play(this.still > 6 && this.still % 14 > 9 && this.act.search ? 'search' : 'idle', 0.35); this.act[this.now].timeScale = 1; } else { this.still = 0; this.move(a.speed, m.walk, m.run); }
  }
  dispose() { this.mix.stopAllAction(); this.root.removeFromParent(); for (const m of this.meshes) m.material.dispose?.(); }
}
