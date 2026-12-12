// Prompt Lab · lógica de la página. Todo el texto de la IA se inserta con textContent (sin innerHTML).
import { createNano } from './nano.js';
import { renderMd, chaptersOf, chapterBlocks, outlineOf, firstFence } from './md.js';

const AGENTS = [
  { id: 'analyst',   name: 'Analista',    role: 'Entiende lo que necesitas',  chapters: 14 },
  { id: 'architect', name: 'Arquitecto',  role: 'Diseña el prompt maestro',   chapters: 16 },
  { id: 'examples',  name: 'Ejemplos',    role: 'Escribe ejemplos y pruebas', chapters: 11 },
  { id: 'critic',    name: 'Crítico',     role: 'Busca fallos y riesgos',     chapters: 15 },
  { id: 'optimizer', name: 'Optimizador', role: 'Entrega el prompt final',    chapters: 11 },
  { id: 'archivist', name: 'Archivista',  role: 'Titula y guarda todo',       chapters: 0 },
];
const WORKERS = AGENTS.slice(0, 5);
const AG = Object.fromEntries(AGENTS.map((a) => [a.id, a]));
const ORDER = WORKERS.map((a) => a.id);
const DEPS = {
  analyst: [], architect: ['analyst'], examples: ['architect'],
  critic: ['architect', 'examples'], optimizer: ['analyst', 'architect', 'examples', 'critic'],
};
// Capítulos que el siguiente agente necesita completos (el prompt maestro está al final del documento del arquitecto)
const KEY = {
  architect: /PROMPT MAESTRO|MASTER PROMPT/i,
  examples: /Plantilla lista|Plantilla/i,
  critic: /Lista priorizada|Versi[oó]n corregida|Veredicto|Decisi[oó]n final/i,
};
const DEPTH_ROUNDS = { standard: 6, bible: 14, extreme: 20 };
const DEPTH_NOTE = {
  standard: 'Estándar: cada capítulo es breve. Gasta menos cuota gratuita.',
  bible: 'Biblia: documentos de nivel libro, con todos los mínimos del método.',
  extreme: 'Biblia extrema: el doble de mínimos y un ejemplo resuelto en cada capítulo. Gasta mucha cuota gratuita.',
};
const RESUME_SECS = 300, MAX_AUTO = 6;
const K = { owner: 'pl_owner', idx: 'pl_idx', job: 'pl_job', doc: 'pl_doc_', set: 'pl_settings' };

const $ = (id) => document.getElementById(id);
const fmt = new Intl.NumberFormat('es');
const S = {
  view: {}, st: {}, sel: 'analyst', follow: true, raw: false, job: null, busy: false,
  stop: false, ctl: null, timer: null, tick: null, t0: 0, archive: false, remote: [], arc: '', title: '',
};
const nano = createNano($('nano'));

/* ───────────── utilidades ───────────── */
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}
const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
const lsDel = (k) => { try { localStorage.removeItem(k); } catch {} };
const parse = (s, f) => { try { return JSON.parse(s) ?? f; } catch { return f; } };
const words = (t) => (t ? t.trim().split(/\s+/).length : 0);
const clip = (s, n) => (s.length > n ? s.slice(0, n) + '\n[…recortado…]' : s);
const stopErr = () => Object.assign(new Error('Detenido'), { stopped: true });
const clock = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

let toastTimer;
function toast(msg, ms = 2400) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

async function copyText(text, okMsg = 'Copiado') {
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch {
    const ta = el('textarea'); ta.value = text; ta.setAttribute('readonly', '');
    ta.className = 'sr-only'; document.body.append(ta); ta.select();
    try { document.execCommand('copy'); toast(okMsg); } catch { toast('No se pudo copiar'); }
    ta.remove();
  }
}

function owner() {
  let o = lsGet(K.owner);
  if (!o || !/^[a-f0-9]{32,64}$/.test(o)) {
    const b = new Uint8Array(24);
    crypto.getRandomValues(b);
    o = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    lsSet(K.owner, o);
  }
  return o;
}

