// The phone in your hands: full screen, sideways or upright, and the choices a person makes once.
// Where the browser can turn the screen we ask it to. Where it cannot (iPhone), the whole stage is turned instead.
const KEY = 'duskronin-set', el = (t, x, a = {}) => { const e = document.createElement(t); if (x) e.textContent = x; for (const k in a) e.setAttribute(k, a[k]); return e; };
export function buildScreen({ $, TOUCH, resized, picked, snd }) {
  const stage = $('stage'), root = document.documentElement; let kept = {}; try { kept = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  const opt = { wide: true, lefty: false, huge: false, fast: false, buzz: true, far: false, ...kept }; let turn = false, playing = false, W = innerWidth, H = innerHeight;
  const can = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !!(root.requestFullscreen || root.webkitRequestFullscreen), full = () => !!(document.fullscreenElement || document.webkitFullscreenElement), app = matchMedia('(display-mode: standalone),(display-mode: fullscreen)').matches || navigator.standalone === true;
  // sideways only once the game is on
  function fit() {
    const w = innerWidth, h = innerHeight, was = turn; turn = TOUCH && opt.wide && playing && h > w; W = turn ? h : w; H = turn ? w : h; stage.style.width = W + 'px'; stage.style.height = H + 'px'; stage.classList.toggle('turn', turn); stage.classList.toggle('lefty', opt.lefty); stage.classList.toggle('huge', opt.huge); if (was !== turn) scrollTo(0, 0); resized();
  }
  async function lock() { try { if (opt.wide) await screen.orientation.lock('landscape'); else screen.orientation.unlock(); } catch {} fit(); }
  async function go(on = true) { if (!can()) return false; try { if (on && !full()) await (root.requestFullscreen ? root.requestFullscreen({ navigationUI: 'hide' }) : root.webkitRequestFullscreen()); else if (!on && full()) await (document.exitFullscreen ? document.exitFullscreen() : document.webkitExitFullscreen()); } catch { return false; } if (on && playing) await lock(); return true; }
  const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch {} paint(); fit(); };
  // ---------- the sheet
  const sets = []; function row(name, note, pair, get, set, show = () => true) {
    const r = el('div', '', { class: 'set' }), t = el('span', name), g = el('span', '', { role: 'radiogroup', 'aria-label': name }); if (note) t.append(el('small', note)); const bs = pair.map((p, i) => { const b = el('button', p, { role: 'radio', type: 'button' }); b.onclick = () => set(i === 0); g.append(b); return b; }); r.append(t, g); $('sets').append(r); sets.push(() => { r.hidden = !show(); bs.forEach((b, i) => b.setAttribute('aria-checked', get() === (i === 0))); });
  }
  row('Full screen', 'Hides the browser’s bars', ['On', 'Off'], full, (v) => go(v).then(paint), can);
  row('Hold the phone', '', ['Sideways', 'Upright'], () => opt.wide, (v) => { opt.wide = v; keep(); if (full()) lock(); }, () => TOUCH);
  row('Walking thumb', '', ['Left', 'Right'], () => !opt.lefty, (v) => { opt.lefty = !v; keep(); }, () => TOUCH);
  row('Button', '', ['Normal', 'Large'], () => !opt.huge, (v) => { opt.huge = !v; keep(); }, () => TOUCH);
  row('Picture', 'Fast is for older phones', ['Sharp', 'Fast'], () => !opt.fast, (v) => { opt.fast = !v; keep(); picked?.(); }, () => TOUCH);
  row('Camera', 'Far shows more of the valley', ['Close', 'Far'], () => !opt.far, (v) => { opt.far = !v; keep(); }, () => TOUCH);
  row('Vibration', '', ['On', 'Off'], () => opt.buzz, (v) => { opt.buzz = v; keep(); }, () => TOUCH && !!navigator.vibrate);
  row('Sound', '', ['On', 'Off'], () => $('snd').getAttribute('aria-pressed') !== 'true', (v) => { if (v === ($('snd').getAttribute('aria-pressed') === 'true')) $('snd').click(); paint(); });
  function paint() { for (const f of sets) f(); $('wideB').setAttribute('aria-checked', opt.wide); $('tallB').setAttribute('aria-checked', !opt.wide); $('big').hidden = !can() || full(); $('big').style.display = $('big').hidden ? 'none' : ''; $('ios').hidden = !TOUCH || can() || app; }
  const open = (v) => { document.body.classList.toggle('sheet', v); paint(); if (v) $('close').focus({ preventScroll: true }); }; $('gear').onclick = () => open(!document.body.classList.contains('sheet')); $('close').onclick = () => open(false); $('sheet').onclick = (e) => { if (e.target === $('sheet')) open(false); };
  $('wideB').onclick = () => { opt.wide = true; keep(); }; $('tallB').onclick = () => { opt.wide = false; keep(); }; $('big').onclick = () => go(true).then(paint);
  for (const e of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(e, () => { paint(); fit(); }); addEventListener('resize', fit); addEventListener('orientationchange', () => setTimeout(fit, 250)); addEventListener('keydown', (e) => { if (e.code === 'Escape' && document.body.classList.contains('sheet')) open(false); });
  paint();
  return { opt, fit, open, get W() { return W; }, get H() { return H; }, get turn() { return turn; }, get sheet() { return document.body.classList.contains('sheet'); },
    // a point on the glass, as a point on the stage
    at: (e) => turn ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY],
    // the first tap is the one moment a browser lets us take the whole screen
    begin() { if (!TOUCH) return; const first = !playing; playing = true; if (first && can() && !full()) go(true).then((ok) => { if (!ok) fit(); }); fit(); },
    buzz(ms) { if (opt.buzz && navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); } };
}
