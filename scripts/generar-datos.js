/* Genera data/apuestas-actual.json con partidos reales, cuotas de varias casas
   (BetExplorer) y un modelo estadístico propio (ESPN).

   Uso:
     node scripts/generar-datos.js
     node scripts/generar-datos.js --fecha=2026-12-14
     node scripts/generar-datos.js --dry
     node scripts/generar-datos.js --limite-eventos=18

   Sin dependencias. Node 20+ (fetch global).
*/
'use strict';

const fs = require('fs');
const path = require('path');
const Engine = require('../assets/js/engine.js');
const oddsApi = require('./odds-api.js');

const RAIZ = path.resolve(__dirname, '..');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const LIGAS = [
  {
    deporte: 'futbol', espn: 'eng.1', nombre: 'Premier League', pais: 'Inglaterra',
    be: 'https://www.betexplorer.com/football/england/premier-league/',
    odds: 'soccer_epl', totales: true
  },
  {
    deporte: 'futbol', espn: 'esp.1', nombre: 'LaLiga', pais: 'España',
    be: 'https://www.betexplorer.com/football/spain/laliga/',
    odds: 'soccer_spain_la_liga', totales: true
  },
  {
    deporte: 'futbol', espn: 'ita.1', nombre: 'Serie A', pais: 'Italia',
    be: 'https://www.betexplorer.com/football/italy/serie-a/',
    odds: 'soccer_italy_serie_a', totales: true
  },
  {
    deporte: 'futbol', espn: 'tur.1', nombre: 'Süper Lig', pais: 'Turquía',
    be: 'https://www.betexplorer.com/football/turkey/super-lig/',
    odds: 'soccer_turkey_super_league', totales: true
  },
  {
    deporte: 'futbol', espn: 'gre.1', nombre: 'Super League', pais: 'Grecia',
    be: 'https://www.betexplorer.com/football/greece/super-league/',
    odds: 'soccer_greece_super_league', totales: true
  },
  {
    deporte: 'futbol', espn: 'fra.2', nombre: 'Ligue 2', pais: 'Francia',
    be: 'https://www.betexplorer.com/football/france/ligue-2/',
    odds: 'soccer_france_ligue_two'
  },
  {
    deporte: 'futbol', espn: 'esp.2', nombre: 'LaLiga 2', pais: 'España',
    be: 'https://www.betexplorer.com/football/spain/laliga2/',
    odds: 'soccer_spain_segunda_division'
  },
  {
    deporte: 'futbol', espn: 'ned.2', nombre: 'Eerste Divisie', pais: 'Países Bajos',
    be: 'https://www.betexplorer.com/football/netherlands/eerste-divisie/'
  },
  {
    deporte: 'futbol', espn: 'eng.3', nombre: 'League One', pais: 'Inglaterra',
    be: 'https://www.betexplorer.com/football/england/league-one/',
    odds: 'soccer_england_league1', totales: true
  },
  {
    deporte: 'futbol', espn: 'eng.4', nombre: 'League Two', pais: 'Inglaterra',
    be: 'https://www.betexplorer.com/football/england/league-two/',
    odds: 'soccer_england_league2', totales: true
  },
  {
    deporte: 'futbol', espn: 'aus.1', nombre: 'A-League', pais: 'Australia',
    be: 'https://www.betexplorer.com/football/australia/a-league/',
    odds: 'soccer_australia_aleague', totales: true
  },
  {
    deporte: 'futbol', espn: 'eng.league_cup', nombre: 'EFL Cup', pais: 'Inglaterra',
    be: '', odds: 'soccer_england_efl_cup', sinTabla: true
  },
  {
    deporte: 'futbol', espn: 'ita.coppa_italia', nombre: 'Coppa Italia', pais: 'Italia',
    be: '', odds: 'soccer_italy_coppa_italia', sinTabla: true
  },
  {
    deporte: 'futbol', espn: 'esp.copa_del_rey', nombre: 'Copa del Rey', pais: 'España',
    be: '', odds: 'soccer_spain_copa_del_rey', sinTabla: true
  },
  {
    deporte: 'baloncesto', espn: 'nba', nombre: 'NBA', pais: 'EE. UU.',
    be: 'https://www.betexplorer.com/basketball/usa/nba/',
    odds: 'basketball_nba', totales: true, region: 'eu'
  }
];

const AJUSTES = {
  perfil: 'equilibrado',
  peso_modelo: 0.2,
  desvio_max: 0.05,
  min_casas: 3,
  fraccion_kelly: 0.25,
  max_unidades: 1.5,
  max_por_evento: 1,
  max_por_deporte: 10,
  perfiles: {
    conservador: {
      min_probabilidad: 0.53,
      min_edge: -0.015,
      max_cuota: 2.2,
      peso_modelo: 0.15,
      desvio_max: 0.04,
      stake_base: 0.4
    },
    equilibrado: {
      min_probabilidad: 0.5,
      min_edge: 0,
      max_cuota: 3.5,
      peso_modelo: 0.2,
      desvio_max: 0.05
    },
    valor: {
      min_probabilidad: 0.46,
      min_edge: 0.02,
      max_cuota: 4.5,
      peso_modelo: 0.3,
      desvio_max: 0.08
    }
  }
};

