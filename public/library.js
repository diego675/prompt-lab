// Biblioteca: guardado local + servidor, favoritos, filtros, visor y copia de seguridad.
import { $, el, icon, btn, fmt, lsGet, lsSet, lsDel, parse, toast, copyText, downloadText, slugify, post, owner, emit, on, go, chips, printNode } from './util.js';
import { renderMd, extractFinal } from './md.js';
import { AGENTS } from './data.js';

const K = { idx: 'pl_idx', doc: 'pl_doc_', fav: 'pl_fav' };
const WORKERS = AGENTS.slice(0, 5);
const ORDER = WORKERS.map((a) => a.id);
const NAMES = Object.fromEntries(WORKERS.map((a) => [a.id, a.name]));

let remote = [], serverOn = false, filter = 'all', tag = '', sort = 'new', dlgDoc = null;
let listEl, tagsEl, filtersEl, searchEl;

export const setServer = (v) => { serverOn = !!v; };

export function buildMd(d) {
  let md = `# ${d.title}\n\nGuardado: ${new Date(d.createdAt).toLocaleString('es')}\n\nIdea original: ${d.idea}\n`;
  for (const id of ORDER) if (d.sections[id]) md += `\n\n---\n\n# Parte: ${NAMES[id]}\n\n${d.sections[id]}\n`;
  return md;
}
export const downloadMd = (doc) => downloadText(`${slugify(doc.title)}.md`, buildMd(doc));

const favs = () => parse(lsGet(K.fav), {});
function toggleFav(id) {
  const f = favs();
  if (f[id]) delete f[id]; else f[id] = true;
  lsSet(K.fav, JSON.stringify(f));
}

export function saveDoc(doc) {
  const chars = Object.values(doc.sections).reduce((n, s) => n + s.length, 0);
  if (!lsSet(K.doc + doc.id, JSON.stringify(doc))) return false;
  const idx = parse(lsGet(K.idx), []).filter((i) => i.id !== doc.id);
  idx.push({ id: doc.id, title: doc.title, tags: doc.tags, createdAt: doc.createdAt, chars, server: doc.server, idea: doc.idea });
  lsSet(K.idx, JSON.stringify(idx));
  return true;
}

function allItems() {
  const local = parse(lsGet(K.idx), []);
  const ids = new Set(local.map((i) => i.id));
  const rem = remote.filter((i) => !ids.has(i.id)).map((i) => ({ ...i, server: true }));
  return [...local, ...rem];
}

export async function getDoc(it) {
  const local = parse(lsGet(K.doc + it.id), null);
  if (local) return local;
  return (await post('/api/library', { owner: owner(), action: 'get', id: it.id })).doc;
}

export async function loadRemote() {
  if (!serverOn) return;
  try { remote = (await post('/api/library', { owner: owner(), action: 'list' })).items || []; renderLibrary(); } catch {}
}

/* ── visor en diálogo ── */
async function openDoc(it) {
  try {
    dlgDoc = await getDoc(it);
    $('dlg-title').textContent = dlgDoc.title;
    renderMd($('dlg-body'), buildMd(dlgDoc), (x) => copyText(x));
    const act = $('dlg-actions'); act.replaceChildren();
    const final = extractFinal(dlgDoc.sections.optimizer || '');
    if (final) act.append(btn('Copiar prompt final', { icon: 'copy', cls: 'btn small primary', onclick: () => copyText(final, 'Prompt final copiado') }));
    act.append(
      btn('Usar esta idea', { icon: 'flask', cls: 'btn small', onclick: () => { $('dlg').close(); emit('useidea', { idea: dlgDoc.idea }); go('lab'); } }),
      btn('Descargar', { icon: 'download', cls: 'btn small', onclick: () => downloadMd(dlgDoc) }),
      btn('Imprimir', { icon: 'print', cls: 'btn small', onclick: () => printNode((a) => renderMd(a, buildMd(dlgDoc))) }),
      btn('Cerrar', { icon: 'close', cls: 'btn small', onclick: () => $('dlg').close() }),
    );
    $('dlg').showModal();
    $('dlg-body').scrollTop = 0;
  } catch (e) { toast('No se pudo abrir: ' + e.message, 4000); }
}

