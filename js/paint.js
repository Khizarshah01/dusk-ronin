// Everything the valley is painted with: brushes, tufts, leaves, planks. No image files.
import * as THREE from 'three';

export function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const hex = (h) => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

// tileable value noise, sampled on the CPU for painting and on the GPU for brush edges
const N = 256;
function lattice(r, p) { const g = new Float32Array(p * p); for (let i = 0; i < g.length; i++) g[i] = r(); return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), fx = x - X, fy = y - Y, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), a = (i, j) => g[((j % p + p) % p) * p + ((i % p + p) % p)]; return lerp(lerp(a(X, Y), a(X + 1, Y), u), lerp(a(X, Y + 1), a(X + 1, Y + 1), u), v); }; }
export function makeNoise() {
  const r = rng(7), chan = [0, 1, 2, 3].map(() => [4, 8, 16, 32, 64].map(p => [p, lattice(r, p)]));
  const d = new Uint8Array(N * N * 4), f = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = (y * N + x) * 4;
    for (let c = 0; c < 4; c++) {
      let s = 0, w = 0; const [o0, o1] = [[0, 4], [1, 5], [2, 5], [3, 5]][c];
      for (let o = o0; o < o1; o++) { const a = Math.pow(.55, o - o0), [p, l] = chan[c][o]; s += l(x / N * p, y / N * p) * a; w += a; }
      const v = clamp((s / w - .5) * 1.7 + .5); d[k + c] = v * 255; if (!c) f[y * N + x] = v;
    }
  }
  const t = new THREE.DataTexture(d, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
  const at = (x, y) => { x = ((x % 1) + 1) % 1 * N; y = ((y % 1) + 1) % 1 * N; const X = x | 0, Y = y | 0, fx = x - X, fy = y - Y, g = (i, j) => f[(j % N) * N + (i % N)]; return lerp(lerp(g(X, Y), g(X + 1, Y), fx), lerp(g(X, Y + 1), g(X + 1, Y + 1), fx), fy); };
  return { tex: t, at };
}
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d', { willReadFrequently: true })]; };
function tex(c, aniso = 4) { const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = aniso; t.premultiplyAlpha = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }
// colour is bled under the transparent texels so mip levels do not grow dark rims
function data(c, g, fill = [128, 0, 0]) { const { width: w, height: h } = c, im = g.getImageData(0, 0, w, h), d = im.data; for (let i = 0; i < d.length; i += 4) if (d[i + 3] < 8) { d[i] = fill[0]; d[i + 1] = fill[1]; d[i + 2] = fill[2]; } const t = new THREE.DataTexture(new Uint8Array(d.buffer.slice(0)), w, h); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t; }

