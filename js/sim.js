// 走りの決まり：ペダル・スライド・ジャンプ・アイテム・コンピューター選手（画面には関わらない）
import { clamp, lerp, damp } from './util.js';
export const VMAX = 27, G = 17, SLIDE = [0.75, 1.7, 2.9];      // スライドをためる秒数（黄緑・金・桃）
// 7人の持ち味（番号はシリーズ共通）
export const PERK = [
  { sp: 1.0, ac: 1.0, ha: 1.0, wt: 1.0, tag: 'ジャンプの名人', text: '空中の技で、ふつうより長く加速する' },
  { sp: 0.99, ac: 1.15, ha: 1.0, wt: 0.9, tag: 'くいしんぼう', text: 'ちびりんごが、1個で2個ぶんになる' },
  { sp: 0.995, ac: 1.05, ha: 1.16, wt: 0.85, tag: '身のこなし', text: 'ハンドルが軽く、ぴたっと曲がれる' },
  { sp: 1.005, ac: 0.97, ha: 1.0, wt: 1.0, tag: 'スライド魂', text: 'スライドの火花が、早くたまる' },
  { sp: 1.0, ac: 1.0, ha: 1.02, wt: 0.95, tag: '手品', text: 'アイテムが、ときどき2個に増える' },
  { sp: 1.01, ac: 0.98, ha: 0.98, wt: 1.1, tag: '負けずぎらい', text: 'ころんでも、すぐに立ち直る' },
  { sp: 1.012, ac: 0.92, ha: 0.95, wt: 1.35, tag: 'ふわふわボディ', text: 'ぶつかりに強く、あわが長もちする' },
];
// アイテム
export const ITEMS = {
  dash: { name: 'ロケット花火', text: '一気に加速する' },
  dash3: { name: '三連花火', text: '加速を3回使える', n: 3 },
  roll: { name: 'ころころりんご', text: '前へ転がす。当たるとスピン' },
  hachi: { name: 'おいかけハチ', text: '前の人を追いかけて、チクリ' },
  honey: { name: 'はちみつだまり', text: '後ろに落とす。踏むとベタベタ' },
  awa: { name: 'シャボンの守り', text: '1回だけ、攻撃をふせぐ' },
  kumo: { name: 'いたずら雲', text: '前にいる全員の目の前が、もくもく' },
  taiko: { name: 'どんどこ太鼓', text: 'ほかの全員がびっくりして失速' },
  kin: { name: '金りんご', text: 'しばらく無敵。ふれた相手をはじく' },
  dama: { name: '大玉りんご', text: '大玉になって、自動でゴロゴロ追い上げる' },
};
// 順位の割合（0＝先頭 1＝最後）ごとの出やすさ
const TABLE = [
  [0.0, { honey: 34, awa: 24, roll: 26, dash: 16 }],
  [0.2, { roll: 28, honey: 16, awa: 14, dash: 24, hachi: 18 }],
  [0.45, { roll: 14, hachi: 24, dash: 22, dash3: 14, kumo: 12, awa: 8, kin: 6 }],
  [0.7, { hachi: 16, dash3: 28, kumo: 14, kin: 18, taiko: 8, dash: 10, dama: 6 }],
  [1.0, { dash3: 28, kin: 28, dama: 22, taiko: 14, kumo: 8 }],
];
export function draw(rank, n, gap, rnd = Math.random, o = {}) {   // rank=1〜n、gap=先頭との差(m)
  let f = n > 1 ? (rank - 1) / (n - 1) : 0.3; if (gap < 25) f = Math.min(f, 0.45); else if (gap > 220) f = Math.max(f, 0.85);
  const i = TABLE.reduce((b, r, j) => (Math.abs(r[0] - f) < Math.abs(TABLE[b][0] - f) ? j : b), 0), t = { ...TABLE[i][1] }; if (o.noTaiko) delete t.taiko; if (n < 2) { delete t.hachi; delete t.kumo; delete t.taiko; }
  let s = 0; for (const k in t) s += t[k]; let r = rnd() * s; for (const k in t) if ((r -= t[k]) < 0) return k; return 'dash';
}

export const FLAG = { drift: 1, boost: 2, kin: 4, dama: 8, awa: 16, spin: 32, trick: 64, kumo: 128, fall: 256, fin: 512, honey: 1024, slip: 2048, lv2: 4096, lv3: 8192, right: 16384, auto: 32768 };

