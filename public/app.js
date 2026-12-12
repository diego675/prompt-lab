// Prompt Lab v2 · frontend. Todo texto de la IA se inserta con textContent (sin innerHTML).

const AGENTS = [
  { id: 'analyst',   name: 'Analista',    role: 'Entiende qué quieres de verdad' },
  { id: 'architect', name: 'Arquitecto',  role: 'Construye el prompt maestro' },
  { id: 'examples',  name: 'Ejemplos',    role: 'Diseña la biblioteca few-shot' },
  { id: 'critic',    name: 'Crítico',     role: 'Audita fallos y riesgos' },
  { id: 'optimizer', name: 'Optimizador', role: 'Entrega el prompt final pulido' },
];
const NAME = Object.fromEntries(AGENTS.map((a) => [a.id, a.name]));
const ORDER = AGENTS.map((a) => a.id);
const DEPS = {
  analyst: [], architect: ['analyst'], examples: ['architect'],
  critic: ['architect', 'examples'], optimizer: ['analyst', 'architect', 'examples', 'critic'],
};
const MAX_ROUNDS = 10;      // partes máximas por agente
const CLIP = 12000;         // caracteres de cada agente previo que se pasan como contexto
const RESUME_SECS = 300;    // espera antes de reanudar solo
const MAX_AUTO = 6;         // reanudaciones automáticas máximas
const K = { owner: 'pl_owner', idx: 'pl_idx', job: 'pl_job', doc: 'pl_doc_' };

const $ = (id) => document.getElementById(id);
const ideaEl = $('idea'), countEl = $('count'), gridEl = $('agents'), teamBtn = $('run-team');
const stopBtn = $('stop'), saveBtn = $('save-now'), finalEl = $('final'), bannerEl = $('banner');
const libEl = $('lib-list'), viewerWrap = $('viewer-wrap'), viewerEl = $('viewer'), viewerTitle = $('viewer-title');
const fmt = new Intl.NumberFormat('es');

const cards = {};
let view = {};            // último texto de cada agente
let job = null;           // trabajo en curso (persistido para poder reanudar)
let busy = false, stopFlag = false, timer = null, serverArchive = false, remote = [];

// ---------- utilidades ----------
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
  const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'Error ' + r.status), { status: r.status });
  return data;
}
const RETRYABLE = (s) => s === 429 || s === 503 || s === 504;

// ---------- tarjetas ----------
function setState(id, state, label) {
  const b = cards[id].badge;
  b.className = 'badge ' + state;
  b.textContent = label;
}

function paint(id, label) {
  const c = cards[id];
  const t = view[id];
  c.out.textContent = t || 'Sin resultado todavía.';
  c.meta.textContent = t ? `${fmt.format(words(t))} palabras · ${fmt.format(t.length)} caracteres` : '';
  if (label) setState(id, 'run', label);
  if (busy) c.out.scrollTop = c.out.scrollHeight;
}

function buildCards() {
  for (const a of AGENTS) {
    const card = el('article', 'card');
    const head = el('header');
    const titles = el('div');
    titles.append(el('h3', '', a.name), el('p', 'role', a.role));
    const badge = el('span', 'badge', 'Listo');
    head.append(titles, badge);
    const out = el('pre', 'out', 'Sin resultado todavía.');
    const meta = el('span', 'meta');
    const actions = el('div', 'actions');
    const run = el('button', 'btn', 'Ejecutar solo este');
    const more = el('button', 'btn', 'Seguir escribiendo');
    const copy = el('button', 'btn', 'Copiar');
    for (const b of [run, more, copy]) b.type = 'button';
    run.addEventListener('click', () => runOne(a.id));
    more.addEventListener('click', () => expand(a.id));
    copy.addEventListener('click', async () => {
      if (!view[a.id]) return;
      try { await navigator.clipboard.writeText(view[a.id]); copy.textContent = '¡Copiado!'; setTimeout(() => (copy.textContent = 'Copiar'), 1200); } catch {}
    });
    actions.append(run, more, copy);
    card.append(head, out, meta, actions);
    gridEl.append(card);
    cards[a.id] = { badge, out, meta, run, more };
  }
  // Archivista (agente 6): sin botones, trabaja solo al terminar el equipo
  const card = el('article', 'card');
  const head = el('header');
  const titles = el('div');
  titles.append(el('h3', '', 'Archivista'), el('p', 'role', 'Titula, etiqueta y guarda todo automáticamente'));
  const badge = el('span', 'badge', 'En espera');
  head.append(titles, badge);
  const out = el('pre', 'out', 'Se activa solo cuando el equipo termina.');
  card.append(head, out);
  gridEl.append(card);
  cards.archivist = { badge, out, meta: el('span'), run: el('button'), more: el('button') };
}

