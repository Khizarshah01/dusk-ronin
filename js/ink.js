// Ink: one brush-stroke system draws the ronin's cloth, his scarf, every splinter and petal.
import * as THREE from 'three';
import { rng, makeStrokes, lerp, clamp } from './paint.js';
import { U, LITE, mat, caster, WORLD } from './shared.js';

let TEX = null;
export const INK = `
vec3 inkCol(float t, float moon, vec2 p) {
  vec3 c = mix(vec3(.052, .042, .088), mix(vec3(.2, .172, .305), vec3(.22, .24, .45), moon), smoothstep(.4, .5, t));
  return mix(c, mix(vec3(.345, .315, .5), vec3(.56, .63, .88), moon), smoothstep(.68, .76, t));
}`;
const VS = `
  uniform mat4 uM; uniform float uK; attribute vec4 iP, iD, iC; attribute float iE; varying vec2 vUv; varying float vT, vSh, vSt; varying vec4 vC; varying vec3 vW;
  void main() {
    vec4 P = uM * vec4(iP.xyz, 1.); vec3 D = (uM * vec4(iD.xyz, 0.)).xyz; float t = uv.x, sc = uK;
    vec3 V = normalize(cameraPosition - P.xyz), S = cross(D, V); S = S / max(length(S), 1e-4);
    float wob = sin(t * 5. + iE * 40.) * .16 * t; vec3 w = P.xyz + D * t + S * ((uv.y - .5) + wob) * iP.w * sc; w += S * t * t * (fract(iE * 17.) - .5) * length(D) * .35;
    float row = floor(fract(iE * 53.) * 4.); vUv = vec2(t, (row + clamp(uv.y, .02, .98)) / 4.); vT = iD.w; vC = iC; vW = w;
    #ifdef SHADOW
      w.xz += uSun * max(w.y, 0.); w.y = 0.; vSh = 0.; vSt = 0.; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    #else
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); vec4 b = projectionMatrix * viewMatrix * vec4(P.x, 0., P.z, 1.); vSh = cloud(P.xz); vSt = texture2D(uStain, wuv(P.xz)).b; if (iC.w > 1.1) gl_Position.z -= .0022 * gl_Position.w;
    #endif
  }`;
const FS = INK + `
  uniform sampler2D uStroke; uniform float uMoon; varying vec2 vUv; varying float vT, vSh, vSt; varying vec4 vC; varying vec3 vW;
  void main() {
    vec4 s = texture2D(uStroke, vUv);
    #ifdef SHADOW
      if (s.a < .4 || vC.w > 1.3) discard; gl_FragColor = vec4(1.);
    #else
      float a = clamp((s.a - .45) / max(fwidth(s.a), .001) + .5, 0., 1.); if (vC.w > 1.5) { float q = abs(fract(vUv.y * 4.) * 2. - 1.), e = (1. - pow(abs(vUv.x * 2. - 1.), 2.2)) * .8 - q; a = clamp(e / max(fwidth(e), .001) + .5, 0., 1.); } if (a < .1) discard; vec3 c;
      if (vC.w > 1.5) c = vC.rgb; else if (vC.w > 1.3) c = vC.rgb * (.88 + .22 * s.r); // fire makes its own light
      else if (vC.w > .5) { vec3 d = vC.rgb * (.82 + .34 * s.r) * mix(uLit, uShade, vSh); c = dusk(d, nightTint(vC.rgb) * 1.5, smoothstep(.35, 1., vSt) * (vC.w > 1.1 ? .22 : .8)); }
      else { c = inkCol(vT + (s.r - .5) * .55, uMoon, vW.xz); vec2 q = vec2(vW.x, vW.y - vW.z) * 5.5; float h = h21(floor(q)); c += step(.93, h) * smoothstep(.13, .04, length(fract(q) - .5)) * vec3(.8, .84, 1.) * (.45 + .4 * sin(uTime * 4. + h * 900.)); }
      gl_FragColor = vec4(c, a);
    #endif
  }`;
export class Strokes {
  constructor(max, uM = new THREE.Matrix4(), dark = true) {
    TEX ||= makeStrokes(); this.max = max; this.n = 0;
    const q = new THREE.PlaneGeometry(1, 1, 5, 1); q.translate(.5, 0, 0); const g = this.geo = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('iP', this.P = at(4)); g.setAttribute('iD', this.D = at(4)); g.setAttribute('iC', this.C = at(4)); g.setAttribute('iE', this.E = at(1));
    const ex = this.u = { uM: { value: uM }, uK: { value: 1 }, uStroke: { value: TEX }, uMoon: { value: 0 } };
    this.mesh = new THREE.Mesh(g, mat(VS, FS, ex, { side: 2, alphaToCoverage: true })); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.shadow = caster(g, VS, ex, {}, FS); this.group = new THREE.Group(); this.group.add(this.mesh); if (dark) this.group.add(this.shadow);
  }
  put(x, y, z, w, dx, dy, dz, tone, r, g, b, mode, seed) { const i = this.n++; if (i >= this.max) { this.n = this.max; return; } const j = i * 4, P = this.P.array, D = this.D.array, C = this.C.array; P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = w; D[j] = dx; D[j + 1] = dy; D[j + 2] = dz; D[j + 3] = tone; C[j] = r; C[j + 1] = g; C[j + 2] = b; C[j + 3] = mode; this.E.array[i] = seed; }
  flush() { this.geo.instanceCount = this.n; for (const a of [this.P, this.D, this.C, this.E]) { if (LITE) { a.clearUpdateRanges(); if (!this.n) continue; a.addUpdateRange(0, this.n * a.itemSize); } a.needsUpdate = true; } }
}

