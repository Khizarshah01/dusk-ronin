import * as THREE from 'three';
import { makeNoise, clamp, lerp, sstep, rng } from './paint.js';
import { U, WORLD, LITE, SHADOW_LAYER, mat, caster } from './shared.js';
import { paintGround, growGrass, growTrees, riverAt, field, RIVER, POND } from './land.js';
import { buildThings } from './things.js';
import { buildShards, buildStain } from './ink.js';
import { buildCast, buildFoes } from './ronin.js';
import { buildDragons } from './dragon.js';
import { buildAudio } from './audio.js';
import { buildScreen } from './screen.js';

THREE.ColorManagement.enabled = false;
const $ = (id) => document.getElementById(id), DEV = location.hash === '#dev', TOUCH = matchMedia('(pointer: coarse)').matches, CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canvas = $('c'), ROUND = 60, HX = WORLD.w / 2 - 2.5, HZ = WORLD.h / 2 - 2.5;
let renderer; try { const context = canvas.getContext('webgl2', { alpha: false, antialias: true, stencil: LITE, powerPreference: 'high-performance' }); if (!context) throw 0; renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, stencil: LITE }); } catch { $('load').textContent = 'This game needs WebGL, which this browser has turned off.'; throw new Error('no webgl'); }
renderer.outputColorSpace = THREE.LinearSRGBColorSpace; renderer.autoClear = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(24, 1, 4, 1600), t00 = performance.now(), rest = () => new Promise(f => setTimeout(f, 0));

await rest(); const noise = makeNoise(); U.uNoise.value = noise.tex; await rest();
scene.add(paintGround(noise, TOUCH ? 3072 : 4096)); await rest();
const world = buildThings(noise); scene.add(world.group);
const trees = growTrees(world.trees); scene.add(trees.group); await rest();
const grass = growGrass(noise, !TOUCH); scene.add(grass);
const me = buildCast(); scene.add(me.group); const foes = buildFoes(me), fx = buildShards(LITE ? 520 : 1200); scene.add(fx.group);
const stain = buildStain(renderer), shadow = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); U.uShadow.value = shadow.texture;
const snd = buildAudio(), R = Math.random; let ready = false, reseat = null;
const stage = buildScreen({ $, TOUCH, resized: () => { if (!ready) return; size(); reseat?.(); }, picked: () => { tier = stage.opt.fast ? 2 : 0; half = false; since = performance.now(); size(); }, snd }), paused = () => stage.sheet;
document.body.classList.toggle('touch', TOUCH);

// ---------- koi in the river, white birds on the banks
const life = (() => {
  const parts = [], fin = (a, y = 0) => { for (const [x, z] of a) parts.push(x, y, z); }; const body = [[.5, 0], [.34, .13], [.05, .17], [-.3, .08], [-.42, 0], [-.3, -.08], [.05, -.17], [.34, -.13]]; for (let i = 1; i < 7; i++) fin([body[0], body[i], body[i + 1]]); fin([[-.38, 0], [-.72, .2], [-.6, 0]]); fin([[-.38, 0], [-.6, 0], [-.72, -.2]]); fin([[.14, .15], [-.04, .36], [-.06, .15]]); fin([[.14, -.15], [-.06, -.15], [-.04, -.36]]);
  const N = 34, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(parts), 3)); const A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), K = new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2); A.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iA', A); g.setAttribute('iK', K); g.instanceCount = N;
  const m = new THREE.Mesh(g, mat(`attribute vec4 iA; attribute vec2 iK; varying vec2 vP, vK; varying float vSt; void main() { vec3 p = position; p.z += sin(uTime * 7. * iK.y + p.x * 4.) * .12 * (.5 - p.x); vP = position.xz; vK = iK; float c = cos(iA.w), s = sin(iA.w); p *= 1.5 * iK.y; vec2 w = iA.xz + vec2(p.x * c - p.z * s, p.x * s + p.z * c); vSt = texture2D(uStain, wuv(w)).b; gl_Position = projectionMatrix * viewMatrix * vec4(w.x, iA.y, w.y, 1.); }`, `varying vec2 vP, vK; varying float vSt; void main() { float n = texture2D(uNoise, vP * .28 + vK.x).b; vec3 a = vK.x < .4 ? vec3(.96, .36, .13) : vK.x < .75 ? vec3(.99, .96, .9) : vec3(.99, .74, .24), c = mix(a, vK.x < .4 ? vec3(.99, .95, .88) : vec3(.94, .28, .12), step(.55, n)); gl_FragColor = vec4(mix(c * uLit, c * vec3(.86, .82, 1.) + vec3(.03, .03, .1), smoothstep(.4, .7, vSt)), 1.); }`, {}, { side: 2 })); m.frustumCulled = false; m.renderOrder = 1; scene.add(m);
  const koi = [], r = rng(12); for (let i = 0; i < N; i++) { koi.push({ u: r(), z: (r() - .5) * 3, v: (.4 + r() * .5) * (r() < .35 ? -1 : 1), pond: i > 25, a: r() * 6.28, s: 0 }); K.array.set([r(), .8 + r() * .5], i * 2); }
  const at = (u) => { const q = clamp(u, 0, .9999) * (RIVER.length - 1), i = q | 0, f = q - i, a = RIVER[i], b = RIVER[i + 1]; return [lerp(a[0], b[0], f), lerp(a[1], b[1], f), Math.atan2(b[1] - a[1], b[0] - a[0])]; };
  const kstep = (dt, x, z) => koi.forEach((k, i) => { const e = Math.sin(time * .5 + i); if (k.pond) { k.a += dt * .25 * k.v; const q = 1.3 + (i % 4) * .55; A.array.set([POND.x + Math.cos(k.a) * q * 1.6, .05, POND.z + 1 + Math.sin(k.a) * q, k.a + (k.v > 0 ? 1.57 : -1.57)], i * 4); return; } const [X, Z, h] = at(k.u), px = X - Math.sin(h) * (k.z + e * .4), pz = Z + Math.cos(h) * (k.z + e * .4); if (Math.hypot(px - x, pz - z) < 3.4) k.s = 1; k.s *= Math.exp(-dt); k.u += k.v * dt * (.006 + k.s * .05); if (k.u > .9) k.u = .12; if (k.u < .1) k.u = .88; A.array.set([px, .05, pz, h + (k.v > 0 ? 0 : Math.PI) + e * .12], i * 4); });
  const BN = 36, bg = new THREE.InstancedBufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([.44, 0, 0, -.3, .02, .07, -.3, .02, -.07, .16, .03, 0, -.12, .03, 0, -.1, 0, .72, .16, .03, 0, -.1, 0, -.72, -.12, .03, 0]), 3)); const bA = new THREE.InstancedBufferAttribute(new Float32Array(BN * 4), 4), bH = new THREE.InstancedBufferAttribute(new Float32Array(BN * 2), 2); bg.setAttribute('iA', bA); bg.setAttribute('iH', bH); bg.instanceCount = BN;
  const bv = `attribute vec4 iA; attribute vec2 iH; varying float vK; void main() { float c = cos(iH.x), s = sin(iH.x), f = smoothstep(.1, .72, abs(position.z)); vec3 p = position; p.y += f * sin(iH.y) * .42; p.z *= .55 + .45 * abs(cos(iH.y)); p = vec3(p.x * c - p.z * s, p.y, p.x * s + p.z * c) * iA.w + iA.xyz; vK = f;
    #ifdef SHADOW
      p.xz += uSun * p.y; p.y = 0.;
    #endif
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`;
  const bm = new THREE.Mesh(bg, mat(bv, `varying float vK; void main() { gl_FragColor = vec4(mix(vec3(1., .99, .95), vec3(.24, .22, .32), step(.62, vK)) * mix(vec3(1.), uLit, .6), 1.); }`, {}, { side: 2 })); bm.frustumCulled = false; scene.add(bm, caster(bg, bv));
  const birds = [], SP = [[-9.6, 6.4], [30, -16.8], [22.6, 14]], breset = () => { const r = rng(5); birds.length = 0; for (const [x, z] of SP) for (let i = 0; i < 12; i++) birds.push({ x: x + (r() - .5) * 6, y: .12, z: z + (r() - .5) * 4, h: r() * 6.28, f: 0, k: r(), up: 0 }); };
  const bstep = (dt, wx, wz) => { birds.forEach((b, i) => { if (!b.up && Math.hypot(b.x - wx, b.z - wz) < 6.5 + b.k * 3 && S.st === 'play') { b.up = .01; b.h = Math.atan2(b.z - wz, b.x - wx) + (b.k - .5); } if (b.up) { b.up += dt; const v = 6 + b.k * 3; b.x += Math.cos(b.h) * v * dt; b.z += Math.sin(b.h) * v * dt; b.y += Math.max(0, 3.4 - b.up * 2.2) * dt * (1 + b.k); b.h += (b.k - .5) * dt; b.f += dt * 22; } bA.array.set([b.x, b.y, b.z, b.up > 5 ? 0 : b.up ? 1.15 : .85], i * 4); bH.array[i * 2] = b.h; bH.array[i * 2 + 1] = b.up ? b.f : 1.35; }); bA.needsUpdate = bH.needsUpdate = true; };
  return { reset: breset, step(dt, x, z) { kstep(dt, x, z); A.needsUpdate = true; bstep(dt, x, z); } };
})();

