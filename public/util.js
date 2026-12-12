// Utilidades compartidas por todas las pestañas.

export const $ = (id) => document.getElementById(id);
export const fmt = new Intl.NumberFormat('es');

export function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

const NS = 'http://www.w3.org/2000/svg';
export function icon(name, cls = '') {
  const s = document.createElementNS(NS, 'svg');
  s.setAttribute('class', ('i ' + cls).trim());
  s.setAttribute('aria-hidden', 'true');
  const u = document.createElementNS(NS, 'use');
  u.setAttribute('href', '#i-' + name);
  s.append(u);
  return s;
}

// Botón con icono opcional: btn('Copiar', { icon: 'copy', cls: 'btn small', onclick })
export function btn(label, { icon: ic, cls = 'btn', onclick, title, type = 'button' } = {}) {
  const b = el('button', cls);
  b.type = type;
  if (ic) b.append(icon(ic));
  if (label) b.append(el('span', '', label));
  if (title) { b.title = title; if (!label) b.setAttribute('aria-label', title); }
  if (onclick) b.addEventListener('click', onclick);
  return b;
}

export const lsGet = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
export const lsSet = (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } };
export const lsDel = (k) => { try { localStorage.removeItem(k); } catch {} };
export const parse = (s, f) => { try { return JSON.parse(s) ?? f; } catch { return f; } };

export const words = (t) => (t ? t.trim().split(/\s+/).length : 0);
export const tokens = (t) => Math.ceil((t || '').length / 4);        // estimación: ~4 caracteres por token
export const clip = (s, n) => (s.length > n ? s.slice(0, n) + '\n[…recortado…]' : s);
export const clock = (ms) => { const s = Math.floor(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const stopErr = () => Object.assign(new Error('Detenido'), { stopped: true });
export const RETRYABLE = (s) => s === 429 || s === 503 || s === 504;
export const slugify = (t) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'prompt';

/* ── eventos entre módulos ── */
export const emit = (name, detail) => document.dispatchEvent(new CustomEvent('pl:' + name, { detail }));
export const on = (name, fn) => document.addEventListener('pl:' + name, (e) => fn(e.detail));
export const go = (tab) => { if (location.hash !== '#/' + tab) location.hash = '#/' + tab; else emit('route', tab); };
export const shared = { finalPrompt: '', idea: '' };

/* ── avisos ── */
let toastTimer;
export function toast(msg, ms = 2400) {
  const t = $('toast');
  t.textContent = msg; t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (t.hidden = true), ms);
}

export async function copyText(text, okMsg = 'Copiado') {
  try { await navigator.clipboard.writeText(text); toast(okMsg); }
  catch {
    const ta = el('textarea', 'sr-only'); ta.value = text; ta.setAttribute('readonly', '');
    document.body.append(ta); ta.select();
    try { document.execCommand('copy'); toast(okMsg); } catch { toast('No se pudo copiar'); }
    ta.remove();
  }
}

export function downloadText(filename, text, type = 'text/markdown;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a'); a.href = url; a.download = filename;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* ── código privado de biblioteca ── */
export function owner() {
  let o = lsGet('pl_owner');
  if (!o || !/^[a-f0-9]{32,64}$/.test(o)) {
    const b = new Uint8Array(24);
    crypto.getRandomValues(b);
    o = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    lsSet('pl_owner', o);
  }
  return o;
}

/* ── contador de uso diario (ayuda a vigilar la cuota gratuita) ── */
const today = () => new Date().toLocaleDateString('en-CA');
export function usageNow() {
  const u = parse(lsGet('pl_usage'), null);
  return u && u.day === today() ? u : { day: today(), total: 0, by: {} };
}
function bump(name) {
  const u = usageNow();
  u.total++; u.by[name] = (u.by[name] || 0) + 1;
  lsSet('pl_usage', JSON.stringify(u));
}

/* ── red ── */
/* ── registro de errores (solo en este navegador) ── */
const ERR_KEY = 'pl_errlog';
export const getErrors = () => parse(lsGet(ERR_KEY), []);
export const clearErrors = () => { lsDel(ERR_KEY); emit('errlog'); };
export function logError(where, message, status) {
  const list = getErrors();
  list.unshift({ t: Date.now(), where, message: String(message).slice(0, 300), status: status || null });
  lsSet(ERR_KEY, JSON.stringify(list.slice(0, 30)));
  emit('errlog');
}
/* mensaje claro según el tipo de fallo */
export function friendly(e) {
  const s = e && e.status;
  if (s === 429) return 'Hay demasiadas peticiones. Espera un minuto y vuelve a intentar.';
  if (s === 503) return 'El modelo está ocupado o sin cuota gratis por ahora. Tu avance está guardado.';
  if (s === 504) return 'El modelo tardó demasiado. Reintenta o baja la profundidad.';
  if (s === 413) return 'El texto es demasiado largo para esta herramienta.';
  if (s === 500) return 'El servidor no tiene configurada la clave del modelo. Revisa las variables de entorno.';
  if (s >= 400 && s < 500) return (e.message || 'La petición no es válida.');
  if (e instanceof TypeError) return 'No hay conexión con el servidor. Revisa tu internet.';
  return e && e.message ? e.message : 'Ocurrió un error inesperado.';
}

export async function post(url, body, signal) {
  try {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal });
    const data = await r.json().catch(() => ({}));
    if (url.startsWith('/api/') && !['archivist', 'library', 'health'].includes(url.slice(5))) bump(url.slice(5));
    if (!r.ok) throw Object.assign(new Error(data.error || 'Error ' + r.status), { status: r.status });
    return data;
  } catch (e) {
    if (e.name === 'AbortError') throw stopErr();
    if (!(e instanceof Error) || !e.friendlyDone) { const m = friendly(e); logError(url.replace('/api/', ''), m, e.status); e.message = m; e.friendlyDone = true; }
    throw e;
  }
}

/* ── impresión: rellena #print-area y usa la hoja de estilos de impresión ── */
export function printNode(build) {
  const area = $('print-area');
  area.replaceChildren();
  build(area);
  setTimeout(() => window.print(), 50);
}

/* ── vista previa de una lista de chips (filtros) ── */
export function chips(container, items, active, onPick) {
  container.replaceChildren();
  for (const it of items) {
    const b = el('button', 'chip', it.label);
    b.type = 'button';
    b.setAttribute('aria-pressed', String(it.value === active));
    b.addEventListener('click', () => onPick(it.value));
    container.append(b);
  }
}
