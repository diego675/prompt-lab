// Renderizador de Markdown seguro: construye nodos DOM con textContent, nunca innerHTML.

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const INLINE = /(`[^`\n]+`)|(\*\*[^*\n]+\*\*)|(\*[^*\s][^*\n]*\*)|(\[[^\]\n]+\]\(https?:\/\/[^)\s]+\))/g;

export function inline(parent, text) {
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) parent.append(text.slice(last, m.index));
    const t = m[0];
    if (m[1]) parent.append(el('code', 'ic', t.slice(1, -1)));
    else if (m[2]) {
      const b = el('strong');
      inline(b, t.slice(2, -2));
      parent.append(b);
    } else if (m[3]) {
      const i = el('em');
      inline(i, t.slice(1, -1));
      parent.append(i);
    } else {
      const k = t.indexOf('](');
      const a = el('a', '', t.slice(1, k));
      a.href = t.slice(k + 2, -1);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      parent.append(a);
    }
    last = m.index + t.length;
  }
  if (last < text.length) parent.append(text.slice(last));
}

const FENCE = /^\s*(`{3,}|~{3,})\s*(\S*)\s*$/;
const HEAD = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const ULI = /^(\s*)[-*+•]\s+(.*)$/;
const OLI = /^(\s*)(\d{1,3})[.)]\s+(.*)$/;
const HR = /^\s*([-*_])(\s*\1){2,}\s*$/;
const ROW = /^\s*\|.*\|\s*$/;
const SEP = /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/;

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function codeBlock(lang, body, copy) {
  const wrap = el('figure', 'code');
  const bar = el('figcaption', 'code-bar');
  bar.append(el('span', 'code-lang', lang || 'texto'));
  const btn = el('button', 'code-copy', 'Copiar');
  btn.type = 'button';
  btn.addEventListener('click', () => copy(body, btn));
  bar.append(btn);
  const pre = el('pre');
  pre.append(el('code', '', body));
  wrap.append(bar, pre);
  return wrap;
}