// ---------- loose strokes: flakes of night, spikes, splinters, petals, wool, spray
export function buildShards(max = 1100) {
  const S = new Strokes(max, undefined, !LITE), live = [], r = Math.random, api = { group: S.group, live, S };
  const add = (o) => { if (live.length >= max) live.shift(); o.age = 0; o.s = r(); live.push(o); return o; };
  api.flake = (x, y, z, vx, vy, vz, len, w, life, tone = .35 + r() * .4) => add({ x, y, z, vx, vy, vz, len, w, life, tone, c: null, g: -1.2, dr: 1.6, k: 0 });
  api.spike = (x, z, dx, dy, dz, len, w, life, wait = 0) => add({ x, y: -.05, z, dx, dy, dz, len, w, life, wait, tone: .3 + r() * .5, c: null, k: 1 });
  api.bit = (x, y, z, vx, vy, vz, len, w, life, c, g = 9, dr = 1.2) => add({ x, y, z, vx, vy, vz, len, w, life, c, tone: .5, g, dr, k: 2, a: r() * 6.28, va: (r() - .5) * 12 });
  api.glow = (x, y, z, dx, dy, dz, w, life, c = [.85, .95, 1]) => add({ x, y, z, dx, dy, dz, w, life, c, k: 3 });
  // painted fire: pale at the mouth, then yellow, orange, red, and a last lick of violet
  const RAMP = [[1, .97, .78], [1, .86, .36], [1, .6, .16], [.95, .3, .1], [.62, .14, .14], [.34, .2, .36]];
  api.flame = (x, y, z, vx, vy, vz, len, w, life) => add({ x, y, z, vx, vy, vz, len, w, life, k: 4, h: r() * .16 });
  api.step = (dt) => {
    S.n = 0;
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i]; if (p.wait > 0) { p.wait -= dt; continue; } p.age += dt; const t = p.age / p.life; if (t >= 1) { live[i] = live[live.length - 1]; live.pop(); continue; }
      if (p.k === 1) { const g = t < .16 ? 1 - Math.pow(1 - t / .16, 3) : 1 - Math.pow((t - .16) / .84, 2.2), l = p.len * g; S.put(p.x, p.y, p.z, p.w * (.4 + .6 * g), p.dx * l, p.dy * l, p.dz * l, p.tone, 0, 0, 0, 0, p.s); continue; }
      if (p.k === 3) { S.put(p.x, p.y, p.z, p.w * (1 - t), p.dx, p.dy, p.dz, 1, ...p.c, 2, .12); continue; }
      if (p.k === 4) { const q = Math.exp(-3.4 * dt); p.vx *= q; p.vz *= q; p.vy = p.vy * q + 9 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .1) { p.y = .1; p.vy = Math.abs(p.vy) * .3; } const v = Math.hypot(p.vx, p.vy + 2, p.vz) || 1, f = Math.sin(Math.pow(t, .5) * 3.1416), l = p.len * (.35 + f * .75), c = RAMP[Math.min(5, (t + p.h) * 5.2 | 0)]; S.put(p.x, p.y, p.z, p.w * f, p.vx / v * l, (p.vy + 2) / v * l, p.vz / v * l, .5, c[0], c[1], c[2], 1.4, p.s); continue; }
      const q = Math.exp(-p.dr * dt); p.vx *= q; p.vz *= q; p.vy = p.vy * q - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < .05) { p.y = .05; p.vy = Math.abs(p.vy) * .2; }
      const f = Math.min(1, (1 - t) * 2.4) * Math.min(1, t * 12 + .3);
      if (p.k === 0) { const v = Math.hypot(p.vx, p.vy, p.vz) || 1, l = p.len * f * (.7 + Math.min(1.2, v * .1)); S.put(p.x, p.y, p.z, p.w * f, p.vx / v * l, p.vy / v * l, p.vz / v * l, p.tone, 0, 0, 0, 0, p.s); }
      else { p.a += p.va * dt; const l = p.len * f, c = p.c; S.put(p.x, p.y, p.z, p.w * f, Math.cos(p.a) * l, Math.sin(p.a) * l * .8, Math.sin(p.a * .7) * l * .6, .5, c[0], c[1], c[2], 1, p.s); }
    }
    S.flush();
  };
  return api;
}

