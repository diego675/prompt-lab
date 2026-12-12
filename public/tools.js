// Herramientas rápidas: una llamada, un resultado. Funcionan solas o encadenadas.
import { $, el, icon, btn, tokens, words, fmt, post, toast, copyText, on, shared, usageNow } from './util.js';
import { renderMd, firstFence } from './md.js';

export const TOOLS = [
  { id: 'express', icon: 'flask', name: 'Express', desc: 'Escribe solo la idea. Una sola llamada la convierte en un prompt completo, más rápido que el equipo.' },
  { id: 'improve', icon: 'wand', name: 'Mejorar', desc: 'Reescribe tu prompt con rol, formato, reglas y casos límite.' },
  { id: 'audit', icon: 'shield', name: 'Auditar', desc: 'Puntúa claridad, riesgos y ambigüedades con correcciones.' },
  { id: 'shorten', icon: 'compress', name: 'Acortar', desc: 'Reduce tokens sin perder las reglas importantes.' },
  { id: 'translate', icon: 'globe', name: 'Traducir', desc: 'Traduce el prompt y adapta ejemplos al idioma.', lang: true },
  { id: 'variants', icon: 'branch', name: 'Variantes', desc: 'Tres versiones con estilos distintos para comparar.' },
  { id: 'run', icon: 'play', name: 'Simulador', desc: 'Usa tu prompt como instrucción y prueba una entrada real.', input: true },
  { id: 'score', icon: 'pulse', name: 'Medidor', desc: 'Puntúa tu prompt de 0 a 100 con 11 criterios. Funciona en tu navegador, sin gastar API.', local: true },
  { id: 'diff', icon: 'edit', name: 'Comparar', desc: 'Pega dos versiones y mira línea por línea qué cambió.', local: true, input: true, inputLabel: 'Prompt B (la versión nueva)' },
  { id: 'vars', icon: 'braces', name: 'Variables', desc: 'Detecta los [CAMPOS] y los rellena sin gastar API.', local: true },
];
const S = { id: 'express', busy: false, ctl: null, out: '' };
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
  if (S.id === 'score') paintScore();
  if (S.id === 'diff') paintDiff();
}