// ---- tufts. R = light, G = where the flower colour goes, A = shape. Row 0 is the root.
export const TUFT = { grass: 0, grass2: 1, grass3: 2, weeds: 3, wheat: 4, lily: 5, poppy: 6, daisy: 7 };
export function makeTufts() {
  const S = 256, [c, g] = cv(S * 4, S * 2), r = rng(21);
  const blade = (x, y0, h, lean, w, tone, green = 0) => { g.fillStyle = `rgb(${tone * 255 | 0},${green * 255 | 0},0)`; g.beginPath(); g.moveTo(x - w, y0); g.quadraticCurveTo(x - w * .6 + lean * .25, y0 - h * .6, x + lean, y0 - h); g.quadraticCurveTo(x + w * .9 + lean * .35, y0 - h * .5, x + w, y0); g.fill(); };
  const dab = (x, y, a, b, rot, tone, green) => { g.fillStyle = `rgb(${tone * 255 | 0},${green * 255 | 0},0)`; g.beginPath(); g.ellipse(x, y, a, b, rot, 0, 7); g.fill(); };
  for (let k = 0; k < 8; k++) {
    g.save(); g.beginPath(); g.rect(k % 4 * S + 2, (k >> 2) * S + 2, S - 4, S - 4); g.clip(); g.translate(k % 4 * S, (k >> 2) * S);
    const B = S - 4;
    if (k < 4) {
      const n = [26, 19, 30, 15][k], H = [150, 205, 108, 130][k];
      for (let i = 0; i < n; i++) { const t = i / n, x = lerp(34, S - 34, r()), e = 1 - Math.abs(x / S - .5) * 1.1; blade(x, B, H * (.55 + r() * .6) * e, (x - S / 2) * .42 + (r() - .5) * 44, 5 + r() * 5, .22 + t * .55 + r() * .2); }
      if (k === 3) for (let i = 0; i < 20; i++) dab(lerp(46, S - 46, r()), B - 20 - r() * 104, 14 + r() * 9, 7 + r() * 4, (r() - .5) * 2, .35 + r() * .55, 0);
    } else if (k === 4) {
      for (let i = 0; i < 17; i++) { const x = lerp(26, S - 26, (i + r()) / 17), h = 165 + r() * 62, l = (r() - .5) * 46, t = .3 + i / 17 * .3 + r() * .25; blade(x, B, h, l, 3.4, t * .8); const tx = x + l, ty = B - h; for (let j = 0; j < 8; j++) dab(tx - l * .05 * j + (j % 2 ? 5 : -5), ty + j * 8, 4.6, 8.5, (j % 2 ? .5 : -.5), t + .22 + r() * .16, 1); }
    } else if (k === 5) {
      // red spider lilies: bare stems, curled petals, long whiskers
      for (let i = 0; i < 9; i++) { const x = lerp(20, S - 20, r()); blade(x, B, 40 + r() * 50, (r() - .5) * 40, 4, .3 + r() * .3); }
      for (let i = 0; i < 6; i++) { const x = lerp(40, S - 40, (i + .2 + r() * .6) / 6), h = 104 + r() * 88, l = (r() - .5) * 18; blade(x, B, h, l, 2.8, .4); const X = x + l, Y = B - h; g.lineCap = 'round'; for (let j = 0; j < 13; j++) { const a = -3.3 + j / 12 * 3.5, R = 20 + r() * 9, t = .45 + r() * .55; g.strokeStyle = `rgb(${t * 255 | 0},255,0)`; g.lineWidth = j % 3 ? 5 : 2; g.beginPath(); g.moveTo(X, Y); g.quadraticCurveTo(X + Math.cos(a) * R * 1.15, Y + Math.sin(a) * R * .8, X + Math.cos(a) * R * (j % 3 ? .95 : 1.35), Y + Math.sin(a) * R * (j % 3 ? .75 : 1.2) - 9); g.stroke(); } }
    } else {
      for (let i = 0; i < 13; i++) { const x = lerp(36, S - 36, r()); blade(x, B, 62 + r() * 66, (r() - .5) * 60, 5, .25 + r() * .5); }
      for (let i = 0; i < 6; i++) { const x = lerp(42, S - 42, (i + r()) / 6), h = 96 + r() * 88, l = (r() - .5) * 26; blade(x, B, h, l, 2.6, .35); const X = x + l, Y = B - h; if (k === 6) { dab(X, Y, 15, 11, r(), .5, 1); dab(X - 5, Y - 4, 10, 7, r(), .82, 1); dab(X + 7, Y - 2, 7, 6, r(), 1, 1); } else { for (let j = 0; j < 7; j++) dab(X + Math.cos(j * .9) * 8, Y + Math.sin(j * .9) * 6, 6.5, 4.5, j * .9, .85 + r() * .15, 1); dab(X, Y, 4, 3, 0, .35, 1); } }
    }
    g.restore();
  }
  return data(c, g, [110, 0, 0]);
}

// ---- clumps of leaf dabs, four variants
export function makeLeaves() {
  const S = 256, [c, g] = cv(S * 4, S * 2), r = rng(5);
  for (let k = 0; k < 8; k++) {
    g.save(); g.translate((k % 4 + .5) * S, ((k >> 2) + .5) * S); const kind = k < 4 ? 0 : k < 6 ? 1 : 2, dabs = [];
    for (let i = 0; i < [74, 30, 90][kind]; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * [92, 74, 88][kind]; dabs.push([Math.cos(a) * d, Math.sin(a) * d * (kind === 2 ? .62 : 1), a]); }
    dabs.sort((a, b) => (b[1] - a[1]) + (r() - .5) * 60);
    for (const [x, y, a] of dabs) { const t = clamp(.5 - y / 260 + (r() - .5) * .52); g.fillStyle = g.strokeStyle = `rgb(${t * 255 | 0},0,0)`; g.save(); g.translate(x, y);
      if (kind === 2) { g.lineWidth = 3.4; for (let j = 0; j < 7; j++) { const b = -2.9 + j * .44 + r() * .2; g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(b) * 21, Math.sin(b) * 19); g.stroke(); } }
      else { g.rotate(kind ? (x < 0 ? 2.5 : .6) + (r() - .5) * .9 : a + (r() - .5) * 1.6); const l = kind ? 25 + r() * 15 : 15 + r() * 13, w = kind ? 4.4 + r() * 2 : 8 + r() * 6; g.beginPath(); g.moveTo(-l, 0); g.quadraticCurveTo(-l * .2, -w * 1.5, l, 0); g.quadraticCurveTo(-l * .2, w * 1.5, -l, 0); g.fill(); }
      g.restore(); }
    g.restore();
  }
  return data(c, g, [128, 0, 0]);
}