/* ── lista ── */
export function renderLibrary() {
  if (!listEl) return;
  const f = favs();
  const q = searchEl.value.trim().toLowerCase();
  let items = allItems().map((i) => ({ ...i, fav: !!f[i.id] }));

  const tagSet = new Map();
  for (const i of items) for (const t of i.tags || []) tagSet.set(t, (tagSet.get(t) || 0) + 1);
  chips(filtersEl, [{ label: 'Todos', value: 'all' }, { label: 'Favoritos', value: 'fav' }], filter, (v) => { filter = v; renderLibrary(); });
  chips(tagsEl, [...tagSet.keys()].sort().slice(0, 14).map((t) => ({ label: t, value: t })), tag, (v) => { tag = tag === v ? '' : v; renderLibrary(); });
  tagsEl.hidden = !tagSet.size;

  items = items.filter((i) =>
    (filter !== 'fav' || i.fav) && (!tag || (i.tags || []).includes(tag)) &&
    (!q || i.title.toLowerCase().includes(q) || (i.tags || []).some((t) => t.toLowerCase().includes(q)) || (i.idea || '').toLowerCase().includes(q)));
  items.sort(sort === 'title' ? (a, b) => a.title.localeCompare(b.title, 'es') : sort === 'old' ? (a, b) => a.createdAt - b.createdAt : (a, b) => b.createdAt - a.createdAt);

  $('lib-count').textContent = `${fmt.format(items.length)} ${items.length === 1 ? 'documento' : 'documentos'}`;
  listEl.replaceChildren();
  if (!items.length) {
    const empty = el('li', 'empty-state');
    empty.append(icon('library', 'big'), el('p', '', q || tag || filter === 'fav' ? 'Ningún documento coincide con el filtro.' : 'Todavía no hay prompts guardados. Cuando el equipo termine un trabajo, aparecerá aquí.'));
    listEl.append(empty);
    return;
  }
  for (const it of items) {
    const li = el('li', 'lib-item');
    const star = btn('', { icon: 'star', cls: 'icon-btn star', title: it.fav ? 'Quitar de favoritos' : 'Marcar como favorito' });
    star.setAttribute('aria-pressed', String(it.fav));
    star.addEventListener('click', () => { toggleFav(it.id); renderLibrary(); });
    const info = el('div', 'lib-info');
    info.append(el('div', 't', it.title), el('div', 's', `${new Date(it.createdAt).toLocaleString('es')}, ${fmt.format(it.chars || 0)} caracteres${it.server ? ', en el servidor' : ''}`));
    if ((it.tags || []).length) { const tg = el('div'); for (const t of it.tags) tg.append(el('span', 'tag', t)); info.append(tg); }
    const act = el('div', 'btns');
    act.append(
      btn('Abrir', { icon: 'search', cls: 'btn small', onclick: () => openDoc(it) }),
      btn('', { icon: 'download', cls: 'icon-btn', title: 'Descargar .md', onclick: async () => { try { downloadMd(await getDoc(it)); } catch (e) { toast('No se pudo descargar: ' + e.message, 4000); } } }),
      btn('', { icon: 'trash', cls: 'icon-btn danger', title: 'Borrar', onclick: async () => {
        if (!confirm('¿Borrar este prompt de la biblioteca?')) return;
        lsDel(K.doc + it.id);
        lsSet(K.idx, JSON.stringify(parse(lsGet(K.idx), []).filter((i) => i.id !== it.id)));
        const ff = favs(); delete ff[it.id]; lsSet(K.fav, JSON.stringify(ff));
        if (it.server) { try { await post('/api/library', { owner: owner(), action: 'delete', id: it.id }); } catch {} }
        remote = remote.filter((i) => i.id !== it.id);
        renderLibrary(); toast('Borrado');
      } }),
    );
    li.append(star, info, act);
    listEl.append(li);
  }
}