// ---------- state
const S = { st: 'idle', mode: 'run', held: [], queue: [], lines: [] };
const ptr = { on: false, x: 0, y: 0, id: -1, t: 0, mx: 0, sx: 0, sy: 0 }, keys = {}, ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), P = new THREE.Vector3(), tmp = new THREE.Vector3(), focus = new THREE.Vector3(), START = [-1.6, 5.1, .75];
let dpr = 1, time = 0, view = 11, stampX = 0, stampZ = 0, W = 1, H = 1, endT = 0, noteT = 0, lastPct = -1;
const ground = (x, y, o = P) => { ndc.set(x / W * 2 - 1, 1 - y / H * 2); ray.setFromCamera(ndc, cam); const d = ray.ray, k = -(d.origin.y - .4) / d.direction.y; return o.copy(d.origin).addScaledVector(d.direction, k); };
const say = (t, s = 0) => { const h = $('hint'); if (h.textContent !== t && t) h.textContent = t; h.classList.toggle('show', !!t); noteT = s; };
function reset() {
  world.reset(); trees.reset(); foes.reset(); dragons.reset(); life.reset(); stain.clear(); fx.live.length = 0; me.arcs.live.length = 0;
  Object.assign(S, { st: 'idle', t: 0, left: ROUND, hold: false, holdT: 0, held: [], queue: [], lines: [], shake: 0, stop: 0, mode: 'run', broke: 0, best: 0, v: 0, buf: null, dash: null, idle: 0, sumi: 0, sumiT: 0, hurt: 0, safe: 0, side: 1, punch: 0, moon: 0, taught: 0, broken: 0, hp: 100, lag: 100, calm: 0, heal: false, dead: false, by: '', wave: 0, dawn: 12, slain: 0, told: {} });
  Object.assign(me, { x: START[0], z: START[1], y: 0, h: START[2], lean: 0, size: 1.5, run: 0, ph: .8, pose: 'ready', k: 12, blade: 1, hot: 0, sh: 0 }); me.reset(); stampX = me.x; stampZ = me.z; view = 11;
  stain.bloom(me.x, me.z, 1.9); for (let i = 0; i < 9; i++) stain.bloom(me.x - .7 - i * .62, me.z - .5 - i * .46, 1.2 - i * .05); for (let i = 0; i < 30; i++) stain.step(.03);
  endT = 0; document.body.classList.remove('play', 'end', 'fight'); $('hurt').classList.remove('low'); $('pct').textContent = '0'; focus.set(me.x, 0, me.z); lastPct = -1; U.uPx.value = 0; U.uSumi.value = 0; chain(0);
}
function begin() { if (S.st !== 'idle') return; S.st = 'play'; S.t = 0; document.body.classList.add('play'); stage.begin(); snd.start(); snd.drums(true); say(TOUCH ? 'Drag one thumb to walk. The red button dashes and cuts.' : 'Click a spot to dash there and cut everything on the way.', 5); }
let shownChain = 0; function chain(n, cls = '') { const b = $('chain'), c = $('combo'); if (n === shownChain && !cls) return; shownChain = n; b.className = 'num ' + cls; if (n) { c.textContent = n; b.classList.add('show'); c.style.animation = 'none'; void c.offsetWidth; c.style.animation = ''; } }

// ---------- the cut. The blade passes, a line of light stays, and nothing falls until the sword is home.
const WOOD = [.6, .43, .32], LEAF = { camphor: [[.46, .65, .29], [.7, .8, .36]], cedar: [[.27, .52, .4], [.5, .69, .47]], ginkgo: [[.95, .79, .3], [.99, .9, .55]], cherry: [[.96, .66, .72], [1, .87, .86]], maple: [[.91, .37, .18], [.98, .6, .3], [.78, .2, .15]], pine: [[.25, .47, .35], [.48, .66, .42]], bamboo: [[.58, .72, .3], [.8, .86, .45]] };
const bits = (n, x, y, z, dx, dz, c, len, w, up = 4, sp = 1) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, q = (1.5 + R() * 4) * sp; fx.bit(x + (R() - .5) * .8, y + (R() - .3) * .6, z + (R() - .5) * .8, dx * 5 + Math.cos(a) * q, up * (.4 + R()), dz * 5 + Math.sin(a) * q, len * (.6 + R() * .8), w * (.7 + R() * .6), .7 + R() * .7, Array.isArray(c[0]) ? c[R() * c.length | 0] : c); } };
const petals = (n, x, y, z, c) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, q = 1 + R() * 4; fx.bit(x, y + R() * .8, z, Math.cos(a) * q, 1.5 + R() * 4, Math.sin(a) * q, .2 + R() * .12, .13 + R() * .06, 1.2 + R() * 1.2, c[R() * c.length | 0], 2.4, 1.6); } };
function slice(t, dx, dz, tilt) {
  if (t.dead || t.held) return; const nx = -dz * Math.sin(tilt), nz = dx * Math.sin(tilt), ny = Math.cos(tilt), high = t.big ? clamp(t.top * .34, 1.5, 3) : Math.min(1.35 + R() * .35, t.top * .6), px = t.big ? me.x : t.x, pz = t.big ? me.z : t.z;
  if (t.foe) { t.held = true; t.cutN = [dx, 0, dz]; bits(4, t.x, 1.6, t.z, dx, dz, [[1, 1, 1]], .3, .05, 3); }
  else if (t.tree) { const h = Math.hypot(nx, nz) || 1; t.held = true; const y = (t.k === 'bamboo' ? .95 + R() * .9 : .95 * t.s + .15); trees.cut(t, nx / h, nz / h, y, Math.max(.35, h / ny), time); t.dir = [nx / h, 0, nz / h]; bits(t.k === 'bamboo' ? 2 : 3, t.x, y, t.z, dx * .5, dz * .5, t.k === 'bamboo' ? [.9, .92, .6] : WOOD, .22, .05, 3); }
  else { let c = world.cut(t, px, high, pz, nx, ny, nz); if (!c && !t.up.length) c = world.cut(t, t.x, t.top * .5, t.z, nx, ny, nz); if (!t.up.length) { t.held = false; return; } bits(t.big ? 10 : 3, t.big ? me.x : t.x, high, t.big ? me.z : t.z, dx, dz, [[.95, .88, .76], WOOD], .26, .07, 3); }
  S.held.push(t); snd.cut(S.held.length - 1, t.big); S.idle = 0; if (S.held.length > 1) chain(S.held.length); S.shake = Math.max(S.shake, t.big ? .16 : .05); if (t.foe) S.shake = Math.max(S.shake, .14);
  if (!S.taught && S.held.length >= 3) { S.taught = 1; say('Now let go. When he sheathes the sword, it all falls.', 4.5); }
}
function reach(x0, z0, x1, z1, rad, dx, dz, tilt) { // everything the blade crossed between two frames
  const ex = x1 - x0, ez = z1 - z0, l2 = ex * ex + ez * ez || 1e-6; let n = 0; const test = (t) => { if (t.dead || t.held) return; const k = clamp(((t.x - x0) * ex + (t.z - z0) * ez) / l2), px = t.x - x0 - ex * k, pz = t.z - z0 - ez * k, q = (t.big ? t.ry * .8 : t.r) + rad * (t.big ? .3 : 1); if (px * px + pz * pz < q * q) { if (t.flat) return; slice(t, dx, dz, tilt); n++; } };
  for (const t of world.things) test(t); for (const f of foes.list) test(f); return n;
}
const swing = (tilt, R0 = 2.1) => { const c = Math.cos(me.h), s = Math.sin(me.h), k = S.side; me.slash(k); const u = [c, 0, s], v = [-s * k, .32 * k * Math.sign(tilt || 1), c * k]; me.arcs.add([me.x, me.y + 1.05 * me.size, me.z], u, v, me.size * R0 * .92, -1.5, 1.6, .42, .26); S.side = -k; };

