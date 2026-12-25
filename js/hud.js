// レース中の表示（順位・アイテム・進みぐあい・お知らせ・カットイン）
import { clamp, fmt } from './util.js';
import { ITEMS } from './sim.js';
import { LOOK } from './chara.js';
import { put, KINDS } from './icons.js';
const $ = (i) => document.getElementById(i), set = (e, t) => { if (e.textContent !== t) e.textContent = t; };
export const face = (i, k, s = 96) => { const c = document.createElement('canvas'); c.width = c.height = s; c.getContext('2d').drawImage(face.bank[i][k], 0, 0, s, s); return c; };
export class Hud {
  constructor() { this.el = $('hud'); this.slot = $('slot'); this.sc = this.slot.querySelector('canvas'); this.sb = this.slot.querySelector('b'); this.ic = $('bItem').querySelector('canvas'); this.T = {}; this.feedN = 0; }
  start(race) { this.race = race; this.shown = ''; this.rk = 0; this.cd = null; $('feed').innerHTML = ''; $('warn').textContent = ''; $('mid').innerHTML = ''; $('capt').textContent = ''; $('cut').className = ''; $('say').className = ''; $('cloud').className = ''; const B = $('bar'); B.innerHTML = ''; this.heads = race.bikes.map((b) => { const c = face(b.char, 'n', 64); if (b === race.mine) c.className = 'me'; B.append(c); return c; }); const C = $('coins'); C.innerHTML = ''; const k = document.createElement('canvas'); k.width = k.height = 56; put(k, 'kin'); this.cn = document.createElement('span'); C.append(k, this.cn); const G = $('tags'); G.innerHTML = ''; this.tags = race.bikes.map((b) => { if (b === race.mine || b.cpu) return null; const d = document.createElement('div'); d.className = 'tag'; d.textContent = b.name; d.style.color = LOOK[b.char].col; G.append(d); return d; }); this.item(null, 0); }
  show(v) { this.el.classList.toggle('on', v); }
  later(k, ms, f) { clearTimeout(this.T[k]); this.T[k] = setTimeout(f, ms); }
  item(k, n) { put(this.sc, k); put(this.ic, k); this.sb.style.display = n > 1 ? 'block' : 'none'; this.sb.textContent = n; $('bItem').classList.toggle('no', !k); }
  got(k) { this.slot.classList.remove('got'); void this.slot.offsetWidth; this.slot.classList.add('got'); const e = $('iname'); e.textContent = ITEMS[k].name; e.classList.add('on'); this.later('in', 1500, () => e.classList.remove('on')); }
  mid(t, ms = 900, sm = false, col = '#ffe27a') { const m = $('mid'); m.innerHTML = ''; const s = document.createElement('span'); s.textContent = t; m.className = 'o' + (sm ? ' sm' : t.length > 2 ? ' w4' : ''); m.style.color = col; m.append(s); this.later('mid', ms, () => { m.innerHTML = ''; }); }
  feed(i, t) { const f = $('feed'), d = document.createElement('div'); d.append(face(i, 'n', 48), t); f.append(d); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 2600); }
  say(i, t) { const e = $('say'); e.textContent = t; e.style.borderColor = LOOK[i].col; e.classList.add('on'); this.later('say', 1700, () => e.classList.remove('on')); }
  cut(i, name, t) { const c = $('cut'); c.className = ''; c.innerHTML = ''; const d = document.createElement('div'); d.className = 'bd'; d.style.background = `linear-gradient(90deg,${LOOK[i].deep},${LOOK[i].skin[1]},${LOOK[i].deep})`; const q = document.createElement('div'), b = document.createElement('b'), s = document.createElement('span'); b.textContent = name; s.textContent = t; q.append(b, s); d.append(face(i, 'joy', 208), q); c.append(d); void c.offsetWidth; c.className = 'on'; this.later('cut', 1500, () => { c.className = ''; }); }
  update(cam, V, w, h) {
    const R = this.race, m = R.mine, t = R.time; if (!m) return; const r = m.rank; if (r !== this.rk) { const e = $('rank'); e.innerHTML = r + '<small>位</small>'; e.style.color = r === 1 ? '#ffe27a' : r < 4 ? '#b8f27a' : '#cfe0ff'; if (this.rk) { e.classList.remove('pop1'); void e.offsetWidth; e.classList.add('pop1'); } const o = this.rk; this.rk = r; if (o && t > 2 && !m.fin && this.onRank) this.onRank(o, r); }
    set(this.cn, '×' + m.coins); set($('time'), fmt(clamp(m.fin || t, 0, 9999)));
    let k = m.item, n = m.itemN; if (m.roll > 0) { k = KINDS[Math.floor(t * 14) % KINDS.length]; n = 1; const q = Math.floor(t * 14); if (q !== this.rq) { this.rq = q; this.onRoll && this.onRoll(q); } } const id = k + '/' + n; if (id !== this.shown) { this.shown = id; this.item(k, n); }
    R.bikes.forEach((b, i) => { this.heads[i].style.left = clamp((b.s / R.track.fin) * 100, 0, 100) + '%'; const g = this.tags[i]; if (!g) return; const d = b.s - m.s; if (Math.abs(d) > 70 || b.fall > 0) { g.style.display = 'none'; return; } R.track.pos(b.s, b.u, b.h + 2.7, V); V.project(cam); if (V.z > 1 || Math.abs(V.x) > 1.1 || Math.abs(V.y) > 1.1) { g.style.display = 'none'; return; } g.style.display = ''; g.style.transform = `translate(${((V.x * 0.5 + 0.5) * w).toFixed(1)}px,${((-V.y * 0.5 + 0.5) * h).toFixed(1)}px) translate(-50%,-100%)`; });
    $('cloud').classList.toggle('on', m.kumo > 0.3 && !m.fin); const near = R.shots.find((q) => q.k === 'hachi' && q.target === m.id && m.s - q.s < 45); set($('warn'), near && !m.fin ? 'うしろから ハチ！' : '');
  }
}
