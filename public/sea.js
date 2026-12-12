// Mar de nanobots: una malla de puntos que ondula suave al fondo y forma olas donde tocas.
// Ligero a propósito: 30 fps, sin enlaces entre puntos, sin sombras, y se degrada solo si el equipo va lento.

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function hexToRgb(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec((hex || '').trim());
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function createSea(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  if (!ctx) return { setBusy() {}, setMode() {}, refreshTheme() {}, ripple() {} };

  let mode = 'full';                 // full | soft | off
  let w = 0, h = 0, gap = 26, cols = 0, rows = 0, ox = 0, oy = 0;
  let raf = 0, last = 0, phase = 0, heat = 0, busy = false;
  let ripples = [], lastPt = null, slowFrames = 0, calmFrames = 0;
  let col = { base: '', crest: '', act: [35, 64, 245] };

  function refreshTheme() {
    const root = document.documentElement;
    const theme = root.dataset.theme;
    const dark = theme === 'dark' || (theme !== 'light' && darkMq.matches);
    const rgb = hexToRgb(getComputedStyle(root).getPropertyValue('--accent')) || [35, 64, 245];
    const [r, g, b] = rgb;
    col = { base: `rgba(${r},${g},${b},${dark ? 0.2 : 0.2})`, crest: `rgba(${r},${g},${b},${dark ? 0.5 : 0.46})`, act: rgb };
    if (!raf) drawOnce();
  }

  function layout() {
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = w; canvas.height = h;      // 1 px lógico por píxel: suficiente para puntos de 2 px y mucho más barato
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    gap = (w < 640 ? 30 : 26) + (mode === 'soft' ? 8 : 0);
    cols = Math.ceil(w / gap) + 2; rows = Math.ceil(h / gap) + 2;
    ox = -gap / 2; oy = -gap / 2;
  }

  function addRipple(x, y) {
    if (mode === 'off' || motion.matches) return;
    ripples.push({ x, y, r: 0, age: 0 });
    if (ripples.length > 5) ripples.shift();
    start();
  }

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const amp = (mode === 'soft' ? 2.4 : 3.6) * (1 + heat * 0.9);
    const crestAt = 0.55 - heat * 0.22;
    const crest = [], act = [];
    ctx.fillStyle = col.base;
    for (let j = 0; j < rows; j++) {
      const by = oy + j * gap;
      for (let i = 0; i < cols; i++) {
        const bx = ox + i * gap + (j & 1 ? gap / 2 : 0);
        const hgt = Math.sin(bx * 0.012 + by * 0.007 + phase) * 0.6 + Math.sin(by * 0.016 - bx * 0.005 - phase * 0.8) * 0.4;
        let x = bx + Math.cos(phase + by * 0.011) * 1.2, y = by + hgt * amp, a = 0;
        for (let k = 0; k < ripples.length; k++) {
          const rp = ripples[k], dx = bx - rp.x, dy = by - rp.y;
          if (dx > 260 + rp.r || dx < -260 - rp.r) continue;
          const d = Math.sqrt(dx * dx + dy * dy), edge = d - rp.r;
          if (edge > -64 && edge < 64) {
            const life = 1 - rp.age / 1.7, q = Math.cos((edge / 64) * (Math.PI / 2)) * life;
            if (q > a) a = q;
            const push = q * 13 / (d || 1);
            x += dx * push; y += dy * push;
          }
        }
        if (a > 0.1) act.push(x, y, a);
        else if (hgt > crestAt) crest.push(x, y);
        else ctx.fillRect(x - 0.8, y - 0.8, 1.6, 1.6);
      }
    }
    ctx.fillStyle = col.crest;
    for (let n = 0; n < crest.length; n += 2) ctx.fillRect(crest[n] - 1.2, crest[n + 1] - 1.2, 2.4, 2.4);
    const [r, g, b] = col.act;
    for (let n = 0; n < act.length; n += 3) {
      const a = act[n + 2], s = 2 + a * 2.6;
      ctx.fillStyle = `rgba(${r},${g},${b},${0.35 + a * 0.6})`;
      ctx.fillRect(act[n] - s / 2, act[n + 1] - s / 2, s, s);
    }
  }

  function drawOnce() { if (mode === 'off') { ctx.clearRect(0, 0, w, h); return; } draw(); }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const interval = mode === 'soft' ? 66 : 33;
    const gapMs = now - last;
    if (gapMs < interval - 2) return;
    last = now;
    const dt = Math.min(gapMs / 1000, 0.1);

    // Guardia de rendimiento: si el navegador entrega menos de ~18 fps de forma sostenida, bajamos a modo suave.
    if (mode === 'full') {
      if (gapMs > 58) { if (++slowFrames > 45) { setMode('soft', true); } } else slowFrames = Math.max(0, slowFrames - 1);
    }

    heat += ((busy ? 1 : 0) - heat) * Math.min(1, dt * 2);
    phase += dt * (0.55 + heat * 0.7);
    for (let i = ripples.length - 1; i >= 0; i--) {
      const rp = ripples[i]; rp.age += dt; rp.r += 330 * dt;
      if (rp.age > 1.7) ripples.splice(i, 1);
    }
    const t0 = performance.now();
    draw();
    // si dibujar tarda demasiado, también degradamos
    if (mode === 'full' && performance.now() - t0 > 10 && ++calmFrames > 20) setMode('soft', true);
    if (document.hidden) stop();
  }

  function start() { if (!raf && mode !== 'off' && !motion.matches && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  function setMode(m, auto = false) {
    if (m === mode) return;
    mode = m; slowFrames = 0; calmFrames = 0;
    stop(); layout();
    if (mode === 'off') ctx.clearRect(0, 0, w, h); else { drawOnce(); start(); }
    if (auto) document.dispatchEvent(new CustomEvent('pl:sea-auto'));
    else document.dispatchEvent(new CustomEvent('pl:sea-mode', { detail: mode }));
  }

  window.addEventListener('pointerdown', (e) => { lastPt = { x: e.clientX, y: e.clientY }; addRipple(e.clientX, e.clientY); }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (!lastPt || !(e.buttons || e.pressure > 0)) return;
    if (Math.hypot(e.clientX - lastPt.x, e.clientY - lastPt.y) > 48) { lastPt = { x: e.clientX, y: e.clientY }; addRipple(e.clientX, e.clientY); }
  }, { passive: true });
  window.addEventListener('pointerup', () => { lastPt = null; }, { passive: true });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { layout(); drawOnce(); }, 150); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  motion.addEventListener?.('change', () => { if (motion.matches) { stop(); drawOnce(); } else start(); });
  darkMq.addEventListener?.('change', refreshTheme);

  layout(); refreshTheme(); drawOnce(); start();

  return {
    setBusy(v) { busy = !!v; if (v) start(); },
    setMode, refreshTheme, ripple: addRipple,
    get mode() { return mode; },
  };
}