function resetCards() {
  for (const a of AGENTS) {
    setState(a.id, '', 'Listo');
    paint(a.id);
  }
  setState('archivist', '', 'En espera');
  cards.archivist.out.textContent = 'Se activa solo cuando el equipo termina.';
}

function lock(v) {
  busy = v;
  teamBtn.disabled = v;
  saveBtn.disabled = v;
  stopBtn.hidden = !v;
  for (const a of AGENTS) { cards[a.id].run.disabled = v; cards[a.id].more.disabled = v; }
}

// ---------- banner / reanudación ----------
function banner(text, buttons = []) {
  bannerEl.replaceChildren();
  const span = el('span', '', text);
  bannerEl.append(span);
  for (const [label, fn] of buttons) {
    const b = el('button', 'btn', label);
    b.type = 'button';
    b.addEventListener('click', fn);
    bannerEl.append(b);
  }
  bannerEl.hidden = false;
  return span;
}
function hideBanner() { clearInterval(timer); bannerEl.hidden = true; }

function persist(j) { if (j && j.persist && !lsSet(K.job, JSON.stringify(j))) j.noStorage = true; }

function scheduleResume() {
  if ((job.auto || 0) >= MAX_AUTO) {
    banner('El proveedor sigue ocupado. Tu avance está guardado.', [['Reanudar', resume]]);
    return;
  }
  let left = RESUME_SECS;
  clearInterval(timer);
  const label = banner('', [['Reanudar ya', () => { clearInterval(timer); resume(); }], ['Cancelar', hideBanner]]);
  const tick = () => {
    label.textContent = `Límite del proveedor alcanzado. Reanudo solo en ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} (mientras esta pestaña siga abierta). Avance guardado.`;
  };
  tick();
  timer = setInterval(() => {
    left--;
    if (left <= 0) { clearInterval(timer); job.auto = (job.auto || 0) + 1; persist(job); resume(); } else tick();
  }, 1000);
}

function discard() {
  hideBanner(); lsDel(K.job); job = null; view = {}; resetCards();
}

// ---------- llamadas a los agentes ----------
async function wait(id, secs) {
  for (let s = secs; s > 0; s--) {
    if (stopFlag) throw stopErr();
    setState(id, 'run', `Reintento en ${s}s`);
    await new Promise((r) => setTimeout(r, 1000));
  }
}

async function withRetry(id, fn) {
  const delays = [5, 15, 40];
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (!RETRYABLE(e.status) || i >= delays.length) { e.retryable = RETRYABLE(e.status); throw e; }
      await wait(id, delays[i]);
    }
  }
}

function contextFor(id) {
  return DEPS[id].filter((k) => view[k]).map((k) => `[${k}]\n${clip(view[k], CLIP)}`).join('\n\n---\n\n');
}

async function step(id, idea, text, mode) {
  const d = await withRetry(id, () =>
    post('/api/' + id, { input: idea, context: contextFor(id), partial: text || undefined, mode }));
  let next;
  if (!text) next = d.output;
  else if (mode === 'continue' && d.anchored) next = text.trimEnd() + d.output;
  else next = text.trimEnd() + '\n\n' + d.output;
  return { text: next, finished: d.finished };
}

async function runAgent(j, id) {
  let text = j.partial[id] || '';
  let finished = false;
  let mode = text ? 'continue' : undefined;
  setState(id, 'run', 'Trabajando…');
  for (let n = j.rounds[id] || 0; n < MAX_ROUNDS && !finished; n++) {
    if (stopFlag) throw stopErr();
    const r = await step(id, j.idea, text, mode);
    text = r.text; finished = r.finished; mode = 'continue';
    j.partial[id] = text; j.rounds[id] = n + 1; view[id] = text;
    persist(j);
    paint(id, `Parte ${n + 1}…`);
  }
  j.results[id] = text; delete j.partial[id]; view[id] = text;
  persist(j);
  setState(id, 'done', 'Hecho');
  paint(id);
}

// ---------- equipo completo ----------
function readIdea() {
  const v = ideaEl.value.trim();
  if (!v) { ideaEl.focus(); return null; }
  return v;
}

async function pipeline() {
  lock(true); stopFlag = false; hideBanner(); finalEl.hidden = true;
  try {
    for (const id of ORDER) {
      if (!job.results[id]) await runAgent(job, id);
    }
    await finish();
  } catch (e) {
    for (const a of AGENTS) if (!job.results[a.id] && view[a.id]) setState(a.id, 'fail', 'Pausado');
    if (e.stopped) banner('Trabajo detenido. Tu avance está guardado.', [['Reanudar', resume], ['Descartar', discard]]);
    else if (e.retryable) scheduleResume();
    else banner(`Error: ${e.message}. Tu avance está guardado.`, [['Reintentar', resume], ['Descartar', discard]]);
  } finally { lock(false); }
}
function resume() { if (job && !busy) pipeline(); }

