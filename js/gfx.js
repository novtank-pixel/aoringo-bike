// 絵づくりの土台：材質・部品のまとめ役・仕上げ（光のにじみ・流れ・周辺減光）
import * as THREE from 'three';
import { clamp } from './util.js';
export { THREE };
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const U = { uTime: { value: 0 }, uRim: { value: new THREE.Color('#7f9bff') }, uRimK: { value: 0.35 } };
export const rgb = (c, k = 1) => { const q = new THREE.Color(c); return [q.r * k, q.g * k, q.b * k]; };
export function canvas(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c; }
export function tex(w, h, f, o = {}) { const t = new THREE.CanvasTexture(canvas(w, h, f)); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4; if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; }
export const dot = tex(64, 64, (c) => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.55)'); g.addColorStop(0.6, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
// 遠くの細かい部品で計算がこわれた点（黒い点）を、ふつうの色にもどす
export const SAFE = 'if(!(dot(outgoingLight,vec3(1.))>=0.&&dot(outgoingLight,vec3(1.))<200.)) outgoingLight=diffuseColor.rgb*.6;';
export const safe = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', SAFE + '\n#include <opaque_fragment>'); };
// りんごの夜らしい、ふちに青い光がまわる材質
export function rim(m, k = 1) { m.onBeforeCompile = (s) => { s.uniforms.uRim = U.uRim; s.uniforms.uRimK = U.uRimK; s.uniforms.uTime = U.uTime; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim; uniform float uRimK;').replace('#include <opaque_fragment>', `{ float rf=pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),3.); outgoingLight+=uRim*rf*uRimK*${k.toFixed(2)}; } ${SAFE}\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => 'rim' + k; return m; }
export const M = {
  lit: rim(new THREE.MeshLambertMaterial({ vertexColors: true }), 0.6), two: rim(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), 0.4),
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
};
// 部品をためて、1つの形にまとめる
export class Kit {
  constructor() { this.b = [this.n(), this.n()]; }
  n() { return { p: [], n: [], c: [], i: [], k: 0 }; }
  // col＝色 or (x,y,z)=>[r,g,b]、glow＝光る物は明るさ（1以上）
  add(g, col, m, glow = 0) {
    const b = this.b[glow ? 1 : 0], P = g.attributes.position, N = g.attributes.normal, f = typeof col === 'function' ? col : null, q = f ? null : rgb(col, glow || 1), v = V(), nm = m ? new THREE.Matrix3().getNormalMatrix(m) : null, flip = m && m.determinant() < 0;
    for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const r = f ? f(v.x, v.y, v.z) : q; if (m) v.applyMatrix4(m); b.p.push(v.x, v.y, v.z); v.fromBufferAttribute(N, i); if (nm) v.applyMatrix3(nm).normalize(); b.n.push(v.x, v.y, v.z); b.c.push(r[0], r[1], r[2]); }
    const I = g.index; if (I) for (let i = 0; i < I.count; i += 3) { const a = I.getX(i), d = I.getX(i + 1), e = I.getX(i + 2); flip ? b.i.push(b.k + a, b.k + e, b.k + d) : b.i.push(b.k + a, b.k + d, b.k + e); } else for (let i = 0; i < P.count; i += 3) flip ? b.i.push(b.k + i, b.k + i + 2, b.k + i + 1) : b.i.push(b.k + i, b.k + i + 1, b.k + i + 2); b.k += P.count; return this;
  }
  quad(a, b, c, d, col, glow = 0) { const g = this.b[glow ? 1 : 0], q = Array.isArray(col) ? col : rgb(col, glow || 1), n = V(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(V(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(); for (const p of [a, b, c, d]) { g.p.push(p[0], p[1], p[2]); g.n.push(n.x, n.y, n.z); g.c.push(q[0], q[1], q[2]); } g.i.push(g.k, g.k + 1, g.k + 2, g.k, g.k + 2, g.k + 3); g.k += 4; }
  geo(i) { const b = this.b[i]; if (!b.k) return null; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(b.c, 3)); g.setIndex(b.i); g.computeBoundingSphere(); return g; }
  meshes(o = {}) { const l = []; for (const i of [0, 1]) { const g = this.geo(i); if (g) l.push(new THREE.Mesh(g, i ? o.glow || M.glow : o.lit || M.lit)); } return l; }
  into(parent, o) { const l = this.meshes(o); l.forEach((m) => { parent.add(m); m.matrixAutoUpdate = !(o && o.still); }); return l; }
}
export const mat = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
export const between = (a, b, r0, r1 = r0, n = 8, cap = true) => { const d = b.clone().sub(a), l = d.length(), g = cap ? new THREE.CapsuleGeometry(1, 1, 3, n) : new THREE.CylinderGeometry(r1, r0, l, n); if (cap) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i), t = y > 0 ? 1 : 0, r = t ? r1 : r0; P.setXYZ(i, P.getX(i) * r, t ? l / 2 + (y - 0.5) * r : -l / 2 + (y + 0.5) * r, P.getZ(i) * r); } } g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g; };

