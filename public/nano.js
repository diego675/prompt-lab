// Nanobots: un enjambre que duerme tenue, se activa donde tocas y se acelera mientras los agentes trabajan.

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function createNano(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
  if (!ctx) return { setBusy() {}, pulse() {} };

  let w = 0, h = 0, dpr = 1, bots = [], raf = 0, last = 0;
  let busy = false, heat = 0;                  // heat: 0 dormido .. 1 activado
  let hold = 0;                                // segundos que sigue activo tras un toque
  let target = { x: 0, y: 0, on: false };
  const rings = [];
  let reduced = motionQuery.matches;

  const palette = () =>
    darkQuery.matches
      ? { body: [150, 175, 255], core: [235, 240, 255], mode: 'lighter', idle: 0.3, live: 1 }
      : { body: [35, 64, 245], core: [16, 24, 40], mode: 'source-over', idle: 0.3, live: 0.9 };

  function seed() {
    const count = clamp(Math.round((w * h) / 9500), 46, 150);
    bots = Array.from({ length: count }, () => ({
      x: Math.random() * w, y: Math.random() * h,
      vx: (Math.random() - 0.5) * 18, vy: (Math.random() - 0.5) * 18,
      ph: Math.random() * TAU, sz: 0.8 + Math.random() * 1.1,
    }));
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    w = window.innerWidth; h = window.innerHeight;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
    canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
    if (reduced) frame(0, true);
  }

  function activate(x, y) {
    target = { x, y, on: true };
    hold = 4.2;
    if (reduced) return;
    rings.push({ x, y, t: 0 });
    for (const b of bots) {                    // onda de choque: los bots salen despedidos y luego vuelven
      const dx = b.x - x, dy = b.y - y, d = Math.hypot(dx, dy) || 1;
      if (d < 260) { const f = (1 - d / 260) * 240; b.vx += (dx / d) * f; b.vy += (dy / d) * f; }
    }
    start();
  }

  function step(dt, now) {
    const want = busy ? 0.62 : hold > 0 ? 1 : 0;
    heat += (want - heat) * Math.min(1, dt * (want > heat ? 5 : 1.4));
    if (hold > 0) hold -= dt; else target.on = false;

    for (const b of bots) {
      // deriva orgánica
      const a = Math.sin(now * 0.00031 + b.ph) * 2.2 + Math.cos(now * 0.00023 + b.ph * 1.7) * 1.6;
      b.vx += Math.cos(a) * 14 * dt; b.vy += Math.sin(a) * 14 * dt;

      if (target.on) {                         // atracción al punto tocado, en órbita
        const dx = target.x - b.x, dy = target.y - b.y, d = Math.hypot(dx, dy) || 1;
        const pull = clamp(d / 160, 0.25, 1.6) * 210 * heat;
        b.vx += (dx / d) * pull * dt + (-dy / d) * 90 * heat * dt;
        b.vy += (dy / d) * pull * dt + (dx / d) * 90 * heat * dt;
      } else if (busy) {                       // vórtice lento alrededor del centro mientras trabajan los agentes
        const dx = w / 2 - b.x, dy = h * 0.42 - b.y, d = Math.hypot(dx, dy) || 1;
        b.vx += ((-dy / d) * 70 + (dx / d) * 12) * dt;
        b.vy += ((dx / d) * 70 + (dy / d) * 12) * dt;
      }

      const damp = Math.pow(0.35, dt);
      b.vx *= damp; b.vy *= damp;
      const max = 110 + heat * 150, sp = Math.hypot(b.vx, b.vy);
      if (sp > max) { b.vx *= max / sp; b.vy *= max / sp; }
      b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < -20) b.x = w + 20; else if (b.x > w + 20) b.x = -20;
      if (b.y < -20) b.y = h + 20; else if (b.y > h + 20) b.y = -20;
    }
    for (let i = rings.length - 1; i >= 0; i--) { rings[i].t += dt; if (rings[i].t > 0.9) rings.splice(i, 1); }
  }

  function draw() {
    const P = palette();
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = P.mode;
    const [r, g, bl] = P.body, [cr, cg, cb] = P.core;
    const alpha = P.idle + (P.live - P.idle) * heat;

    for (const ring of rings) {                // anillo del toque
      const k = ring.t / 0.9;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, 10 + k * 190, 0, TAU);
      ctx.strokeStyle = `rgba(${r},${g},${bl},${(1 - k) * 0.55})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    if (heat > 0.25) {                         // enlaces entre bots cercanos cuando están activos
      const reach = 78;
      ctx.lineWidth = 0.7;
      for (let i = 0; i < bots.length; i++) {
        const a = bots[i];
        for (let j = i + 1; j < bots.length; j++) {
          const b = bots[j], dx = a.x - b.x, dy = a.y - b.y;
          if (Math.abs(dx) > reach || Math.abs(dy) > reach) continue;
          const d = Math.hypot(dx, dy);
          if (d < reach) {
            ctx.strokeStyle = `rgba(${r},${g},${bl},${(1 - d / reach) * 0.32 * heat})`;
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          }
        }
      }
    }

    for (const b of bots) {
      const sp = Math.hypot(b.vx, b.vy) || 1, ux = b.vx / sp, uy = b.vy / sp;
      const len = 3 + Math.min(sp / 14, 7) + heat * 3;
      ctx.strokeStyle = `rgba(${r},${g},${bl},${alpha * 0.85})`;
      ctx.lineWidth = b.sz;
      ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(b.x - ux * len, b.y - uy * len); ctx.lineTo(b.x, b.y); ctx.stroke();
      ctx.fillStyle = `rgba(${cr},${cg},${cb},${alpha})`;
      ctx.beginPath(); ctx.arc(b.x, b.y, b.sz * (0.9 + heat * 0.5), 0, TAU); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  let skip = 0;
  function frame(now, once) {
    const settled = heat < 0.01 && !busy && rings.length === 0 && hold <= 0;
    if (!once && settled && (skip ^= 1)) {     // en reposo dibujamos un fotograma de cada dos
      raf = requestAnimationFrame(frame);
      return;
    }
    const dt = clamp((now - last) / 1000 || 0.016, 0.001, 0.05);
    last = now;
    step(dt, now);
    draw();
    if (once || document.hidden) { raf = 0; return; }
    raf = requestAnimationFrame(frame);
  }

  function start() { if (!raf && !reduced && !document.hidden) { last = performance.now(); raf = requestAnimationFrame(frame); } }

  window.addEventListener('pointerdown', (e) => activate(e.clientX, e.clientY), { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (target.on && hold > 0.2 && (e.pressure > 0 || e.buttons)) { target.x = e.clientX; target.y = e.clientY; hold = Math.max(hold, 1.6); }
  }, { passive: true });
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else start(); });
  motionQuery.addEventListener?.('change', (e) => { reduced = e.matches; if (reduced) { cancelAnimationFrame(raf); raf = 0; frame(0, true); } else start(); });

  resize();
  start();

  return {
    setBusy(v) { busy = !!v; if (v) start(); },
    pulse: activate,
    get stats() { return { bots: bots.length, heat, busy }; },
  };
}
