// Buscador rápido (Ctrl o ⌘ + K): ir a una sección, abrir una herramienta o ejecutar una acción.
import { $, el, icon, go, emit, lsSet, copyText, toast, shared } from './util.js';
import { TOOLS, openTool } from './tools.js';
import { applyTheme, getTheme } from './settings.js';

const PAGES = [['home', 'Inicio', 'flask'], ['lab', 'Laboratorio', 'flask'], ['templates', 'Plantillas', 'template'], ['tools', 'Herramientas', 'tools'], ['library', 'Biblioteca', 'library'], ['api', 'API', 'api'], ['settings', 'Ajustes', 'settings'], ['status', 'Estado del sistema', 'pulse']];
let items = [], shown = [], sel = 0;

function build(sea) {
  items = [
    ...PAGES.map(([id, label, ic]) => ({ label: 'Ir a ' + label, hint: 'Sección', ic, run: () => go(id) })),
    ...TOOLS.map((t) => ({ label: t.name, hint: 'Herramienta', ic: t.icon, run: () => { go('tools'); openTool(t.id); } })),
    { label: 'Cambiar entre tema claro y oscuro', hint: 'Acción', ic: 'moon', run: () => { const n = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; lsSet('pl_theme', n); applyTheme(n); sea?.refreshTheme(); } },
    { label: 'Copiar el último prompt final', hint: 'Acción', ic: 'copy', run: () => (shared.finalPrompt ? copyText(shared.finalPrompt, 'Prompt final copiado') : toast('Todavía no hay prompt final.')) },
    { label: 'Escribir una idea nueva', hint: 'Acción', ic: 'plus', run: () => { go('lab'); setTimeout(() => $('idea').focus(), 80); } },
  ];
}
function paint() {
  const q = $('pal-q').value.trim().toLowerCase();
  shown = items.filter((i) => !q || (i.label + ' ' + i.hint).toLowerCase().includes(q));
  sel = Math.min(sel, Math.max(0, shown.length - 1));
  const ul = $('pal-list'); ul.replaceChildren();
  if (!shown.length) { ul.append(el('li', 'pal-empty', 'No hay resultados. Prueba con «plantillas», «medidor» o «api».')); return; }
  shown.forEach((it, i) => {
    const li = el('li'); li.setAttribute('role', 'option'); li.setAttribute('aria-selected', String(i === sel));
    li.append(icon(it.ic), el('span', 'pl', it.label), el('span', 'ph', it.hint));
    li.addEventListener('click', () => choose(i));
    li.addEventListener('pointermove', () => { if (sel !== i) { sel = i; [...ul.children].forEach((c, k) => c.setAttribute('aria-selected', String(k === i))); } });
    ul.append(li);
  });
  ul.children[sel]?.scrollIntoView({ block: 'nearest' });
}
function choose(i) { const it = shown[i]; if (!it) return; $('pal').close(); it.run(); }
export function openPalette() { const d = $('pal'); if (d.open) return; $('pal-q').value = ''; sel = 0; paint(); d.showModal(); $('pal-q').focus(); }

export function initPalette(sea) {
  build(sea);
  $('pal-btn').addEventListener('click', openPalette);
  $('pal-q').addEventListener('input', () => { sel = 0; paint(); });
  $('pal-q').addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = Math.min(shown.length - 1, sel + 1); paint(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = Math.max(0, sel - 1); paint(); }
    else if (e.key === 'Enter') { e.preventDefault(); choose(sel); }
  });
  $('pal').addEventListener('click', (e) => { if (e.target === $('pal')) $('pal').close(); });
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openPalette(); } });
}