async function post(url, body) {
  S.ctl = new AbortController();
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: S.ctl.signal });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(data.error || 'Error ' + r.status), { status: r.status });
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw stopErr();
    throw e;
  }
}
const RETRYABLE = (s) => s === 429 || s === 503 || s === 504;

/* ───────────── ajustes ───────────── */
function getSettings() {
  return {
    depth: document.querySelector('input[name="depth"]:checked')?.value || 'bible',
    target: $('target').value, lang: $('lang').value,
  };
}
function applySettings(s) {
  if (!s) return;
  const r = document.querySelector(`input[name="depth"][value="${s.depth}"]`);
  if (r) r.checked = true;
  if (s.target) $('target').value = s.target;
  if (s.lang) $('lang').value = s.lang;
  $('depth-note').textContent = DEPTH_NOTE[getSettings().depth];
}
function saveSettings() { lsSet(K.set, JSON.stringify(getSettings())); $('depth-note').textContent = DEPTH_NOTE[getSettings().depth]; }

/* ───────────── riel de agentes ───────────── */
const nodes = {};
function buildRail() {
  const rail = $('rail');
  AGENTS.forEach((a, i) => {
    const li = el('li');
    const b = el('button', 'node'); b.type = 'button';
    const marker = el('span', 'marker', String(i + 1));
    const name = el('span', 'name', a.name);
    const state = el('span', 'state', 'En espera');
    const role = el('span', 'role', a.role);
    const bar = el('span', 'bar'); const fill = el('i'); bar.append(fill);
    b.append(marker, name, state, role, bar);
    b.addEventListener('click', () => { S.sel = a.id; S.follow = false; paintViewer(); markCurrent(); });
    li.append(b); rail.append(li);
    nodes[a.id] = { b, marker, state, fill };
  });
  markCurrent();
}
function markCurrent() { for (const a of AGENTS) nodes[a.id].b.setAttribute('aria-current', String(a.id === S.sel)); }

function setStatus(id, s) { S.st[id] = s; updateNode(id); }
function updateNode(id) {
  const A = AG[id], n = nodes[id], s = S.st[id] || 'idle';
  const c = A.chapters ? chaptersOf(S.view[id] || '') : 0;
  n.b.dataset.s = s;
  const label = { idle: 'En espera', run: A.chapters ? `Cap. ${c} de ${A.chapters}` : 'Guardando', done: 'Listo', partial: `${c} de ${A.chapters}`, fail: 'Pausado' }[s];
  n.state.textContent = label;
  n.marker.textContent = s === 'done' ? '✓' : String(AGENTS.indexOf(A) + 1);
  const pct = s === 'done' ? 100 : A.chapters ? Math.min(100, Math.round((c / A.chapters) * 100)) : s === 'run' ? 50 : 0;
  n.fill.style.width = pct + '%';
}
function resetAll() {
  S.view = {}; S.st = {}; S.arc = ''; S.title = '';
  for (const a of AGENTS) updateNode(a.id);
  $('final').hidden = true;
  paintViewer(); updateMeta();
}

/* ───────────── visor ───────────── */
function paintViewer() {
  const A = AG[S.sel], body = $('v-body');
  const t = S.view[S.sel] || '';
  $('v-title').textContent = A.name;
  const c = chaptersOf(t);
  $('v-meta').textContent = A.id === 'archivist'
    ? 'Guarda el documento al terminar el equipo.'
    : t ? `${fmt.format(words(t))} palabras, ${fmt.format(t.length)} caracteres, capítulo ${c} de ${A.chapters}` : 'Sin resultado todavía.';
  const keep = body.scrollTop;
  body.classList.toggle('raw', S.raw);
  if (A.id === 'archivist') {
    body.classList.remove('raw'); body.replaceChildren(el('p', 'empty', S.arc || 'El archivista se activa solo cuando el equipo termina.'));
  } else if (!t) {
    body.replaceChildren(el('p', 'empty', 'Aquí aparecerá el documento de este agente. Escribe tu idea arriba y toca Crear prompt.'));
  } else if (S.raw) { body.textContent = t; }
  else { renderMd(body, t, (x) => copyText(x)); }
  body.scrollTop = S.busy && S.follow && S.st[S.sel] === 'run' ? body.scrollHeight : keep;
  const can = !!t && A.id !== 'archivist';
  $('v-copy').disabled = !can;
  $('v-run').disabled = S.busy || A.id === 'archivist';
  $('v-more').disabled = S.busy || !can;
  $('v-fmt').setAttribute('aria-pressed', String(!S.raw)); $('v-raw').setAttribute('aria-pressed', String(S.raw));
}

