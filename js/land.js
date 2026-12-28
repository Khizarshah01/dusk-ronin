// The valley: where things are, the painted ground, grass, and trees.
import * as THREE from 'three';
import { rng, lerp, clamp, sstep, hex, cv, makeTufts, makeLeaves, TUFT } from './paint.js';
import { WORLD, U, LITE, mat, caster } from './shared.js';

const W = WORLD.w, H = WORLD.h;
const spline = (pts, n = 14) => { const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1]))); return c.getPoints(pts.length * n).map(p => [p.x, p.z]); };
export const RIVER = spline([[-20, -44], [-17, -28], [-21, -14], [-14, -3], [-13, 7], [-17, 17], [-9, 27], [-6, 44]]);
export const ROADS = [
  { w: 2.1, p: spline([[54, -8], [40, -7], [26, -1.5], [13, 0], [1, 2.2], [-12, 3], [-20, 3.6], [-30, 6], [-40, 5], [-54, 8]]) },
  { w: 1.7, p: spline([[5, 1.4], [9, -8], [16, -16], [19, -25], [18, -44]]) },
  { w: 1.5, p: spline([[13, 0], [17.5, 8], [12, 17], [14, 26], [12, 44]]) },
];
export const YARD = [[4.5, -3.4, 10.5, 5.4], [25.5, -19.5, 7.5, 6], [-32, 3.4, 5, 3.6]];
// field: centre, half size, turn, kind
export const FIELDS = [
  { x: 29.5, z: 21.5, a: 11, b: 7.5, r: .1, k: 'wheat' }, { x: 33, z: 6.4, a: 7.5, b: 4.6, r: -.06, k: 'wheat' }, { x: 1.5, z: 14.4, a: 7.6, b: 5, r: -.05, k: 'paddy' },
  { x: -31, z: 20, a: 9.5, b: 7.6, r: .12, k: 'lily' }, { x: -4.6, z: -14.6, a: 6.4, b: 5.4, r: .1, k: 'tea' }, { x: 1.5, z: 26.6, a: 7, b: 3.8, r: .04, k: 'lily' },
];
export const POND = { x: 36, z: -20.5, a: 5.6, b: 4.4 };
const near = (pl, x, z) => { let m = 1e9, tx = 1, tz = 0; for (let i = 1; i < pl.length; i++) { const [ax, az] = pl[i - 1], [bx, bz] = pl[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < m) { m = d; const l = Math.hypot(dx, dz); tx = dx / l; tz = dz / l; } } return [m, tx, tz]; };
export function field(x, z) { for (const f of FIELDS) { const c = Math.cos(f.r), s = Math.sin(f.r), dx = x - f.x, dz = z - f.z, u = dx * c + dz * s, v = -dx * s + dz * c, e = Math.max(Math.abs(u) - f.a, Math.abs(v) - f.b); if (e < 0) return { f, u, v, e }; } return null; }
const roadRaw = (x, z) => { let m = 1e9, o = null; for (const r of ROADS) { const n = near(r.p, x, z); if (n[0] - r.w < m) { m = n[0] - r.w; o = n; } } return [m, o[1], o[2]]; };
const riverRaw = (x, z) => { const n = near(RIVER, x, z), p = (Math.hypot((x - POND.x) / POND.a, (z - POND.z) / POND.b) - 1) * 4; return p < n[0] - 3 ? [p, 1, 0] : [n[0] - 3, n[1], n[2]]; };
// the splines are walked once into a half-metre grid; everything after that is a lookup
const GX = 224, GZ = 168, bake = (fn) => { const a = new Float32Array(GX * GZ * 3); for (let j = 0; j < GZ; j++) for (let i = 0; i < GX; i++) a.set(fn((i / (GX - 1) - .5) * W * 1.1, (j / (GZ - 1) - .5) * H * 1.1), (j * GX + i) * 3); return (x, z) => { const u = clamp((x / (W * 1.1) + .5) * (GX - 1), 0, GX - 1.001), v = clamp((z / (H * 1.1) + .5) * (GZ - 1), 0, GZ - 1.001), i = u | 0, j = v | 0, f = u - i, g = v - j, k = (j * GX + i) * 3, l = k + GX * 3; return [(a[k] * (1 - f) + a[k + 3] * f) * (1 - g) + (a[l] * (1 - f) + a[l + 3] * f) * g, a[k + 1], a[k + 2]]; }; };
export const roadAt = bake(roadRaw), riverAt = bake(riverRaw);
export const yardAt = (x, z) => Math.min(...YARD.map(([a, b, c, d]) => (Math.hypot((x - a) / c, (z - b) / d) - 1) * 5));

