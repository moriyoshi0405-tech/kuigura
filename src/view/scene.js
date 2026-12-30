/** 画面を描く。カメラ・明かり・体・霧・解像度の自動調整。遊びの決まりは知らない。 */
import * as THREE from 'three';
import { BELL, clear, EXITS, T } from '../core/map.js';
import { LIGHT } from '../core/pose.js';
import { kuraMaterial, U } from './geo.js';
import { ambientAt, buildLevel } from './level.js';
import { Things } from './things.js';
import { Figure, glowSprite, info, loadFigures } from './figure.js';
const hyp = Math.hypot, V = new THREE.Vector3(), V2 = new THREE.Vector3(), lerp = (a, b, k) => a + (b - a) * k;
/** 支度部屋で姿を見せる場所。 */
export const STAGE = { x: -16.8, z: -26.4, yaw: 0 };
export class Scene {
  constructor(canvas, cfg, o = {}) {
    this.cfg = cfg; this.o = o; this.phone = !!o.phone; const r = (this.gl = new THREE.WebGLRenderer({ canvas, antialias: !this.phone, powerPreference: 'high-performance', preserveDrawingBuffer: !!o.keep })); r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.5; r.shadowMap.enabled = !this.phone; r.shadowMap.type = THREE.PCFShadowMap; r.info.autoReset = true;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x040508); this.scene.fog = new THREE.FogExp2(0x040508, 0.052); this.cam = new THREE.PerspectiveCamera(cfg.render.fov, 1, 0.06, 60); this.cam.rotation.order = 'YXZ'; this.scene.add(this.cam);
    this.hemi = new THREE.HemisphereLight(0x5a6c8c, 0x2a1c14, 0.32); this.scene.add(this.hemi); this.lamp = this.spot(0xffc98a, 26, !this.phone); this.scene.add(this.lamp, this.lamp.target); this.pool = Array.from({ length: this.phone ? 1 : 2 }, () => { const l = this.spot(0xffc080, 0, false); this.scene.add(l, l.target); return l; }); this.near = new THREE.PointLight(0xffb070, 0, 9, 1.6); this.scene.add(this.near);
    this.figs = new Map(); this.scale = Math.min(cfg.render.startScale, devicePixelRatio || 1); this.ms = 16; this.slowT = 0; this.bright = 1; this.shake = 0; this.eye = { x: 0, y: 1.5, z: 4, yaw: 0, pitch: 0 }; this.bob = 0; this.t = 0; this.role = 'r'; this.resize();
  }
  spot(c, i, sh) { const l = new THREE.SpotLight(c, i, 32, 0.66, 1, 1.05); if (sh) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.camera.near = 0.3; l.shadow.camera.far = 18; l.shadow.bias = -0.002; l.shadow.radius = 3; } return l; }
  async load(base, onStep = () => {}) {
    const L = new THREE.TextureLoader(), tex = async (n, srgb) => { const t = await L.loadAsync(`${base}${n}.webp`); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = this.phone ? 2 : 8; onStep(); return t; }, [c, s] = await Promise.all([tex('kura_color', true), tex('kura_shape', false), loadFigures(base, onStep, this.phone)]); this.mat = kuraMaterial(c, s); this.level = buildLevel(this.mat); this.scene.add(this.level); this.things = new Things(this.scene, c, s, {}); onStep();
  }
  resize() { const w = innerWidth, h = innerHeight; this.gl.setPixelRatio(this.scale); this.gl.setSize(w, h, false); this.cam.aspect = w / h; this.cam.fov = this.fovFor(w / h); this.cam.updateProjectionMatrix(); }
  /** 縦長の画面では、横に見える広さが足りなくなるので、縦を広げる。 */
  fovFor(a) { const f = this.cfg.render.fov; return a >= 1 ? f - 6 : Math.min(88, f + (1 - a) * 22); }
  /** 重ければ解像度を下げ、軽ければ上げる。 */
  tune(ms) { if (ms > 250) return; const R = this.cfg.render; this.ms = lerp(this.ms, Math.min(ms, 120), 0.05); this.slowT += ms; if (this.slowT < 1600) return; this.slowT = 0; const top = Math.min(R.maxScale, devicePixelRatio || 1, this.phone ? 1.6 : 1.5); const n = this.ms > R.targetMs ? Math.max(R.minScale, this.scale * 0.85) : this.ms < R.raiseMs * 1.2 ? Math.min(top, this.scale * 1.08) : this.scale; if (Math.abs(n - this.scale) > 0.02) { this.scale = n; this.resize(); } }
  /** 試合の体をそろえる。 */
  setMatch(m, color) { for (const f of this.figs.values()) f.dispose(); this.figs.clear(); this.hands?.dispose(); this.hands = null; this.things.reset(); this.match = m; this.color = color; }
  fig(a) { let f = this.figs.get(a.id); if (!f) { f = new Figure(a.side === 'm' ? a.k : 'r', { color: a.side === 'm' ? 0 : this.color(a.id) }); this.scene.add(f.root); if (a.side === 'r') { f.halo = glowSprite(0xffcf90, 0.7, { opacity: 0.55 }); f.root.add(f.halo); f.wisp = glowSprite(0x9fe8ff, 1.1, { opacity: 0.0 }); f.wisp.position.y = 1.3; this.scene.add(f.wisp); } this.figs.set(a.id, f); } return f; }
  /** @param {object} v { me: 自分の体 or null, role:'r'|'m'|'g'|'w', yaw, pitch, now, grab } */
  update(dt, v) {
    const m = this.match, now = v.now, c = this.cam; this.t += dt; this.role = v.role; U.flick.value = 1 + 0.05 * Math.sin(this.t * 9) + 0.04 * Math.sin(this.t * 23.7) + (Math.sin(this.t * 0.9) > 0.985 ? -0.45 : 0); const me = v.me;
    if (m) { for (const a of m.runners) { const r = m.st.runners.get(a.id), f = this.fig(a), own = a === me, up = r.st === 'up'; a.scared = m.monsters.some((q) => !q.hidden && hyp(q.x - a.x, q.z - a.z) < 6); f.root.visible = up && !own; f.pose(dt, a, now, this.cfg); f.halo.visible = up && !own && !!(a.flags & LIGHT); f.halo.position.set(-0.25, 1.05, 0.75); const ate = r.st !== 'up' && !own && now - r.t < 1500 ? m.monsters.find((q) => q.mode === 'feed' && r.name?.x !== undefined && hyp(q.x - r.name.x, q.z - r.name.z) < 4) : null; if (ate) { const d = ate.k === 's' ? 1.25 : 1.05, s = (now - r.t) / 1000; f.root.visible = true; f.play('fear', 0.1); f.root.position.set(ate.x + Math.sin(ate.yaw) * d, 0, ate.z + Math.cos(ate.yaw) * d); f.root.rotation.y = ate.yaw + Math.PI; f.root.scale.setScalar(s > 1.1 ? Math.max(0.01, 1 - (s - 1.1) / 0.4) : 1); f.halo.visible = false; } else f.root.scale.setScalar(1); const seeGhost = !up && r.st === 'down' && !own && v.role !== 'm'; f.wisp.visible = seeGhost; if (seeGhost) { f.wisp.position.set(a.x, 1.35 + Math.sin(this.t * 2 + r.i) * 0.15, a.z); f.wisp.material.opacity = 0.35 + 0.15 * Math.sin(this.t * 5); } }
      for (const a of m.monsters) { const f = this.fig(a), own = a === me; f.root.visible = !own; f.pose(dt, a, now, this.cfg); if (f.eye) for (const e of f.eye) { const d = hyp(a.x - c.position.x, a.z - c.position.z); e.scale.setScalar((0.05 + d * 0.0085) / f.info.scale); e.material.opacity = f.body.visible ? 0.95 : 0; } } this.things.update(dt, m, now, { role: v.role, color: this.color }); }
    this.view(dt, v); this.lights(dt, v, m); this.arms(dt, v, m); this.gl.toneMappingExposure = 1.5 * this.bright;
  }
  /** カメラを、自分の頭の所へ。 */
  view(dt, v) {
    const c = this.cam, e = this.eye, me = v.me; if (v.cam) { c.position.set(v.cam.x, v.cam.y, v.cam.z); c.rotation.set(v.cam.pitch ?? 0, (v.cam.yaw ?? 0) + Math.PI, v.cam.roll ?? 0); return; } if (!me) return; const R = this.cfg, mo = v.role === 'm' ? R.monster[me.k] : null, y = v.role === 'g' ? 1.75 : mo ? (me.mode === 'vat' || me.mode === 'hop' ? 1.12 : mo.eye) : R.runner.eye, sp = Math.min(6, me.speed ?? 0); this.bob += dt * (mo ? 5 + sp * 1.3 : 3 + sp * 2.0) * (sp > 0.3 ? 1 : 0.25); const am = this.still ? 0 : v.role === 'g' ? 0.02 : (mo ? 0.045 : 0.032) * Math.min(1, sp / 4) + 0.004;
    const k = 1 - Math.exp(-dt * 14); e.y = lerp(e.y, y, k); let px = me.x, pz = me.z; if (mo) { const f = me.k === 'n' ? 0.35 : me.k === 's' ? 0.45 : 0.2; if (me.mode !== 'vat') for (const q of [f, f * 0.5, 0]) if (clear(me.x, me.z, me.x + Math.sin(v.yaw) * (q + 0.2), me.z + Math.cos(v.yaw) * (q + 0.2))) { px += Math.sin(v.yaw) * q; pz += Math.cos(v.yaw) * q; break; } } const lift = me.mode === 'leap' ? 0.45 : 0; this.shake = Math.max(0, this.shake - dt * 1.6); const s = this.still ? 0 : this.shake * this.shake * 0.06;
    c.position.set(px + Math.cos(v.yaw) * Math.sin(this.bob) * am * 0.8 + (Math.random() - 0.5) * s, e.y + Math.abs(Math.sin(this.bob)) * am + lift + (Math.random() - 0.5) * s, pz - Math.sin(v.yaw) * Math.sin(this.bob) * am * 0.8); this.nod = lerp(this.nod ?? 0, mo && me.mode === 'feed' ? (me.k === 's' ? 0.62 : -0.12) - v.pitch * 0.7 : 0, 1 - Math.exp(-dt * 6)); c.rotation.set(v.pitch + this.nod, v.yaw + Math.PI, Math.sin(this.bob) * am * 0.25 + (me.k === 's' && !this.still ? Math.sin(this.bob * 0.5) * 0.02 : 0));
  }
  /** 目の前に壁や仲間があるときに灯りを弱める割合。近いものが白く飛ばないように、目がなれるのをまねる。 */
  close(me, v, m) {
    const s = Math.sin(v.yaw), k = Math.cos(v.yaw); let r = 1; for (const d of [0.7, 1.1, 1.5, 2, 2.5]) if (!clear(me.x, me.z, me.x + s * d, me.z + k * d)) { r = Math.max(0.34, d / 2.7); break; }
    for (const a of m?.runners ?? []) { if (a === me || !m.st.up(a.id)) continue; const x = a.x - me.x, z = a.z - me.z, d = Math.hypot(x, z); if (d < 3.2 && d > 0.1 && (x * s + z * k) / d > 0.8) r = Math.min(r, Math.max(0.22, d / 3.2)); } return r;
  }
  lights(dt, v, m) {
    const c = this.cam, me = v.me, on = v.role === 'r' && me && (me.flags & LIGHT) && !v.cam ? 1 : v.torch ? 1 : 0, L = this.lamp; V.set(0, 0, -1).applyQuaternion(c.quaternion); V2.set(-0.26, -0.30, 0.0).applyQuaternion(c.quaternion).negate(); L.position.copy(c.position).add(V2.set(0.25, -0.24, -0.62).applyQuaternion(c.quaternion)); this.aim ??= V.clone(); this.aim.lerp(V, 1 - Math.exp(-dt * 13)); L.target.position.copy(L.position).addScaledVector(this.aim, 6); L.target.position.y -= 0.1; L.target.updateMatrixWorld(); this.adapt = lerp(this.adapt ?? 1, on && me && !v.grab ? this.close(me, v, m) : 1, 1 - Math.exp(-dt * 7)); L.intensity = lerp(L.intensity, on ? 23 * this.adapt * (Math.random() < 0.006 ? 0.55 : 1) : 0, 1 - Math.exp(-dt * 18)); L.visible = true;
    const others = m ? m.runners.filter((a) => a !== me && m.st.up(a.id) && (a.flags & LIGHT)).map((a) => [hyp(a.x - c.position.x, a.z - c.position.z), a]).filter((q) => q[0] < 24).sort((a, b) => a[0] - b[0]) : []; this.pool.forEach((l, i) => { const a = others[i]?.[1]; if (!a) { l.intensity = 0; return; } const s = Math.sin(a.yaw), k = Math.cos(a.yaw); l.position.set(a.x + s * 0.7 - k * 0.2, 1.12, a.z + k * 0.7 + s * 0.2); l.target.position.set(a.x + s * 6, 1.0 + (a.pitch ?? 0) * 5, a.z + k * 6); l.target.updateMatrixWorld(); l.intensity = 20; });
    const ghost = v.role === 'g' || v.role === 'w', mon = v.role === 'm'; this.hemi.color.setHex(ghost ? 0x86c8ff : mon ? 0xffb098 : 0x5a6c8c); this.hemi.groundColor.setHex(ghost ? 0x20405a : mon ? 0x40140c : 0x2a1c14); this.hemi.intensity = ghost ? 2.2 : mon ? 1.9 : 0.75; const F = this.scene.fog; F.color.setHex(ghost ? 0x071420 : mon ? 0x100504 : 0x040508); this.scene.background.copy(F.color); F.density = ghost ? 0.035 : mon ? 0.045 : 0.052; U.boost.value = ghost ? 0.7 : 1;
    const st = m?.st; let ni = 0; if (on && !v.torch) { this.near.position.copy(c.position).addScaledVector(V, 0.08); this.near.color.setHex(0xffb070); ni = 0.45; } if (st?.bellAt && v.now > st.bellAt + 1500) { const e = st.exit; this.near.position.set(e.wx - Math.sign(e.wx - 0) * 0 - (e.d === 0 ? T : 0), 1.6, e.wz + (e.d === 3 ? T : e.d === 1 ? -T : 0)); this.near.color.setHex(0xbcd8ff); ni = v.role === 'r' ? 20 : 6; } if (v.grab) { this.near.position.copy(c.position).addScaledVector(V, 0.35); this.near.position.y -= 0.35; this.near.color.setHex(0xff8a5a); ni = 5; } this.near.intensity = ni;
  }
  /** 一人称の手。 */
  arms(dt, v, m) {
    const me = v.me, want = me && !v.cam && !v.grab && (v.role === 'r' || (v.role === 'm' && me.mode !== 'vat' && me.mode !== 'hop')) ? me.id : null; if (this.hands && this.handsOf !== me?.id) { this.hands.dispose(); this.hands = null; } if (!want) { if (this.hands) this.hands.root.visible = false; return; } if (!this.hands) { this.hands = new Figure(me.side === 'm' ? me.k : 'r', { arms: true, color: me.side === 'm' ? 0 : this.color(me.id), noShadow: true }); this.handsOf = me.id; this.cam.add(this.hands.root); }
    const h = this.hands, s = h.info.scale, hd = h.info.head; h.root.visible = true; if (me.side === 'm') h.monster(dt, me, v.now, this.cfg); else { h.runner(dt, { ...me, scared: false }); } h.mix.update(dt); const g = ambientAt(me.x, me.z); h.glow.value.setRGB(g[0] + 0.02, g[1] + 0.02, g[2] + 0.02); const o = { r: [0.05, 0.03, 0.20], n: [0, 0.18, 0.12], s: [0, 0.06, 0.30], o: [0, 0.10, 0.10] }[h.kind]; h.root.rotation.set(0, Math.PI, 0); h.root.position.set(o[0], -hd[1] * s + o[1], hd[2] * s - o[2]); if (h.kind === 'r') h.root.position.y += Math.sin(this.bob) * 0.006;
  }
  /** 支度部屋で、えらんだ役の姿を立たせる。 */
  show(k, color, dt) { const key = k ? `${k}${color}` : ''; if (this.showKey !== key) { this.showKey = key; this.model?.dispose(); this.model = null; if (k) { this.model = new Figure(k, { color }); this.scene.add(this.model.root); this.modelT = 0; } } const f = this.model; if (!f) return; this.modelT += dt; const S = STAGE, t = this.modelT % 15, c = f.act; const n = k === 'r' ? (t < 9 ? 'idle' : 'fear') : t < 6 ? 'idle' : t < 9.5 && c.call ? 'call' : t < 13 && c.search ? 'search' : 'idle'; f.play(n, 0.4); f.mix.update(dt); f.root.position.set(S.x, 0, S.z); f.root.rotation.y = S.yaw + Math.sin(this.modelT * 0.35) * 0.55; const g = ambientAt(S.x, S.z); f.glow.value.setRGB(g[0] + 0.03, g[1] + 0.03, g[2] + 0.04); }
  /** 化け物の頭の、今の場所。 */
  headOf(id, v = new THREE.Vector3()) { const f = this.figs.get(id), b = f?.bones.head; if (!b) return null; b.updateWorldMatrix(true, false); return b.getWorldPosition(v); }
  draw() { this.gl.render(this.scene, this.cam); }
}
export { info, BELL, EXITS };
