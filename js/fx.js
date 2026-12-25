// 走りの演出：火花・けむり・花火・飛んでいくアイテム・風船
import { THREE, V, Kit, M, mat, between, Dots, rgb } from './gfx.js';
import { APPLE, LOOK } from './chara.js';
import { clamp, TAU } from './util.js';
const COLS = ['#ff6f91', '#ffe27a', '#9bea5d', '#7cc9ff', '#d6a8ff', '#ffb36b'].map((c) => rgb(c, 1.5)), SP = { 1: rgb('#b8ff5a', 2), 2: rgb('#ffc21a', 2.2), 3: rgb('#ff5aa8', 2.4) }, R = Math.random, r1 = (k) => (R() - 0.5) * 2 * k, pick = (l) => l[(R() * l.length) | 0];
const P = V(), Q = V();
let bee, honey, balloon;
function make() {
  if (bee) return; const lit = (k) => { const g = new THREE.Group(); k.into(g); return g; };
  bee = () => { const k = new Kit(); k.add(new THREE.SphereGeometry(0.5, 16, 12), (x, y, z) => (Math.sin(z * 14) > 0 ? rgb('#ffd23c') : rgb('#3a2a20')), mat(0, 0, 0, 0, 0, 0, 0.9, 0.9, 1.25)); for (const s of [-1, 1]) { k.add(new THREE.SphereGeometry(0.42, 10, 8), '#dff6ff', mat(s * 0.42, 0.5, 0.05, 0, 0, s * 0.7, 1, 0.12, 0.65), 1.1); k.add(new THREE.SphereGeometry(0.09, 8, 6), '#ffffff', mat(s * 0.2, 0.12, -0.56), 1.2); k.add(new THREE.SphereGeometry(0.05, 6, 5), '#26203f', mat(s * 0.2, 0.12, -0.64)); } k.add(new THREE.ConeGeometry(0.09, 0.35, 8), '#3a2a20', mat(0, 0, 0.75, Math.PI / 2)); return lit(k); };
  honey = () => { const k = new Kit(); k.add(new THREE.CylinderGeometry(1.35, 1.5, 0.12, 18), '#ffae1a', mat(0, 0.07, 0), 0.95); for (const [x, z, r] of [[1.2, 0.5, 0.5], [-1, 0.9, 0.42], [0.3, -1.2, 0.5], [-1.2, -0.6, 0.36]]) k.add(new THREE.CylinderGeometry(r, r * 1.1, 0.1, 12), '#ffae1a', mat(x, 0.06, z), 0.95); k.add(new THREE.SphereGeometry(0.42, 12, 8), '#ffe08a', mat(-0.35, 0.12, -0.3, 0, 0, 0, 1, 0.25, 0.7), 1.3); return lit(k); };
  balloon = () => { const k = new Kit(); for (const [x, y, z, c] of [[-0.6, 4.1, 0, '#ff6f91'], [0.6, 4.2, 0.1, '#ffe27a'], [0, 4.8, -0.1, '#7cc9ff']]) { k.add(new THREE.SphereGeometry(0.62, 16, 12), c, mat(x, y, z, 0, 0, 0, 1, 1.15, 1), 0.9); k.add(between(V(x, y - 0.7, z), V(0, 1.9, 0.1), 0.02, 0.02, 4, false), '#ffffff'); } return lit(k); };
}
export class Fx {
  constructor(scene, track, q) { make(); this.sc = scene; this.T = track; this.k = q.dots; this.a = new Dots(scene, Math.round(1500 * q.dots), true); this.b = new Dots(scene, Math.round(700 * q.dots), false); this.live = new Map(); this.bl = new Map(); this.shows = []; this.shake = 0; this.flash = 0; this.fc = '#ffffff'; this.snowT = 0; }
  size(h) { this.a.mat.uniforms.h.value = this.b.mat.uniforms.h.value = h; }
  at(b, du = 0, h = 0, ds = 0) { return this.T.pos(b.s + ds, b.u + du, b.h + h, P); }
  burst(p, n, col, sp, size, life = 0.6, g = 6, up = 2) { for (let i = 0; i < n * this.k; i++) { const c = Array.isArray(col[0]) ? pick(col) : col, a = R() * TAU, e = r1(1), q = sp * (0.4 + R() * 0.6); this.a.put(p.x, p.y, p.z, Math.cos(a) * q, e * q + up, Math.sin(a) * q, life * (0.6 + R() * 0.6), size * (0.6 + R() * 0.8), c, g, 1.6); } }
  puff(p, n, col, sp, size, life = 0.7, a = 0.6) { for (let i = 0; i < n * this.k; i++) this.b.put(p.x + r1(0.3), p.y + 0.15, p.z + r1(0.3), r1(sp), 0.8 + R() * sp * 0.5, r1(sp), life * (0.6 + R() * 0.7), size * (0.6 + R()), col, -0.5, 2, a); }
  confetti(p, n = 60) { for (let i = 0; i < n * this.k; i++) this.b.put(p.x + r1(4), p.y + 3 + R() * 5, p.z + r1(4), r1(3), 1 + R() * 4, r1(3), 2.5 + R() * 2, 0.24, pick(COLS), 2.4, 1.2, 1); }
  firework(p, c) { const col = c || pick(COLS), n = 70, k = 13 + R() * 6; for (let i = 0; i < n * this.k; i++) { const y = 1 - (2 * (i + 0.5)) / (n * this.k), r = Math.sqrt(1 - y * y), a = i * 2.39996; this.a.put(p.x, p.y, p.z, Math.cos(a) * r * k, y * k, Math.sin(a) * r * k, 1.5 + R() * 0.5, 1.1, i % 4 ? col : [2, 1.9, 1.5], 3.5, 1.1); } }
  show(sec) { this.shows.push({ t: sec, n: 0 }); }     // ゴールのうしろで花火大会
  // 出来事から演出へ。me＝自分か
  on(k, b, x, y, me) {
    if (k === 'over' || k === 'gone') { if (k === 'gone' && x) { const o = this.T.pos(x.s, x.u, 0.6, P); if (Math.abs(x.s - this.cs) < 120) this.burst(o, 14, x.k === 'roll' ? rgb('#ff5a5a', 1.6) : rgb('#ffd23c', 1.6), 5, 0.45); } return; } if (!b || Math.abs(b.s - this.cs) > 130) return; const p = this.at(b, 0, 0.6), n = me ? 1 : 0.5;
    if (k === 'coin') this.burst(p, 9 * n, rgb('#ffe27a', 2), 3.5, 0.3, 0.45, 2); else if (k === 'box') this.burst(this.at(b, 0, 1.2), 26 * n, COLS, 7, 0.5, 0.7, 4); else if (k === 'charge') this.burst(this.at(b, 0, 0.1, -0.5), 16, SP[x], 5, 0.42, 0.4, 5);
    else if (k === 'boost') { this.burst(this.at(b, 0, 0.4, -0.7), 20 * n, [rgb('#ffb02c', 2.2), rgb('#ff6a3a', 2)], 5, 0.6, 0.5, 0); } else if (k === 'land') this.puff(this.at(b, 0, 0), (x ? 14 : 5) * n, this.dust, 3, 0.8); else if (k === 'trick') this.burst(p, 18 * n, COLS, 5, 0.4, 0.6, 2);
    else if (k === 'hurt') { this.burst(p, 30, x === 'honey' ? rgb('#ffae1a', 1.6) : x === 'kumo' ? rgb('#8a8ac8', 0.8) : [[2, 1.8, 0.8], [2, 1, 0.5]], 8, 0.6); if (me) { this.shake = Math.max(this.shake, x === 'kumo' || x === 'honey' ? 0.15 : 0.6); } } else if (k === 'block') this.burst(this.at(b, 0, 1), 34, [rgb('#9fe8ff', 1.6), rgb('#ffc4ff', 1.6)], 8, 0.5, 0.6, 1); else if (k === 'bump' && me) this.burst(p, 6, [2, 1.8, 1], 4, 0.3, 0.3); else if (k === 'wall' && me && x > 3) { this.burst(p, 12, [2, 1.6, 0.8], 5, 0.35, 0.35); this.shake = Math.max(this.shake, 0.15); }
    else if (k === 'drop') this.burst(p, 10 * x, rgb('#ffe27a', 1.8), 6, 0.35, 0.9, 12, 5); else if (k === 'pop') this.burst(this.at(b, 0, 1.2), 30, COLS, 9, 0.6); else if (k === 'fin') { this.confetti(this.at(b, 0, 1, 6), me ? 130 : 50); }
    else if (k === 'fired') { if (x === 'taiko') { for (let i = 0; i < 70; i++) { const a = (i / 70) * TAU; this.a.put(p.x, p.y, p.z, Math.cos(a) * 26, 1, Math.sin(a) * 26, 0.8, 1, rgb('#ff8a3a', 1.8), 0, 0.6); } this.shake = 0.7; } if (x === 'kin' || x === 'dama') this.burst(p, 40, rgb('#ffd23c', 2), 9, 0.6, 0.8, 1); }
  }
  sync(map, list, mk, f) { const seen = new Set(); for (const q of list) { seen.add(q.id); let o = map.get(q.id); if (!o) { o = mk(q); this.sc.add(o); map.set(q.id, o); } f(o, q); } for (const [id, o] of map) if (!seen.has(id)) { this.sc.remove(o); map.delete(id); } }
  update(dt, t, race, cam) {
    const T = this.T; this.cs = cam.s ?? 0; this.dust = T.key === 'yuki' ? [0.85, 0.9, 1] : T.key === 'yoko' ? [0.75, 0.6, 0.5] : [0.7, 0.6, 1]; this.shake = Math.max(0, this.shake - dt * 1.4);
    if (race) {
      for (const b of race.bikes) {
        if (Math.abs(b.s - this.cs) > 90) continue; const me = b === race.mine, k = me ? 1 : 0.4;
        if (b.drift && !b.air) { const lv = b.lv || (b.dt > 2.9 ? 3 : b.dt > 1.7 ? 2 : b.dt > 0.75 ? 1 : 0); for (const s of [0, 1]) if (R() < k) { const p = this.at(b, -b.drift * 0.25 + r1(0.1), 0.08, -0.55); if (lv) { Q.set(...T.dir(b.s, {}).t); this.a.put(p.x, p.y, p.z, -Q.x * 4 + r1(3), 1.5 + R() * 3, -Q.z * 4 + r1(3), 0.28 + R() * 0.2, 0.26 + lv * 0.1, SP[lv], 9, 1); } } if (R() < 0.4 * k) this.puff(this.at(b, 0, 0, -0.6), 1, this.dust, 1, 0.6, 0.5, 0.45); }
        if (b.boost > 0 && R() < k) for (const s of [-1, 1]) { const p = this.at(b, s * 0.14, 0.42, -0.75); this.a.put(p.x, p.y, p.z, r1(0.8), r1(0.6), r1(0.8), 0.22 + R() * 0.12, 0.62, R() < 0.5 ? [2.4, 1.1, 0.3] : [2.4, 1.8, 0.7], 0, 0); }
        if (b.kin > 0 && R() < k) { const p = this.at(b, r1(0.7), R() * 2, 0); this.a.put(p.x, p.y, p.z, r1(1), 1, r1(1), 0.6, 0.45, pick(COLS), 0, 1); } if (b.honey > 0 && R() < 0.4) this.puff(this.at(b, 0, 0.1), 1, [1, 0.68, 0.1], 0.6, 0.4, 0.5, 0.9); if (b.kumo > 0 && R() < 0.35 && !me) this.puff(this.at(b, 0, 1.8), 1, [0.35, 0.33, 0.55], 0.7, 1, 0.6, 0.6);
        if (b.slip > 0.5 && me && R() < 0.8) { const p = this.at(b, r1(1.6), R() * 2, 4); Q.set(...T.dir(b.s, {}).t).multiplyScalar(-6); this.a.put(p.x, p.y, p.z, Q.x, Q.y, Q.z, 0.35, 0.22, [1, 1.4, 1.8], 0, 0); } if (b.v > 14 && !b.air && !b.drift && R() < 0.16 * k) this.puff(this.at(b, 0, 0, -0.6), 1, this.dust, 0.6, 0.45, 0.4, 0.35);
      }
      const F = (o, s, u, h) => { const d = T.dir(s, {}); o.matrixAutoUpdate = false; o.matrix.makeBasis(V(...d.n), V(...d.u), V(-d.t[0], -d.t[1], -d.t[2])).setPosition(T.pos(s, u, h, P)); o.matrixWorldNeedsUpdate = true; };
      this.sync(this.live, [...race.shots, ...race.traps], (q) => { if (q.k === 'roll') { const g = new THREE.Group(), k = new Kit(), L = LOOK[race.by.get(q.own)?.char ?? 1]; k.add(APPLE, (x, y) => { const a = rgb('#c01c30'), b = rgb('#ff8a70'); return a.map((v, i) => v + (b[i] - v) * clamp(y * 0.5 + 0.5, 0, 1)); }, mat(0, 0, 0, 0, 0, 0, 0.62)); k.add(between(V(0, 0.4, 0), V(0.06, 0.95, 0), 0.05, 0.04, 6), '#6b4a2b'); k.add(new THREE.SphereGeometry(0.16, 8, 6), L.col, mat(0.24, 0.85, 0, 0, 0, 0.5, 1.6, 0.4, 0.8)); const i = new THREE.Group(); k.into(i); g.add(i); g.in = i; return g; } return q.k === 'hachi' ? bee() : honey(); }, (o, q) => { if (q.k === 'roll') { F(o, q.s, q.u, 0.62); o.in.rotation.x = -(q.s / 0.62) % TAU; } else if (q.k === 'hachi') { F(o, q.s, q.u, 1.35 + Math.sin(t * 9) * 0.15); if (R() < 0.5) this.a.put(P.x, P.y, P.z, r1(1), r1(1), r1(1), 0.4, 0.3, [2, 1.5, 0.3], 0, 0); } else F(o, q.s, q.u, 0.02); });
      this.sync(this.bl, race.bikes.filter((b) => b.fall > 0 && b.fall < 1.4), balloon, (o, b) => F(o, b.s, b.u, b.h));
    }
    for (const s of this.shows) { s.t -= dt; s.n -= dt; if (s.n <= 0) { s.n = 0.22 + R() * 0.35; const g = T.fin; T.pos(g + 40 + R() * 50, r1(60), 26 + R() * 26, P); this.firework(P); this.bang && this.bang(); } } this.shows = this.shows.filter((s) => s.t > 0);
    // まわりに降る物：雪・もみじ・星くず
    this.snowT += dt * (T.key === 'yuki' ? 60 : T.key === 'yoko' ? 14 : 18) * this.k; while (this.snowT > 1) { this.snowT--; const f = Q.set(0, 0, -1).applyQuaternion(cam.quaternion), d = 6 + R() * 26, x = cam.position.x + f.x * d + r1(18), y = cam.position.y + f.y * d + r1(8) + 3, z = cam.position.z + f.z * d + r1(18); if (T.key === 'yuki') this.b.put(x, y, z, r1(1.5), -2 - R() * 2, r1(1.5), 2, 0.09 + R() * 0.08, [0.95, 0.97, 1], 0, 0, 0.9); else if (T.key === 'yoko') this.b.put(x, y, z, r1(2), -1.4, r1(2), 2.6, 0.2, pick([[1, 0.35, 0.12], [1, 0.62, 0.15], [0.9, 0.2, 0.2]]), 0, 0, 1); else this.a.put(x, y, z, 0, 0, 0, 1.4, 0.16, pick(COLS), 0, 0); }
    this.a.update(dt); this.b.update(dt);
  }
}