const ALIAS = {
  'hull city': 'hull',
  'tottenham hotspur': 'tottenham',
  'manchester united': 'manchester utd',
  'newcastle united': 'newcastle',
  'brighton and hove albion': 'brighton',
  'nottingham forest': 'nottingham',
  'wolverhampton wanderers': 'wolves',
  'internazionale': 'inter',
  'ac milan': 'milan',
  'as roma': 'roma',
  'ss lazio': 'lazio',
  'ssc napoli': 'napoli',
  'gaziantep fk': 'gaziantep',
  'ofi crete': 'ofi',
  'la clippers': 'los angeles clippers',
  'la lakers': 'los angeles lakers',
  'paris saint germain': 'paris sg',
  'bayern munchen': 'bayern munich',
  'borussia monchengladbach': 'monchengladbach'
};

const CASAS = {
  '1xbet.es': '1xBet',
  '1xbet': '1xBet',
  'bet365': 'Bet365',
  '888sport': '888sport',
  'codere': 'Codere',
  'luckia.es': 'Luckia',
  'paf.es': 'Paf',
  'retabet': 'Retabet',
  'speedybet.es': 'SpeedyBet',
  'sportium.es': 'Sportium',
  'versus.es': 'Versus',
  'william hill': 'William Hill',
  'winamax.es': 'Winamax'
};

const args = process.argv.slice(2);
const opciones = {
  fecha: (args.find(a => a.startsWith('--fecha=')) || '').split('=')[1] || null,
  limiteEventos: Number((args.find(a => a.startsWith('--limite-eventos=')) || '').split('=')[1]) || 24,
  dry: args.includes('--dry'),
  debug: args.includes('--debug')
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

function fechaMadridHoy() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}

function temporadaFutbol(fecha) {
  const [a, m] = fecha.split('-').map(Number);
  return m >= 7 ? a : a - 1;
}

function temporadaNBA(fecha) {
  const [a, m] = fecha.split('-').map(Number);
  return m >= 7 ? a : a + 1;
}