// ---- dry-brush strokes, four variants stacked. x runs from the loaded end to the ragged end.
export function makeStrokes() {
  const W = 256, H = 64, c = new Uint8Array(W * H * 4 * 4), r = rng(77);
  for (let k = 0; k < 4; k++) {
    const hairs = Array.from({ length: H }, () => ({ end: .62 + r() * .4, start: r() * .05, tone: r(), gap: r() < .12 ? .35 + r() * .4 : 9, wob: r() * 6 }));
    for (let i = 0, k = 0, h = hairs[0]; i < H; i++) { if (k-- <= 0) { k = 2 + r() * 4 | 0; h = { ...hairs[i] }; } hairs[i].end = h.end - (k ? 0 : .03); hairs[i].gap = h.gap; hairs[i].start = h.start; }
    for (let n = 0; n < 3; n++) for (let i = 2; i < H - 2; i++) hairs[i].tone = (hairs[i - 2].tone + hairs[i - 1].tone + hairs[i].tone + hairs[i + 1].tone + hairs[i + 2].tone) / 5; const lo = Math.min(...hairs.map(h => h.tone)), hi = Math.max(...hairs.map(h => h.tone)); for (const h of hairs) h.tone = (h.tone - lo) / (hi - lo);
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      const u = x / W, v = (y + .5) / H * 2 - 1, h = hairs[y], half = Math.pow(clamp(u * 7), .55) * (1 - Math.pow(u, 2.6) * .82) * (.86 + .1 * Math.sin(u * 7 + k * 2));
      const a = Math.abs(v) < half && u > h.start && u < h.end * (1 - Math.abs(v) * .16) && !(u > h.gap && u < h.gap + .5 && u > .45);
      const i = ((k * H + y) * W + x) * 4;
      c[i] = clamp(h.tone * .75 + .14 * Math.sin(u * 9 + h.wob) + .16 - u * .34) * 255; c[i + 1] = u * 255; c[i + 2] = (v * .5 + .5) * 255; c[i + 3] = a ? 255 : 0;
    }
  }
  const t = new THREE.DataTexture(c, W, H * 4); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}

// ---- building materials as one texture array
export const MAT = { plaster: 0, timber: 1, banner: 2, kawara: 3, plank: 4, stone: 5, shoji: 6, door: 7, hay: 8, cloth: 9, red: 10, thatch: 11 };
export function makeMats() {
  const S = 256, L = 12, out = new Uint8Array(S * S * 4 * L), r = rng(99);
  const pick = (a) => a[r() * a.length | 0], css = (h, j = 0) => { const k = 1 + (r() - .5) * j; return `rgb(${(h >> 16 & 255) * k | 0},${(h >> 8 & 255) * k | 0},${(h & 255) * k | 0})`; };
  const [c, g] = cv(S, S);
  const wash = (cols, n, a, b, rot = 0, al = .6) => { g.globalAlpha = al; for (let i = 0; i < n; i++) { g.fillStyle = css(pick(cols), .08); const x = r() * S, y = r() * S; for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) { if (x + ox < -a || x + ox > S + a || y + oy < -a || y + oy > S + a) continue; g.beginPath(); g.ellipse(x + ox, y + oy, a * (.5 + r()), b * (.5 + r()), rot + (r() - .5) * .3, 0, 7); g.fill(); } } g.globalAlpha = 1; };
  const planks = (cols, dark, n, vert = true) => { for (let i = 0; i < n; i++) { const w = S / n; g.fillStyle = css(pick(cols), .1); vert ? g.fillRect(i * w, 0, w + 1, S) : g.fillRect(0, i * w, S, w + 1); g.globalAlpha = .3; for (let j = 0; j < 9; j++) { g.fillStyle = css(pick(cols), .3); const p = i * w + r() * w, q = r() * S; vert ? g.fillRect(p, q, 2 + r() * 3, 30 + r() * 120) : g.fillRect(q, p, 30 + r() * 120, 2 + r() * 3); } g.globalAlpha = 1; g.fillStyle = css(dark); vert ? g.fillRect(i * w, 0, 3.5, S) : g.fillRect(0, i * w, S, 3.5); } };
  const tiles = (cols, dark) => { g.fillStyle = css(dark); g.fillRect(0, 0, S, S); const R = 6, C = 7, h = S / R, w = S / C; for (let y = -1; y <= R; y++) for (let x = -1; x <= C; x++) { const X = x * w + (y & 1 ? w / 2 : 0), Y = y * h; g.fillStyle = css(cols[((x + C) % C * 7 + (y + R) % R * 3) % cols.length], .05); g.beginPath(); g.moveTo(X + 1.5, Y); g.lineTo(X + w - 1.5, Y); g.lineTo(X + w - 1.5, Y + h * .78); g.quadraticCurveTo(X + w / 2, Y + h * 1.16, X + 1.5, Y + h * .78); g.fill(); g.globalAlpha = .28; g.fillStyle = '#fff'; g.fillRect(X + w * .16, Y + h * .2, w * .16, h * .55); g.globalAlpha = 1; } };
  const put = (k) => out.set(g.getImageData(0, 0, S, S).data, k * S * S * 4);
  const wall = () => { g.fillStyle = '#f3e3c3'; g.fillRect(0, 0, S, S); wash([0xfaeed4, 0xe9d3ab, 0xf6e6c8, 0xe2c79c], 120, 26, 12); };
  wall(); put(0);
  planks([0x573d35, 0x64483c, 0x4b342f], 0x35252a, 3); put(1);
  g.fillStyle = '#fbf4e4'; g.fillRect(0, 0, S, S); wash([0xfffaf0, 0xf1e6cf], 40, 34, 16); g.fillStyle = '#d63a26'; g.beginPath(); g.arc(128, 128, 74, 0, 7); g.fill(); g.fillRect(0, 0, 16, S); put(2);
  tiles([0x54667c, 0x60738a, 0x4a5a70, 0x71859a, 0x586b82], 0x2b3448); put(3);
  planks([0xa9835c, 0xb89268, 0x987450, 0xc3a076], 0x64493a, 6); put(4);
  g.fillStyle = '#7f7a80'; g.fillRect(0, 0, S, S); for (let y = 0; y < 5; y++) for (let x = -1; x < 5; x++) { const w = S / 4, h = S / 5; g.fillStyle = css(pick([0xb3aba6, 0xa39c9e, 0xc2b8ac, 0x979099]), .06); g.beginPath(); g.roundRect(x * w + (y & 1 ? w / 2 : 0) + 3, y * h + 3, w - 6, h - 6, 12); g.fill(); } put(5);
