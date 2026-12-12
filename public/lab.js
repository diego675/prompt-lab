// Laboratorio: el equipo de agentes, el visor del documento y el prompt final.
import { $, el, icon, btn, fmt, lsGet, lsSet, lsDel, parse, words, tokens, clip, clock, stopErr, RETRYABLE, toast, copyText, post, owner, emit, on, go, shared, printNode } from './util.js';
import { renderMd, chaptersOf, chapterBlocks, outlineOf, extractFinal } from './md.js';
import { AGENTS, TEMPLATES } from './data.js';
import { saveDoc, downloadMd, renderLibrary } from './library.js';
import { saveMyTemplate } from './templates.js';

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
const K = { job: 'pl_job', set: 'pl_settings' };

const S = {
  view: {}, st: {}, sel: 'analyst', follow: true, raw: false, job: null, busy: false,
  stop: false, ctl: null, timer: null, tick: null, t0: 0, arc: '', title: '', lastDoc: null,
};
const nodes = {};

/* ───────────── ajustes ───────────── */
const getSettings = () => ({
  depth: document.querySelector('input[name="depth"]:checked')?.value || 'bible',
  target: $('target').value, lang: $('lang').value,
});
function applySettings(s) {
  if (!s) return;
  const r = document.querySelector(`input[name="depth"][value="${s.depth}"]`);
  if (r) r.checked = true;
  if (s.target) $('target').value = s.target;
  if (s.lang) $('lang').value = s.lang;
  $('depth-note').textContent = DEPTH_NOTE[getSettings().depth];
}
function saveSettings() { lsSet(K.set, JSON.stringify(getSettings())); $('depth-note').textContent = DEPTH_NOTE[getSettings().depth]; emit('settings-changed', getSettings()); }

