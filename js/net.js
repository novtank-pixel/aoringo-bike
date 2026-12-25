// 部屋と通信。待ち合わせだけGoogle側の中継係を使い、走っている間は端末どうしを直接つなぐ（WebRTC）。
// 形は「親＝部屋を作った人」を中心にした星形。直接つながらない相手とは、中継係ごしの「ゆっくり通信」に切りかえる。
// あおりんご・白嶺で同じ物を使う（正本は aoringo-bike。tools/net-check.sh で確かめる）
const nap = (ms) => new Promise((r) => setTimeout(r, ms)), now = () => performance.now();
const ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'stun:stun.cloudflare.com:3478' }];
const mkId = () => 'abcdefghjkmnpqrstuvwxyz'[Math.floor(Math.random() * 23)] + Math.random().toString(36).slice(2, 7).padEnd(5, '0');

class Peer {                                         // 相手1人とのつながり
  constructor(id) { this.id = id; this.pc = null; this.r = null; this.u = null; this.up = false; this.slow = false; this.last = now(); this.out = []; this.sq = 0; this.ack = 0; this.st = null; this.rtt = 0; }
  drop() { this.up = false; try { this.r && this.r.close(); this.u && this.u.close(); this.pc && this.pc.close(); } catch (e) { /* もう閉じている */ } this.r = this.u = this.pc = null; }
}
export class Link {
  // on={msg(だれ,中身), join(だれ), leave(だれ), state(様子)}
  constructor(api, game, on, o = {}) { this.api = api; this.game = game; this.on = on; this.id = ''; this.room = ''; this.peers = new Map(); this.host = false; this.gen = 0; this.off = 0; this.best = 1e9; this.seen = 0; this.noDirect = !!o.noDirect; this.sv = null; }
  get live() { return !!this.room; }
  clock() { return now() + this.off; }               // 親の時計（ミリ秒）
  async post(o, ms = 22000) { const c = new AbortController(), t = setTimeout(() => c.abort(), ms); try { return await (await fetch(this.api, { method: 'POST', body: JSON.stringify(o), signal: c.signal })).json(); } finally { clearTimeout(t); } }
  async sig(to, m) { for (let i = 0; i < 4; i++) { try { const a = await this.post({ op: 'sig', r: this.room, id: this.id, to, m: JSON.stringify(m) }); if (a.ok) return true; if (a.why !== 'busy') return false; } catch (e) { /* もう一度 */ } await nap(500 + i * 700); } return false; }