g.fillStyle = '#fff6e0'; g.fillRect(0, 0, S, S); wash([0xfffbee, 0xf6e6c2, 0xffefcf], 50, 40, 26); g.fillStyle = '#5a3d33'; g.fillRect(0, 176, S, 80); g.fillStyle = '#6d4a3a'; for (let i = 0; i < 6; i++) g.fillRect(8 + i * 41, 184, 35, 64); g.fillStyle = '#4a332d'; for (let i = 0; i <= 6; i++) g.fillRect(i * 42 - 2, 0, i % 3 ? 5 : 11, S); for (let i = 0; i < 5; i++) g.fillRect(0, i * 44 - 2, S, i ? 5 : 12); put(6);
g.fillStyle = '#4a332d'; g.fillRect(0, 0, S, S); g.fillStyle = '#241c2a'; g.fillRect(20, 30, 216, 226); g.fillStyle = '#24477a'; for (let i = 0; i < 3; i++) { g.fillStyle = ['#2b4f86', '#254574', '#2b4f86'][i]; g.fillRect(24 + i * 70, 30, 66, 118); } g.fillStyle = '#fbf4e4'; g.beginPath(); g.arc(128, 88, 30, 0, 7); g.fill(); put(7);
  g.fillStyle = '#e0b24c'; g.fillRect(0, 0, S, S); g.lineCap = 'round'; for (let i = 0; i < 620; i++) { g.strokeStyle = css(pick([0xf3cf6c, 0xd49f3c, 0xe8bd55, 0xc18a34, 0xfbdf8a]), .08); g.lineWidth = 2 + r() * 3; const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 18 + r() * 40, y + (r() - .5) * 22); g.stroke(); } put(8);
  g.fillStyle = '#fbf3e2'; g.fillRect(0, 0, S, S); wash([0xfffaf0, 0xeee0c8, 0xf6ead4], 60, 34, 16); g.fillStyle = 'rgba(150,110,90,.5)'; for (let i = 0; i < 5; i++) { g.fillRect(0, i * 51, S, 3); g.fillRect(i * 51, 0, 3, S); } put(9);
  g.fillStyle = '#d8402a'; g.fillRect(0, 0, S, S); wash([0xe04c30, 0xc93624, 0xe85c3a, 0xd23c28], 70, 40, 12); put(10);
  g.fillStyle = '#caa05a'; g.fillRect(0, 0, S, S); for (let i = 0; i < 700; i++) { g.strokeStyle = css(pick([0xdcb46a, 0xb98a48, 0xe8c680, 0xa67a42]), .1); g.lineWidth = 2 + r() * 2.5; const x = r() * S, y = r() * S; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - .5) * 8, y + 26 + r() * 40); g.stroke(); } g.globalAlpha = .35; g.fillStyle = '#7d5a38'; for (let i = 0; i < 4; i++) g.fillRect(0, i * 64 + 56, S, 6); g.globalAlpha = 1; put(11);
  const t = new THREE.DataArrayTexture(out, S, S, L); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = 4; t.needsUpdate = true; return t;
}
export { cv, tex };
