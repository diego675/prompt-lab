import { providerCount, providerHosts } from './_lib/core.js';
import { storeEnabled } from './_lib/store.js';

// Estado del servicio (útil para monitoreo 24/7 con UptimeRobot, etc.)
export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    status: 'ok',
    agents: ['analyst', 'architect', 'examples', 'critic', 'optimizer', 'archivist', 'tools'],
    archive: storeEnabled(),
    providers: providerCount(),
    hosts: providerHosts(),
    region: process.env.VERCEL_REGION || null,
    runtime: process.version,
    time: new Date().toISOString(),
  });
}