// ---------- the dash: he is there, then he is here
function dash(tx, tz, aim) {
  if (S.st !== 'play') return; if (S.mode === 'dash' || S.mode === 'home' || S.mode === 'hurt') { S.buf = [tx, tz, time, aim]; return; }
  if (aim && (aim.d.dead || aim.o.y < -.2)) aim = null; if (aim) { tx = aim.o.x; tz = aim.o.z; }
  let dx = tx - me.x, dz = tz - me.z, d = Math.hypot(dx, dz) || 1, jy = 0, D = clamp(d, 4, 13); dx /= d; dz /= d; const d0 = d; if (aim && d < 13.5) { if (d < .8) { dx = Math.cos(me.h); dz = Math.sin(me.h); } D = clamp(d + 3.2, 5, 15.5); jy = clamp(aim.o.y - 1.9, 0, 9); } const x1 = clamp(me.x + dx * D, -HX, HX), z1 = clamp(me.z + dz * D, -HZ, HZ); d = Math.hypot(x1 - me.x, z1 - me.z);
  S.mode = 'dash'; S.dashes = (S.dashes || 0) + 1; S.dash = { x0: me.x, z0: me.z, x1, z1, t: 0, T: .085 + d * .0082 + jy * .016, jy, kc: clamp(d0 / (d || 1), .22, .85), dx, dz, tilt: (.32 + R() * .34) * (S.dashes % 2 ? 1 : -1), n: 0 }; me.h = Math.atan2(dz, dx); me.lean = 0; me.pose = 'dash'; me.k = 40; me.blade = 1; me.sh = 0; me.hot = 1; snd.dash(); S.lines.push({ x: me.x, y: 1.12 * me.size, z: me.z, ex: me.x, ey: 1.12 * me.size, ez: me.z, a: 1, hold: true });
  for (let i = 0; i < 9; i++) { const a = R() * 6.28; fx.flake(me.x, .4, me.z, Math.cos(a) * 3 - dx * 4, 1 + R() * 2.5, Math.sin(a) * 3 - dz * 4, .6, .2, .5); }
}
const GAIN = { k: .68 }, boost = (n) => 1 + Math.min(.62, Math.max(0, n - 2) * .03);
// home: the guard clicks against the scabbard and the held breath ends
function sheathe() { S.mode = 'home'; S.mt = 0; const n = S.held.length; S.T = n > 11 ? .74 : n > 4 ? .5 : .3; me.pose = 'guard'; me.k = 16; S.sumiT = n > 4 && !CALM ? 1 : 0; snd.slide(S.T); if (n > 4) snd.hush(true); }
function release(broken) {
  const L = S.held, n = L.length; S.held = []; if (!n) return; const k = broken ? .8 : boost(n); for (const t of L) S.queue.push({ t, at: time + (broken ? R() * .2 : .03 + Math.hypot(t.x - me.x, t.z - me.z) * (n > 11 ? .021 : .012)), k });
  S.queue.sort((a, b) => a.at - b.at); S.queue.forEach((q, i) => q.i = i); for (const l of S.lines) l.hold = false; S.broke += n; S.best = Math.max(S.best, broken ? 0 : n); chain(n > 1 ? n : 0, n > 1 ? (broken ? 'show lost' : 'show paid') : ''); S.chainT = 1.1;
  if (broken) return; snd.click(n); snd.hush(false); S.shake = Math.max(S.shake, CALM ? .1 : Math.min(.8, .12 + n * .03)); U.uRing.value.set(me.x, me.z, .5, Math.min(1, .3 + n * .05)); stage.buzz(n > 4 ? 30 : 12); S.punch = Math.min(1, n * .06);
}
function fall(q) {
  const t = q.t, k = q.k * GAIN.k; if (t.drag) { dragons.sever(t, k * .6); return; } t.held = false; snd.fall(t.big ? 4 : t.tree && t.k !== 'bamboo' ? 2 : 1, q.i);
  if (t.foe) { foes.drop(t); petals(26, t.x, 1.4, t.z, LEAF.maple); stain.bloom(t.x, t.z, t.splat * k); return; }
  if (t.tree) { t.dead = true; trees.drop(t, time); const d = t.dir; stain.bloom(t.x, t.z, t.splat * .72 * k); stain.bloom(t.x + d[0] * 1.9 * t.s, t.z + d[2] * 1.9 * t.s, t.splat * .95 * k, .42); if (t.k !== 'bamboo') petals(7, t.x + d[0] * 2, 1.4, t.z + d[2] * 2, LEAF[t.k]); else if (R() < .5) petals(4, t.x + d[0], 2, t.z + d[2], LEAF.bamboo); return; }
  world.drop(t); stain.bloom(t.x, t.z, t.splat * (t.big ? .7 : .8) * k); stain.bloom(t.x + t.dir[0] * (t.big ? 1.6 : .5), t.z + t.dir[2] * (t.big ? 1.6 : .5), t.splat * k, t.big ? .4 : .22);
  if (t.big) t.landed = (c) => { S.shake = Math.max(S.shake, CALM ? .08 : .4); snd.slam(.5); bits(22, c[0], .8, c[2], t.dir[0] * .5, t.dir[2] * .5, [[.95, .88, .76], WOOD, [.38, .45, .55]], .36, .12, 6); for (let i = 0; i < 12; i++) { const a = R() * 6.28; fx.spike(c[0] + Math.cos(a) * t.r * .7, c[2] + Math.sin(a) * t.r * .6, Math.cos(a) * .7, .8, Math.sin(a) * .7, 1.2 + R() * 1.4, .45, .6, R() * .12); } };
}
// ---------- health. A hit costs blood and breaks the chain; standing in the night he made gives it back.
function hurt(dmg, dx, dz) {
  if (S.st !== 'play' || S.mode === 'dash' || S.safe > 0) return false; S.sumiT = 0; snd.hush(false); me.sh = 0; S.hp = Math.max(0, S.hp - dmg); S.calm = 2; S.mode = 'hurt'; S.mt = 0; S.safe = 1.4; S.kx = dx * 11; S.kz = dz * 11; me.pose = 'hurt'; me.k = 26; S.shake = Math.max(S.shake, .3 + dmg * .015); S.stop = .07; flashHurt(); stage.buzz(45); release(true);
  if (S.hp <= 0) finish(true); else if (S.hp < 65) tell('heal', 'Stand in the night you made to heal.', 4); return true;
}
function flashHurt() { const e = $('hurt'); e.classList.remove('hit'); void e.offsetWidth; e.classList.add('hit'); }
const tell = (k, t, s = 3.6) => { if (S.told[k] || S.st !== 'play') return; S.told[k] = 1; say(t, s); };
function struck(f, dx, dz) { const lost = S.held.length; if (S.mode === 'home') return; S.by = 'hat'; if (!hurt(8, dx, dz)) return; snd.clash(); bits(16, (me.x + f.x) / 2, 1.9, (me.z + f.z) / 2, dx * .3, dz * .3, [[1, .9, .6], [1, .7, .35], [1, 1, .9]], .4, .06, 6, 1.4); if (lost > 1 && S.broken++ < 2) say('He broke your chain. Cut the red hats first.', 3.2); }