export function renderMd(container, text, onCopy) {
  const copy =
    onCopy ||
    (async (t, btn) => {
      try {
        await navigator.clipboard.writeText(t);
        btn.textContent = 'Copiado';
        setTimeout(() => (btn.textContent = 'Copiar'), 1400);
      } catch {}
    });
  const frag = document.createDocumentFragment();
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) { i++; continue; }

    let m = line.match(FENCE);
    if (m) {
      const mark = m[1];
      const body = [];
      i++;
      while (i < lines.length) {
        const c = lines[i].match(FENCE);
        if (c && c[1][0] === mark[0] && c[1].length >= mark.length && !c[2]) break;
        body.push(lines[i++]);
      }
      i++;
      frag.append(codeBlock(m[2], body.join('\n'), copy));
      continue;
    }

    m = line.match(HEAD);
    if (m) {
      // "#" = parte del dossier (h2.part), "##" = capítulo (h2), "###" = sección (h3)
      const depth = m[1].length;
      const isChapter = depth === 2 && /^cap[ií]tulo\s+\d+/i.test(m[2]);
      const h = el('h' + Math.min(Math.max(depth, 2), 6), isChapter ? 'chapter' : depth === 1 ? 'part' : '');
      inline(h, m[2]);
      frag.append(h);
      i++;
      continue;
    }

    if (HR.test(line)) { frag.append(el('hr')); i++; continue; }

    if (ROW.test(line) && i + 1 < lines.length && SEP.test(lines[i + 1])) {
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && ROW.test(lines[i])) rows.push(cells(lines[i++]));
      const scroller = el('div', 'table-wrap');
      const table = el('table');
      const tr = el('tr');
      for (const c of head) { const th = el('th'); inline(th, c); tr.append(th); }
      const thead = el('thead'); thead.append(tr);
      const tbody = el('tbody');
      for (const r of rows) {
        const row = el('tr');
        for (let k = 0; k < head.length; k++) { const td = el('td'); inline(td, r[k] || ''); row.append(td); }
        tbody.append(row);
      }
      table.append(thead, tbody);
      scroller.append(table);
      frag.append(scroller);
      continue;
    }

    if (/^\s*>/.test(line)) {
      const q = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) q.push(lines[i++].replace(/^\s*>\s?/, ''));
      const bq = el('blockquote');
      inline(bq, q.join('\n'));
      frag.append(bq);
      continue;
    }

    if (ULI.test(line) || OLI.test(line)) {
      const ordered = OLI.test(line);
      const list = el(ordered ? 'ol' : 'ul');
      let item = null;
      while (i < lines.length) {
        const l = lines[i];
        const u = l.match(ULI), o = l.match(OLI);
        if ((ordered ? o : u) && !HR.test(l)) {
          item = el('li');
          inline(item, ordered ? o[3] : u[2]);
          list.append(item);
          if (ordered && list.children.length === 1) list.start = Number(o[2]);
          i++;
        } else if (item && l.trim() && /^\s{2,}\S/.test(l) && !u && !o) {
          item.append(document.createElement('br'));
          inline(item, l.trim());
          i++;
        } else if (item && l.trim() && /^\s{2,}[-*+•]\s/.test(l)) {
          // sub-lista: se aplana con sangría visual
          const s = el('li', 'sub');
          inline(s, l.trim().replace(/^[-*+•]\s+/, ''));
          list.append(s);
          i++;
        } else break;
      }
      frag.append(list);
      continue;
    }

    const para = [];
    while (
      i < lines.length && lines[i].trim() &&
      !FENCE.test(lines[i]) && !HEAD.test(lines[i]) && !HR.test(lines[i]) &&
      !ULI.test(lines[i]) && !OLI.test(lines[i]) && !/^\s*>/.test(lines[i]) &&
      !(ROW.test(lines[i]) && i + 1 < lines.length && SEP.test(lines[i + 1]))
    ) para.push(lines[i++]);
    const p = el('p');
    inline(p, para.join('\n'));
    frag.append(p);
  }
  // Cada capítulo va en su propia <section>: el navegador no dibuja lo que está fuera de pantalla.
  const out = document.createDocumentFragment();
  let sec = null;
  for (const node of [...frag.childNodes]) {
    if (node.nodeName === 'H2' && node.classList.contains('chapter')) { sec = el('section', 'chap'); out.append(sec); sec.append(node); }
    else if (node.nodeName === 'H2' && node.classList.contains('part')) { sec = null; out.append(node); }
    else (sec || out).append(node);
  }
  container.replaceChildren(out);
}

// Utilidades de estructura usadas por la app
export const chaptersOf = (t) => {
  let max = 0;
  for (const m of t.matchAll(/^#{2,3}\s*Cap[ií]tulo\s+(\d+)/gim)) max = Math.max(max, Number(m[1]));
  return max;
};

export function chapterBlocks(t) {
  const marks = [...t.matchAll(/^##(?!#)\s*Cap[ií]tulo\s+\d+[^\n]*/gim)];
  return marks.map((m, k) => ({
    title: m[0],
    body: t.slice(m.index + m[0].length, marks[k + 1] ? marks[k + 1].index : t.length).replace(/^\n+/, ''),
  }));
}

export const outlineOf = (t) =>
  t.split('\n').filter((l) => /^#{1,3}\s/.test(l)).slice(-120).join('\n').slice(-9000);

// Extrae el contenido del primer bloque de código (``` o ~~~) de un texto, o el texto completo.
export function firstFence(body) {
  const lines = body.split('\n');
  for (let a = 0; a < lines.length; a++) {
    const o = lines[a].match(FENCE);
    if (!o) continue;
    const out = [];
    for (let b = a + 1; b < lines.length; b++) {
      const c = lines[b].match(FENCE);
      if (c && c[1][0] === o[1][0] && c[1].length >= o[1].length && !c[2]) return out.join('\n');
      out.push(lines[b]);
    }
    return out.join('\n');
  }
  return body.trim();
}

// Devuelve el prompt final (bloque de código del capítulo "Prompt final") de un documento del optimizador.
export function extractFinal(text) {
  const blk = chapterBlocks(text || '').find((b) => /PROMPT FINAL|FINAL PROMPT/i.test(b.title));
  return blk ? firstFence(blk.body) : '';
}
