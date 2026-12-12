// Herramientas rápidas: una llamada, un resultado. Funcionan solas o encadenadas.
import { $, el, icon, btn, tokens, words, fmt, post, toast, copyText, on, shared, usageNow } from './util.js';
import { renderMd, firstFence } from './md.js';

const TOOLS = [
  { id: 'improve', icon: 'wand', name: 'Mejorar', desc: 'Reescribe tu prompt con rol, formato, reglas y casos límite.' },
  { id: 'audit', icon: 'shield', name: 'Auditar', desc: 'Puntúa claridad, riesgos y ambigüedades con correcciones.' },
  { id: 'shorten', icon: 'compress', name: 'Acortar', desc: 'Reduce tokens sin perder las reglas importantes.' },
  { id: 'translate', icon: 'globe', name: 'Traducir', desc: 'Traduce el prompt y adapta ejemplos al idioma.', lang: true },
  { id: 'variants', icon: 'branch', name: 'Variantes', desc: 'Tres versiones con estilos distintos para comparar.' },
  { id: 'run', icon: 'play', name: 'Simulador', desc: 'Usa tu prompt como instrucción y prueba una entrada real.', input: true },
  { id: 'vars', icon: 'braces', name: 'Variables', desc: 'Detecta los [CAMPOS] y los rellena sin gastar API.', local: true },
];
const S = { id: 'improve', busy: false, ctl: null, out: '' };
let ui = {};

function field(label, node, id) {
  const w = el('div', 'select'); const l = el('label', '', label); l.htmlFor = id; node.id = id; w.append(l, node); return w;
}
function sel(opts) { const s = el('select'); for (const [v, l] of opts) { const o = el('option', '', l); o.value = v; s.append(o); } return s; }

const tool = () => TOOLS.find((t) => t.id === S.id);

function meter() {
  const t = ui.prompt.value;
  ui.meter.textContent = `${fmt.format(words(t))} palabras, unos ${fmt.format(tokens(t))} tokens`;
  if (S.id === 'vars') paintVars();
}

function pick(id) {
  S.id = id;
  const t = tool();
  ui.list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === id)));
  ui.title.textContent = t.name; ui.desc.textContent = t.desc;
  ui.langW.hidden = !t.lang; ui.inputW.hidden = !t.input; ui.targetW.hidden = !!t.local;
  ui.vars.hidden = id !== 'vars'; ui.go.hidden = !!t.local;
  ui.go.querySelector('span').textContent = id === 'run' ? 'Probar' : 'Ejecutar';
  ui.out.replaceChildren(el('p', 'empty', t.local ? 'Los campos entre corchetes aparecen abajo.' : 'El resultado aparecerá aquí.'));
  ui.outBar.hidden = true; S.out = '';
  meter();
}

function paintVars() {
  const names = [...new Set([...ui.prompt.value.matchAll(/\[([^\[\]\n]{2,60})\]/g)].map((m) => m[1]))];
  ui.vars.replaceChildren();
  if (!names.length) { ui.vars.append(el('p', 'muted', 'No encontré campos entre corchetes, por ejemplo [NOMBRE DEL CLIENTE].')); ui.filled = null; return; }
  const inputs = {};
  for (const n of names) {
    const w = el('div', 'select'); const l = el('label', '', n); const i = el('input', 'search'); i.id = 'var-' + n.replace(/\W+/g, '_'); l.htmlFor = i.id;
    i.addEventListener('input', build); inputs[n] = i; w.append(l, i); ui.vars.append(w);
  }
  const res = el('div', 'btns');
  res.append(btn('Copiar con valores', { icon: 'copy', cls: 'btn primary', onclick: () => copyText(build(), 'Prompt con valores copiado') }));
  ui.vars.append(res);
  function build() {
    let t = ui.prompt.value;
    for (const [n, i] of Object.entries(inputs)) if (i.value) t = t.split(`[${n}]`).join(i.value);
    S.out = t; return t;
  }
}

function showOut(text) {
  S.out = text;
  renderMd(ui.out, text, (x) => copyText(x));
  ui.outBar.hidden = false;
  ui.outMeta.textContent = `${fmt.format(words(text))} palabras, unos ${fmt.format(tokens(text))} tokens`;
  ui.apply.disabled = !firstFence(text);
}