export class Bike {
  constructor(id, char, cpu = false) { this.id = id; this.char = char; this.cpu = cpu; this.perk = PERK[char]; this.reset(0); this.skill = 0.6; this.r = 0.5; }
  reset(slot, W) {
    Object.assign(this, { s: -6 - Math.floor(slot / 2) * 4.2 - (slot % 2) * 2.1, u: (slot % 2 ? 1 : -1) * 2.6, h: 0, vh: 0, v: 0, a: 0, st: 0, air: false, airT: 0, trick: 0, tricked: false, drift: 0, dt: 0, hold: false, boost: 0, bp: 0, spin: 0, spinDir: 1, inv: 0, awa: 0, kin: 0, dama: 0, kumo: 0, honey: 0, fall: 0, fallU: 0, coins: 0, item: null, itemN: 0, roll: 0, next: null, slip: 0, pu: 0, wall: 0, fin: 0, off: false, rank: 0, lane: 0, think: 0, launch: 0, scr: 0, got: null });
    this.got = new Set(); this.mode = 'local'; this.dash = 0;
  }
  get flags() { const F = FLAG; return (this.drift ? F.drift : 0) | (this.boost > 0 ? F.boost : 0) | (this.kin > 0 ? F.kin : 0) | (this.dama > 0 ? F.dama : 0) | (this.awa > 0 ? F.awa : 0) | (this.spin > 0 ? F.spin : 0) | (this.trick > 0 ? F.trick : 0) | (this.kumo > 0 ? F.kumo : 0) | (this.fall > 0 ? F.fall : 0) | (this.fin ? F.fin : 0) | (this.honey > 0 ? F.honey : 0) | (this.slip > 0.6 ? F.slip : 0) | (this.lv >= 2 ? F.lv2 : 0) | (this.lv >= 3 ? F.lv3 : 0) | (this.drift > 0 ? F.right : 0); }
  get lv() { return this.drift ? (this.dt > SLIDE[2] ? 3 : this.dt > SLIDE[1] ? 2 : this.dt > SLIDE[0] ? 1 : 0) : 0; }
  get safe() { return this.inv > 0 || this.kin > 0 || this.dama > 0 || this.fall > 0 || this.fin > 0; }
  kick(t, p) { this.boost = Math.max(this.boost, t); this.bp = Math.max(this.boost > 0 ? this.bp : 0, p); }

