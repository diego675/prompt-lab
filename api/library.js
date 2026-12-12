import { precheck } from './_lib/core.js';
import { cmd, ownerNs, storeEnabled } from './_lib/store.js';

// Biblioteca privada por código de navegador: listar, abrir y borrar prompts guardados.
const ID_RE = /^[a-z0-9]{6,40}$/;

export default async function handler(req, res) {
  const body = precheck(req, res);
  if (!body) return;
  if (!storeEnabled()) return res.status(501).json({ error: 'Almacenamiento en servidor no configurado.' });

  const ns = ownerNs(body.owner);
  if (!ns) return res.status(400).json({ error: 'Código de biblioteca inválido.' });

  try {
    if (body.action === 'list') {
      const ids = (await cmd('ZRANGE', `${ns}:idx`, '0', '99', 'REV')) || [];
      if (!ids.length) return res.status(200).json({ items: [] });
      const rows = await cmd('MGET', ...ids.map((i) => `${ns}:meta:${i}`));
      const items = rows
        .map((r) => {
          try { return JSON.parse(r); } catch { return null; }
        })
        .filter(Boolean);
      return res.status(200).json({ items });
    }

    const id = typeof body.id === 'string' ? body.id : '';
    if (!ID_RE.test(id)) return res.status(400).json({ error: 'ID inválido.' });

    if (body.action === 'get') {
      const raw = await cmd('GET', `${ns}:doc:${id}`);
      if (!raw) return res.status(404).json({ error: 'No encontrado.' });
      return res.status(200).json({ doc: JSON.parse(raw) });
    }
    if (body.action === 'delete') {
      await cmd('DEL', `${ns}:doc:${id}`);
      await cmd('DEL', `${ns}:meta:${id}`);
      await cmd('ZREM', `${ns}:idx`, id);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'Acción inválida.' });
  } catch {
    return res.status(502).json({ error: 'Error de almacenamiento.' });
  }
}
