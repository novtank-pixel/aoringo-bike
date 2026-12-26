// 画面・部屋・レースの進め方・カメラ・操作
import { THREE, V, U, Post, rgb } from './gfx.js';
import { clamp, lerp, damp, smooth, fmt, TAU } from './util.js';
import { Track, COURSES } from './track.js';
import { ITEMS, PERK } from './sim.js';
import { Race, LEVEL } from './race.js';
import { World, THEME } from './world.js';
import { Rider, LOOK, NARABI } from './chara.js';
import { Fx } from './fx.js';
import { Hud, face } from './hud.js';
import { Sound } from './sound.js';
import { WORDS } from './words.js';
import { Link } from './net.js';
import { put, KINDS } from './icons.js';
const VER = 6, GAS = 'https://script.google.com/macros/s/AKfycbydI5kz65zIeh0NsNcD-XQcrNLDbUn9wQ1uHm9NKosDsTZLspyaE7i-RxrlHf4pDQhA0Q/exec', LOCAL = ['127.0.0.1', 'localhost'].includes(location.hostname), API = LOCAL ? 'api' : GAS;
const $ = (i) => document.getElementById(i), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }, pick = (l) => l[(Math.random() * l.length) | 0], nap = (ms) => new Promise((r) => setTimeout(r, ms));
const POINT = [10, 8, 6, 5, 3, 2, 1], KEYS = COURSES.map((c) => c.key);
// ---------- おぼえておく物 ----------
const P = { name: '', char: 0, bgm: 2, level: 1, course: 0, best: {} }; try { Object.assign(P, JSON.parse(localStorage.getItem('aoBike') || '{}')); } catch (e) { /* はじめて */ } const save = () => { try { localStorage.setItem('aoBike', JSON.stringify(P)); } catch (e) { /* 保存できない設定 */ } };
if (!(P.char >= 0 && P.char < 7)) P.char = 0;
// ---------- 描く準備 ----------
const phone = matchMedia('(pointer:coarse)').matches, Q = { cell: phone ? 8 : 7, deco: phone ? 0.75 : 1, crowd: phone ? 0.7 : 1, msaa: phone ? 2 : 4, bloom: phone ? 4 : 5, dots: phone ? 0.65 : 1 };
const ren = new THREE.WebGLRenderer({ canvas: $('cv'), powerPreference: 'high-performance', antialias: false }); ren.outputColorSpace = THREE.LinearSRGBColorSpace; ren.autoClear = false; ren.info.autoReset = false; const post = new Post(ren, Q), cam = new THREE.PerspectiveCamera(66, 1, 0.25, 1100); let W = 1, H = 1, scale = phone ? 0.85 : 1, slowN = 0, fastN = 0;
const snd = new Sound(), hud = new Hud(); snd.level = P.bgm;
function resize() { W = innerWidth; H = innerHeight; const dpr = Math.min(devicePixelRatio || 1, 2) * scale; ren.setPixelRatio(1); ren.setSize(Math.max(2, Math.round(W * dpr)), Math.max(2, Math.round(H * dpr)), false); const s = ren.domElement; post.size(s.width, s.height); cam.aspect = W / H; if (G.fx) { G.fx.size(s.height / 1.3); G.world.hm.uniforms.h.value = s.height / 1.3; } }
// 顔の絵（3Dのキャラを写して、小さな絵にしておく）
function portraits() {
  const S = 192, rt = new THREE.WebGLRenderTarget(S, S, { samples: 4 }), sc = new THREE.Scene(), c = new THREE.PerspectiveCamera(19, 1, 0.1, 20), buf = new Uint8Array(S * S * 4); sc.add(new THREE.HemisphereLight(0xd8dcff, 0x7a5f9a, 2.4)); const d = new THREE.DirectionalLight(0xfff0d8, 2.4); d.position.set(-2, 4, -4); sc.add(d); face.bank = [];
  for (let i = 0; i < 7; i++) { const r = new Rider(i), o = {}; sc.add(r.g); r.g.rotation.y = 0.38; for (const k of ['n', 'joy', 'cry', 'wow']) { for (let j = 0; j < 8; j++) r.pose(0.05, { v: 6, face: k }); r.sh.visible = false; c.position.set(0, 2.0, -4.6); c.lookAt(0, 1.9, 0); ren.setRenderTarget(rt); ren.setClearColor(0, 0); ren.clear(); ren.render(sc, c); ren.readRenderTargetPixels(rt, 0, 0, S, S, buf); const v = document.createElement('canvas'); v.width = v.height = S; const g = v.getContext('2d'), im = g.createImageData(S, S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const a = ((S - 1 - y) * S + x) * 4, b = (y * S + x) * 4, A = buf[a + 3] || 1; for (let q = 0; q < 3; q++) im.data[b + q] = 255 * Math.pow(Math.min(1, buf[a + q] / A), 1 / 2.2); im.data[b + 3] = buf[a + 3]; } g.putImageData(im, 0, 0); o[k] = v; } face.bank.push(o); sc.remove(r.g); }
  rt.dispose(); ren.setRenderTarget(null); ren.setClearColor(0, 1);
}
// ---------- いまの状態 ----------
const G = { mode: 'title', world: null, fx: null, race: null, riders: [], key: '', T0: 0, net: false, held: 0 }, I = { x: 0, jump: false, jumpHit: false, use: false, back: undefined }, tmp = V(), tmp2 = V();
const clock = () => (G.net && link.live ? link.clock() : performance.now());
function load(on, t, p, s) { $('load').classList.toggle('on', on); if (t) $('loadT').textContent = t; $('loadP').style.setProperty('--p', Math.round((p || 0) * 100) + '%'); if (s != null) $('loadS').textContent = s; }
const TIPS = ['曲がり角で「ジャンプ」を長おしすると、スライド！ 火花の色が変わったら、はなして加速。', '「ゴー！」の合図にぴったり合わせてジャンプを押すと、スタートダッシュ！', 'ジャンプ台で飛んだら、もう一度ジャンプ！ 空中の技で加速できます。', '前の人の真うしろを走り続けると、風よけで加速できます。', 'ちびりんごは10個まで。たくさん持つほど、少し速くなります。', 'アイテムは、上にはじくと前へ、下にはじくと うしろへ。'];
async function stage(key) {                          // コースを作る（同じコースなら使い回す）
  if (G.key === key && G.world) return; const t = pick(TIPS); load(true, 'コースを じゅんび中…', 0.05, t); await nap(40); if (G.world) { G.world.dispose(); G.world = null; G.fx = null; } G.riders = []; const T = new Track(key), w = new World(T, Q); await w.build(async (p) => { load(true, null, 0.05 + p * 0.85); await nap(0); }); G.track = T; G.world = w; G.fx = new Fx(w.scene, T, Q); G.fx.bang = () => snd.hit('bang', 0.7); G.key = key; resize(); try { await ren.compileAsync(w.scene, cam); } catch (e) { /* あとで作られる */ } load(false);
}
function setup(people, me, host, level, net) {       // 選手をならべる
  for (const r of G.riders) G.world.scene.remove(r.g);
  G.race = new Race({ track: G.track, people, me, host, level, net, on: event }); G.riders = G.race.bikes.map((b) => { const r = new Rider(b.char); r.g.matrixAutoUpdate = false; r.b = b; G.world.scene.add(r.g); return r; }); G.camS = null; G.fx.shows = []; G.done = 0; G.early = false; G.dash = 0; G.shownRes = false; G.cd = 9; I.x = 0; I.jump = I.jumpHit = I.use = false; G.orbit = 0; ren.compile(G.world.scene, cam);
}
// ---------- 題名のうしろで流れるデモ ----------
async function demo() { G.mode = 'title'; G.net = false; await stage(G.key || KEYS[0]); if (G.mode !== 'title') return; const l = [0, 1, 2, 3, 4, 5, 6].map((c) => ({ id: 'c' + c, char: c, name: '', cpu: true })).sort(() => Math.random() - 0.5); setup(l, '', true, 1, null); G.T0 = performance.now() + 300; snd.play('title'); hud.show(false); }

