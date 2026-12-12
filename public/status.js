// Estado del sistema: servidor, modelos, agentes y registro de errores de este navegador.
import { el, icon, btn, on, fmt, usageNow, getErrors, clearErrors, copyText, toast } from './util.js';
import { AGENTS } from './data.js';

let root, grid, agentsBox, errBox, stamp, timer = 0;

function card(title, value, note, state) {
  const c = el('div', 'st-card');
  const top = el('div', 'st-top'); top.append(el('span', 'st-dot ' + (state || '')), el('h3', '', title));
  c.append(top, el('p', 'st-val', value), el('p', 'muted', note || ''));
  return c;
}

async function check() {
  stamp.textContent = 'Comprobando…';
  const t0 = performance.now();
  let d = null, ms = 0, ok = false;
  try {
    const r = await fetch('/api/health', { cache: 'no-store' });
    ms = Math.round(performance.now() - t0); ok = r.ok; d = await r.json();
  } catch { /* sin conexión */ }
  grid.replaceChildren(
    card('Servidor', ok ? 'En línea' : 'Sin respuesta', ok ? `Responde en ${ms} ms.` : 'No se pudo contactar con el servidor. Revisa tu internet o el despliegue.', ok ? 'ok' : 'bad'),
    card('Modelos de lenguaje', d ? `${d.providers} configurado${d.providers === 1 ? '' : 's'}` : 'Desconocido', d && d.providers ? (d.hosts || []).join(', ') + (d.providers > 1 ? '. Si uno falla, usa el otro.' : '. Sin respaldo.') : 'Falta la clave. Agrégala en las variables de entorno de Vercel.', d && d.providers ? 'ok' : 'bad'),
    card('Guardado en el servidor', d ? (d.archive ? 'Activo' : 'Solo en tu navegador') : 'Desconocido', d && d.archive ? 'Tu biblioteca también se guarda con tu código privado.' : 'Opcional. Se activa con las variables de Upstash.', d && d.archive ? 'ok' : 'warn'),
    card('Entorno', d ? (d.region || 'Local') : 'Desconocido', d ? `Node ${String(d.runtime || '').replace('v', '')}. Hora del servidor: ${d.time ? new Date(d.time).toLocaleTimeString() : '-'}.` : '', d ? 'ok' : 'bad'),
  );
  const names = new Set(d ? d.agents : []);
  agentsBox.replaceChildren(...AGENTS.map((a) => {
    const li = el('li', 'st-row'); const up = names.has(a.id);
    li.append(icon(a.icon), el('b', '', a.name), el('code', '', '/api/' + a.id), el('span', 'st-badge ' + (up ? 'ok' : 'bad'), up ? 'Activo' : 'Sin respuesta'));
    return li;
  }));
  stamp.textContent = 'Actualizado ' + new Date().toLocaleTimeString();
  paintUsage();
}

function paintUsage() {
  const u = usageNow();
  usage.textContent = `${fmt.format(u.total)} llamadas desde este navegador hoy.`;
}
let usage;

function paintErrors() {
  const list = getErrors();
  errBox.replaceChildren();
  if (!list.length) { errBox.append(el('p', 'empty-state', 'Sin errores registrados. Cuando algo falle, aparecerá aquí con la hora y el motivo.')); return; }
  for (const e of list) {
    const li = el('li', 'st-err');
    li.append(el('time', 'muted', new Date(e.t).toLocaleString()), el('code', '', e.where + (e.status ? ' · ' + e.status : '')), el('span', '', e.message));
    errBox.append(li);
  }
}

export function initStatus(host) {
  root = host;
  const head = el('header', 'view-head');
  const t = el('div'); t.append(el('h1', 'vh', 'Estado del sistema'), el('p', 'muted', 'Comprueba si el servidor, los modelos y cada agente están funcionando, y revisa los errores recientes.'));
  const act = el('div', 'btns'); stamp = el('span', 'count', '');
  act.append(stamp, btn('Actualizar', { icon: 'pulse', cls: 'btn small', onclick: check }));
  head.append(t, act);
  grid = el('div', 'st-grid');
  agentsBox = el('ul', 'st-list');
  usage = el('p', 'muted');
  errBox = el('ul', 'st-errs');
  const eh = el('div', 'st-eh'); eh.append(el('h2', 'sh2', 'Errores recientes'),
    btn('Copiar', { icon: 'copy', cls: 'btn small', onclick: () => { const l = getErrors(); copyText(l.map((e) => `${new Date(e.t).toISOString()} ${e.where} ${e.status || ''} ${e.message}`).join('\n') || 'Sin errores', 'Registro copiado'); } }),
    btn('Borrar', { icon: 'trash', cls: 'btn small', onclick: () => { clearErrors(); toast('Registro borrado'); } }));
  root.append(head, grid, el('h2', 'sh2', 'Agentes'), agentsBox, usage, eh, errBox);
  paintErrors();
  on('errlog', paintErrors);
  on('route', (id) => { clearInterval(timer); if (id === 'status') { check(); timer = setInterval(check, 30000); } });
}