function updateMeta() {
  const total = ORDER.reduce((n, id) => n + words(S.view[id] || ''), 0);
  $('team-meta').textContent = S.busy
    ? `Trabajando desde hace ${clock(Date.now() - S.t0)}, ${fmt.format(total)} palabras escritas.`
    : total ? `${fmt.format(total)} palabras escritas en total.` : 'Todavía no hay trabajo en curso.';
}

/* ───────────── contexto entre agentes ───────────── */
function pack(id) {
  const t = S.view[id] || '', re = KEY[id];
  if (!re) return clip(t, 16000);
  const keys = chapterBlocks(t).filter((b) => re.test(b.title)).map((b) => b.title + '\n' + b.body).join('\n\n');
  return clip(t, 5000) + (keys ? '\n\n[SECCIONES CLAVE COMPLETAS]\n' + clip(keys, 30000) : '');
}
const contextFor = (id) => DEPS[id].filter((k) => S.view[k]).map((k) => `[${k}]\n${pack(k)}`).join('\n\n---\n\n');

/* ───────────── llamadas a los agentes ───────────── */
async function pause(id, secs) {
  for (let s = secs; s > 0; s--) {
    if (S.stop) throw stopErr();
    nodes[id].state.textContent = `Reintento en ${s} s`;
    await new Promise((r) => setTimeout(r, 1000));
  }
}
async function withRetry(id, fn) {
  const delays = [5, 15, 40];
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (e.stopped) throw e;
      if (!RETRYABLE(e.status) || i >= delays.length) { e.retryable = RETRYABLE(e.status); throw e; }
      await pause(id, delays[i]);
    }
  }
}

async function step(id, j, text, mode, next) {
  const body = { input: j.idea, context: contextFor(id), ...j.settings };
  if (mode) { body.mode = mode; body.next = next; body.tail = text.slice(-3500); body.outline = outlineOf(text); }
  const d = await withRetry(id, () => post('/api/' + id, body));
  let out;
  if (!text) out = d.output;
  else if (mode === 'continue' && d.anchored) out = text.trimEnd() + d.output;
  else out = text.trimEnd() + '\n\n' + d.output.trimStart();
  return { text: out, finished: d.finished };
}

function persist(j) {
  if (!j || !j.persist) return;
  if (!lsSet(K.job, JSON.stringify(j)) && !j.noStorage) { j.noStorage = true; toast('Sin espacio local: el avance no se podrá reanudar si cierras la página.', 5000); }
}

async function runAgent(j, id) {
  const A = AG[id], maxRounds = DEPTH_ROUNDS[j.settings.depth] || 12;
  let text = j.partial[id] || '', rounds = j.rounds[id] || 0, idle = 0;
  S.view[id] = text; setStatus(id, 'run');
  if (S.follow) { S.sel = id; markCurrent(); }
  paintViewer();
  while (rounds < maxRounds) {
    if (S.stop) throw stopErr();
    const have = chaptersOf(text);
    let mode, next;
    if (!text) mode = undefined;
    else if (j.fin[id] === false) mode = 'continue';
    else if (have < A.chapters) { mode = 'resume'; next = have + 1; }
    else break;
    const r = await step(id, j, text, mode, next);
    text = r.text; j.fin[id] = r.finished; rounds++;
    idle = mode === 'resume' && chaptersOf(text) <= have ? idle + 1 : 0;
    j.partial[id] = text; j.rounds[id] = rounds; S.view[id] = text;
    persist(j); updateNode(id); updateMeta();
    if (S.sel === id) paintViewer();
    if (idle >= 2) break;
  }
  j.results[id] = text; delete j.partial[id]; S.view[id] = text;
  persist(j);
  setStatus(id, chaptersOf(text) >= A.chapters ? 'done' : 'partial');
  if (S.sel === id) paintViewer();
}