// the same ground for a phone: half the reading, and the parts that only matter in one place are only worked out there
const GROUND = `
  varying vec2 vP;
  void main() {
    vec2 uv = wuv(vP); vec4 n = texture2D(uNoise, vP * .09); vec3 c = texture2D(uGround, uv).rgb * (1. + (texture2D(uNoise, vP * .57).b - .5) * .2); float z = texture2D(uZone, uv).r, wet = smoothstep(.46, .54, z);
    if (wet > 0.) {
      vec2 q = vec2(vP.y + (n.r - .5) * 3., vP.x + (n.g - .5) * 2.2 + sin(vP.y * .16) * 1.6); float a = texture2D(uNoise, vec2(q.x * .035 - uTime * .035, q.y * .16)).g, b = texture2D(uNoise, vec2(q.x * .05 - uTime * .052, q.y * .22 + .4)).b;
      c = mix(c, vec3(.2, .56, .65), smoothstep(.55, .9, z) * .45 * wet); c = mix(c, vec3(.62, .87, .83), smoothstep(.56, .6, a * .6 + b * .42) * .6 * wet); c = mix(c, vec3(.97, .99, .93), smoothstep(.655, .675, a * .55 + b * .47) * wet); c = mix(c, vec3(.95, .98, .92), smoothstep(.07, .0, abs(z - .56 - (b - .5) * .1)) * .75);
    }
    float sun = sunAt(vP), s = max(smoothstep(.3, .62, sun + (n.b - .5) * .55) * .92, cloud(vP));
    if (uRing.w > .01) { float rd = length(vP - uRing.xy) - uRing.z; c += vec3(.5, .42, .3) * uRing.w * exp(-rd * rd * 1.6); }
    vec3 day = c * mix(uLit, uShade, s); float st = texture2D(uStain, uv).b;
    if (st > .02) {
      st = st + (n.b * .6 + n.g * .4 - .5) * .62 * smoothstep(0., .25, st) * smoothstep(1.05, .7, st);
      if (st > .1) { vec3 sky = nightSky(vP) + nightTint(c) * .2 + stars(vP, 1.) * (1. - .55 * s); sky *= mix(1., .62, s); sky = mix(sky, sky * 1.3 + vec3(.02, .05, .1), wet * .5); day = dusk(day, sky, st); }
    }
    vec2 e = abs(vP) - uWorld * .5; float ed = max(e.x, e.y);
    if (ed > -5.) {
      ed += (texture2D(uNoise, vP * .021).b - .5) * 5. + (texture2D(uNoise, vP.yx * vec2(.012, .11)).b - .5) * 2.4; vec3 pap = vec3(.955, .92, .85) + (n.b - .5) * .05 + (texture2D(uNoise, vP * .43).b - .5) * .05;
      day = mix(day, pap * mix(vec3(1.), uShade * vec3(1.18, 1.12, 1.02), sun * .55), smoothstep(.9, 1.15, ed)); day = mix(day, day * vec3(.93, .87, .8), smoothstep(1.15, 1.3, ed) * smoothstep(1.7, 1.3, ed) * .7);
    }
    gl_FragColor = vec4(day, 1.);
  }`;