function pick(id) {
  S.id = id;
  const t = tool();
  ui.list.querySelectorAll('button').forEach((b) => b.setAttribute('aria-current', String(b.dataset.id === id)));
  ui.title.textContent = t.name; ui.desc.textContent = t.desc;
  ui.langW.hidden = !t.lang; ui.inputW.hidden = !t.input; ui.targetW.hidden = !!t.local;
  ui.vars.hidden = id !== 'vars'; ui.local.hidden = !['score', 'diff'].includes(id); ui.go.hidden = !!t.local;
  ui.inputLabel.textContent = t.inputLabel || 'Entrada de prueba';
  ui.go.querySelector('span').textContent = id === 'run' ? 'Probar' : id === 'express' ? 'Crear prompt' : 'Ejecutar';
  ui.out.replaceChildren(el('p', 'empty', t.local ? 'El resultado aparece arriba, en este mismo panel.' : 'El resultado aparecerá aquí.'));
  ui.out.hidden = !!t.local;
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
  if (t.input && !t.local && !ui.input.value.trim()) { ui.input.focus(); toast('Escribe la entrada de prueba.'); return; }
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

const CHECKS = [
  ['Define un rol', /\b(eres|act[uú]a como|tu rol|you are|act as)\b/i, 10, 'Empieza con «Eres un…» y la especialidad.'],
  ['Objetivo claro', /\b(objetivo|tu tarea|tu misi[oó]n|goal|task|debes)\b/i, 10, 'Di en una frase qué debe lograr.'],
  ['Da contexto', /\b(contexto|audiencia|p[uú]blico|usuario|context|audience)\b/i, 10, 'Explica para quién es y en qué situación.'],
  ['Método paso a paso', /(\b(paso|m[eé]todo|proceso|step|first|primero)\b|^\s*1[.)]\s)/im, 10, 'Numera los pasos que debe seguir.'],
  ['Reglas y límites', /\b(regla|restricci|nunca|siempre|no debes|prohibido|must|never|always)\b/i, 10, 'Añade qué debe y qué nunca debe hacer.'],
  ['Formato de salida', /\b(formato|salida|output|json|tabla|markdown|secciones|estructura)\b/i, 15, 'Define exactamente cómo debe ser la respuesta.'],
  ['Incluye ejemplos', /\b(ejemplo|example|entrada:|input:|salida:)\b/i, 10, 'Agrega al menos un ejemplo de entrada y salida.'],
  ['Datos que faltan', /\b(si falta|si no|ambig|aclara|pregunta|missing|unclear|no inventes)\b/i, 10, 'Indica qué hacer si falta información.'],
  ['Autoverificación', /\b(verifica|revisa|comprueba|antes de responder|self-check|checklist)\b/i, 5, 'Pide que revise su respuesta antes de enviarla.'],
  ['Usa variables', /\[[^\[\]\n]{2,60}\]/, 5, 'Usa [CAMPOS] para lo que cambia en cada uso.'],
  ['Largo suficiente', null, 5, 'Un prompt profesional suele tener más de 150 palabras.'],
];
function paintScore() {
  const text = ui.prompt.value, box = ui.local;
  box.replaceChildren();
  if (!text.trim()) { box.append(el('p', 'muted', 'Pega un prompt arriba y el medidor lo puntúa al instante.')); return; }
  let total = 0; const list = el('ul', 'checks');
  for (const [name, re, pts, tip] of CHECKS) {
    const ok = re ? re.test(text) : words(text) >= 150;
    if (ok) total += pts;
    const li = el('li', ok ? 'ok' : 'no');
    li.append(icon(ok ? 'check' : 'close'), el('b', '', name), el('span', 'muted', ok ? `+${pts}` : tip));
    list.append(li);
  }
  const head = el('div', 'score');
  head.append(el('strong', '', String(total)), el('span', '', total >= 85 ? 'Excelente' : total >= 60 ? 'Bueno, mejorable' : total >= 35 ? 'Básico' : 'Muy débil'));
  const bar = el('div', 'meterbar'); const f = el('i'); f.style.width = total + '%'; bar.append(f);
  box.append(head, bar, list);
}
function paintDiff() {
  const a = ui.prompt.value.split('\n'), b = ui.input.value.split('\n'), box = ui.local;
  box.replaceChildren();
  if (!ui.prompt.value.trim() || !ui.input.value.trim()) { box.append(el('p', 'muted', 'Escribe la versión A arriba y la versión B en el segundo cuadro.')); return; }
  if (a.length > 500 || b.length > 500) { box.append(el('p', 'muted', 'Son demasiadas líneas para comparar aquí. Usa textos de menos de 500 líneas.')); return; }
  const n = a.length, m = b.length, L = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) L[i][j] = a[i] === b[j] ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1]);
  const out = []; let i = 0, j = 0, add = 0, del = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[i] === b[j]) { out.push(['same', a[i]]); i++; j++; }
    else if (j < m && (i === n || L[i][j + 1] >= L[i + 1][j])) { out.push(['add', b[j]]); j++; add++; }
    else { out.push(['del', a[i]]); i++; del++; }
  }
  const sum = el('p', 'muted', `${add} líneas añadidas, ${del} líneas quitadas.`);
  const pre = el('div', 'diff');
  for (const [k, line] of out) { const r = el('div', 'd-' + k); r.append(el('span', 'mk', k === 'add' ? '+' : k === 'del' ? '-' : ' '), el('span', '', line || ' ')); pre.append(r); }
  box.append(sum, pre);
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
  ui.input.id = 'tool-input'; const il = el('label', '', 'Entrada de prueba'); il.htmlFor = 'tool-input'; ui.inputLabel = il; ui.input.addEventListener('input', () => { if (S.id === 'diff') paintDiff(); }); ui.inputW.append(il, ui.input);
  const opts = el('div', 'params two');
  ui.target = sel([['any', 'Cualquiera'], ['chatgpt', 'ChatGPT'], ['claude', 'Claude'], ['gemini', 'Gemini'], ['open', 'Código abierto']]);
  ui.lang = sel([['es', 'Español'], ['en', 'Inglés'], ['pt', 'Portugués'], ['fr', 'Francés'], ['de', 'Alemán'], ['it', 'Italiano']]);
  ui.targetW = field('Modelo destino', ui.target, 'tool-target'); ui.langW = field('Idioma', ui.lang, 'tool-lang');
  opts.append(ui.targetW, ui.langW);
  ui.go = btn('Ejecutar', { icon: 'play', cls: 'btn primary', onclick: runTool });
  ui.vars = el('div', 'vars'); ui.local = el('div', 'local');
  const acts = el('div', 'btns'); acts.append(ui.go, fromLab);

  ui.out = el('div', 'doc tool-out'); ui.out.tabIndex = 0;
  ui.outBar = el('div', 'out-bar'); ui.outMeta = el('span', 'count');
  ui.apply = btn('Usar como mi prompt', { icon: 'edit', cls: 'btn small', onclick: () => { const f = firstFence(S.out); if (f) { ui.prompt.value = f; meter(); toast('Resultado cargado como tu prompt. Puedes encadenar otra herramienta.'); } } });
  ui.outBar.append(ui.outMeta, btn('Copiar todo', { icon: 'copy', cls: 'btn small', onclick: () => copyText(S.out) }), ui.apply);

  panel.append(ui.title, ui.desc, row, ui.prompt, ui.inputW, opts, acts, ui.vars, ui.local, ui.outBar, ui.out);
  lay.append(ui.list, panel); root.append(lay);
  on('opentool', ({ id, values }) => openTool(id, values));
  pick('express');
}