// ---------- レースの出来事 ----------
const nm = (b) => (b.cpu || !b.name ? LOOK[b.char].name : b.name);
function event(k, b, x, y) {
  const R = G.race; if (!R) return; const me = !!(b && b === R.mine), d = b && R.mine ? Math.abs(b.s - R.mine.s) : 999, vol = me ? 1 : clamp(1 - d / 45, 0, 1) * 0.35; if (G.fx) G.fx.on(k, b, x, y, me); if (G.mode !== 'race') return; const c = b ? b.char : 0, say = (l, p = 1) => { if (me && Math.random() < p) hud.say(c, pick(WORDS[l][c])); };
  switch (k) {
    case 'coin': if (me) snd.hit('coin', 1, b.coins); break; case 'box': snd.hit('box', vol); break; case 'item': if (me) { snd.hit('item'); hud.got(b.item); } break; case 'hop': snd.hit('hop', vol * 0.8); break; case 'jump': case 'trick': case 'boost': case 'wall': case 'bump': case 'fall': case 'rescue': snd.hit(k, k === 'bump' && !me ? 0 : vol); if (k === 'trick' && me) hud.mid(pick(['ナイス！', 'きまった！', 'くるりん！']), 600, true, '#b8f27a'); if (k === 'wall' && x > 5) buzz(30); break;
    case 'land': if (me && x) snd.hit('land'); break; case 'charge': if (me) { snd.hit('charge', 1, x); buzz(12); } break; case 'block': snd.hit('block', vol); if (me) hud.mid('ふせいだ！', 700, true, '#9fe8ff'); break; case 'pop': snd.hit('box', vol); break;
    case 'fired': if (!['dash', 'dash3'].includes(x)) snd.hit(x, x === 'taiko' ? 1 : x === 'hachi' && y && y[3] === R.me ? 0.9 : vol); if (['kin', 'dama', 'taiko', 'kumo'].includes(x) && (me || x === 'taiko' || d < 60)) { if (me || x === 'taiko') hud.cut(c, ITEMS[x].name + '！', pick(WORDS.big[c])); else if (x !== 'kumo') hud.feed(c, `${nm(b)}の ${ITEMS[x].name}`); } break;
    case 'hurt': { snd.hit(x === 'honey' ? 'honey' : x === 'kumo' ? 'kumo' : 'hurt', me ? 1 : vol); const by = R.by.get(y); if (me) { if (x !== 'kumo') { buzz([40, 30, 60]); say('hurt', 0.8); } if (by && by !== b && x !== 'taiko') hud.feed(by.char, `${nm(by)}の ${ITEMS[x] ? ITEMS[x].name : 'アイテム'}！`); } else if (by && by === R.mine && x !== 'taiko' && x !== 'kumo') { hud.feed(c, `${nm(b)}に めいちゅう！`); if (Math.random() < 0.6) hud.say(by.char, pick(WORDS.hit[by.char])); } } break;
    case 'fin': if (me) { snd.hit('fin'); snd.play('win'); G.done = performance.now(); hud.mid('ゴール！', 1800); G.fx.show(9); buzz([60, 40, 60, 40, 120]); } else if (R.mine && !R.mine.fin) hud.feed(c, `${nm(b)} ゴール！`); break;
    case 'auto': if (!me) hud.feed(c, x ? `${nm(b)}は おまかせ運転` : `${nm(b)}が もどった！`); break; case 'alone': note('部屋とのつながりが切れました。このまま走れます。'); break; case 'over': G.over = performance.now(); break;
  }
}
const buzz = (p) => { try { if (navigator.vibrate && P.bgm) navigator.vibrate(p); } catch (e) { /* ない機種 */ } };
hud.onRank = (o, r) => snd.hit(r < o ? 'up' : 'down'); hud.onRoll = (q) => snd.hit('roulette', 1, q);

