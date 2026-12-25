// コースの形。区間を並べて、道のまん中の線・坂・幅を計算する（画面には関わらない）
// s＝スタートからの道のり、u＝まん中からの横のずれ（右が＋）
import { clamp, lerp, smooth, noise, fbm } from './util.js';
const D = Math.PI / 180, DS = 2;
export const KINDS = { box: 'box' };

// 区間：[長さ, 曲がる角度(右＋), 坂(下りは−), {w:半分の幅, box:[割合…], coin:[[割合,横,横の終わり,数]…], pad:[[割合,横]…], jump:打ち上げの速さ, mover:[[割合,ふれ幅,周期]…], split:島の半分の幅, open:柵なし, tag}]
const DEF = {
  yuki: {
    name: 'りんご山スノーナイト', sub: '雪の山から、氷のほら穴をぬけて夜の遊園地へ', stars: 1, seed: 11,
    seg: [
      [110, 0, -0.05, { w: 9.5, tag: 'top', coin: [[0.72, -5, -5, 5], [0.72, 5, 5, 5]] }],
      [130, -48, -0.10, { w: 8.5, tag: 'top', box: [0.86] }],
      [90, 0, -0.17, { w: 8, tag: 'top', pad: [[0.25, 0]], coin: [[0.55, -3, 3, 6]] }],
      [140, 72, -0.10, { w: 8, tag: 'top', coin: [[0.45, 4, 5, 5]] }],
      [100, 0, -0.10, { w: 7.5, tag: 'top', jump: 8.5, pad: [[0.55, 0]] }],
      [120, 0, -0.16, { w: 9, tag: 'wood', box: [0.62], coin: [[0.12, 0, 0, 5]] }],
      [170, -108, -0.08, { w: 9, tag: 'wood', coin: [[0.4, -5.5, -5.5, 7]] }],
      [130, 64, -0.10, { w: 8, tag: 'wood', mover: [[0.55, 4.6, 5]] }],
      [80, 0, -0.07, { w: 7.5, tag: 'wood', box: [0.35], pad: [[0.8, -3.5], [0.8, 3.5]] }],
      [190, 96, -0.075, { w: 8, tag: 'cave', coin: [[0.5, 4.5, 5, 7]] }],
      [90, 0, -0.12, { w: 8, tag: 'cave', jump: 7.5, coin: [[0.3, -3, 3, 5]] }],
      [140, -58, -0.10, { w: 9, tag: 'farm', box: [0.55] }],
      [150, 0, -0.085, { w: 11, tag: 'farm', split: 2.6, pad: [[0.42, -7], [0.72, -7]], coin: [[0.3, 7, 7, 8]] }],
      [160, 92, -0.08, { w: 9, tag: 'farm', coin: [[0.45, 5.5, 5.5, 7]] }],
      [130, -84, -0.09, { w: 8.5, tag: 'farm', mover: [[0.6, 5, 4.4]] }],
      [110, 0, -0.10, { w: 8.5, tag: 'farm', box: [0.25], pad: [[0.6, 0]], jump: 10 }],
      [150, -76, -0.07, { w: 9.5, tag: 'park', coin: [[0.55, -5.5, -5.5, 6]] }],
      [140, 66, -0.06, { w: 9.5, tag: 'park', box: [0.7], pad: [[0.4, 4]] }],
      [230, 0, -0.05, { w: 11, tag: 'park', pad: [[0.3, -4], [0.3, 4], [0.62, 0]], coin: [[0.45, -6, 6, 9]] }],
    ],
  },
  yoko: {
    name: 'ちょうちん横丁', sub: '紅葉の石段をガタゴト、湯けむりの町をくぐれ', stars: 2, seed: 23,
    seg: [
      [110, 0, -0.05, { w: 9, tag: 'gate', coin: [[0.75, 0, 0, 5]] }],
      [110, 58, -0.12, { w: 7.5, tag: 'maple', box: [0.75] }],
      [100, -62, -0.10, { w: 7.5, tag: 'maple', coin: [[0.5, -4.5, -4.5, 5]] }],
      [90, 0, -0.20, { w: 7.5, tag: 'steps', pad: [[0.15, 0]], coin: [[0.45, -4, 4, 7]] }],
      [130, 105, -0.08, { w: 7.5, tag: 'bamboo', coin: [[0.45, 4.5, 4.5, 6]] }],
      [110, -45, -0.09, { w: 7, tag: 'bamboo', box: [0.45], mover: [[0.85, 4.2, 3.8]] }],
      [100, 0, -0.10, { w: 8, tag: 'bamboo', pad: [[0.62, 0]], jump: 9 }],
      [100, 0, -0.10, { w: 9, tag: 'town', box: [0.8], coin: [[0.2, -3, -3, 5]] }],
      [120, -92, -0.06, { w: 7.5, tag: 'town', coin: [[0.5, -4.5, -4.5, 6]] }],
      [90, 88, -0.07, { w: 7.5, tag: 'town', pad: [[0.92, -3]] }],
      [100, 0, -0.18, { w: 7.5, tag: 'steps', mover: [[0.65, 4.6, 3.4]], coin: [[0.3, 4, -4, 6]] }],
      [150, 0, -0.06, { w: 11, tag: 'town', split: 3, box: [0.12], pad: [[0.5, 7.2], [0.75, 7.2]], coin: [[0.45, -7, -7, 7]] }],
      [130, 100, -0.08, { w: 8, tag: 'spa', coin: [[0.5, 5, 5, 6]] }],
      [120, -78, -0.08, { w: 8, tag: 'spa', box: [0.8] }],
      [120, -58, -0.09, { w: 8, tag: 'spa', mover: [[0.5, 4.6, 4]] }],
      [110, 0, -0.11, { w: 8.5, tag: 'spa', pad: [[0.6, 0]], jump: 10.5 }],
      [140, 80, -0.07, { w: 9, tag: 'fest', coin: [[0.5, 5, 5, 6]] }],
      [110, -46, -0.06, { w: 9, tag: 'fest', box: [0.5], pad: [[0.9, 0]] }],
      [220, 0, -0.05, { w: 10.5, tag: 'fest', pad: [[0.35, -4.5], [0.35, 4.5]], coin: [[0.5, 6, -6, 9]] }],
    ],
  },
  hoshi: {
    name: '天の川コースター', sub: '柵のない夜空の道。宙返りもあるよ', stars: 3, seed: 37, space: true,
    seg: [
      [110, 0, -0.06, { w: 9.5, tag: 'sky', coin: [[0.75, -4, 4, 6]] }],
      [140, 80, -0.14, { w: 8.5, tag: 'sky', box: [0.8], bank: 0.35 }],
      [90, 0, -0.26, { w: 8, tag: 'sky', open: 1, pad: [[0.2, 0]], coin: [[0.6, 0, 0, 5]] }],
      [130, -95, -0.08, { w: 8.5, tag: 'sky', bank: 0.4, coin: [[0.5, -5, -5, 6]] }],
      [90, 0, -0.06, { w: 8, tag: 'sky', box: [0.2], pad: [[0.75, -3.4], [0.75, 0], [0.75, 3.4]] }],
      [150, 0, 0, { w: 7.5, tag: 'loop', loop: 1, shift: 26, coin: [[0.35, 0, 0, 8]] }],
      [100, 0, -0.10, { w: 8.5, tag: 'sky', coin: [[0.6, -4, 4, 6]] }],
      [140, 90, -0.10, { w: 8.5, tag: 'ring', open: 1, bank: 0.42, box: [0.2] }],
      [120, -62, -0.12, { w: 8, tag: 'ring', open: 1, bank: 0.3, mover: [[0.7, 5, 4.2]] }],
      [110, 0, -0.12, { w: 8.5, tag: 'ring', pad: [[0.55, 0]], jump: 11, coin: [[0.3, -3, 3, 5]] }],
      [130, 0, -0.10, { w: 10, tag: 'moon', box: [0.66], coin: [[0.3, 0, 0, 6]] }],
      [160, -118, -0.08, { w: 9, tag: 'moon', bank: 0.45, coin: [[0.5, -5.5, -5.5, 7]] }],
      [150, 0, -0.10, { w: 11.5, tag: 'moon', split: 3.2, pad: [[0.3, -7.5], [0.55, -7.5], [0.8, -7.5]], coin: [[0.5, 7.5, 7.5, 9]] }],
      [130, 88, -0.12, { w: 8.5, tag: 'moon', open: 1, bank: 0.4, box: [0.75] }],
      [120, -70, -0.10, { w: 8.5, tag: 'rain', bank: 0.34, mover: [[0.5, 5, 3.6]] }],
      [110, 0, -0.20, { w: 8.5, tag: 'rain', pad: [[0.5, 0]], jump: 11.5 }],
      [140, 60, -0.07, { w: 9.5, tag: 'rain', bank: 0.3, box: [0.7], coin: [[0.4, 5, 5, 6]] }],
      [230, 0, -0.06, { w: 11, tag: 'rain', pad: [[0.3, -4.5], [0.3, 4.5], [0.62, 0]], coin: [[0.46, -6, 6, 9]] }],
    ],
  },
};
export const COURSES = Object.keys(DEF).map((k) => ({ key: k, name: DEF[k].name, sub: DEF[k].sub, stars: DEF[k].stars }));

