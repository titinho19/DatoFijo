/* The Odds API · adaptador para el generador de DIEZ.
   Convierte los eventos con cuotas de varias casas al formato que usa el motor.
   Documentación: https://the-odds-api.com/liveapi/guides/v4/
*/
'use strict';

const BASE = 'https://api.the-odds-api.com/v4';
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();

// Casas con presencia o marca accesible desde España. Las variantes regionales
// (Winamax FR/DE, Unibet FR/SE/NL, Codere IT...) se mantienen porque el usuario
// puede contrastar el precio en la versión española de la marca.
const CASAS = [
  'william hill', 'winamax', 'betclic', '1xbet', 'unibet', '888sport',
  'betfair', 'marathon bet', 'codere', 'pinnacle', 'bet365', 'bwin',
  'sportium', 'luckia', 'retabet', 'paf', 'betway', 'betano'
];

function casaPermitida(titulo) {
  const n = norm(titulo);
  return CASAS.some(c => n === c || n.startsWith(c + ' '));
}

function precio(outcome) {
  const p = Number(outcome?.price);
  return Number.isFinite(p) && p > 1 ? p : null;
}

function buscar(outcomes, nombre) {
  const n = norm(nombre);
  return outcomes.find(o => norm(o.name) === n) || null;
}

function esEmpate(outcome) {
  return /draw|tie|empate/i.test(String(outcome?.name || ''));
}

function elegirLinea(lineas, referencia) {
  let mejor = null;
  for (const [punto, filas] of lineas.entries()) {
    const candidato = { punto, filas, n: filas.length };
    if (!mejor) { mejor = candidato; continue; }
    if (candidato.n !== mejor.n) {
      if (candidato.n > mejor.n) mejor = candidato;
      continue;
    }
    if (referencia != null) {
      if (Math.abs(candidato.punto - referencia) < Math.abs(mejor.punto - referencia)) mejor = candidato;
    }
  }
  return mejor;
}

function filasTotales(book) {
  const outcomes = book.totals || [];
  const porPunto = new Map();
  for (const o of outcomes) {
    const punto = Number(o.point);
    if (!Number.isFinite(punto)) continue;
    const item = porPunto.get(punto) || { over: null, under: null };
    if (/over/i.test(o.name)) item.over = o;
    else if (/under/i.test(o.name)) item.under = o;
    porPunto.set(punto, item);
  }
  const salida = [];
  for (const [punto, item] of porPunto.entries()) {
    if (item.over && item.under) {
      const over = precio(item.over), under = precio(item.under);
      if (over && under) salida.push({ punto, fila: { casa: book.title, cuotas: [over, under] } });
    }
  }
  return salida;
}

function acumularTotales(book, lineas) {
  for (const { punto, fila } of filasTotales(book)) {
    const lista = lineas.get(punto) || [];
    lista.push(fila);
    lineas.set(punto, lista);
  }
}

function gruposFutbol(apiEvent) {
  const filas1 = [];
  const lineas = new Map();
  for (const book of apiEvent.books || []) {
    const h2h = book.h2h || [];
    const h = buscar(h2h, apiEvent.home);
    const a = buscar(h2h, apiEvent.away);
    const d = h2h.find(esEmpate);
    if (h && a && d && precio(h) && precio(a) && precio(d)) {
      filas1.push({ casa: book.title, cuotas: [precio(h), precio(d), precio(a)] });
    }
    acumularTotales(book, lineas);
  }
  const principal = elegirLinea(lineas, 2.5);
  const gruposOU = [...lineas.entries()]
    .map(([punto, filas]) => ({ key: 'ou', linea: punto, filas }))
    .filter(g => g.filas.length >= 3)
    .sort((a, b) => b.filas.length - a.filas.length || Math.abs(a.linea - 2.5) - Math.abs(b.linea - 2.5))
    .slice(0, 3);
  return {
    g1: filas1.length ? [{ key: '0', linea: 0, filas: filas1 }] : [],
    gou: gruposOU.length ? [gruposOU[0]] : (principal ? [{ key: 'ou', linea: principal.punto, filas: principal.filas }] : []),
    gous: gruposOU,
    gb: [],
    gd: []
  };
}