// ---------- the dragons
const dragons = buildDragons(me, fx, stain, {
  snd, bits, petals, shake(v) { S.shake = Math.max(S.shake, v * (CALM ? .25 : 1)); },
  hit(dmg, dx, dz, why) { S.by = 'dragon'; if (hurt(dmg, dx, dz)) { if (why === 'dive') snd.clash(); else snd.burnt(); } },
  roar() { snd.roar(.8, false); S.shake = Math.max(S.shake, CALM ? .1 : .45); tell('drag', TOUCH ? 'A dragon! When the button turns gold, press it to leap up and cut.' : 'A dragon! Click its body to leap up and cut it.', 5); },
  warn(k) { if (k === 'fire') tell('fire', 'It is about to breathe fire. Move sideways!', 3); else tell('ring', 'Get out of the ring!', 3); },
  cut(d, dead) { if (!dead) { tell('short', 'It got shorter. Keep cutting!', 3); return; } S.slain++; S.dawn = 11; say('The dragon is down.', 2.2); S.punch = 1; S.stop = .1; stage.buzz(60); },
  pearl() { S.hp = Math.min(100, S.hp + 30); snd.heal(); stain.bloom(me.x, me.z, 6.5); S.punch = .7; U.uRing.value.set(me.x, me.z, .5, .9); for (let i = 0; i < 26; i++) { const a = R() * 6.28; fx.bit(me.x, 1.5 + R() * 1.5, me.z, Math.cos(a) * 6, 2 + R() * 5, Math.sin(a) * 6, .3, .12, 1 + R() * .6, [[1, .97, .8], [1, .82, .4]][i % 2], 3, 1.8); } tell('pearl', 'Its pearl healed you.', 2.6); },
}); scene.add(dragons.group);
// the first comes once the sword is warm, the next soon after it falls
function director(dt) { if (dragons.alive.length || S.left < 7) return; S.dawn -= dt; if (S.dawn <= 0) { dragons.spawn(S.wave++ % 2 ? 'white' : 'red'); S.dawn = 11; } }
function bite(tilt) { return (t, o, d) => { S.held.push(t); S.idle = 0; chain(S.held.length); snd.cut(S.held.length - 1, true);  S.stop = .075; S.shake = Math.max(S.shake, CALM ? .06 : .3); swing(tilt, 2.3); const g = d.k === 1 ? [[1, .8, .3], [1, .95, .7], [1, 1, 1]] : d.k === 0 ? [[.9, .25, .12], [1, .85, .5], [1, 1, 1]] : [[1, .96, .88], [.9, .3, .2], [1, 1, 1]]; bits(12, o.x, o.y, o.z, 0, 0, g, .34, .13, 5, 1.5); if (d.frozen) S.punch = .5; }; }