/* ───────────── equipo completo ───────────── */
function readIdea() {
  const v = $('idea').value.trim();
  if (!v) { $('idea').focus(); toast('Escribe primero tu idea.'); return null; }
  return v;
}
function lock(v) {
  S.busy = v;
  $('run').disabled = v; $('save').disabled = v; $('stop').hidden = !v;
  nano.setBusy(v);
  clearInterval(S.tick);
  if (v) { S.t0 = Date.now(); S.tick = setInterval(updateMeta, 1000); }
  updateMeta(); paintViewer();
}

async function pipeline() {
  const j = S.job;
  lock(true); S.stop = false; hideBanner(); $('final').hidden = true; S.follow = true;
  try {
    for (const id of ORDER) if (!j.results[id]) await runAgent(j, id);
    await finish();
  } catch (e) {
    for (const id of ORDER) if (!j.results[id] && S.view[id]) setStatus(id, 'fail');
    if (e.stopped) banner('Trabajo detenido. Tu avance está guardado.', [['Reanudar', resume], ['Descartar', discard]]);
    else if (e.retryable) scheduleResume();
    else banner(`Error: ${e.message}. Tu avance está guardado.`, [['Reintentar', resume], ['Descartar', discard]]);
  } finally { lock(false); }
}
function resume() { if (S.job && !S.busy) pipeline(); }

function runTeam() {
  const idea = readIdea();
  if (!idea || S.busy) return;
  resetAll();
  S.job = { idea, settings: getSettings(), results: {}, partial: {}, rounds: {}, fin: {}, auto: 0, persist: true, startedAt: Date.now() };
  persist(S.job);
  pipeline();
}