function gruposBaloncesto(apiEvent) {
  const filasML = [];
  const lineas = new Map();
  const lineasAH = new Map();
  for (const book of apiEvent.books || []) {
    const h2h = book.h2h || [];
    const h = buscar(h2h, apiEvent.home);
    const a = buscar(h2h, apiEvent.away);
    if (h && a && precio(h) && precio(a)) {
      filasML.push({ casa: book.title, cuotas: [precio(h), precio(a)] });
    }
    acumularTotales(book, lineas);

    const spreads = book.spreads || [];
    const sh = buscar(spreads, apiEvent.home);
    const sa = buscar(spreads, apiEvent.away);
    if (sh && sa && precio(sh) && precio(sa)) {
      const punto = Number(sh.point);
      // Evitamos líneas enteras: un empate en el hándicap devuelve la apuesta
      // y el modelo binario de la app no lo representa bien.
      if (Number.isFinite(punto) && !Number.isInteger(punto)) {
        const lista = lineasAH.get(punto) || [];
        lista.push({ casa: book.title, cuotas: [precio(sh), precio(sa)] });
        lineasAH.set(punto, lista);
      }
    }
  }
  const principal = elegirLinea(lineas, 220);
  const principalAH = elegirLinea(lineasAH, null);
  const gruposOU = [...lineas.entries()]
    .map(([punto, filas]) => ({ key: 'ou', linea: punto, filas }))
    .filter(g => g.filas.length >= 3)
    .sort((a, b) => b.filas.length - a.filas.length || Math.abs(a.linea - 220) - Math.abs(b.linea - 220))
    .slice(0, 3);
  const gruposAH = [...lineasAH.entries()]
    .map(([punto, filas]) => ({ key: 'ou', linea: punto, filas }))
    .filter(g => g.filas.length >= 3)
    .sort((a, b) => b.filas.length - a.filas.length)
    .slice(0, 2);
  return {
    gml: filasML.length ? [{ key: '0', linea: 0, filas: filasML }] : [],
    gou: gruposOU.length ? [gruposOU[0]] : (principal ? [{ key: 'ou', linea: principal.punto, filas: principal.filas }] : []),
    gous: gruposOU,
    gah: gruposAH.length ? [gruposAH[0]] : (principalAH ? [{ key: 'ou', linea: principalAH.punto, filas: principalAH.filas }] : []),
    gahs: gruposAH
  };
}

async function pedir(sport, markets, region, apiKey) {
  const url = `${BASE}/sports/${encodeURIComponent(sport)}/odds/?apiKey=${encodeURIComponent(apiKey)}&regions=${encodeURIComponent(region)}&markets=${encodeURIComponent(markets)}&oddsFormat=decimal&dateFormat=iso`;
  const r = await fetch(url, { signal: AbortSignal.timeout(20000) });
  const restantes = r.headers.get('x-requests-remaining');
  if (restantes != null) console.log(`  · The Odds API: quedan ${restantes} créditos`);
  if (!r.ok) {
    const detalle = await r.text();
    throw new Error(`The Odds API ${r.status}: ${detalle.slice(0, 240)}`);
  }
  return await r.json();
}

async function eventosLiga(liga, apiKey) {
  if (!liga.odds) return [];
  const markets = ['h2h'];
  if (liga.totales) markets.push('totals');
  if (liga.deporte === 'baloncesto') markets.push('spreads');
  const region = liga.region || 'eu';
  const json = await pedir(liga.odds, markets.join(','), region, apiKey);
  if (!Array.isArray(json)) return [];
  return json.map(ev => {
    const books = new Map();
    for (const b of ev.bookmakers || []) {
      if (!casaPermitida(b.title || b.key)) continue;
      const book = books.get(b.key) || { title: b.title || b.key, h2h: null, totals: [], spreads: [] };
      const h2h = (b.markets || []).find(m => m.key === 'h2h');
      const totals = (b.markets || []).find(m => m.key === 'totals');
      const spreads = (b.markets || []).find(m => m.key === 'spreads');
      if (h2h?.outcomes?.length) book.h2h = h2h.outcomes;
      if (totals?.outcomes?.length) book.totals = totals.outcomes;
      if (spreads?.outcomes?.length) book.spreads = spreads.outcomes;
      books.set(b.key, book);
    }
    return {
      id: ev.id,
      home: ev.home_team,
      away: ev.away_team,
      commence: ev.commence_time,
      books: [...books.values()]
    };
  });
}

module.exports = { eventosLiga, gruposFutbol, gruposBaloncesto, norm };
