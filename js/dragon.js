// Dragons of the day. They burn the night back off the painting and hunt the man who spills it.
// A dragon's length is its life: every cut that lands takes a slab out of it, and the rest closes up, shorter.
import * as THREE from 'three';
import { rng, lerp, clamp, sstep } from './paint.js';
import { U, mat, caster, WORLD } from './shared.js';
import { Strokes } from './ink.js';
import { Bodies } from './ronin.js';

const dyn = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
const PAL = `
vec3 cSkin(float k) { return k < .5 ? vec3(.88, .2, .1) : k < 1.5 ? vec3(1., .74, .2) : vec3(.985, .955, .885); }
vec3 cDeep(float k) { return k < .5 ? vec3(.5, .05, .1) : k < 1.5 ? vec3(.72, .27, .07) : vec3(.6, .58, .7); }
vec3 cBelly(float k) { return k < .5 ? vec3(1., .86, .56) : k < 1.5 ? vec3(1., .95, .8) : vec3(.99, .7, .42); }
vec3 cTrim(float k) { return k < .5 ? vec3(1., .95, .85) : vec3(.86, .16, .1); }
vec3 lightUp(vec3 c, vec3 N, float n) { float q = dot(normalize(N), normalize(vec3(-.62, .7, .3))) + n * .16, l = smoothstep(.3, .44, q); return c * mix(uShade * vec3(1.16, 1.02, .98), uLit * 1.05, l) + c * uLit * .16 * smoothstep(.82, .9, q); }
`;
const TRIM = [[1, .95, .85], [.86, .16, .1], [.88, .17, .1]], TRIM2 = [[.99, .8, .42], [.98, .4, .16], [.99, .5, .2]], LIMB = [[.84, .19, .1], [.98, .7, .2], [.95, .92, .86]], CLOUD = [[1, .975, .92], [.99, .93, .84], [1, .9, .8]];
const FIRE = [[1, .97, .78], [1, .85, .36], [1, .58, .16], [.93, .28, .1]];