async function finish() {
  const sections = {};
  for (const id of ORDER) if (S.job.results[id]) sections[id] = S.job.results[id];
  await archive(S.job.idea, sections);
  lsDel(K.job); S.job = null;
  renderFinal();
  if (!$('final').hidden) $('final').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ───────────── un agente solo / ampliar ───────────── */
async function runOne() {
  const idea = readIdea(), id = S.sel;
  if (!idea || S.busy || id === 'archivist') return;
  lock(true); S.stop = false; S.follow = true;
  try {
    const j = { idea, settings: getSettings(), results: {}, partial: {}, rounds: {}, fin: {}, persist: false };
    delete S.view[id]; await runAgent(j, id);
    if (id === 'optimizer') renderFinal();
  } catch (e) { setStatus(id, 'fail'); toast(e.stopped ? 'Detenido.' : e.message, 4000); }
  finally { lock(false); }
}

async function expand() {
  const idea = readIdea(), id = S.sel;
  if (!idea || S.busy || !S.view[id]) return;
  lock(true); S.stop = false; setStatus(id, 'run');
  const j = { idea, settings: getSettings() };
  try {
    let text = S.view[id];
    let r = await step(id, j, text, 'expand', chaptersOf(text) + 1);
    text = r.text; S.view[id] = text; paintViewer(); updateNode(id);
    for (let n = 0; !r.finished && n < 6; n++) {
      if (S.stop) throw stopErr();
      r = await step(id, j, text, 'continue');
      text = r.text; S.view[id] = text; paintViewer(); updateNode(id);
    }
    setStatus(id, 'done');
    if (id === 'optimizer') renderFinal();
  } catch (e) { setStatus(id, 'partial'); toast(e.stopped ? 'Detenido.' : e.message, 4000); }
  finally { lock(false); }
}

/* ───────────── banner y reanudación ───────────── */
function banner(text, buttons = []) {
  const b = $('banner'); b.replaceChildren();
  const span = el('span', '', text); b.append(span);
  for (const [label, fn] of buttons) { const x = el('button', 'btn small', label); x.type = 'button'; x.addEventListener('click', fn); b.append(x); }
  b.hidden = false;
  return span;
}
function hideBanner() { clearInterval(S.timer); $('banner').hidden = true; }
function discard() { hideBanner(); lsDel(K.job); S.job = null; resetAll(); }

function scheduleResume() {
  if ((S.job.auto || 0) >= MAX_AUTO) { banner('El proveedor sigue ocupado. Tu avance está guardado.', [['Reanudar', resume]]); return; }
  let left = RESUME_SECS;
  clearInterval(S.timer);
  const label = banner('', [['Reanudar ya', () => { clearInterval(S.timer); resume(); }], ['Cancelar', hideBanner]]);
  const tick = () => { label.textContent = `Límite del proveedor alcanzado. Reanudo solo en ${clock(left * 1000)} si dejas esta pestaña abierta. Tu avance está guardado.`; };
  tick();
  S.timer = setInterval(() => {
    if (--left <= 0) { clearInterval(S.timer); S.job.auto = (S.job.auto || 0) + 1; persist(S.job); resume(); } else tick();
  }, 1000);
}

/* ───────────── prompt final ───────────── */
function renderFinal() {
  const t = S.view.optimizer || '';
  const blk = chapterBlocks(t).find((b) => /PROMPT FINAL|FINAL PROMPT/i.test(b.title));
  if (!blk) { $('final').hidden = true; return; }
  const text = firstFence(blk.body);
  if (!text) { $('final').hidden = true; return; }
  $('final-pre').textContent = text;
  $('final-meta').textContent = `${fmt.format(words(text))} palabras. El dossier completo está en el visor de arriba y en la biblioteca.`;
  $('final').hidden = false;
}

/* ───────────── archivista y biblioteca ───────────── */
function buildMd(d) {
  const names = Object.fromEntries(WORKERS.map((a) => [a.id, a.name]));
  let md = `# ${d.title}\n\nGuardado: ${new Date(d.createdAt).toLocaleString('es')}\n\nIdea original: ${d.idea}\n`;
  for (const id of ORDER) if (d.sections[id]) md += `\n\n---\n\n# Parte: ${names[id]}\n\n${d.sections[id]}\n`;
  return md;
}
function saveLocal(doc) {
  const chars = Object.values(doc.sections).reduce((n, s) => n + s.length, 0);
  if (!lsSet(K.doc + doc.id, JSON.stringify(doc))) return false;
  const idx = parse(lsGet(K.idx), []).filter((i) => i.id !== doc.id);
  idx.push({ id: doc.id, title: doc.title, tags: doc.tags, createdAt: doc.createdAt, chars, server: doc.server });
  lsSet(K.idx, JSON.stringify(idx));
  return true;
}

async function archive(idea, sections) {
  setStatus('archivist', 'run');
  S.arc = 'Creando título y etiquetas, y guardando.'; if (S.sel === 'archivist') paintViewer();
  let meta = {}, note = '';
  try { meta = await post('/api/archivist', { owner: owner(), idea, sections }); }
  catch (e) { if (e.stopped) throw e; note = ` El archivista del servidor no respondió (${e.message}).`; }
  const doc = {
    id: meta.id || 'local' + Date.now().toString(36),
    title: meta.title || idea.slice(0, 60), tags: meta.tags || [], idea, sections,
    createdAt: meta.createdAt || Date.now(), server: !!meta.saved,
  };
  S.title = doc.title; S.lastDoc = doc;
  const okLocal = saveLocal(doc);
  const where = [okLocal && 'este navegador', doc.server && 'el servidor'].filter(Boolean).join(' y ');
  if (where) { setStatus('archivist', 'done'); S.arc = `«${doc.title}» quedó guardado en ${where}.${note}`; }
  else { setStatus('archivist', 'fail'); S.arc = `No se pudo guardar: el almacenamiento está lleno.${note} Descarga el archivo .md.`; downloadMd(doc); }
  if (S.sel === 'archivist') paintViewer();
  renderLibrary();
}

function allItems() {
  const local = parse(lsGet(K.idx), []);
  const ids = new Set(local.map((i) => i.id));
  const rem = S.remote.filter((i) => !ids.has(i.id)).map((i) => ({ ...i, server: true }));
  return [...local, ...rem].sort((a, b) => b.createdAt - a.createdAt);
}
async function getDoc(it) {
  const local = parse(lsGet(K.doc + it.id), null);
  if (local) return local;
  return (await post('/api/library', { owner: owner(), action: 'get', id: it.id })).doc;
}
function downloadMd(doc) {
  const slug = doc.title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'prompt';
  const url = URL.createObjectURL(new Blob([buildMd(doc)], { type: 'text/markdown;charset=utf-8' }));
  const a = el('a'); a.href = url; a.download = `${slug}.md`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

let dlgDoc = null;
async function openDoc(it) {
  try {
    dlgDoc = await getDoc(it);
    $('dlg-title').textContent = dlgDoc.title;
    renderMd($('dlg-body'), buildMd(dlgDoc), (x) => copyText(x));
    $('dlg').showModal();
    $('dlg-body').scrollTop = 0;
  } catch (e) { toast('No se pudo abrir: ' + e.message, 4000); }
}

function renderLibrary() {
  const list = $('lib-list'); list.replaceChildren();
  const q = $('lib-search').value.trim().toLowerCase();
  const items = allItems().filter((i) => !q || i.title.toLowerCase().includes(q) || (i.tags || []).some((t) => t.toLowerCase().includes(q)));
  if (!items.length) { list.append(el('li', 'lib-empty', q ? 'Ningún resultado para esa búsqueda.' : 'Todavía no hay prompts guardados. Cuando el equipo termine, aparecerán aquí.')); return; }
  for (const it of items) {
    const li = el('li', 'lib-item');
    const info = el('div');
    info.append(el('div', 't', it.title));
    info.append(el('div', 's', `${new Date(it.createdAt).toLocaleString('es')}, ${fmt.format(it.chars || 0)} caracteres${it.server ? ', en el servidor' : ''}`));
    const tags = el('div');
    for (const t of it.tags || []) tags.append(el('span', 'tag', t));
    info.append(tags);
    const act = el('div', 'btns');
    const open = el('button', 'btn small', 'Abrir'), dl = el('button', 'btn small', 'Descargar .md'), del = el('button', 'btn small', 'Borrar');
    for (const b of [open, dl, del]) b.type = 'button';
    open.addEventListener('click', () => openDoc(it));
    dl.addEventListener('click', async () => { try { downloadMd(await getDoc(it)); } catch (e) { toast('No se pudo descargar: ' + e.message, 4000); } });
    del.addEventListener('click', async () => {
      if (!confirm('¿Borrar este prompt de la biblioteca?')) return;
      lsDel(K.doc + it.id);
      lsSet(K.idx, JSON.stringify(parse(lsGet(K.idx), []).filter((i) => i.id !== it.id)));
      if (it.server) { try { await post('/api/library', { owner: owner(), action: 'delete', id: it.id }); } catch {} }
      S.remote = S.remote.filter((i) => i.id !== it.id);
      renderLibrary(); toast('Borrado');
    });
    act.append(open, dl, del); li.append(info, act); list.append(li);
  }
}
async function loadRemote() {
  if (!S.archive) return;
  try { S.remote = (await post('/api/library', { owner: owner(), action: 'list' })).items || []; renderLibrary(); } catch {}
}

/* ───────────── arranque ───────────── */
async function checkHealth() {
  const box = $('status'), txt = $('status-text');
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    if (!r.ok) throw new Error();
    const h = await r.json();
    S.archive = !!h.archive;
    box.className = 'status ok';
    txt.textContent = 'En línea';
    $('status-extra').textContent = `, guardado ${h.archive ? 'en servidor' : 'en este navegador'}`;
  } catch { box.className = 'status down'; txt.textContent = 'Sin conexión'; $('status-extra').textContent = ''; }
}

function restoreJob() {
  const j = parse(lsGet(K.job), null);
  if (!j || !j.idea) return;
  S.job = { fin: {}, ...j, persist: true };
  $('idea').value = j.idea; $('count').textContent = `${j.idea.length} de 6000`;
  applySettings(j.settings);
  S.view = { ...j.results, ...j.partial };
  for (const id of ORDER) if (S.view[id]) { S.st[id] = j.results[id] ? (chaptersOf(S.view[id]) >= AG[id].chapters ? 'done' : 'partial') : 'fail'; updateNode(id); }
  paintViewer(); updateMeta();
  banner('Tienes un trabajo sin terminar. Tu avance está guardado.', [['Reanudar', resume], ['Descartar', discard]]);
}

$('idea').addEventListener('input', () => ($('count').textContent = `${$('idea').value.length} de 6000`));
document.querySelectorAll('input[name="depth"]').forEach((r) => r.addEventListener('change', saveSettings));
$('target').addEventListener('change', saveSettings);
$('lang').addEventListener('change', saveSettings);
$('run').addEventListener('click', runTeam);
$('stop').addEventListener('click', () => { S.stop = true; S.ctl?.abort(); });
$('save').addEventListener('click', async () => {
  const sections = {};
  for (const id of ORDER) if (S.view[id]) sections[id] = S.view[id];
  if (!Object.keys(sections).length) { toast('Todavía no hay nada que guardar.'); return; }
  await archive($('idea').value.trim() || 'Sin título', sections);
  toast('Copia guardada');
});
$('v-run').addEventListener('click', runOne);
$('v-more').addEventListener('click', expand);
$('v-copy').addEventListener('click', () => copyText(S.view[S.sel] || '', 'Documento copiado'));
$('v-fmt').addEventListener('click', () => { S.raw = false; paintViewer(); });
$('v-raw').addEventListener('click', () => { S.raw = true; paintViewer(); });
$('v-body').addEventListener('wheel', () => { S.follow = false; }, { passive: true });
$('v-body').addEventListener('touchmove', () => { S.follow = false; }, { passive: true });
$('final-copy').addEventListener('click', () => copyText($('final-pre').textContent, 'Prompt final copiado'));
$('final-dl').addEventListener('click', () => {
  const sections = {};
  for (const id of ORDER) if (S.view[id]) sections[id] = S.view[id];
  downloadMd({ title: S.title || $('idea').value.trim().slice(0, 60) || 'prompt', idea: $('idea').value.trim(), sections, createdAt: Date.now() });
});
$('lib-search').addEventListener('input', renderLibrary);
$('copy-code').addEventListener('click', () => copyText(owner(), 'Código copiado. Guárdalo en un lugar seguro.'));
$('use-code').addEventListener('click', async () => {
  const c = (prompt('Pega tu código de biblioteca:') || '').trim().toLowerCase();
  if (!/^[a-f0-9]{32,64}$/.test(c)) { if (c) toast('Código no válido.'); return; }
  lsSet(K.owner, c); S.remote = []; await loadRemote(); renderLibrary(); toast('Código aplicado');
});
$('dlg-close').addEventListener('click', () => $('dlg').close());
$('dlg-dl').addEventListener('click', () => dlgDoc && downloadMd(dlgDoc));
$('dlg').addEventListener('click', (e) => { if (e.target === $('dlg')) $('dlg').close(); });

buildRail();
applySettings(parse(lsGet(K.set), null) || { depth: 'bible', target: 'any', lang: 'es' });
renderLibrary();
paintViewer();
checkHealth().then(loadRemote);
restoreJob();
setInterval(checkHealth, 60000);