// ---------- カメラ ----------
const CUT = [[0.97, 9, 5], [0.70, -6, 6], [0.02, 7, 4]];
function camera(dt, t) {
  const R = G.race, T = G.track, port = H > W; let fov = port ? 78 : 64, b = R.mine; cam.up.set(0, 1, 0);
  if (G.mode === 'title' || !b) {                    // デモ：先頭あたりを、いろいろな向きから
    b = R.order[1]; const q = Math.floor(Math.max(0, R.time) / 7) % 4, s = b.s, d = T.dir(s, {}); if (q !== G.dq) { G.dq = q; G.camS = null; } const o = [[-7, 1.5, 3.2], [8, -2.5, 1.6], [3, 5.5, 2.2], [-11, 0, 6]][q]; T.pos(s + o[0], o[1], o[2], tmp); T.pos(s + (q === 1 ? -3 : 2), 0, 1.5, tmp2); cam.up.set(...d.u); if (G.camS == null) { cam.position.copy(tmp); G.look = tmp2.clone(); G.camS = 1; } cam.position.lerp(tmp, 1 - Math.exp(-9 * dt)); G.look.lerp(tmp2, 1 - Math.exp(-9 * dt)); cam.lookAt(G.look); cam.s = s; if (R.order[0].fin || R.time > 95) { setup(R.bikes.map((x) => ({ id: x.id, char: x.char, name: '', cpu: true })), '', true, 1, null); G.T0 = performance.now(); } }
  else if (R.time < -3.7) {                          // コースの紹介
    const u = clamp((R.time + G.intro) / (G.intro - 3.7), 0, 0.999) * 3, i = u | 0, f = u - i, [a, x, h] = CUT[i], s = T.fin * a - 40 * (i === 0 ? 1 : 0) + f * 34; T.pos(s, x * (1 - f * 0.4), h + f * 2, cam.position); T.pos(s + (i === 0 ? 60 : 30), 0, 3, tmp2); cam.lookAt(tmp2); cam.s = s; G.camS = null; G.black = Math.min(1, f * 9, (1 - f) * 9); fov = port ? 80 : 60; }
  else {
    G.black = damp(G.black ?? 1, 1, 8, dt); const f = b.fin ? (performance.now() - G.done) / 1000 : 0, s = b.s, big = b.dama > 0 ? 1.6 : 1; if (G.camS == null) { G.cu = b.u; G.ca = 0; G.ch = 0; G.camS = 1; G.cv = 0; } G.cu = damp(G.cu, b.u, 7, dt); G.ca = damp(G.ca, b.a, 4, dt); G.ch = damp(G.ch, b.fall > 1.4 ? 0 : b.h, b.air ? 7 : 14, dt); G.cv = damp(G.cv, b.boost > 0 ? 1 : 0, 6, dt); G.back = damp(G.back || 0, I.look ? 1 : 0, 14, dt);
    let ds = -(port ? 6.6 : 5.6) * big - G.cv * 0.9, du = -G.ca * 2.2, h = (port ? 3.4 : 2.9) * big, ld = 7, lh = 1.35; if (G.back > 0.5) { ds = 6.5; ld = -7; } if (f > 0) { const q = smooth(0.2, 2, f), a = Math.PI * q * 0.86 + f * 0.05; ds = -Math.cos(a) * 5.6; du = Math.sin(a) * 4.2; h = lerp(2.9, 1.9, q); ld = lerp(7, 0, q); lh = lerp(1.35, 1.5, q); if (!port) du += 0; }
    T.pos(s + ds, clamp(G.cu + du, -T.limit(s) - (f ? 4 : 0.2), T.limit(s) + (f ? 4 : 0.2)), h + G.ch * 0.85, cam.position); T.pos(s + ld, G.cu * (f ? 1 : 0.86) + (f && !port ? -1.6 * smooth(0.5, 2, f) * -1 : 0), lh + G.ch * 0.8, tmp2); const d = T.dir(s + ds * 0.4, {}); cam.up.set(...d.u); const k = G.fx.shake; if (k > 0) { cam.position.x += (Math.random() - 0.5) * k * 0.6; cam.position.y += (Math.random() - 0.5) * k * 0.6; } if (f && port) tmp2.y -= 1.3 * smooth(0.5, 2, f); cam.lookAt(tmp2); cam.rotateZ(clamp(-b.st * 0.03 - b.drift * 0.03, -0.08, 0.08) * (f ? 0 : 1)); cam.s = s; fov = (port ? 76 : 62) + clamp(b.v, 0, 40) * 0.30 + G.cv * 9 - (f ? 14 * smooth(0, 1.5, f) : 0);
  }
  cam.fov = damp(cam.fov, fov, 6, dt); const ox = G.mode === 'title' && W > 900 && W > H ? 0.21 : 0; if (ox) cam.setViewOffset(W, H, W * ox, 0, W, H); else if (cam.view) cam.clearViewOffset(); cam.updateProjectionMatrix();
}
// ---------- 毎コマ ----------
let last = performance.now(), fps = 60;
function frame(ms) {
  requestAnimationFrame(frame); const now = performance.now(), raw = (now - last) / 1000, dt = Math.min(raw, 0.05); last = now; if (!G.world || !G.race || G.held) { return; } fps += (1 / Math.max(raw, 0.001) - fps) * 0.05; const R = G.race, t = (clock() - G.T0) / 1000; U.uTime.value += dt;
  if (!G.pause) { input(); if (G.mode === 'race') countdown(t); R.tick(t, I); }
  const T = G.track; for (const r of G.riders) { const b = r.b, d = T.dir(b.s, {}), rp = T.ramp(b.s), h = b.h + (b.air ? 0 : T.bump(b.s)); T.pos(b.s, b.u, h, tmp); r.g.matrix.makeBasis(tmp2.set(...d.n), V(...d.u), V(-d.t[0], -d.t[1], -d.t[2])).multiply(new THREE.Matrix4().makeRotationY(-b.a * 0.8)).setPosition(tmp); r.g.matrixWorldNeedsUpdate = true; r.g.visible = Math.abs(b.s - (cam.s || 0)) < 190 && (b === R.mine || G.mode !== 'race' || tmp.distanceTo(cam.position) > (R.mine && R.mine.fin ? 4.4 : 4)); if (r.g.visible && !G.pause) r.pose(dt, { v: b.v, st: b.st, drift: b.drift, air: b.air, vy: b.vh, h: Math.max(0, b.h - rp), spin: b.spin, spinDir: b.spinDir, trick: b.trick, boost: b.boost, honey: b.honey, kumo: b.kumo, kin: b.kin, dama: b.dama, awa: b.awa, fall: b.fall, cheer: b.fin && b.rank < 4 && !b.dama, face: b.fin ? (b.rank < 4 ? 'joy' : b.rank === R.bikes.length ? 'cry' : 'n') : null }); }
  camera(dt, t); G.world.update(U.uTime.value, cam, R); G.fx.update(G.pause ? 0 : dt, U.uTime.value, R, cam); const m = R.mine; if (G.mode === 'race') { cam.updateMatrixWorld(); hud.update(cam, tmp, W, H); snd.wind(m && !G.pause && !m.fin ? m.v : 0); finishing(); }
  const o = post.out.uniforms; o.sp.value = damp(o.sp.value, m && G.mode === 'race' ? clamp((m.v - 24) / 14, 0, 1) + (m.boost > 0 ? 0.7 : 0) : 0, 6, dt); o.fade.value = G.mode === 'race' ? G.black ?? 1 : 1; ren.info.reset(); post.render(G.world.scene, cam);
  // 重い時は、描く細かさを下げる
  if (document.visibilityState === 'visible' && raw < 0.2) { if (fps < 44) { if (++slowN > 70 && scale > 0.5) { scale = Math.max(0.5, scale - 0.12); slowN = 0; fps = 55; resize(); } } else slowN = Math.max(0, slowN - 1); }
}
function countdown(t) { if (t < -3.7) return; if ($('capt').textContent) { $('capt').textContent = ''; const m = G.race.mine; hud.say(m.char, pick(WORDS.start[m.char])); } const n = Math.ceil(-t); if (n !== G.cd) { if (n > 0 && n < 4) { hud.mid(String(n), 800, false, ['', '#ff7ab8', '#ffd23c', '#c8ff7a'][n]); snd.hit('count'); } if (n <= 0 && G.cd === 1) { hud.mid('ゴー！', 900, false, '#b8f27a'); snd.hit('go'); snd.play(THEME[G.key].song); } G.cd = n; } const m = G.race.mine; if (t > 0 && G.dash === 1) { G.dash = 2; m.kick(1.3, 0.32); event('boost', m, 0); hud.mid('スタートダッシュ！', 800, true, '#ffe27a'); } if (m && !m.fin && snd.song === THEME[G.key].song && m.s > G.track.fin * 0.8) { if (snd.rate === 1) { snd.rate = 1.13; hud.mid('のこり すこし！', 1000, true, '#ff9db4'); } } }
function finishing() { const R = G.race; if (R.mine && R.mine.fin && !G.shownRes && R.over && performance.now() - G.done > 2600) { G.shownRes = true; result(); } else if (R.mine && R.mine.fin && !R.over && performance.now() - G.done > 3000) $('capt').innerHTML = '<small>みんなの ゴールを まっています…</small>'; }

