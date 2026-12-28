// Everything the sword can open: houses, a pagoda, torii, lanterns, banners, fences. Built from loose pieces,
// and any piece can be cut along any plane: it becomes two instances that each hide the other's half.
import * as THREE from 'three';
import { rng, MAT, makeMats, clamp } from './paint.js';
import { U, WORLD, LITE, mat, caster } from './shared.js';
import { field, roadAt, riverAt, yardAt, POND } from './land.js';

const KINDS = ['box', 'cyl', 'cone', 'pyr', 'gable', 'ball'], HP = Math.PI / 2;
const q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), E = new THREE.Euler(), v0 = new THREE.Vector3();
const turn = (q, x, y, z) => { const [a, b, c, w] = q, tx = 2 * (b * z - c * y), ty = 2 * (c * x - a * z), tz = 2 * (a * y - b * x); return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx]; };
export function buildThings(noise) {
  const r = rng(1234), P = { box: [], cyl: [], cone: [], pyr: [], gable: [], ball: [] }, things = [], trees = [];
  let cur = null;
  const begin = (kind, x, z, rot, rad, splat, o = {}) => { cur = { kind, x, z, rot, r: rad, splat, pieces: [], dead: false, ...o }; things.push(cur); return cur; };
  const add = (k, x, y, z, sx, sy, sz, m, o = {}) => {
    const c = Math.cos(cur.rot), s = Math.sin(cur.rot); E.set(o.rx || 0, (o.ry || 0), o.rz || 0, 'YXZ'); q0.setFromEuler(E); q1.setFromAxisAngle(v0.set(0, 1, 0), -cur.rot); q1.multiply(q0);
    const p = { k, i: P[k].length, x: cur.x + x * c - z * s, y, z: cur.z + x * s + z * c, sx, sy, sz, m, t: o.t || 0, q: [q1.x, q1.y, q1.z, q1.w], st: 0, thing: cur };
    p.home = [p.x, p.y, p.z, ...p.q]; P[k].push(p); cur.pieces.push(p); cur.top = Math.max(cur.top || 0, y + (Math.abs(o.rx || 0) + Math.abs(o.rz || 0) > .8 ? Math.min(sx, sy, sz) : sy) / 2); return p;
  };
  // --- old farmhouses and town houses: paper screens, a veranda, a deep roof that sweeps out at the eaves
  function house(x, z, rot, w, d, h, roof, o = {}) {
    begin(o.kind || 'house', x, z, rot, Math.hypot(w, d) / 2 + .3, o.splat || 5.4, { big: true, ry: d / 2 + .6 });
    const n = Math.round(w / 1.3), m = Math.round(d / 1.4), pw = w / n, pd = d / m, th = .18, thatch = roof === MAT.thatch, R = o.rise || (thatch ? d * .72 : d * .5), lift = .34, wall = o.wall ?? MAT.plaster;
    add('box', 0, .16, .35, w + .5, .32, d + 1.3, MAT.plank);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const mid = i === (o.door ?? (n >> 1)); add('box', (i + .5) * pw - w / 2, lift + h / 2, s * (d / 2 - th / 2), pw, h, th, s > 0 ? (mid ? MAT.door : MAT.shoji) : i % 2 ? wall : MAT.shoji, { t: 1 }); }
    for (let i = 0; i < m; i++) for (const s of [-1, 1]) add('box', s * (w / 2 - th / 2), lift + h / 2, (i + .5) * pd - d / 2, th, h, pd, i === (m >> 1) && s < 0 ? MAT.shoji : wall, { t: 1 });
    for (const a of [-1, 0, 1]) for (const b of [-1, 1]) add('box', a * w / 2, (lift + h) / 2 + .1, b * d / 2 + (b > 0 ? .02 : 0), .2, lift + h, .22, MAT.timber);
    for (const s of [-1, 1]) add('gable', s * (w / 2 - th / 2), lift + h - .05, 0, d, R * .86, th, wall, { ry: HP });
    // two slabs a side, the lower one flatter, so the slope curves
    const D = d / 2 + (thatch ? .75 : .95), prof = [[0, R], [D * .52, R * .4], [D, thatch ? -.12 : R * .1]], nr = Math.max(3, Math.round((w + 1.3) / 1.5)), rw = (w + 1.3) / nr, tk = thatch ? .42 : .15, y0 = lift + h + .1;
    for (let e = 0; e < 2; e++) { const [z0, h0] = prof[e], [z1, h1] = prof[e + 1], L = Math.hypot(z1 - z0, h0 - h1), a = Math.atan2(h0 - h1, z1 - z0); for (let i = 0; i < nr; i++) for (const s of [-1, 1]) add('box', (i + .5) * rw - (w + 1.3) / 2, y0 + (h0 + h1) / 2 + tk * .4, s * (z0 + z1) / 2, rw * .995, tk, L + .1, roof, { rx: s * a, t: 2 }); }
    add('box', 0, y0 + R + tk * .7, 0, w + 1.5, .26, .42, thatch ? MAT.plank : MAT.timber);
    if (thatch) for (let i = 0; i < 4; i++) for (const s of [-1, 1]) add('box', (i - 1.5) * w * .27, y0 + R + .42, 0, .13, 1.3, .13, MAT.timber, { rx: s * .72 }); else for (const s of [-1, 1]) add('box', s * (w / 2 + .78), y0 + R + .3, 0, .26, .55, .5, MAT.kawara);
    for (const a of [-.32, .32]) lamp(a * w, lift + h - .42, d / 2 + .62, .34);
  }
  function lamp(x, y, z, s) { add('ball', x, y, z, s, s * 1.25, s, MAT.cloth); add('cyl', x, y + s * .62, z, s * .5, .06, s * .5, MAT.timber); }
  function pagoda(x, z, rot) {
    begin('pagoda', x, z, rot, 3.2, 8.4, { big: true, ry: 2.6 }); let y = .5, w = 3.9; add('box', 0, .25, 0, 5.4, .5, 5.4, MAT.stone);
    for (let k = 0; k < 4; k++) {
      const h = 1.75 - k * .12, n = 3; for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const c = (i - 1) * w / n; add('box', c, y + h / 2, s * (w / 2 - .08), w / n, h, .16, i === 1 ? MAT.door : MAT.shoji, { t: 1 }); add('box', s * (w / 2 - .08), y + h / 2, c, .16, h, w / n, i === 1 ? MAT.shoji : MAT.plaster, { t: 1 }); }
      for (const a of [-1, 1]) for (const b of [-1, 1]) add('box', a * w / 2, y + h / 2, b * w / 2, .24, h, .24, MAT.red); add('box', 0, y + h - .05, 0, w + .5, .16, w + .5, MAT.red); if (k) add('box', 0, y + .28, 0, w + .7, .1, w + .7, MAT.red);
      y += h; const e = w + 2.7; add('pyr', 0, y + .28, 0, e, .56, e, MAT.kawara, { t: 3 }); add('pyr', 0, y + .62, 0, e * .68, .95, e * .68, MAT.kawara, { t: 3 }); for (const a of [-1, 1]) for (const b of [-1, 1]) add('box', a * e * .485, y + .16, b * e * .485, .9, .13, .2, MAT.kawara, { ry: a * b > 0 ? -.785 : .785, rz: a * .42 }); y += .52; w *= .83;
    }
    add('cyl', 0, y + 1.3, 0, .12, 2.2, .12, MAT.hay); for (let i = 0; i < 4; i++) add('cyl', 0, y + .8 + i * .34, 0, .62 - i * .1, .1, .62 - i * .1, MAT.hay); add('ball', 0, y + 2.45, 0, .3, .36, .3, MAT.hay);
  }
  const torii = (x, z, rot, s = 1, flat) => { begin('torii', x, z, rot, 1.7 * s, 2.6 * s, { gate: true, ry: .5, flat }); const h = 3.1 * s; for (const a of [-1, 1]) { add('cyl', a * 1.4 * s, h / 2, 0, .34 * s, h, .34 * s, MAT.red, { rz: a * .045 }); add('cyl', a * 1.45 * s, .18 * s, 0, .5 * s, .36 * s, .5 * s, MAT.timber); } add('box', 0, h * .77, 0, 3.5 * s, .22 * s, .2 * s, MAT.red); add('box', 0, h * .885, 0, .3 * s, .44 * s, .14 * s, MAT.timber); for (const [w, y, m, t] of [[3.5, h + .02 * s, MAT.red, .24], [3.7, h + .24 * s, MAT.timber, .2]]) { add('box', 0, y, 0, w * .62 * s, t * s, .4 * s, m); for (const a of [-1, 1]) add('box', a * w * .43 * s, y + .075 * s, 0, w * .27 * s, t * s, .4 * s, m, { rz: a * .15 }); } };
  const toro = (x, z, s = 1) => { begin('toro', x, z, r(), .5 * s, 1.9); add('cyl', 0, .12, 0, .9 * s, .24, .9 * s, MAT.stone); add('cyl', 0, .66 * s, 0, .3 * s, 1 * s, .3 * s, MAT.stone); add('box', 0, 1.2 * s, 0, .7 * s, .14 * s, .7 * s, MAT.stone); add('box', 0, 1.5 * s, 0, .48 * s, .5 * s, .48 * s, MAT.cloth, { t: 1 }); add('pyr', 0, 1.95 * s, 0, 1.05 * s, .42 * s, 1.05 * s, MAT.stone, { t: 3 }); add('ball', 0, 2.22 * s, 0, .2 * s, .26 * s, .2 * s, MAT.stone); };
  const post = (x, z, rot) => { begin('lamp', x, z, rot, .4, 1.6); add('box', 0, 1.35, 0, .13, 2.7, .13, MAT.timber); add('box', .32, 2.55, 0, .9, .1, .1, MAT.timber); add('ball', .62, 2.02, 0, .56, .74, .56, MAT.cloth); for (const y of [1.62, 2.42]) add('cyl', .62, y, 0, .3, .07, .3, MAT.timber); };
  const nobori = (x, z, rot) => { begin('banner', x, z, rot, .5, 1.7); add('cyl', 0, 1.95, 0, .09, 3.9, .09, MAT.plank); add('box', .46, 3.72, 0, .95, .06, .06, MAT.timber); add('box', .47, 2.5, 0, .84, 2.36, .035, MAT.banner, { t: 1 }); };
  const straw = (x, z) => { begin('straw', x, z, 0, .4, 1.5); add('box', 0, .07, 0, .7, .14, .7, MAT.plank); add('cyl', 0, .95, 0, .38, 1.7, .38, MAT.hay); for (const y of [.55, 1.35]) add('cyl', 0, y, 0, .41, .06, .41, MAT.timber); };
  const tower = (x, z, rot) => { begin('tower', x, z, rot, 1.6, 4.6, { big: true, ry: 1.3 }); for (const a of [-1, 1]) for (const b of [-1, 1]) { add('box', a * 1.12, 2.3, b * 1.12, .2, 4.7, .2, MAT.timber, { rz: a * .07, rx: -b * .07 }); add('box', a * .95, 5.35, b * .95, .15, 1.7, .15, MAT.timber); } for (const y of [1.3, 3]) for (const s of [-1, 1]) { add('box', 0, y, s * (1.24 - y * .06), 2.5 - y * .12, .13, .12, MAT.plank, { rz: s * .36 }); add('box', s * (1.24 - y * .06), y, 0, .12, .13, 2.5 - y * .12, MAT.plank, { rx: s * .36 }); } add('box', 0, 4.55, 0, 2.6, .18, 2.6, MAT.plank); for (const s of [-1, 1]) { add('box', 0, 5.1, s * 1.2, 2.5, .1, .1, MAT.red); add('box', s * 1.2, 5.1, 0, .1, .1, 2.5, MAT.red); } add('pyr', 0, 6.75, 0, 3.4, 1.3, 3.4, MAT.thatch, { t: 3 }); add('cyl', 0, 5.75, 0, .4, .5, .4, MAT.hay); };
  const fence = (pts) => { for (let i = 1; i < pts.length; i++) { const [ax, az] = pts[i - 1], [bx, bz] = pts[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 1.9)), rot = Math.atan2(bz - az, bx - ax); for (let j = 0; j < n; j++) { const f = (j + .5) / n, l = L / n, x = ax + (bx - ax) * f, z = az + (bz - az) * f; if (roadAt(x, z)[0] < .3 || riverAt(x, z)[0] < .4) continue; begin('fence', x, z, rot, .9, 1.15); for (let q = 0; q < 3; q++) add('box', (q / 3 - .5 + .16) * l, .5, 0, .13, 1. + r() * .16, .13, MAT.plank); add('box', 0, .76, .04, l + .1, .1, .07, MAT.timber, { rz: (r() - .5) * .05 }); add('box', 0, .36, .04, l + .1, .1, .07, MAT.timber, { rz: (r() - .5) * .06 }); } } };
  const rack = (x, z, rot) => { begin('hay', x, z, rot, 1.2, 2.2); for (const s of [-1, 1]) add('box', s * 1.05, .75, 0, .13, 1.5, .13, MAT.timber); add('box', 0, 1.32, 0, 2.5, .12, .12, MAT.timber); for (let i = 0; i < 4; i++) add('box', (i - 1.5) * .56, .98, 0, .54, .85, .5 + r() * .14, MAT.hay); };
  const stack = (x, z) => { begin('hay', x, z, 0, 1.1, 2.4); add('cyl', 0, .7, 0, 1.9, 1.4, 1.9, MAT.hay, { t: 1 }); add('cone', 0, 1.95, 0, 2.3, 1.4, 2.3, MAT.hay, { t: 1 }); };
  const cart = (x, z, rot) => { begin('cart', x, z, rot, 1.4, 2.3); add('box', 0, .8, 0, 2.3, .14, 1.2, MAT.plank); for (const s of [-1, 1]) { add('box', 0, 1.02, s * .58, 2.3, .3, .09, MAT.red); add('cyl', -.35, .56, s * .74, 1.12, .12, 1.12, MAT.timber, { rx: HP }); add('box', 1.75, .66, s * .4, 1.4, .1, .1, MAT.timber, { rz: -.16 }); } for (let i = 0; i < 6; i++) add('cyl', -.75 + (i % 3) * .62, 1.12 + (i > 2 ? .4 : 0), 0, .42, 1.1, .42, MAT.hay, { rx: HP }); };
  const sake = (x, z, rot) => { begin('sake', x, z, rot, 1.1, 2); for (const [a, y] of [[-.72, .36], [0, .36], [.72, .36], [-.36, .98], [.36, .98], [0, 1.6]]) { add('cyl', a, y, 0, .7, .8, .7, MAT.cloth, { rx: HP }); add('cyl', a, y, .3, .72, .07, .72, MAT.red, { rx: HP }); add('cyl', a, y, -.2, .72, .07, .72, MAT.red, { rx: HP }); } };
  const barrel = (x, z) => { begin('crate', x, z, 0, .5, 1.3); add('cyl', 0, .5, 0, .78, 1, .78, MAT.plank); for (const y of [.25, .78]) add('cyl', 0, y, 0, .81, .07, .81, MAT.timber); };
  const well = (x, z) => { begin('well', x, z, .2, 1.1, 2.4); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; add('box', Math.cos(a) * .8, .42, Math.sin(a) * .8, .3, .85, .66, MAT.stone, { ry: -a }); } for (const s of [-1, 1]) add('box', s * .86, 1.25, 0, .15, 1.9, .15, MAT.timber); for (const s of [-1, 1]) add('box', 0, 2.38, s * .42, 2.3, .1, 1.06, MAT.kawara, { rx: s * .62, t: 2 }); };
  const bridge = (x, z, rot, L) => { begin('bridge', x, z, rot, 3.2, 3, { flat: true, big: true, ry: 1.6 }); const n = 11, H = f => .34 + 1.05 * (1 - 4 * f * f); for (let i = 0; i < n; i++) { const f = (i + .5) / n - .5; add('box', f * L, H(f), 0, L / n * 1.02, .16, 3.4, MAT.plank, { rz: Math.atan(-8.4 * f / L) }); for (const s of [-1, 1]) add('box', f * L, H(f) + .9, s * 1.66, L / n * 1.06, .14, .15, MAT.red, { rz: Math.atan(-8.4 * f / L) }); if (i % 2 === 0) for (const s of [-1, 1]) { add('box', f * L, H(f) + .45, s * 1.66, .2, 1.05, .2, MAT.red); add('ball', f * L, H(f) + 1.08, s * 1.66, .26, .34, .26, MAT.hay); } } };

  // --- the village, the temple, the farms
  house(1.4, -5.4, .05, 5.2, 3.4, 2, MAT.thatch); house(8.6, -4.8, -.08, 4.6, 3.2, 2.1, MAT.kawara); house(-5.2, -2.6, .16, 4, 3, 1.9, MAT.kawara, { door: 0 }); house(6.4, 5.6, -.04, 5, 3.2, 2, MAT.kawara); house(19.4, -7.2, .1, 4.6, 3.3, 2, MAT.thatch);
  house(27.5, 2.6, -.05, 4.6, 3.2, 2, MAT.kawara); house(-27, 10, -.1, 4.8, 3.3, 2, MAT.thatch); house(-36.6, .6, .1, 4.4, 3.2, 2, MAT.thatch); house(19.4, 15.4, .12, 4.2, 3.1, 2, MAT.thatch); house(37.8, -11.4, .05, 4.4, 3.2, 2, MAT.kawara); house(-34, -25.2, .15, 4.6, 3.2, 2, MAT.thatch);
  pagoda(26.4, -20.6, .1); tower(-20.6, 26, .2); tower(39, 14.6, -.2); tower(-37, -8.6, .15); bridge(-13.1, 3.1, .06, 9.4); well(4.6, -.9);
  for (let i = 0; i < 11; i++) { const [x, z] = [[7.6, -5.2 - 1.8], [9.4, -8.8], [10.7, -10.4], [12.1, -11.9], [13.5, -13.3], [14.9, -14.8], [16.1, -16.4], [17.1, -18.2], [17.9, -20], [18.5, -21.9], [18.9, -23.9]][i]; if (i) torii(x, z, i < 7 ? .82 - i * .03 : .5 - (i - 7) * .12, .98); }
  torii(-21.8, 4.2, HP + .25, 1.35); torii(34.8, 24.6 - 32.4, HP - .12, 1.25); torii(POND.x, POND.z + .4, .06, 1.45, true); torii(13.6, 23, .05, 1.1);
  for (const [x, z, s] of [[21.4, -16.2, 1.1], [22.8, -24.8, 1], [31, -17, 1.1], [21.6, -20.8, 1.1], [30.6, -25, 1], [-9.8, -.4, .95], [-8.6, 5.6, .95], [-17.4, .6, .95], [7.6, -10.4, .9], [40, -16.4, .9], [32, -25, .9]]) toro(x, z, s);
  for (const [x, z, a] of [[-3.4, 4.8, 0], [3.8, 3.8, .2], [11, 2.6, 0], [16.2, -3.6, 3.1], [22, 2.2, .2], [-24.4, 7.6, 0], [-32.6, 8.6, .1], [30.6, -6.2, 3.1], [15.8, 11.6, .2]]) post(x, z, a);
  for (const [x, z, a] of [[-6.6, 6, .1], [-4.8, 6.1, -.06], [8.2, 2.9, .1], [18.6, 2.1, -.1], [20.2, 1.8, .1], [24, -3.6, .05], [-26.6, 3.2, .1], [-28.4, 3.6, -.1], [32.6, -9, .1], [35, -9.6, -.05], [23.2, -14.8, .1], [28.6, -14.6, -.1], [10.2, 16.4, .1], [9.8, 18.4, -.1]]) nobori(x, z, a);
  for (const [x, z] of [[9.8, -1.6], [10.9, -2], [12, -1.7], [10.4, -3], [11.6, -3.1], [-30.8, 1.8], [-32, 1.4], [-33.2, 1.9]]) straw(x, z);
  cart(16.4, 2.6, .25); cart(-23.8, 1, 3.3); cart(-33.4, 8, .1); cart(20.4, 11, 1.2); sake(12.6, -5.6, -.1); sake(-1.6, -1.6, .1); sake(24.4, 4.8, .2); sake(-30.6, 11.8, 0);
  for (const [x, z] of [[4.4, -7.8], [11.8, -6.6], [-7.8, -1], [9.6, 6.6], [22.6, -5.6], [30.6, 2.4], [-23.8, 11], [-39.4, 1.2], [35, -12.4], [21.6, 17.4], [3.4, 6.6], [-31, -24]]) barrel(x, z);
  const loop = (cx, cz, a, b, rot, gap = 0) => { const c = Math.cos(rot), s = Math.sin(rot), p = [[-a, -b], [a, -b], [a, b], [gap, b]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c]); fence(p); fence([[-a, -b], [-a, b], [-gap - 2, b]].map(([x, z]) => [cx + x * c - z * s, cz + x * s + z * c])); };
  loop(29.5, 21.5, 12, 8.5, .1); loop(33, 6.4, 8.4, 5.5, -.06, 1); loop(-31, 20, 10.4, 8.5, .12); loop(-4.6, -14.6, 7.3, 6.3, .1); fence([[16.4, 12], [15.6, 18], [16.6, 24]]);
  for (const [x, z, a] of [[25, 14.6, .1], [29, 14.2, .1], [38.4, 15.8, 1.4], [-3.4, 21, 0], [2, 21.2, .1], [5.6, 20.8, -.1], [10.6, 11, 1.3], [40.8, 2, .1], [-19.4, 14, 1.2]]) rack(x, z, a);
  for (const [x, z] of [[24.6, 11.6], [-20.4, 17.6], [22.4, 27.6], [-8.4, 12.4], [-41, 11.4], [-12.2, -9.4], [16.6, 5.6]]) stack(x, z);

  // --- bamboo groves, a ring of forest, cherries, maples, pines
  const clear = (x, z, d) => things.every(t => Math.hypot(t.x - x, t.z - z) > t.r + d);
  const plant = (x, z, k, s, edge) => { const bam = k === 'bamboo'; if (riverAt(x, z)[0] < .7 || roadAt(x, z)[0] < (bam ? .5 : .9)) return false; if (!edge && (field(x, z) || yardAt(x, z) < -1.4)) return false; if (!clear(x, z, bam ? .7 : 1.1) || trees.some(t => Math.hypot(t.x - x, t.z - z) < (bam && t.k === 'bamboo' ? 1.45 : (t.s + s) * (edge ? .82 : 1.02)))) return false; trees.push({ x, z, k, s, edge, kind: 'tree', r: bam ? .6 : .5 * s, splat: bam ? 1.75 : 1.4 + s * 1.05, dead: false, tree: true }); return true; };
  const HX = WORLD.w / 2, HZ = WORLD.h / 2;
  const grove = (cx, cz, a, b, n) => { for (let i = 0, g = 0; i < n && g < n * 14; g++) { const t = r() * 6.283, d = Math.sqrt(r()); if (plant(cx + Math.cos(t) * d * a, cz + Math.sin(t) * d * b, 'bamboo', .84 + r() * .34)) i++; } };
  grove(-31.5, -14.5, 7.5, 6.5, 62); grove(-6.8, 9, 4.2, 2.6, 16); grove(-1, -23.5, 7, 4, 34); grove(37.5, -2, 4.6, 2.8, 16); grove(22.4, 8, 2.8, 3.6, 14); grove(-39, 12, 3, 3, 10);
  for (let i = 0; i < 1300; i++) { const a = r(), d = Math.pow(r(), 1.5) * 5.5 - 1.5, side = r() * 4 | 0, [x, z] = side === 0 ? [(a * 2 - 1) * HX, -HZ + d] : side === 1 ? [(a * 2 - 1) * HX, HZ - d * .8 + 1] : side === 2 ? [-HX + d, (a * 2 - 1) * HZ] : [HX - d, (a * 2 - 1) * HZ]; plant(x, z, ['cedar', 'camphor', 'pine', 'bamboo', 'camphor', 'cedar', 'maple'][(noise.at(x * .02, z * .02) * 11 + r() * 1.6 | 0) % 7], 1 + r() * .5, true); }
  for (const [cx, cz, n, sp, ks] of [[-3, -8, 3, 3, ['cherry']], [13, -22.5, 9, 5, ['cherry', 'cherry', 'maple']], [23.6, -11.4, 7, 3.6, ['cherry', 'cherry', 'cherry']], [-9.6, 16.6, 6, 3.6, ['maple', 'pine', 'maple']], [-25.4, -4.4, 7, 4, ['pine', 'maple', 'pine']], [37, -25.6, 5, 4, ['maple', 'pine', 'maple']], [8.4, 11.2, 4, 2.4, ['cherry', 'pine', 'cherry']], [-27, 29, 6, 4, ['ginkgo', 'maple', 'ginkgo']], [-40, -18, 5, 3.6, ['cedar', 'camphor', 'cedar']], [9.4, 22.8, 5, 3, ['cherry', 'ginkgo', 'cherry']], [30.6, -11, 4, 3, ['pine', 'ginkgo', 'pine']], [-19.4, -19, 6, 3.6, ['maple', 'maple', 'camphor']], [19.6, 30.4, 5, 3.4, ['camphor', 'ginkgo', 'maple']], [-17.6, 9.6, 3, 2, ['cherry', 'cherry', 'pine']], [41, 26, 4, 3, ['maple', 'pine', 'camphor']], [13.8, -7.4, 3, 2, ['cherry', 'pine', 'cherry']]]) for (let i = 0, g = 0; i < n && g < 90; g++) { const a = r() * 6.283, d = Math.sqrt(r()) * sp; if (plant(cx + Math.cos(a) * d, cz + Math.sin(a) * d * .8, ks[r() * ks.length | 0], .85 + r() * .4)) i++; }
  for (let i = 0, g = 0; i < 16 && g < 900; g++) if (plant((r() - .5) * (WORLD.w - 14), (r() - .5) * (WORLD.h - 14), ['pine', 'maple', 'cherry', 'camphor', 'ginkgo'][r() * 5 | 0], .7 + r() * .4)) i++;
  if (LITE) { const q = rng(77), keep = trees.filter(t => { const u = q(); return !t.edge || Math.max(Math.abs(t.x) - HX, Math.abs(t.z) - HZ) < -2.5 || u < .6; }); trees.length = 0; trees.push(...keep); }
  things.push(...trees);

  // --- one draw per shape, with room for the halves
  const geos = { box: new THREE.BoxGeometry(1, 1, 1), cyl: new THREE.CylinderGeometry(.5, .5, 1, LITE ? 8 : 12), cone: new THREE.ConeGeometry(.5, 1, LITE ? 9 : 12), pyr: new THREE.ConeGeometry(Math.SQRT1_2, 1, 4).rotateY(Math.PI / 4), ball: new THREE.IcosahedronGeometry(.5, 1), gable: new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-.5, 0), new THREE.Vector2(.5, 0), new THREE.Vector2(0, 1)]), { depth: 1, bevelEnabled: false }).translate(0, 0, -.5) };
  const VS = `
    attribute vec4 iQ, iP, iM, iC; attribute vec3 iS; varying vec4 vUvw; varying vec3 vN, vW; varying float vSt, vNight, vH, vCut; varying vec2 vB;
    vec3 rot(vec3 v, vec4 q) { return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
    void main() {
      vec3 l0 = position * iS, l = l0 * iP.w, n = normalize(normal / max(iS, vec3(.001))), w = rot(l, iQ) + iP.xyz; vN = rot(n, iQ); vCut = iC.w - dot(l0, iC.xyz);
      vec3 an = abs(normal), d = iS; vec2 k;
      if (iM.y > 2.5) k = vec2(uv.x * floor(d.x * 1.6 + .5) * 4. / 7., 1. - uv.y * max(1., d.x * .2)); else if (iM.y > 1.5) k = an.y > .5 ? vec2(position.x * d.x, position.z * d.z) * .8 : uv; else if (iM.y > .5) k = an.x > .5 ? vec2(position.z + .5, .5 - position.y) : an.z > .5 ? vec2(position.x + .5, .5 - position.y) : uv * 1.5;
      else k = an.y > .5 ? position.xz * d.xz * .55 : an.x > .5 ? position.zy * d.zy * .55 : position.xy * d.xy * .55; 
      vUvw = vec4(k, iM.x, iM.w); vSt = texture2D(uStain, wuv(iP.xz)).b; vNight = iM.z; vW = w; vB = iP.xz; vH = w.y;${LITE ? '\n      #ifndef SHADOW\n        vB.x = cloud(iP.xz);\n      #endif' : ''}
      #ifdef SHADOW
        w.xz += uSun * max(w.y, 0.); w.y = 0.;
      #endif
      gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.);
    }`;
  const FS = `
    precision highp sampler2DArray; uniform sampler2DArray uMats; varying vec4 vUvw; varying vec3 vN, vW; varying float vSt, vNight, vH, vCut; varying vec2 vB;
    void main() {
      if (vCut < 0.) discard;
      #ifdef SHADOW
        gl_FragColor = vec4(1.);
      #else
      // inside everything there is already night
      if (!gl_FrontFacing) { vec2 q = vec2(vW.x, vW.z - vW.y * .9); gl_FragColor = vec4(nightSky(q * 2.) * 1.15 + stars(q * 2.2, .9) + vec3(.03, .02, .07), peek(vW.z)); return; }
      vec3 c = texture(uMats, vUvw.xyz).rgb, n = normalize(vN); float b = texture2D(uNoise, vec2(vW.x + vW.z, vW.y) * .16).b - .5;
      float l = dot(n, normalize(vec3(-.62, .7, .4))), s = 1. - smoothstep(.06, .2, l + b * .22); s = max(s, ${LITE ? 'vB.x' : 'cloud(vB)'} * .9);
      vec3 day = c * mix(uLit * (1. + .1 * step(.8, n.y)), uShade * vec3(1.08, 1., .98), s); day *= mix(.72, 1., smoothstep(0., .55, vH + b * .3));
      float nt = max(smoothstep(.35, .95, vSt) * .8 * (1. - smoothstep(.0, .5, vUvw.w)), vNight); vec3 nite = nightTint(c) * 1.1; bool lamp = abs(vUvw.z - ${MAT.cloth}.) < .1; if (lamp || abs(vUvw.z - ${MAT.shoji}.) < .1) nite = mix(nite, lamp ? vec3(1., .66, .3) : vec3(1., .78, .42), smoothstep(.55, .8, c.g) * (1. - vNight));
      vec3 o = dusk(day, nite, nt); o = mix(o, vec3(1., .6, .42), smoothstep(.09, .0, vCut) * .75); o = mix(o, vec3(.92, .985, 1.), smoothstep(.09, .02, vCut) * smoothstep(.55, 1., vUvw.w));
      gl_FragColor = vec4(o, peek(vW.z));
      #endif
    }`;
  const group = new THREE.Group(), ex = { uMats: { value: makeMats() } }, buf = {}, spare = {};
  for (const k of KINDS) {
    const L = P[k], b = geos[k], g = new THREE.InstancedBufferGeometry(), N = L.length * 2; if (!L.length) continue; if (b.index) g.index = b.index; for (const a of ['position', 'normal', 'uv']) g.setAttribute(a, b.attributes[a]); g.instanceCount = L.length;
    const at = (n) => new THREE.InstancedBufferAttribute(new Float32Array(N * n), n), B = buf[k] = { iP: at(4), iQ: at(4), iS: at(3), iM: at(4), iC: at(4), g, n: L.length };
    for (const a of ['iP', 'iQ', 'iS', 'iM', 'iC']) { B[a].setUsage(THREE.DynamicDrawUsage); g.setAttribute(a, B[a]); }
    for (const p of L) { B.iS.array.set([p.sx, p.sy, p.sz], p.i * 3); B.iM.array.set([p.m, p.t, 0, 0], p.i * 4); } for (let i = 0; i < N; i++) B.iC.array[i * 4 + 3] = 9;
    const m = new THREE.Mesh(g, mat(VS, FS, ex, { side: 2, alphaToCoverage: true })); m.frustumCulled = false; m.renderOrder = 1; group.add(m, caster(g, VS, ex, { still: true }, FS));
  }
  const write = (p, sc = 1) => { const B = buf[p.k], i = p.i * 4; B.iP.array[i] = p.x; B.iP.array[i + 1] = p.y; B.iP.array[i + 2] = p.z; B.iP.array[i + 3] = sc; B.iQ.array.set(p.q, i); B.dirty = true; };
  const look = (p, k, v) => { buf[p.k].iM.array[p.i * 4 + k] = v; buf[p.k].dirtyM = true; }, night = (p, v) => look(p, 2, v), plane = (p, a, b, c, d) => { buf[p.k].iC.array.set([a, b, c, d], p.i * 4); buf[p.k].dirtyM = true; };
  const all = Object.values(P).flat(), live = [], slide = [], glow = [];
  function reset() { live.length = slide.length = glow.length = 0; for (const k in buf) { const B = buf[k]; B.g.instanceCount = B.n; } for (const t of things) { t.dead = false; t.held = false; t.up = null; } for (const p of all) { p.st = 0; p.cut = null; [p.x, p.y, p.z] = p.home; p.q = p.home.slice(3); write(p); night(p, 0); look(p, 3, 0); plane(p, 0, 0, 0, 9); } }
  function knock(p, vx, vy, vz, w = 4 + r() * 9) { if (p.st === 1) return; p.st = 1; p.age = 0; p.life = .7 + r() * .8; p.vx = vx; p.vy = vy; p.vz = vz; p.wx = (r() - .5) * w; p.wy = (r() - .5) * w; p.wz = (r() - .5) * w; p.floor = Math.min(p.sx, p.sy, p.sz) * .5 + .04; live.push(p); }
  // cut one thing by the plane through (px,py,pz) with upward normal n. Nothing moves yet: it only knows.
  function cut(t, px, py, pz, nx, ny, nz) {
    const d = nx * px + ny * py + nz * pz, up = []; let crossed = 0;
    for (const p of t.pieces) {
      if (p.st) continue; const X = turn(p.q, 1, 0, 0), Y = turn(p.q, 0, 1, 0), Z = turn(p.q, 0, 0, 1), a = nx * X[0] + ny * X[1] + nz * X[2], b = nx * Y[0] + ny * Y[1] + nz * Y[2], c = nx * Z[0] + ny * Z[1] + nz * Z[2], s = nx * p.x + ny * p.y + nz * p.z - d, e = Math.abs(a) * p.sx / 2 + Math.abs(b) * p.sy / 2 + Math.abs(c) * p.sz / 2;
      if (s >= e) { up.push(p); continue; } if (s <= -e) continue; const B = buf[p.k]; crossed++;
      if (B.g.instanceCount < B.n * 2) { const q = { ...p, i: B.g.instanceCount++, q: [...p.q], twin: true }; B.iS.array.set([p.sx, p.sy, p.sz], q.i * 3); B.iM.array.set([p.m, p.t, 0, 1], q.i * 4); B.dirtyS = true; plane(q, -a, -b, -c, s); write(q); plane(p, a, b, c, -s); glow.push({ p: q, v: 1, t }); up.push(q); } else if (s > 0) up.push(p);
    }
    for (const p of t.pieces) if (!p.st && !glow.some(g => g.p === p)) { look(p, 3, 1); glow.push({ p, v: 1, t }); }
    t.held = true; t.up = up; const h = Math.hypot(nx, nz) || 1; t.dir = [nx / h, -h / ny, nz / h]; t.at = [px, py, pz]; return crossed;
  }
  // let go of it: the upper half slides down the cut, tips, and comes apart
  function drop(t) { t.held = false; t.dead = true; let X = 0, Y = 0, Z = 0, n = t.up.length || 1; for (const p of t.up) { X += p.x / n; Y += p.y / n; Z += p.z / n; p.st = 3; } slide.push({ t, a: 0, v: .6, w: 0, c: [X, Y, Z], T: t.big ? .5 + r() * .12 : .26 + r() * .1 }); }
  function step(dt) {
    for (let i = glow.length - 1; i >= 0; i--) { const g = glow[i]; if (g.t.held) continue; g.v -= dt * (g.t.big ? 1.25 : 2.2); look(g.p, 3, Math.max(0, g.v)); if (g.v <= 0) glow.splice(i, 1); }
    for (let i = slide.length - 1; i >= 0; i--) {
      const f = slide[i], [dx, sl, dz] = f.t.dir, L = Math.hypot(1, sl); f.a += dt; f.v += 11 * dt * (f.t.big ? 1 : 1.5); const m = f.v * dt / L, mx = dx * m, my = sl * m, mz = dz * m; f.w += dt * (f.t.big ? 1.1 : 3); const an = f.w * dt; f.c[0] += mx; f.c[1] += my; f.c[2] += mz; q0.setFromAxisAngle(v0.set(dz, 0, -dx), an);
      const done = f.a > f.T; for (const p of f.t.up) { if (p.st !== 3) continue; v0.set(p.x + mx - f.c[0], p.y + my - f.c[1], p.z + mz - f.c[2]).applyQuaternion(q0); p.x = f.c[0] + v0.x; p.y = f.c[1] + v0.y; p.z = f.c[2] + v0.z; q1.set(...p.q).premultiply(q0); p.q[0] = q1.x; p.q[1] = q1.y; p.q[2] = q1.z; p.q[3] = q1.w; write(p); if (done || p.y < .12) knock(p, dx * f.v * .8 + (r() - .5) * 3.4, sl * f.v * .4 + r() * 2.6, dz * f.v * .8 + (r() - .5) * 3.4, 7); }
      if (done) { f.t.landed?.(f.c); slide.splice(i, 1); }
    }
    for (let i = live.length - 1; i >= 0; i--) {
      const p = live[i]; p.age += dt; p.vy -= 19 * dt; const dr = Math.exp(-.5 * dt); p.vx *= dr; p.vz *= dr; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor && p.vy < 0) { p.y = p.floor; p.vy *= -.32; p.vx *= .62; p.vz *= .62; p.wx *= .5; p.wy *= .5; p.wz *= .5; }
      const [x, y, z, w] = p.q, h = dt / 2, nx = x + h * (p.wx * w + p.wy * z - p.wz * y), ny = y + h * (p.wy * w + p.wz * x - p.wx * z), nz = z + h * (p.wz * w + p.wx * y - p.wy * x), nw = w - h * (p.wx * x + p.wy * y + p.wz * z), l = Math.hypot(nx, ny, nz, nw); p.q[0] = nx / l; p.q[1] = ny / l; p.q[2] = nz / l; p.q[3] = nw / l;
      const f = clamp((p.age - p.life) / .5); night(p, clamp(p.age / (p.life + .2)) * .95); write(p, 1 - f * f); if (f >= 1) { p.st = 2; live.splice(i, 1); }
    }
    for (const k in buf) { const B = buf[k]; if (B.dirty) { B.iP.needsUpdate = B.iQ.needsUpdate = true; B.dirty = false; } if (B.dirtyM) { B.iM.needsUpdate = B.iC.needsUpdate = true; B.dirtyM = false; } if (B.dirtyS) { B.iS.needsUpdate = true; B.dirtyS = false; } }
  }
  reset();
  return { group, things, trees, live, slide, cut, drop, step, reset, pieces: all.length };
}
