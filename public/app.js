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

$('dlg').addEventListener('click', (e) => { if (e.target === $('dlg')) $('dlg').close(); });