  async create() { this.close(); const a = await this.post({ op: 'new', g: this.game }); if (!a.ok) throw new Error(a.why); this.host = true; this.id = '0'; this.room = a.r; this.off = 0; this.run(); return a.r; }
  async join(r, hello, id) {
    this.close(); const c = new AbortController(), t = setTimeout(() => c.abort(), 20000); let a; try { a = await (await fetch(`${this.api}?r=${r}`, { signal: c.signal })).json(); } finally { clearTimeout(t); } if (!a.ok || a.g !== this.game) throw new Error('room');
    this.host = false; this.id = id || mkId(); this.room = r; this.hello = hello; const p = new Peer('0'); this.peers.set('0', p); this.run(); const g = this.gen; await this.dial(p); const t0 = now(); while (g === this.gen && !p.up && !p.slow && now() - t0 < 30000) await nap(100); if (g !== this.gen) throw new Error('stop'); if (!p.up && !p.slow) { this.close(); throw new Error('nohost'); }
  }
  // 直接の道をひらく（参加する側から）
  async dial(p) {
    p.drop(); const g = this.gen; let sdp = null; if (!this.noDirect && typeof RTCPeerConnection !== 'undefined') try { const pc = p.pc = new RTCPeerConnection({ iceServers: ICE }); this.wire(p, pc.createDataChannel('r'), pc.createDataChannel('u', { ordered: false, maxRetransmits: 0 })); await pc.setLocalDescription(await pc.createOffer()); sdp = await gathered(pc); } catch (e) { sdp = null; p.drop(); }
    if (g !== this.gen) return; p.dialT = now(); if (!(await this.sig('0', ['join', this.hello, sdp])) && g === this.gen) { this.on.state('nosig'); return; } if (!sdp) p.wantSlow = true;
  }
  wire(p, r, u) {
    if (r) { p.r = r; r.onopen = () => { p.up = true; p.slow = false; p.last = now(); this.flush(p); if (!p.met) { p.met = true; this.on.join(p.id); } this.on.state('up'); this.ping(p); }; r.onclose = () => { if (p.r === r) this.fell(p); }; }
    if (u) p.u = u; for (const c of [r, u]) if (c) c.onmessage = (e) => { p.last = now(); try { this.take(p, JSON.parse(e.data)); } catch (x) { console.error(x); } };
  }
  fell(p) { if (!p.up) return; p.drop(); this.on.state('down'); if (!this.host) { p.wantSlow = true; } p.downT = now(); }
  async signal(from, m) {                            // 中継係から届いた合図
    if (this.host && m[0] === 'join') {
      let p = this.peers.get(from); if (!p) { p = new Peer(from); this.peers.set(from, p); } else p.drop(); p.hello = m[1]; p.last = now(); p.downT = now(); if (!m[2] || this.noDirect || typeof RTCPeerConnection === 'undefined') { p.wantSlow = true; await this.sig(from, ['ans', null]); return; }
      try { const pc = p.pc = new RTCPeerConnection({ iceServers: ICE }); pc.ondatachannel = (e) => this.wire(p, e.channel.label === 'r' ? e.channel : null, e.channel.label === 'u' ? e.channel : null); await pc.setRemoteDescription({ type: 'offer', sdp: m[2] }); await pc.setLocalDescription(await pc.createAnswer()); await this.sig(from, ['ans', await gathered(pc)]); } catch (e) { p.drop(); p.wantSlow = true; await this.sig(from, ['ans', null]); }
    } else if (!this.host && m[0] === 'ans') { const p = this.peers.get('0'); if (!p) return; p.ans = now(); if (!m[1] || !p.pc) { p.wantSlow = true; return; } try { await p.pc.setRemoteDescription({ type: 'answer', sdp: m[1] }); } catch (e) { p.wantSlow = true; } }
    else if (this.host && m[0] === 'slow') { const p = this.peers.get(from); if (p && !p.up) p.wantSlow = true; }   // 相手から「直接はだめだった」
    else if (!this.host && m[0] === 'full') { this.on.state('full'); }
  }
  async run() {                                      // 合図を待ち続ける係と、見はりの係
    const g = ++this.gen; this.watch(g); this.slowLoop(g); let n = 0, bad = 0; while (g === this.gen) {
      if (!this.host) { const p = this.peers.get('0'); if (p && p.up) { await nap(700); continue; } }   // つながっている間は、中継係を休ませる
      try { const a = await (await fetch(`${this.api}?r=${this.room}&id=${this.id}&n=${n}&w=1`)).json(); if (g !== this.gen) return; if (!a.ok) { this.on.state('gone'); await nap(3000); if (++bad > 3) return; continue; } bad = 0; n = a.n; for (const l of a.log) this.signal(l[1], JSON.parse(l[3])); } catch (e) { if (g !== this.gen) return; await nap(1500); }
    }
  }
  async watch(g) {
    while (g === this.gen) {
      for (const p of [...this.peers.values()]) {
        if (p.up) { this.ping(p); if (now() - p.last > 7000) this.fell(p); }
        else if (!p.slow && p.dialT && now() - p.dialT > (p.ans ? 26000 : 60000)) p.wantSlow = true; if (!p.up && !p.slow && p.ans && now() - p.ans > 7000) p.wantSlow = true;
        if (p.wantSlow && !p.up && !p.slow) { p.slow = true; p.wantSlow = false; p.last = now(); if (!this.host) { this.sig('0', ['slow']); if (!p.met) { p.met = true; this.on.join('0'); } } this.on.state('slow'); }
        if (this.host && !p.up && !p.slow && now() - (p.downT || p.last) > 11000) p.wantSlow = true;   // 知らせも届かない時の念のため
        if (this.host && !p.up && now() - Math.max(p.last, p.downT || 0) > 30000) { p.drop(); this.peers.delete(p.id); if (p.met) this.on.leave(p.id); }
        else if (!this.host && p.slow && now() - p.last > 25000) { this.on.state('lost'); p.last = now(); }
      }
      await nap(1000);
    }
  }
  ping(p) { this.raw(p, ['p', Math.round(now() * 10) / 10], true); }
  take(p, m) {
    if (m[0] === 'p') { this.raw(p, ['q', m[1], now()], true); return; }
    if (m[0] === 'q') { const rt = now() - m[1]; p.rtt = p.rtt ? p.rtt * 0.7 + rt * 0.3 : rt; if (!this.host && rt < this.best * 1.15 + 1) { this.best = Math.min(this.best * 1.02, rt); const o = m[2] - (now() + m[1]) / 2; this.off = this.sync ? this.off + (o - this.off) * 0.4 : o; this.sync = true; } return; }
    this.on.msg(p.id, m);
  }
  raw(p, m, fast) { const c = fast && p.u && p.u.readyState === 'open' ? p.u : p.r; if (!c || c.readyState !== 'open') return false; if (fast && c.bufferedAmount > 24000) return true; try { c.send(JSON.stringify(m)); return true; } catch (e) { return false; } }
  // 必ず届ける知らせ。親：to を省くと全員へ（not の人は除く）
  send(m, to, not) { for (const p of this.peers.values()) if ((!to || p.id === to) && p.id !== not) { p.out.push([++p.sq, m]); if (p.up) this.flush(p); else if (p.out.length > 120) p.out.shift(); } }
  flush(p) { while (p.out.length) { if (!this.raw(p, p.out[0][1])) return; p.out.shift(); } }
  cast(m) { for (const p of this.peers.values()) if (p.up) this.raw(p, m, true); else if (p.slow) { p.st = p.st || new Map(); for (const a of m[1]) p.st.set(a[0], a); } }
  // ゆっくり通信：手紙の束を中継係に置き、相手の束を受け取る
  async slowLoop(g) {
    while (g === this.gen) {
      const L = [...this.peers.values()].filter((p) => p.slow && !p.up); if (!L.length) { await nap(400); continue; } const t0 = now(), pack = {}; for (const p of L) pack[p.id] = { a: p.ack, e: p.out.slice(0, 30), s: p.st ? [...p.st.values()] : null, h: Math.round(this.clock()) };
      try {
        const a = await this.post({ op: 'px', r: this.room, id: this.id, ids: L.map((p) => p.id), p: JSON.stringify(pack) }, 9000), t1 = now(); if (g !== this.gen) return;
        if (a.ok) for (const p of L) { const q = a.p[p.id] && JSON.parse(a.p[p.id])[this.id]; if (!q || q.h === p.lastH) continue; p.lastH = q.h; p.last = now(); if (this.host && !p.met) { p.met = true; this.on.join(p.id); } p.out = p.out.filter((e) => e[0] > q.a); if (!this.host) { const o = q.h + 450 - (t0 + t1) / 2; if (!this.sync) { this.off = o; this.sync = true; } else if (Math.abs(o - this.off) > 1500 || o > this.off) this.off = o; } for (const [n, m] of q.e) if (n > p.ack) { p.ack = n; this.on.msg(p.id, m); } if (q.s) this.on.msg(p.id, ['S', q.s]); }
        await nap(Math.max(this.busy ? 120 : 700, 500 - (t1 - t0)));
      } catch (e) { await nap(1200); }
    }
  }
  slowTo(id) { const p = this.peers.get(id); return !!(p && p.slow && !p.up); }
  rtt(id) { const p = this.peers.get(id); return p ? Math.round(p.rtt) : 0; }
  async again() { const p = this.peers.get('0'); if (this.host || !p || p.up) return; this.best = 1e9; p.slow = false; p.ans = 0; await this.dial(p); }   // 控え室にもどった時、直接の道をもう一度ためす
  close() { this.gen++; for (const p of this.peers.values()) p.drop(); this.peers.clear(); this.room = ''; this.sync = false; this.best = 1e9; this.off = 0; }
}
function gathered(pc) { return new Promise((ok) => { let done = false; const end = () => { if (!done) { done = true; ok(pc.localDescription.sdp); } }; if (pc.iceGatheringState === 'complete') return end(); pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') end(); }); pc.addEventListener('icecandidate', (e) => { if (!e.candidate) end(); else if (/ typ srflx /.test(e.candidate.candidate)) setTimeout(end, 250); }); setTimeout(end, 1800); }); }