// ---------- one tick
function step(raw) {
  let dt = raw; if (S.stop > 0) { S.stop -= dt; dt *= .06; } const hush = S.sumiT; S.sumi += (hush - S.sumi) * Math.min(1, raw * (hush ? 16 : 5.5)); if (!hush && S.sumi < .01) S.sumi = 0; U.uSumi.value = S.sumi;
  const wdt = dt * (1 - S.sumiT * .82); time += dt; U.uTime.value = time; S.t += dt; const play = S.st === 'play', w = me; S.safe -= dt;
  if (play) { if (S.mode !== 'home') S.left -= dt; if (S.left <= 0) { S.left = 0; finish(); } if (S.mode !== 'home') director(dt); S.calm -= dt; const dark = [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].filter(o => stain.at(w.x + o[0], w.z + o[1])).length > 3; S.heal = dark && S.calm <= 0 && S.hp < 100 && w.y < .5; if (S.heal) { S.hp = Math.min(100, S.hp + dt * 4); if (R() < dt * 22) { const a = R() * 6.28, q = .6 + R(); fx.glow(w.x + Math.cos(a) * q, .2 + R() * 1.4, w.z + Math.sin(a) * q, 0, .9 + R() * .8, 0, .13, .5, [.62, .78, 1.05]); } } if (S.hp < 30) snd.beat(); if (noteT > 0 && (noteT -= dt) <= 0) { say(''); if (S.taught === 1) { S.taught = 2; } } if (S.taught === 2 && S.left < 44 && noteT <= 0) { S.taught = 3; say(TOUCH ? 'Hold the button for a longer chain. Let go and it all falls.' : 'Hold to run. Click again and again for a longer chain.', 4.5); } }
  if (S.chainT > 0 && (S.chainT -= dt) <= 0 && !S.held.length) chain(0);
  let vx = 0, vz = 0, want = 0; const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), kz = (keys.down ? 1 : 0) - (keys.up ? 1 : 0), top = 11.5;
  if (play && !(ptr.on && performance.now() - ptr.t < 130 && !DEV)) { if (kx || kz) { vx = kx; vz = kz; want = top; } else if (stick.k) { vx = stick.vx; vz = stick.vz; want = top * stick.k; } else if (ptr.on) { ground(ptr.x, ptr.y); vx = P.x - w.x; vz = P.z - w.z; const d = Math.hypot(vx, vz); want = d < .7 ? 0 : Math.min(top, d * 5); } }
  if (S.hold && play && S.mode === 'run' && time > S.holdT) { S.holdT = time + .3; strike(); }
  const ox = w.x, oz = w.z; w.hot *= Math.exp(-dt * 3);
  if (S.mode === 'dash') {
    const d = S.dash; d.t += dt; const k = Math.min(1, d.t / d.T), e = 1 - Math.pow(1 - k, 1.7); w.x = lerp(d.x0, d.x1, e); w.z = lerp(d.z0, d.z1, e); w.y = d.jy ? d.jy * Math.sin(Math.PI * Math.pow(e, Math.log(.5) / Math.log(d.kc))) : 0; w.run = 1; w.hot = 1; if (w.y < 1.6) d.n += reach(ox, oz, w.x, w.z, 1.25, d.dx, d.dz, d.tilt); d.n += dragons.reach(ox, oz, w.x, w.z, w.y, 1.25, bite(d.tilt)); const l = S.lines[S.lines.length - 1], ly = w.y + 1.12 * w.size; l.ex = w.x; l.ey = ly; l.ez = w.z; if (d.jy > .6 && e >= d.kc && !d.over) { d.over = true; S.lines.push({ x: w.x, y: ly, z: w.z, ex: w.x, ey: ly, ez: w.z, a: 1, hold: true }); }
    if (k >= 1) { w.y = 0; if (d.jy > 1) { S.shake = Math.max(S.shake, CALM ? .04 : .2); snd.step(1.6); for (let i = 0; i < 6; i++) { const a = R() * 6.28; fx.spike(w.x + Math.cos(a) * .6, w.z + Math.sin(a) * .6, Math.cos(a) * .8, .6, Math.sin(a) * .8, .9 + R() * .8, .3, .4, 0); } } S.mode = 'run'; S.v = want ? 9 : 5; S.after = .34; w.pose = 'after'; w.k = 24; swing(d.tilt, 2.4); S.idle = 0; if (d.n > 2) S.stop = .035; for (let i = 0; i < 10; i++) fx.flake(w.x, .15, w.z, d.dx * (3 + R() * 6) + (R() - .5) * 5, .6 + R() * 1.6, d.dz * (3 + R() * 6) + (R() - .5) * 5, .5, .18, .5); if (S.buf && time - S.buf[2] < .5) { const b = S.buf; S.buf = null; dash(b[0], b[1], b[3]); } }
  } else if (S.mode === 'home') {
    S.mt += raw; w.sh = clamp(S.mt / S.T); S.v *= Math.exp(-dt * 14); if (S.mt >= S.T) { w.blade = 0; w.sh = 0; S.sumiT = 0; S.mode = 'run'; w.pose = 'guard'; S.idle = 0; release(); if (S.st === 'end') endT = 0; if (S.buf && time - S.buf[2] < .9) { const b = S.buf; S.buf = null; dash(b[0], b[1], b[3]); } }
  } else if (S.mode === 'hurt') { S.mt += dt; const e = Math.exp(-dt * 6); w.x = clamp(w.x + S.kx * dt, -HX, HX); w.z = clamp(w.z + S.kz * dt, -HZ, HZ); S.kx *= e; S.kz *= e; S.v = 0; if (S.mt > .42) { S.mode = 'run'; w.pose = 'guard'; w.k = 14; } }
  if (S.mode === 'run') {
    if (want) { const a = Math.atan2(vz, vx), d = Math.atan2(Math.sin(a - w.h), Math.cos(a - w.h)), tr = clamp(d * 11, -10, 10); w.h += tr * dt; w.lean += (clamp(tr * .05, -.3, .3) * Math.min(1, S.v / 8) - w.lean) * Math.min(1, dt * 10); if (Math.abs(d) > 1.6) want *= .5; } else w.lean *= Math.exp(-dt * 8);
    S.v += (want - S.v) * Math.min(1, dt * (want > S.v ? 7 : 9)); w.x = clamp(w.x + Math.cos(w.h) * S.v * dt, -HX, HX); w.z = clamp(w.z + Math.sin(w.h) * S.v * dt, -HZ, HZ); w.run += (clamp(S.v / 8) - w.run) * Math.min(1, dt * 10); const p0 = w.ph; w.ph += S.v / (2.5 * w.size) * 6.283 * dt; S.after -= dt;
    if (S.v > 3) { if (w.pose !== 'run') { w.pose = 'run'; w.k = 16; } if (Math.floor(p0 / 3.1416) !== Math.floor(w.ph / 3.1416)) { snd.step(.7); const c = Math.cos(w.h), s = Math.sin(w.h); if (riverAt(w.x, w.z)[0] < 0) bits(8, w.x, .2, w.z, 0, 0, [[.9, .98, .96], [.45, .75, .78]], .26, .15, 5); else { const f = field(w.x, w.z); bits(3, w.x - c * .6, .2, w.z - s * .6, -c * .3, -s * .3, f?.f.k === 'wheat' ? [[.98, .83, .45], [.88, .68, .3]] : f?.f.k === 'lily' ? [[.9, .22, .14], [.96, .4, .25]] : [[.6, .74, .35], [.77, .82, .42]], .22, .1, 3.4); } }
      const c = Math.cos(w.h), s = Math.sin(w.h), tilt = (.3 + R() * .3) * S.side; const n0 = S.held.length; if (!w.blade) { for (const t of world.things) if (!t.dead && !t.held && !t.flat && Math.hypot(t.x - w.x - c * 2, t.z - w.z - s * 2) < t.r + 2) { w.blade = 1; w.hot = 1; break; } } if (reach(ox, oz, w.x + c * .7, w.z + s * .7, 1.05, c, s, tilt) + dragons.reach(ox, oz, w.x + c * .7, w.z + s * .7, 0, 1, bite(tilt)) && w.sl >= .6) { w.blade = 1; w.hot = 1; swing(tilt); } }
    else if (S.after <= 0 && S.st !== 'idle' && w.pose !== 'rest' && w.pose !== 'kneel') { if (w.pose !== 'guard' || S.st === 'end') w.pose = S.dead ? 'kneel' : S.st === 'end' ? 'rest' : 'guard'; w.k = S.dead ? 6 : 9; }
    if (play && !want && S.mode === 'run') { S.idle += dt; if (S.idle > (S.held.length ? .3 : .9) && w.blade) sheathe(); } else if (want) S.idle = 0;
    if (S.st === 'end' && !S.dead && w.blade && S.mode === 'run') sheathe();
  }
  if (w.y > .9) { stampX = w.x; stampZ = w.z; } if (S.st !== 'idle' && Math.hypot(w.x - stampX, w.z - stampZ) > .3) { const n = Math.min(10, Math.ceil(Math.hypot(w.x - stampX, w.z - stampZ) / .55)), dx = w.x - stampX, dz = w.z - stampZ, l = Math.hypot(dx, dz) || 1; for (let i = 1; i <= n; i++) { const X = stampX + dx * i / n, Z = stampZ + dz * i / n; stain.stamp(X, Z, w.size * (.78 + R() * .2), dx / l, dz / l, .5, .3, R()); stain.cover(X, Z, w.size * .58); } stampX = w.x; stampZ = w.z; }
  while (S.queue.length && S.queue[0].at <= time) fall(S.queue.shift());
  const share = stain.share, on = stain.at(w.x + 1.5, w.z + 1.5) + stain.at(w.x - 1.5, w.z - 1.5) + stain.at(w.x + 1.5, w.z - 1.5) + stain.at(w.x - 1.5, w.z + 1.5); S.moon += (on / 4 - S.moon) * Math.min(1, dt * 4); w.moon = S.moon; U.uWolf.value.set(w.x, w.z, w.size * 1.1, 1);
  me.update(raw, time); if (S.mode === 'dash') { const g = w.f; for (let i = 0; i < 3; i++) { const p = g.W([-.3 + R() * .5, .5 + R() * 1, (R() - .5) * .5]); fx.flake(p[0], p[1], p[2], -S.dash.dx * 3 + (R() - .5) * 2, R() * 1.6, -S.dash.dz * 3 + (R() - .5) * 2, .8 + R() * .6, .16 + R() * .14, .35 + R() * .3); } }
  else if (R() < w.run * .5) { const p = w.f.W([-.4, .5 + R() * .7, (R() - .5) * .4]); fx.flake(p[0], p[1], p[2], (R() - .5) * 2, .6 + R() * 1.4, (R() - .5) * 2, .3 + R() * .3, .1 + R() * .1, .5 + R() * .5); }
  // the lines he left hang in the air until the click
  for (let i = S.lines.length - 1; i >= 0; i--) { const l = S.lines[i]; if (!l.hold && (l.a -= raw * 3.4) <= 0) { S.lines.splice(i, 1); continue; } const f = l.hold ? .75 + .25 * Math.sin(time * 30 + i) * (1 - S.sumi) : l.a, g = l.hold ? .26 : .26 + (1 - l.a) * .9; me.beams.put(l.x, l.y, l.z, l.ex - l.x, l.ey - l.y, l.ez - l.z, g, .35, .68, 1.05, f, 0); }
  if (S.st === 'end' && !S.held.length && S.lines.length > 3) S.lines.forEach(l => l.hold = false);
  foes.step(wdt, time, play && S.t > 4, focus, struck); const rg = U.uRing.value; if (rg.w > .005) { rg.z += dt * 24; rg.w *= Math.exp(-dt * 4.2); }
  dragons.step(wdt, time, play);
  life.step(wdt, w.x, w.z); world.step(dt); me.arcs.step(raw); me.flush(); fx.step(dt); stain.step(dt); snd.tick(share); snd.night(S.st === 'idle' ? .12 : .3 + share); S.punch *= Math.exp(-raw * 5);
  const day = S.st === 'idle' ? 0 : clamp(1 - S.left / ROUND); U.uDay.value = day; const e = sstep(.15, 1, day); U.uLit.value.set(lerp(1.03, 1.1, e), lerp(1, .8, e), lerp(.93, .62, e)); U.uShade.value.set(lerp(.58, .5, e), lerp(.61, .39, e), lerp(.84, .66, e)); U.uSun.value.set(lerp(.8, 2.1, e), lerp(.26, .5, e));
  camera(raw); if (play) hud(share); if (S.st !== 'idle') vitals(raw);
}
function camera(dt) {
  const w = me, port = H > W; let vh, tx, tz, pitch = S.st === 'idle' ? .6 : .72;
  if (S.st === 'end') { if (S.mode !== 'home') endT += dt; const k = sstep(1.1, 3.9, endT), low = H < 480 && !port, far = port ? WORLD.w * 1.16 * H / W : Math.max(WORLD.h * (low ? 1.62 : 1.24), WORLD.w * 1.2 * H / W); vh = lerp(view, far, k); tx = lerp(w.x, 0, k); tz = lerp(w.z, far * (port ? .17 : low ? .2 : .125), k); U.uPx.value = k; pitch = lerp(.72, 1.12, k); focus.set(lerp(focus.x, tx, Math.min(1, dt * 8 + k)), 0, lerp(focus.z, tz, Math.min(1, dt * 8 + k))); }
  else { const idle = S.st === 'idle', home = S.mode === 'home' && S.held.length > 4, near = idle ? null : nearest(), tv = (idle ? (port ? 11.4 : 9.6) : (LITE ? (port ? 20.5 : H < 480 ? 12.6 : 15.6) : port ? 19.5 : 15.6) * (stage.opt.far ? 1.25 : 1)) * (near ? 1.12 : 1) * (home ? .84 : 1); view += (tv - view) * Math.min(1, dt * (idle ? 9 : home ? 7 : 2.6)); vh = view; const la = idle ? 0 : Math.min(1, S.v / 12), k = Math.min(1, dt * (S.mode === 'dash' ? 9 : 5.5)); tx = w.x + (idle ? .2 : 0) + Math.cos(w.h) * la * 2 * (port ? .5 : 1); tz = w.z + Math.sin(w.h) * la * 1.6 - (idle ? (port ? 1.5 : 1.15) : .9); if (near) { tx += clamp((near.p[0] - w.x) * .2, -3.2, 3.2) * (port ? .6 : 1); tz += clamp((near.p[2] - w.z - Math.max(0, near.p[1]) * .7) * .2, -3.2, 2.6); } if (!idle) { const hw = vh * W / H * .5, lx = Math.max(0, WORLD.w / 2 - hw * .62), lz = Math.max(0, WORLD.h / 2 - vh * .42); tx = clamp(tx, -lx, lx); tz = clamp(tz, -lz, lz); } focus.x += (tx - focus.x) * k; focus.z += (tz - focus.z) * k; }
  S.shake *= Math.exp(-dt * 7); const s = CALM ? S.shake * .2 : S.shake; vh *= 1 + S.punch * .05; const d = vh / (2 * Math.tan(cam.fov * Math.PI / 360)), ox = Math.sin(time * 61) * s * .5, oy = Math.sin(time * 73 + 1) * s * .42;
  cam.position.set(focus.x + ox, Math.sin(pitch) * d + oy, focus.z + Math.cos(pitch) * d); cam.lookAt(focus.x + ox * .7, .8, focus.z + oy * .5); cam.updateMatrixWorld(); tmp.set(w.x, w.y + w.size, w.z).project(cam); U.uScr.value.set((tmp.x + 1) / 2 * W * dpr, (tmp.y + 1) / 2 * H * dpr, H * dpr / vh * w.size * (1.95 + S.sumi * .5), S.st === 'play' || S.st === 'idle' ? 1 : 0);
}
const nearest = () => { let b = null, m = 26; for (const d of dragons.list) { if (d.dead || d.st === 'leave') continue; const q = Math.hypot(d.p[0] - me.x, d.p[2] - me.z); if (q < m) { m = q; b = d; } } return b; };
let lastHp = -1, lastFoe = '', gold = false;
function vitals(dt) {
  if (TOUCH) { const g = S.st === 'play' && !!ahead(stick.k ? Math.atan2(stick.vz, stick.vx) : me.h, !stick.k); if (g !== gold) { gold = g; $('bs').dataset.k = g ? 'o' : ''; $('bs').lastElementChild.textContent = g ? 'Leap' : 'Cut'; } }
  S.lag += (S.hp - S.lag) * Math.min(1, dt * (S.hp > S.lag ? 9 : 2.6)); const h = Math.round(S.hp * 2) / 2; if (h !== lastHp || Math.abs(S.lag - S.hp) > .3) { $('hpb').style.transform = `scaleX(${h / 100})`; $('hpl').style.transform = `scaleX(${Math.max(h, S.lag) / 100})`; if (h !== lastHp) $('life').setAttribute('aria-valuenow', Math.round(h)); lastHp = h; } $('life').className = S.hp < 30 ? 'low' : S.heal ? 'heal' : ''; $('hurt').classList.toggle('low', S.hp < 30 && S.st === 'play');
  const d = nearest(), on = !!d && S.st === 'play'; document.body.classList.toggle('fight', on); const far = $('far'); let show = false;
  if (on) { const f = clamp((d.nodes.length - d.min) / (d.len0 - d.min)), g = clamp((d.nodes.length - (d.pend ? d.fall : 0) - d.min) / (d.len0 - d.min)), key = d.name + f.toFixed(3) + g.toFixed(3); if (key !== lastFoe) { lastFoe = key; $('fn').textContent = d.name; $('fb').style.transform = `scaleX(${g})`; $('fl').style.transform = `scaleX(${f})`; $('foe').dataset.k = d.kind; }
    const p = scr(d.p[0], d.p[1], d.p[2]), m = 34; if (p[0] < -10 || p[0] > W + 10 || p[1] < -10 || p[1] > H + 10) { show = true; const cx = W / 2, cy = H / 2, a = Math.atan2(p[1] - cy, p[0] - cx), k = Math.min((W / 2 - m) / Math.max(.01, Math.abs(Math.cos(a))), (H / 2 - m) / Math.max(.01, Math.abs(Math.sin(a)))); far.style.transform = `translate(${cx + Math.cos(a) * k}px,${cy + Math.sin(a) * k}px) rotate(${a}rad)`; } }
  far.classList.toggle('show', show);
}
const scr = (x, y, z) => { tmp.set(x, y, z).project(cam); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H, H / view]; };
const aimAt = (x, y) => S.st === 'play' ? dragons.aim(x, y, scr, TOUCH ? 34 : 20) : null;
function hud(share) { const p = Math.round(share * 100); if (p !== lastPct) { $('pct').textContent = p; lastPct = p; } const k = 1 - S.left / ROUND, a = Math.PI * (1 - k); $('sun').setAttribute('transform', `translate(${100 + Math.cos(a) * 88} ${70 - Math.sin(a) * 58})`); $('sun').firstElementChild.setAttribute('fill', k > .8 ? '#ff7a4d' : k > .5 ? '#ffb04d' : '#ffe08a'); $('secs').textContent = Math.ceil(S.left); $('arc').classList.toggle('low', S.left < 10); }
const RANKS = [[0, 'Wandering blade'], [20, 'Quiet blade'], [35, 'Moon cutter'], [50, 'Lord of dusk'], [65, 'The sun fell'], [80, 'Nothing left to cut']];
function finish(dead = false) {
  if (S.st === 'end') return; S.dead = dead; if (dead) dragons.leave(); $('hurt').classList.remove('low'); S.st = 'end'; endT = 0; ptr.on = false; S.hold = false; S.buf = null; say(''); snd.drums(false); document.body.classList.remove('play'); setTimeout(() => snd.flute(), DEV ? 0 : 1100); S.token = (S.token || 0) + 1; const tk = S.token;
  setTimeout(() => { if (S.st !== 'end' || tk !== S.token) return; result(); document.body.classList.add('end'); }, DEV ? 0 : 5000);
}
function result() { const p = Math.round(stain.share * 100); let best = 0; try { best = +localStorage.getItem('duskronin') || 0; if (p > best) localStorage.setItem('duskronin', p); } catch {} S.p = p; $('ep').textContent = p; $('er').textContent = S.dead ? (S.by === 'dragon' ? 'The dragon burned you' : 'The red hats got you') : RANKS.filter(r => p >= r[0]).pop()[1]; $('es').textContent = `${S.broke} things cut. Most in one breath: ${S.best}. ` + (S.slain ? `${S.slain} dragon${S.slain > 1 ? 's' : ''} slain. ` : '') + (p > best ? (best ? `New best, up from ${best}%.` : '') : `Your best is ${best}%.`); }