  // 1コマ進める。I={x:ハンドル -1〜1, jump, jumpHit, use, back} W=レース（track,time,bikes,ev,rub）
  step(dt, I, W) {
    const T = W.track, P = this.perk; let x = clamp(I.x, -1, 1), auto = this.dama > 0 || this.fin > 0;
    for (const k of ['boost', 'inv', 'awa', 'kin', 'kumo', 'honey', 'wall', 'launch', 'scr', 'trick']) if (this[k] > 0) this[k] = Math.max(0, this[k] - dt);
    if (this.boost <= 0) this.bp = 0;
    if (this.dama > 0) { this.dama = Math.max(0, this.dama - dt); if (!this.dama) this.inv = 1.2; }
    if (this.roll > 0) { this.roll -= dt; if (this.roll <= 0) { this.roll = 0; this.item = this.next; this.itemN = ITEMS[this.item].n || (this.char === 4 && ['roll', 'honey', 'dash', 'hachi'].includes(this.item) && W.rnd() < 0.28 ? 2 : 1); W.ev('item', this); } }
    if (this.fall > 0) { this.fallStep(dt, W); return; }
    if (auto) { x = this.steerTo(W, this.fin ? this.lane : W.track.island(this.s + 25) ? 6.5 * Math.sign(this.u || 1) : 0, 14); I = { x, jump: false }; }
    // ころんでいる間
    if (this.spin > 0) { this.spin -= dt * (this.char === 5 ? 1.5 : 1); x = 0; I = { ...I, jumpHit: false, jump: false, use: false }; if (this.spin <= 0) { this.spin = 0; this.inv = 1.8; } }
    this.st = damp(this.st, x, 10, dt); const k = T.f(T.k, this.s), hw = T.f(T.hw, this.s), ca = Math.cos(this.a);

    // ジャンプとスライド
    if (I.jumpHit && !this.air) { this.vh = 4.3; this.air = true; this.airT = 0; this.tricked = true; this.hop = true; W.ev('hop', this); }
    else if (I.jumpHit && this.air && !this.tricked && this.airT > 0.12) { this.tricked = true; this.trick = 0.62; this.didTrick = true; W.ev('trick', this); }
    if (this.air) {
      this.airT += dt; this.vh -= G * dt; this.h += this.vh * dt; const g = T.ramp(this.s);
      if (this.h <= g) { const big = this.airT > 0.75; this.h = g; this.air = false; this.vh = 0; W.ev('land', this, big ? 1 : 0); if (this.didTrick) { this.didTrick = false; this.kick(this.char === 0 ? 1.15 : 0.8, 0.27); W.ev('boost', this, 1); } if (this.hop && I.jump && Math.abs(x) > 0.28 && this.v > 11 && !this.spin) { this.drift = Math.sign(x); this.dt = 0; } this.hop = false; this.tricked = false; }
    } else {
      const g = T.ramp(this.s); this.h = g;
      for (const j of T.jumps) if (this.s > j.s - 1.2 && this.s - this.v * dt <= j.s - 1.2 + 0.001 && this.v > 5) { this.air = true; this.airT = 0; this.vh = j.vy * clamp(this.v / VMAX, 0.55, 1.15); this.tricked = false; this.hop = false; this.didTrick = false; this.drift = 0; W.ev('jump', this); }
    }
    if (this.drift && !this.air) {
      if (!I.jump || this.v < 9 || this.spin) { const l = this.lv; this.drift = 0; if (l && !this.spin) { this.kick([0, 0.65, 1.15, 1.8][l], [0, 0.24, 0.28, 0.32][l]); W.ev('boost', this, l + 1); } this.dt = 0; }
      else { const o = this.lv; this.dt += dt * (0.72 + 0.4 * x * this.drift) * (this.char === 3 ? 1.22 : 1); if (this.lv > o) W.ev('charge', this, this.lv); }
    }
    // 向き
    const turn = this.drift ? this.drift * (0.62 + 0.62 * this.st * this.drift) * P.ha : this.st * 1.12 * P.ha, grip = this.air ? 0.35 : 1, sd = this.v * ca / Math.max(0.3, 1 - this.u * k);
    this.a += (turn * grip * clamp(this.v / 9, 0, 1) - k * sd) * dt; const self = this.drift ? 0.25 : 2.1 - 1.3 * Math.abs(x); this.a -= this.a * self * dt; this.a = clamp(this.a, -0.95, 0.95);
    if (this.kumo > 0) this.a += Math.sin(W.time * 5 + this.char) * 0.25 * dt;
    // 速さ
    const off = !this.air && Math.abs(this.u) > hw + 0.35; this.off = off; let top = VMAX * P.sp * (1 + 0.007 * this.coins) * W.rub(this) * (1 - T.f(T.slope, this.s) * 0.55 - 0.055), ac = 9.5 * P.ac;
    if (!this.drift) top *= 1 - 0.075 * Math.abs(this.st); else top *= 0.97;
    if (off && this.boost <= 0 && this.kin <= 0) top *= 0.62;
    if (this.kin > 0) { top *= 1.16; ac *= 2; } if (this.dama > 0) { top = VMAX * 1.42; ac = 40; } if (this.honey > 0) top *= 0.5;
    if (this.boost > 0) { top *= 1 + this.bp; ac = 42; }
    if (this.spin > 0) { top = 5; ac = 24; }
    if (this.fin > 0) { top = clamp((T.fin + 66 - this.rank * 4.6 - this.s) * 0.9, 0, 15); ac = 7; }
    if (W.time < 0) top = 0; if (this.stall > 0) { this.stall -= dt; top = 0; }
    if (this.v < top) this.v = Math.min(top, this.v + ac * (1 - 0.55 * this.v / Math.max(top, 1)) * dt); else this.v = Math.max(top, this.v - (this.air ? 2 : this.spin > 0 ? 34 : off || this.honey > 0 ? 26 : 7) * dt);
    if (W.time < 0) return;
    this.pu = damp(this.pu, 0, 5, dt); this.s += this.v * ca / Math.max(0.3, 1 - this.u * k) * dt; this.u += (this.v * Math.sin(this.a) + this.pu) * dt;
    // 島・柵・落下
    const is = T.island(this.s); if (is > 0.3 && Math.abs(this.u) < is + 0.5 && this.h < 3) { const d = Math.sign(this.u) || 1; this.u = d * (is + 0.5); this.bang(d, W); }
    const lim = T.limit(this.s); if (Math.abs(this.u) > lim) { const d = Math.sign(this.u); if (T.isOpen(this.s) && this.dama <= 0 && !this.fin) { if (Math.abs(this.u) > lim + 0.7 && this.h < 1.2) { this.fall = 2.3; this.fallU = this.u; this.drift = 0; this.boost = 0; W.ev('fall', this); return; } } else { this.u = d * lim; this.bang(-d, W); } }
    this.touch(dt, W);
  }
  bang(d, W) { const hit = this.v * Math.abs(Math.sin(this.a)); this.a = d * Math.abs(this.a) * 0.35 + d * 0.05; this.pu = d * Math.min(5, 1.5 + hit * 0.3); if (this.wall <= 0) { this.v *= hit > 5 ? 0.80 : 0.94; if (hit > 5) this.drift = 0; W.ev('wall', this, hit); } this.wall = 0.35; }
  fallStep(dt, W) {                                  // 落ちたら風船で道へもどる
    const o = this.fall; this.fall = Math.max(0, this.fall - dt); this.v = 0; this.a = 0; if (o > 1.4) { this.vh -= 16 * dt; this.h += this.vh * dt; this.u += Math.sign(this.fallU) * 4 * dt; }
    else { if (o - dt <= 1.4) { this.lose(3, W); W.ev('rescue', this); } let s = this.s; while (W.track.isOpen(s) && Math.abs(W.track.f(W.track.k, s)) > 0.012 && s < this.s + 30) s += 2; this.u = 0; this.vh = 0; this.h = 5 * (this.fall / 1.4); }
    if (!this.fall) { this.h = W.track.ramp(this.s); this.air = false; this.v = 10; this.inv = 2; this.kick(0.6, 0.2); }
  }
  lose(n, W) { const q = Math.min(this.coins, n); this.coins -= q; if (q) W.ev('drop', this, q); }