// ---------- 操作 ----------
const keys = new Set(), touch = { st: null, sx: 0, x: 0, jp: null, it: null, iy: 0 };
function press(on) { if (on && !I.jump) { I.jump = true; $('bJump').classList.add('on'); const R = G.race, t = R ? R.time : 9; if (G.mode === 'race' && R.mine && t < 0.32) { if (t > -0.3 && !G.dash && !G.early) { G.dash = 1; return; } if (t > -1.2 && t <= -0.3 && !G.early && !G.dash) { G.early = true; R.mine.stall = 0.7 - t; hud.mid('はやすぎ！', 700, true, '#ff9db4'); return; } if (t < 0) return; } I.jumpHit = true; } else if (!on) { I.jump = false; $('bJump').classList.remove('on'); } }
function useItem(back) { I.use = true; I.back = back; $('bItem').classList.add('on'); setTimeout(() => $('bItem').classList.remove('on'), 120); }
function input() { const k = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0) - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0); let x = k || touch.x; const p = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g) : null; if (p) { if (Math.abs(p.axes[0]) > 0.15) x = p.axes[0]; const j = p.buttons[0]?.pressed, u = p.buttons[2]?.pressed || p.buttons[1]?.pressed; if (j !== G.pj) { G.pj = j; press(!!j); } if (u && !G.pu) useItem(p.axes[1] > 0.5 ? true : p.axes[1] < -0.5 ? false : undefined); G.pu = u; } I.x = x; }
addEventListener('keydown', (e) => { if (G.mode !== 'race' || e.target.tagName === 'INPUT') return; if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); if (e.repeat) return; hud.el.classList.add('key'); keys.add(e.code); if (e.code === 'Space') press(true); if (['KeyX', 'Enter', 'ShiftLeft', 'ShiftRight', 'KeyE'].includes(e.code)) { if (!$('res').classList.contains('on')) useItem(keys.has('ArrowDown') || keys.has('KeyS') ? true : keys.has('ArrowUp') || keys.has('KeyW') ? false : undefined); } if (e.code === 'KeyC') I.look = true; if (e.code === 'Escape') menu(); });
addEventListener('keyup', (e) => { keys.delete(e.code); if (e.code === 'Space') press(false); if (e.code === 'KeyC') I.look = false; }); addEventListener('blur', () => { keys.clear(); press(false); });
const stick = (dx) => { $('stick').querySelector('i').style.transform = `translateX(${dx}px)`; };
function tdown(e) { if (G.mode !== 'race' || e.target.closest('button,.pop.on')) return; e.preventDefault(); snd.start(); if (e.pointerType !== 'mouse') hud.el.classList.remove('key'); const x = e.clientX, r = $('bItem').getBoundingClientRect(), S = $('stick'); if (x < W * 0.5) { touch.st = e.pointerId; touch.sx = x; const w = S.offsetWidth; S.style.left = clamp(x - w / 2, 4, W * 0.5 - w * 0.6) + 'px'; S.style.bottom = clamp(H - e.clientY - S.offsetHeight / 2, 10, H * 0.5) + 'px'; } else if (Math.hypot(x - r.left - r.width / 2, e.clientY - r.top - r.height / 2) < r.width * 0.72) { touch.it = e.pointerId; touch.iy = e.clientY; } else { touch.jp = e.pointerId; press(true); } }
function tmove(e) { if (e.pointerId === touch.st) { const k = clamp(Math.min(W, H) * 0.13, 38, 74); let d = e.clientX - touch.sx; if (Math.abs(d) > k) { touch.sx = e.clientX - Math.sign(d) * k; d = Math.sign(d) * k; } const v = d / k; touch.x = Math.sign(v) * Math.max(0, Math.abs(v) - 0.07) / 0.93; stick(d * 0.6); } }
function tup(e) { if (e.pointerId === touch.st) { touch.st = null; touch.x = 0; stick(0); const S = $('stick'); S.style.left = S.style.bottom = ''; } if (e.pointerId === touch.jp) { touch.jp = null; press(false); } if (e.pointerId === touch.it) { touch.it = null; const d = e.clientY - touch.iy; useItem(d > 26 ? true : d < -26 ? false : undefined); } }
addEventListener('pointerdown', tdown, { passive: false }); addEventListener('pointermove', tmove); addEventListener('pointerup', tup); addEventListener('pointercancel', tup); addEventListener('contextmenu', (e) => e.preventDefault());

