// 1レースの進行。自分の選手はこの端末が、コンピューター選手は部屋の親が計算し、ほかの人は届いた位置を先読みして動かす（画面には関わらない）
import { clamp, damp } from './util.js';
import { Bike, FLAG, ITEMS, shotStep } from './sim.js';
export const STEP = 1 / 60;
const KEYS = Object.keys(ITEMS), r2 = (v) => Math.round(v * 100) / 100, r3 = (v) => Math.round(v * 1000) / 1000;
export const LEVEL = [{ name: 'のんびり', sk: [0.2, 0.45], sp: 0.86, up: 0.05, dn: 0.14 }, { name: 'ふつう', sk: [0.5, 0.78], sp: 0.945, up: 0.055, dn: 0.09 }, { name: 'つよい', sk: [0.85, 1], sp: 1.0, up: 0.06, dn: 0.045 }];
const CARRY = new Set(['H', 'K', 'U', 'B', 'F', 'C']);  // 親が、ほかの人へ取りつぐ知らせ

export class Race {
  // o={track, people:[{id,char,name,cpu}](並び順), me, host, level, net:{send(知らせ,あて先),cast(位置)}|null, on(出来事,選手,…)}
  constructor(o) {
    Object.assign(this, { track: o.track, me: o.me, host: o.host, net: o.net || null, on: o.on || (() => {}), rnd: o.rnd || Math.random, lv: LEVEL[o.level ?? 1] });
    this.time = -99; this.coinAt = {}; this.boxAt = {}; this.traps = []; this.shots = []; this.taikoAt = 0; this.seq = 0; this.over = null; this.first = 0; this.sent = 0; this.heard = 0; this.solo = !this.net; this.acc = 0;
    this.bikes = o.people.map((p, i) => { const b = new Bike(p.id, p.char, !!p.cpu); b.name = p.name; b.reset(i); const [a, z] = this.lv.sk; b.skill = a + (z - a) * this.rnd(); b.net = null; b.r = this.rnd(); return b; });
    this.by = new Map(this.bikes.map((b) => [b.id, b])); this.mine = this.by.get(this.me); this.order = [...this.bikes]; this.ranks();
  }
  owns(b) { return b === this.mine ? !this.away : this.solo || (this.host && (b.cpu || b.auto)); }
  gap(b) { let m = 0; for (const o of this.bikes) m = Math.max(m, o.s); return m - b.s; }
  rub(b) {
    const g = this.gap(b); let k = 1 + clamp((g - 15) / 300, 0, 1) * 0.07; if (b.cpu && !b.fin) { const L = this.lv; let h = -1e9; for (const o of this.bikes) if (!o.cpu) h = Math.max(h, o.s); if (h < -1e8) return k * L.sp * (0.97 + 0.06 * b.r); const d = b.s - h; k = L.sp * (0.965 + 0.07 * b.r) * (d > 0 ? 1 - clamp((d - 8) / 110, 0, 1) * L.dn : 1 + clamp((-d - 5) / 140, 0, 1) * L.up); } return k;
  }
  ranks() { this.order.sort((a, b) => (a.fin && b.fin ? a.fin - b.fin : a.fin ? -1 : b.fin ? 1 : b.s - a.s)); this.order.forEach((b, i) => { b.rank = i + 1; }); }

