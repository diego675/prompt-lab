// Almacenamiento en Upstash Redis (REST). Plan gratis: ver README.
import { createHash } from 'node:crypto';

const URL_ = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
const TOKEN = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

export const storeEnabled = () => Boolean(URL_ && TOKEN);

export async function cmd(...args) {
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
    signal: AbortSignal.timeout(20_000),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok || data.error) throw new Error('store');
  return data.result;
}

// El "owner" es un código secreto aleatorio que genera el navegador. Solo su hash toca el servidor.
export function ownerNs(owner) {
  if (typeof owner !== 'string' || !/^[a-f0-9]{32,64}$/.test(owner)) return null;
  return 'pl:' + createHash('sha256').update(owner).digest('hex').slice(0, 32);
}