// ---------- drawing, and getting lighter on slow machines
const CAP = LITE ? [2.2, 1.85, 1.55, 1.3] : [1.6, 1.3, 1.05, .85], TUFTS = [1, .75, .5, .3], QK = 'duskronin-q'; let tier = 0, avg = 12, since = 0, half = false; if (LITE) { try { tier = clamp((+localStorage.getItem(QK) || 0) - 1, 0, 3); } catch {} if (stage.opt.fast) tier = Math.max(tier, 2); }
function size() { W = stage.W; H = stage.H; dpr = Math.min(devicePixelRatio || 1, CAP[tier]); if (LITE) { dpr = Math.min(dpr, Math.sqrt([1.7, 1.3, 1, .75][tier] * 1e6 / (W * H))); grass.userData.keep(TUFTS[tier]); } renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); U.uRes.value.set(Math.floor(W * dpr), Math.floor(H * dpr)); if (!LITE) shadow.setSize(Math.ceil(W * dpr / 2), Math.ceil(H * dpr / 2)); cam.aspect = W / H; cam.updateProjectionMatrix(); }
// the shadows of everything that stands, painted once from straight above, and again only when something falls or the sun moves
const sun = LITE && (() => { const rt = new THREE.WebGLRenderTarget(2048, Math.round(2048 * WORLD.h / WORLD.w), { depthBuffer: false, format: THREE.RedFormat }), c = new THREE.Camera(), k = 2 / 1.15; c.projectionMatrix.set(k / WORLD.w, 0, 0, 0, 0, 0, k / WORLD.h, 0, 0, 0, 0, 0, 0, 0, 0, 1); c.layers.set(SHADOW_LAYER); U.uShadow.value = rt.texture; let key = -1, fell = -1, at = -9, warm = 0; return () => {
  if (time - at < .4 && time >= at) return; let n = Math.round(U.uSun.value.x * 14) * 4096, d = 0; for (const t of world.things) if (t.dead) d++; if (n + d !== key) { warm = Math.max(warm, d === fell ? 1 : 6); key = n + d; fell = d; } if (!warm) { at = time; return; } warm--; at = time; renderer.setRenderTarget(rt); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, c); renderer.setRenderTarget(null); }; })();