  // now＝スタートの合図からの秒（親の時計に合わせた物）。I＝自分の操作
  tick(now, I) {
    if (this.time < -90) this.time = Math.min(now, 0) || now; let n = 0; const late = now - this.time;
    if (late > 1.2) { this.time = now - STEP; this.heard = this.time; for (const b of this.bikes) b.quiet = this.time; if (this.net && !this.host && !this.solo && this.mine && !this.mine.fin && this.time > 0 && late > 2.6) { this.away = true; this.net.send(['W', this.me]); } }
    while (this.time + STEP <= now && n++ < 12) this.step(I);
    if (this.net && !this.solo) { if (now - this.sent > 0.045) { this.sent = now; this.cast(); } this.watch(now); }
  }
  step(I) {
    const dt = STEP, was = this.time; this.time += dt; if (was < 0 && this.time >= 0) for (const b of this.bikes) if (b.cpu && this.owns(b) && this.rnd() < b.skill * 0.6) b.kick(0.9, 0.25);
    for (const b of this.bikes) {
      if (this.owns(b)) { const J = b === this.mine && !this.pilot ? I : b.fin ? { x: 0 } : b.ai(dt, this); b.step(dt, J, this); if (J.use) { this.fire(b, J.back); } if (b === this.mine && !this.pilot) { I.jumpHit = false; I.use = false; } if (!b.fin && b.s >= this.track.fin) { b.fin = this.time - (b.s - this.track.fin) / Math.max(5, b.v); b.lane = clamp(b.u, -6, 6); this.tell(['F', b.id, r3(b.fin)]); this.on('fin', b); } }
      else this.ghost(b, dt);
    }
    this.shots = this.shots.filter((q) => { const live = shotStep(q, dt, this) && q.s < this.track.fin + 60 && q.s > -30; if (!live) this.on('gone', null, q); return live; });
    for (const b of this.bikes) if (this.owns(b) && !b.fin && b.fall <= 0) this.hits(b); this.ranks(); this.finish();
  }
  hits(b) {
    for (const q of this.shots) if (!(q.own === b.id && q.t < 0.7) && Math.abs(q.s - b.s) < 1.7 && Math.abs(q.u - b.u) < 1.35 && b.h < (q.k === 'roll' ? 1.25 : 3)) { this.ref = q.id; if (b.hurt(q.k, q.own, this)) { this.drop(q.id); } this.ref = null; break; }
    for (const h of this.traps) if (!(h.own === b.id && this.time - h.t < 1.2) && Math.abs(h.s - b.s) < 1.7 && Math.abs(h.u - b.u) < 1.6 && b.h < 0.5) { this.ref = h.id; if (b.hurt('honey', h.own, this)) this.drop(h.id); this.ref = null; break; }
  }
  drop(id) { const q = this.shots.find((x) => x.id === id) || this.traps.find((x) => x.id === id); if (q) this.on('gone', null, q); this.shots = this.shots.filter((x) => x.id !== id); this.traps = this.traps.filter((x) => x.id !== id); }
  // 走りの計算から出てくる出来事
  ev(k, b, x, y) {
    if (k === 'hurt') this.tell(['H', b.id, x, y ?? -1, this.ref || 0]); else if (k === 'block') this.tell(['K', b.id, x, this.ref || 0]); else if (k === 'box') this.tell(['B', x]); this.on(k, b, x, y);
  }
  fire(b, back) {
    const k = b.use(back, this); if (!k) return; let d = [0]; const id = b.id + '-' + ++this.seq;
    if (k === 'roll') d = [id, r2(b.s + (back ? -2.6 : 2.6)), r2(b.u), back ? -1 : 1, r2(back ? b.v : b.v + 13), r2(b.v * Math.sin(b.a) * (back ? 0 : 1))];
    else if (k === 'hachi') { const o = this.order[b.rank - 2]; d = [id, r2(b.s + 3), r2(b.u), o && !o.fin ? o.id : '']; } else if (k === 'honey') d = [id, r2(back === false ? b.s + 26 : b.s - 2.4), r2(b.u)];
    this.tell(['U', b.id, k, r3(this.time), ...d]); this.used(b, k, this.time, d);
  }
  used(b, k, t, d) {
    let q = null; if (k === 'roll') q = { id: d[0], k, own: b.id, s: d[1], u: d[2], dir: d[3], v: d[4], w: d[5], t: 0 }; else if (k === 'hachi') q = { id: d[0], k, own: b.id, s: d[1], u: d[2], target: d[3], v: b.v + 8, t: 0 };
    if (q) { for (let i = clamp((this.time - t) / STEP, 0, 150) | 0; i > 0; i--) shotStep(q, STEP, this); this.shots.push(q); }
    if (k === 'honey') this.traps.push({ id: d[0], k, own: b.id, s: d[1], u: d[2], t });
    if (k === 'kumo' || k === 'taiko') for (const o of this.bikes) if (o !== b && this.owns(o) && !o.fin) { if (k === 'taiko') o.hurt('taiko', b.id, this); else if (o.rank < b.rank) { if (o.awa > 0) { o.awa = 0; this.ev('block', o, 'kumo'); } else if (!o.safe) { o.kumo = 5.5; this.ev('hurt', o, 'kumo', b.id); } } }
    if (k === 'taiko') this.taikoAt = this.time + 25; this.on('fired', b, k, d);
  }
  finish() {                                         // 人が全員ゴールしたら、残りの選手の時間を見つもって終わり
    if (this.over || (this.net && !this.host && !this.solo)) return; const H = this.bikes.filter((b) => !b.cpu && !b.auto), done = H.filter((b) => b.fin); if (done.length && !this.first) this.first = this.time;
    const all = this.bikes.every((b) => b.fin); if (!all && !(H.length && done.length === H.length && this.time - Math.max(...done.map((b) => b.fin)) > 2.5) && !(this.first && this.time - this.first > 45)) return;
    const l = this.bikes.map((b) => [b.id, r3(b.fin || Math.max(this.time + 0.5, ...done.map((d) => d.fin + 0.3)) + (this.track.fin - b.s) / 24), b.fin ? 1 : 0]).sort((a, b) => a[1] - b[1]); this.over = l; this.tell(['R', l]); this.on('over', null, l);
  }

