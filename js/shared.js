import * as THREE from 'three';
export const WORLD = { w: 88, h: 66 };           // metres, x east, z toward the camera
// phones get their own way of drawing: the same picture, with the work moved from every pixel to every corner,
// and the scenery's shadows painted once over the whole valley instead of again for every frame
export const LITE = /[?&]lite\b/.test(location.search) || matchMedia('(pointer: coarse)').matches && !/[?&]full\b/.test(location.search);
export const U = {
  uTime: { value: 0 }, uDay: { value: 0 }, uWorld: { value: new THREE.Vector2(WORLD.w, WORLD.h) },
  uNoise: { value: null }, uGround: { value: null }, uZone: { value: null }, uStain: { value: null }, uShadow: { value: null },
  uRes: { value: new THREE.Vector2(1, 1) }, uSun: { value: new THREE.Vector2(.9, .34) }, uLit: { value: new THREE.Vector3(1, 1, 1) }, uShade: { value: new THREE.Vector3(.6, .6, .8) },
  uWolf: { value: new THREE.Vector4(0, 0, 1, 0) }, uRing: { value: new THREE.Vector4(0, 0, 0, 0) }, uPx: { value: 0 }, uSumi: { value: 0 }, uScr: { value: new THREE.Vector4(0, 0, 1, 0) },
};
// colours are authored and mixed in display space, like paint on a palette
const FULL = /* glsl */`
precision highp float;
uniform sampler2D uNoise, uGround, uZone, uStain, uShadow;
uniform float uTime, uDay, uPx, uSumi; uniform vec2 uWorld, uRes, uSun; uniform vec3 uLit, uShade; uniform vec4 uWolf, uRing, uScr;
// the held breath after a cut: the whole world drops to ink, paper and one red
vec3 grade(vec3 c) { if (uSumi < .004) return c; float l = dot(c, vec3(.3, .59, .11)), red = smoothstep(.57, .43, max(c.g, c.b * .9) / max(c.r, .01)) * smoothstep(.3, .46, c.r); vec3 k = mix(vec3(.065, .055, .085), vec3(.965, .94, .88), smoothstep(.2, .6, l)); return mix(c, mix(k, vec3(.84, .12, .08), red), uSumi); }
vec2 wuv(vec2 p) { return p / uWorld + .5; }
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float cloud(vec2 p) { return smoothstep(.56, .66, texture2D(uNoise, p * .0052 + vec2(uTime * .0032, uTime * .0011)).r) * .8 * (1. - uDay * .6); }
// day -> amber -> rose -> indigo, so every edge of the dark is a small sunset
vec3 nightTint(vec3 c) { float l = dot(c, vec3(.3, .59, .11)); return vec3(.05, .043, .115) + vec3(.13, .15, .3) * l * l + vec3(.06, .05, .13) * l; }
vec3 dusk(vec3 day, vec3 nite, float s) {
  vec3 c = mix(day, day * vec3(1.16, .78, .52) + vec3(.09, .03, .0), smoothstep(.16, .34, s));
  c = mix(c, vec3(.98, .46, .34) * (.55 + .6 * dot(day, vec3(.33))), smoothstep(.32, .43, s) * .85);
  c = mix(c, vec3(.52, .2, .47), smoothstep(.42, .5, s));
  return mix(c, nite, smoothstep(.49, .6, s));
}
vec3 stars(vec2 p, float k) {
  vec3 o = vec3(0.);
  for (int i = 0; i < 2; i++) { float f = i == 0 ? 1.15 : 2.7; vec2 q = p * f + float(i) * 17.3, c = floor(q), d = fract(q) - .5; float h = h21(c); vec2 off = (vec2(h21(c + 3.1), h21(c + 7.7)) - .5) * .7; float r = length(d - off) / f;
    float on = step(i == 0 ? .52 : .62, h), tw = .62 + .38 * sin(uTime * (1.4 + h * 3.) + h * 40.), sz = (i == 0 ? .05 + .05 * h21(c + 1.7) : .028);
    o += on * tw * (smoothstep(sz, sz * .35, r) + (i == 0 ? .34 * exp(-r * 9.) : 0.)) * mix(vec3(1., .93, .8), vec3(.76, .86, 1.), h21(c + 9.)); }
  return o * k;
}
vec3 nightSky(vec2 p) {
  float a = texture2D(uNoise, p * .011).r, b = texture2D(uNoise, p * .027 + .4).g, m = smoothstep(.42, .72, a * .7 + b * .35);
  vec3 c = mix(vec3(.052, .042, .13), vec3(.115, .085, .27), smoothstep(.3, .6, b)); c = mix(c, vec3(.25, .15, .43), m * .75); c = mix(c, vec3(.17, .29, .5), smoothstep(.6, .75, b) * .5);
  return c;
}
`;
// ---------- the phone's version of the same words
const THIN = LITE ? FULL
  .replace(/vec3 stars\([\s\S]*?return o \* k;\n}/, `vec3 stars(vec2 p, float k) { vec2 q = p * 1.15, c = floor(q); float h = h21(c); if (h < .5) return vec3(0.); vec2 off = (vec2(fract(h * 37.3), fract(h * 91.7)) - .5) * .7; float r = length(fract(q) - .5 - off); return smoothstep(.1, .03, r) * (.62 + .38 * sin(uTime * (1.4 + h * 3.) + h * 40.)) * mix(vec3(1., .93, .8), vec3(.76, .86, 1.), fract(h * 53.)) * k; }`)
  .replace(/vec3 nightSky\([\s\S]*?return c;\n}/, `vec3 nightSky(vec2 p) { vec4 a = texture2D(uNoise, p * .016); float m = smoothstep(.42, .72, a.r * .7 + a.g * .35); return mix(mix(vec3(.052, .042, .13), vec3(.115, .085, .27), smoothstep(.3, .6, a.g)), vec3(.25, .15, .43), m * .75); }`)
  .replace('vec3 dusk(vec3 day, vec3 nite, float s) {', 'vec3 dusk(vec3 day, vec3 nite, float s) { if (s < .16) return day;') + `
float sunAt(vec2 p) { vec2 q = p / (uWorld * 1.15), e = step(abs(q), vec2(.497)); return texture2D(uShadow, q + .5).r * e.x * e.y; }
float peekV(vec4 c, float bz) { vec2 p = (c.xy / c.w * .5 + .5) * uRes; return bz < uWolf.y + .3 ? 1. : mix(1., smoothstep(uScr.z * .55, uScr.z, distance(p, uScr.xy)) * .95 + .05, uScr.w); }
` : '';
export const COMMON = LITE ? THIN : FULL;
export const PEEK = `float peek(float bz) { return bz < uWolf.y + .3 ? 1. : mix(1., smoothstep(uScr.z * .55, uScr.z, distance(gl_FragCoord.xy, uScr.xy)) * .95 + .05, uScr.w); }
`;
export function mat(vs, fs, extra = {}, opt = {}) {
  return new THREE.ShaderMaterial({ uniforms: { ...U, ...extra }, vertexShader: COMMON + vs, fragmentShader: COMMON + PEEK + fs.replace('void main()', 'void paint()') + '\nvoid main() { paint(); gl_FragColor.rgb = grade(gl_FragColor.rgb); }', ...opt });
}
// every caster is drawn a second time, squashed onto the ground along the sun, into a mask the ground reads back
export const SHADOW_LAYER = 1;
// On a phone what stands still keeps that mask for the whole valley, and what moves is laid on the ground as one flat tint: the stencil keeps it from darkening twice.
export function caster(geo, vs, extra = {}, { still, ...opt } = {}, fs = 'void main() { gl_FragColor = vec4(1.); }') {
  if (LITE && !still) {
    const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...U, ...extra }, vertexShader: COMMON + '#define SHADOW\n' + vs.replace('void main()', 'void place()') + '\nvoid main() { place(); gl_Position.z -= .0004 * gl_Position.w; }', fragmentShader: COMMON + '#define SHADOW\n' + fs.replace('void main()', 'void paint()') + '\nvoid main() { paint(); gl_FragColor = vec4(.06, .04, .17, .48); }', side: 2, transparent: true, depthWrite: false, stencilWrite: true, stencilRef: 1, stencilFunc: THREE.NotEqualStencilFunc, stencilZPass: THREE.ReplaceStencilOp }));
    m.renderOrder = 3; m.frustumCulled = false; return m;
  }
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { ...U, ...extra }, vertexShader: COMMON + '#define SHADOW\n' + vs, fragmentShader: COMMON + '#define SHADOW\n' + fs, side: 2, depthTest: false, depthWrite: false, ...opt }));
  m.layers.set(SHADOW_LAYER); m.frustumCulled = false; return m;
}