// ---------- the body: short tubes that share their end frames, so the whole length bends as one
class Links {
  constructor(max) {
    const P = [], ix = [], M = 16, R = 3; for (let j = 0; j <= R; j++) for (let k = 0; k <= M; k++) P.push(j / R, k / M, 0); for (let j = 0; j < R; j++) for (let k = 0; k < M; k++) { const a = j * (M + 1) + k, b = a + M + 1; ix.push(a, a + 1, b, a + 1, b + 1, b); }
    const g = this.g = new THREE.InstancedBufferGeometry(); g.setIndex(ix); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); this.max = max; this.n = 0; this.K = ['iA', 'iB', 'iS', 'iU', 'iR', 'iV', 'iG']; for (const k of this.K) g.setAttribute(k, this[k] = dyn(max, 4));
    const V = PAL + `attribute vec4 iA, iB, iS, iU, iR, iV, iG; varying vec3 vN, vW; varying vec4 vP, vG; void main() {
      float t = position.x, a = position.y * 6.28318, L = distance(iA.xyz, iB.xyz), h = t * t * (3. - 2. * t); vec3 ta = -cross(iU.xyz, iS.xyz) * L, tb = -cross(iV.xyz, iR.xyz) * L; float t2 = t * t, t3 = t2 * t;
      vec3 c = iA.xyz * (2. * t3 - 3. * t2 + 1.) + ta * (t3 - 2. * t2 + t) + iB.xyz * (3. * t2 - 2. * t3) + tb * (t3 - t2), S = normalize(mix(iS.xyz, iR.xyz, t)), T = normalize(mix(iU.xyz, iV.xyz, t)); float r = mix(iA.w, iB.w, t), y = sin(a);
      vN = S * cos(a) + T * y; vec3 w = c + S * cos(a) * r * .95 + T * y * r * (y < 0. ? .82 : 1.06); vW = w; vP = vec4(iS.w + t, position.y, iU.w, t); vG = iG;
      #ifdef SHADOW
        w.xz += uSun * max(w.y, 0.); w.y = 0.;
      #endif
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
    const F = PAL + `varying vec3 vN, vW; varying vec4 vP, vG; void main() {
      #ifdef SHADOW
        if (vW.y < 0.) discard; gl_FragColor = vec4(1.);
      #else
        float k = vP.z, n = texture2D(uNoise, vW.xz * .22 + vW.y * .13).b - .5;
        if (!gl_FrontFacing) { vec2 q = gl_FragCoord.xy / uRes.y * 15.; gl_FragColor = vec4(nightSky(q) * 1.15 + stars(q, 1.3), 1.); return; }
        float u = vP.x, a = vP.y, up = 1. - abs(fract(a + .25) - .5) * 2.; vec3 c, sk = cSkin(k), dp = cDeep(k);
        vec2 g = vec2(u * 1.55, a * 12.); float row = floor(g.x), y0 = g.y + .5 * mod(row, 2.), y1 = g.y + .5 * mod(row + 1., 2.); vec2 f = vec2(g.x - row, fract(y0) - .5); float d = length(vec2(f.x * .92, f.y * 1.3)), in0 = step(d, .7), h = h21(vec2(in0 > .5 ? row : row - 1., floor(in0 > .5 ? y0 : y1)) + 3.7), px = fwidth(g.x) + fwidth(g.y) * .5;
        c = sk * (.9 + .17 * h) + in0 * smoothstep(.3, .66, d) * .07; c = mix(c, dp, (1. - smoothstep(.05, .05 + px * 1.6, abs(d - .7))) * .85 * smoothstep(1.1, .4, px));
        float bl = smoothstep(.335, .315, up); vec3 b = cBelly(k) * (1. - .34 * smoothstep(.74, .92, fract(u * 1.15))); c = mix(c, b, bl); c = mix(c, dp, smoothstep(.03, .012, abs(up - .33)) * .8); c = mix(c, cTrim(k), smoothstep(.93, .955, up) * .9);
        c = lightUp(c, vN, n); c += vec3(1., .5, .1) * vG.z * (.35 + .65 * bl) * (.7 + .3 * sin(uTime * 30. - u * 2.)); c = mix(c, vec3(1., .96, .86), vG.y);
        if (vG.x > .001) { vec2 q = gl_FragCoord.xy / uRes.y * 15.; c = dusk(c, nightTint(cSkin(k)) * 1.5 + stars(q, .7), vG.x); }
        if (vG.w > .01) { float e = abs(vP.w - .02); c = mix(c, vec3(.45, .78, 1.1), smoothstep(.42, .1, e) * vG.w * .8); c = mix(c, vec3(1.), smoothstep(.17, .1, e) * vG.w); }
        gl_FragColor = vec4(c, mix(.3, 1., peek(vW.z)));
      #endif
    }`;
    this.group = new THREE.Group(); const m = new THREE.Mesh(g, mat(V, F, {}, { side: 2, alphaToCoverage: true })); m.frustumCulled = false; this.group.add(m, caster(g, V, {}, {}, F));
  }
  put(a, b, ua, ub, kind, night, flash, glow, cut) { const i = this.n * 4; if (this.n >= this.max) return; this.n++; const w = (A, x, y, z, q) => { A = A.array; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = q; }; w(this.iA, a.x, a.y, a.z, a.r); w(this.iB, b.x, b.y, b.z, b.r); w(this.iS, a.S[0], a.S[1], a.S[2], ua); w(this.iU, a.U[0], a.U[1], a.U[2], kind); w(this.iR, b.S[0], b.S[1], b.S[2], ub); w(this.iV, b.U[0], b.U[1], b.U[2], 0); w(this.iG, night, flash, glow, cut); }
  flush() { this.g.instanceCount = this.n; for (const k of this.K) this[k].needsUpdate = true; this.n = 0; }
}

// ---------- the head, carved from lofts, balls and horns. x forward, y up; the neck's radius is 1
const M = { skin: 0, belly: 1, horn: 2, mouth: 3, eye: 4, black: 5, trim: 6, tongue: 7, tooth: 8 };
function carve() {
  const P = [], N = [], C = []; const v = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  function grid(R, Q, at, mt, part, mid) { // R rows of Q columns, wrapped round
    const p = [], n = []; for (let i = 0; i <= R; i++) for (let j = 0; j < Q; j++) { p.push(at(i / R, j / Q)); n.push(new THREE.Vector3()); }
    const id = (i, j) => i * Q + j % Q, T = []; for (let i = 0; i < R; i++) for (let j = 0; j < Q; j++) T.push([id(i, j), id(i + 1, j), id(i, j + 1), i, j], [id(i, j + 1), id(i + 1, j), id(i + 1, j + 1), i, j]);
    for (const t of T) { a.set(...p[t[0]]); b.set(...p[t[1]]).sub(a); c.set(...p[t[2]]).sub(a); v.crossVectors(b, c); for (let k = 0; k < 3; k++) n[t[k]].add(v); }
    for (let i = 0; i < p.length; i++) { const m = mid((i / Q | 0) / R); n[i].normalize(); if (n[i].x * (p[i][0] - m[0]) + n[i].y * (p[i][1] - m[1]) + n[i].z * (p[i][2] - m[2]) < 0) n[i].negate(); }
    for (const t of T) { const m = typeof mt === 'function' ? mt((t[3] + .5) / R, (t[4] + .5) / Q) : mt; for (let k = 0; k < 3; k++) { P.push(...p[t[k]]); N.push(n[t[k]].x, n[t[k]].y, n[t[k]].z); C.push(m, part); } }
  }
  const pick = (S, u) => { const q = Math.min(S.length - 1.001, u * (S.length - 1)), i = q | 0, f = q - i, h = (j) => { const A = S[Math.max(0, i - 1)][j], B = S[i][j], D = S[i + 1][j], E = S[Math.min(S.length - 1, i + 2)][j]; return .5 * (2 * B + (D - A) * f + (2 * A - 5 * B + 4 * D - E) * f * f + (3 * B - A - 3 * D + E) * f * f * f); }; return S[0].map((_, j) => h(j)); };
  const sq = (x) => Math.sign(x) * Math.pow(Math.abs(x), .82);
  const loft = (S, mt, part, R = 26, Q = 20) => grid(R, Q, (u, w) => { const [x, y, hw, ht, hb] = pick(S, u), t = w * 6.28318, s = sq(Math.sin(t)); return [x, y + s * (s > 0 ? ht : hb), sq(Math.cos(t)) * hw]; }, mt, part, (u) => { const s = pick(S, u); return [s[0] - .01 + (u < .5 ? .02 : 0), s[1], 0]; });
  const ball = (o, rx, ry, rz, mt, part, tilt = 0) => grid(8, 12, (u, w) => { const p = u * Math.PI, t = w * 6.28318, x = Math.cos(p) * rx, y = Math.sin(p) * Math.sin(t) * ry, z = Math.sin(p) * Math.cos(t) * rz; return [o[0] + x * Math.cos(tilt) - y * Math.sin(tilt), o[1] + x * Math.sin(tilt) + y * Math.cos(tilt), o[2] + z]; }, mt, part, () => o);
  const horn = (pts, r0, r1, mt, part, R = 12, Q = 8) => { const at = (u) => pick(pts, u); grid(R, Q, (u, w) => { const p = at(u), q = at(Math.min(1, u + .02)), o = at(Math.max(0, u - .02)), t = new THREE.Vector3(q[0] - o[0], q[1] - o[1], q[2] - o[2]).normalize(), s = new THREE.Vector3(0, 1, .3).cross(t).normalize(), n = t.clone().cross(s), r = lerp(r0, r1, Math.pow(u, 1.15)) * (u > .985 ? .2 : 1), x = Math.cos(w * 6.28318) * r, y = Math.sin(w * 6.28318) * r; return [p[0] + s.x * x + n.x * y, p[1] + s.y * x + n.y * y, p[2] + s.z * x + n.z * y]; }, mt, part, at); };
  const under = (w) => w > .56 && w < .94;
  // skull and upper jaw
  loft([[-1.5, 0, .96, 1, .86], [-1, .08, 1.12, 1.08, .8], [-.35, .2, 1.36, 1.1, .62], [.25, .26, 1.32, 1, .44], [.8, .14, .98, .74, .36], [1.35, .02, .78, .5, .32], [1.95, 0, .74, .48, .3], [2.45, .04, .8, .54, .3], [2.85, .02, .64, .46, .28], [3.06, -.04, .3, .24, .18], [3.1, -.06, .03, .03, .03]], (u, w) => under(w) && u > .3 ? M.mouth : M.skin, 0, 34);
  // lower jaw
  loft([[-.5, -.5, .5, .2, .3], [0, -.56, .92, .18, .36], [.7, -.58, .82, .14, .34], [1.4, -.56, .64, .12, .28], [2, -.52, .6, .13, .27], [2.45, -.48, .5, .14, .24], [2.68, -.44, .06, .05, .05]], (u, w) => w > .05 && w < .45 ? M.mouth : w > .56 && w < .94 ? M.belly : M.skin, 1);
  ball([1.35, -.42, 0], .95, .1, .34, M.tongue, 1, .05);
  for (const s of [-1, 1]) {
    ball([2.68, .4, .4 * s], .3, .22, .24, M.skin, 0, -.3); ball([2.9, .4, .44 * s], .1, .1, .1, M.black, 0);
    ball([.62, .74, .86 * s], .34, .27, .24, M.eye, 2); ball([.8, .76, 1.02 * s], .1, .19, .09, M.black, 0);
    ball([.56, 1.04, .84 * s], .62, .19, .34, M.trim, 0, .24); ball([-.02, .1, 1.24 * s], .52, .46, .3, M.skin, 0);
    // antlers
    horn([[-.35, .95, .5 * s], [-.95, 1.65, .82 * s], [-1.75, 2.15, 1.05 * s], [-2.6, 2.4, 1.3 * s], [-3.3, 2.95, 1.42 * s]], .23, .05, M.horn, 0, 16); horn([[-1.35, 1.93, .95 * s], [-1.45, 2.55, 1.3 * s], [-1.9, 3.15, 1.62 * s]], .15, .04, M.horn, 0, 8); horn([[-2.2, 2.3, 1.18 * s], [-2.75, 2.2, 1.7 * s], [-3.3, 2.4, 2 * s]], .12, .035, M.horn, 0, 8);
    // ears, cheek spikes, teeth
    horn([[-.7, .75, 1.1 * s], [-1.25, 1.02, 1.62 * s], [-1.9, 1.02, 1.95 * s]], .26, .04, M.trim, 0, 8); horn([[-.5, .1, 1.25 * s], [-1.1, .06, 1.7 * s], [-1.7, .22, 1.95 * s]], .2, .03, M.trim, 0, 8); horn([[-.4, -.4, .95 * s], [-1, -.6, 1.4 * s], [-1.6, -.55, 1.6 * s]], .18, .03, M.trim, 1, 8);
    for (const [x, z, l, r] of [[2.62, .52, .62, .13], [2.1, .62, .34, .09], [1.75, .64, .3, .08], [1.4, .64, .28, .08], [1.05, .7, .26, .08]]) horn([[x, -.16, z * s], [x + .02, -.16 - l * .6, z * s * 1.02], [x - .06, -.16 - l, z * s * .98]], r, .015, M.tooth, 0, 4, 6);
    for (const [x, z, l, r] of [[2.4, .36, .5, .11], [1.95, .48, .28, .08], [1.55, .5, .24, .07]]) horn([[x, -.42, z * s], [x + .03, -.42 + l * .6, z * s * 1.05], [x, -.42 + l, z * s]], r, .015, M.tooth, 1, 4, 6);
  }
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 2)); return g;
}
class Heads {
  constructor(max) {
    const g = this.g = carve(); this.max = max; this.n = 0; for (const k of ['iA', 'iX', 'iY', 'iG']) g.setAttribute(k, this[k] = dyn(max, 4));
    const V = `attribute vec2 aC; attribute vec4 iA, iX, iY, iG; varying vec3 vN, vW, vO; varying vec4 vG; varying vec2 vK; void main() {
      vec3 p = position, n = normal; float j = aC.y > .5 && aC.y < 1.5 ? -iX.w : aC.y < .5 ? iX.w * .3 : 0.; if (aC.y > 1.5) j = iX.w * .3; vec2 h = vec2(-.35, -.35); float c = cos(j), s = sin(j); p.xy = h + mat2(c, s, -s, c) * (p.xy - h); n.xy = mat2(c, s, -s, c) * n.xy;
      vec3 X = iX.xyz, Y = iY.xyz, Z = cross(X, Y); vec3 w = iA.xyz + (X * p.x + Y * p.y + Z * p.z) * iA.w; vN = X * n.x + Y * n.y + Z * n.z; vO = position; vW = w; vK = vec2(aC.x, iY.w); vG = iG;
      #ifdef SHADOW
        w.xz += uSun * max(w.y, 0.); w.y = 0.;
      #endif
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }`;
    const F = PAL + `varying vec3 vN, vW, vO; varying vec4 vG; varying vec2 vK; void main() {
      #ifdef SHADOW
        if (vW.y < 0.) discard; gl_FragColor = vec4(1.);
      #else
        float m = floor(vK.x + .5), k = vK.y, n = texture2D(uNoise, vO.xz * .16 + vO.y * .1).b - .5; vec3 c;
        if (m == 4.) { c = mix(vec3(1., .82, .2), vec3(1., .98, .75), .5 + .5 * sin(uTime * 9.)) + vG.z * .3; gl_FragColor = vec4(mix(c, vec3(.3, .28, .5), vG.x), 1.); return; }
        if (m == 5.) { gl_FragColor = vec4(.07, .04, .08, 1.); return; }
        if (m == 0.) { c = cSkin(k); vec2 g = vec2(vO.x * 2.6, atan(vO.y - .1, vO.z) * 3.2); float r = floor(g.x); vec2 f = vec2(1. - fract(g.x), fract(g.y + .5 * mod(r, 2.)) - .5); float d = length(vec2(f.x, f.y * 1.2)), sn = smoothstep(.9, 1.2, vO.x); c = mix(c, cDeep(k), smoothstep(.09, .03, abs(d - .7)) * .5 * (1. - sn)); c = mix(c, cDeep(k), smoothstep(.74, .9, abs(fract(vO.x * 2.4) - .5) * 2.) * sn * smoothstep(.1, .3, vO.y) * .55); c = mix(c, cDeep(k), smoothstep(.02, -.12, vO.y) * smoothstep(-.6, 0., vO.x) * .5); }
        else if (m == 1.) c = cBelly(k) * (1. - .25 * smoothstep(.7, .9, fract(vO.x * 2.))); else if (m == 2.) c = k > .5 && k < 1.5 ? vec3(1., .96, .88) : vec3(.99, .8, .36); else if (m == 3.) c = vec3(.42, .05, .1) + vec3(1., .5, .12) * vG.z * 1.3; else if (m == 6.) c = cTrim(k); else if (m == 7.) c = vec3(.95, .38, .32) + vec3(.6, .4, .1) * vG.z; else c = vec3(1., .98, .92);
        if (m == 2.) c *= 1. - .22 * smoothstep(.6, .85, fract(length(vO) * 3.)); c = lightUp(c, vN, n); c = mix(c, vec3(1., .96, .86), vG.y); if (vG.x > .001) c = dusk(c, nightTint(c) * 1.5, vG.x); if (vG.w > .01) c = mix(c, vec3(.6, .85, 1.1), vG.w * .5);
        gl_FragColor = vec4(c, mix(.35, 1., peek(vW.z)));
      #endif
    }`;
    this.group = new THREE.Group(); const m = new THREE.Mesh(g, mat(V, F, {}, { side: 2, alphaToCoverage: true })); m.frustumCulled = false; this.group.add(m, caster(g, V, {}, {}, F));
  }
  put(p, s, X, Y, jaw, kind, night, flash, glow, cut) { const i = this.n * 4; if (this.n >= this.max) return; this.n++; this.iA.array.set([p[0], p[1], p[2], s], i); this.iX.array.set([X[0], X[1], X[2], jaw], i); this.iY.array.set([Y[0], Y[1], Y[2], kind], i); this.iG.array.set([night, flash, glow, cut], i); }
  flush() { this.g.instanceCount = this.n; for (const k of ['iA', 'iX', 'iY', 'iG']) this[k].needsUpdate = true; this.n = 0; }
}

// ---------- warnings painted on the ground, and the glow of what follows
class Marks {
  constructor(max) {
    const q = new THREE.PlaneGeometry(2, 2), g = this.g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); this.max = max; this.n = 0; for (const k of ['iA', 'iB']) g.setAttribute(k, this[k] = dyn(max, 4));
    this.mesh = new THREE.Mesh(g, mat(`attribute vec4 iA, iB; varying vec2 q; varying vec4 vB; varying float vL; void main() { q = position.xy; vB = iB; vL = iA.w; vec2 d = vec2(cos(iB.x), sin(iB.x)), w = iA.xy + d * q.x * iA.z + vec2(-d.y, d.x) * q.y * iA.w; vec4 v = viewMatrix * vec4(w.x, .1, w.y, 1.); gl_Position = projectionMatrix * v; vec4 f = projectionMatrix * (v + vec4(0., 0., 1.3, 0.)); gl_Position.z = f.z / f.w * gl_Position.w; }`,
      `varying vec2 q; varying vec4 vB; varying float vL; void main() { float ty = vB.y, k = vB.z, al = vB.w, a; vec3 red = vec3(.88, .13, .07), c = red;
        if (ty < .5) { float r = length(q), g = atan(q.y, q.x) / 6.2832, n = texture2D(uNoise, vec2(g * 2., .3)).g - .5; r += n * .07; float rim = smoothstep(.085, .05, abs(r - .88)), pale = smoothstep(.03, .012, abs(r - .79)); a = max(rim * .95, step(r, .88) * (.16 + step(r, .88 * k) * .42)); c = mix(red, vec3(1., .95, .84), pale); a = max(a, pale * .9); }
        else { float x = q.x * .5 + .5, n = texture2D(uNoise, vec2(x * .9, q.y * .12 + .2)).g - .5, y = abs(q.y) + n * .16, in0 = step(y, .92) * step(.0, x) * smoothstep(1., .985, x + n * .03);
          if (ty < 1.5) { float ed = smoothstep(.1, .06, abs(y - .85)), pale = smoothstep(.04, .015, abs(y - .74)); a = in0 * max(ed * .95, .16 + step(x, k) * .4); c = mix(red, vec3(1., .95, .84), pale); a = max(a, pale * in0 * .9); }
          else { float f = texture2D(uNoise, vec2(x * 1.2 - uTime * .9, q.y * .2)).g + texture2D(uNoise, vec2(x * 2.2 - uTime * 1.5, q.y * .3 + .5)).b * .5; c = mix(vec3(.96, .33, .08), vec3(1., .72, .2), smoothstep(.5, .75, f)); c = mix(c, vec3(1., .97, .76), smoothstep(.8, .95, f - y * .25)); a = in0 * step(x, k) * smoothstep(1., .6, y) * .92; } }
        if (a * al < .01) discard; gl_FragColor = vec4(c, a * al); }`, {}, { transparent: true, depthWrite: false })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
  }
  put(x, z, l, w, ang, type, prog, a = 1) { const i = this.n * 4; if (this.n >= this.max) return; this.n++; this.iA.array.set([x, z, l, w], i); this.iB.array.set([ang, type, prog, a], i); }
  flush() { this.g.instanceCount = this.n; this.iA.needsUpdate = this.iB.needsUpdate = true; this.n = 0; this.mesh.visible = this.g.instanceCount > 0; }
}

// ---------- small vector help
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mad = (a, b, k) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const turnTo = (d, w, max) => { const c = clamp(dot(d, w), -1, 1), a = Math.acos(c); if (a < 1e-3) return w; const t = Math.min(1, max / a); let e = w; if (c < -.98) e = nrm([w[0] + d[2] * .4, w[1] + .2, w[2] - d[0] * .4]); return nrm([lerp(d[0], e[0], t), lerp(d[1], e[1], t), lerp(d[2], e[2], t)]); };

const KIND = {
  red: { k: 0, name: 'Red dragon', r: .62, len: 26, slab: 5, sp: 9, turn: 3, rest: 1.3, hurt: 1, moves: ['fire', 'dive'] },
  white: { k: 2, name: 'White dragon', r: .66, len: 28, slab: 5, sp: 10, turn: 3.2, rest: 1.1, hurt: 1, moves: ['dive', 'fire'] },
};
export function buildDragons(w, fx, stain, H) {
  const links = new Links(420), heads = new Heads(6), marks = new Marks(24), B = new Bodies(420), S = new Strokes(900), group = new THREE.Group(), R = Math.random; group.add(links.group, heads.group, marks.mesh, B.group, S.group);
  const list = [], chunks = [], puffs = [], pearls = [], q4 = new THREE.Quaternion(), q5 = new THREE.Quaternion(), v3 = new THREE.Vector3(), HX = WORLD.w / 2 - 3, HZ = WORLD.h / 2 - 3; let token = null;
  const rot = (q, a) => { v3.set(a[0], a[1], a[2]).applyQuaternion(q); return [v3.x, v3.y, v3.z]; };
  const puff = (x, y, z, r, n = 1, sp = 3) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, q = sp * (.3 + R()); if (puffs.length < 90) puffs.push({ x: x + Math.cos(a) * r * .6, y: y + (R() - .3) * r * .5, z: z + Math.sin(a) * r * .6, vx: Math.cos(a) * q, vy: .4 + R() * 1.6, vz: Math.sin(a) * q, r: r * (.45 + R() * .6), t: 0, T: .7 + R() * .6, c: CLOUD[R() * 3 | 0] }); } };
  const burn = (x, z, r) => { stain.burn(x, z, r); };
  const flame = (x, y, z, vx, vy, vz, len, wd, life) => fx.flame(x, y, z, vx, vy, vz, len, wd, life);

  function spawn(kind, at) {
    const K = KIND[kind], a = at ?? (-Math.PI / 2 + (R() - .5) * 1.4), px = clamp(w.x + Math.cos(a) * 25, -HX - 8, HX + 8), pz = clamp(w.z + Math.sin(a) * 25, -HZ - 10, HZ + 6), p = [px, 11, pz], dir = nrm([w.x - px, -4, w.z - pz]), sp = K.r * 1.24;
    const d = { ...K, kind, p, dir, F: [...dir], up: [0, 1, 0], st: 'enter', t: 0, jaw: .2, glow: 0, flash: 0, v: K.sp * 1.5, cd: 1.6, turnN: 0, a: Math.atan2(pz - w.z, px - w.x), spin: R() < .5 ? 1 : -1, sp0: sp, len0: K.len, nodes: [], path: [], s: 0, seed: R() * 9, pend: 0, frozen: false, roared: false, ph: 0, whisk: [0, 1].map(() => Array.from({ length: 8 }, () => [...p])), min: 5, stl: K.sp };
    const L = K.len * sp + 12; for (let i = 60; i >= 0; i--) { const q = mad(p, dir, -L * i / 60); d.path.push([q[0], q[1] + Math.sin(i * .35) * 1.2 * Math.min(1, i / 8), q[2], -L * i / 60]); }
    for (let i = 0; i < K.len; i++) d.nodes.push({ off: 0, x: p[0], y: p[1], z: p[2], r: K.r, S: [0, 0, 1], U: [0, 1, 0], T: [...dir], cut: 0, fl: 0 });
    list.push(d); trail(d, 0, 0); return d;
  }
  // nodes ride the head's own trail; a gap left by a cut closes as the tail runs up behind
  function trail(d, dt, time) {
    const P = d.path, n = d.nodes.length; let j = P.length - 1, U0 = d.up; const amp = d.r * .34, tT = [];
    for (let i = 0; i < n; i++) {
      const o = d.nodes[i]; o.off *= Math.exp(-dt * 4.5); if (o.off < .01) o.off = 0; o.fl *= Math.exp(-dt * 5); const want = d.s - i * d.sp0 - o.off; let x, y, z;
      if (want >= P[P.length - 1][3]) { const A = P[P.length - 1], l = d.s - A[3] || 1e-4, f = clamp((want - A[3]) / l); x = lerp(A[0], d.p[0], f); y = lerp(A[1], d.p[1], f); z = lerp(A[2], d.p[2], f); }
      else { while (j > 0 && P[j - 1][3] > want) j--; const A = P[Math.max(0, j - 1)], C = P[j], f = clamp((want - A[3]) / ((C[3] - A[3]) || 1)); x = lerp(A[0], C[0], f); y = lerp(A[1], C[1], f); z = lerp(A[2], C[2], f); }
      o.bx = x; o.by = y; o.bz = z;
    }
    for (let i = 0; i < n; i++) { const o = d.nodes[i], a = d.nodes[Math.max(0, i - 1)], b = d.nodes[Math.min(n - 1, i + 1)]; let T = [a.bx - b.bx, a.by - b.by, a.bz - b.bz]; if (Math.hypot(...T) < 1e-3) T = d.dir; T = nrm(T); if (i < 3) T = nrm([lerp(d.F[0], T[0], i / 3), lerp(d.F[1], T[1], i / 3), lerp(d.F[2], T[2], i / 3)]); tT.push(T); }
    for (let i = 0; i < n; i++) {
      const o = d.nodes[i], T = tT[i], u = i / (d.len0 - 1), k = i / (n - 1); let up = [lerp(U0[0], 0, .16), lerp(U0[1], 1, .16), lerp(U0[2], 0, .16)]; const q = dot(up, T); up = nrm([up[0] - T[0] * q, up[1] - T[1] * q, up[2] - T[2] * q]); U0 = up; const Sd = crs(T, up), lp = Math.min(1, i / 5), sw = Math.sin(time * 4.2 - i * .62 + d.seed) * amp * lp, uw = Math.cos(time * 3.1 - i * .5 + d.seed) * amp * .8 * lp;
      o.T = T; o.U = up; o.S = Sd; o.x = o.bx + Sd[0] * sw + up[0] * uw; o.y = o.by + Sd[1] * sw + up[1] * uw; o.z = o.bz + Sd[2] * sw + up[2] * uw; const r = d.r * (.74 + .26 * sstep(0, .16, k)) * lerp(1, .1, Math.pow(sstep(.42, 1.02, k), 1.15)); o.r = o.r ? lerp(o.r, r, dt ? Math.min(1, dt * 5) : 1) : r; o.u = i * d.sp0 / d.r;
    }
  }
  function advance(d, want, sp, turn, dt, wig = 0, time = 0) { // steer the head in 3D, leaving a trail
    let g = nrm(sub(want, d.p)); if (wig) { const s = Math.sin(time * 2.7 + d.seed) * wig; g = nrm([g[0] - d.dir[2] * s, g[1] + Math.cos(time * 2.1 + d.seed) * wig * .3, g[2] + d.dir[0] * s]); }
    d.dir = turnTo(d.dir, g, turn * dt); d.v += (sp - d.v) * Math.min(1, dt * 5); const l = d.v * dt; d.p = mad(d.p, d.dir, l); d.s += l; const P = d.path, A = P[P.length - 1]; if (d.s - A[3] > .22) { P.push([...d.p, d.s]); const cut = d.s - (d.len0 + 9) * d.sp0 - 4; let k = 0; while (P[k + 1][3] < cut) k++; if (k > 40) P.splice(0, k); }
  }
  const next = (d, st) => { d.st = st; d.t = 0; d.did = false; }, free = (d) => { if (token === d) token = null; };
  const calm = (d, cd) => { free(d); next(d, 'roam'); d.cd = cd ?? d.rest; d.a = Math.atan2(d.p[2] - w.z, d.p[0] - w.x); };
  const splash = (d, x, z, big) => { puff(x, .5, z, d.r * 2.1, big ? 14 : 7, big ? 8 : 5); H.bits(big ? 26 : 12, x, .5, z, 0, 0, [[.55, .4, .28], [.72, .8, .4], [.98, .9, .7], [.4, .3, .25]], .5, .2, big ? 9 : 6, 1.6); if (big) { H.shake(.55); H.snd.slam(.75); } else H.shake(.18); };

  function think(d, dt, time, play) {
    d.t += dt; const dx = w.x - d.p[0], dz = w.z - d.p[2], dist = Math.hypot(dx, dz); let look = d.dir, jaw = .16 + .08 * Math.sin(time * 3 + d.seed), glow = 0;
    if (d.st === 'enter') {
      advance(d, [w.x, 4.2, w.z], d.sp * 1.45, 1.6, dt, .25, time); if (!d.roared && dist < 16) { d.roared = true; d.jawT = 1.1; H.roar(d); } if (dist < 8 || d.t > 4) calm(d, 1.3);
    } else if (d.st === 'roam') {
      const rad = 7.4, home = play ? w : { x: 0, z: 0 }, rr = play ? rad : 17; d.a += d.spin * dt * d.sp / rr; d.cd -= dt; const e = 3.5; advance(d, [clamp(home.x + Math.cos(d.a) * rr, -HX, HX), e + Math.sin(time * 1.35 + d.seed) * 1.25, clamp(home.z + Math.sin(d.a) * rr * .9, -HZ, HZ)], dist > 18 && play ? d.sp * 1.7 : d.sp, d.turn, dt, .5, time);
      if (play && d.cd <= 0 && !token && dist < 17) { token = d; const m = d.moves[d.turnN++ % d.moves.length]; if (m === 'dive') { next(d, 'rise'); d.mx = w.x; d.mz = w.z; H.warn('dive'); } else next(d, 'aim'); if (R() < .4) d.spin *= -1; }
    } else if (d.st === 'aim') {
      const far = 8.6, k = dist || 1; advance(d, [w.x - dx / k * far, 3.2, w.z - dz / k * far], d.sp * 1.15, d.turn * 1.5, dt); look = nrm([dx, -2, dz]);
      if ((Math.abs(dist - far) < 2.4 && d.t > .4) || d.t > 1.5) { next(d, 'inhale'); const l = Math.hypot(dx, dz) || 1; d.lx = dx / l; d.lz = dz / l; d.ox = d.p[0] + d.lx * 1.5; d.oz = d.p[2] + d.lz * 1.5; d.ll = 15; d.lw = 1.9; H.warn('fire'); H.snd.inhale(false); }
    } else if (d.st === 'inhale') {
      const T = .95; advance(d, [d.p[0] - d.lx * 3, 3.8, d.p[2] - d.lz * 3], 1.1, 1.2, dt); look = nrm([d.lx, -.42, d.lz]); glow = Math.min(1, d.t / T); jaw = .25 + glow * .5; marks.put(d.ox + d.lx * d.ll / 2, d.oz + d.lz * d.ll / 2, d.ll / 2, d.lw, Math.atan2(d.lz, d.lx), 1, d.t / T); if (d.t > T) { next(d, 'blow'); H.snd.fire(false); H.shake(.25); }
    } else if (d.st === 'blow') {
      const T = 1.1, k = clamp(d.t / .42), f = k * d.ll, m = 1; advance(d, [d.p[0] - d.lx * 4, 3.4, d.p[2] - d.lz * 4], .8, 1, dt); look = nrm([d.lx, -.5 + .2 * k, d.lz]); glow = 1; jaw = .95; marks.put(d.ox + d.lx * d.ll / 2, d.oz + d.lz * d.ll / 2, d.ll / 2, d.lw, Math.atan2(d.lz, d.lx), 2, k, clamp((T - d.t) * 5)); H.shake(.09, true);
      const mo = mouth(d), gx = d.ox + d.lx * 3.2, gz = d.oz + d.lz * 3.2, to = nrm([gx - mo[0], .3 - mo[1], gz - mo[2]]), cnt = Math.max(1, Math.round(dt * 300)); for (let i = 0; i < cnt; i++) { const s = 15 + R() * 9; flame(mo[0], mo[1], mo[2], to[0] * s + (R() - .5) * 3 * m, to[1] * s + (R() - .5) * 2, to[2] * s + (R() - .5) * 3 * m, 2.5 * m, 1.05 * m, .24 + R() * .16); const u = R() * f, v = (R() - .5) * 1.7 * d.lw; flame(d.ox + d.lx * u - d.lz * v, .15, d.oz + d.lz * u + d.lx * v, d.lx * (4 + R() * 6), 2.2 + R() * 4, d.lz * (4 + R() * 6), 1.9 * m, .95 * m, .26 + R() * .3); }
      for (let i = 0; i < 3; i++) { const u = R() * f; burn(d.ox + d.lx * u, d.oz + d.lz * u, d.lw * 1.15); } const px = w.x - d.ox, pz = w.z - d.oz, u = px * d.lx + pz * d.lz, v = -px * d.lz + pz * d.lx, sg = v < 0 ? -1 : 1; if (u > -1 && u < f && Math.abs(v) < d.lw * .92) H.hit(24, -d.lz * sg, d.lx * sg, 'fire'); if (d.t > T) next(d, 'spent');
    } else if (d.st === 'spent') { // out of breath: the head hangs low, and cuts near it count double
      advance(d, [d.p[0] + d.lx * 2, 1.6, d.p[2] + d.lz * 2], 1.6, 2, dt); look = nrm([d.lx, -.35 + Math.sin(time * 9) * .06, d.lz]); jaw = .4 + .12 * Math.sin(time * 9); if (R() < dt * 9) { const m = mouth(d); puff(m[0], m[1], m[2], .35, 1, .8); } if (d.t > 1.5) calm(d);
    } else if (d.st === 'rise') {
      const T = .85, l = dist || 1; if (d.t < .62) { const e = Math.min(1, dt * 7); d.mx += (w.x - d.mx) * e; d.mz += (w.z - d.mz) * e; } advance(d, [w.x - dx / l * 5, 10.5, w.z - dz / l * 5], d.sp * 1.7, 5, dt); jaw = .5; d.R = 2.5; marks.put(d.mx, d.mz, d.R, d.R, 0, 0, d.t / (T + .4)); if (d.t > T) next(d, 'dive');
    } else if (d.st === 'dive') {
      advance(d, [d.mx, -2.6, d.mz], 28, 17, dt); jaw = .85; marks.put(d.mx, d.mz, d.R, d.R, 0, 0, clamp(.7 + d.t)); if (d.p[1] < .3 || d.t > 1.2) { splash(d, d.p[0], d.p[2], true); burn(d.mx, d.mz, d.R * 1.25); const h = Math.hypot(w.x - d.mx, w.z - d.mz) || 1; if (h < d.R * .95) H.hit(30, (w.x - d.mx) / h, (w.z - d.mz) / h, 'dive'); next(d, 'under'); const a = Math.atan2(d.dir[2], d.dir[0]) + (R() - .5) * 1.6; d.ux = clamp(d.mx + Math.cos(a) * 10, -HX + 3, HX - 3); d.uz = clamp(d.mz + Math.sin(a) * 10, -HZ + 3, HZ - 3); }
    } else if (d.st === 'under') { advance(d, [d.ux, -2.4, d.uz], 12.5, 9, dt); if (d.t > .75) next(d, 'up'); }
    else if (d.st === 'up') { advance(d, [d.p[0] + d.dir[0] * 3, d.p[1] + 9, d.p[2] + d.dir[2] * 3], 12.5, 7, dt); jaw = .5; if (!d.did && d.p[1] > 0) { d.did = true; splash(d, d.p[0], d.p[2], false); } if (d.p[1] > 3.6 || d.t > 2.4) calm(d); }
    else if (d.st === 'flinch') { if (d.t < .1) d.v = Math.max(d.v, d.sp * 1.4); advance(d, [w.x + Math.cos(d.a) * 11, 5, w.z + Math.sin(d.a) * 10], d.sp * 1.5, 4, dt, .9, time); jaw = .9; if (d.t > .85) calm(d, 1.1); }
    else if (d.st === 'leave') { advance(d, [d.p[0] + d.dir[0] * 9, d.p[1] + 9, d.p[2] - 9], d.sp * 1.8, 2.4, dt, .3, time); jaw = .5; if (d.t > 4) d.gone = true; }
    if (d.jawT > 0) { d.jawT -= dt; jaw = 1; } const e = Math.min(1, dt * 9); d.jaw += (jaw - d.jaw) * Math.min(1, dt * 14); d.glow += (glow - d.glow) * e; d.F = turnTo(d.F, look, dt * 9); const q = dot([0, 1, 0], d.F); let up = [lerp(d.up[0], 0, e * .5), lerp(d.up[1], 1, e * .5), lerp(d.up[2], 0, e * .5)]; const m = dot(up, d.F); if (Math.abs(q) < .995) d.up = nrm([up[0] - d.F[0] * m, up[1] - d.F[1] * m, up[2] - d.F[2] * m]);
    if (R() < dt * 3) { const o = d.nodes[R() * d.nodes.length | 0]; if (o.y > 1) puff(o.x, o.y - o.r, o.z, d.r * .8, 1, .7); }
  }
  const HS = 1.12, mouth = (d) => { const s = d.r * HS, X = d.F, Y = d.up; return [d.p[0] + (X[0] * 3.4 - Y[0] * .3) * s, d.p[1] + (X[1] * 3.4 - Y[1] * .3) * s, d.p[2] + (X[2] * 3.4 - Y[2] * .3) * s]; };

  // ---------- drawing one dragon
  const jr = rng(4), J = Array.from({ length: 300 }, () => jr());
  function draw(d, dt, time) {
    const N = d.nodes, n = N.length, k = d.k, s = d.r * HS, low = (o) => o.y < -o.r - .4, C1 = TRIM[k], C2 = TRIM2[k], wt = (i) => Math.sin(time * 8 - i * .9 + d.seed);
    for (let i = 0; i < n - 1; i++) { const a = N[i], b = N[i + 1]; if (low(a) && low(b) || Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) > d.sp0 * 2.6) continue; const gl = d.glow * clamp(1 - Math.abs(i - (1 - d.glow) * 8) * .16); links.put(a, b, a.u, a.u + d.sp0 / d.r, k, 0, Math.max(a.fl, d.flash), gl, b.cut || a.cut ? (b.cut ? 1 : .0001) : 0); }
    for (let i = 1; i < n; i++) if (N[i].cut) { const o = N[i], l = o.r * 2.6; w.beams.put(o.x - o.S[0] * l, o.y + .2, o.z - o.S[2] * l, o.S[0] * l * 2, 0, o.S[2] * l * 2, .42, .45, .78, 1.05, 1); }
    if (N[0].y > -3 * d.r) heads.put([d.p[0] + d.F[0] * s * 1.1, d.p[1] + d.F[1] * s * 1.1, d.p[2] + d.F[2] * s * 1.1], s, d.F, d.up, d.jaw, k, 0, Math.max(N[0].fl, d.flash), d.glow, d.frozen ? .5 : 0);
    const X = d.F, Y = d.up, Z = crs(X, Y), hp = [d.p[0] + X[0] * s * 1.1, d.p[1] + X[1] * s * 1.1, d.p[2] + X[2] * s * 1.1], at = (x, y, z) => [hp[0] + (X[0] * x + Y[0] * y + Z[0] * z) * s, hp[1] + (X[1] * x + Y[1] * y + Z[1] * z) * s, hp[2] + (X[2] * x + Y[2] * y + Z[2] * z) * s], dr = (x, y, z) => [(X[0] * x + Y[0] * y + Z[0] * z) * s, (X[1] * x + Y[1] * y + Z[1] * z) * s, (X[2] * x + Y[2] * y + Z[2] * z) * s];
    if (d.p[1] > -.5) {
      // mane: flames of hair thrown back from cheeks and crown
      for (let i = 0; i < 46; i++) { const a = lerp(-.7, 3.84, J[i]), c = Math.cos(a), q = Math.sin(a), b = -.35 - J[i + 50] * 1.5, l = 1.7 + J[i + 100] * 1.5, p = at(b, q * .92 + .1, c * 1.12), e = dr(-l, q * .75 + wt(i) * .2, c * .85 + wt(i + 3) * .22); S.put(p[0], p[1], p[2], .62 * s, e[0], e[1], e[2], .5, ...(i % 4 ? C1 : C2), 1.25, J[i + 150]); }
      for (let i = 0; i < 9; i++) { const p = at(.2 + J[i] * 1.7, -.72 - d.jaw * (.25 + J[i] * .7), (J[i + 9] - .5) * .8), e = dr(-.7 - J[i], -.95 + wt(i) * .2, (J[i + 9] - .5) * .5); S.put(p[0], p[1], p[2], .34 * s, e[0], e[1], e[2], .5, ...(i % 3 ? C1 : C2), 1.25, J[i + 40]); }
      for (const q of [-1, 1]) for (let i = 0; i < 4; i++) { const p = at(.5 - i * .3, 1.1, q * (.8 + i * .06)), e = dr(-.9 - i * .15, .75 + wt(i) * .12, q * .35); S.put(p[0], p[1], p[2], .3 * s, e[0], e[1], e[2], .5, ...C1, 1.25, J[i + 60]); }
      // whiskers, long and slow
      d.whisk.forEach((W, h) => { const q = h ? 1 : -1; W[0] = at(2.7, .12, q * .72); if (Math.hypot(...sub(W[1], W[0])) > 9 * s) for (let i = 1; i < W.length; i++) W[i] = mad(W[0], X, -i * .3); const l = .74 * s; for (let i = 1; i < W.length; i++) { const u = i / W.length, sw = Math.sin(time * 5 - i * .8 + h * 2) * 2.4, o = W[i]; for (let j = 0; j < 3; j++) o[j] += (-X[j] * 2.6 + Z[j] * (q * 2.6 * (1 - u) + sw * .8) + (j === 1 ? .9 + Math.cos(time * 4 - i * .7) * 1.6 : 0)) * dt * s * 2; const e = nrm(sub(o, W[i - 1])); W[i] = mad(W[i - 1], e, l); if (W[i][1] < .1) W[i][1] = .1; B.put(W[i - 1], W[i], .1 * s * (1.08 - u), .1 * s * (1.0 - u), i % 2 ? C2 : [1, .9, .62], 2); } });
    }
    // crest along the back, and a tail like a torch
    for (let i = 2; i < n - 1; i++) { const o = N[i]; if (o.y < -.3) continue; for (let j = 0; j < 2; j++) { const b = N[i + 1], f = j * .5, h = o.r * (1.15 + .3 * wt(i * 2 + j)) * (i < 4 ? 1.25 : 1), e = [o.U[0] * h - o.T[0] * h * 1.15, o.U[1] * h - o.T[1] * h * 1.15, o.U[2] * h - o.T[2] * h * 1.15]; S.put(lerp(o.x, b.x, f) + o.U[0] * o.r * .92, lerp(o.y, b.y, f) + o.U[1] * o.r * .92, lerp(o.z, b.z, f) + o.U[2] * o.r * .92, o.r * .95, e[0], e[1], e[2], .5, ...((i + j) % 3 ? C1 : C2), 1.25, J[(i * 2 + j) % 200]); } }
    { const o = N[n - 1]; if (o.y > -.3) for (let i = 0; i < 12; i++) { const a = J[i] * 6.28, l = d.r * (2 + J[i + 20] * 2.2), c = Math.cos(a) * .55, q = Math.sin(a) * .55 + wt(i) * .18; S.put(o.x, o.y, o.z, d.r * .72, (-o.T[0] + o.S[0] * c + o.U[0] * q) * l, (-o.T[1] + o.S[1] * c + o.U[1] * q) * l, (-o.T[2] + o.S[2] * c + o.U[2] * q) * l, .5, ...(i % 3 ? C1 : C2), 1.25, J[i + 70]); } }
    // four clawed legs that paddle the air
    for (const [f, q, id] of [[.13, -1, 0], [.13, 1, 1], [.55, -1, 2], [.55, 1, 3]]) { const i = Math.round(f * d.len0); if (i > n - 4) continue; const o = N[i]; if (o.y < .1) continue; const sw = Math.sin(time * 4.4 + id * 1.9 + d.seed), r = d.r, L = (a, b, c) => [o.x + (o.T[0] * a + o.U[0] * b + o.S[0] * c * q) * r, o.y + (o.T[1] * a + o.U[1] * b + o.S[1] * c * q) * r, o.z + (o.T[2] * a + o.U[2] * b + o.S[2] * c * q) * r], h = L(0, -.25, .7), kn = L(-.75 + sw * .35, -1.0, 1.65), an = L(.55 + sw * .7, -1.75, 2.0); B.put(h, kn, .5 * r, .32 * r, LIMB[k], 2); B.put(kn, an, .31 * r, .2 * r, LIMB[k], 2); for (const c of [-.42, 0, .42]) { const m = L(1.05 + sw * .7, -1.95, 2.0 + c), e = L(1.5 + sw * .7, -2.35, 2.0 + c * 1.5); B.put(an, m, .15 * r, .13 * r, LIMB[k], 2); B.put(m, e, .12 * r, .02 * r, [1, .95, .82], 2); } for (let g = 0; g < 3; g++) { const e = mad([0, 0, 0], sub(kn, an), .4); S.put(kn[0], kn[1], kn[2], r * .6, e[0] - o.T[0] * r * 1.1, e[1] + (.2 + g * .3) * r, e[2] - o.T[2] * r * 1.1, .5, ...C1, 1.25, J[g + id * 5]); } }
  }

  // ---------- pieces that have come loose
  function loose(d, ns, delay, big, head) {
    const c = [0, 0, 0]; for (const o of ns) { c[0] += o.x / ns.length; c[1] += o.y / ns.length; c[2] += o.z / ns.length; } const a = Math.atan2(c[2] - w.z, c[0] - w.x) + (R() - .5);
    chunks.push({ k: d.k, c, ns: ns.map(o => ({ l: [o.x - c[0], o.y - c[1], o.z - c[2]], r: o.r, S: [...o.S], U: [...o.U], u: o.u })), v: [Math.cos(a) * (1 + R() * 2.5), 2.5 + R() * 2.5, Math.sin(a) * (1 + R() * 2.5)], w: [(R() - .5) * 3, (R() - .5) * 2, (R() - .5) * 3], q: new THREE.Quaternion(), t: -delay, T: 1.9 + R() * .5, big, d, head, night: 0, down: false, r: ns[ns.length >> 1].r }); if (chunks.length > 46) chunks.shift();
  }
  const copy = (o) => ({ ...o, S: [...o.S], U: [...o.U] });
  function sever(t, k) {
    const d = t.drag; t.held = false; d.pend = Math.max(0, d.pend - 1); if (d.dead) return; const N = d.nodes, i0 = N.indexOf(t.node), i = i0 < 0 ? N.length >> 1 : i0; t.node.cut = 0; const dmg = d.slab * (t.twice ? 2 : 1); stain.bloom(t.node.x, t.node.z, 2.9 * k);
    if (N.length - dmg <= d.min) { die(d, k); return; } const a = clamp(i - (dmg >> 1), 2, N.length - dmg - 1), out = N.slice(a, a + dmg + 1).map(copy); N.splice(a, dmg); for (let j = a; j < N.length; j++) N[j].off += dmg * d.sp0; loose(d, out, 0, false); for (const o of N) o.fl = .85; d.jawT = .8; H.snd.roar(.55, false, true); H.shake(.3);
    for (const o of [out[0], out[out.length - 1]]) { puff(o.x, o.y, o.z, d.r, 3, 3); H.bits(10, o.x, o.y, o.z, 0, 0, d.k === 1 ? [[1, .8, .3], [1, .95, .7]] : [[.9, .25, .12], [1, .85, .5]], .34, .16, 5, 1.2); } if (!d.pend) d.frozen = false; free(d); if (d.st !== 'leave') { next(d, 'flinch'); d.a = Math.atan2(d.p[2] - w.z, d.p[0] - w.x); } H.cut(d, false);
  }
  function die(d, k) {
    d.dead = true; free(d); const N = d.nodes, n = N.length, g = 4; N.forEach(o => { o.cut = 0; }); loose(d, [{ ...copy(N[0]), x: d.p[0], y: d.p[1], z: d.p[2] }], .02, true, { F: [...d.F], U: [...d.up], jaw: d.jaw }); for (let i = 0, j = 0; i < n - 1; i += g, j++) { const ns = N.slice(i, Math.min(n, i + g + 1)).map(copy); loose(d, ns, .05 + j * .055, false); stain.bloom(ns[0].x, ns[0].z, 3.8 * k, .1 + j * .055); }
    for (let i = 0; i < 4; i++) { const m = N[i * (n - 1) / 3 | 0]; puff(m.x, m.y, m.z, d.r * 1.5, 4, 5); } H.petals(34, d.p[0], d.p[1], d.p[2], d.k === 1 ? [[1, .82, .3], [1, .95, .7], [.9, .2, .1]] : [[.9, .25, .12], [1, .9, .7], [1, .6, .25]]); H.snd.roar(1, false, true); H.shake(.6); pearls.push({ p: [d.p[0], d.p[1], d.p[2]], v: [(R() - .5) * 3, 7, (R() - .5) * 3], t: 0 }); H.cut(d, true);
  }
  function stepChunks(dt) {
    for (let i = chunks.length - 1; i >= 0; i--) {
      const c = chunks[i]; c.t += dt; const on = c.t > 0;
      if (on) { c.v[1] -= 15 * dt; for (let j = 0; j < 3; j++) c.c[j] += c.v[j] * dt; const l = Math.hypot(...c.w); if (l > .01) { q5.setFromAxisAngle(v3.set(c.w[0] / l, c.w[1] / l, c.w[2] / l), l * dt); c.q.premultiply(q5); } const fl = c.r * .75; if (c.c[1] < fl) { c.c[1] = fl; if (!c.down) { c.down = true; H.snd.fall(4, 3 + (i % 8)); H.shake(c.big ? .3 : .16); puff(c.c[0], .4, c.c[2], c.r * 1.3, 3, 4); stain.bloom(c.c[0], c.c[2], c.big ? 4.6 : 3); for (let j = 0; j < 7; j++) { const a = R() * 6.28; fx.spike(c.c[0] + Math.cos(a) * c.r, c.c[2] + Math.sin(a) * c.r, Math.cos(a) * .7, .8, Math.sin(a) * .7, 1 + R() * 1.3, .4, .5, R() * .1); } } c.v[1] = Math.abs(c.v[1]) * .22; c.v[0] *= .55; c.v[2] *= .55; c.w = c.w.map(x => x * .5); } c.night = Math.min(1, c.t / .75); }
      const gone = clamp((c.t - c.T) / .45); if (gone >= 1) { for (let j = 0; j < 9; j++) { const a = R() * 6.28; fx.flake(c.c[0], .5 + R(), c.c[2], Math.cos(a) * 4, 2 + R() * 4, Math.sin(a) * 4, .6, .24, .7 + R() * .5); } chunks.splice(i, 1); continue; }
      const sc = 1 - gone * gone, wn = c.ns.map(o => { const l = rot(c.q, o.l); return { x: c.c[0] + l[0] * sc, y: c.c[1] + l[1] * sc, z: c.c[2] + l[2] * sc, r: o.r * sc, S: rot(c.q, o.S), U: rot(c.q, o.U), u: o.u }; });
      if (c.head) { const X = rot(c.q, c.head.F), Y = rot(c.q, c.head.U), s = c.d.r * HS * sc; heads.put([c.c[0] + X[0] * s * 1.1, c.c[1] + X[1] * s * 1.1, c.c[2] + X[2] * s * 1.1], s, X, Y, c.head.jaw, c.k, c.night, 0, 0, on ? 0 : .5); continue; }
      for (let j = 0; j < wn.length - 1; j++) links.put(wn[j], wn[j + 1], c.ns[j].u, c.ns[j].u + 1.24, c.k, c.night, 0, 0, on ? 0 : j === 0 ? 1 : 0); for (let j = 0; j < wn.length; j += 1) { const o = wn[j], nt = c.night, m = (a) => a.map((x, y) => lerp(x, [.16, .13, .3][y], nt)), T = crs(o.U, o.S), h = o.r * 1.1; S.put(o.x + o.U[0] * o.r * .9, o.y + o.U[1] * o.r * .9, o.z + o.U[2] * o.r * .9, o.r * .95, (o.U[0] - T[0]) * h, (o.U[1] - T[1]) * h, (o.U[2] - T[2]) * h, .5, ...m(TRIM[c.k]), 1.25, J[j]); }
    }
  }
  function stepRest(dt, time) {
    for (let i = puffs.length - 1; i >= 0; i--) { const p = puffs[i]; p.t += dt; const u = p.t / p.T; if (u >= 1) { puffs.splice(i, 1); continue; } const e = Math.exp(-dt * 2.6); p.vx *= e; p.vz *= e; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const r = p.r * Math.sin(Math.pow(u, .45) * 3.1416); if (p.y > -r) B.put([p.x, p.y, p.z], [p.x + p.r * .5, p.y - p.r * .1, p.z], r, r * .74, p.c, 2); }
    // the pearl each dragon guards
    for (let i = pearls.length - 1; i >= 0; i--) { const o = pearls[i]; o.t += dt; const g = clamp((o.t - .9) * 1.4); o.v[1] -= 13 * (1 - g) * dt; const to = [w.x - o.p[0], w.y + 1.7 - o.p[1], w.z - o.p[2]], l = Math.hypot(...to); for (let j = 0; j < 3; j++) { o.v[j] = lerp(o.v[j], to[j] / (l || 1) * 21, Math.min(1, dt * 9 * g)); o.p[j] += o.v[j] * dt; } if (o.p[1] < .6) { o.p[1] = .6; o.v[1] = Math.abs(o.v[1]) * .5; } B.put(o.p, o.p, .4, .4, [1, .99, .93], 3); const m = 1.1 + Math.sin(time * 14) * .2; w.beams.put(o.p[0] - m, o.p[1], o.p[2], m * 2, 0, 0, .55, 1, .85, .5, 1); w.beams.put(o.p[0], o.p[1] - m, o.p[2], 0, m * 2, 0, .55, 1, .85, .5, 1); if (R() < .6) fx.glow(o.p[0], o.p[1], o.p[2], -o.v[0] * .06, -o.v[1] * .06, -o.v[2] * .06, .2, .3, [1, .9, .55]); if (g > .5 && l < 1.3) { pearls.splice(i, 1); H.pearl(); } }
  }

  const api = {
    list, group, spawn, sever, chunks, pearls, puffs, links,
    get alive() { return list.filter(d => !d.dead && d.st !== 'leave'); },
    reset() { list.length = chunks.length = puffs.length = pearls.length = 0; token = null; },
    leave() { for (const d of list) if (!d.dead) { free(d); next(d, 'leave'); } },
    // everything the blade crossed in one frame; y is how high he is
    reach(x0, z0, x1, z1, y, rad, add) {
      const ex = x1 - x0, ez = z1 - z0, l2 = ex * ex + ez * ez || 1e-6; let n = 0;
      for (const d of list) { if (d.dead || d.frozen || d.st === 'leave') continue; const N = d.nodes; let best = -1, bd = 1e9; for (let i = 0; i < N.length - 1; i++) { const o = N[i]; if (o.y < -.4) continue; const k = clamp(((o.x - x0) * ex + (o.z - z0) * ez) / l2), px = o.x - x0 - ex * k, pz = o.z - z0 - ez * k, q = o.r + rad, dy = Math.abs(o.y - y - 1.6); if (px * px + pz * pz > q * q || dy > o.r + 1.7) continue; let near = false; for (let j = Math.max(0, i - 5); j <= Math.min(N.length - 1, i + 5); j++) if (N[j].cut) { near = true; break; } if (near) continue; const D = px * px + pz * pz + dy * .3; if (D < bd) { bd = D; best = i; } }
        if (best < 0) continue; const i = Math.max(1, best), o = N[i]; o.cut = 1; d.pend++; const twice = d.st === 'spent' && i < 7, t = { drag: d, node: o, twice, big: true, r: d.r, held: true, get x() { return o.x; }, get z() { return o.z; } }; d.fall = (d.pend === 1 ? 0 : d.fall) + d.slab * (twice ? 2 : 1); for (let j = Math.max(0, i - 3); j < Math.min(N.length, i + 4); j++) N[j].fl = .7; if (N.length - d.fall <= d.min) { d.frozen = true; } add(t, o, d); n++; }
      return n;
    },
    // which dragon is under the finger? (x, y in screen pixels)
    aim(x, y, project, slack) { let best = null, bd = 1e9; for (const d of list) { if (d.dead || d.st === 'leave') continue; d.nodes.forEach((o, i) => { if (o.y < -.2 || i > d.nodes.length - 3) return; const p = project(o.x, o.y, o.z), q = Math.hypot(p[0] - x, p[1] - y) - o.r * p[2]; if (q < slack && q + (i ? 0 : -6) < bd) { bd = q + (i ? 0 : -6); best = { d, o, i }; } }); } return best; },
    step(dt, time, play) {
      for (let i = list.length - 1; i >= 0; i--) { const d = list[i]; if (d.dead || d.gone) { free(d); list.splice(i, 1); continue; } d.flash = 0; if (!d.frozen) { think(d, dt, time, play); trail(d, dt, time); } draw(d, dt, time); }
      stepChunks(dt); stepRest(dt, time); links.flush(); heads.flush(); marks.flush(); B.flush(); S.flush(); S.n = 0;
    },
  };
  return api;
}