  // ---------- 通信 ----------
  tell(m) { if (this.net && !this.solo) this.net.send(m); }
  pack(b) { return [b.id, r3(this.time), r2(b.s), r2(b.u), r2(b.h), r2(b.v), r3(b.a), b.flags, b.coins, b.item ? KEYS.indexOf(b.item) + 1 : b.roll > 0 ? -1 : 0]; }
  cast() { const l = []; for (const b of this.bikes) if (this.owns(b)) l.push(this.pack(b)); else if (this.host && b.net && b.net.fresh) { b.net.fresh = false; l.push(b.net.raw); } if (l.length) this.net.cast(['S', l]); }
  recv(from, m) {                                    // 届いた知らせ
    const k = m[0], b = this.by.get(m[1]); if (from === '0' && k !== 'S') this.heard = this.time; if (k !== 'S' && this.host && CARRY.has(k)) this.net.send(m, null, from);
    if (k === 'S') { for (const a of m[1]) this.state(a); return; }
    if (k === 'H' && b) { if (m[4]) this.drop(m[4]); if (!this.owns(b)) this.on('hurt', b, m[2], m[3]); } else if (k === 'K' && b) { if (m[3]) this.drop(m[3]); if (!this.owns(b)) this.on('block', b, m[2]); }
    else if (k === 'U' && b) { if (!this.owns(b)) this.used(b, m[2], m[3], m.slice(4)); } else if (k === 'B') { this.boxAt[m[1]] = this.time + 1.6; this.on('boxgone', null, m[1]); } else if (k === 'F' && b) { if (!b.fin) { b.fin = m[2]; b.lane = clamp(b.u, -6, 6); this.on('fin', b); } }
    else if (k === 'R') { if (!this.over) { this.over = m[1]; for (const [id, t] of m[1]) { const q = this.by.get(id); if (q && !q.fin) q.est = t; } this.on('over', null, m[1]); } }
    else if (k === 'A' && b) { if (b === this.mine) { if (!m[2]) { this.away = false; if (m[3]) { this.state(m[3], true); const n = b.net; Object.assign(b, { s: n.s, u: n.u, h: Math.max(0, n.h), v: n.v, a: 0, spin: 0, fall: 0, inv: 1.5, drift: 0, air: n.h > 0.2 }); } } } else { b.auto = !!m[2]; this.on('auto', b, b.auto); } }
    else if (k === 'W' && this.host && b) { b.auto = false; b.quiet = this.time; this.net.send(['A', b.id, 0, this.pack(b)]); this.on('auto', b, false); }
  }
  state(a, force) {
    const b = this.by.get(a[0]); if (!b || (this.owns(b) && !force) || (b === this.mine && !force)) return; const o = b.net; if (o && a[1] <= o.t && !force) return; b.net = { t: a[1], s: a[2], u: a[3], h: a[4], v: a[5], a: a[6], raw: a, fresh: true }; b.quiet = this.heard = this.time;   // 新しい位置が届いた時だけ「相手は動いている」とみなす
    const f = a[7], F = FLAG, s = (q, v) => (f & q ? v : 0), was = b.fl || 0; b.fl = f; b.boost = s(F.boost, 0.4); b.kin = s(F.kin, 0.4); b.dama = s(F.dama, 0.4); b.awa = s(F.awa, 0.4); b.kumo = s(F.kumo, 0.4); b.honey = s(F.honey, 0.4); b.drift = f & F.drift ? (f & F.right ? 1 : -1) : 0; b.dt = f & F.lv3 ? 3 : f & F.lv2 ? 2 : b.drift ? 1 : 0; b.coins = a[8]; b.item = a[9] > 0 ? KEYS[a[9] - 1] : null; b.roll = a[9] < 0 ? 1 : 0;
    const up = (q) => f & q && !(was & q); if (up(F.spin)) { b.spin = 1.15; b.spinDir = b.id > 'm' ? 1 : -1; } if (up(F.trick)) { b.trick = 0.62; this.on('trick', b); } if (up(F.boost)) this.on('boost', b, 2); if (up(F.fall)) this.on('fall', b); b.fall = s(F.fall, 0.5); if (was & F.fall && !b.fall) this.on('rescue', b);
  }
  ghost(b, dt) {                                     // ほかの端末の選手：届いた位置から「いま」を先読みして、なめらかに寄せる
    const n = b.net; if (b.spin > 0) b.spin = Math.max(0, b.spin - dt * (b.char === 5 ? 1.5 : 1)); if (b.trick > 0) b.trick -= dt; if (!n) return; const age = clamp(this.time - n.t, 0, 2.5), v = this.time < 0 ? 0 : n.v; let s = n.s + v * Math.cos(n.a) * age, u = n.u + v * Math.sin(n.a) * Math.min(age, 0.3); if (b.fin) s = Math.max(s, this.track.fin);
    const lim = this.track.limit(s), far = Math.abs(s - b.s) > 18; if (!b.fall) u = clamp(u, -lim, lim); b.s = far ? s : damp(b.s + v * Math.cos(n.a) * dt, s, 9, dt); b.u = far ? u : damp(b.u, u, 11, dt); b.h = far ? n.h : damp(b.h, n.h, 18, dt); b.air = n.h > 0.25; b.v = damp(b.v, n.v, 8, dt); b.a = damp(b.a, n.a, 10, dt); b.st = clamp(b.a * 2 - this.track.f(this.track.k, b.s) * 10, -1, 1);
  }
  watch(now) {
    if (this.host) { for (const b of this.bikes) if (!b.cpu && !b.auto && b !== this.mine && !b.fin && this.time > 1 && this.time - (b.quiet ?? 0) > (b.slow ? 9 : 3.2)) this.take(b); }
    else if (this.time > 2 && this.time - this.heard > (this.slow ? 14 : 6)) this.alone();
  }
  take(b) { b.auto = true; b.skill = 0.55; b.drift = 0; b.net = null; this.tell(['A', b.id, 1]); this.on('auto', b, true); }
  left(id) { const b = this.by.get(id); if (b && this.host && !b.auto && !b.cpu) this.take(b); }
  alone() { if (this.solo) return; this.solo = true; this.away = false; for (const b of this.bikes) if (b !== this.mine && !b.cpu) { b.auto = true; b.skill = 0.55; } this.on('alone'); }
}