// ---------- 部屋 ----------
const L = { seats: [], course: P.course, level: P.level, gp: 0, pts: {}, solo: true, racing: false, no: 0 };   // gp＝3レースの何本目か（0＝ふつう）
const link = new Link(API, 'aoringo', { msg: recv, join: (id) => { if (!link.host) return; const p = link.peers.get(id), h = (p && p.hello) || {}; seat(id, String(h.name || 'ななし').slice(0, 8), h.char | 0); snd.hit('join'); share(); if (L.racing && G.race && !G.race.over && G.race.by.has(id)) return; }, leave: (id) => { L.seats = L.seats.filter((s) => s.id !== id); if (G.race) G.race.left(id); share(); }, state: netState });
const mineId = () => (L.solo ? '0' : link.id);
function seat(id, name, char) { let s = L.seats.find((q) => q.id === id); if (!s) { if (L.seats.length >= 7) return; s = { id, name, char: -1 }; L.seats.push(s); } s.name = name; const free = (c) => !L.seats.some((q) => q !== s && q.char === c); if (free(char)) s.char = char; else if (s.char < 0) s.char = NARABI.find(free); }
function share() { if (!link.host) return; link.send(['L', { seats: L.seats, course: L.course, level: L.level, gp: L.gp, pts: L.pts, racing: L.racing, no: L.no, ver: VER }]); if (G.mode === 'lobby') lobby(); }
function netState(s) {
  const n = $('net'), t = (x) => { n.textContent = x; n.classList.toggle('on', !!x); }; if (s === 'up') t(''); else if (s === 'slow') { const p = link.host ? null : link.peers.get('0'); if (p) t('ゆっくり通信で つないでいます'); } else if (s === 'down') { if (!link.host) t('つなぎ直しています…'); } else if (s === 'lost' && G.mode === 'lobby') { leave('部屋とのつながりが切れました。'); } else if (s === 'gone' && G.mode !== 'race') leave('部屋が見つからなくなりました。'); else if (s === 'full') leave('この部屋は、満員です（7人まで）。');
}
function recv(from, m) {
  const k = m[0]; if (k === 'L' && !link.host) { Object.assign(L, m[1]); L.solo = false; if (L.ver !== VER && !G.verN) { G.verN = 1; note('ゲームが新しくなっています。全員、画面を開きなおしてください。'); } if (G.mode === 'join' || G.mode === 'lobby') lobby(); else if (G.mode === 'race' && G.shownRes) result(true); return; } if (k === 'ME' && link.host) { seat(from, String(m[1] || 'ななし').slice(0, 8), m[2] | 0); share(); return; }
  if (k === 'GO' && !link.host) { begin(m[1]); return; } if (k === 'RD' && link.host) { G.ready && G.ready.add(from); return; } if (k === 'T0' && !link.host) { if (G.n === m[2]) { G.T0 = m[1]; G.go = true; } return; } if (k === 'BACK' && !link.host) { toLobby(); return; } if (G.race && G.net && G.mode === 'race') G.race.recv(from, m);
}
function leave(t) { link.close(); $('res').classList.remove('on'); $('net').classList.remove('on'); G.net = false; L.solo = true; $('msg').textContent = t || ''; screen('title'); demo(); }
// レースをはじめる（親）
async function start() {
  if (G.busy) return; const S = L.seats, used = new Set(S.map((s) => s.char)), l = [...S.map((s) => ({ id: s.id, char: s.char, name: s.name, cpu: false })), ...NARABI.filter((c) => !used.has(c)).map((c) => ({ id: 'c' + c, char: c, name: LOOK[c].name, cpu: true }))]; for (let i = l.length - 1; i > 0; i--) { const j = (Math.random() * (i + 1)) | 0; [l[i], l[j]] = [l[j], l[i]]; }
  if (L.course === 3) { L.gp = (L.gp % 3) + 1; if (L.gp === 1) L.pts = {}; } else { L.gp = 0; } const o = { people: l, key: KEYS[L.gp ? L.gp - 1 : L.course], level: L.level, gp: L.gp, n: ++L.no, pts: L.pts }; L.racing = true; if (!L.solo) { share(); link.send(['GO', o]); } P.course = L.course; P.level = L.level; save(); G.ready = new Set(); await begin(o);
}
async function begin(o) {
  G.busy = true; G.n = o.n; G.go = false; L.gp = o.gp; G.pts = { ...o.pts }; if (window.AORINGO) window.AORINGO.close(); screen(''); $('res').classList.remove('on'); $('menu').classList.remove('on'); G.mode = 'load'; G.net = !L.solo; awake(); G.held = 1; await stage(o.key); if (G.n !== o.n) { G.held = 0; return; } const me = mineId(); setup(o.people, me, L.solo || link.host, o.level, L.solo ? null : link); link.busy = true; G.race.slow = !link.host && link.slowTo('0'); for (const b of G.race.bikes) b.slow = link.host && link.slowTo(b.id); if (!G.race.mine) { G.held = 0; G.busy = false; toLobby(); return; }
  G.intro = 9; if (L.solo) G.T0 = performance.now() + G.intro * 1000; else if (link.host) { const t = performance.now(); load(true, 'みんなの じゅんびを まっています…', 0.95); while (performance.now() - t < 14000 && L.seats.some((s) => s.id !== '0' && !G.ready.has(s.id))) await nap(80); G.T0 = link.clock() + G.intro * 1000 + 400; link.send(['T0', G.T0, o.n]); } else { link.send(['RD']); load(true, 'みんなの じゅんびを まっています…', 0.95); const t = performance.now(); while (!G.go && performance.now() - t < 26000) { await nap(50); if (G.n !== o.n || !link.live) { load(false); G.held = 0; G.busy = false; return; } } if (!G.go) { load(false); G.held = 0; G.busy = false; leave('スタートの合図が届きませんでした。'); return; } }
  load(false); G.held = 0; G.busy = false; G.mode = 'race'; G.pause = 0; G.black = 0; last = performance.now(); hud.start(G.race); hud.show(true); hud.el.classList.remove('end'); hud.el.classList.toggle('key', !matchMedia('(any-pointer:coarse)').matches); const c = COURSES.find((q) => q.key === o.key), e = $('capt'); e.textContent = ''; e.append(el('small', '', o.gp ? `第${o.gp}レース` : 'コース'), c.name, el('small', '', c.sub)); snd.play('win'); snd.rate = 1;
}
function skip() { if (G.mode === 'race' && L.solo && G.race.time < -4.2) { G.T0 = performance.now() + 3700; G.race.time = -99; } }
addEventListener('pointerdown', skip); addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') skip(); });
// 点数と結果
function result(again) {
  const R = G.race, over = R.over; if (!over) return; if (!again && !R.counted) { R.counted = true; const p = { ...G.pts }; over.forEach(([id], i) => { const k = 'p' + R.by.get(id).char; p[k] = (p[k] || 0) + POINT[i]; }); L.pts = p; if (L.solo || link.host) { L.racing = false; if (!L.solo) share(); } }
  $('capt').textContent = ''; hud.el.classList.add('end'); const box = $('resBox'); box.innerHTML = ''; const end = L.gp === 3, m = R.mine, rk = over.findIndex((a) => a[0] === R.me) + 1, best = P.best[G.key]; let rec = false; if (!again && m.fin && (!best || m.fin < best)) { P.best[G.key] = m.fin; save(); G.rec = !!best; } rec = G.rec && !again; if (!again && m.fin && !R.away) record(P.name, m.char, G.key, m.fin);
  const tot = [...R.bikes].sort((a, b) => (L.pts['p' + b.char] || 0) - (L.pts['p' + a.char] || 0)), champ = end ? tot[0] : R.by.get(over[0][0]), w = el('div', 'who'), q = el('div'); w.style.setProperty('--c', LOOK[champ.char].skin[1]); w.style.setProperty('--d', LOOK[champ.char].deep); q.append(el('b', '', (end ? '総合優勝　' : '1位　') + nm(champ)), G.word && again ? G.word : (G.word = end ? WORDS.champ[champ.char] : pick(WORDS.win[champ.char]))); w.append(face(champ.char, 'joy', 156), q);
  box.append(el('h2', window.AORINGO ? 'k' : '', L.gp ? (end ? '3レースの けっか' : `第${L.gp}レース けっか`) : 'けっか'), w); if (window.AORINGO) { const b = el('button', 'sub rk', 'ランキング'); b.onclick = () => { snd.hit('tap'); showRank(); }; box.append(b); }
  const show = end ? tot.map((b) => [b.id]) : over; show.forEach(([id, t, real], i) => { const b = R.by.get(id), r = el('div', 'r' + (id === R.me ? ' me' : '')); r.style.animationDelay = (again ? 0 : i * 0.09) + 's'; const n = el('div', 'w', nm(b)); if (!b.cpu && nm(b) !== LOOK[b.char].name) n.append(el('i', '', LOOK[b.char].name)); const pt = L.pts['p' + b.char] || 0; r.append(el('div', 'n', String(i + 1)), face(b.char, i < 3 ? 'joy' : i === 6 ? 'cry' : 'n', 84), n); if (!end) r.append(el('div', 't', real ? fmt(t) : '—')); const oi = over.findIndex((a) => a[0] === id); r.append(el('div', 'p', L.gp || !L.solo ? `${pt}点` : `+${POINT[oi]}`)); box.append(r); });
  if (!again) { hud.say(m.char, end && champ === m ? WORDS.champ[m.char] : rk === 1 ? pick(WORDS.win[m.char]) : rk === 7 ? WORDS.last[m.char] : WORDS.mid[m.char]); if (rk < 4) G.fx.show(12); if (end) { G.fx.show(16); G.fx.confetti(G.fx.at(m, 0, 1), 200); } }
  if (rec) box.append(el('p', '', `このコースの 新記録！ ${fmt(m.fin)}`)); if (m.fin && !P.name && window.AORINGO) { const n = el('p', '', 'なまえを入れて走ると、タイムが ランキングに のります。'); n.style.fontSize = '12.5px'; box.append(n); } const row = el('div', 'row'); row.style.marginTop = '10px'; const mk = (c, t, f) => { const b = el('button', c, t); b.onclick = () => { snd.hit('tap'); f(); }; row.append(b); return b; };
  if (L.solo || link.host) { if (L.gp && !end) mk('main', 'つぎのレースへ', start); else { mk('sub', L.solo ? 'コースをえらぶ' : 'みんなで控え室へ', () => { if (!L.solo) link.send(['BACK']); toLobby(); }); mk('main', 'もう一回！', start); } } else { row.append(el('p', '', '部屋の親が、つぎを えらんでいます…')); mk('sub', '部屋を出る', () => leave()); } box.append(row); $('res').classList.add('on');
}
function toLobby() { if (window.AORINGO) window.AORINGO.close(); $('res').classList.remove('on'); $('menu').classList.remove('on'); hud.show(false); G.pause = 0; L.gp = 0; if (link.host) { L.racing = false; link.busy = false; } else link.busy = false; snd.wind(0); snd.play('title'); G.net = false; if (!L.solo && !link.host) link.again(); G.mode = 'lobby'; lobby(); if (link.host) share(); setup([0, 1, 2, 3, 4, 5, 6].map((c) => ({ id: 'c' + c, char: c, name: '', cpu: true })), '', true, 1, null); G.T0 = performance.now(); }