function runTeam() {
  const idea = readIdea();
  if (!idea || busy) return;
  view = {}; resetCards();
  job = { idea, results: {}, partial: {}, rounds: {}, auto: 0, persist: true, startedAt: Date.now() };
  persist(job);
  pipeline();
}

async function finish() {
  const sections = {};
  for (const id of ORDER) if (job.results[id]) sections[id] = job.results[id];
  await archive(job.idea, sections);
  lsDel(K.job); job = null;
  finalEl.hidden = false;
  finalEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

// ---------- un agente solo / ampliar ----------
async function runOne(id) {
  const idea = readIdea();
  if (!idea || busy) return;
  lock(true); stopFlag = false;
  try {
    const j = { idea, results: {}, partial: {}, rounds: {}, persist: false };
    view[id] = ''; await runAgent(j, id);
  } catch (e) { setState(id, 'fail', e.stopped ? 'Detenido' : 'Error'); if (!e.stopped) cards[id].out.textContent += `\n\n[${e.message}]`; }
  finally { lock(false); }
}

async function expand(id) {
  const idea = readIdea();
  if (!idea || busy || !view[id]) return;
  lock(true); stopFlag = false;
  try {
    setState(id, 'run', 'Ampliando…');
    let r = await step(id, idea, view[id], 'expand');
    view[id] = r.text; paint(id, 'Ampliando…');
    for (let n = 0; !r.finished && n < 4; n++) {
      if (stopFlag) throw stopErr();
      r = await step(id, idea, view[id], 'continue');
      view[id] = r.text; paint(id, 'Ampliando…');
    }
    setState(id, 'done', 'Hecho'); paint(id);
  } catch (e) { setState(id, 'fail', e.stopped ? 'Detenido' : 'Error'); }
  finally { lock(false); }
}

// ---------- Archivista + biblioteca ----------
function buildMd(d) {
  let md = `# ${d.title}\n\n> Guardado: ${new Date(d.createdAt).toLocaleString('es')}\n> Idea original: ${d.idea}\n`;
  for (const id of ORDER) if (d.sections[id]) md += `\n\n---\n\n# Parte · ${NAME[id]}\n\n${d.sections[id]}\n`;
  return md;
}

function saveLocal(doc) {
  const chars = Object.values(doc.sections).reduce((n, s) => n + s.length, 0);
  const ok = lsSet(K.doc + doc.id, JSON.stringify(doc));
  if (!ok) return false;
  const idx = parse(lsGet(K.idx), []).filter((i) => i.id !== doc.id);
  idx.push({ id: doc.id, title: doc.title, tags: doc.tags, createdAt: doc.createdAt, chars, server: doc.server });
  lsSet(K.idx, JSON.stringify(idx));
  return true;
}

async function archive(idea, sections) {
  const c = cards.archivist;
  setState('archivist', 'run', 'Guardando…');
  c.out.textContent = 'Creando título y etiquetas, y guardando…';
  let meta = {}, note = '';
  try { meta = await post('/api/archivist', { owner: owner(), idea, sections }); }
  catch (e) { note = ` (Archivista del servidor no disponible: ${e.message})`; }
  const doc = {
    id: meta.id || 'local' + Date.now().toString(36),
    title: meta.title || idea.slice(0, 60), tags: meta.tags || [], idea, sections,
    createdAt: meta.createdAt || Date.now(), server: !!meta.saved,
  };
  const okLocal = saveLocal(doc);
  const where = [okLocal && 'este navegador', doc.server && 'el servidor'].filter(Boolean).join(' y ');
  if (where) {
    setState('archivist', 'done', 'Guardado');
    c.out.textContent = `«${doc.title}»\nGuardado en ${where}.${note}` + (okLocal ? '' : '\n');
  } else {
    setState('archivist', 'fail', 'Sin guardar');
    c.out.textContent = `No se pudo guardar (almacenamiento lleno).${note}\nDescarga el .md desde la biblioteca.`;
  }
  if (!okLocal && !doc.server) downloadMd(doc);
  renderLibrary();
}

function allItems() {
  const local = parse(lsGet(K.idx), []);
  const ids = new Set(local.map((i) => i.id));
  const rem = remote.filter((i) => !ids.has(i.id)).map((i) => ({ ...i, server: true }));
  return [...local, ...rem].sort((a, b) => b.createdAt - a.createdAt);
}

async function getDoc(item) {
  const local = parse(lsGet(K.doc + item.id), null);
  if (local) return local;
  const r = await post('/api/library', { owner: owner(), action: 'get', id: item.id });
  return r.doc;
}

function downloadMd(doc) {
  const slug = doc.title.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'prompt';
  const url = URL.createObjectURL(new Blob([buildMd(doc)], { type: 'text/markdown;charset=utf-8' }));
  const a = el('a'); a.href = url; a.download = `${slug}.md`;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function renderLibrary() {
  libEl.replaceChildren();
  const items = allItems();
  if (!items.length) { libEl.append(el('li', 'muted small', 'Todavía no hay prompts guardados.')); return; }
  for (const it of items) {
    const li = el('li', 'lib-item');
    const info = el('div');
    info.append(el('div', 't', it.title));
    const sub = el('div', 's', `${new Date(it.createdAt).toLocaleString('es')} · ${fmt.format(it.chars || 0)} caracteres${it.server ? ' · en servidor' : ''}`);
    info.append(sub);
    const tags = el('div');
    for (const t of it.tags || []) tags.append(el('span', 'tag', t));
    info.append(tags);
    const act = el('div', 'actions');
    const open = el('button', 'btn', 'Abrir'), dl = el('button', 'btn', 'Descargar .md'), del = el('button', 'btn', 'Borrar');
    for (const b of [open, dl, del]) b.type = 'button';
    open.addEventListener('click', async () => {
      try { const d = await getDoc(it); viewerTitle.textContent = d.title; viewerEl.textContent = buildMd(d); viewerWrap.hidden = false; viewerWrap.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }
      catch (e) { banner('No se pudo abrir: ' + e.message, [['Cerrar', hideBanner]]); }
    });
    dl.addEventListener('click', async () => { try { downloadMd(await getDoc(it)); } catch (e) { banner('No se pudo descargar: ' + e.message, [['Cerrar', hideBanner]]); } });
    del.addEventListener('click', async () => {
      if (!confirm('¿Borrar este prompt?')) return;
      lsDel(K.doc + it.id);
      lsSet(K.idx, JSON.stringify(parse(lsGet(K.idx), []).filter((i) => i.id !== it.id)));
      if (it.server) { try { await post('/api/library', { owner: owner(), action: 'delete', id: it.id }); } catch {} }
      remote = remote.filter((i) => i.id !== it.id);
      renderLibrary();
    });
    act.append(open, dl, del);
    li.append(info, act);
    libEl.append(li);
  }
}

async function loadRemote() {
  if (!serverArchive) return;
  try { remote = (await post('/api/library', { owner: owner(), action: 'list' })).items || []; renderLibrary(); } catch {}
}

// ---------- arranque ----------
async function checkHealth() {
  const box = $('status'), txt = $('status-text');
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    if (!r.ok) throw new Error();
    const h = await r.json();
    serverArchive = !!h.archive;
    box.className = 'status ok';
    txt.textContent = `En línea · 6 agentes · ${h.archive ? 'guardado en servidor' : 'guardado local'}`;
  } catch { box.className = 'status down'; txt.textContent = 'Sin conexión'; }
}

function restoreJob() {
  const j = parse(lsGet(K.job), null);
  if (!j || !j.idea) return;
  job = { ...j, persist: true };
  ideaEl.value = j.idea; countEl.textContent = `${j.idea.length} / 6000`;
  view = { ...j.results, ...j.partial };
  for (const id of ORDER) if (view[id]) { paint(id); setState(id, j.results[id] ? 'done' : 'fail', j.results[id] ? 'Hecho' : 'Pausado'); }
  banner('Tienes un trabajo sin terminar. Tu avance está guardado.', [['Reanudar', resume], ['Descartar', discard]]);
}

ideaEl.addEventListener('input', () => (countEl.textContent = `${ideaEl.value.length} / 6000`));
teamBtn.addEventListener('click', runTeam);
stopBtn.addEventListener('click', () => { stopFlag = true; stopBtn.disabled = true; setTimeout(() => (stopBtn.disabled = false), 1500); });
saveBtn.addEventListener('click', async () => {
  const idea = ideaEl.value.trim() || 'Sin título';
  const sections = {};
  for (const id of ORDER) if (view[id]) sections[id] = view[id];
  if (!Object.keys(sections).length || busy) return;
  await archive(idea, sections);
});
$('viewer-close').addEventListener('click', () => (viewerWrap.hidden = true));
$('copy-code').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(owner()); banner('Código copiado. Guárdalo en un lugar seguro: da acceso a tu biblioteca.', [['Cerrar', hideBanner]]); } catch {}
});
$('use-code').addEventListener('click', async () => {
  const c = (prompt('Pega tu código de biblioteca:') || '').trim().toLowerCase();
  if (!/^[a-f0-9]{32,64}$/.test(c)) return;
  lsSet(K.owner, c); remote = []; await loadRemote(); renderLibrary();
});

buildCards();
renderLibrary();
checkHealth().then(loadRemote);
restoreJob();
setInterval(checkHealth, 60000);