async function runTool() {
  const t = tool(), prompt = ui.prompt.value.trim();
  if (!prompt) { ui.prompt.focus(); toast('Escribe o pega un prompt primero.'); return; }
  if (t.input && !ui.input.value.trim()) { ui.input.focus(); toast('Escribe la entrada de prueba.'); return; }
  if (S.busy) { S.ctl?.abort(); return; }
  S.busy = true; S.ctl = new AbortController();
  ui.go.querySelector('span').textContent = 'Detener';
  ui.out.replaceChildren(el('p', 'empty', 'Trabajando…'));
  const body = { tool: t.id, prompt, target: ui.target.value, lang: ui.lang.value };
  if (t.input) body.input = ui.input.value.trim();
  try {
    let d;
    for (let i = 0; ; i++) {
      try { d = await post('/api/tools', body, S.ctl.signal); break; }
      catch (e) { if (e.stopped || ![429, 503, 504].includes(e.status) || i >= 2) throw e; await new Promise((r) => setTimeout(r, 4000 * (i + 1))); }
    }
    showOut(d.output + (d.finished === false ? '\n\n> La respuesta se cortó por el límite de longitud. Pide menos o acorta el prompt.' : ''));
  } catch (e) {
    ui.out.replaceChildren(el('p', 'empty', e.stopped ? 'Detenido.' : `No se pudo completar: ${e.message}`));
  } finally { S.busy = false; ui.go.querySelector('span').textContent = t.id === 'run' ? 'Probar' : 'Ejecutar'; }
}

export function openTool(id, values = {}) {
  if (TOOLS.some((t) => t.id === id)) pick(id);
  if (values.prompt != null) ui.prompt.value = values.prompt;
  meter();
}

export function initTools(root) {
  const head = el('header', 'view-head');
  const t = el('div'); t.append(el('h1', 'vh', 'Herramientas'), el('p', 'muted', 'Respuestas rápidas sobre un prompt que ya tienes. Cada una usa una sola llamada.'));
  head.append(t); root.append(head);

  const lay = el('div', 'tools-lay');
  ui.list = el('div', 'tool-list'); ui.list.setAttribute('role', 'group'); ui.list.setAttribute('aria-label', 'Herramientas');
  for (const x of TOOLS) {
    const b = el('button', 'tool-btn'); b.type = 'button'; b.dataset.id = x.id;
    b.append(icon(x.icon), el('span', '', x.name));
    b.addEventListener('click', () => pick(x.id)); ui.list.append(b);
  }
  const panel = el('section', 'panel');
  ui.title = el('h2'); ui.desc = el('p', 'muted');
  ui.prompt = el('textarea'); ui.prompt.rows = 9; ui.prompt.maxLength = 20000; ui.prompt.placeholder = 'Pega aquí tu prompt, o toma el último prompt final del laboratorio.';
  ui.prompt.setAttribute('aria-label', 'Prompt');
  ui.prompt.addEventListener('input', meter);
  ui.meter = el('span', 'count');
  const row = el('div', 'field-head'); row.append(el('label', '', 'Tu prompt'), ui.meter); row.firstChild.htmlFor = 'tool-prompt'; ui.prompt.id = 'tool-prompt';
  const fromLab = btn('Usar el prompt final del laboratorio', { icon: 'flask', cls: 'btn small', onclick: () => { if (!shared.finalPrompt) { toast('Todavía no hay prompt final. Créalo en el laboratorio.'); return; } ui.prompt.value = shared.finalPrompt; meter(); } });
  ui.inputW = el('div'); ui.input = el('textarea'); ui.input.rows = 3; ui.input.maxLength = 6000; ui.input.placeholder = 'Mensaje del usuario con el que quieres probar el prompt.';
  ui.input.id = 'tool-input'; const il = el('label', '', 'Entrada de prueba'); il.htmlFor = 'tool-input'; ui.inputW.append(il, ui.input);
  const opts = el('div', 'params two');
  ui.target = sel([['any', 'Cualquiera'], ['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['gemini', 'Gemini'], ['open', 'Código abierto']]);
  ui.lang = sel([['es', 'Español'], ['en', 'Inglés'], ['pt', 'Portugués'], ['fr', 'Francés'], ['de', 'Alemán'], ['it', 'Italiano']]);
  ui.targetW = field('Modelo destino', ui.target, 'tool-target'); ui.langW = field('Idioma', ui.lang, 'tool-lang');
  opts.append(ui.targetW, ui.langW);
  ui.go = btn('Ejecutar', { icon: 'play', cls: 'btn primary', onclick: runTool });
  ui.vars = el('div', 'vars');
  const acts = el('div', 'btns'); acts.append(ui.go, fromLab);

  ui.out = el('div', 'doc tool-out'); ui.out.tabIndex = 0;
  ui.outBar = el('div', 'out-bar'); ui.outMeta = el('span', 'count');
  ui.apply = btn('Usar como mi prompt', { icon: 'edit', cls: 'btn small', onclick: () => { const f = firstFence(S.out); if (f) { ui.prompt.value = f; meter(); toast('Resultado cargado como tu prompt. Puedes encadenar otra herramienta.'); } } });
  ui.outBar.append(ui.outMeta, btn('Copiar todo', { icon: 'copy', cls: 'btn small', onclick: () => copyText(S.out) }), ui.apply);

  panel.append(ui.title, ui.desc, row, ui.prompt, ui.inputW, opts, acts, ui.vars, ui.outBar, ui.out);
  lay.append(ui.list, panel); root.append(lay);
  on('opentool', ({ id, values }) => openTool(id, values));
  pick('improve');
}
