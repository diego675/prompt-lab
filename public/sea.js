// Nanobots de fondo: una malla de puntos luminosos en ola y un grupo de discos que puedes empujar y arrastrar.
// Ligero a propósito: sprites precalculados, sin sombras en vivo, 30 fps y degradación automática si el equipo va lento.

const TAU = Math.PI * 2;

export function createSea(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const darkMq = window.matchMedia('(prefers-color-scheme: dark)');
  if (!ctx) return { setBusy() {}, setMode() {}, refreshTheme() {}, ripple() {} };

  let mode = 'full';                       // full | soft | off
  let w = 0, h = 0, raf = 0, last = 0, phase = 0, heat = 0, busy = false, slow = 0, heavy = 0;
  let dotSprite = null, discSprites = [], dark = true;
  let discs = [], ripples = [], ptr = { x: -999, y: -999, on: false, down: false, px: 0, py: 0, t: 0 };
  let scale = 1, visible = true;

  /* ── sprites ── */
  function palette() {
    const root = document.documentElement, theme = root.dataset.theme;
    dark = theme === 'dark' || (theme !== 'light' && darkMq.matches);
    return dark
      ? { dot: [70, 255, 175], tints: [[10, 150, 100], [14, 180, 118], [18, 205, 135], [70, 225, 165], [140, 240, 200]] }
      : { dot: [10, 170, 108], tints: [[8, 120, 80], [10, 140, 92], [12, 160, 104], [40, 180, 128], [90, 205, 160]] };
  }
  function makeDot(rgb) {
    const c = document.createElement('canvas'); c.width = c.height = 32;
    const x = c.getContext('2d'), g = x.createRadialGradient(16, 16, 0, 16, 16, 16);
    g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.25, `rgba(${rgb},0.75)`); g.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = g; x.fillRect(0, 0, 32, 32); return c;
  }
  function makeDisc(tint) {
    const S = 96, c = document.createElement('canvas'); c.width = c.height = S;
    const x = c.getContext('2d'), R = 34, cx = 44, cy = 46, [r, g, b] = tint;
    // grosor (lado derecho) más oscuro
    x.fillStyle = `rgb(${r * 0.55 | 0},${g * 0.6 | 0},${b * 0.6 | 0})`;
    x.beginPath(); x.arc(cx + 9, cy + 4, R, 0, TAU); x.fill();
    // cara
    const gr = x.createLinearGradient(cx - R, cy - R, cx + R, cy + R);
    gr.addColorStop(0, `rgb(${Math.min(255, r + 40)},${Math.min(255, g + 40)},${Math.min(255, b + 40)})`);
    gr.addColorStop(1, `rgb(${r},${g},${b})`);
    x.fillStyle = gr; x.beginPath(); x.arc(cx, cy, R, 0, TAU); x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.28)'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, R - 1, Math.PI * 0.95, Math.PI * 1.6); x.stroke();
    return c;
  }
  function refreshTheme() {
    const p = palette();
    dotSprite = makeDot(p.dot.join(','));
    discSprites = p.tints.map(makeDisc);
    if (!raf) drawOnce();
  }

  /* ── disposición ── */
  function layout() {
    const dpr = 1;                              // 1×: suficiente y barato
    w = window.innerWidth; h = Math.round(Math.min(window.innerHeight * 0.92, w < 640 ? 700 : 780));
    canvas.width = w * dpr; canvas.height = h * dpr;
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    scale = Math.min(1, Math.max(0.55, w / 1000));
    const mobile = w < 640;
    const bx = mobile ? w * 0.48 : w * 0.72, by = mobile ? h * 0.6 : h * 0.46;
    const sx = 60 * scale, sy = 52 * scale, old = discs;
    discs = [];
    for (let c = 0; c < 5; c++) for (let r = 0; r < 6; r++) {
      const hx = bx + c * sx + Math.sin(r * 0.62) * 16 * scale, hy = by + r * sy + c * 7 * scale;
      const o = old[c * 6 + r];
      discs.push({ c, r, hx, hy, x: o ? o.x : hx, y: o ? o.y : hy, vx: 0, vy: 0, ph: (c * 6 + r) * 0.7 });
    }
  }

  function addRipple(x, y) {
    if (mode === 'off' || motion.matches) return;
    ripples.push({ x, y, r: 0, age: 0 });
    if (ripples.length > 4) ripples.shift();
    start();
  }

  /* ── dibujo ── */
  const COLS = () => (mode === 'soft' ? 26 : w < 640 ? 24 : 46);
  const ROWS = () => (mode === 'soft' ? 10 : 16);

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const cols = COLS(), rows = ROWS();
    const amp = (0.11 + heat * 0.06) * h, spanX = w * 1.5, horizon = h * 0.34, floor = h * 0.98;
    // malla en perspectiva: v=0 cerca (abajo), v=1 lejos (arriba)
    for (let j = 0; j < rows; j++) {
      const v = j / (rows - 1), s = 1 / (1 + 1.6 * v);
      const yb = floor - (floor - horizon) * (1 - s) / (1 - 1 / 2.6) * 0.98;
      for (let i = 0; i < cols; i++) {
        const u = i / (cols - 1) * 2 - 1;
        const hgt = Math.sin(u * 3.1 + v * 5.2 - phase) * 0.6 + Math.sin(u * 5.3 - v * 3.4 + phase * 0.7) * 0.4;
        let x = w * 0.5 + u * spanX * 0.5 * s, y = yb - hgt * amp * s * 0.9, a = 0.12 + 0.55 * s + Math.max(0, hgt) * 0.3;
        if (x < -30 || x > w + 30) continue;
        // empuje del puntero
        if (ptr.on) { const dx = x - ptr.x, dy = y - ptr.y, d2 = dx * dx + dy * dy; if (d2 < 14400) { const d = Math.sqrt(d2) || 1, q = 1 - d / 120; x += (dx / d) * q * 18; y += (dy / d) * q * 18; a += q * 0.4; } }
        for (let k = 0; k < ripples.length; k++) {
          const rp = ripples[k], dx = x - rp.x, dy = y - rp.y, d = Math.sqrt(dx * dx + dy * dy), e = d - rp.r;
          if (e > -60 && e < 60) { const q = Math.cos((e / 60) * (Math.PI / 2)) * (1 - rp.age / 1.6); x += (dx / (d || 1)) * q * 12; y += (dy / (d || 1)) * q * 12; a += q * 0.5; }
        }
        const size = (2.5 + 11 * s) * (1 + Math.max(0, hgt) * 0.5);
        ctx.globalAlpha = Math.min(1, a * (dark ? 1 : 0.9));
        ctx.drawImage(dotSprite, x - size / 2, y - size / 2, size, size);
      }
    }
    // discos
    const R = 25 * scale, S = R * 2.9;
    for (let n = 0; n < discs.length; n++) {
      const d = discs[n], spr = discSprites[d.c];
      ctx.globalAlpha = 0.9 + heat * 0.1;
      ctx.drawImage(spr, d.x - S * 0.46, d.y - S * 0.48, S, S);
    }
    ctx.globalAlpha = 1;
  }
  function drawOnce() { if (mode === 'off') { ctx.clearRect(0, 0, w, h); return; } draw(); }

  /* ── física de los discos ── */
  function step(dt) {
    const k = 0.06, damp = 0.84, bob = (3 + heat * 5) * scale;
    for (const d of discs) {
      const tx = d.hx + Math.cos(phase * 0.9 + d.ph) * bob, ty = d.hy + Math.sin(phase * 1.1 + d.ph) * bob;
      d.vx += (tx - d.x) * k; d.vy += (ty - d.y) * k;
      if (ptr.on) {
        const dx = d.x - ptr.x, dy = d.y - ptr.y, dist = Math.hypot(dx, dy), reach = 120 * scale + 30;
        if (dist < reach) {
          const q = 1 - dist / reach;
          if (ptr.down) { d.vx += (ptr.x - d.x) * 0.16 * q; d.vy += (ptr.y - d.y) * 0.16 * q; }      // arrastrar: los discos siguen al dedo
          else { d.vx += (dx / (dist || 1)) * q * 5.5; d.vy += (dy / (dist || 1)) * q * 5.5; }          // pasar el cursor: los aparta
        }
      }
      d.vx *= damp; d.vy *= damp; d.x += d.vx * dt * 30; d.y += d.vy * dt * 30;
    }
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const interval = mode === 'soft' ? 50 : 33, gapMs = now - last;
    if (gapMs < interval - 2) return;
    last = now;
    const dt = Math.min(gapMs / 1000, 0.1);
    if (mode === 'full') { if (gapMs > 58) { if (++slow > 45) setMode('soft', true); } else slow = Math.max(0, slow - 1); }
    heat += ((busy ? 1 : 0) - heat) * Math.min(1, dt * 2);
    phase += dt * (0.5 + heat * 0.7);
    if (ptr.on && !ptr.down && now - ptr.t > 1800) ptr.on = false;
    for (let i = ripples.length - 1; i >= 0; i--) { const rp = ripples[i]; rp.age += dt; rp.r += 320 * dt; if (rp.age > 1.6) ripples.splice(i, 1); }
    step(dt);
    const t0 = performance.now(); draw();
    if (mode === 'full' && performance.now() - t0 > 12 && ++heavy > 20) setMode('soft', true);
    if (document.hidden) stop();
  }

  const inView = () => visible && window.scrollY < h + 40;
  function start() { if (!raf && inView() && mode !== 'off' && !motion.matches && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }
  function stop() { cancelAnimationFrame(raf); raf = 0; }

  function setMode(m, auto = false) {
    if (m === mode) return;
    mode = m; slow = 0; heavy = 0;
    stop(); layout();
    if (mode === 'off') ctx.clearRect(0, 0, w, h); else { drawOnce(); start(); }
    document.dispatchEvent(new CustomEvent(auto ? 'pl:sea-auto' : 'pl:sea-mode', { detail: mode }));
  }

  /* ── puntero ── */
  const mark = (e, down) => { ptr.x = e.pageX; ptr.y = e.pageY; ptr.on = true; ptr.t = performance.now(); if (down != null) ptr.down = down; };
  window.addEventListener('pointerdown', (e) => { mark(e, true); addRipple(e.pageX, e.pageY); start(); }, { passive: true });
  window.addEventListener('pointermove', (e) => { if (mode === 'off') return; mark(e); if (!raf) start(); }, { passive: true });
  window.addEventListener('scroll', () => { if (inView()) { if (!raf) start(); } else if (raf) stop(); }, { passive: true });
  const release = () => { ptr.down = false; };
  window.addEventListener('pointerup', release, { passive: true });
  window.addEventListener('pointercancel', release, { passive: true });
  document.addEventListener('pointerleave', () => { ptr.on = false; ptr.down = false; });
  let rt; window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { layout(); drawOnce(); }, 150); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  motion.addEventListener?.('change', () => { if (motion.matches) { stop(); drawOnce(); } else start(); });
  darkMq.addEventListener?.('change', refreshTheme);

  layout(); refreshTheme(); drawOnce(); start();

  function setVisible(v) { visible = !!v; canvas.style.display = visible ? '' : 'none'; if (visible) { layout(); drawOnce(); start(); } else stop(); }
  return { setVisible, setBusy(v) { busy = !!v; if (v) start(); }, setMode, refreshTheme, ripple: addRipple, get mode() { return mode; } };
}