/* ── copia de seguridad ── */
export function exportBackup() {
  const docs = parse(lsGet(K.idx), []).map((i) => parse(lsGet(K.doc + i.id), null)).filter(Boolean);
  if (!docs.length) { toast('No hay documentos locales para exportar.'); return; }
  downloadText(`prompt-lab-copia-${new Date().toLocaleDateString('en-CA')}.json`, JSON.stringify({ app: 'prompt-lab', version: 1, favs: favs(), docs }), 'application/json');
  toast(`${docs.length} documentos exportados`);
}
export async function importBackup(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data?.app !== 'prompt-lab' || !Array.isArray(data.docs)) throw new Error('Archivo no válido');
    let n = 0;
    for (const d of data.docs) {
      if (d && typeof d.id === 'string' && /^[a-z0-9]{6,40}$/.test(d.id) && typeof d.title === 'string' && d.sections && typeof d.sections === 'object') {
        const clean = { id: d.id, title: String(d.title).slice(0, 120), tags: Array.isArray(d.tags) ? d.tags.filter((t) => typeof t === 'string').slice(0, 8) : [], idea: String(d.idea || '').slice(0, 6000), sections: Object.fromEntries(Object.entries(d.sections).filter(([k, v]) => ORDER.includes(k) && typeof v === 'string')), createdAt: Number(d.createdAt) || Date.now(), server: false };
        if (saveDoc(clean)) n++;
      }
    }
    if (data.favs && typeof data.favs === 'object') lsSet(K.fav, JSON.stringify({ ...favs(), ...data.favs }));
    renderLibrary(); toast(`${n} documentos importados`);
  } catch (e) { toast('No se pudo importar: ' + e.message, 4000); }
}
export function clearLocalLibrary() {
  for (const i of parse(lsGet(K.idx), [])) lsDel(K.doc + i.id);
  lsDel(K.idx); lsDel(K.fav); remote = [];
  renderLibrary();
}

/* ── vista ── */
export function initLibrary(root) {
  const head = el('header', 'view-head');
  const t = el('div');
  t.append(el('h1', 'vh', 'Biblioteca'), el('p', 'muted', 'Todo lo que genera el equipo se guarda aquí. Tu código privado, guardado en este navegador, te permite recuperarlo desde otro dispositivo.'));
  const code = el('div', 'btns');
  code.append(
    btn('Copiar mi código', { icon: 'link', cls: 'btn small', onclick: () => copyText(owner(), 'Código copiado. Guárdalo en un lugar seguro.') }),
    btn('Usar otro código', { icon: 'upload', cls: 'btn small', onclick: async () => {
      const c = (prompt('Pega tu código de biblioteca:') || '').trim().toLowerCase();
      if (!/^[a-f0-9]{32,64}$/.test(c)) { if (c) toast('Código no válido.'); return; }
      lsSet('pl_owner', c); remote = []; await loadRemote(); renderLibrary(); toast('Código aplicado');
    } }),
  );
  head.append(t, code);

  const bar = el('div', 'toolbar');
  const sw = el('div', 'search-wrap');
  searchEl = el('input', 'search'); searchEl.type = 'search'; searchEl.placeholder = 'Buscar por título, etiqueta o idea'; searchEl.autocomplete = 'off';
  searchEl.setAttribute('aria-label', 'Buscar en la biblioteca');
  sw.append(icon('search'), searchEl);
  const sel = el('select'); sel.setAttribute('aria-label', 'Orden');
  for (const [v, l] of [['new', 'Más recientes'], ['old', 'Más antiguos'], ['title', 'Por título']]) { const o = el('option', '', l); o.value = v; sel.append(o); }
  sel.addEventListener('change', () => { sort = sel.value; renderLibrary(); });
  searchEl.addEventListener('input', renderLibrary);
  const count = el('span', 'count'); count.id = 'lib-count';
  bar.append(sw, sel, count);

  filtersEl = el('div', 'chips'); tagsEl = el('div', 'chips');
  listEl = el('ul', 'lib-list');
  root.append(head, bar, filtersEl, tagsEl, listEl);
  on('library-changed', renderLibrary);
  renderLibrary();
}