function normalizar(texto) {
  return String(texto || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function sinSufijos(nombre) {
  const sufijos = new Set(['fc', 'cf', 'afc', 'sc', 'ac', 'as', 'ss', 'ssc', 'cd', 'ud', 'club', 'de', 'the', 'fk', 'sk', 'bk', 'if', 'ff', 'bc', 'bk']);
  return normalizar(nombre).split(' ').filter(t => t && !sufijos.has(t)).join(' ');
}

function claveEquipo(nombre) {
  const n = normalizar(nombre);
  return ALIAS[n] || sinSufijos(nombre);
}

function similitud(a, b) {
  const ka = claveEquipo(a);
  const kb = claveEquipo(b);
  if (!ka || !kb) return 0;
  if (ka === kb) return 1;
  if (ka.startsWith(kb) || kb.startsWith(ka)) {
    return Math.min(ka.length, kb.length) >= 3 ? 0.93 : 0.7;
  }
  const ta = new Set(ka.split(' ').filter(Boolean));
  const tb = new Set(kb.split(' ').filter(Boolean));
  const inter = [...ta].filter(t => tb.has(t)).length;
  const union = new Set([...ta, ...tb]).size;
  const jac = union ? inter / union : 0;
  if (jac >= 0.5) return 0.55 + 0.45 * jac;
  return jac;
}

function normalizarCasa(nombre) {
  const n = String(nombre || '').trim();
  return CASAS[n.toLowerCase()] || n.replace(/\b\w/g, c => c.toUpperCase());
}

async function bajar(url, tipo = 'texto', intentos = 3) {
  let ultimoError;
  for (let i = 0; i < intentos; i++) {
    try {
      const r = await fetch(url, {
        headers: {
          'user-agent': UA,
          'accept': tipo === 'json' ? 'application/json, text/plain, */*' : 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'es-ES,es;q=0.9,en;q=0.8'
        },
        signal: AbortSignal.timeout(20000)
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return tipo === 'json' ? await r.json() : await r.text();
    } catch (e) {
      ultimoError = e;
      if (i < intentos - 1) await sleep(650 + i * 450);
    }
  }
  throw ultimoError;
}

/* ---------- BetExplorer ---------- */

function eventosBetExplorer(html) {
  const eventos = [];
  const re = /"@type":\s*"SportsEvent",[\s\S]{0,700}?"name":\s*"([^"]+)"[\s\S]{0,300}?"startDate":\s*"([^"]+)"[\s\S]{0,300}?"url":\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const url = m[3];
    const partes = url.split('/').filter(Boolean);
    const id = partes[partes.length - 1];
    if (!/^[A-Za-z0-9]{6,12}$/.test(id)) continue;
    eventos.push({ nombre: m[1], inicio: m[2], url, id });
  }
  return eventos;
}

function emparejar(espn, beEventos) {
  const [localEspn, visitEspn] = [espn.local, espn.visitante];
  let mejor = null;
  for (const be of beEventos) {
    const partes = be.nombre.split(' - ');
    if (partes.length !== 2) continue;
    const [beLocal, beVisit] = partes.map(s => s.trim());
    const sl = similitud(localEspn, beLocal);
    const sv = similitud(visitEspn, beVisit);
    const media = (sl + sv) / 2;
    if (sl < 0.55 || sv < 0.55 || media < 0.66) continue;
    const dt = Math.abs(new Date(be.inicio).getTime() - new Date(espn.inicio).getTime());
    const puntuacion = media * 100 - Math.min(dt / 3600000, 48) * 0.05;
    if (!mejor || puntuacion > mejor.puntuacion) {
      mejor = { ...be, puntuacion, similitud: media, dt };
    }
  }
  return mejor;
}

function emparejarApi(espn, apiEventos) {
  let mejor = null;
  for (const api of apiEventos) {
    const sl = similitud(espn.local, api.home);
    const sv = similitud(espn.visitante, api.away);
    if (sl < 0.55 || sv < 0.55) continue;
    const media = (sl + sv) / 2;
    const dt = Math.abs(new Date(api.commence).getTime() - new Date(espn.inicio).getTime());
    const puntuacion = media * 100 - Math.min(dt / 3600000, 48) * 0.05;
    if (!mejor || puntuacion > mejor.puntuacion) {
      mejor = { ...api, puntuacion, similitud: media, dt };
    }
  }
  return mejor;
}

function parseGrupos(html) {
  const grupos = [];
  const re = /<tbody id="all-odds-([^"]+)">([\s\S]*?)<\/tbody>/g;
  let m;
  while ((m = re.exec(html))) {
    const key = m[1];
    const antes = html.slice(0, m.index);
    const th = [...antes.matchAll(/<thead class="thead-collapse-([^"]+)"/g)].pop();
    let linea = th ? Number(th[1]) : null;
    if (!Number.isFinite(linea) && /^-?\d+(\.\d+)?$/.test(key)) linea = Number(key);
    const filas = [];
    for (const r of m[2].matchAll(/<tr\s+data-bid="[^"]*"[\s\S]*?<\/tr>/g)) {
      const fila = r[0];
      const casa = (fila.match(/data-bookie="([^"]*)"/) || [])[1] || '';
      const cuotas = [...fila.matchAll(/data-odd="([^"]+)"/g)]
        .map(x => Number(x[1]))
        .filter(n => Number.isFinite(n) && n > 1);
      if (casa && cuotas.length) filas.push({ casa, cuotas });
    }
    if (filas.length) grupos.push({ key, linea, filas });
  }
  return grupos;
}

async function cuotasBetExplorer(id, tipo) {
  const url = `https://www.betexplorer.com/match-odds/${id}/0/${tipo}/odds/?lang=en`;
  const json = await bajar(url, 'json', 2);
  return parseGrupos(json.odds || '');
}

function grupoPrincipal(grupos, preferido = 'ou', referencia = null) {
  if (!grupos.length) return null;
  const pref = grupos.find(g => g.key === preferido);
  if (pref) return pref;
  const orden = [...grupos].sort((a, b) => {
    if (b.filas.length !== a.filas.length) return b.filas.length - a.filas.length;
    if (referencia != null) {
      return Math.abs((a.linea ?? 0) - referencia) - Math.abs((b.linea ?? 0) - referencia);
    }
    return 0;
  });
  return orden[0];
}

function fusionarCuotas(grupo, codigos) {
  const porCasa = new Map();
  for (const fila of grupo.filas) {
    const casa = normalizarCasa(fila.casa);
    if (!porCasa.has(casa)) porCasa.set(casa, { casa, odds: {} });
    const libro = porCasa.get(casa);
    codigos.forEach((codigo, i) => {
      const c = fila.cuotas[i];
      if (c > 1 && (!libro.odds[codigo] || c > libro.odds[codigo])) {
        libro.odds[codigo] = Math.round(c * 1000) / 1000;
      }
    });
  }
  return [...porCasa.values()]
    .filter(libro => codigos.every(c => libro.odds[c] > 1))
    .sort((a, b) => a.casa.localeCompare(b.casa, 'es'));
}

/* ---------- ESPN ---------- */

async function eventosESPN(liga, fecha) {
  const compacta = fecha.replace(/-/g, '');
  const base = liga.deporte === 'baloncesto'
    ? `https://site.api.espn.com/apis/site/v2/sports/basketball/${liga.espn}/scoreboard`
    : `https://site.api.espn.com/apis/site/v2/sports/soccer/${liga.espn}/scoreboard`;
  const json = await bajar(`${base}?dates=${compacta}`, 'json', 3);
  return (json.events || []).map(e => {
    const comp = e.competitions?.[0] || {};
    const casa = (comp.competitors || []).find(c => c.homeAway === 'home');
    const fuera = (comp.competitors || []).find(c => c.homeAway === 'away');
    return {
      id: e.id,
      inicio: e.date,
      estado: e.status?.type?.state || '',
      local: casa?.team?.displayName || '',
      visitante: fuera?.team?.displayName || '',
      odds: comp.odds || []
    };
  }).filter(e => e.local && e.visitante && e.estado === 'pre');
}

async function clasificacion(liga, fecha) {
  if (liga.deporte === 'baloncesto') {
    const temporada = temporadaNBA(fecha);
    const json = await bajar(`https://site.api.espn.com/apis/v2/sports/basketball/nba/standings?season=${temporada}`, 'json', 3);
    const equipos = {};
    for (const conf of json.children || []) {
      for (const entry of conf.standings?.entries || []) {
        const s = Object.fromEntries((entry.stats || []).map(x => [x.name, x.value]));
        equipos[entry.team.displayName] = {
          equipo: entry.team.displayName,
          pf: Number(s.avgPointsFor) || 0,
          pa: Number(s.avgPointsAgainst) || 0,
          w: Number(s.wins) || 0,
          l: Number(s.losses) || 0,
          dif: Number(s.differential) || 0,
          racha: s.streak
        };
      }
    }
    return { tipo: 'nba', equipos };
  }
  const temporada = temporadaFutbol(fecha);
  const json = await bajar(`https://site.api.espn.com/apis/v2/sports/soccer/${liga.espn}/standings?season=${temporada}`, 'json', 3);
  const entries = json.children?.[0]?.standings?.entries || [];
  const equipos = entries.map(entry => {
    const s = Object.fromEntries((entry.stats || []).map(x => [x.name, x.value]));
    return {
      equipo: entry.team.displayName,
      pj: Number(s.gamesPlayed) || 0,
      gf: Number(s.pointsFor) || 0,
      ga: Number(s.pointsAgainst) || 0,
      pts: Number(s.points) || 0,
      pos: Number(s.rank) || null
    };
  });
  const gp = equipos.reduce((a, e) => a + e.pj, 0);
  const gf = equipos.reduce((a, e) => a + e.gf, 0);
  return { tipo: 'futbol', equipos, media: gp > 0 ? gf / gp : 1.35 };
}

function buscarEquipo(equipos, nombre) {
  let mejor = null;
  for (const e of equipos) {
    const s = similitud(nombre, e.equipo || e);
    if (!mejor || s > mejor.s) mejor = { ...e, s };
  }
  return mejor && mejor.s >= 0.55 ? mejor : null;
}

function pct(p) {
  return `${(p * 100).toFixed(1).replace('.', ',')} %`;
}

function stat(etiqueta, local, visitante, mejor) {
  return { etiqueta, local: String(local), visitante: String(visitante), mejor };
}

function mejorDe(a, b, menorEsMejor = false) {
  if (a === b) return 'empate';
  if (menorEsMejor) return a < b ? 'local' : 'visitante';
  return a > b ? 'local' : 'visitante';
}

/* ---------- Construcción ---------- */

function construirFutbol(liga, espn, be, odds, tabla) {
  const local = espn.local;
  const visitante = espn.visitante;
  const g1 = grupoPrincipal(odds.g1, '0');
  const gB = grupoPrincipal(odds.gb, '0');
  const gD = grupoPrincipal(odds.gd, '0');
  const cuotas1 = g1 ? fusionarCuotas(g1, ['1', 'X', '2']) : [];
  const cuotasB = gB ? fusionarCuotas(gB, ['btts_si', 'btts_no']) : [];
  const cuotasD = gD ? fusionarCuotas(gD, ['dc_1x', 'dc_12', 'dc_x2']) : [];
  const gruposOU = Array.isArray(odds.gous) && odds.gous.length
    ? odds.gous
    : (grupoPrincipal(odds.gou, 'ou', 2.5) ? [grupoPrincipal(odds.gou, 'ou', 2.5)] : []);

  const th = buscarEquipo(tabla.equipos, local);
  const ta = buscarEquipo(tabla.equipos, visitante);
  const sinDatos = !th || !ta;
  const media = tabla.media || 1.35;
  let lh = media, la = media;
  if (th && ta && th.pj > 0 && ta.pj > 0) {
    const atk = t => 1 + 0.65 * (((t.gf / t.pj) / media) - 1);
    const def = t => 1 + 0.65 * (((t.ga / t.pj) / media) - 1);
    lh = media * atk(th) * def(ta) * 1.10;
    la = media * atk(ta) * def(th) * 0.90;
  } else if (th && th.pj > 0) {
    lh = media * (1 + 0.65 * (((th.gf / th.pj) / media) - 1)) * 1.10;
    la = media * (1 + 0.65 * (((th.ga / th.pj) / media) - 1)) * 0.90;
  } else if (ta && ta.pj > 0) {
    la = media * (1 + 0.65 * (((ta.gf / ta.pj) / media) - 1)) * 0.90;
    lh = media * (1 + 0.65 * (((ta.ga / ta.pj) / media) - 1)) * 1.10;
  }
  lh = Engine.clamp(lh, 0.35, 4.2);
  la = Engine.clamp(la, 0.35, 4.2);

  const evento = {
    id: `${espn.id}`,
    deporte: 'futbol',
    competicion: liga.nombre,
    pais: liga.pais,
    local,
    visitante,
    inicio: espn.inicio,
    estado: 'abierto',
    modelo: sinDatos
      ? { tipo: 'manual', muestra: liga.sinTabla ? 'Copa sin clasificación: solo consenso de casas' : 'Sin clasificación completa: solo consenso de casas' }
      : {
          tipo: 'poisson',
          lambda_local: Number(lh.toFixed(3)),
          lambda_visitante: Number(la.toFixed(3)),
          rho: -0.08,
          liga_media: Number(media.toFixed(3)),
          muestra: `${th.pj} y ${ta.pj} partidos`
        },
    stats: [],
    mercados: [],
    analisis: { tesis: [], riesgos: [] }
  };

  if (th && ta) {
    evento.stats = [
      stat('Puntos por partido', (th.pts / th.pj).toFixed(2), (ta.pts / ta.pj).toFixed(2), mejorDe(th.pts / th.pj, ta.pts / ta.pj)),
      stat('Goles a favor / partido', (th.gf / th.pj).toFixed(2), (ta.gf / ta.pj).toFixed(2), mejorDe(th.gf / th.pj, ta.gf / ta.pj)),
      stat('Goles en contra / partido', (th.ga / th.pj).toFixed(2), (ta.ga / ta.pj).toFixed(2), mejorDe(th.ga / th.pj, ta.ga / ta.pj, true)),
      stat('Diferencia de goles', th.gf - th.ga, ta.gf - ta.ga, mejorDe(th.gf - th.ga, ta.gf - ta.ga)),
      stat('Posición', th.pos ? `${th.pos}º` : '—', ta.pos ? `${ta.pos}º` : '—', th.pos && ta.pos ? mejorDe(th.pos, ta.pos, true) : 'empate')
    ];
  }

  if (cuotas1.length >= 2) {
    evento.mercados.push({
      id: '1x2',
      familia: 'resultado',
      nombre: 'Resultado final',
      factor: 1,
      opciones: [
        { codigo: '1', seleccion: local, prob_modelo: null },
        { codigo: 'X', seleccion: 'Empate', prob_modelo: null },
        { codigo: '2', seleccion: visitante, prob_modelo: null }
      ],
      cuotas: cuotas1
    });
  }
  const lineasOU = new Set();
  for (const grupo of gruposOU) {
    if (!grupo || grupo.linea == null || lineasOU.has(grupo.linea)) continue;
    const cuotasOU = fusionarCuotas(grupo, ['over', 'under']);
    if (cuotasOU.length < 2) continue;
    lineasOU.add(grupo.linea);
    evento.mercados.push({
      id: `ou-${grupo.linea}`,
      familia: 'goles',
      nombre: 'Total de goles',
      linea: grupo.linea,
      factor: 1,
      opciones: [
        { codigo: 'over', seleccion: `Más de ${grupo.linea}`, prob_modelo: null },
        { codigo: 'under', seleccion: `Menos de ${grupo.linea}`, prob_modelo: null }
      ],
      cuotas: cuotasOU
    });
  }
  if (cuotasB.length >= 2) {
    evento.mercados.push({
      id: 'btts',
      familia: 'goles',
      nombre: 'Ambos equipos marcan',
      factor: 1,
      opciones: [
        { codigo: 'btts_si', seleccion: 'Sí', prob_modelo: null },
        { codigo: 'btts_no', seleccion: 'No', prob_modelo: null }
      ],
      cuotas: cuotasB
    });
  }
  if (cuotasD.length >= 2) {
    evento.mercados.push({
      id: 'dc',
      familia: 'resultado',
      nombre: 'Doble oportunidad',
      factor: 2,
      opciones: [
        { codigo: 'dc_1x', seleccion: `${local} o empate`, prob_modelo: null },
        { codigo: 'dc_12', seleccion: `${local} o ${visitante}`, prob_modelo: null },
        { codigo: 'dc_x2', seleccion: `Empate o ${visitante}`, prob_modelo: null }
      ],
      cuotas: cuotasD
    });
  }

  const probs = Engine.probs1X2(Engine.matrizMarcadores(lh, la));
  const mercado1x2 = evento.mercados.find(m => m.id === '1x2');
  const best1 = mercado1x2 ? Engine.mejorCuota(mercado1x2, '1') : { cuota: 0, casa: '' };
  const bestX = mercado1x2 ? Engine.mejorCuota(mercado1x2, 'X') : { cuota: 0, casa: '' };
  const best2 = mercado1x2 ? Engine.mejorCuota(mercado1x2, '2') : { cuota: 0, casa: '' };
  if (sinDatos) {
    evento.analisis.tesis = [
      `${liga.nombre}: sin clasificación de liga para estos equipos, así que no inventamos un modelo. La probabilidad final sale del consenso de casas.`,
      `El mercado compara ${cuotas1.length} casas en el 1X2.`,
      `Mejores cuotas: ${best1.cuota.toFixed(2)} (${best1.casa}), ${bestX.cuota.toFixed(2)} (${bestX.casa}) y ${best2.cuota.toFixed(2)} (${best2.casa}).`
    ];
    evento.analisis.riesgos = [
      'Sin estadísticas de liga, el pick se basa en el precio y en el consenso; el modelo no aporta.',
      'En copas hay rotaciones y alineaciones sorpresa: revisa el once antes de apostar.',
      'Las cuotas de copa se mueven rápido; si baja la cuota, el edge puede desaparecer.'
    ];
  } else {
    evento.analisis.tesis = [
      `El modelo Poisson estima ${lh.toFixed(2)} goles para ${local} y ${la.toFixed(2)} para ${visitante}.`,
      `En la clasificación, ${local} promedia ${(th.pts / th.pj).toFixed(2)} puntos por partido y ${visitante} ${(ta.pts / ta.pj).toFixed(2)}.`,
      `El mercado compara ${cuotas1.length} casas: ${pct(probs['1'])} para ${local}, ${pct(probs.X)} para el empate y ${pct(probs['2'])} para ${visitante}.`,
      `Mejores cuotas del 1X2: ${best1.cuota.toFixed(2)} (${best1.casa}), ${bestX.cuota.toFixed(2)} (${bestX.casa}) y ${best2.cuota.toFixed(2)} (${best2.casa}).`
    ].slice(0, 4);
    evento.analisis.riesgos = [
      'El modelo usa clasificación y goles, no alineaciones, lesiones ni descanso.',
      'Las cuotas son una foto del momento; si se mueven mucho, la ventaja puede desaparecer.',
      'En equipos con pocos partidos o cambios de entrenador, el modelo pesa menos que el mercado.'
    ];
  }

  return Engine.recalcularEvento(evento);
}

function construirBaloncesto(liga, espn, be, odds, tabla) {
  const local = espn.local;
  const visitante = espn.visitante;
  const gML = grupoPrincipal(odds.gml, '0');
  const gOU = grupoPrincipal(odds.gou, 'ou', null);
  const gAH = grupoPrincipal(odds.gah, 'ou', null);

  const cuotasML = gML ? fusionarCuotas(gML, ['local', 'visitante']) : [];
  const cuotasOU = gOU ? fusionarCuotas(gOU, ['over', 'under']) : [];
  const cuotasAH = gAH ? fusionarCuotas(gAH, ['handicap_local', 'handicap_visitante']) : [];
  const gruposOU = Array.isArray(odds.gous) && odds.gous.length ? odds.gous : (gOU ? [gOU] : []);
  const gruposAH = Array.isArray(odds.gahs) && odds.gahs.length ? odds.gahs : (gAH ? [gAH] : []);

  const th = buscarEquipo(Object.values(tabla.equipos), local);
  const ta = buscarEquipo(Object.values(tabla.equipos), visitante);
  let margenBruto = 0;
  let totalBruto = 0;
  if (th && ta) {
    margenBruto = ((th.pf - th.pa) - (ta.pf - ta.pa)) / 2 + 2.8;
    totalBruto = (th.pf + ta.pa + ta.pf + th.pa) / 2;
  }
  margenBruto = Engine.clamp(margenBruto, -20, 20);
  totalBruto = Engine.clamp(totalBruto, 170, 280);

  // El modelo de totales de NBA es ruidoso (bajas, ritmo, descanso). Lo acercamos
  // a la línea del mercado para no inventar ventajas de 30 puntos porcentuales.
  const lineaTotal = gOU?.linea ?? null;
  const lineaHandicap = gAH?.linea ?? null;
  let total = totalBruto;
  let margen = margenBruto;
  if (lineaTotal != null) total = 0.35 * totalBruto + 0.65 * lineaTotal;
  if (lineaHandicap != null) margen = 0.45 * margenBruto + 0.55 * (-lineaHandicap);
  margen = Engine.clamp(margen, -20, 20);
  total = Engine.clamp(total, 170, 280);

  const evento = {
    id: `${espn.id}`,
    deporte: 'baloncesto',
    competicion: liga.nombre,
    pais: liga.pais,
    local,
    visitante,
    inicio: espn.inicio,
    estado: 'abierto',
    modelo: {
      tipo: 'normal',
      margen: Number(margen.toFixed(2)),
      total: Number(total.toFixed(1)),
      margen_bruto: Number(margenBruto.toFixed(2)),
      total_bruto: Number(totalBruto.toFixed(1)),
      linea_total: lineaTotal,
      linea_handicap: lineaHandicap,
      sd_margen: 13.5,
      sd_total: 24,
      muestra: th && ta ? `${th.w + th.l} y ${ta.w + ta.l} partidos` : 'media de la liga'
    },
    stats: [],
    mercados: [],
    analisis: { tesis: [], riesgos: [] }
  };

  if (th && ta) {
    evento.stats = [
      stat('Puntos a favor', th.pf.toFixed(1), ta.pf.toFixed(1), mejorDe(th.pf, ta.pf)),
      stat('Puntos en contra', th.pa.toFixed(1), ta.pa.toFixed(1), mejorDe(th.pa, ta.pa, true)),
      stat('Diferencia media', (th.pf - th.pa).toFixed(1), (ta.pf - ta.pa).toFixed(1), mejorDe(th.pf - th.pa, ta.pf - ta.pa)),
      stat('Récord', `${th.w}-${th.l}`, `${ta.w}-${ta.l}`, mejorDe(th.w / Math.max(1, th.w + th.l), ta.w / Math.max(1, ta.w + ta.l))),
      stat('Racha', th.racha ?? '—', ta.racha ?? '—', 'empate')
    ];
  }

  if (cuotasML.length >= 2) {
    evento.mercados.push({
      id: 'ml',
      familia: 'resultado',
      nombre: 'Ganador',
      factor: 1,
      opciones: [
        { codigo: 'local', seleccion: local, prob_modelo: null },
        { codigo: 'visitante', seleccion: visitante, prob_modelo: null }
      ],
      cuotas: cuotasML
    });
  }
  const lineasAH = new Set();
  for (const grupo of gruposAH) {
    if (!grupo || grupo.linea == null || lineasAH.has(grupo.linea)) continue;
    const cuotas = fusionarCuotas(grupo, ['handicap_local', 'handicap_visitante']);
    if (cuotas.length < 2) continue;
    lineasAH.add(grupo.linea);
    const linea = grupo.linea;
    evento.mercados.push({
      id: `ah-${linea}`,
      familia: 'handicap',
      nombre: 'Handicap',
      linea,
      factor: 1,
      opciones: [
        { codigo: 'handicap_local', seleccion: `${local} ${linea > 0 ? '+' : ''}${linea}`, prob_modelo: null },
        { codigo: 'handicap_visitante', seleccion: `${visitante} ${-linea > 0 ? '+' : ''}${-linea}`, prob_modelo: null }
      ],
      cuotas
    });
  }
  const lineasOU = new Set();
  for (const grupo of gruposOU) {
    if (!grupo || grupo.linea == null || lineasOU.has(grupo.linea)) continue;
    const cuotas = fusionarCuotas(grupo, ['over', 'under']);
    if (cuotas.length < 2) continue;
    lineasOU.add(grupo.linea);
    evento.mercados.push({
      id: `ou-${grupo.linea}`,
      familia: 'goles',
      nombre: 'Total de puntos',
      linea: grupo.linea,
      factor: 1,
      opciones: [
        { codigo: 'over', seleccion: `Más de ${grupo.linea}`, prob_modelo: null },
        { codigo: 'under', seleccion: `Menos de ${grupo.linea}`, prob_modelo: null }
      ],
      cuotas
    });
  }

  const pML = Engine.normalCdf(margen / 13.5);
  evento.analisis.tesis = [
    `El modelo proyecta un margen de ${margen > 0 ? '+' : ''}${margen.toFixed(1)} para ${local} y un total de ${total.toFixed(1)} puntos (ajustado a la línea del mercado).`,
    `Línea del mercado: total ${lineaTotal ?? '—'} y handicap ${lineaHandicap != null ? (lineaHandicap > 0 ? '+' : '') + lineaHandicap : '—'}. Se comparan ${cuotasML.length} casas para el ganador y ${cuotasOU.length} para el total.`,
    th && ta ? `Registros: ${local} ${th.w}-${th.l}; ${visitante} ${ta.w}-${ta.l}.` : 'Sin clasificación completa para ambos equipos.',
    `Probabilidad del modelo para ${local}: ${pct(pML)}; para ${visitante}: ${pct(1 - pML)}.`
  ];
  evento.analisis.riesgos = [
    'El modelo usa averages de temporada; no descuenta bajas de última hora ni gestión de minutos.',
    'Las cuotas de totales y hándicaps se mueven rápido con noticias de alineaciones.',
    'En NBA, el descanso y los viajes pesan: revisa quién juega antes de apostar.'
  ];

  return Engine.recalcularEvento(evento);
}

/* ---------- Flujo principal ---------- */

function guardarDatos(datos, fecha) {
  const salida = path.join(RAIZ, 'data', 'apuestas-actual.json');
  const archivo = path.join(RAIZ, 'data', `apuestas-${fecha}.json`);
  if (opciones.dry) {
    console.log('\n(dry) no se ha escrito nada');
    return;
  }
  fs.mkdirSync(path.dirname(salida), { recursive: true });
  const temporal = `${salida}.tmp`;
  const json = JSON.stringify(datos, null, 2) + '\n';
  fs.writeFileSync(temporal, json, 'utf8');
  fs.renameSync(temporal, salida);
  fs.writeFileSync(archivo, json, 'utf8');
  const kb = (Buffer.byteLength(json) / 1024).toFixed(0);
  console.log(`\n✓ ${path.relative(RAIZ, salida)} (${kb} KB)`);
  console.log(`✓ ${path.relative(RAIZ, archivo)}`);
}

async function main() {
  const fecha = opciones.fecha || fechaMadridHoy();
  const apiKey = process.env.ODDS_API_KEY || '';
  const fuentes = [
    'ESPN (calendario, clasificaciones y estadísticas)',
    apiKey ? 'The Odds API (cuotas multi-casa)' : 'BetExplorer (comparativa de cuotas de casas)'
  ];
  console.log(`\nDIEZ · generador de datos · ${fecha}`);
  console.log(`Fuente de cuotas: ${apiKey ? 'The Odds API' : 'BetExplorer (sin API key)'}`);
  const beCache = new Map();
  const tablaCache = new Map();
  const eventos = [];
  let programados = 0;
  let erroresCalendario = 0;

  for (const liga of LIGAS) {
    console.log(`\n→ ${liga.nombre} (${liga.espn})`);
    let espnEventos = [];
    try {
      espnEventos = await eventosESPN(liga, fecha);
    } catch (e) {
      erroresCalendario++;
      console.warn(`  · sin calendario ESPN: ${e.message}`);
      continue;
    }
    programados += espnEventos.length;
    if (!espnEventos.length) {
      console.log('  · sin partidos programados');
      continue;
    }

    let apiEventos = [];
    let beEventos = [];
    if (apiKey) {
      try {
        apiEventos = await oddsApi.eventosLiga(liga, apiKey);
      } catch (e) {
        console.warn(`  · sin cuotas de The Odds API: ${e.message}`);
      }
      if (!apiEventos.length) console.log('  · sin eventos en The Odds API');
    } else {
      try {
        if (!beCache.has(liga.be)) {
          const html = await bajar(liga.be, 'texto', 2);
          beCache.set(liga.be, eventosBetExplorer(html));
        }
        beEventos = beCache.get(liga.be);
      } catch (e) {
        console.warn(`  · sin página de cuotas: ${e.message}`);
      }
    }

    let tabla = null;
    if (!liga.sinTabla) {
      try {
        if (!tablaCache.has(liga.espn)) {
          tablaCache.set(liga.espn, await clasificacion(liga, fecha));
        }
        tabla = tablaCache.get(liga.espn);
      } catch (e) {
        console.warn(`  · sin clasificación: ${e.message}`);
      }
    }

    for (const espn of espnEventos) {
      if (eventos.length >= opciones.limiteEventos) break;
      let referencia = null;
      let odds = {};
      if (apiKey) {
        referencia = emparejarApi(espn, apiEventos);
        if (!referencia) {
          console.log(`  · ${espn.local} - ${espn.visitante}: sin emparejar en The Odds API`);
          continue;
        }
        odds = liga.deporte === 'futbol'
          ? oddsApi.gruposFutbol(referencia)
          : oddsApi.gruposBaloncesto(referencia);
      } else {
        referencia = emparejar(espn, beEventos);
        if (!referencia) {
          console.log(`  · ${espn.local} - ${espn.visitante}: sin emparejar en BetExplorer`);
          continue;
        }
        try {
          if (liga.deporte === 'futbol') {
            odds = {
              g1: await cuotasBetExplorer(referencia.id, '1x2'),
              gou: await cuotasBetExplorer(referencia.id, 'ou'),
              gb: await cuotasBetExplorer(referencia.id, 'bts'),
              gd: await cuotasBetExplorer(referencia.id, 'dc')
            };
          } else {
            odds = {
              gml: await cuotasBetExplorer(referencia.id, 'ml'),
              gou: await cuotasBetExplorer(referencia.id, 'ou'),
              gah: await cuotasBetExplorer(referencia.id, 'ah')
            };
          }
        } catch (e) {
          console.warn(`  · ${espn.local} - ${espn.visitante}: error de cuotas (${e.message})`);
          continue;
        }
      }

      const mercadoCount = Object.values(odds).reduce((a, g) => a + (g?.length || 0), 0);
      if (!mercadoCount) {
        console.log(`  · ${espn.local} - ${espn.visitante}: sin cuotas`);
        continue;
      }

      const evento = liga.deporte === 'futbol'
        ? construirFutbol(liga, espn, referencia, odds, tabla || { tipo: 'futbol', equipos: [], media: 1.35 })
        : construirBaloncesto(liga, espn, referencia, odds, tabla || { tipo: 'nba', equipos: {} });

      if (!evento.mercados.length) {
        console.log(`  · ${espn.local} - ${espn.visitante}: mercados vacíos`);
        continue;
      }
      eventos.push(evento);
      console.log(`  ✓ ${espn.local} - ${espn.visitante} (${evento.mercados.length} mercados, ${evento.mercados.reduce((a, m) => a + m.cuotas.length, 0)} libros)`);
      await sleep(120);
    }
    if (eventos.length >= opciones.limiteEventos) break;
  }

  const ahora = new Intl.DateTimeFormat('es-ES', {
    timeZone: 'Europe/Madrid', dateStyle: 'short', timeStyle: 'short'
  }).format(new Date());

  if (!eventos.length) {
    if (programados === 0 && erroresCalendario === 0) {
      const datosVacio = {
        meta: {
          version: 1,
          titulo: 'Las 10 del día',
          fecha,
          actualizado: new Date().toISOString(),
          actualizado_texto: ahora,
          origen: 'real',
          fuentes,
          casas: 0,
          eventos: 0,
          mercados: 0,
          moneda: 'EUR',
          banca_sugerida: 1000,
          sin_eventos: true,
          aviso: 'Hoy no hay partidos programados en las ligas cubiertas. No hay apuestas que analizar; vuelve en la próxima jornada.'
        },
        ajustes: AJUSTES,
        eventos: []
      };
      guardarDatos(datosVacio, fecha);
      console.log('\nSin partidos programados hoy: jornada vacía publicada.');
      return;
    }
    throw new Error('No se ha generado ningún evento. Revisa la fecha o la conexión.');
  }

  const casas = new Set();
  let totalMercados = 0;
  for (const e of eventos) {
    for (const m of e.mercados) {
      totalMercados++;
      for (const l of m.cuotas) casas.add(l.casa);
    }
  }

  // Control de calidad: si la fuente devuelve una jornada pobre, no pisamos
  // el último JSON bueno. Esto evita que un geobloqueo deje la web sin picks.
  const minEventos = Number(process.env.DIEZ_MIN_EVENTOS || 1);
  const minCasas = Number(process.env.DIEZ_MIN_CASAS || 2);
  if (eventos.length < minEventos || casas.size < minCasas) {
    throw new Error(`Calidad insuficiente: ${eventos.length} eventos y ${casas.size} casas (mínimo ${minEventos} y ${minCasas}). No se sobrescribe el JSON anterior.`);
  }

  const datos = {
    meta: {
      version: 1,
      titulo: 'Las 10 del día',
      fecha,
      actualizado: new Date().toISOString(),
      actualizado_texto: ahora,
      origen: 'real',
      fuentes,
      casas: casas.size,
      eventos: eventos.length,
      mercados: totalMercados,
      moneda: 'EUR',
      banca_sugerida: 1000,
      aviso: `Cuotas comparadas el ${ahora} (Europe/Madrid). Son cuotas de mercado y pueden cambiar. No hay ninguna apuesta garantizada. 18+.`
    },
    ajustes: AJUSTES,
    eventos
  };

  guardarDatos(datos, fecha);

  const res = Engine.seleccionar(eventos, AJUSTES, AJUSTES.perfil, 10);
  const conValor = res.evaluados.filter(c => c.edge >= 0.02 && c.nCasas >= 3).length;
  console.log(`\nEventos: ${eventos.length} · mercados: ${totalMercados} · casas: ${casas.size} · picks con valor: ${conValor}`);
  console.log(`Selección por defecto (${AJUSTES.perfil}): ${res.picks.length} picks${res.aviso ? ` · ${res.aviso}` : ''}`);
  res.picks.forEach((c, i) => {
    console.log(`  ${String(i + 1).padStart(2, '0')} | ${c.confianza.toString().padStart(3)} | ${c.local} - ${c.visitante} | ${c.mercado}: ${c.seleccion} | ${c.cuota.toFixed(2)} ${c.casa} | p ${pct(c.pFinal)} | edge ${(c.edge * 100).toFixed(1)} %`);
  });
}

if (require.main === module) {
  main().catch(e => {
    console.error('\n✗ Error:', e.message);
    if (opciones.debug) console.error(e);
    process.exitCode = 1;
  });
}

module.exports = { LIGAS };
