// Documentación de la API con ejemplos listos para copiar.
import { el, icon, btn, copyText, toast } from './util.js';
import { API_DOCS } from './data.js';

const curl = (name, body) => `curl -X POST ${location.origin}/api/${name} \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify(body).replace(/'/g, "'\\''")}'`;
const js = (name, body) => `const r = await fetch('${location.origin}/api/${name}', {\n  method: 'POST',\n  headers: { 'Content-Type': 'application/json' },\n  body: JSON.stringify(${JSON.stringify(body, null, 2).replace(/\n/g, '\n  ')}),\n});\nconsole.log(await r.json());`;

function block(title, text) {
  const w = el('div', 'code');
  const bar = el('div', 'code-bar'); bar.append(el('span', '', title));
  const c = el('button', 'code-copy', 'Copiar'); c.type = 'button'; c.addEventListener('click', () => copyText(text));
  bar.append(c);
  const pre = el('pre'); pre.textContent = text;
  w.append(bar, pre); return w;
}

export function initApi(root) {
  const head = el('header', 'view-head');
  const t = el('div'); t.append(el('h1', 'vh', 'API'), el('p', 'muted', 'Cada agente es un endpoint independiente: POST con JSON, sin clave. Tiene límite de uso por IP, así que úsalo con moderación.'));
  head.append(t);
  const hb = el('div', 'btns');
  const st = el('span', 'badge', 'Estado: sin comprobar');
  hb.append(st, btn('Comprobar', { icon: 'pulse', cls: 'btn small', onclick: async () => {
    try { const r = await fetch('/api/health'); const d = await r.json(); st.textContent = r.ok ? `Estado: activo, ${d.agents?.length || 0} agentes` : 'Estado: con problemas'; }
    catch { st.textContent = 'Estado: sin conexión'; }
  } }));
  head.append(hb); root.append(head);

  const note = el('p', 'callout', 'Las llamadas al mismo origen no necesitan clave. Desde otro dominio, el servidor exige la variable ALLOWED_ORIGIN. Los textos largos pueden tardar: usa el campo mode con continue o resume para seguir donde quedó.');
  root.append(note);

  const list = el('div', 'api-list');
  for (const d of API_DOCS) {
    const det = el('details', 'api-item');
    const sum = el('summary'); sum.append(icon(d.icon), el('code', '', 'POST /api/' + d.name), el('span', 'muted', d.title));
    det.append(sum, el('p', 'muted', d.desc), block('curl', curl(d.name, d.body)), block('JavaScript', js(d.name, d.body)));
    list.append(det);
  }
  root.append(list);
}
