// The ronin and the men who stand in his way. Every figure is posed from a few joints, built of soft capsules,
// topped with a woven hat; the ronin gets brush strokes for cloth on top of that.
import * as THREE from 'three';
import { rng, lerp, clamp, sstep } from './paint.js';
import { U, mat, caster } from './shared.js';
import { Strokes, INK } from './ink.js';

const dyn = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
const SQ = `
    #ifdef SHADOW
      w.xz += uSun * max(w.y, 0.); w.y = 0.;
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);`;
// ---------- capsules
export class Bodies {
  constructor(max) {
    this.max = max; const ball = new THREE.IcosahedronGeometry(1, 2), g = this.g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', ball.attributes.position); g.setAttribute('iA', this.A = dyn(max, 4)); g.setAttribute('iB', this.B = dyn(max, 4)); g.setAttribute('iC', this.C = dyn(max, 4)); this.u = { uMoon: { value: 0 } };
    const V = `attribute vec4 iA, iB, iC; varying float vL, vSt, vSh; varying vec3 vW; varying vec4 vC; void main() { vec3 ax = iB.xyz - iA.xyz; float L = max(length(ax), 1e-4), t = step(0., dot(position, ax / L)); vec3 w = mix(iA.xyz, iB.xyz, t) + position * mix(iA.w, iB.w, t); vL = dot(position, normalize(vec3(-.55, .8, .2))); vC = iC; vW = w; vSt = texture2D(uStain, wuv(iA.xz)).b; vSh = cloud(iA.xz); ${SQ} }`;
    const m = new THREE.Mesh(g, mat(V, INK + `uniform float uMoon; varying float vL, vSt, vSh; varying vec3 vW; varying vec4 vC; void main() { float n = texture2D(uNoise, vW.xz * .3 + vW.y * .2).b - .5; if (vC.w < .5) { vec3 k = inkCol(.34 + vL * .26 + n * .3, uMoon, vW.xz); gl_FragColor = vec4(k + vC.rgb, 1.); return; } if (vC.w > 2.5) { gl_FragColor = vec4(vC.rgb, 1.); return; } float l = smoothstep(-.12, .02, vL + n * .3); vec3 d = vC.rgb * mix(uShade * vec3(1.06, 1., .98), uLit, l * (1. - vSh * .8)); gl_FragColor = vec4(dusk(d, nightTint(vC.rgb) * mix(.9, 1.5, l), smoothstep(.35, 1., vSt) * (vC.w > 1.5 ? .3 : .8)), 1.); }`, this.u)); m.frustumCulled = false; this.group = new THREE.Group(); this.group.add(m, caster(g, V, this.u)); this.n = 0;
  }
  put(a, b, ra, rb, c, mode = 1) { const i = this.n * 4; if (this.n >= this.max) return; this.n++; const A = this.A.array, B = this.B.array, C = this.C.array; A[i] = a[0]; A[i + 1] = a[1]; A[i + 2] = a[2]; A[i + 3] = ra; B[i] = b[0]; B[i + 1] = b[1]; B[i + 2] = b[2]; B[i + 3] = rb; C[i] = c[0]; C[i + 1] = c[1]; C[i + 2] = c[2]; C[i + 3] = mode; }
  flush() { this.g.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; this.n = 0; }
}
// ---------- hats: wide woven cones
class Hats {
  constructor(max) {
    this.max = max; const l = new THREE.LatheGeometry([[0, 1], [.1, .95], [.4, .6], [.72, .27], [1, 0]].map(p => new THREE.Vector2(...p)), 40), g = this.g = new THREE.InstancedBufferGeometry(); g.index = l.index; g.setAttribute('position', l.attributes.position); g.setAttribute('iA', this.A = dyn(max, 4)); g.setAttribute('iB', this.B = dyn(max, 4)); g.setAttribute('iC', this.C = dyn(max, 4)); this.n = 0;
    const V = `attribute vec4 iA, iB, iC; varying vec3 vP, vW, vN; varying vec4 vC; varying float vSt, vSh; void main() { vec3 Y = normalize(iB.xyz), X = normalize(cross(Y, vec3(0., 0., 1.))), Z = cross(X, Y), p = position; vP = p; vec3 w = iA.xyz + (X * p.x + Z * p.z) * iA.w + Y * p.y * iB.w; float r = length(p.xz); vN = normalize((X * p.x + Z * p.z) / max(r, .001) * iB.w + Y * iA.w * mix(1., .75, r)); vC = iC; vW = w; vSt = texture2D(uStain, wuv(iA.xz)).b; vSh = cloud(iA.xz); ${SQ} }`;
    const m = new THREE.Mesh(g, mat(V, `varying vec3 vP, vW, vN; varying vec4 vC; varying float vSt, vSh; void main() { float r = length(vP.xz), a = atan(vP.z, vP.x) / 6.2832; vec3 c = vC.rgb; if (gl_FrontFacing) { c *= vec3(.34, .27, .3); gl_FragColor = vec4(c, 1.); return; }
      float rib = abs(fract(a * 26.) - .5) * 2., ring = abs(fract(r * 7.5 + step(.5, fract(a * 13.)) * .5) - .5) * 2.; if (vC.w < .5) { c *= .9 + .16 * smoothstep(.2, .5, ring); c *= 1. - .3 * smoothstep(.8, .95, rib) * smoothstep(.1, .3, r); c *= mix(1., .7, smoothstep(.93, .95, r)); } else c *= mix(1., .55, smoothstep(.93, .95, r)); c *= mix(.72, 1., smoothstep(.07, .12, r));
      if (vC.w < .5) c = mix(c, vec3(.9, .2, .12) * (c.r / .93), uSumi); float n = texture2D(uNoise, vW.xz * .4).b - .5, l = smoothstep(.36, .52, dot(normalize(vN), normalize(vec3(-.62, .7, .3))) + n * .16); vec3 d = c * mix(uShade * vec3(1.12, 1.02, .96), uLit * 1.04, l * (1. - vSh * .7));
      gl_FragColor = vec4(dusk(d, nightTint(c) * mix(1., 1.7, l), smoothstep(.35, 1., vSt) * (vC.w < .5 ? .3 : .8)), 1.); }`, {}, { side: 2 })); m.frustumCulled = false; this.group = new THREE.Group(); this.group.add(m, caster(g, V));
  }
  put(p, r, ax, h, c, kind = 0) { const i = this.n * 4; if (this.n >= this.max) return; this.n++; this.A.array.set([p[0], p[1], p[2], r], i); this.B.array.set([ax[0], ax[1], ax[2], h], i); this.C.array.set([c[0], c[1], c[2], kind], i); }
  flush() { this.g.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; this.n = 0; }
}
// ---------- the banners on their backs
class Flags {
  constructor(max) {
    this.max = max; const q = new THREE.PlaneGeometry(1, 1, 5, 3); q.translate(.5, 0, 0); const g = this.g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); for (const k of ['iA', 'iB', 'iC']) g.setAttribute(k, this[k] = dyn(max, 4)); this.n = 0;
    const V = `attribute vec4 iA, iB, iC; varying vec2 vUv; varying float vSt, vK; varying vec3 vW; void main() { vec3 n = normalize(cross(iB.xyz, iC.xyz)); float f = sin(uTime * 7. - uv.x * 5. + iA.w * 9.) * .1 * uv.x; vec3 w = iA.xyz + iB.xyz * position.x + iC.xyz * position.y + n * f; vUv = uv; vK = cos(uTime * 7. - uv.x * 5. + iA.w * 9.) * uv.x; vW = w; vSt = texture2D(uStain, wuv(iA.xz)).b; ${SQ} }`;
    const m = new THREE.Mesh(g, mat(V, `varying vec2 vUv; varying float vSt, vK; varying vec3 vW; void main() { float n = texture2D(uNoise, vW.xy * .5).b - .5, r = length((vUv - vec2(.5, .58)) * vec2(1., 1.75)); vec3 c = mix(vec3(.99, .96, .89), vec3(.86, .2, .13), smoothstep(.33, .31, r)); c = mix(c, vec3(.86, .2, .13), step(.93, vUv.y) + step(vUv.y, .05)); vec3 d = c * mix(uLit, uShade * 1.25, smoothstep(.15, .3, vK + n * .4)); gl_FragColor = vec4(dusk(d, nightTint(c) * 1.4, smoothstep(.35, 1., vSt) * .8), 1.); }`, {}, { side: 2 })); m.frustumCulled = false; this.group = new THREE.Group(); this.group.add(m, caster(g, V));
  }
  put(p, a, b, s) { const i = this.n * 4; if (this.n >= this.max) return; this.n++; this.iA.array.set([...p, s], i); this.iB.array.set([...a, 0], i); this.iC.array.set([...b, 0], i); }
  flush() { this.g.instanceCount = this.n; this.iA.needsUpdate = this.iB.needsUpdate = this.iC.needsUpdate = true; this.n = 0; }
}
// ---------- light: soft additive beams, for the blade and for the line a cut leaves in the air
export class Beams {
  constructor(max) {
    this.max = max; const q = new THREE.PlaneGeometry(1, 1, 6, 1); q.translate(.5, 0, 0); const g = this.g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); g.setAttribute('iA', this.A = dyn(max, 4)); g.setAttribute('iB', this.B = dyn(max, 4)); g.setAttribute('iC', this.C = dyn(max, 4)); this.n = 0;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: 2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: `attribute vec4 iA, iB, iC; varying vec2 vUv; varying vec4 vC; varying float vK; void main() { vec3 D = iB.xyz, P = iA.xyz, V = normalize(cameraPosition - P), S = cross(D, V); S /= max(length(S), 1e-4); vec3 w = P + D * uv.x + S * (uv.y - .5) * iA.w; vUv = uv; vC = iC; vK = iB.w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); gl_Position.z -= .004 * gl_Position.w; }`,
      fragmentShader: `uniform float uSumi; varying vec2 vUv; varying vec4 vC; varying float vK; void main() { float y = abs(vUv.y - .5) * 2., x = abs(vUv.x - .5) * 2., t = mix(pow(1. - x, .5), 1. - smoothstep(.86, 1., x), vK), g = exp(-y * y * 9.) * (1. - y) * t, k = smoothstep(.16 * t, .05 * t, y); vec3 c = vC.rgb * g * .8 + vec3(1.) * k; float a = clamp(g * .35 + k, 0., 1.); c = mix(c, vec3(k), uSumi); gl_FragColor = vec4(c, mix(a, k, uSumi)) * vC.a; }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8;
  }
  put(x, y, z, dx, dy, dz, w, r, g, b, a, flat = 0) { const i = this.n * 4; if (this.n >= this.max) return; this.n++; this.A.array.set([x, y, z, w], i); this.B.array.set([dx, dy, dz, flat], i); this.C.array.set([r, g, b, a], i); }
  flush() { this.g.instanceCount = this.n; this.A.needsUpdate = this.B.needsUpdate = this.C.needsUpdate = true; this.n = 0; }
}
// ---------- the sweep of the blade: a crescent of light that closes from the tail
export class Arcs {
  constructor(max = 24) {
    this.max = max; this.live = []; const q = new THREE.PlaneGeometry(1, 1, 30, 2), g = this.g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv); for (const k of ['iO', 'iU', 'iV', 'iK']) g.setAttribute(k, this[k] = dyn(max, 4));
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: U, transparent: true, depthWrite: false, side: 2, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: `attribute vec4 iO, iU, iV, iK; varying vec2 vUv; varying vec4 vK; void main() { float a = mix(iU.w, iV.w, uv.x), w = iK.z * pow(max(0., sin(3.1416 * pow(uv.x, .7))), .8); vec3 p = iO.xyz + (iU.xyz * cos(a) + iV.xyz * sin(a)) * iO.w * (1. - w * (1. - uv.y)); vUv = uv; vK = iK; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_Position.z -= .003 * gl_Position.w; }`,
      fragmentShader: `uniform sampler2D uNoise; uniform float uSumi; varying vec2 vUv; varying vec4 vK; void main() { float n = texture2D(uNoise, vec2(vUv.x * .22 + vK.w, vUv.y * .5 + vK.w)).b, n2 = texture2D(uNoise, vec2(vUv.x * .1 + vK.w, vUv.y * 1.6)).b, open = smoothstep(vK.x * 1.5 - .5, vK.x * 1.5 - .1, vUv.x + (n - .5) * .3), y = vUv.y; float a = smoothstep(.02, .3, y + (n2 - .5) * .5) * open * (1. - vK.x * vK.x); vec3 c = mix(vec3(.24, .5, 1.), vec3(.66, .9, 1.), smoothstep(.15, .6, y)); c = mix(c, vec3(1.), smoothstep(.62, .82, y + (n2 - .5) * .3)); c = mix(c, vec3(1.), uSumi); a *= mix(.55, 1., smoothstep(.3, .7, y)); gl_FragColor = vec4(c * a, a * mix(.75, 1., y)); }` })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 7;
  }
  add(o, u, v, R, a0, a1, width, life) { if (this.live.length >= this.max) this.live.shift(); this.live.push({ o, u, v, R, a0, a1, width, life, age: 0, s: Math.random() }); }
  step(dt) { const L = this.live; for (let i = L.length - 1; i >= 0; i--) if ((L[i].age += dt) > L[i].life) L.splice(i, 1); L.forEach((a, i) => { const j = i * 4; this.iO.array.set([...a.o, a.R], j); this.iU.array.set([...a.u, a.a0], j); this.iV.array.set([...a.v, a.a1], j); this.iK.array.set([a.age / a.life, 0, a.width, a.s], j); }); this.g.instanceCount = L.length; for (const k of ['iO', 'iU', 'iV', 'iK']) this[k].needsUpdate = true; }
}

// ---------- a scarf: one long ribbon of paint that follows a dragged chain
class Ribbon {
  constructor(n) {
    this.n = n; const g = this.g = new THREE.BufferGeometry(), ix = []; this.p = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.t = new THREE.BufferAttribute(new Float32Array(n * 6), 3); this.p.setUsage(THREE.DynamicDrawUsage); this.t.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n - 1; i++) { const a = i * 2; ix.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(ix); g.setAttribute('position', this.p); g.setAttribute('aT', this.t);
    const V = `attribute vec3 aT; varying vec3 vT, vW; varying float vSt, vSh; void main() { vec3 w = position; vT = aT; vW = w; vSt = texture2D(uStain, wuv(w.xz)).b; vSh = cloud(w.xz); ${SQ} }`, FS = `varying vec3 vT, vW; varying float vSt, vSh; void main() { float n = texture2D(uNoise, vec2(vT.x * .16, vT.y * .75)).b, e = abs(vT.y * 2. - 1.); if (vT.x > .86 + n * .16 || e > 1.02 - (n - .4) * .3 * smoothstep(.2, 1., vT.x)) discard;
      #ifdef SHADOW
        gl_FragColor = vec4(1.);
      #else
        vec3 c = mix(vec3(.6, .08, .09), vec3(.9, .18, .09), smoothstep(-.3, -.1, vT.z + (n - .5) * .7)); c = mix(c, vec3(1., .42, .2), smoothstep(.42, .55, vT.z + (n - .5) * .8)); gl_FragColor = vec4(dusk(c * mix(uLit, uShade * 1.15, vSh), c * vec3(.86, .82, 1.), smoothstep(.35, 1., vSt)), 1.);
      #endif
    }`;
    this.mesh = new THREE.Mesh(g, mat(V, FS, {}, { side: 2 })); this.mesh.frustumCulled = false; this.sh = caster(g, V, {}, {}, FS);
  }
  // chain: world points; w0 -> w1 widths; roll: how the cloth turns along its length
  set(chain, w0, w1, roll, off = 0) {
    const N = this.n, m = chain.length - 1, P = this.p.array, T = this.t.array, at = (u) => { const q = Math.min(m - 1e-4, u * m), i = q | 0, f = q - i, a = chain[Math.max(0, i - 1)], b = chain[i], c = chain[i + 1], d = chain[Math.min(m, i + 2)], h = (A, B, C, D) => .5 * (2 * B + (C - A) * f + (2 * A - 5 * B + 4 * C - D) * f * f + (3 * B - A - 3 * C + D) * f * f * f); return [h(a.x, b.x, c.x, d.x), h(a.y, b.y, c.y, d.y), h(a.z, b.z, c.z, d.z)]; }; let p = at(0);
    for (let i = 0; i < N; i++) { const u = i / (N - 1), q = at(Math.min(1, u + 1 / N)), dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dz) || 1, a = roll(u), sx = -dz / l * Math.cos(a), sy = Math.sin(a), sz = dx / l * Math.cos(a), w = lerp(w0, w1, u) * Math.min(1, .45 + u * 4) * .5, o = off * u; for (const k of [0, 1]) { const j = (i * 2 + k) * 3, s = k ? w : -w; P[j] = p[0] + sx * s; P[j + 1] = Math.max(.05, p[1] + sy * s - o); P[j + 2] = p[2] + sz * s; T[j] = u; T[j + 1] = k; T[j + 2] = Math.cos(a) * .7 + (k ? .1 : -.1) - Math.sin(a) * .35 * Math.sign(sx || 1); } p = q; }
    this.p.needsUpdate = this.t.needsUpdate = true;
  }
}

// ---------- poses. x forward, y up, z to his right.
//            hip y,x  bend twist  right hand        left hand         sword yaw,pitch  left foot        right foot       head
const POSE = {
  kneel:  [.5, -.06, .46, -.1,  .5, .98, .06,   .44, 1.04, -.06,  .1, -1.42,   .42, 0, -.2,  -.5, .04, .2,  .5],
  rest:   [.92, 0, .05, -.08,  .10, .86, .33,   .17, 1.0, -.25,  .4, -.5,   .10, 0, -.14,  -.08, 0, .16,  0],
  ready:  [.83, -.04, .12, .42,  .30, .98, .40,   .14, .99, -.27,  .62, -.36,   .40, 0, -.17,  -.36, 0, .26,  -.3],
  run:    [.82, 0, .66, .12,  -.30, .92, .40,   -.02, .96, -.30,  2.72, .1,   0, 0, -.12,  0, 0, .12,  0],
  dash:   [.62, .06, .98, -.35,  -.26, .84, .46,   .1, .84, -.3,  2.86, .06,   .66, .04, -.12,  -.8, .14, .16,  .1],
  after:  [.56, -.06, .42, .85,  .06, .98, .68,   .06, .9, -.3,  1.62, .13,   .60, 0, -.24,  -.58, 0, .34,  -.5],
  guard:  [.70, -.02, .2, -.3,  .34, 1.02, .02,   .16, .96, -.25,  .2, .2,   .40, 0, -.2,  -.44, 0, .26,  0],
  raise:  [.80, -.02, -.08, .3,  .12, 1.52, .16,   .2, 1.4, .02,  2.9, .95,   .34, 0, -.16,  -.32, 0, .22,  0],
  strike: [.60, .1, .8, -.3,  .62, .8, .02,   .5, .8, -.06,  -.12, -.32,   .66, 0, -.16,  -.6, .05, .2,  0],
  hurt:   [.74, -.12, -.5, .5,  -.1, 1.25, .62,   .1, 1.2, -.6,  1.9, .6,   .34, 0, -.2,  -.4, 0, .26,  .4],
};
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const bone = (a, b, la, lb, hx, hy, hz) => { let dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], d = Math.hypot(dx, dy, dz) || .01; const m = (la + lb) * .995; if (d > m) { const k = m / d; dx *= k; dy *= k; dz *= k; d = m; } const k = clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1), h = Math.sqrt(1 - k * k) * la, ux = dx / d, uy = dy / d, uz = dz / d, q = hx * ux + hy * uy + hz * uz; let nx = hx - ux * q, ny = hy - uy * q, nz = hz - uz * q; const n = Math.hypot(nx, ny, nz) || 1; return [[a[0] + ux * la * k + nx / n * h, a[1] + uy * la * k + ny / n * h, a[2] + uz * la * k + nz / n * h], [a[0] + dx, a[1] + dy, a[2] + dz]]; };
export function buildCast() {
  const B = new Bodies(460), H = new Hats(28), F = new Flags(20), S = new Strokes(1500), beams = new Beams(260), arcs = new Arcs(), ribs = [new Ribbon(40), new Ribbon(34)], group = new THREE.Group(); for (const r of ribs) group.add(r.mesh, r.sh); group.add(B.group, H.group, F.group, S.group, beams.mesh, arcs.mesh);
  const SKIN = [.86, .62, .48], TABI = [.95, .92, .86];
  // draw one figure; hands back the few points other things hang from
  function figure(o, p, C) {
    const s = o.size, ch = Math.cos(o.h), sh = Math.sin(o.h), cl = Math.cos(o.lean || 0), sl = Math.sin(o.lean || 0), y0 = o.y || 0;
    const W = (v) => { const y = v[1] * cl - v[2] * sl, z = v[2] * cl + v[1] * sl; return [o.x + (v[0] * ch - z * sh) * s, y0 + y * s, o.z + (v[0] * sh + z * ch) * s]; }, D = (x, y, z) => { const Y = y * cl - z * sl, Z = z * cl + y * sl; return [(x * ch - Z * sh) * s, Y * s, (x * sh + Z * ch) * s]; };
    const [hy, hx, bd, tw] = p, sb = Math.sin(bd), cb = Math.cos(bd), ct = Math.cos(tw), st = Math.sin(tw), hip = [hx, hy, 0], waist = [hx + sb * .16, hy + cb * .16, 0], chest = [hx + sb * .4, hy + cb * .4, 0], neck = [hx + sb * .56, hy + cb * .56, 0], hb = bd * .45, head = [neck[0] + Math.sin(hb) * .15 + .02, neck[1] + Math.cos(hb) * .15, 0];
    const at = (u, z) => [chest[0] + sb * u - st * z, chest[1] + cb * u, ct * z], shR = at(.07, .2), shL = at(.07, -.2);
    const [elR, haR] = bone(shR, [p[4], p[5], p[6]], .32, .31, -.5, -.6, .7), [elL, haL] = bone(shL, [p[7], p[8], p[9]], .32, .31, -.5, -.6, -.7), [knL, anL] = bone([hx, hy - .02, -.1], [p[12], p[13] + .09, p[14]], .47, .46, 1, .1, -.12), [knR, anR] = bone([hx, hy - .02, .1], [p[15], p[16] + .09, p[17]], .47, .46, 1, .1, .12);
    const c1 = C.robe, c2 = C.leg, m = C.mode, lg = C.slim || 1, w = (a, b, ra, rb, c, md = m) => B.put(W(a), W(b), ra * s, rb * s, c, md);
    w(hip, waist, .165, .15, c2); w(waist, chest, .16, .2, c1); w(chest, at(.1, 0), .19, .13, c1); w(shR, shL, .1, .1, c1); w(neck, head, .07, .112, C.face, 1);
    for (const [a, e, h] of [[shR, elR, haR], [shL, elL, haL]]) { w(a, e, .095, .1, c1); w(e, mix3(e, h, .86), .105, .135, c1); w(h, h, .05, .05, SKIN, 1); }
    for (const [z, k, a] of [[-.1, knL, anL], [.1, knR, anR]]) { w([hx, hy - .02, z], k, .14, .14 * lg, c2); w(k, [a[0], a[1] + .09, a[2]], .14 * lg, C.slim ? .085 : .17, c2); w(a, [a[0] + .15, Math.max(.05, a[1] - .05), a[2]], .055, .045, TABI, 1); }
    // sword and scabbard
    const yw = p[10], pt = p[11], sd = [Math.cos(pt) * Math.cos(yw), Math.sin(pt), Math.cos(pt) * Math.sin(yw)], mouth = [hx + .2 + sb * .1, hy + .12, -.22], tail = [hx - .78, hy + .02 + sb * .28 - (C.low || 0), -.36]; w(mouth, tail, .032, .026, C.sheath, 1);
    const ha = o.gripped ? [mouth[0] + .1, mouth[1] + .02, mouth[2] + .01] : haR, hd = o.gripped ? [.96, .18, .14] : sd; if (!o.noSword) w([ha[0] - hd[0] * (o.gripped ? 0 : .1), ha[1] - hd[1] * (o.gripped ? 0 : .1), ha[2] - hd[2] * (o.gripped ? 0 : .1)], [ha[0] + hd[0] * .14, ha[1] + hd[1] * .14, ha[2] + hd[2] * .14], .026, .026, C.grip, 2);
    const hk = [Math.sin(hb * .8) + (p[18] * .0), Math.cos(hb * .8), (o.nod || 0)], ax = D(...hk), al = Math.hypot(...ax), hp = W([head[0] - hk[0] * .0, head[1] + .035, 0]); H.put(hp, C.hatR * s, [ax[0] / al, ax[1] / al, ax[2] / al], C.hatH * s, C.hat, C.hatKind || 0);
    return { W, D, hip, waist, chest, neck, head, shR, shL, elR, elL, haR, haL, knL, knR, anL, anR, sd, mouth, tail, at, hat: hp, hatAx: ax };
  }
  // ---------- the ronin
  const me = { robe: [0, 0, 0], leg: [.012, .016, .04], face: [.16, .12, .15], sheath: [.13, .09, .13], grip: [.86, .2, .11], hat: [.93, .76, .44], hatR: .55, hatH: .32, mode: 0 }, RED = [.88, .17, .09], RED2 = [.96, .36, .14], STRAW = [.95, .8, .5];
  const cur = [...POSE.ready], tgt = [...POSE.ready], scarf = Array.from({ length: 12 }, () => new THREE.Vector3()), v = new THREE.Vector3(), r0 = rng(9), JIT = Array.from({ length: 400 }, () => r0()), L = new THREE.Vector3(-.55, .8, .2).normalize();
  const w = { group, x: 0, y: 0, z: 0, h: 0, lean: 0, size: 1.5, run: 0, ph: 0, pose: 'ready', k: 14, sl: 1, side: 1, blade: 1, hot: 0, sh: 0, gripped: false, moon: 0, tip: [0, 0, 0], grip: [0, 0, 0], B, H, S, beams, arcs, POSE, figure, F };
  w.slash = (side) => { w.sl = 0; w.side = side; };
  w.reset = () => { cur.splice(0, cur.length, ...POSE[w.pose]); w.sl = 1; w.sh = 0; const c = Math.cos(w.h), s = Math.sin(w.h); scarf.forEach((p, i) => p.set(w.x - c * (.2 + i * .2) * w.size, (1.36 - i * .02) * w.size, w.z - s * (.2 + i * .2) * w.size)); };
  w.update = (dt, time) => {
    const P = POSE[w.pose], k = 1 - Math.exp(-dt * w.k); for (let i = 0; i < 19; i++) { tgt[i] = P[i]; cur[i] += (P[i] - cur[i]) * k; }
    const p = [...cur], rn = w.pose === 'run' ? w.run : 0, s = w.size, br = Math.sin(time * 1.8) * .012 * (1 - rn);
    p[0] += br; p[5] += br * 1.6; p[8] += br;
    if (rn > .02) { for (const [j, th] of [[12, w.ph], [15, w.ph + Math.PI]]) { p[j] = lerp(p[j], Math.cos(th) * .56 + .05, rn); p[j + 1] = Math.max(0, -Math.sin(th)) * .5 * rn; } p[0] += Math.sin(w.ph * 2 + .8) * .035 * rn; p[3] += Math.cos(w.ph) * .16 * rn; p[8] += Math.cos(w.ph) * .05 * rn; }
    if (w.sl < 1) { w.sl = Math.min(1, w.sl + dt / .19); const e = 1 - Math.pow(1 - w.sl, 2.4), y = lerp(-2.3, 2.3, e) * w.side, q = Math.min(1, (1 - w.sl) * 3); p[4] = lerp(p[4], Math.cos(y * .62) * .52, q); p[6] = lerp(p[6], Math.sin(y * .62) * .5, q); p[5] = lerp(p[5], 1.04, q); p[10] = q < 1 ? lerp(p[10], y, q) : y; p[11] = lerp(p[11], .05, q); p[3] = lerp(p[3], y * .3, q); }
    // sliding the blade home: hand comes back to the mouth of the scabbard, blade pointing down it
    let shown = 1; if (w.sh > 0) { const q = w.sh, a = sstep(0, .42, q), b = sstep(.42, 1, q), mx = p[1] + .2, my = p[0] + .14, far = lerp(.86, .1, b), dx = .955, dy = .12, dz = .15; p[4] = lerp(p[4], mx + dx * far, a); p[5] = lerp(p[5], my + dy * far, a); p[6] = lerp(p[6], -.22 + dz * far, a); let yw = p[10]; if (yw < 0) yw += 6.283; p[10] = lerp(yw, Math.PI + .1, a); p[11] = lerp(p[11], -.12, a); shown = 1 - b; }
    w.gripped = !w.blade; const f = figure(w, p, me); B.u.uMoon.value = S.u.uMoon.value = w.moon;
    // ---- cloth, in strokes
    const beat = Math.floor(time * 14), wind = Math.min(1, w.run * .9 + (w.pose === 'dash' ? 1 : 0)), jit = (i) => JIT[(i * 7 + beat * 3) % 400] - .5, fl = (i) => Math.sin(time * 9 - i * 1.3) * .5 + Math.sin(time * 5.3 + i) * .5;
    const put = (a, d, wd, tone, c, mode, i) => { const q = f.W(a), e = f.D(d[0], d[1], d[2]); S.put(q[0], q[1], q[2], wd * s, e[0], e[1], e[2], tone, c ? c[0] : 0, c ? c[1] : 0, c ? c[2] : 0, mode, JIT[i % 400]); };
    const lit = (x, y, z) => { const e = f.D(x, y, z); return .47 + (e[0] * L.x + e[1] * L.y + e[2] * L.z) / s * .24; };
    let n = 0; for (const [a, b, sd] of [[f.knL, f.anL, -1], [f.knR, f.anR, 1]]) { const hp = [f.hip[0], f.hip[1], sd * .1]; for (let i = 0; i < 26; i++, n++) { const an = JIT[n] * 6.283, t = JIT[n + 60] * .9, u = t < .5 ? mix3(hp, a, t * 2) : mix3(a, b, t * 2 - 1), R = .13 + t * .03, nx = Math.cos(an), nz = Math.sin(an), dn = t < .5 ? [a[0] - hp[0], a[1] - hp[1], a[2] - hp[2]] : [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...dn) || 1, len = .34 + JIT[n + 9] * .2; put([u[0] + nx * R, u[1], u[2] + nz * R], [dn[0] / l * len + nx * .06 - wind * (.1 + t * .22) * (1 + fl(n) * .3), dn[1] / l * len + jit(n) * .05, dn[2] / l * len + nz * .08], .13, lit(nx, .15, nz) + (JIT[n + 20] - .5) * .22, null, 0, n); } }
    // coat tails, open at the front
    for (let i = 0; i < 26; i++, n++) { const an = lerp(1.0, 5.28, i / 25), nx = Math.cos(an), nz = Math.sin(an), len = .62 + JIT[n] * .3, y = f.waist[1] + .02; put([f.waist[0] + nx * .16, y, nz * .19], [nx * .16 - wind * (.5 + JIT[n + 5] * .35), -len * (1 - wind * .62) + wind * fl(i) * .12, nz * (.2 + wind * .1) + fl(i + 3) * .04 * (1 + wind)], .19, lit(nx, .2, nz) + (JIT[n + 20] - .5) * .2, null, 0, n); }
    for (let i = 0; i < 24; i++, n++) { const an = i / 24 * 6.283, nx = Math.cos(an), nz = Math.sin(an), u = -.02 + JIT[n] * .14, q = f.at(u, 0); put([q[0] + nx * .19 * Math.cos(cur[2]), q[1] - nx * .1 * Math.sin(cur[2]), nz * .2], [f.waist[0] - q[0] + nx * .0, (f.waist[1] - q[1]) * 1.15, -nz * .03], .14, lit(nx, .35, nz) + (JIT[n + 20] - .5) * .2, null, 0, n); }
    for (const [e, h, q, sd] of [[f.elR, f.haR, f.shR, 1], [f.elL, f.haL, f.shL, -1]]) {
      for (let i = 0; i < 15; i++, n++) { const t = JIT[n], u = mix3(e, h, t * .75), an = JIT[n + 30] * 6.283, nx = Math.cos(an), ny = Math.sin(an), len = .28 + JIT[n + 11] * .16; put([u[0] + nx * .09, u[1] + ny * .06, u[2]], [(h[0] - e[0]) * .5 - wind * .22, (h[1] - e[1]) * .5 - len * (1 - wind * .5), (h[2] - e[2]) * .5 + jit(n) * .08], .15, lit(nx, ny + .3, sd * .4) + (JIT[n + 20] - .5) * .2, null, 0, n); }
      // layered shoulder guard, laced in red
      for (let j = 0; j < 4; j++) { const y = q[1] + .1 - j * .078, z = q[2] + sd * (.07 + j * .036); for (let i = 0; i < 2; i++, n++) put([q[0] - .17 + i * .02, y, z], [.36, .0, 0], .11, .62 - j * .07 + i * .1, null, 0, 40 + j); put([q[0] - .15, y - .035, z + sd * .022], [.31, 0, 0], .034, .5, j % 2 ? RED2 : RED, 1.25, 7 + j); }
    }
    // sash, and the scarf wound round his neck
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283, c = Math.cos(a), q = Math.sin(a); put([f.waist[0] + c * .18, f.waist[1] - .03, q * .2], [-q * .17, jit(i) * .02, c * .17], .1, .5, i % 3 ? RED : RED2, 1.25, i); put([f.neck[0] + c * .13, f.neck[1] - .03, q * .14], [-q * .13, 0, c * .13], .13, .5, i % 3 ? RED : RED2, 1.25, i + 3); }
    for (const q of [-1, 1]) put([f.waist[0] - .16, f.waist[1] - .04, q * .07], [-.12 - wind * .4, -.42 * (1 - wind * .6) + fl(q * 3) * .06, q * .08 + fl(q) * .05], .085, .5, RED, 1.25, 12 + q);
    { const c = f.W(f.neck), b = f.D(-.16, .02, 0); v.set(c[0] + b[0], c[1] + b[1], c[2] + b[2]); if (scarf[0].distanceToSquared(v) > 16) scarf.forEach((q, i) => q.copy(v).addScaledVector(new THREE.Vector3(...b), i)); scarf[0].copy(v); const bx = -Math.cos(w.h), bz = -Math.sin(w.h), lk = .235 * s, g = 1 - wind;
      for (let i = 1; i < scarf.length; i++) { const a = scarf[i], q = scarf[i - 1], wv = Math.sin(time * 6.5 - i * .85) * (.8 + wind * 1.4), uw = Math.sin(time * 5 - i * .7); a.x += (bx * (1.5 + wind) + .9 - bz * wv) * dt * s; a.z += (bz * (1.5 + wind) + bx * wv + .3) * dt * s; a.y += (uw * 1.7 + .25 - g * .55) * dt * s; v.subVectors(a, q); a.copy(q).addScaledVector(v, lk / (v.length() || 1)); if (a.y < .12) a.y = .12; }
      ribs[0].set(scarf, .27 * s, .4 * s, (u) => 1.15 - u * .6 + Math.sin(time * 5.5 - u * 9) * .75 * u); ribs[1].set(scarf.slice(0, 9), .24 * s, .32 * s, (u) => 1.3 + Math.sin(time * 6.3 - u * 8 + 1.4) * .8 * u, .5 * s); }
    // loose straw at the brim
    { const [ax, ay, az] = f.hatAx, R = me.hatR * s; for (let i = 0; i < 18; i++) { const a = JIT[i + 80] * 6.283, c = Math.cos(a), q = Math.sin(a), l = (.07 + JIT[i + 100] * .09) * s; S.put(f.hat[0] + c * R * .97, f.hat[1] - (c * ax + q * az) / Math.max(.3, ay) * R * .97, f.hat[2] + q * R * .97, .03 * s, c * l, -l * .35, q * l, .5, ...STRAW, 1.25, JIT[i]); } }
    // ---- the blade
    const g = f.W(f.haR), dir = f.D(...f.sd), len = 1.24 * shown; w.grip = g; w.dir = [dir[0] / s, dir[1] / s, dir[2] / s]; w.tip = [g[0] + dir[0] * 1.3, g[1] + dir[1] * 1.3, g[2] + dir[2] * 1.3];
    if (w.blade && len > .02) { const o = .13, bx = g[0] + dir[0] * o, by = g[1] + dir[1] * o, bz = g[2] + dir[2] * o; S.put(bx, by, bz, .085 * s, dir[0] * len, dir[1] * len + .03 * s, dir[2] * len, 1, .95, .985, 1, 2, .0315); const h = .5 + w.hot * .9; beams.put(bx - dir[0] * .1, by - dir[1] * .1, bz - dir[2] * .1, dir[0] * (len + .22), dir[1] * (len + .22), dir[2] * (len + .22), (.34 + w.hot * .5) * s, .34 * h, .66 * h, 1.05 * h, .95); }
    w.f = f; w.cur = cur;
  };
  w.flush = () => { F.flush(); B.flush(); H.flush(); S.flush(); S.n = 0; beams.flush(); };
  return w;
}

// ---------- the sun's swordsmen: white robes, red hats, the sun on their backs
const SPOTS = [[13.4, -2.6], [-9, 1.6], [2.4, 9], [20.6, -14.4], [27, -13.6], [30, 3], [-23.6, 8.6], [-34, 5.4], [-26, 14.6], [23.4, 19.6], [33, 12.6], [-3, -9.2], [15.4, 21.4], [-31, -4.6], [37.6, -15], [5, 19.4]];
export function buildFoes(w) {
  const C = { robe: [.96, .93, .86], leg: [.3, .3, .42], face: SK(), sheath: [.2, .14, .18], grip: [.2, .2, .3], hat: [.84, .17, .1], hatR: .46, hatH: .25, hatKind: 1, mode: 1, slim: .78 }, list = [], hats = [], WH = [.98, .95, .88], SUN = [.86, .17, .1]; function SK() { return [.8, .58, .46]; }
  const api = { list, reset() { const r = rng(6); list.length = hats.length = 0; SPOTS.forEach(([x, z], i) => list.push({ x, z, hx: x, hz: z, h: r() * 6.28, size: 1.42, st: 'wait', t: r() * 2, ph: r() * 6, run: 0, cur: [...w.POSE.guard], foe: true, r: .55, splat: 2.5, id: i, top: 2.6, kind: 'foe', nod: 0 })); },
    // cut men stand exactly as they were until the sword is home; then there is only a whirl of leaves
    drop(f) { f.dead = true; f.held = false; hats.push({ p: [f.x, 2.5, f.z], v: [(Math.random() - .5) * 5, 7 + Math.random() * 3, (Math.random() - .5) * 5], a: Math.random() * 6, w: 6 + Math.random() * 5, t: 0 }); },
    step(dt, time, play, focus, hit) {
      for (const f of list) {
        if (f.dead) continue; const dx = w.x - f.x, dz = w.z - f.z, d = Math.hypot(dx, dz) || 1; let pose = f.pose || 'guard', v = 0;
        if (!f.held) {
          f.t += dt; const face = (k) => { const a = Math.atan2(dz, dx) - f.h; f.h += Math.atan2(Math.sin(a), Math.cos(a)) * Math.min(1, dt * k); };
          if (f.st === 'wait') { pose = 'guard'; if (play && d < 11) { f.st = 'come'; f.t = 0; } }
          else if (f.st === 'come') { face(8); v = d > 4.4 ? 6.4 : 0; pose = v ? 'run' : 'guard'; if (d < 4.8 && f.t > .35) { f.st = 'raise'; f.t = 0; f.glint = 1; } if (d > 17 || !play) f.st = 'wait'; }
          else if (f.st === 'raise') { face(f.t < .5 ? 9 : 0); pose = 'raise'; if (f.t > .72) { f.st = 'lunge'; f.t = 0; f.did = false; const c = Math.cos(f.h), s = Math.sin(f.h); w.arcs.add([f.x + c * .8, 1.6, f.z + s * .8], [c, -.35, s], [-s * .3, .9, c * .3], 2.2, 1.5, -1.3, .34, .24); } }
          else if (f.st === 'lunge') { pose = 'strike'; v = f.t < .2 ? 19 : 0; if (!f.did && f.t < .24 && d < 1.9) { f.did = true; hit(f, dx / d, dz / d); } if (f.t > .95) { f.st = 'come'; f.t = 0; } }
          f.v = v; f.x += Math.cos(f.h) * v * dt; f.z += Math.sin(f.h) * v * dt; f.run += ((pose === 'run' ? 1 : 0) - f.run) * Math.min(1, dt * 10); f.ph += v * dt / 2.5 * 6.283; f.pose = pose; const P = w.POSE[pose], k = 1 - Math.exp(-dt * (pose === 'strike' ? 30 : 12)); for (let i = 0; i < 19; i++) f.cur[i] += (P[i] - f.cur[i]) * k; if (f.glint) f.glint = Math.max(0, f.glint - dt * 1.9);
        }
        if (Math.abs(f.x - focus.x) > 26 || Math.abs(f.z - focus.z) > 26) continue; const p = [...f.cur]; if (f.run > .02) for (const [j, th] of [[12, f.ph], [15, f.ph + Math.PI]]) { p[j] = lerp(p[j], Math.cos(th) * .5, f.run); p[j + 1] = Math.max(0, -Math.sin(th)) * .4 * f.run; }
        const g = w.figure(f, p, C), s = f.size, a = g.W([g.chest[0] - .24, g.chest[1] - .2, 0]), u = g.D(-.12, 1, 0), t = g.D(0, 0, 1), sw = Math.sin(time * 4 + f.id) * .1; w.B.put(a, [a[0] + u[0] * 1.35, a[1] + u[1] * 1.35, a[2] + u[2] * 1.35], .022 * s, .018 * s, [.35, .25, .2], 1);
        const vv = (q, m) => [u[0] * q + t[0] * m, u[1] * q + t[1] * m, u[2] * q + t[2] * m]; w.F.put([a[0] + u[0] * .86, a[1] + u[1] * .86, a[2] + u[2] * .86], vv(-.06, .56 + sw * .1), vv(.98, 0), f.id * .13);
        // skirts of the coat, so they are men in robes and not dolls
        for (let i = 0; i < 13; i++) { const an = .5 + i / 12 * 5.3, nx = Math.cos(an), nz = Math.sin(an), q = g.W([g.waist[0] + nx * .13, g.waist[1] + .03, nz * .17]), e = g.D(nx * .2 - f.run * .35, -.66 + f.run * .26, nz * .24), k = .9 + .1 * (i % 2); w.S.put(...q, .2 * s, ...e, .5, WH[0] * k, WH[1] * k, WH[2] * k, 1, .11 * i % 1); }
        for (let i = 0; i < 6; i++) { const an = i / 6 * 6.283, nx = Math.cos(an), nz = Math.sin(an), q = g.W([g.waist[0] + nx * .16, g.waist[1], nz * .18]), e = g.D(-nz * .2, 0, nx * .2); w.S.put(...q, .1 * s, ...e, .5, ...SUN, 1, i * .13); }
        const h = g.W(g.haR), e = g.D(...g.sd); w.S.put(h[0] + e[0] * .12, h[1] + e[1] * .12, h[2] + e[2] * .12, .06 * s, e[0] * 1.05, e[1] * 1.05, e[2] * 1.05, 1, .9, .92, .96, 2, .0315);
        if (f.glint > 0) { const x = h[0] + e[0], y = h[1] + e[1], z = h[2] + e[2], l = Math.sin(f.glint * 3.14) * 1.5; w.beams.put(x - l, y, z, l * 2, 0, 0, .3, 1, .75, .4, 1); w.beams.put(x, y - l * .7, z, 0, l * 1.4, 0, .22, 1, .75, .4, 1); }
        if (f.held) { const c = f.cutN, q = [f.x, 1.55, f.z], m = 1.05; w.beams.put(q[0] - c[2] * m, q[1] + .45, q[2] + c[0] * m, c[2] * m * 2, -.9, -c[0] * m * 2, .3, .5, .8, 1, 1); }
      }
      for (let i = hats.length - 1; i >= 0; i--) { const q = hats[i]; q.t += dt; q.v[1] -= 13 * dt; for (let j = 0; j < 3; j++) q.p[j] += q.v[j] * dt; if (q.p[1] < .1) { q.p[1] = .1; q.v = [q.v[0] * .4, 0, q.v[2] * .4]; q.w *= .8; } q.a += q.w * dt; const k = q.t > 2.2 ? Math.max(0, 1 - (q.t - 2.2) * 2) : 1; if (!k) { hats.splice(i, 1); continue; } const tl = q.p[1] > .15 ? .7 : .12; w.H.put(q.p, .64 * k, [Math.cos(q.a) * tl, 1, Math.sin(q.a) * tl], .36 * k, C.hat, 1); }
    } };
  return api;
}