function render() { if (LITE) { sun(); cam.layers.set(0); renderer.setRenderTarget(null); renderer.setClearColor(0xf4ebd9, 1); renderer.clear(); renderer.render(scene, cam); return; } cam.layers.set(SHADOW_LAYER); renderer.setRenderTarget(shadow); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, cam); cam.layers.set(0); renderer.setRenderTarget(null); renderer.setClearColor(0xf4ebd9, 1); renderer.clear(); renderer.render(scene, cam); }
ready = true; stage.fit(); size();
let last = 0; function loop(t) { requestAnimationFrame(loop); if (LITE) { phone(t); return; } const ms = t - last; last = t; if (ms > 0 && ms < 200) { avg += (ms - avg) * .03; if (avg > 21 && tier < CAP.length - 1 && t > 4000) { tier++; avg = 14; size(); } } if (!paused()) step(Math.min(.034, Math.max(.001, ms / 1000))); render(); }

// a phone draws sixty pictures a second and no more, so it stays cool. If it cannot, it gives up a little at a time, and at the very end holds a steady thirty rather than stumble
function phone(t) {
  if (t - last < (half ? 28 : 11)) return; const ms = t - last; last = t; since ||= t + 1500;
  if (ms < 200) { avg += (Math.min(ms, 60) - avg) * .04; if (!half && t - since > 2400 && avg > 19.5) { since = t; avg = 15; if (tier < 3) { tier++; size(); try { localStorage.setItem(QK, tier); } catch {} } else half = true; } }
  if (!paused()) step(clamp(ms / 1000, .001, .045)); render();
}