// ---------- 画面 ----------
function screen(k) { for (const s of ['title', 'join', 'lobby']) $(s).classList.toggle('on', s === k); if (k) { G.mode = k; hud.show(false); snd.wind(0); } }
let nt; function note(t) { const e = $('toast'); e.textContent = t; e.classList.add('on'); clearTimeout(nt); nt = setTimeout(() => e.classList.remove('on'), 2600); }
const perk = (e, c) => { e.innerHTML = ''; e.append(el('b', '', PERK[c].tag), PERK[c].text); };
const half = (n) => (n.length > 4 ? Math.ceil(n.length / 2) : 4);   // 5文字以上の名前は、半分で2段にする
const CUTN = { 0: 3, 1: 3, 5: 3, 6: 4 }, nameTag = (i) => { const s = el('span', LOOK[i].name.length > 5 ? 'long' : ''), n = LOOK[i].name, k = CUTN[i]; s.append(el('b', '', k ? n.slice(0, k) : n)); if (k) s.append(el('b', '', n.slice(k))); return s; };   // せまい画面では名前を2段にする
function title() { $('name').value = P.name; const C = $('chars'); if (!C.children.length) NARABI.forEach((i) => { const b = el('button', 'ch'); b.dataset.i = i; b.append(face(i, 'n', 124), nameTag(i)); b.onclick = () => { P.char = i; save(); snd.start(); snd.hit('tap'); title(); }; C.append(b); }); for (const b of C.children) { const i = +b.dataset.i, on = i === P.char; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.querySelector('canvas').replaceWith(face(i, on ? 'joy' : 'n', 124)); } perk($('perk'), P.char); $('bBgm').textContent = '音：' + ['なし', '小さめ', 'ふつう'][P.bgm]; }
function named() { P.name = $('name').value.trim().slice(0, 8); save(); if (P.name) return true; $('name').classList.add('need'); $('msg').textContent = 'なまえを入れてください。'; $('name').focus(); return false; }
$('name').addEventListener('input', () => { $('name').classList.remove('need'); $('msg').textContent = ''; }); $('name').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); }); $('name').addEventListener('change', () => { P.name = $('name').value.trim().slice(0, 8); save(); });
const thumbs = {}; function thumb(i) { if (thumbs[i]) return thumbs[i]; const c = document.createElement('canvas'); c.width = 240; c.height = 135; const g = c.getContext('2d'), k = i === 3 ? [0, 1, 2] : [i]; k.forEach((n, j) => { const t = THEME[KEYS[n]], w = 240 / k.length, x = j * w, q = g.createLinearGradient(0, 0, 0, 135); q.addColorStop(0, t.top); q.addColorStop(0.6, t.mid); q.addColorStop(1, t.low); g.fillStyle = q; g.fillRect(x, 0, w, 135); const T = new Track(KEYS[n]), X = [], Y = []; for (let a = 0; a < T.n; a += 6) { X.push(T.x[a]); Y.push(T.z[a]); } const a = Math.min(...X), b = Math.max(...X), e = Math.min(...Y), f = Math.max(...Y), z = Math.min((w - 34) / (b - a), 100 / (f - e)); for (const [lw, cl] of [[11, 'rgba(10,8,40,.6)'], [6, t.rim], [2, '#fff']]) { g.strokeStyle = cl; g.lineWidth = k.length > 1 ? lw * 0.6 : lw; g.lineJoin = 'round'; g.beginPath(); X.forEach((v, m) => g.lineTo(x + w / 2 + (v - (a + b) / 2) * z, 67 + (Y[m] - (e + f) / 2) * z)); g.stroke(); } }); return (thumbs[i] = c); }
function lobby() {
  screen('lobby'); const host = L.solo || link.host, me = L.seats.find((s) => s.id === mineId()); $('lTitle').textContent = L.solo ? 'ひとりで走る' : '部屋の番号'; $('lCode').textContent = L.solo ? '' : link.room; $('lShare').parentNode.style.display = L.solo ? 'none' : ''; const S = $('lSeats'); S.innerHTML = '';
  for (const c of NARABI) { const s = L.seats.find((q) => q.char === c), d = el(s && s !== me ? 'div' : 'button', 'st' + (!s ? ' cpu' : s === me ? ' me' : '')); const pt = L.pts['p' + c]; const nq = s && s.name === LOOK[c].name ? nameTag(c) : el('span', '', s ? s.name.slice(0, half(s.name)) : 'CPU'); if (s && s.name !== LOOK[c].name && s.name.length > 4) nq.append(el('br'), s.name.slice(half(s.name))); if (s && s.name.length > 6) nq.style.fontSize = '.8em'; d.append(face(c, s ? 'joy' : 'n', 110), nq, el('i', '', pt && !L.solo ? pt + '点' : s === me ? 'あなた' : s ? 'なかま' : 'あき')); if (!s) d.onclick = () => { P.char = c; save(); snd.hit('tap'); if (host) { me.char = c; share(); lobby(); } else link.send(['ME', P.name, c]); }; S.append(d); } if (me) perk($('lPerk'), me.char);
  const C = $('lCourse'); C.innerHTML = ''; [...COURSES, { name: '3レース勝負', stars: 0 }].forEach((c, i) => { const b = el('button', i === L.course ? 'on' : ''), t = document.createElement('canvas'), q = thumb(i); t.width = q.width; t.height = q.height; t.getContext('2d').drawImage(q, 0, 0); b.append(t, c.name, el('em', '', i === 3 ? '合計点で優勝' : P.best[c.key] ? '自己ベスト ' + fmt(P.best[c.key]) : '★'.repeat(c.stars) + '☆'.repeat(3 - c.stars))); b.disabled = !host; if (i === L.course) b.disabled = false; b.onclick = () => { if (!host) return; L.course = i; snd.hit('tap'); share(); lobby(); }; C.append(b); });
  const V2 = $('lLevel'); V2.innerHTML = ''; V2.append(el('span', '', 'CPUの強さ')); LEVEL.forEach((l, i) => { const b = el('button', 'sub' + (i === L.level ? ' on' : ''), l.name); b.disabled = !host && i !== L.level; b.onclick = () => { if (!host) return; L.level = i; snd.hit('tap'); share(); lobby(); }; V2.append(b); }); $('lStart').style.display = host ? '' : 'none'; $('lOut').textContent = L.solo ? 'もどる' : '部屋を出る'; $('lNote').textContent = L.solo ? '' : host ? (L.seats.length < 2 ? 'ほかの人がはいると、上に名前が出ます。' : `${L.seats.length}人そろっています。全員はいったら スタート！`) : L.racing ? 'いまレース中です。終わるまで、少しまってください。' : '部屋の親が スタートするのを、まっています。';
}
$('bSolo').onclick = () => { snd.start(); snd.hit('tap'); P.name = $('name').value.trim().slice(0, 8); save(); link.close(); Object.assign(L, { solo: true, seats: [{ id: '0', name: P.name || LOOK[P.char].name, char: P.char }], course: P.course, level: P.level, gp: 0, pts: {}, racing: false }); lobby(); };
$('bNew').onclick = async () => { snd.start(); snd.hit('tap'); if (!named()) return; if (!API) { $('msg').textContent = '対戦の部屋は、まだ準備中です。「ひとりで走る」で遊べます。'; return; } const b = $('bNew'); b.disabled = true; $('msg').textContent = '部屋をつくっています…'; try { await link.create(); Object.assign(L, { solo: false, seats: [], course: P.course, level: P.level, gp: 0, pts: {}, racing: false }); seat('0', P.name, P.char); $('msg').textContent = ''; lobby(); } catch (e) { $('msg').textContent = '部屋をつくれませんでした。電波のよい所で、もう一度おしてください。'; } b.disabled = false; };
$('bJoin').onclick = () => { snd.start(); snd.hit('tap'); if (!named()) return; if (!API) { $('msg').textContent = '対戦の部屋は、まだ準備中です。「ひとりで走る」で遊べます。'; return; } $('jmsg').textContent = ''; screen('join'); $('code').focus(); }; $('jBack').onclick = () => { snd.hit('tap'); link.close(); G.mode = 'title'; screen('title'); };
async function enter(code) { const b = $('jGo'); if (b.disabled) return; if (!/^[1-9]\d{3}$/.test(code)) { $('jmsg').textContent = '4けたの番号を入れてください。'; return; } b.disabled = true; $('jmsg').textContent = 'つないでいます…'; try { await link.join(code, { name: P.name, char: P.char }); L.solo = false; L.seats = []; $('jmsg').textContent = '部屋にはいりました。'; } catch (e) { if (e.message !== 'stop') $('jmsg').textContent = e.message === 'nohost' ? '部屋をつくった人と、つながりませんでした。番号と、相手の画面が開いているかを確かめてください。' : 'その番号の部屋が見つかりません。'; } b.disabled = false; }
$('jGo').onclick = () => { snd.start(); snd.hit('tap'); enter($('code').value.trim()); }; $('code').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('jGo').click(); });
$('lOut').onclick = () => { snd.hit('tap'); if (L.solo) { screen('title'); } else leave(); }; $('lStart').onclick = () => { snd.start(); snd.hit('tap'); start(); };
$('lShare').onclick = async () => { snd.hit('tap'); const url = location.origin + location.pathname + '#r=' + link.room, text = `ダウンヒルナイトで対戦しよう！ 部屋の番号は ${link.room}`; try { if (navigator.share) { await navigator.share({ text, url }); return; } } catch (e) { if (e.name === 'AbortError') return; } try { await navigator.clipboard.writeText(text + '\n' + url); note('さそいの文をコピーしました。'); } catch (e) { note('部屋の番号 ' + link.room + ' を伝えてください。'); } };
const bgm = () => { P.bgm = (P.bgm + 2) % 3; snd.level = P.bgm; save(); snd.start(); }; $('bBgm').onclick = () => { bgm(); title(); snd.hit('tap'); };
$('bFull').onclick = async () => { snd.hit('tap'); try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch (e) { note('この機種では、ホーム画面に追加すると全画面になります。'); } }; if (!document.documentElement.requestFullscreen) $('bFull').style.display = 'none';
$('bHow').onclick = () => { snd.start(); snd.hit('tap'); const b = $('helpBox'); b.innerHTML = '<h2>あそびかた</h2><h3>そうさ</h3><p>自転車は、かってに走ります。画面の左がわで指を左右に動かして、ハンドル。右下の「ジャンプ」で とびます。</p><h3>スライド</h3><p>曲がりながら「ジャンプ」を長おし。火花が 緑→金→桃 と変わるほど、はなした時の加速が大きくなります。</p><h3>かそく</h3><p>光る板・空中でもう一度ジャンプ・前の人の真うしろ・「ゴー！」ぴったりのジャンプ。</p><h3>アイテム</h3><p style="margin-bottom:6px">星のシャボン玉をとると、1つもらえます。「つかう」を上にはじくと前へ、下にはじくと うしろへ。</p>'; const g = el('div', 'items'); for (const k of KINDS) { const d = el('div'), c = document.createElement('canvas'), t = el('span'); c.width = c.height = 90; put(c, k); t.append(el('b', '', ITEMS[k].name), ITEMS[k].text); d.append(c, t); g.append(d); } b.append(g); b.insertAdjacentHTML('beforeend', '<h3>キーボード</h3><p>← → ハンドル、スペース ジャンプ、X アイテム（↓といっしょで うしろへ）</p>'); const c = el('button', 'main', 'とじる'); c.style.marginTop = '12px'; c.onclick = () => { snd.hit('tap'); $('help').classList.remove('on'); }; b.append(c); $('help').classList.add('on'); b.scrollTop = 0; };
function menu() { if (G.mode !== 'race' || $('res').classList.contains('on')) return; const m = $('menu'); if (m.classList.contains('on')) { m.classList.remove('on'); resume(); return; } if (L.solo) { G.pause = performance.now(); snd.low = 0.4; } const b = $('menuBox'); b.innerHTML = ''; b.append(el('h2', '', L.solo ? 'ひとやすみ' : 'メニュー')); const g = el('div', 'menu'), mk = (t, f) => { const q = el('button', 'sub', t); q.onclick = () => { snd.hit('tap'); f(q); }; g.append(q); }; mk('つづける', menu); mk('音：' + ['なし', '小さめ', 'ふつう'][P.bgm], (q) => { bgm(); q.textContent = '音：' + ['なし', '小さめ', 'ふつう'][P.bgm]; }); if (L.solo) { mk('はじめから', () => { m.classList.remove('on'); resume(); L.gp = Math.max(0, L.gp - 1); start(); }); mk('コースをえらぶ', () => { resume(); toLobby(); }); } else mk(link.host ? '部屋をとじる' : '部屋を出る', () => { m.classList.remove('on'); leave(); }); b.append(g); m.classList.add('on'); }
function resume() { snd.low = 1; if (G.pause) { G.T0 += performance.now() - G.pause; G.pause = 0; } } $('bPause').onclick = menu;
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (G.mode === 'race' && L.solo && !G.pause && !G.race.mine.fin) menu(); } else { snd.start(); awake(); last = performance.now(); } }); let lock = null; async function awake() { try { if (navigator.wakeLock && !lock && G.mode !== 'title') { lock = await navigator.wakeLock.request('screen'); lock.addEventListener('release', () => { lock = null; }); } } catch (e) { lock = null; } }
addEventListener('pointerup', () => snd.start(), { capture: true }); addEventListener('resize', resize);
// ---------- 家族の順位表（コースごとの最速タイム。名前ごと） ----------
// 記録は先にスマホの中に控えてから送る。送れなければ、送れるまで自動で送り直す。順位表の画面は、あおりんご共通の ranking.js
// 時間はミリ秒。40秒より短い（いちばん短いコースを最高速で走り通しても約1分かかる）・20分より長い記録と、名前を入れていない時の記録は送らない（保存係も同じ範囲で受ける）
const RANK = 'aobike_rank_v1', UNSENT = 'aobike_unsent_v1', T_MIN = 40000, T_MAX = 1200000;
const listOf = (k) => { try { const a = JSON.parse(localStorage.getItem(k)); return Array.isArray(a) ? a.filter((r) => r && typeof r.name === 'string' && r.by && typeof r.by === 'object') : []; } catch (e) { return []; } }, keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* 保存できない設定 */ } };
let rankBusy = false, rankAgain = false;
function record(name, char, course, sec) {
  const time = Math.round(sec * 1000); if (!name || !KEYS.includes(course) || !(time >= T_MIN && time <= T_MAX)) return;
  const a = listOf(RANK), cur = a.find((r) => r.name === name), old = cur ? Number(cur.by[course]) || 0 : 0; if (old && old <= time) return;   // この名前の、このスマホでの最速より遅い時は送らない
  if (cur) { cur.by[course] = time; cur.char = char; } else a.push({ name, char, by: { [course]: time } }); keep(RANK, a.slice(-30));
  keep(UNSENT, [...listOf(UNSENT).filter((r) => !(r.name === name && r.course === course)), { name, char, course, time, by: { [course]: time } }].slice(-30)); sendScores();
}
async function sendScores() {
  if (!API) return; if (rankBusy) { rankAgain = true; return; } rankBusy = true;
  try {
    for (const r of listOf(UNSENT)) {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 20000); let j;
      try { j = await (await fetch(API, { method: 'POST', body: JSON.stringify({ op: 'score', name: r.name, char: r.char, course: r.course, time: r.time, v: VER }), signal: c.signal })).json(); } finally { clearTimeout(t); }
      if (!j || !(Array.isArray(j.scores) || j.why === 'score')) throw new Error('bad answer');   // 受け付けられない記録は、送り直しても同じなので控えから外す
      keep(UNSENT, listOf(UNSENT).filter((x) => !(x.name === r.name && x.course === r.course && x.time >= r.time)));
    }
  } catch (e) { /* 送れなかった記録は控えに残り、次の機会に送り直す */ }
  rankBusy = false; if (rankAgain) { rankAgain = false; sendScores(); }
}
function showRank() { if (!window.AORINGO) return; sendScores(); window.AORINGO.open('bike', $('name').value.trim().slice(0, 8) || P.name, { tab: G.mode === 'title' ? KEYS[P.course] || KEYS[0] : G.key }); }
const racing = () => G.mode === 'race' && !$('res').classList.contains('on');   // 走っている最中は、送り直しで通信をふやさない
setInterval(() => { if (!document.hidden && !racing() && listOf(UNSENT).length) sendScores(); }, 20000); document.addEventListener('visibilitychange', () => { if (!document.hidden && !racing()) sendScores(); }); sendScores();
$('bRank').onclick = () => { snd.start(); snd.hit('tap'); showRank(); }; if (!window.AORINGO) $('bRank').style.display = 'none';
// 仲間のゲームへの入口
for (const [d, n] of [['aoringo-hitofude', 'ひとふでナイト'], ['aoringo-tewake', 'てわけナイト'], ['aoringo-night-run', 'ナイトラン'], ['aoringo-jan', 'まーじゃんナイト'], ['aoringo-kakoi', 'かこいナイト'], ['aoringo-sugoroku', 'てつたびナイト']]) { const a = el('a', '', n); a.href = '../' + d + '/'; $('links').append(a); }
// ---------- はじまり ----------
async function boot() {
  const g = document.createElement('canvas').getContext('webgl2'); if (!g) { load(true, 'この機種では動きませんでした。', 0, '画面の表示に必要な機能がありません。'); return; } await Promise.race([document.fonts.load('800 20px "Kaisei Decol"', 'あダ').catch(() => {}), nap(3000)]); load(true, 'キャラを よんでいます…', 0.1); await nap(20); portraits(); resize(); title(); screen('title'); await demo(); requestAnimationFrame(frame); const h = /[#&?]r=([1-9]\d{3})/.exec(location.hash + location.search); if (h && API) { $('code').value = h[1]; history.replaceState(null, '', location.pathname); if (P.name) { screen('join'); enter(h[1]); } else { $('msg').textContent = `部屋 ${h[1]} にさそわれています。なまえを入れて「部屋にはいる」をおしてください。`; } }
}
// 手元の試験だけ：?n=なまえ&c=番号&auto=1 で、名前を入れて自動運転・速さを画面に出す
if (LOCAL) { const q = new URLSearchParams(location.search); if (q.get('n')) { P.name = q.get('n').slice(0, 8); P.char = (q.get('c') | 0) % 7; } if (q.get('auto')) { const d = el('div'); d.style.cssText = 'position:fixed;left:4px;bottom:4px;z-index:99;font:12px monospace;background:#000a;padding:2px 6px;pointer-events:none'; document.body.append(d); setInterval(() => { if (G.mode === 'race' && G.race) G.race.pilot = true; const i = ren.info.render, p = link.peers.get('0'); if (p && p.pc && !p.up) p.pc.getStats().then((s) => { const c = new Map(), o = []; s.forEach((r) => c.set(r.id, r)); s.forEach((r) => { if (r.type === 'candidate-pair') { const l = c.get(r.localCandidateId) || {}, m = c.get(r.remoteCandidateId) || {}; o.push(`${l.candidateType}/${l.networkType || ''}>${m.candidateType} ${(m.address || '').slice(0, 12)} ${r.state} s${r.requestsSent} r${r.responsesReceived} q${r.requestsReceived}`); } }); G.pairs = o.join('\n'); }); d.style.whiteSpace = 'pre'; d.textContent = `${p && !p.up ? (G.pairs || '') + '\n' : ''}fps${Math.round(fps)} x${scale.toFixed(2)} ${ren.domElement.width}x${ren.domElement.height} draw${i.calls} tri${Math.round(i.triangles / 1000)}k ${p ? (link.slowTo('0') ? 'SLOW' : 'DIRECT') + ' rtt' + Math.round(link.rtt('0')) : ''}`; }, 500); } }
// 画面が大きくなったまま戻らない時の守り。iPhone の Safari は「拡大しない」の指定を無視でき、いちど拡大すると読み直しても倍率が残る（別の宛先として開き直すと戻る）
// 大きさは「枠の幅 ÷ 見えている幅」で見る（Safari の「文字を大きく」は枠ごと変わるので、ここには出ない）
{
  const vv = window.visualViewport, root = document.documentElement, zoomOf = () => vv && vv.width ? root.clientWidth / vv.width : 1, isBig = () => zoomOf() > 1.04;
  const loose = LOCAL && /[?&]zoomok\b/.test(location.search);   // 手元の確認：わざと拡大できるようにして、戻り方を見る
  if (loose) document.head.insertAdjacentHTML('beforeend', '<style>*{touch-action:auto!important}</style>');
  // 1. つまんで拡大する動きを止める（大きくなってしまった後は、つまんで戻せるように通す）
  for (const t of ['gesturestart', 'gesturechange']) document.addEventListener(t, e => { if (!loose && !isBig()) e.preventDefault(); }, { passive: false });
  document.addEventListener('touchmove', e => { if (!loose && e.cancelable && e.touches.length > 1 && !isBig()) e.preventDefault(); }, { passive: false });
  // 2. 大きくなっていたら、開き直して戻す（レースや部屋の途中は残せないので、題名の画面へ戻る）
  const fix = () => { const q = new URLSearchParams(location.search); q.set('z', Date.now() % 100000); location.replace(location.pathname + '?' + q + location.hash); };
  // 自動で戻すのは1分に2回まで（うまく戻らない端末で、開き直しを繰り返さないため。覚えられない端末では自動にしない）
  const tried = () => { try { const a = (sessionStorage.getItem('aobike_zoom') || '').split(',').filter(t => t && Date.now() - t < 60000); if (a.length >= 2) return true; a.push(Date.now()); sessionStorage.setItem('aobike_zoom', a.join(',')); return false; } catch (e) { return true; } };
  // 題名の画面は、失う物がないので自動で戻す（なまえを打っている間・あそびかたを開いている間は待つ）
  const canAuto = () => G.mode === 'title' && document.activeElement !== $('name') && !document.querySelector('.pop.on');
  $('bigFix').addEventListener('click', fix);
  let timer = 0;
  const check = () => {
    const big = isBig(), bar = $('bigbar'); root.classList.toggle('bigview', big); bar.classList.toggle('on', big); clearTimeout(timer); if (!big) return;
    bar.style.transform = `translate(${vv.offsetLeft}px,${vv.offsetTop}px) scale(${1 / zoomOf()})`;
    timer = setTimeout(() => { if (isBig() && canAuto() && !tried()) fix(); }, 700);
  };
  if (vv) { vv.addEventListener('resize', check); vv.addEventListener('scroll', check); $('name').addEventListener('blur', check); check(); }
  // 開き直した後：宛先の印を消す
  if (/[?&]z=\d/.test(location.search)) { const q = new URLSearchParams(location.search); q.delete('z'); const s = q.toString(); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); }
}
window.__g = { G, L, link, I, cam, ren, post, snd, P, start, begin, get fps() { return fps; }, get scale() { return scale; }, LOOK, press, useItem, resize };
boot().catch((e) => { console.error(e); load(true, 'うまく始められませんでした。', 0, '電波のよい所で、開きなおしてください。'); });
