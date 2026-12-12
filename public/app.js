// Prompt Lab: enrutador de pestañas, tema, mar de nanobots y estado del servidor.
import { $, el, icon, on, emit, go, toast, lsGet, lsSet } from './util.js';
import { createSea } from './sea.js';
import { initLab } from './lab.js';
import { initTemplates } from './templates.js';
import { initTools } from './tools.js';
import { initLibrary } from './library.js';
import { setServer, loadRemote, renderLibrary } from './library.js';
import { initApi } from './api.js';
import { initSettings, applyTheme, getSea } from './settings.js';

const TABS = [
  { id: 'lab', label: 'Laboratorio', icon: 'flask' },
  { id: 'templates', label: 'Plantillas', icon: 'template' },
  { id: 'tools', label: 'Herramientas', icon: 'tools' },
  { id: 'library', label: 'Biblioteca', icon: 'library' },
  { id: 'api', label: 'API', icon: 'api' },
  { id: 'settings', label: 'Ajustes', icon: 'settings' },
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
  const mk = (host, cls) => {
    for (const t of TABS) {
      const a = el('a', cls); a.href = '#/' + t.id; a.dataset.tab = t.id;
      a.append(icon(t.icon), el('span', '', t.label));
      host.append(a);
    }
  };
  mk($('tabs'), 'tab'); mk($('bottom'), 'btab');
}

function route() {
  let id = (location.hash.match(/^#\/(\w+)/) || [])[1];
  if (!TABS.some((t) => t.id === id)) id = 'lab';
  for (const t of TABS) $('view-' + t.id).hidden = t.id !== id;
  document.querySelectorAll('[data-tab]').forEach((a) => (a.dataset.tab === id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  document.title = (TABS.find((t) => t.id === id).label) + ' · Prompt Lab';
  window.scrollTo(0, 0);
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
window.addEventListener('hashchange', route);
route();
health();

document.getElementById('cta-start').addEventListener('click', (e) => { e.preventDefault(); $('idea').scrollIntoView({ behavior: 'smooth', block: 'center' }); setTimeout(() => $('idea').focus({ preventScroll: true }), 400); });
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