export function paintGround(noise, px) {
  const [c, g] = cv(px, Math.round(px * H / W)), k = px / W, r = rng(3);
  const [zc, zg] = cv(768, Math.round(768 * H / W)), zi = zg.createImageData(zc.width, zc.height);
  const GRASS = [0x5f9148, 0x79a64b, 0x93b84f, 0xafc655, 0xccd468].map(hex), DIRT = [0xa06b47, 0xb58055, 0xc89566, 0xdcb080].map(hex), WHEAT = [0xc08a35, 0xd9a742, 0xedc25a, 0xf7d877].map(hex), SOIL = [0x7e5038, 0x935f41, 0xa8724c].map(hex), WATER = [0x2f8f9d, 0x43a9ae, 0x66c2bb, 0x93d8c8].map(hex);
  const pal = (p, t) => { t = clamp(t) * (p.length - 1); const i = Math.min(p.length - 2, t | 0), f = sstep(.25, .75, t - i); return [0, 1, 2].map(j => lerp(p[i][j], p[i + 1][j], f)); };
  // one question asked a hundred thousand times: what colour is it here?
  const look = (x, z, j) => {
    const wob = (noise.at(x * .05, z * .05) - .5) * 1.7, n = noise.at(x * .011 + .3, z * .011), m = noise.at(x * .035, z * .035 + .5);
    const [ri, rx, rz] = riverAt(x, z);
    if (ri + wob * .5 < 0) return [pal(WATER, clamp(.9 + ri * .3) * .8 + j * .3), rx, rz, .5];
    if (ri + wob * .5 < .8) return [pal(DIRT, .75 + j * .5), rx, rz, .6];
    const [ro, dx, dz] = roadAt(x, z), y = yardAt(x, z), f = field(x, z);
    if (f && ro > .3) {
      const cr = Math.cos(f.f.r), sr = Math.sin(f.f.r);
      if (f.f.k === 'wheat') return [pal(WHEAT, .28 + m * .5 + j * .5), cr, sr, .8];
      const row = Math.abs((f.v / 1.15) % 1 + 1) % 1, on = row > .32 && row < .78;
      if (f.f.k === 'lily') return [j > .16 && m > .4 ? pal([[.72, .16, .14], [.88, .27, .18]], j * 2) : pal(GRASS, .12 + m * .4 + j * .5), cr, sr, .6];
      if (f.f.k === 'paddy') return [on ? pal(GRASS, .5 + j * .7) : pal(WATER, .72 + m * .3 + j * .35), cr, sr, .5];
      return [on ? pal(GRASS, .02 + j * .55) : pal(SOIL, .5 + j), cr, sr, .5];
    }
    const edge = Math.min(ro, y);
    if (edge + wob * .7 < 0) { const rut = ro < 0 && Math.abs(Math.abs(ro + 1.7) - .75) < .3; return [pal(DIRT, .5 + (m - .5) * .8 + j * .55 - (rut ? .28 : 0)), ro < y ? dx : 1, ro < y ? dz : 0, .75]; }
    const t = .5 + (n - .5) * 1.25 + (m - .5) * .7 + j * .42 - (edge + wob < .5 ? .12 : 0);
    const b = noise.at(x * .02 + .7, z * .02) * 6.28; return [pal(GRASS, t), Math.cos(b * .5), Math.sin(b * .5) * .6, .7];
  };
  const dab = (x, z, l, w, a) => { const X = (x + W / 2) * k, Y = (z + H / 2) * k; l *= k; w *= k; const ca = Math.cos(a), sa = Math.sin(a); g.beginPath(); for (let i = 0; i < 9; i++) { const t = i / 9 * 6.283, q = .72 + r() * .42, ex = Math.cos(t) * l * q, ey = Math.sin(t) * w * q; g.lineTo(X + ex * ca - ey * sa, Y + ex * sa + ey * ca); } g.fill(); };
  const pass = (step, l, w, keep, jit) => { for (let z = -H / 2; z < H / 2 + step; z += step) for (let x = -W / 2; x < W / 2 + step; x += step) { if (r() > keep) continue; const X = x + (r() - .5) * step * 1.6, Z = z + (r() - .5) * step * 1.6, [c0, dx, dz, s] = look(X, Z, (r() - .5) * jit), h = (r() - .5) * .035; g.fillStyle = `rgb(${(c0[0] + h) * 255 | 0},${(c0[1] + h) * 255 | 0},${(c0[2] + h * .6) * 255 | 0})`; dab(X, Z, l * (.7 + r() * .7), w * (.7 + r() * .7) * (.6 + s * .5), Math.atan2(dz, dx) + (r() - .5) * .7); } };
  g.fillStyle = '#87ae4c'; g.fillRect(0, 0, c.width, c.height);
  pass(1.1, 1.25, .85, 1, .5); pass(.52, .55, .34, 1, .8); pass(.3, .25, .13, .8, 1.25);
  // stones on the tracks and along the bank
  for (let i = 0; i < 1700; i++) { const x = (r() - .5) * W, z = (r() - .5) * H, ro = roadAt(x, z)[0], ri = riverAt(x, z)[0]; if (!((ro > -1.6 && ro < .5) || (ri > 0 && ri < 1.1))) continue; const s = .06 + r() * .13; g.fillStyle = '#8b6a58'; dab(x + .03, z + .05, s, s * .7, r()); g.fillStyle = ['#e9d8bd', '#cdbca8', '#d8c3a0'][r() * 3 | 0]; dab(x, z, s * .85, s * .55, r()); }
  for (let y = 0; y < zc.height; y++) for (let x = 0; x < zc.width; x++) { const X = (x / zc.width - .5) * W, Z = (y / zc.height - .5) * H, i = (y * zc.width + x) * 4, wob = (noise.at(X * .05, Z * .05) - .5) * .85, [d, fx, fz] = riverAt(X, Z); zi.data[i] = clamp(.5 - (d + wob) * .8) * 255; zi.data[i + 1] = (fx * .5 + .5) * 255; zi.data[i + 2] = (fz * .5 + .5) * 255; zi.data[i + 3] = 255; }
  const G = g.getImageData(0, 0, c.width, c.height).data;
  const mk = (d, w, h) => { const t = new THREE.DataTexture(new Uint8Array(d.buffer), w, h); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.needsUpdate = true; return t; };
  U.uGround.value = mk(G, c.width, c.height); U.uZone.value = mk(zi.data, zc.width, zc.height);

  const geo = new THREE.PlaneGeometry(W * 2.4, H * 2.8).rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(geo, mat(`varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }`, LITE ? GROUND : `
    varying vec2 vP;
    void main() {
      vec2 uv = wuv(vP); vec3 c = texture2D(uGround, uv).rgb; vec4 n = texture2D(uNoise, vP * .09), z = texture2D(uZone, uv);
      
      float wet = smoothstep(.46, .54, z.r);
      if (wet > 0.) {
        vec2 q = vec2(vP.y + (n.r - .5) * 3., vP.x + (n.g - .5) * 2.2 + sin(vP.y * .16) * 1.6);
        float a = texture2D(uNoise, vec2(q.x * .035 - uTime * .035, q.y * .16)).g, b = texture2D(uNoise, vec2(q.x * .05 - uTime * .052, q.y * .22 + .4)).b;
        c = mix(c, vec3(.2, .56, .65), smoothstep(.55, .9, z.r) * .45 * wet);
        c = mix(c, vec3(.62, .87, .83), smoothstep(.56, .6, a * .6 + b * .42) * .6 * wet); c = mix(c, vec3(.97, .99, .93), smoothstep(.655, .675, a * .55 + b * .47) * wet);
        c = mix(c, vec3(.95, .98, .92), smoothstep(.07, .0, abs(z.r - .56 - (b - .5) * .1)) * .75);
      }
      float s = texture2D(uShadow, gl_FragCoord.xy / uRes).r; s = smoothstep(.3, .62, s + (n.b - .5) * .55); s = max(s * .92, cloud(vP));
      float rd = length(vP - uRing.xy) - uRing.z; c += vec3(.5, .42, .3) * uRing.w * exp(-rd * rd * 1.6);
      vec3 day = c * mix(uLit, uShade, s);
      float st = texture2D(uStain, uv).b; st = st + (n.b * .6 + n.g * .4 - .5) * .62 * smoothstep(0., .25, st) * smoothstep(1.05, .7, st);
      if (st > .1) { vec3 sky = nightSky(vP) + nightTint(c) * .2; sky += stars(vP, 1.) * (1. - .55 * s); sky *= mix(1., .62, s); sky = mix(sky, sky * 1.3 + vec3(.02, .05, .1), wet * .5); day = dusk(day, sky, st); }
      // past the last tree the paint runs out and the bare paper shows
      vec2 e = abs(vP) - uWorld * .5; float ed = max(e.x, e.y) + (texture2D(uNoise, vP * .021).b - .5) * 5. + (texture2D(uNoise, vP.yx * vec2(.012, .11)).b - .5) * 2.4; vec3 pap = vec3(.955, .92, .85) + (n.b - .5) * .05 + (texture2D(uNoise, vP * .43).b - .5) * .05;
      float pt = smoothstep(.9, 1.15, ed); day = mix(day, pap * mix(vec3(1.), uShade * vec3(1.18, 1.12, 1.02), texture2D(uShadow, gl_FragCoord.xy / uRes).r * .55), pt); day = mix(day, day * vec3(.93, .87, .8), smoothstep(1.15, 1.3, ed) * smoothstep(1.7, 1.3, ed) * .7);
      gl_FragColor = vec4(day, 1.);
    }`));
  m.frustumCulled = false; if (LITE) m.renderOrder = 9; return m;
}