  // 道の上の物・相手とのふれあい
  touch(dt, W) {
    const T = W.track, s = this.s, u = this.u; if (this.fin) return;
    if (this.h < 2.2) {
      T.coins.forEach((c, i) => { if (Math.abs(c.s - s) < 1.5 && Math.abs(c.u - u) < 1.35 && !this.got.has(i)) { this.got.add(i); if (!(W.coinAt[i] > W.time)) { W.coinAt[i] = W.time + 4; this.coins = Math.min(10, this.coins + (this.char === 1 ? 2 : 1)); this.v += 0.5; W.ev('coin', this, i); } } });
      T.boxes.forEach((c, i) => { if (Math.abs(c.s - s) < 1.6 && Math.abs(c.u - u) < 1.6 && !(W.boxAt[i] > W.time)) { W.boxAt[i] = W.time + 1.6; W.ev('box', this, i); if (!this.item && !this.roll) { this.roll = 1.25; this.next = draw(this.rank || 1, W.bikes.length, W.gap(this), W.rnd, { noTaiko: W.taikoAt > W.time }); if (this.next === 'taiko') W.taikoAt = W.time + 25; } } });
      if (!this.air) for (const p of T.pads) if (Math.abs(p.s - s) < p.l / 2 && Math.abs(p.u - u) < p.w + 0.3) { if (this.boost < 0.7) W.ev('boost', this, 0); this.kick(0.95, 0.33); }
      for (const m of T.movers) if (Math.abs(m.s - s) < 1.7 && Math.abs(T.mover(m, W.time) - u) < 1.9 && this.h < 1.6) { if (this.kin > 0 || this.dama > 0) W.ev('pop', this, m.s); else this.hurt('mover', -1, W); }
    }
    // 相手：押し合い・無敵にはじかれる・風よけ
    let draft = false; for (const o of W.bikes) {
      if (o === this || o.fall > 0 || o.fin > 0) continue; const ds = o.s - s, du = o.u - u; if (Math.abs(ds) > 16) continue;
      if (Math.abs(ds) < 2.0 && Math.abs(du) < 1.25 && Math.abs(o.h - this.h) < 1.5) {
        if ((o.kin > 0 || o.dama > 0) && !(this.kin > 0 || this.dama > 0)) { this.hurt(o.dama > 0 ? 'dama' : 'kin', o.id, W); continue; }
        const d = du > 0 ? -1 : 1, w = o.perk.wt / (o.perk.wt + this.perk.wt) * 2; this.pu += d * 26 * w * dt; this.u += d * (1.25 - Math.abs(du)) * 0.12; if (this.scr <= 0) { this.scr = 0.5; W.ev('bump', this, o.id); }
      }
      if (ds > 2 && ds < 13 && Math.abs(du) < 1.2 && o.v > 14) draft = true;
    }
    if (draft && this.v > 16 && !this.drift) { this.slip += dt; if (this.slip > 1.5) { this.slip = 0; this.kick(0.9, 0.24); W.ev('boost', this, 1); } } else this.slip = Math.max(0, this.slip - dt * 2);
  }
  // 攻撃を受けた。戻り値＝その物を消すか
  hurt(kind, by, W) {
    if (this.safe || this.spin > 0) return this.kin > 0 || this.dama > 0;
    if (this.awa > 0 && kind !== 'taiko') { this.awa = 0; this.inv = 1.0; W.ev('block', this, kind); return true; }
    if (kind === 'honey') { if (this.honey > 0) return false; this.honey = 1.7; this.drift = 0; this.boost = 0; W.ev('hurt', this, kind, by); return true; }
    if (kind === 'taiko') { if (this.awa > 0) { this.awa = 0; W.ev('block', this, kind); return true; } this.v *= 0.45; if (!this.air) { this.vh = 5.5; this.air = true; this.airT = 0; this.tricked = true; } this.drift = 0; this.boost = 0; this.inv = 0.8; W.ev('hurt', this, kind, by); return true; }
    this.spin = 1.15; this.spinDir = W.rnd() < 0.5 ? -1 : 1; this.drift = 0; this.boost = 0; if (!this.air) { this.vh = 3.6; this.air = true; this.airT = 0; this.tricked = true; } this.lose(3, W); W.ev('hurt', this, kind, by); return true;
  }
  // 使う。戻り値＝飛ばす物など（レース側で広める）
  use(back, W) {
    if (!this.item || this.spin > 0 || this.fall > 0 || this.dama > 0 || this.fin || W.time < 0) return null; const k = this.item; if (--this.itemN <= 0) { this.item = null; this.itemN = 0; }
    if (k === 'dash' || k === 'dash3') this.kick(1.35, 0.36); else if (k === 'awa') this.awa = this.char === 6 ? 14 : 9; else if (k === 'kin') { this.kin = 6.5; this.honey = 0; } else if (k === 'dama') { this.dama = 5.5; this.drift = 0; }
    W.ev('use', this, k, back); return k;
  }
  // ---------- 自動運転 ----------
  steerTo(W, lane, look = 11) {
    const T = W.track, k = T.f(T.k, this.s + this.v * 0.25), t = clamp((lane - this.u) / look, -0.5, 0.5), ff = k * this.v / 1.12; return clamp((t - this.a) * 3.2 + ff, -1, 1);
  }
  ai(dt, W) {                                        // コンピューターの考え。I を返す
    const T = W.track, I = this.I || (this.I = { x: 0, jump: false, jumpHit: false, use: false, back: false }), sk = this.skill; I.jumpHit = false; I.use = false; this.think -= dt;
    if (this.think <= 0) {
      this.think = 0.16 + (1 - sk) * 0.22; const s = this.s, look = 12 + this.v * 1.1, k = T.f(T.k, s + look * 0.8), hw = T.f(T.hw, s + 20); let best = -1e9, bl = this.lane; const is = T.island(s + 22) || T.island(s + 8) || T.island(s + 38);
      for (let i = -5; i <= 5; i++) {
        const u = (i / 5) * (hw - 1.3); if (is && Math.abs(u) < is + 1.3) continue; let c = -Math.abs(u - this.u) * 0.16 - Math.abs(u - this.lane) * 0.05 + Math.sign(k) * u * Math.min(1, Math.abs(k) * 70) * 0.10 + Math.sin(i * 7.7 + this.char * 3 + Math.floor(W.time / 4)) * 0.35; if (is && Math.sign(u) !== Math.sign(this.u) && T.island(s + 6)) c -= 9;
        for (const m of T.movers) { const d = m.s - s; if (d > 0 && d < look + 8 && Math.abs(T.mover(m, W.time + d / Math.max(8, this.v)) - u) < 2.7) c -= 7 * sk; }
        for (const h of W.traps) { const d = h.s - s; if (d > 0 && d < look && Math.abs(h.u - u) < 2) c -= 5 * sk; }
        for (const p of T.pads) { const d = p.s - s; if (d > 0 && d < look + 10 && Math.abs(p.u - u) < 1.5) c += 2.6 * sk; }
        if (!this.item && !this.roll) for (const b of T.boxes) { const d = b.s - s; if (d > 0 && d < look + 14 && Math.abs(b.u - u) < 1.3) c += 2.2; }
        for (const q of T.coins) { const d = q.s - s; if (d > 0 && d < look && Math.abs(q.u - u) < 1) c += this.coins < 10 ? 0.28 : 0; }
        for (const o of W.bikes) if (o !== this) { const d = o.s - s; if (d > -1 && d < 9 && Math.abs(o.u - u) < 1.5) c -= 1.0; }
        if (T.isOpen(s + 14) && Math.abs(u) > hw - 2.6) c -= 6; if (c > best) { best = c; bl = u; }
      }
      this.lane = bl; this.aiUse(I, W, sk);
      // 大きな曲がりではスライド
      const kk = T.f(T.k, s + this.v * 0.35); if (!this.drift && !this.air && Math.abs(kk) > 0.0085 && this.v > 17 && sk > 0.35 && !this.spin && Math.abs(this.u + Math.sign(kk) * -hw * 0.2) < hw * 0.9 && W.rnd() < sk * 0.5) { I.jumpHit = true; I.jump = true; this.wantD = Math.sign(kk); }
      if (I.jump && (Math.abs(T.f(T.k, s + this.v * 0.2)) < 0.005 || (this.lv >= (sk > 0.8 ? 3 : 2) && W.rnd() < 0.5))) I.jump = false;
      if (this.air && !this.tricked && this.airT > 0.15 && W.rnd() < sk * 0.45) I.jumpHit = true;
    }
    I.x = this.steerTo(W, this.lane, this.drift ? 9 : 12); if (I.jump && this.air && this.wantD) I.x = this.wantD * 0.8;
    if (this.drift) { const t = clamp((this.lane - this.u) / 14, -0.4, 0.4), w = T.f(T.k, this.s) * this.v + (t - this.a) * 2.4; I.x = clamp((w / this.perk.ha * this.drift - 0.62) / 0.62 * this.drift, -1, 1); if (Math.abs(this.u) > T.f(T.hw, this.s) - 0.4 && Math.sign(this.u) === this.drift) I.jump = false; }
    return I;
  }
  aiUse(I, W, sk) {
    if (!this.item) { this.keep = 0; return; } this.keep = (this.keep || 0) + 0.25; if (this.keep < 0.8 + (1 - sk)) return; const k = this.item, r = W.rnd(), near = W.bikes.filter((o) => o !== this && !o.fin), ahead = near.some((o) => o.s > this.s && o.s - this.s < 45), behind = near.some((o) => o.s < this.s && this.s - o.s < 16), st = Math.abs(W.track.f(W.track.k, this.s + 15)) < 0.006; I.back = false;
    if (k === 'dash' || k === 'dash3') I.use = st && this.boost <= 0.1 && r < 0.6; else if (k === 'roll') { if (ahead && st) I.use = r < 0.45; else if (behind && r < 0.2) { I.use = true; I.back = true; } } else if (k === 'hachi') I.use = this.rank > 1 && r < 0.3; else if (k === 'honey') I.use = behind ? r < 0.4 : r < 0.03; else if (k === 'awa') I.use = r < 0.12 || W.shots.some((q) => q.target === this.id); else I.use = this.rank > 1 && r < 0.35; if (this.keep > 9) I.use = true;
  }
}

