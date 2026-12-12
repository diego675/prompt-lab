// Prompt Lab: enrutador de pestañas, tema, mar de nanobots y estado del servidor.
import { $, el, icon, on, emit, go, toast, lsGet, lsSet } from './util.js';
import { createSea } from './sea.js';
import { initLab } from './lab.js';
import { initTemplates } from './templates.js';
import { initTools } from './tools.js';
import { initLibrary } from './library.js';
import { setServer, loadRemote, renderLibrary } from './library.js';
import { initApi } from './api.js';
import { initStatus } from './status.js';
import { logError } from './util.js';
import { initPalette } from './palette.js';
import { initSettings, applyTheme, getSea } from './settings.js';

const TABS = [
  { id: 'home', label: 'Inicio', icon: 'pulse', top: true },
  { id: 'lab', label: 'Laboratorio', icon: 'flask', top: true },
  { id: 'templates', label: 'Plantillas', icon: 'template', top: true },
  { id: 'tools', label: 'Herramientas', icon: 'tools', top: true },
  { id: 'library', label: 'Biblioteca', icon: 'library', top: true },
  { id: 'api', label: 'API', icon: 'api', top: true },
  { id: 'settings', label: 'Ajustes', icon: 'settings' },
  { id: 'status', label: 'Estado', icon: 'pulse' },
];

applyTheme();
intro();
reveal();
spotlight();
const sea = createSea($('sea'));
sea.setMode(getSea());
sea.refreshTheme();
on('busy', (v) => sea.setBusy(v));
on('theme', () => sea.refreshTheme());
on('sea-auto', () => { lsSet('pl_sea', 'soft'); toast('Activé el mar suave para que la página vaya fluida.', 3500); });

function buildNav() {
  const mk = (host, cls, withIcon) => {
    for (const t of TABS) {
      if (!t.top && !withIcon) continue;
      const a = el('a', cls); a.href = '#/' + t.id; a.dataset.tab = t.id;
      if (withIcon) a.append(icon(t.icon));
      a.append(el('span', '', t.label));
      host.append(a);
    }
  };
  mk($('tabs'), 'tab', false); mk($('menu-links'), 'mlink', true);
  const g = el('a', 'tab gear'); g.href = '#/settings'; g.dataset.tab = 'settings'; g.title = 'Ajustes'; g.setAttribute('aria-label', 'Ajustes'); g.append(icon('settings')); $('tabs').append(g);
  const mb = $('menu-btn');
  mb.addEventListener('click', () => setMenu(mb.getAttribute('aria-expanded') !== 'true'));
}
function setMenu(open) {
  $('menu-btn').setAttribute('aria-expanded', String(open));
  $('menu').hidden = !open;
  document.body.classList.toggle('menu-open', open);
}

function route() {
  let id = (location.hash.match(/^#\/(\w+)/) || [])[1];
  if (!TABS.some((t) => t.id === id)) id = 'home';
  setMenu(false);
  for (const t of TABS) $('view-' + t.id).hidden = t.id !== id;
  document.querySelectorAll('[data-tab]').forEach((a) => (a.dataset.tab === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = (TABS.find((t) => t.id === id).label) + ' · Prompt Lab';
  window.scrollTo(0, 0);
  sea.setVisible(id === 'home');
  if (id === 'library') renderLibrary();
  emit('route', id);
}

async function health() {
  const s = $('status'), tx = $('status-text'), ex = $('status-extra');
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    const d = await r.json();
    s.className = 'status ' + (r.ok && d.providers ? 'ok' : 'down');
    tx.textContent = r.ok && d.providers ? 'En línea' : 'Sin modelo';
    ex.textContent = d.providers ? `${d.agents?.length || 0} agentes` : '';
    setServer(!!d.archive);
    if (d.archive) loadRemote();
  } catch { s.className = 'status down'; tx.textContent = 'Sin conexión'; ex.textContent = ''; }
}

buildNav();
initLab();
initTemplates($('view-templates'));
initTools($('view-tools'));
initLibrary($('view-library'));
initApi($('view-api'));
initSettings($('view-settings'), sea);
initStatus($('view-status'));
initPalette(sea);
window.addEventListener('error', (e) => logError('página', e.message || 'Error de la página'));
window.addEventListener('unhandledrejection', (e) => { if (!(e.reason && (e.reason.stopped || e.reason.friendlyDone))) logError('página', (e.reason && e.reason.message) || 'Promesa rechazada'); });
window.addEventListener('hashchange', route);
route();
health();

$('dlg').addEventListener('click', (e) => { if (e.target === $('dlg')) $('dlg').close(); });

/* ── intro animada (una vez por sesión) ── */
function intro() {
  const box = $('intro');
  let seen = false;
  try { seen = sessionStorage.getItem('pl_intro') === '1'; } catch {}
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const done = () => { document.documentElement.classList.add('go'); try { sessionStorage.setItem('pl_intro', '1'); } catch {} box.classList.add('out'); setTimeout(() => box.remove(), 600); };
  if (seen || reduce) { box.remove(); document.documentElement.classList.add('go'); return; }
  $('intro-skip').addEventListener('click', done);
  setTimeout(done, 1900);
}

/* ── aparición al hacer scroll ── */
function reveal() {
  const items = document.querySelectorAll('.reveal');
  if (!('IntersectionObserver' in window)) { items.forEach((n) => n.classList.add('in')); return; }
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.15 });
  items.forEach((n, i) => { n.style.transitionDelay = (i % 5) * 70 + 'ms'; io.observe(n); });
}

/* ── foco de luz que sigue al puntero en tarjetas ── */
function spotlight() {
  document.addEventListener('pointermove', (e) => {
    const c = e.target.closest?.('.steps li, .tpl, .console, .panel, .set-group, .api-item');
    if (!c) return;
    const r = c.getBoundingClientRect();
    c.style.setProperty('--mx', e.clientX - r.left + 'px');
    c.style.setProperty('--my', e.clientY - r.top + 'px');
  }, { passive: true });
}
