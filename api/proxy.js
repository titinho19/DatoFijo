/* Proxy de cuotas para actualizar datos desde GitHub Actions.
   Se despliega en Vercel y solo permite rutas de BetExplorer.
   Así el fetch sale desde Europa (región del proyecto), no desde el runner de GitHub. */
'use strict';

const HOST = 'www.betexplorer.com';
const RUTAS = [/^\/match-odds\//, /^\/football\//, /^\/basketball\//, /^\/tennis\//, /^\/hockey\//];

module.exports = async (req, res) => {
  try {
    const raw = req.query?.url || new URL(req.url, 'https://dato-fijo.local').searchParams.get('url');
    if (!raw) {
      res.statusCode = 400;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Falta el parámetro url' }));
      return;
    }
    let destino;
    try { destino = new URL(raw); } catch {
      res.statusCode = 400;
      res.end(JSON.stringify({ error: 'URL inválida' }));
      return;
    }
    if (destino.hostname !== HOST || !RUTAS.some(r => r.test(destino.pathname))) {
      res.statusCode = 403;
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Ruta no permitida' }));
      return;
    }

    const esJson = destino.pathname.startsWith('/match-odds/');
    const upstream = await fetch(destino.toString(), {
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
        'accept': esJson ? 'application/json, text/plain, */*' : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'accept-language': 'es-ES,es;q=0.9,en;q=0.8'
      },
      signal: AbortSignal.timeout(15000)
    });

    const cuerpo = await upstream.text();
    res.statusCode = upstream.status;
    res.setHeader('content-type', upstream.headers.get('content-type') || (esJson ? 'application/json; charset=utf-8' : 'text/html; charset=utf-8'));
    res.setHeader('cache-control', 'no-store, max-age=0');
    res.setHeader('x-proxy-region', process.env.VERCEL_REGION || 'unknown');
    res.end(cuerpo);
  } catch (error) {
    res.statusCode = 502;
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: error.message }));
  }
};
