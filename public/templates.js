// Plantillas: ideas listas para usar y las que guardas tú.
import { el, icon, btn, chips, lsGet, lsSet, parse, emit, go, toast } from './util.js';
import { TEMPLATES, CATEGORIES } from './data.js';

const KEY = 'pl_tpls';
let cat = 'all', q = '', gridEl, chipsEl, searchEl;

const mine = () => parse(lsGet(KEY), []).filter((t) => t && t.id && t.title && t.idea);
export function saveMyTemplate({ title, idea, settings }) {
  const list = mine();
  list.unshift({ id: 'm' + Date.now().toString(36), cat: 'Mis plantillas', title, desc: 'Guardada por ti.', idea, settings, mine: true });
  lsSet(KEY, JSON.stringify(list.slice(0, 60)));
  render();
}
function removeMine(id) { lsSet(KEY, JSON.stringify(mine().filter((t) => t.id !== id))); render(); }

function use(t) {
  emit('useidea', { idea: t.idea, settings: t.settings });
  go('lab');
  toast('Idea cargada en el laboratorio');
}

function card(t) {
  const li = el('li', 'tpl');
  const head = el('div', 'tpl-head');
  head.append(el('span', 'badge', t.cat), el('h3', '', t.title));
  const body = el('p', 'muted', t.desc);
  const prev = el('p', 'tpl-prev', t.idea);
  const act = el('div', 'btns');
  act.append(btn('Usar esta idea', { icon: 'play', cls: 'btn small primary', onclick: () => use(t) }));
  if (t.mine) act.append(btn('', { icon: 'trash', cls: 'btn small icon', title: 'Borrar plantilla', onclick: () => removeMine(t.id) }));
  li.append(head, body, prev, act);
  return li;
}

function render() {
  const all = [...mine(), ...TEMPLATES];
  const cats = [{ label: 'Todas', value: 'all' }];
  if (mine().length) cats.push({ label: 'Mis plantillas', value: 'Mis plantillas' });
  for (const c of CATEGORIES) cats.push({ label: c, value: c });
  chips(chipsEl, cats, cat, (v) => { cat = v; render(); });
  const s = q.toLowerCase();
  const rows = all.filter((t) => (cat === 'all' || t.cat === cat) && (!s || (t.title + t.desc + t.idea).toLowerCase().includes(s)));
  gridEl.replaceChildren(...rows.map(card));
  if (!rows.length) gridEl.append(el('li', 'lib-empty', 'No hay plantillas con ese filtro. Escribe tu idea en el laboratorio y guárdala como plantilla.'));
}

export function initTemplates(root) {
  const head = el('header', 'view-head');
  const t = el('div');
  t.append(el('h1', 'vh', 'Plantillas'), el('p', 'muted', 'Empieza desde una idea probada. Se carga en el laboratorio y la puedes editar antes de crear el prompt.'));
  head.append(t);
  const sw = el('div', 'search-wrap');
  searchEl = el('input', 'search'); searchEl.type = 'search'; searchEl.placeholder = 'Buscar plantillas'; searchEl.setAttribute('aria-label', 'Buscar plantillas');
  searchEl.addEventListener('input', () => { q = searchEl.value.trim(); render(); });
  sw.append(icon('search'), searchEl);
  chipsEl = el('div', 'chips'); gridEl = el('ul', 'tpl-grid');
  root.append(head, sw, chipsEl, gridEl);
  render();
}
