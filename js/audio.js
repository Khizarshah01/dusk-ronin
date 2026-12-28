// All sound is made on the spot: taiko, koto, steel, bamboo, wind, one flute.
export function buildAudio() {
  let C = null, out, wet, nb, bed = null, muted = false, seq = null, last = {}, level = 0, hushed = false;
  const now = () => C.currentTime, S = [146.83, 155.56, 196, 220, 233.08, 293.66, 311.13, 392, 440, 466.16, 587.33, 622.25, 783.99, 880, 932.33];
  const env = (g, t, a, v, d) => { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
  const gain = (to = out) => { const g = C.createGain(); g.connect(to); return g; };
  const ok = (k, gap) => { const t = now(); if (t - (last[k] ?? -9) < gap) return false; last[k] = t; return true; };
  function tone(type, f0, f1, t, a, d, v, to) { const o = C.createOscillator(), g = gain(to); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + a + d); env(g, t, a, Math.min(.95, v * 2.5), d); o.connect(g); o.start(t); o.stop(t + a + d + .05); return o; }
  function noise(t, d, v, type, f0, f1, q = 1, to) { const s = C.createBufferSource(), f = C.createBiquadFilter(), g = gain(to); s.buffer = nb; s.loop = true; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, t, .004, Math.min(.95, v * 2.7), d); s.connect(f).connect(g); s.start(t, Math.random() * 1.5); s.stop(t + d + .05); }
  const api = {
    get on() { return !!C && !muted; },
    start() {
      if (C) { C.resume(); return; } const A = window.AudioContext || window.webkitAudioContext; if (!A) return; C = new A();
      const comp = C.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(C.destination); out = C.createGain(); out.gain.value = muted ? 0 : .85; out.connect(comp);
      nb = C.createBuffer(1, C.sampleRate * 2, C.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      const ir = C.createBuffer(2, C.sampleRate * 2.4, C.sampleRate); for (let c = 0; c < 2; c++) { const a = ir.getChannelData(c); let lp = 0; for (let i = 0; i < a.length; i++) { const t = i / a.length; lp += ((Math.random() * 2 - 1) - lp) * (.55 - .4 * t); a[i] = lp * Math.pow(1 - t, 2.6); } }
      const cv = C.createConvolver(); cv.buffer = ir; wet = C.createGain(); wet.gain.value = .55; wet.connect(cv).connect(out);
      // wind over the grass
      const s = C.createBufferSource(), f = C.createBiquadFilter(), g = C.createGain(), l = C.createOscillator(), lg = C.createGain(); s.buffer = nb; s.loop = true; f.type = 'bandpass'; f.frequency.value = 420; f.Q.value = .6; g.gain.value = .028; l.frequency.value = .13; lg.gain.value = 190; l.connect(lg).connect(f.frequency); s.connect(f).connect(g).connect(out); s.start(); l.start();
      bed = { pads: [73.42, 110, 146.83].map((h, i) => { const o = C.createOscillator(), a = C.createGain(); o.type = 'triangle'; o.frequency.value = h * (1 + i * .002); a.gain.value = 0; o.connect(a).connect(wet); o.start(); return a; }) };
    },
    mute(m) { muted = m; if (C) out.gain.setTargetAtTime(m ? 0 : .85, now(), .05); },
    night(v) { if (bed) bed.pads.forEach((a, i) => a.gain.setTargetAtTime(v * [.16, .1, .07][i], now(), .6)); },
    step(v) { if (!C || !ok('step', .06)) return; const t = now(); tone('sine', 92, 42, t, .003, .1, .22 * v); noise(t, .07, .07 * v, 'lowpass', 700, 200); },
    pluck(n, v0 = 1) { const t = now(), f = S[n < S.length ? n : 8 + n % 7]; for (const [m, v, d] of [[1, .15, .8], [2.003, .06, .45], [3.01, .03, .2]]) { tone('triangle', f * m * 1.012, f * m, t, .003, d, v * v0, out); tone('sine', f * m, f * m, t, .004, d, v * .8 * v0, wet); } },
    steel(t, v, k = 1) { for (const [f, d, a] of [[2150, .5, .05], [3380, .42, .04], [5210, .3, .03], [7400, .16, .02]]) { tone('sine', f * k, f * k * .998, t, .002, d, a * v, out); tone('sine', f * k * 1.004, f * k, t, .002, d * 1.3, a * v * .6, wet); } },
    // the draw and the dash: air, then a line of steel
    dash() { if (!C) return; const t = now(); noise(t, .26, .2, 'bandpass', 700, 4200, 1.3); noise(t + .03, .16, .09, 'highpass', 5200, 7600); api.steel(t + .02, .7, 1 + Math.random() * .08); tone('sine', 150, 60, t, .003, .14, .16); },
    cut(n, big) { if (!C) return; const t = now(); if (ok('cut', .03)) { noise(t, .07, .13, 'bandpass', 3400 + Math.random() * 1600, 1500, 1.4); if (big) noise(t, .16, .16, 'bandpass', 1300, 420, .8); } if (ok('tk', .05)) tone('square', 620 + n % 8 * 46, 420, t, .001, .035, .022); },
    slide(T) { if (!C) return; const t = now(); noise(t + T * .4, T * .58, .1, 'bandpass', 2200, 5200, 4); },
    // the click of the guard: the whole game hangs on this sound
    click(n) { if (!C) return; const t = now(), v = Math.min(1, .45 + n * .05); noise(t, .03, .3 * v, 'highpass', 3000, 5200); tone('square', 1900, 900, t, .001, .03, .09 * v); api.steel(t, 1.2 * v, 1.1); if (n > 2) { tone('sine', 98, 34, t + .015, .003, .7, .5 * v); tone('sine', 66, 30, t + .015, .003, .9, .3 * v, wet); noise(t + .015, .3, .13 * v, 'lowpass', 1300, 90, .7); } },
    fall(size, n) { if (!C) return; const t = now(); if (ok('cr', .045)) { noise(t + .1, .1 + size * .05, .1 + size * .025, 'bandpass', 1300 - size * 130, 360, .8); tone('triangle', 420 - size * 60, 180 - size * 20, t + .05, .002, .09, .1); } if (ok('pl', .06)) api.pluck(n, .9); },
    clash() { if (!C) return; const t = now(); api.steel(t, 1.3, .82); noise(t, .12, .15, 'highpass', 2600, 4200); tone('sine', 140, 50, t, .002, .25, .4); },
    // the world holds its breath
    hush(on) { if (C) { hushed = on; } },
    slam(v) { if (!C) return; v *= .8; const t = now(); tone('sine', 115, 27, t, .003, .62, .75 * v); tone('sine', 78, 30, t, .003, .5, .4 * v, wet); noise(t, .5, .4 * v, 'lowpass', 2400, 90, .7); noise(t, .9, .12 * v, 'lowpass', 900, 80, .7, wet); },
    // one phrase on a bamboo flute, for the end
    flute() {
      if (!C) return; let t = now() + .1; const o = C.createOscillator(), o2 = C.createOscillator(), f = C.createBiquadFilter(), g = C.createGain(), l = C.createOscillator(), lg = C.createGain(), s = C.createBufferSource(), nf = C.createBiquadFilter(), ng = C.createGain(); o.type = 'sine'; o2.type = 'triangle'; f.type = 'lowpass'; f.frequency.value = 1900; s.buffer = nb; s.loop = true; nf.type = 'bandpass'; nf.Q.value = 5; ng.gain.value = .5; l.frequency.value = 4.6; lg.gain.value = 0; l.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency); const t2 = C.createGain(); t2.gain.value = .35; o.connect(f); o2.connect(t2).connect(f); s.connect(nf).connect(ng).connect(f); f.connect(g); g.connect(out); g.connect(wet); g.gain.setValueAtTime(.0001, t);
      const q = [[587.33, .9, .16], [622.25, .35, .13], [587.33, .5, .14], [440, 1.3, .17], [466.16, .3, .12], [440, .4, .13], [392, .5, .13], [293.66, 2.6, .17]]; o.start(t); o2.start(t); s.start(t); l.start(t); for (const [h, d, v] of q) { for (const p of [o.frequency, o2.frequency, nf.frequency]) { p.setValueAtTime(h * .955, t); p.exponentialRampToValueAtTime(h, t + .09); } g.gain.setTargetAtTime(v, t, .05); g.gain.setTargetAtTime(v * .55, t + d * .6, .16); lg.gain.setValueAtTime(0, t); lg.gain.linearRampToValueAtTime(h * .011, t + d); t += d; } g.gain.setTargetAtTime(.0001, t - .5, .3); for (const x of [o, o2, s, l]) x.stop(t + 1.2);
    },
    // a drum line that thickens as the night grows
    drums(on) { if (!C) { seq = null; return; } seq = on ? { t: now() + .1, i: 0 } : null; },
    tick(lv) { level = lv; if (!seq || !C) return; const st = 60 / 116 / 4; if (hushed) { seq.t = Math.max(seq.t, now() + .05); return; } if (now() - seq.t > .5) seq.t = now() + .02; while (seq.t < now() + .12) { const i = seq.i % 32, t = seq.t; if ([0, 6, 10, 16, 22, 24, 30].includes(i)) { tone('sine', 104, 44, t, .003, .24, i % 16 ? .12 : .17); noise(t, .05, .025, 'lowpass', 1200, 300); } if (lv > .12 && i % 4 === 2) noise(t, .035, .05, 'highpass', 5200, 4200); if (lv > .2 && [3, 11, 14, 19, 27, 29].includes(i)) { tone('triangle', 390, 250, t, .002, .06, .05); noise(t, .02, .03, 'bandpass', 2200, 1600, 3); } if (i % 8 === 0) { const f = [73.42, 73.42, 77.78, 58.27][(seq.i >> 5) % 4] * (i === 24 ? 1.5 : 1); tone('sawtooth', f, f, t, .012, .3, (.016 + lv * .014)); } seq.i++; seq.t += st; } },
  };
  return api;
}
