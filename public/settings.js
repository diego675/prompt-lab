// Ajustes: tema, mar de nanobots, valores por defecto, uso y copias de seguridad.
import { el, icon, btn, lsGet, lsSet, parse, emit, on, toast, copyText, owner, usageNow, fmt } from './util.js';
import { exportBackup, importBackup, clearLocalLibrary } from './library.js';

const KT = 'pl_theme', KS = 'pl_sea', KP = 'pl_settings';
export const getTheme = () => lsGet(KT) || 'light';
export function applyTheme(t = getTheme()) {
  const r = document.documentElement;
  r.dataset.theme = t === 'light' || t === 'dark' ? t : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const m = document.querySelector('meta[name="theme-color"]');
  if (m) m.content = getComputedStyle(r).getPropertyValue('--bg').trim() || '#eef1f6';
  emit('theme');
}
export const getSea = () => lsGet(KS) || 'full';

function group(title, desc) {
  const s = el('section', 'set-group');
  s.append(el('h2', '', title));
  if (desc) s.append(el('p', 'muted', desc));
  return s;
}
function segmented(name, opts, value, onPick) {
  const w = el('div', 'toggle'); w.setAttribute('role', 'group'); w.setAttribute('aria-label', name);
  for (const [v, l] of opts) {
    const b = el('button', '', l); b.type = 'button'; b.setAttribute('aria-pressed', String(v === value));
    b.addEventListener('click', () => { onPick(v); [...w.children].forEach((c) => c.setAttribute('aria-pressed', String(c === b))); });
    w.append(b);
  }
  return w;
}
function select(label, opts, value, onPick) {
  const w = el('div', 'select'); const l = el('label', '', label); const s = el('select');
  l.htmlFor = s.id = 'set-' + label.replace(/\W+/g, '');
  for (const [v, t] of opts) { const o = el('option', '', t); o.value = v; s.append(o); }
  s.value = value; s.addEventListener('change', () => onPick(s.value));
  w.append(l, s); return w;
}

export function initSettings(root, sea) {
  const head = el('header', 'view-head');
  const t = el('div'); t.append(el('h1', 'vh', 'Ajustes'), el('p', 'muted', 'Todo se guarda en este navegador. No hay cuentas ni contraseñas.'));
  head.append(t); root.append(head);

  const ap = group('Apariencia');
  ap.append(
    segmented('Tema', [['auto', 'Automático'], ['light', 'Claro'], ['dark', 'Oscuro']], getTheme(), (v) => { lsSet(KT, v); applyTheme(v); sea.refreshTheme(); }),
  );
  const seaRow = el('div', 'set-row');
  seaRow.append(el('p', 'muted', 'Mar de nanobots del fondo. Toca o arrastra para crear olas. «Suave» gasta menos batería.'));
  const seaSeg = segmented('Mar de nanobots', [['full', 'Completo'], ['soft', 'Suave'], ['off', 'Apagado']], getSea(), (v) => { lsSet(KS, v); sea.setMode(v); });
  seaSeg.id = 'sea-seg';
  seaRow.append(seaSeg); ap.append(seaRow);
  on('sea-auto', () => { seaSeg.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(i === 1))); });
  root.append(ap);

  const df = group('Valores por defecto', 'Se aplican cada vez que abres el laboratorio.');
  const cur = parse(lsGet(KP), { depth: 'bible', target: 'any', lang: 'es' });
  const save = (k, v) => { const c = parse(lsGet(KP), { depth: 'bible', target: 'any', lang: 'es' }); c[k] = v; lsSet(KP, JSON.stringify(c)); emit('applysettings'); };
  const grid = el('div', 'params two');
  grid.append(
    select('Profundidad', [['standard', 'Estándar'], ['bible', 'Biblia'], ['extreme', 'Biblia extrema']], cur.depth, (v) => save('depth', v)),
    select('Modelo destino', [['any', 'Cualquiera'], ['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['gemini', 'Gemini'], ['open', 'Código abierto']], cur.target, (v) => save('target', v)),
    select('Idioma', [['es', 'Español'], ['en', 'Inglés'], ['auto', 'El de tu idea']], cur.lang, (v) => save('lang', v)),
  );
  df.append(grid); root.append(df);

  const us = group('Uso de hoy', 'Cuenta las llamadas hechas desde este navegador. Sirve para vigilar la cuota gratuita del proveedor.');
  const usBox = el('div', 'usage'); us.append(usBox); root.append(us);
  const paintUsage = () => {
    const u = usageNow();
    usBox.replaceChildren(el('p', 'big', fmt.format(u.total) + ' llamadas'));
    const row = el('div', 'chips');
    for (const [k, n] of Object.entries(u.by)) row.append(el('span', 'badge', `${k}: ${n}`));
    usBox.append(row);
  };
  paintUsage(); on('route', paintUsage); window.addEventListener('hashchange', paintUsage);

  const dt = group('Datos', 'Copia de seguridad de tu biblioteca y plantillas.');
  const row = el('div', 'btns');
  const file = el('input'); file.type = 'file'; file.accept = 'application/json,.json'; file.hidden = true;
  file.addEventListener('change', async () => { if (file.files[0]) await importBackup(file.files[0]); file.value = ''; });
  row.append(
    btn('Exportar copia', { icon: 'download', cls: 'btn', onclick: exportBackup }),
    btn('Importar copia', { icon: 'upload', cls: 'btn', onclick: () => file.click() }),
    btn('Copiar mi código', { icon: 'link', cls: 'btn', onclick: () => copyText(owner(), 'Código copiado') }),
    btn('Borrar biblioteca local', { icon: 'trash', cls: 'btn danger', onclick: () => { if (confirm('¿Borrar todos los documentos guardados en este navegador?')) { clearLocalLibrary(); toast('Biblioteca local borrada'); } } }),
  );
  dt.append(row, file); root.append(dt);

  const ks = group('Atajos');
  const dl = el('dl', 'keys');
  for (const [k, d] of [['Ctrl o ⌘ + Enter', 'Crear prompt en el laboratorio'], ['Tocar o arrastrar', 'Crear olas en el mar de nanobots'], ['Esc', 'Cerrar la ventana abierta']]) { dl.append(el('dt', '', k), el('dd', '', d)); }
  ks.append(dl); root.append(ks);

  const ab = group('Acerca de');
  ab.append(el('p', 'muted', 'Prompt Lab: agentes independientes que crean prompts largos y estructurados. Cada agente es una API propia que puedes usar por separado desde la pestaña API.'));
  root.append(ab);
}