// ---------- 仕上げ ----------
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }';
export class Post {
  constructor(r, q) {
    this.r = r; this.q = q; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.sc = new THREE.Scene(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2)); this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.sc.add(this.tri);
    const S = (f, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: f, uniforms: u, depthTest: false, depthWrite: false }), v = (x) => ({ value: x });
    this.down = S(`varying vec2 vUv; uniform sampler2D t; uniform vec2 p; uniform float first; vec3 f(vec2 o){ vec3 c=min(texture2D(t,vUv+o*p).rgb,vec3(12.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=smoothstep(.72,1.5,l); } return c; }
      void main(){ gl_FragColor=vec4(f(vec2(0.))*.25+(f(vec2(-1.,-1.))+f(vec2(1.,-1.))+f(vec2(-1.,1.))+f(vec2(1.,1.)))*.1875,1.); }`, { t: v(null), p: v(new THREE.Vector2()), first: v(0) });
    this.up = S(`varying vec2 vUv; uniform sampler2D t,b; uniform vec2 p; void main(){ vec3 s=vec3(0.); for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++) s+=texture2D(t,vUv+vec2(x,y)*p).rgb*(x==0?2.:1.)*(y==0?2.:1.)/16.; gl_FragColor=vec4(s*.9+texture2D(b,vUv).rgb,1.); }`, { t: v(null), b: v(null), p: v(new THREE.Vector2()) });
    this.out = S(`varying vec2 vUv; uniform sampler2D t,b; uniform float bk,sp,fl,fade,asp,sat; uniform vec3 fc;
      void main(){ vec2 c=vUv-.5; float r2=dot(c*vec2(min(asp,1.6)/1.5,1.),c*vec2(min(asp,1.6)/1.5,1.)); vec3 x=texture2D(t,vUv).rgb;
        if(sp>.01){ float k=sp*smoothstep(.03,.32,r2)*.06; vec3 s=x; for(int i=1;i<5;i++) s+=texture2D(t,vUv-c*k*float(i)).rgb; x=s/5.; }
        x+=texture2D(b,vUv).rgb*bk; x=x*1.12; x=x/(1.+max(max(x.r,x.g),x.b)*.30)*1.26; float l=dot(x,vec3(.25,.65,.1)); x=max(mix(vec3(l),x,sat),0.); x=mix(x,x*vec3(.93,.96,1.10),.5*(1.-smoothstep(0.,.6,l)));
        x*=1.-r2*.55; x=mix(x,fc,fl); x*=fade; x=mix(x*12.92,1.055*pow(max(x,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,x)); gl_FragColor=vec4(x,1.); }`, { t: v(null), b: v(null), bk: v(0.55), sp: v(0), fl: v(0), fc: v(new THREE.Color('#fff')), fade: v(1), asp: v(1.7), sat: v(1.14) });
  }
  size(w, h) {
    for (const t of this.all || []) t.dispose(); const F = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.w = w; this.h = h; this.rt = new THREE.WebGLRenderTarget(w, h, { ...F, depthBuffer: true, samples: this.q.msaa }); this.dn = []; this.us = []; let a = w, b = h; for (let i = 0; i < this.q.bloom; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.dn.push(new THREE.WebGLRenderTarget(a, b, F)); this.us.push(new THREE.WebGLRenderTarget(a, b, F)); } this.all = [this.rt, ...this.dn, ...this.us]; this.out.uniforms.asp.value = w / h;
  }
  pass(m, t) { this.tri.material = m; this.r.setRenderTarget(t); this.r.render(this.sc, this.cam); }
  render(scene, cam) {
    const r = this.r; r.setRenderTarget(this.rt); r.clear(); r.render(scene, cam); let s = this.rt; const d = this.down.uniforms; this.dn.forEach((t, i) => { d.t.value = s.texture; d.p.value.set(1 / s.width, 1 / s.height); d.first.value = i ? 0 : 1; this.pass(this.down, t); s = t; });
    const u = this.up.uniforms; let q = this.dn[this.dn.length - 1]; for (let i = this.dn.length - 2; i >= 0; i--) { u.t.value = q.texture; u.b.value = this.dn[i].texture; u.p.value.set(1 / q.width, 1 / q.height); this.pass(this.up, this.us[i]); q = this.us[i]; }
    const o = this.out.uniforms; o.t.value = this.rt.texture; o.b.value = q.texture; this.pass(this.out, null);
  }
}
// ---------- つぶつぶ（火花・雪・紙吹雪・花火） ----------
export class Dots {
  constructor(scene, n, add) {
    this.n = n; this.i = 0; this.p = new Float32Array(n * 3); this.c = new Float32Array(n * 4); this.s = new Float32Array(n); this.v = new Float32Array(n * 3); this.l = new Float32Array(n); this.m = new Float32Array(n); this.g = new Float32Array(n); this.k = new Float32Array(n * 4); this.dr = new Float32Array(n); this.z = new Float32Array(n);
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('col', new THREE.BufferAttribute(this.c, 4)); g.setAttribute('sz', new THREE.BufferAttribute(this.s, 1)); g.boundingSphere = new THREE.Sphere(V(), 1e6);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { t: { value: dot }, h: { value: 700 } }, vertexShader: 'attribute vec4 col; attribute float sz; uniform float h; varying vec4 vC; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vC=col; vC.a*=smoothstep(1.2,4.,-p.z); gl_Position=projectionMatrix*p; gl_PointSize=sz>0.?clamp(sz*h/-p.z,1.,260.):0.; }', fragmentShader: `uniform sampler2D t; varying vec4 vC; void main(){ float a=texture2D(t,gl_PointCoord).a; ${add ? 'gl_FragColor=vec4(vC.rgb*(.6+a),a*vC.a);' : 'a=smoothstep(.05,.45,a); gl_FragColor=vec4(vC.rgb,a*vC.a);'} }` }); const m = new THREE.Points(g, this.mat); m.frustumCulled = false; m.renderOrder = add ? 6 : 5; scene.add(m); this.mesh = m;
  }
  // 位置・速さ・寿命・大きさ・色・重さ・空気の重さ
  put(x, y, z, vx, vy, vz, life, size, col, g = 0, dr = 0, a = 1) { const i = this.i; this.i = (i + 1) % this.n; this.p[i * 3] = x; this.p[i * 3 + 1] = y; this.p[i * 3 + 2] = z; this.v[i * 3] = vx; this.v[i * 3 + 1] = vy; this.v[i * 3 + 2] = vz; this.l[i] = this.m[i] = life; this.z[i] = size; this.g[i] = g; this.dr[i] = dr; this.k[i * 4] = col[0]; this.k[i * 4 + 1] = col[1]; this.k[i * 4 + 2] = col[2]; this.k[i * 4 + 3] = a; }
  update(dt) {
    for (let i = 0; i < this.n; i++) { if (this.l[i] <= 0) { this.s[i] = 0; continue; } this.l[i] -= dt; const f = clamp(this.l[i] / this.m[i], 0, 1), d = 1 - this.dr[i] * dt, a = i * 3; this.v[a] *= d; this.v[a + 1] = this.v[a + 1] * d - this.g[i] * dt; this.v[a + 2] *= d; this.p[a] += this.v[a] * dt; this.p[a + 1] += this.v[a + 1] * dt; this.p[a + 2] += this.v[a + 2] * dt; this.s[i] = this.z[i] * (0.35 + 0.65 * f); const q = i * 4; this.c[q] = this.k[q]; this.c[q + 1] = this.k[q + 1]; this.c[q + 2] = this.k[q + 2]; this.c[q + 3] = this.k[q + 3] * Math.min(1, f * 2.2); }
    for (const k of ['position', 'col', 'sz']) this.geo.attributes[k].needsUpdate = true;
  }
}