// a tuft on a phone: light, shade, gust and colour are settled once per tuft, and the pixel only reads the brush
const BLADE_V = `
  attribute vec4 iA; attribute vec2 iB; attribute vec4 iC; varying vec2 vUv, vSh; varying vec3 vG, vFl, vNi, vLi; varying float vH, vSt;
  void main() {
    vec2 p = iA.xy; float y = position.y, seed = iB.y, cell = iB.x; vec4 st = texture2D(uStain, wuv(p)); vUv = (vec2(mod(cell, 4.), floor(cell / 4.)) + vec2(uv.x * .97 + .015, .985 - y * .97)) / vec2(4., 2.);
    float g = texture2D(uNoise, p * .012 + vec2(-uTime * .05, uTime * .018)).r, gust = smoothstep(.5, .72, g) * y, down = smoothstep(.2, .75, st.b), k = y * y;
    vec2 push = (st.rg * 2. - 1.) * down * 1.05, d = p - uWolf.xy; float l = length(d), nw = smoothstep(uWolf.z * 1.25, uWolf.z * .3, l) * uWolf.w; push += d / max(l, .1) * nw * 1.1;
    if (uRing.w > .01) { float rr = length(p - uRing.xy) - uRing.z; push += normalize(p - uRing.xy + .001) * exp(-rr * rr * .8) * uRing.w * 1.5; }
    float h = iA.w * (1. - .5 * down) * (1. - .45 * min(clamp(length(push), 0., 1.2), 1.)) * (1. - uPx * smoothstep(.2, .6, st.b));
    vec3 w = vec3(p.x + position.x * iA.z * 1.22, y * h, p.y - y * h * .32); w.xz += push * k * iA.w * .8; w.x += (sin(uTime * 1.9 + p.x * .5 + p.y * .23 + seed * 2.) * .06 + (g - .4) * .42) * k * iA.w;
    float sh = max(smoothstep(.25, .7, sunAt(p)) * .92, cloud(p)); vec3 gr = texture2D(uGround, wuv(p)).rgb;
    vH = y; vSt = st.b + (seed - .5) * .16 * step(.05, st.b); vG = gr * mix(.96, 1.03, y) + iC.a + (seed - .5) * .07 + gust * vec3(.13, .12, .05); vFl = iC.rgb; vLi = mix(uLit, uShade, sh); vSh = vec2(mix(1., .7, sh), uPx * .6);
    vNi = vSt > .16 ? mix(nightSky(p), nightTint(vG) * 1.12 + vec3(.03, .02, .07) * y, y * .85) : vec3(0.); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
  }`, BLADE_F = `
  varying vec2 vUv, vSh; varying vec3 vG, vFl, vNi, vLi; varying float vH, vSt; uniform sampler2D uTuft;
  void main() {
    vec4 t = texture2D(uTuft, vUv); float a = clamp((t.a - .45) / max(fwidth(t.a), .001) + .5, 0., 1.); if (a < .1) discard;
    float l = floor(t.r * 4. + .5) / 4.; vec3 c = vG + (l - .42) * vec3(.3, .3, .13) * vH; c = mix(c, vFl * (.62 + .5 * l), t.g * step(.01, vFl.r + vFl.g)); c = mix(c, vG, vSh.y * (1. - t.g)); c *= vLi;
    if (vSt > .16) c = dusk(c, (vNi + vec3(.2, .25, .42) * vH * vH * vH * l * .55) * vSh.x, vSt);
    gl_FragColor = vec4(c, a);
  }`;