// ---------- hands. A mouse points; a thumb gets a stick that appears wherever it lands, and one button for the other thumb
const stick = { id: -1, x0: 0, y0: 0, vx: 0, vz: 0, k: 0, t: 0, m: 0 }, rest0 = () => [stage.opt.lefty ? W - 92 : 92, H - 88]; function place(x, y, live) { $('stick').style.transform = `translate(${x}px,${y}px)`; $('stick').classList.toggle('live', live); }
reseat = () => { if (stick.id < 0) stickOff(); };
function stickOff() { stick.id = -1; stick.k = 0; $('nub').setAttribute('transform', ''); place(...rest0(), false); }
function slide(x, y) { let dx = x - stick.x0, dy = y - stick.y0, d = Math.hypot(dx, dy); const M = 40; stick.m = Math.max(stick.m, d); if (d > M * 1.7) { stick.x0 += dx / d * (d - M * 1.7); stick.y0 += dy / d * (d - M * 1.7); place(stick.x0, stick.y0, true); } const k = Math.min(1, d / M); stick.k = k < .2 ? 0 : k; stick.vx = dx / (d || 1); stick.vz = dy / (d || 1); $('nub').setAttribute('transform', `translate(${(stick.vx * k * M).toFixed(1)} ${(stick.vz * k * M).toFixed(1)})`); }
const leap = (x, y) => { const q = aimAt(x, y); ground(x, y); dash(P.x, P.z, q); };
// the thumb that walks lands on its own half of the glass; a quick tap anywhere still dashes to that spot
function thumb(x, y, id) { if (S.st !== 'play') return; if (stick.id < 0 && (x < W / 2) !== stage.opt.lefty) { Object.assign(stick, { id, x0: x, y0: y, k: 0, m: 0, t: performance.now() }); place(x, y, true); slide(x, y); } else leap(x, y); }
function lift(x, y) { const tap = performance.now() - stick.t < 220 && stick.m < 14; stickOff(); if (tap) leap(x, y); }
// whatever dragon is roughly in front of him, or anywhere near if he stands still
const ahead = (a, all = false) => { let b = null, m = 1e9; for (const d of dragons.alive) { if (d.frozen) continue; d.nodes.forEach((o, i) => { if (o.y < -.2 || i > d.nodes.length - 3 || o.cut) return; const dx = o.x - me.x, dz = o.z - me.z, l = Math.hypot(dx, dz), q = Math.abs(Math.atan2(Math.sin(Math.atan2(dz, dx) - a), Math.cos(Math.atan2(dz, dx) - a))); if (l > 12.5 || !all && q > .7 && l > 1.5) return; for (let j = Math.max(0, i - 5); j <= Math.min(d.nodes.length - 1, i + 5); j++) if (d.nodes[j].cut) return; const s = l + (all ? 0 : q * 6); if (s < m) { m = s; b = { d, o, i }; } }); } return b; };
// the button: he looks where he is walking, or all round if he stands still, and takes the line that cuts the most
function strike() {
  const lead = stick.k ? Math.atan2(stick.vz, stick.vx) : me.h, prey = ahead(lead, !stick.k); if (prey) { dash(prey.o.x, prey.o.z, prey); return; }
  const wide = stick.k ? 3 : 10, gap = stick.k ? .17 : Math.PI / 10, L = 11; let best = lead, top = -1e9;
  for (let i = -wide; i <= wide; i++) { const a = lead + i * gap, c = Math.cos(a), s = Math.sin(a), on = (t) => { if (t.dead || t.held || t.flat) return 0; const x = t.x - me.x, z = t.z - me.z, u = x * c + z * s; return u > .5 && u < L && Math.abs(z * c - x * s) < 1.2 + (t.big ? t.ry * .5 : t.r) ? 1 : 0; }; let n = -Math.abs(i) * (stick.k ? .5 : .25); for (const t of world.things) n += on(t); for (const f of foes.list) n += on(f) * 4; if (Math.abs(me.x + c * L) > HX || Math.abs(me.z + s * L) > HZ) n -= 3; if (n > top) { top = n; best = a; } }
  dash(me.x + Math.cos(best) * L, me.z + Math.sin(best) * L);
}
function press(b, on, off) { b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); try { b.setPointerCapture(e.pointerId); } catch {} b.classList.add('down'); on(); }); for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(k, () => { if (!b.classList.contains('down')) return; b.classList.remove('down'); off(); }); b.addEventListener('contextmenu', (e) => e.preventDefault()); }
press($('bs'), () => { if (S.st !== 'play') return; S.hold = true; S.holdT = time + .3; strike(); }, () => { S.hold = false; });
const finger = (e) => e.pointerType !== 'mouse' && TOUCH; for (const k of ['touchstart', 'touchmove']) $('stage').addEventListener(k, (e) => { if (S.st === 'play' && !stage.sheet && e.target.closest('#c,#pad')) e.preventDefault(); }, { passive: false });
canvas.addEventListener('click', () => { if (TOUCH) begin(); });
function down(x, y, id) { if (S.st === 'end') return; if (ptr.on && id !== ptr.id) { leap(x, y); return; } begin(); Object.assign(ptr, { on: true, x, y, sx: x, sy: y, id, t: performance.now(), mx: 0 }); }
function move(x, y, id) { if (!ptr.on || id !== ptr.id) return; ptr.x = x; ptr.y = y; ptr.mx = Math.max(ptr.mx, Math.hypot(x - ptr.sx, y - ptr.sy)); }
function up(id) { if (!ptr.on || id !== ptr.id) return; ptr.on = false; if (performance.now() - ptr.t < 230 && ptr.mx < 16) leap(ptr.x, ptr.y); }
canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); const [x, y] = stage.at(e); if (finger(e)) { if (S.st !== 'play') return; try { canvas.setPointerCapture(e.pointerId); } catch {} thumb(x, y, e.pointerId); return; } if (e.button === 2) { begin(); leap(x, y); return; } try { canvas.setPointerCapture(e.pointerId); } catch {} down(x, y, e.pointerId); });
canvas.addEventListener('pointermove', (e) => { const [x, y] = stage.at(e); if (e.pointerId === stick.id) slide(x, y); else move(x, y, e.pointerId); }); canvas.addEventListener('pointerup', (e) => { if (e.pointerId === stick.id) lift(...stage.at(e)); else up(e.pointerId); }); canvas.addEventListener('pointercancel', (e) => { if (e.pointerId === stick.id) stickOff(); else up(e.pointerId); }); canvas.addEventListener('contextmenu', (e) => e.preventDefault());
const KEY = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
addEventListener('keydown', (e) => { if (e.target.closest?.('button') && (e.code === 'Space' || e.code === 'Enter')) return; if (KEY[e.code]) { keys[KEY[e.code]] = 1; begin(); e.preventDefault(); } else if (e.code === 'Space' && !e.repeat) { e.preventDefault(); if (S.st === 'idle') begin(); const kx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0), kz = (keys.down ? 1 : 0) - (keys.up ? 1 : 0), a = kx || kz ? Math.atan2(kz, kx) : me.h; dash(me.x + Math.cos(a) * 10, me.z + Math.sin(a) * 10, ahead(a)); } }); addEventListener('keyup', (e) => { if (KEY[e.code]) keys[KEY[e.code]] = 0; }); addEventListener('blur', () => { for (const k in keys) keys[k] = 0; ptr.on = false; S.hold = false; $('bs').classList.remove('down'); stickOff(); });
$('snd').onclick = () => { const m = $('snd').getAttribute('aria-pressed') !== 'true'; $('snd').setAttribute('aria-pressed', m); snd.mute(m); if (!m) snd.start(); };
$('again').onclick = () => { reset(); begin(); };
$('copy').onclick = async () => { const t = `I cut ${S.p}% of the valley into night` + (S.slain ? ` and slew ${S.slain} dragon${S.slain > 1 ? 's' : ''}` : ` in ${ROUND} seconds`) + ` in Dusk Ronin. ${S.best} things in one breath. https://duskronin.0xrinx.in`; try { await navigator.clipboard.writeText(t); $('copy').textContent = 'Copied'; } catch { $('copy').textContent = 'Copy blocked here'; } setTimeout(() => $('copy').textContent = 'Copy score', 1600); };

reset(); step(.016); render(); document.body.classList.add('on'); say(TOUCH ? 'Tap anywhere to draw your sword' : 'Click anywhere to draw your sword');
if (DEV) window.dev = { dragons, ahead, aimAt, hurt, director, stage, stick, strike, thumb, slide, lift, LITE, quality: () => ({ tier, half, dpr, avg }), GAIN, S, me, stain, world, trees, foes, fx, cam, U, renderer, ptr, keys, snd, scene, bootMs: performance.now() - t00, step, render, size, reset, begin, dash, down, move, up, finish, ground, run(n, f, dt = 1 / 60) { for (let i = 0; i < n; i++) { f?.(i); step(dt); } render(); }, screen(x, y, z) { tmp.set(x, y, z).project(cam); return [(tmp.x + 1) / 2 * W, (1 - tmp.y) / 2 * H]; }, W: () => [W, H], view: (v) => { view = v; }, focus };
else requestAnimationFrame((t) => { last = t; loop(t); });