// 飛んでいく物。どの端末でも同じように動かし、当たったかどうかは「当たられる側」が決める
export function shotStep(q, dt, W) {
  const T = W.track; q.t += dt; if (q.k === 'roll') { q.v = damp(q.v, q.dir > 0 ? 44 : 9, 1.2, dt); q.s += q.v * q.dir * dt; q.u += q.w * dt; const l = T.limit(q.s) - 0.3; if (Math.abs(q.u) > l) { q.u = Math.sign(q.u) * l; q.w *= -1; } const is = T.island(q.s); if (is && Math.abs(q.u) < is + 0.5) { const d = Math.sign(q.u) || 1; q.u = d * (is + 0.5); q.w = d * Math.abs(q.w); } return q.t < 7; }
  const o = W.bikes.find((b) => b.id === q.target); q.v = damp(q.v, 46, 1.5, dt); if (!o || o.fin) { q.s += q.v * dt; return q.t < 3; } const d = o.s - q.s; q.s += Math.min(q.v, Math.max(o.v + 7, d * 3.5)) * dt; q.u = damp(q.u, o.u, d < 25 ? 6 : 1.5, dt); return q.t < 14 && d > -6;
}
export const COL = { 1: '#c8ff7a', 2: '#ffd23c', 3: '#ff7ab8' };