// ---------- grass, wheat, lavender, flowers: one card per tuft, kept in tiles so off-screen tiles cost nothing
export function growGrass(noise, dense) {
  const r = rng(11), TX = 8, TZ = 6, tiles = Array.from({ length: TX * TZ }, () => []);
  const add = (x, z, w, h, cell, col, bright) => { const i = clamp(Math.floor((x / W + .5) * TX), 0, TX - 1) + TX * clamp(Math.floor((z / H + .5) * TZ), 0, TZ - 1); tiles[i].push([x, z, r() < .5 ? -w : w, h, cell, r(), ...col, bright]); };
  const step = LITE ? .68 : dense ? .43 : .54, NO = [0, 0, 0];
  const POP = [0x7a6ad6, 0xf6a6b8, 0x9a86e6, 0xffd05c].map(hex), RED = [0xe2321f, 0xf0482c, 0xc92420].map(hex), WHT = [1, .97, .88];
  for (let z = -H / 2; z < H / 2; z += step) for (let x = -W / 2; x < W / 2; x += step) {
    const X = x + (r() - .5) * step * 1.5, Z = z + (r() - .5) * step * 1.5; if (Math.max(Math.abs(X) - W / 2, Math.abs(Z) - H / 2) + (noise.at(X * .021, Z * .021) - .5) * 3 > -.4) continue; const ro = roadAt(X, Z)[0], ri = riverAt(X, Z)[0], y = yardAt(X, Z); if (ri < .35 || ro < .05) continue;
    const f = field(X, Z), n = noise.at(X * .02, Z * .02 + .2), p = noise.at(X * .045 + .5, Z * .045);
    if (f) {
      if (f.f.k === 'wheat') { add(X, Z, 1.15, 1.25 + r() * .3 + n * .3, TUFT.wheat, [.97, .77, .36], .05); continue; }
      if (f.f.k === 'lily') { if (r() < .82) add(X, Z, 1.1, .95 + r() * .35, TUFT.lily, RED[r() * 3 | 0], .02); continue; }
      const row = Math.abs((f.v / 1.15) % 1 + 1) % 1; if (row < .3 || row > .8) continue;
      if (f.f.k === 'tea') add(X, Z, 1.05, .85 + r() * .2, TUFT.weeds, NO, -.02); else if (r() < .85) add(X, Z, .7, .62 + r() * .25, TUFT.grass2, NO, .12);
      continue;
    }
    if (y < -.2) { if (r() < .05) add(X, Z, .8, .5, TUFT.weeds, NO, 0); continue; }
    if (r() > .5 + n * .75) continue;
    const u = r();
    if (p > .6 && u < .5) add(X, Z, .95, .8 + r() * .35, TUFT.poppy, POP[(noise.at(X * .013, Z * .013) * 9 | 0) % 4], .02);
    else if (p < .36 && u < .36) add(X, Z, .95, .72 + r() * .3, TUFT.daisy, WHT, .03);
    else if (ri < 1.8 && u < .5) add(X, Z, 1.1, 1.5 + r() * .6, TUFT.grass2, NO, 0);
    else if ((ri < 4 || ro < 1) && n > .5 && u < .72) add(X, Z, 1, .85 + r() * .3, TUFT.lily, RED[r() * 3 | 0], .02);
    else add(X, Z, 1.05 + r() * .5, (.6 + r() * .5) * (.75 + n * .7), [0, 1, 2, 2, 0, 3][r() * 6 | 0], NO, .03 + (n - .5) * .1);
  }
  const base = new THREE.PlaneGeometry(1, 1, 1, LITE ? 2 : 3); base.translate(0, .5, 0);
  const tufts = makeTufts(), group = new THREE.Group();
  const M = LITE ? mat(BLADE_V, BLADE_F, { uTuft: { value: tufts } }, { side: 2, alphaToCoverage: true }) : mat(`
    attribute vec4 iA; attribute vec2 iB; attribute vec4 iC; varying vec2 vUv, vP; varying float vH, vShade, vSt, vGust, vBr; varying vec3 vFl;
    void main() {
      vec2 p = iA.xy; float y = position.y, seed = iB.y; vec4 st = texture2D(uStain, wuv(p));
      float cell = iB.x; vUv = (vec2(mod(cell, 4.), floor(cell / 4.)) + vec2(uv.x * .97 + .015, .985 - y * .97)) / vec2(4., 2.);
      float g = texture2D(uNoise, p * .012 + vec2(-uTime * .05, uTime * .018)).r; vGust = smoothstep(.5, .72, g) * y;
      float down = smoothstep(.2, .75, st.b), k = y * y;
      vec2 push = (st.rg * 2. - 1.) * down * 1.05, d = p - uWolf.xy; float l = length(d), nw = smoothstep(uWolf.z * 1.25, uWolf.z * .3, l) * uWolf.w; push += d / max(l, .1) * nw * 1.1;
      float rr = length(p - uRing.xy) - uRing.z; push += normalize(p - uRing.xy + .001) * exp(-rr * rr * .8) * uRing.w * 1.5;
      float bend = clamp(length(push), 0., 1.2), h = iA.w * (1. - .5 * down) * (1. - .45 * min(bend, 1.)) * (1. - uPx * smoothstep(.2, .6, st.b));
      vec3 w = vec3(p.x, 0., p.y); w.x += position.x * iA.z; w.y += y * h; w.z -= y * h * .32;
      w.xz += push * k * iA.w * .8; w.x += (sin(uTime * 1.9 + p.x * .5 + p.y * .23 + seed * 2.) * .06 + (g - .4) * .42) * k * iA.w;
      vec4 b = projectionMatrix * viewMatrix * vec4(p.x, 0., p.y, 1.); vec2 s = b.xy / b.w * .5 + .5; vShade = max(smoothstep(.25, .7, texture2D(uShadow, s).r) * .92, cloud(p));
      vH = y; vP = p; vSt = st.b + (seed - .5) * .16 * step(.05, st.b); vFl = iC.rgb; vBr = iC.a + (seed - .5) * .07; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`, `
    varying vec2 vUv, vP; varying float vH, vShade, vSt, vGust, vBr; varying vec3 vFl; uniform sampler2D uTuft;
    void main() {
      vec4 t = texture2D(uTuft, vUv); float a = clamp((t.a - .45) / max(fwidth(t.a), .001) + .5, 0., 1.); if (a < .1) discard;
      vec3 g = texture2D(uGround, wuv(vP)).rgb; float l = floor(t.r * 4. + .5) / 4.;
      vec3 c = g * mix(.96, 1.03, vH) + (l - .42) * vec3(.3, .3, .13) * vH + vBr + vGust * vec3(.13, .12, .05);
      c = mix(c, vFl * (.62 + .5 * l) + vGust * .08, t.g * step(.01, vFl.r + vFl.g)); 
      c = mix(c, g, uPx * .6 * (1. - t.g)); vec3 day = c * mix(uLit, uShade, vShade);
      vec3 nite = mix(nightSky(vP), nightTint(c) * 1.12 + vec3(.03, .02, .07) * vH, vH * .85) + vec3(.2, .25, .42) * pow(vH, 3.) * l * .55;
      gl_FragColor = vec4(dusk(day, nite * mix(1., .7, vShade), vSt), a);
    }`, { uTuft: { value: tufts } }, { side: 2, alphaToCoverage: true });
  let count = 0;
  tiles.forEach((t, i) => {
    if (!t.length) return; t.sort(LITE ? (a, b) => a[5] - b[5] : (a, b) => b[1] - a[1]); // near rows first, so hidden ones are skipped by the depth test
    const g = new THREE.InstancedBufferGeometry(); g.index = base.index; g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); g.instanceCount = t.length; count += t.length;
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(new Float32Array(t.flatMap(q => q.slice(0, 4))), 4)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(new Float32Array(t.flatMap(q => q.slice(4, 6))), 2)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(new Float32Array(t.flatMap(q => q.slice(6, 10))), 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(((i % TX + .5) / TX - .5) * W, .5, ((Math.floor(i / TX) + .5) / TZ - .5) * H), Math.hypot(W / TX, H / TZ) / 2 + 4);
    const m = new THREE.Mesh(g, M); m.renderOrder = 3; group.add(m); g.userData.n = t.length;
  });
  // a slower phone keeps some of the tufts, evenly, everywhere
  group.userData.keep = (k) => { for (const m of group.children) m.geometry.instanceCount = Math.ceil(m.geometry.userData.n * k); };
  group.userData.count = count; return group;
}