// ---------- the stain: night soaking into the painting. RG = which way the grass was pushed, B = how dark it is.
export function buildStain(renderer) {
  const H = Math.round(1024 * WORLD.h / WORLD.w), rt = new THREE.WebGLRenderTarget(1024, H, { depthBuffer: false, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping }), max = 160, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2); g.index = q.index; g.setAttribute('position', q.attributes.position);
  const A = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); A.setUsage(THREE.DynamicDrawUsage); B.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', A); g.setAttribute('iB', B);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthTest: false, depthWrite: false, uniforms: { uNoise: U.uNoise, uWorld: U.uWorld }, vertexShader: `attribute vec4 iA, iB; uniform vec2 uWorld; varying vec2 q; varying vec4 vB; varying float vS; void main() { q = position.xy; vB = iB; vS = iA.w; gl_Position = vec4((iA.xy + q * iA.z) / uWorld * 2., 0., 1.); }`,
    fragmentShader: `uniform sampler2D uNoise; varying vec2 q; varying vec4 vB; varying float vS; void main() { float r = length(q), a = atan(q.y, q.x) / 6.2832; float n = texture2D(uNoise, vec2(a, vS)).g * .6 + texture2D(uNoise, vec2(a * 2., vS + .37)).b * .5, e = 1. - vB.w * clamp(n, 0., 1.); float k = smoothstep(e, e * .45, r) * vB.z; vec2 d = vS > 1.5 ? vec2(0.) : vB.w > .3 ? q / max(r, .01) : vB.xy; gl_FragColor = vec4(d * .5 + .5, step(vS, 1.5), k); }` }));
  m.frustumCulled = false; const sc = new THREE.Scene(), cam = new THREE.Camera(); sc.add(m); let n = 0; U.uStain.value = rt.texture;
  const CW = WORLD.w * 2, CH = WORLD.h * 2, cells = new Uint8Array(CW * CH), PAD = 5; let filled = 0, odd = false; const total = (CW - PAD * 2) * (CH - PAD * 2), blooms = [];
  const s = {
    clear() { renderer.setRenderTarget(rt); renderer.setClearColor(0x808000, 1); renderer.clear(); renderer.setRenderTarget(null); cells.fill(0); filled = 0; n = 0; blooms.length = 0; },
    stamp(x, z, r, dx, dz, a, rag, seed = .5) { if (n >= max) return; A.array.set([x, z, r, seed], n * 4); B.array.set([dx, dz, a, rag], n * 4); n++; },
    // coverage is counted on the CPU so the score never has to read the GPU back
    cover(x, z, r) { const X = (x / WORLD.w + .5) * CW, Z = (z / WORLD.h + .5) * CH, R = r * 2; for (let j = Math.max(PAD, Math.floor(Z - R)); j <= Math.min(CH - PAD - 1, Z + R); j++) for (let i = Math.max(PAD, Math.floor(X - R)); i <= Math.min(CW - PAD - 1, X + R); i++) { const k = j * CW + i; if (!cells[k] && (i + .5 - X) ** 2 + (j + .5 - Z) ** 2 < R * R) { cells[k] = 1; filled++; } } },
    // daylight burnt back in: the same brush, loaded with sun
    burn(x, z, r) { s.stamp(x, z, r * 1.25, 0, 0, .8, .31, 2 + Math.random()); const X = (x / WORLD.w + .5) * CW, Z = (z / WORLD.h + .5) * CH, Q = r * 2; for (let j = Math.max(PAD, Math.floor(Z - Q)); j <= Math.min(CH - PAD - 1, Z + Q); j++) for (let i = Math.max(PAD, Math.floor(X - Q)); i <= Math.min(CW - PAD - 1, X + Q); i++) { const k = j * CW + i; if (cells[k] && (i + .5 - X) ** 2 + (j + .5 - Z) ** 2 < Q * Q) { cells[k] = 0; filled--; } } for (let i = blooms.length - 1; i >= 0; i--) if (blooms[i].t > 0 && Math.hypot(blooms[i].x - x, blooms[i].z - z) < r) blooms.splice(i, 1); },
    bloom(x, z, r, wait = 0) { blooms.push({ x, z, r, t: -wait, s: Math.random() }); },
    at(x, z) { const i = Math.floor((x / WORLD.w + .5) * CW), j = Math.floor((z / WORLD.h + .5) * CH); return i < 0 || j < 0 || i >= CW || j >= CH ? 0 : cells[j * CW + i]; },
    get share() { return filled / total; },
    step(dt) { for (let i = blooms.length - 1; i >= 0; i--) { const b = blooms[i], was = b.t; b.t += dt; if (b.t < 0) continue; const k = Math.min(1, b.t / .5), e = 1 - Math.pow(1 - k, 3); s.stamp(b.x, b.z, b.r * (.25 + e), 0, 0, .55, .55, b.s); s.cover(b.x, b.z, b.r * (.2 + e * .62)); if (k >= 1) blooms.splice(i, 1); } if (!n || LITE && n < 60 && (odd = !odd)) return; g.instanceCount = n; A.needsUpdate = B.needsUpdate = true; renderer.setRenderTarget(rt); renderer.render(sc, cam); renderer.setRenderTarget(null); n = 0; },
  };
  return s;
}