/* ───────────── riel de agentes ───────────── */
function buildRail() {
  const rail = $('rail');
  AGENTS.forEach((a) => {
    const li = el('li');
    const b = el('button', 'node'); b.type = 'button';
    const marker = el('span', 'marker'); marker.append(icon(a.icon));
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
const markCurrent = () => { for (const a of AGENTS) nodes[a.id].b.setAttribute('aria-current', String(a.id === S.sel)); };

function setStatus(id, s) { S.st[id] = s; updateNode(id); }
function updateNode(id) {
  const A = AG[id], n = nodes[id], s = S.st[id] || 'idle';
  const c = A.chapters ? chaptersOf(S.view[id] || '') : 0;
  n.b.dataset.s = s;
  n.state.textContent = { idle: 'En espera', run: A.chapters ? `Cap. ${c} de ${A.chapters}` : 'Guardando', done: 'Listo', partial: `${c} de ${A.chapters}`, fail: 'Pausado' }[s];
  n.marker.replaceChildren(icon(s === 'done' ? 'check' : s === 'fail' ? 'close' : A.icon));
  n.fill.style.width = (s === 'done' ? 100 : A.chapters ? Math.min(100, Math.round((c / A.chapters) * 100)) : s === 'run' ? 50 : 0) + '%';
}
function resetAll() {
  S.view = {}; S.st = {}; S.arc = ''; S.title = '';
  for (const a of AGENTS) updateNode(a.id);
  $('final').hidden = true; shared.finalPrompt = '';
  paintViewer(); updateMeta();
}

/* ───────────── visor ───────────── */
function paintViewer() {
  const A = AG[S.sel], body = $('v-body');
  const t = S.view[S.sel] || '';
  $('v-title').textContent = A.name;
  $('v-icon').replaceChildren(icon(A.icon));
  $('v-meta').textContent = A.id === 'archivist'
    ? 'Guarda el documento al terminar el equipo.'
    : t ? `${fmt.format(words(t))} palabras, ${fmt.format(t.length)} caracteres, capítulo ${chaptersOf(t)} de ${A.chapters}` : 'Sin resultado todavía.';
  const keep = body.scrollTop;
  body.classList.toggle('raw', S.raw && A.id !== 'archivist');
  if (A.id === 'archivist') body.replaceChildren(el('p', 'empty', S.arc || 'El archivista se activa solo cuando el equipo termina.'));
  else if (!t) body.replaceChildren(el('p', 'empty', 'Aquí aparecerá el documento de este agente. Escribe tu idea arriba y toca Crear prompt.'));
  else if (S.raw) body.textContent = t;
  else renderMd(body, t, (x) => copyText(x));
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
  S.ctl = new AbortController();
  const d = await withRetry(id, () => post('/api/' + id, body, S.ctl.signal));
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
  emit('busy', v);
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
  shared.idea = idea;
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
  for (const [label, fn] of buttons) b.append(btn(label, { cls: 'btn small', onclick: fn }));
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
  const text = extractFinal(S.view.optimizer || '');
  if (!text) { $('final').hidden = true; shared.finalPrompt = ''; return; }
  shared.finalPrompt = text;
  $('final-pre').textContent = text;
  const vars = new Set([...text.matchAll(/\[([^\[\]\n]{2,60})\]/g)].map((m) => m[1]));
  $('final-meta').textContent = `${fmt.format(words(text))} palabras, unos ${fmt.format(tokens(text))} tokens, ${vars.size} variables.`;
  $('final-vars').hidden = !vars.size;
  $('final').hidden = false;
}

/* ───────────── archivista ───────────── */
async function archive(idea, sections) {
  setStatus('archivist', 'run');
  S.arc = 'Creando título y etiquetas, y guardando.'; if (S.sel === 'archivist') paintViewer();
  let meta = {}, note = '';
  try { S.ctl = new AbortController(); meta = await post('/api/archivist', { owner: owner(), idea, sections }, S.ctl.signal); }
  catch (e) { if (e.stopped) throw e; note = ` El archivista del servidor no respondió (${e.message}).`; }
  const doc = {
    id: meta.id || 'local' + Date.now().toString(36),
    title: meta.title || idea.slice(0, 60), tags: meta.tags || [], idea, sections,
    createdAt: meta.createdAt || Date.now(), server: !!meta.saved,
  };
  S.title = doc.title; S.lastDoc = doc;
  const okLocal = saveDoc(doc);
  const where = [okLocal && 'este navegador', doc.server && 'el servidor'].filter(Boolean).join(' y ');
  if (where) { setStatus('archivist', 'done'); S.arc = `«${doc.title}» quedó guardado en ${where}.${note}`; }
  else { setStatus('archivist', 'fail'); S.arc = `No se pudo guardar: el almacenamiento está lleno.${note} Descarga el archivo .md.`; downloadMd(doc); }
  if (S.sel === 'archivist') paintViewer();
  renderLibrary();
}

/* ───────────── arranque ───────────── */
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

function buildQuick() {
  const box = $('quick');
  const pool = [...TEMPLATES].sort(() => Math.random() - 0.5).slice(0, 4);
  for (const t of pool) {
    const c = el('button', 'chip', t.title); c.type = 'button';
    c.addEventListener('click', () => { $('idea').value = t.idea; $('count').textContent = `${t.idea.length} de 6000`; $('idea').focus(); });
    box.append(c);
  }
}

export function initLab() {
  buildRail(); buildQuick();
  applySettings(parse(lsGet(K.set), null) || { depth: 'bible', target: 'any', lang: 'es' });
  paintViewer();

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
  $('save-tpl').addEventListener('click', () => {
    const idea = $('idea').value.trim();
    if (!idea) { toast('Escribe primero una idea para guardarla.'); return; }
    const title = (prompt('Nombre de la plantilla:', idea.slice(0, 40)) || '').trim();
    if (!title) return;
    saveMyTemplate({ title: title.slice(0, 60), idea, settings: getSettings() });
    toast('Plantilla guardada en Plantillas');
  });
  $('v-run').addEventListener('click', runOne);
  $('v-more').addEventListener('click', expand);
  $('v-copy').addEventListener('click', () => copyText(S.view[S.sel] || '', 'Documento copiado'));
  $('v-fmt').addEventListener('click', () => { S.raw = false; paintViewer(); });
  $('v-raw').addEventListener('click', () => { S.raw = true; paintViewer(); });
  $('v-body').addEventListener('wheel', () => { S.follow = false; }, { passive: true });
  $('v-body').addEventListener('touchmove', () => { S.follow = false; }, { passive: true });

  $('final-copy').addEventListener('click', () => copyText(shared.finalPrompt, 'Prompt final copiado'));
  $('final-dl').addEventListener('click', () => {
    const sections = {};
    for (const id of ORDER) if (S.view[id]) sections[id] = S.view[id];
    downloadMd({ title: S.title || $('idea').value.trim().slice(0, 60) || 'prompt', idea: $('idea').value.trim(), sections, createdAt: Date.now() });
  });
  $('final-print').addEventListener('click', () => printNode((a) => {
    a.append(el('h1', '', S.title || 'Prompt final'));
    const pre = el('pre'); pre.textContent = shared.finalPrompt; a.append(pre);
  }));
  $('final-vars').addEventListener('click', () => { emit('opentool', { id: 'vars', values: { prompt: shared.finalPrompt } }); go('tools'); });
  $('final-test').addEventListener('click', () => { emit('opentool', { id: 'run', values: { prompt: shared.finalPrompt } }); go('tools'); });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && !$('view-lab').hidden) { e.preventDefault(); runTeam(); }
  });
  on('useidea', ({ idea, settings }) => {
    if (idea) { $('idea').value = idea; $('count').textContent = `${idea.length} de 6000`; }
    if (settings) { applySettings(settings); lsSet(K.set, JSON.stringify(getSettings())); }
    setTimeout(() => $('idea').focus(), 50);
  });
  on('applysettings', () => applySettings(parse(lsGet(K.set), null)));
  restoreJob();
}