// ---------- trees and bamboo. A cut leaves the foot standing; the top slides off along the cut, then goes over.
const TREES = { // four tones each, dark to light; trunk height; leaf brush (0 dabs, 1 slender, 2 needles)
  camphor: { p: [0x2f5a44, 0x4a8148, 0x74a549, 0xb4cc5b], h: 1.6, k: 0 }, cedar: { p: [0x1d4a48, 0x2c6a5c, 0x468a66, 0x82b77c], h: 1.2, k: 0 }, ginkgo: { p: [0xb87a2a, 0xdca53a, 0xf3c94e, 0xfde98a], h: 1.5, k: 0 },
  cherry: { p: [0xa85079, 0xd87798, 0xf4a7b6, 0xffdcd8], h: 1.45, k: 0 }, maple: { p: [0x8e2a2c, 0xc83e2c, 0xe9602f, 0xfb9a4c], h: 1.45, k: 0 }, pine: { p: [0x1c4446, 0x2b6053, 0x4a8559, 0x8db56c], h: 1.7, k: 2 },
  bamboo: { p: [0x3c6b3c, 0x5f9440, 0x93b94a, 0xcfdd6c], h: 0, k: 1 },
};
export const SPECIES = Object.keys(TREES);
export function growTrees(list) {
  const r = rng(31), n = list.length, cards = [], trunks = [];
  const card = (t, id, X, Y, Z, size, nx, ny, nz) => cards.push([t.x, t.z, id, SPECIES.indexOf(t.k), X, Y, Z, size, nx, ny, nz, r()]);
  list.forEach((t, id) => {
    const T = TREES[t.k], s = t.s; t.id = id;
    if (t.k === 'bamboo') {
      const m = 3 + (r() * 2 | 0), o = r() * 6; t.top = 5 * s;
      for (let i = 0; i < m; i++) { const a = o + i / m * 6.283, q = .3 + r() * .34, ox = Math.cos(a) * q * s, oz = Math.sin(a) * q * s, h = (4.7 + r() * 1.7) * s, lx = (r() - .5) * .9, lz = (r() - .5) * .5, R = .1 + r() * .035; for (const top of [0, 1]) trunks.push([t.x, t.z, id, s, h, R, r(), top, ox, oz, lx, lz]);
        const c = t.edge ? 6 : 9; for (let j = 0; j < c; j++) { const y = lerp(.42, 1.02, (j + r() * .6) / c), b = r() * 6.283, w = (1 - y) * .7 + .25; card(t, id, ox + lx * y * y + Math.cos(b) * w, y * h, oz + lz * y * y + Math.sin(b) * w, (1.1 + r() * .6) * s, Math.cos(b) * .5, .45 + y * .4, Math.sin(b) * .5); } }
      return;
    }
    const clumps = [];
    if (t.k === 'cedar') for (let i = 0; i < 6; i++) clumps.push([0, T.h + .35 + i * .68, 0, 1.28 - i * .19, .62]);
    else if (t.k === 'pine') { const o = r() * 6; for (let i = 0; i < 6; i++) { const a = o + i * 2.4, q = i === 5 ? .15 : 1.15 - i * .1; clumps.push([Math.cos(a) * q, T.h + .1 + i * .42, Math.sin(a) * q * .85, i === 5 ? .85 : .82 - i * .03, .42]); } }
    else { clumps.push([0, T.h + 1.35, 0, 1.3, .9]); const m = 4 + (r() * 2 | 0), o = r() * 6; for (let i = 0; i < m; i++) { const a = o + i / m * 6.283; clumps.push([Math.cos(a) * (.85 + r() * .3), T.h + .75 + r() * .75, Math.sin(a) * (.75 + r() * .3), .82 + r() * .3, .85]); } clumps.push([(r() - .5) * .6, T.h + 2.15, (r() - .5) * .5, .88, .85]); }
    const mid = T.h + 1.4; t.top = (T.h + 3) * s;
    for (const [cx, cy, cz, cr, sq] of clumps) { const m = Math.round((t.k === 'pine' ? 12 : 11) * cr * (t.edge ? .75 : 1)); for (let i = 0; i < m; i++) { const u = r() * 2 - 1, a = r() * 6.283, q = Math.sqrt(1 - u * u), nx = q * Math.cos(a), ny = u, nz = q * Math.sin(a) * .9 + .25, X = cx + nx * cr * .72, Y = cy + ny * cr * .72 * sq, Z = cz + nz * cr * .72, bl = Math.hypot(X, Y - mid, Z) + .01; card(t, id, X * s, Y * s, Z * s, (1.05 + r() * .5) * s * (t.edge ? 1.12 : 1) * (t.k === 'cedar' ? .85 : 1), nx * .45 + X / bl * .6, ny * (t.k === 'pine' ? .9 : .45) + (Y - mid) / bl * (t.k === 'pine' ? .2 : .7), nz * .3 + Z / bl * .5); } }
    for (const top of [0, 1]) trunks.push([t.x, t.z, id, s, (T.h + (t.k === 'pine' ? 2.1 : 1.2)) * s, (t.k === 'pine' ? .2 : .19) * s, r(), top, 0, 0, t.k === 'pine' ? (id % 2 ? .5 : -.5) * s : 0, 0]);
  });
  // row 0: when it was let go, which way it falls, how high it was cut. row 1: when it was cut, how steep.
  const state = new Float32Array(n * 8), st = new THREE.DataTexture(state, n, 2, THREE.RGBAFormat, THREE.FloatType), clear = () => { state.fill(0); for (let i = 0; i < n; i++) { state[i * 4] = -1; state[(n + i) * 4] = -1; } st.needsUpdate = true; }; clear();
  const FALL = `
    uniform sampler2D uTree; uniform float uN;
    vec4 st0(float id) { return texture2D(uTree, vec2((id + .5) / uN, .25)); } vec4 st1(float id) { return texture2D(uTree, vec2((id + .5) / uN, .75)); }
    float above(vec3 p, vec4 s, vec4 k) { return p.y - s.w + dot(p.xz, s.yz) * k.y; }
    vec3 fell(vec3 p, vec4 s, vec4 k, out float age) {
      age = s.x < 0. ? -1. : uTime - s.x; if (age < 0.) return p;
      float sl = min(age * age * 6.5, 1.5), a = min(1.5, pow(max(0., age - .1), 2.) * 4.2), c = cos(a), q = sin(a); vec2 d = s.yz; vec3 v = p - vec3(0., s.w, 0.); float al = dot(v.xz, d);
      v.xz += d * (al * c + v.y * q - al); v.y = v.y * c - al * q; float drop = min(max(0., s.w - .2), sl * k.y + pow(max(0., age - .22), 2.) * 7.);
      return v + vec3(d.x * sl, s.w - drop, d.y * sl); }`;
  const quad = new THREE.PlaneGeometry(1, 1), lg = new THREE.InstancedBufferGeometry(); lg.index = quad.index; lg.setAttribute('position', quad.attributes.position); lg.setAttribute('uv', quad.attributes.uv); lg.instanceCount = cards.length;
  const at = (o, a, b) => new THREE.InstancedBufferAttribute(new Float32Array(o.flatMap(c => c.slice(a, b))), b - a);
  cards.sort((a, b) => (b[1] + b[6]) - (a[1] + a[6]));
  lg.setAttribute('iA', at(cards, 0, 4)); lg.setAttribute('iB', at(cards, 4, 8)); lg.setAttribute('iN', at(cards, 8, 12));
  const ex = { uTree: { value: st }, uN: { value: n }, uLeaf: { value: makeLeaves() }, uPal: { value: SPECIES.flatMap(k => TREES[k].p.map(h => new THREE.Vector3(...hex(h)))) }, uKind: { value: SPECIES.map(k => TREES[k].k) } };
  const LV = FALL + `
    uniform float uKind[${SPECIES.length}]; attribute vec4 iA, iB, iN; varying vec2 vUv, vB; varying float vL, vSp, vSt, vSh, vGone, vSeed;
    void main() {
      vec4 s = st0(iA.z), k = st1(iA.z); float age, seed = iN.w; vec3 p = iB.xyz; vec3 q = fell(p, s, k, age); int sp = int(iA.w + .5); float kind = uKind[sp];
      float sway = sin(uTime * 1.3 + iA.x * .3 + iA.y * .2 + seed * 1.4) * (kind > .5 && kind < 1.5 ? .034 : .018) * p.y; q.x += sway; float sz = iB.w; vGone = 0.;
      if (age > .5) { float t = age - .5 - seed * .2; if (t > 0.) { vec2 d = s.yz; float an = seed * 40.; vec3 v = vec3(d * (2. + 4. * fract(seed * 7.)) + vec2(cos(an), sin(an)) * 5., 3. + 5. * fract(seed * 13.)).xzy; float dr = (1. - exp(-t * 1.9)) / 1.9; q += v * dr + vec3(sin(t * 5. + an) * .4 * t, -1.4 * t * t, 0.); q.y = max(q.y, .08); sz *= max(0., 1. - t / (.95 + fract(seed * 5.) * .7)) * (.42 + .58 * exp(-t * 9.)); vGone = smoothstep(0., .5, t); } }
      vec3 w = vec3(iA.x, 0., iA.y) + q; float r = (kind < .5 ? seed * 6.28 : (seed - .5) * .9) + sway * 1.5 + vGone * 5. * (seed - .5), c = cos(r), h = sin(r); vec2 o = mat2(c, h, -h, c) * position.xy * sz;
      float f = fract(seed * 31.), cell = kind < .5 ? floor(f * 4.) : kind < 1.5 ? 4. + floor(f * 2.) : 6. + floor(f * 2.); vUv = (vec2(mod(cell, 4.), floor(cell / 4.)) + vec2(uv.x, kind < .5 ? uv.y : 1. - uv.y)) / vec2(4., 2.); vB = vec2(iA.x, age > 0. ? 999. : iA.y); vSeed = seed; vSp = iA.w;
      vec3 L = normalize(vec3(-.62, .82, .12)); vL = dot(normalize(iN.xyz), L) * .5 + .5; vSh = cloud(iA.xy);
      vSt = texture2D(uStain, wuv(iA.xy)).b * (k.x > 0. && s.x < 0. ? 0. : k.x > 0. ? smoothstep(.0, .5, age) : 1.);
      #ifdef SHADOW
        w.xz += uSun * w.y + o * .8; w.y = 0.; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
      #else
        vec4 v = viewMatrix * vec4(w, 1.); v.xy += o; gl_Position = projectionMatrix * v;
      #endif
    }`;
  const LF = `
    uniform sampler2D uLeaf; uniform vec3 uPal[${SPECIES.length * 4}]; varying vec2 vUv, vB; varying float vL, vSp, vSt, vSh, vGone, vSeed;
    void main() {
      vec4 t = texture2D(uLeaf, vUv);
      #ifdef SHADOW
        if (t.a < .4) discard; gl_FragColor = vec4(1.);
      #else
        float a = clamp((t.a - .45) / max(fwidth(t.a), .001) + .5, 0., 1.) * peek(vB.y + 1.); if (a < .1) discard;
        float l = clamp((vL - .5) * 1.25 + .5 + (t.r - .5) * .55 + (vSeed - .5) * .12, 0., .999) * 4.; int i = int(vSp + .5) * 4 + int(l); vec3 c = uPal[i] * (.97 + .06 * fract(l));
        vec3 day = c * mix(uLit, uShade, vSh); gl_FragColor = vec4(dusk(day, nightTint(c) * 1.15, max(smoothstep(.3, 1., vSt) * .9, vGone * .9)), a);
      #endif
    }`;
  const LV2 = LV.replace('uniform float uKind', `uniform vec3 uPal[${SPECIES.length * 4}]; varying vec3 vC0, vC1; varying float vA; uniform float uKind`).replace('vec4 v = viewMatrix * vec4(w, 1.); v.xy += o; gl_Position = projectionMatrix * v;', `vec4 v = viewMatrix * vec4(w, 1.); vA = peekV(projectionMatrix * v, vB.y + 1.); v.xy += o; gl_Position = projectionMatrix * v; float tone = ((vL - .5) * 1.25 + .5 + (vSeed - .5) * .12) * 4.; int base = int(vSp + .5) * 4; vec3 lit = mix(uLit, uShade, vSh); vC0 = uPal[base + int(clamp(tone - .5, 0., 3.))] * lit; vC1 = uPal[base + int(clamp(tone + .5, 0., 3.))] * lit; vSt = max(smoothstep(.3, 1., vSt) * .9, vGone * .9);`), LF2 = `
    uniform sampler2D uLeaf; varying vec2 vUv; varying vec3 vC0, vC1; varying float vA, vSt;
    void main() { vec4 t = texture2D(uLeaf, vUv); float a = clamp((t.a - .45) / max(fwidth(t.a), .001) + .5, 0., 1.) * vA; if (a < .1) discard; vec3 c = mix(vC0, vC1, smoothstep(.46, .54, t.r)); if (vSt > .16) c = dusk(c, nightTint(c) * 1.15, vSt); gl_FragColor = vec4(c, a); }`;
  const leaves = new THREE.Mesh(lg, mat(LITE ? LV2 : LV, LITE ? LF2 : LF, ex, { side: 2, alphaToCoverage: true })); leaves.frustumCulled = false; leaves.renderOrder = 2;
  const cyl = new THREE.CylinderGeometry(.6, 1, 1, LITE ? 6 : 9, LITE ? 3 : 6, true); cyl.translate(0, .5, 0); const tg = new THREE.InstancedBufferGeometry(); tg.index = cyl.index; tg.setAttribute('position', cyl.attributes.position); tg.setAttribute('normal', cyl.attributes.normal); tg.instanceCount = trunks.length; tg.setAttribute('iA', at(trunks, 0, 4)); tg.setAttribute('iB', at(trunks, 4, 8)); tg.setAttribute('iO', at(trunks, 8, 12));
  const TV = FALL + `
    attribute vec4 iA, iB, iO; varying float vL, vSt, vSh, vY, vCut, vHeld, vBam, vH; varying vec2 vQ; varying vec3 vW;
    void main() {
      vec4 s = st0(iA.z), k = st1(iA.z); float age, y = position.y, cut = step(0., k.x), top = iB.w; vBam = step(.001, abs(iO.x) + abs(iO.y)); float R = iB.y * (vBam > .5 ? iA.w * (1. - .9 * pow(y, 5.)) : 1. + .8 * pow(1. - y, 5.));
      vec3 p = vec3(position.xz * R, y * iB.x).xzy; p.xz += iO.xy + iO.zw * y * y; if (vBam < .5) p.x += sin(y * 3. + iB.z * 9.) * .09 * iA.w; vH = p.y;
      vCut = cut < .5 ? (top > .5 ? -1. : 1.) : (top > .5 ? 1. : -1.) * above(p, s, k); vHeld = cut * (s.x < 0. ? 1. : exp(-max(0., uTime - s.x) * 8.));
      vec3 q = p; if (top > .5) { q = fell(p, s, k, age); if (age > 1.25) q.y -= (age - 1.25) * .9; if (cut < .5) q = vec3(0., -9., 0.); } else age = -1.;
      vec3 w = vec3(iA.x, 0., iA.y) + q; vL = dot(normal, normalize(vec3(-.7, .3, .3))); vSt = max(texture2D(uStain, wuv(iA.xy)).b * (k.x > 0. && s.x < 0. ? 0. : 1.), smoothstep(.4, 1.3, age)); vSh = cloud(iA.xy); vY = y; vQ = vec2(position.x * 3., y * 5. + iB.z * 9.); vW = w;
      #ifdef SHADOW
        w.xz += uSun * w.y; w.y = 0.;
      #endif
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`;
  const TF = `varying float vL, vSt, vSh, vY, vCut, vHeld, vBam, vH; varying vec2 vQ; varying vec3 vW; void main() { if (vCut < 0.) discard;
      #ifdef SHADOW
        gl_FragColor = vec4(1.);
      #else
      if (!gl_FrontFacing) { vec3 sky = nightSky(vW.xz * 3.) * 1.3 + vec3(.1, .08, .2); gl_FragColor = vec4(mix(sky, vec3(1., .74, .5), vBam * .25), peek(vW.z)); return; }
      float n = texture2D(uNoise, vQ * vec2(.09, .02)).b; vec3 c = mix(vec3(.27, .19, .2), vec3(.62, .43, .31), smoothstep(-.1, .1, vL + (n - .5) * .9)) * (1. - .35 * smoothstep(.5, .9, vY));
      if (vBam > .5) { float j = abs(fract(vH * 1.7) - .5) * 2.; c = mix(vec3(.34, .52, .27), vec3(.72, .82, .4), smoothstep(-.25, .15, vL + (n - .5) * .4)); c = mix(c, vec3(.93, .93, .68), smoothstep(.86, .93, j)); c *= 1. - .4 * smoothstep(.975, .99, j); }
      c = dusk(c * mix(uLit, uShade, vSh), nightTint(c) * 1.1, vSt); c = mix(c, vec3(1., .78, .56), smoothstep(.07, .0, vCut) * .8 * step(vCut, .5)); c = mix(c, vec3(.9, .98, 1.), smoothstep(.1, .02, vCut) * vHeld); gl_FragColor = vec4(c, peek(vW.z));
      #endif
    }`;
  const trunk = new THREE.Mesh(tg, mat(TV, TF, ex, { side: 2, alphaToCoverage: true })); trunk.frustumCulled = false;
  const g = new THREE.Group(); g.add(leaves, trunk, caster(lg, LV, ex, { still: true }, LF), caster(tg, TV, ex, { still: true }, TF));
  return { group: g, cards: cards.length,
    cut(t, dx, dz, h, steep, time) { const i = t.id * 4, j = (n + t.id) * 4; state[i + 1] = dx; state[i + 2] = dz; state[i + 3] = h; state[j] = time; state[j + 1] = steep; st.needsUpdate = true; },
    drop(t, time) { state[t.id * 4] = time; st.needsUpdate = true; }, reset: clear };
}