export class Track {
  constructor(key) {
    const def = DEF[key]; Object.assign(this, { key, name: def.name, sub: def.sub, space: !!def.space, seed: def.seed, ds: DS });
    const pre = 40, segs = []; let at = 0;
    for (const [L, turn, slope, o] of def.seg) { segs.push({ a: at, L, b: at + L, turn: turn * D, slope, w: o.w || 8, ...o, o }); at += L; }
    this.fin = at; const last = segs[segs.length - 1]; segs.push({ a: at, L: 170, b: at + 170, turn: 0, slope: -0.02, w: 11, tag: last.tag, o: {} }); this.segs = segs; this.len = at + 170; this.s0 = -pre;
    const n = this.n = Math.round((this.len + pre) / DS) + 1, A = (k) => (this[k] = new Float32Array(n)); 'x y z tx ty tz nx ny nz ux uy uz k hw th bank rough'.split(' ').forEach(A); this.tagAt = new Array(n);
    // 曲がり・坂・幅をなめらかに
    const slope = new Float32Array(n), hw = new Float32Array(n), roll = new Float32Array(n);
    for (let i = 0; i < n; i++) { const s = -pre + i * DS, g = this.segAt(s), f = clamp((s - g.a) / g.L, 0, 1), e = Math.min(0.28, 26 / g.L), win = smooth(0, e, f) * smooth(1, 1 - e, f); this.k[i] = (g.turn / (g.L * (1 - e))) * win; slope[i] = g.slope; hw[i] = g.w; roll[i] = g.turn ? Math.sign(g.turn) * (g.bank ?? 0.13) * win : 0; this.tagAt[i] = g.tag; this.rough[i] = g.tag === 'steps' ? 1 : 0; }
    const blur = (a, r) => { const o = new Float32Array(n), p = new Float64Array(n + 1); for (let i = 0; i < n; i++) p[i + 1] = p[i] + a[i]; for (let i = 0; i < n; i++) { const l = Math.max(0, i - r), h = Math.min(n - 1, i + r); o[i] = (p[h + 1] - p[l]) / (h - l + 1); } return o; };
    const sl = blur(blur(slope, 7), 6), w2 = blur(blur(hw, 6), 5), rl = blur(roll, 5); this.hw.set(w2); this.bank.set(rl);
    let x = 0, y = 0, z = 0, th = 0; for (let i = 0; i < n; i++) {
      const s = -pre + i * DS, g = this.segAt(s), f = clamp((s - g.a) / g.L, 0, 1); let ph = Math.atan(sl[i]), sh = 0;
      if (g.loop) { const q = smooth(0, 1, f) * 0.35 + f * 0.65; ph = ph * (1 - Math.sin(f * Math.PI)) + q * Math.PI * 2; sh = (g.shift / g.L) * 2 * Math.sin(f * Math.PI) ** 2; }
      const cp = Math.cos(ph), sp = Math.sin(ph), ct = Math.cos(th), st = Math.sin(th), T = [cp * st, sp, -cp * ct]; let N = [ct, 0, st], U = [N[1] * T[2] - N[2] * T[1], N[2] * T[0] - N[0] * T[2], N[0] * T[1] - N[1] * T[0]];
      const cb = Math.cos(rl[i]), sb = Math.sin(rl[i]), N2 = N.map((v, j) => v * cb - U[j] * sb), U2 = U.map((v, j) => v * cb + N[j] * sb);
      this.x[i] = x; this.y[i] = y; this.z[i] = z; this.th[i] = th; [this.tx[i], this.ty[i], this.tz[i]] = T; [this.nx[i], this.ny[i], this.nz[i]] = N2; [this.ux[i], this.uy[i], this.uz[i]] = U2;
      x += (T[0] + N[0] * sh) * DS; y += T[1] * DS; z += (T[2] + N[2] * sh) * DS; th += this.k[i] * DS;
    }
    this.slope = sl; this.build();
  }
  segAt(s) { const S = this.segs; if (s <= 0) return S[0]; for (const g of S) if (s < g.b) return g; return S[S.length - 1]; }
  f(a, s) { const q = clamp((s - this.s0) / DS, 0, this.n - 1.001), i = q | 0; return a[i] + (a[i + 1] - a[i]) * (q - i); }
  tag(s) { return this.tagAt[clamp(Math.round((s - this.s0) / DS), 0, this.n - 1)]; }
  build() {                                          // 置いてある物の一覧
    this.boxes = []; this.coins = []; this.pads = []; this.jumps = []; this.movers = []; this.islands = []; this.open = [];
    for (const g of this.segs) {
      const o = g.o, S = (f) => g.a + g.L * f;
      for (const f of o.box || []) { const w = this.f(this.hw, S(f)), sp = o.split; for (const q of sp ? [-0.75, -0.5, 0.5, 0.75] : [-0.66, -0.33, 0, 0.33, 0.66]) this.boxes.push({ s: S(f), u: q * w }); }
      for (const [f, a, b, n] of o.coin || []) for (let i = 0; i < n; i++) this.coins.push({ s: S(f) + (i - (n - 1) / 2) * 4.5, u: lerp(a, b, n > 1 ? i / (n - 1) : 0) });
      for (const [f, u] of o.pad || []) this.pads.push({ s: S(f), u, w: 1.7, l: 5.5 });
      if (o.jump) this.jumps.push({ s: g.b - 6, l: 13, h: 1.9, vy: o.jump });
      for (const [f, A, T] of o.mover || []) this.movers.push({ s: S(f), A, T, p: this.movers.length * 1.7 });
      if (o.split) this.islands.push({ a: g.a + 26, b: g.b - 16, w: o.split });
      if (o.open) this.open.push([g.a + 6, g.b - 6]);
    }
  }
  isOpen(s) { for (const [a, b] of this.open) if (s > a && s < b) return true; return false; }
  island(s) { for (const i of this.islands) if (s > i.a && s < i.b) { const e = Math.min(s - i.a, i.b - s); return i.w * Math.min(1, 0.12 + e / 14); } return 0; }
  ramp(s) { for (const j of this.jumps) if (s > j.s - j.l && s <= j.s) { const f = (s - j.s + j.l) / j.l; return j.h * f * f * (1.6 - 0.6 * f); } return 0; }
  bump(s) { const r = this.f(this.rough, s); return r > 0.5 ? 0.10 * Math.abs(Math.sin(s * 1.6)) : 0; }
  limit(s) { return this.f(this.hw, s) + 1.6; }      // 柵の位置
  // 道の上の1点（h＝道からの高さ）
  pos(s, u, h, o) {
    const q = clamp((s - this.s0) / DS, 0, this.n - 1.001), i = q | 0, f = q - i, j = i + 1, L = (a) => a[i] + (a[j] - a[i]) * f, e = s < this.s0 ? s - this.s0 : 0;
    o.x = L(this.x) + L(this.nx) * u + L(this.ux) * h + L(this.tx) * e; o.y = L(this.y) + L(this.ny) * u + L(this.uy) * h + L(this.ty) * e; o.z = L(this.z) + L(this.nz) * u + L(this.uz) * h + L(this.tz) * e; return o;
  }
  dir(s, o) { const L = (a) => this.f(a, s); o.t = [L(this.tx), L(this.ty), L(this.tz)]; o.n = [L(this.nx), L(this.ny), L(this.nz)]; o.u = [L(this.ux), L(this.uy), L(this.uz)]; return o; }
  mover(m, t) { return Math.sin((t / m.T) * Math.PI * 2 + m.p) * m.A; }
  // まわりの地面の高さ（道の近くは道に合わせ、離れるほど山になる）
  prepGround() { if (this.g) return; this.g = []; for (let i = 0; i < this.n; i += 4) this.g.push([this.x[i], this.y[i], this.z[i], this.hw[i], i]); const X = this.g.map((p) => p[0]), Z = this.g.map((p) => p[2]); this.box = [Math.min(...X), Math.max(...X), Math.min(...Z), Math.max(...Z)]; }
  near(x, z) { this.prepGround(); let b = 1e18, k = null; for (const p of this.g) { const d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < b) { b = d; k = p; } } return { d: Math.sqrt(b), p: k, s: this.s0 + k[4] * DS }; }
  ground(x, z) {
    this.prepGround(); let W = 0, Y = 0, b = 1e18, k = null; for (const p of this.g) { const d = (p[0] - x) ** 2 + (p[2] - z) ** 2, w = 1 / (d * d + 60); W += w; Y += w * p[1]; if (d < b) { b = d; k = p; } }
    const d = Math.sqrt(b), off = smooth(k[3] + 7, k[3] + 75, d), sd = this.seed; let cap = 1e9; for (const p of this.g) { const a = x - p[0], c = z - p[2], e = Math.hypot(a, c), R = p[3] + 11; if (e > R + 14 || this.uy[p[4]] < 0.5) continue; const i = p[4]; cap = Math.min(cap, p[1] - (a * this.ux[i] + c * this.uz[i]) / this.uy[i] - 0.9 + Math.max(0, e - R) * 0.8); }   // 道の面より上に出ないようにおさえる
    return Math.min(cap, Y / W - 0.55 - 0.6 * smooth(k[3] + 1, k[3] + 5, d) + off * (17 + 34 * fbm(x / 130 + sd, z / 130, 3)) + smooth(110, 420, d) * 70 * (0.5 + fbm(x / 260, z / 260 + sd, 2)) + smooth(k[3] + 4, k[3] + 16, d) * noise(x / 13, z / 13) * 0.7);
  }
}
