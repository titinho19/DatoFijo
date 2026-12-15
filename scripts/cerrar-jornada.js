/* Cierra una jornada: recalcula los picks por defecto con el motor, consulta
   los resultados finales en ESPN y añade el día a data/historial.json.

   Uso:
     node scripts/cerrar-jornada.js
     node scripts/cerrar-jornada.js --fecha=2026-12-14

   Sin --fecha toma ayer en horario de Madrid. Si algún evento aún no ha
   terminado, no escribe nada y sale con código 0 para no romper el workflow.
*/
'use strict';

const fs = require('fs');
const path = require('path');
const Engine = require('../assets/js/engine.js');
const { LIGAS } = require('./generar-datos.js');

const RAIZ = path.resolve(__dirname, '..');
const UA = 'Mozilla/5.0 (compatible; DIEZ-historial/1.0)';

function opciones(argv) {
  const out = {};
  for (const a of argv.slice(2)) {
    const m = a.match(/^--([^=]+)=(.*)$/);
    if (m) out[m[1]] = m[2];
    else if (a.startsWith('--')) out[a.slice(2)] = true;
  }
  return out;
}

const args = opciones(process.argv);

function fechaMadrid(offsetDias = 0) {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(Date.now() + offsetDias * 86400000));
  const get = t => partes.find(p => p.type === t)?.value;
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function moverFecha(fecha, dias) {
  const d = new Date(`${fecha}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function redondear(n, decimales = 2) {
  const f = 10 ** decimales;
  return Math.round((Number(n) + Number.EPSILON) * f) / f;
}

const esperar = ms => new Promise(r => setTimeout(r, ms));

async function getJson(url) {
  let ultimo;
  for (let intento = 1; intento <= 3; intento++) {
    try {
      const r = await fetch(url, { headers: { 'user-agent': UA }, signal: AbortSignal.timeout(20000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return await r.json();
    } catch (e) {
      ultimo = e;
      if (intento < 3) await esperar(500 * intento);
    }
  }
  throw ultimo;
}

async function marcadorLiga(liga, fecha) {
  const deporte = liga.deporte === 'baloncesto' ? 'basketball' : 'soccer';
  const compacta = fecha.replace(/-/g, '');
  const json = await getJson(`https://site.api.espn.com/apis/site/v2/sports/${deporte}/${liga.espn}/scoreboard?dates=${compacta}`);
  const mapa = new Map();
  for (const e of json.events || []) {
    const comp = e.competitions?.[0];
    const local = (comp?.competitors || []).find(c => c.homeAway === 'home');
    const visitante = (comp?.competitors || []).find(c => c.homeAway === 'away');
    if (!local || !visitante) continue;
    const sl = Number(local.score);
    const sv = Number(visitante.score);
    mapa.set(String(e.id), {
      estado: e.status?.type?.state || '',
      detalle: e.status?.type?.detail || '',
      scoreLocal: Number.isFinite(sl) ? sl : null,
      scoreVisitante: Number.isFinite(sv) ? sv : null
    });
  }
  return mapa;
}

// true = acierta, false = falla, null = nulo (se devuelve el stake), undefined = mercado no soportado.
function resultadoPick(pick, marcador) {
  const local = marcador.scoreLocal;
  const visitante = marcador.scoreVisitante;
  const total = local + visitante;
  const id = String(pick.mercadoId || '');
  const codigo = String(pick.codigo || '');

  if (id === '1x2') {
    if (local > visitante) return codigo === '1';
    if (local < visitante) return codigo === '2';
    return codigo === 'X';
  }
  if (id === 'ml') {
    if (local > visitante) return codigo === 'local';
    if (visitante > local) return codigo === 'visitante';
    return false;
  }
  if (id === 'dc') {
    if (codigo === 'dc_1x') return local >= visitante;
    if (codigo === 'dc_x2') return visitante >= local;
    if (codigo === 'dc_12') return local !== visitante;
    return undefined;
  }
  if (id === 'btts') {
    const si = local > 0 && visitante > 0;
    if (codigo === 'btts_si') return si;
    if (codigo === 'btts_no') return !si;
    return undefined;
  }
  if (id.startsWith('ou-')) {
    const linea = Number(pick.linea ?? id.slice(3));
    if (!Number.isFinite(linea)) return undefined;
    if (total === linea) return null;
    if (codigo === 'over') return total > linea;
    if (codigo === 'under') return total < linea;
    return undefined;
  }
  if (id.startsWith('ah-')) {
    const linea = Number(pick.linea ?? id.slice(3));
    if (!Number.isFinite(linea)) return undefined;
    if (codigo === 'handicap_local') {
      const margen = local + linea - visitante;
      return margen === 0 ? null : margen > 0;
    }
    if (codigo === 'handicap_visitante') {
      const margen = visitante - linea - local;
      return margen === 0 ? null : margen > 0;
    }
    return undefined;
  }
  return undefined;
}

async function main() {
  const fecha = args.fecha || fechaMadrid(-1);
  const archivoDia = path.join(RAIZ, 'data', `apuestas-${fecha}.json`);
  if (!fs.existsSync(archivoDia)) {
    console.log(`Cierre ${fecha}: no existe ${path.relative(RAIZ, archivoDia)}; nada que cerrar.`);
    return;
  }

  const datos = JSON.parse(fs.readFileSync(archivoDia, 'utf8'));
  const ajustes = datos.ajustes || {};
  const perfil = ajustes.perfil || 'equilibrado';
  const res = Engine.seleccionar(datos.eventos || [], ajustes, perfil, 10);
  const picks = res.picks || [];
  if (!picks.length) {
    console.log(`Cierre ${fecha}: la jornada no tiene picks que cerrar.`);
    return;
  }

  const eventos = new Map((datos.eventos || []).map(e => [String(e.id), e]));
  const ligasPorNombre = new Map(LIGAS.map(l => [l.nombre, l]));
  const resultados = new Map();

  const idsPorLiga = new Map();
  for (const p of picks) {
    const ev = eventos.get(String(p.eventoId));
    const liga = ligasPorNombre.get(ev?.competicion);
    if (!liga) continue;
    if (!idsPorLiga.has(liga.nombre)) idsPorLiga.set(liga.nombre, { liga, ids: new Set() });
    idsPorLiga.get(liga.nombre).ids.add(String(p.eventoId));
  }

  for (const { liga, ids } of idsPorLiga.values()) {
    try {
      const mapa = await marcadorLiga(liga, fecha);
      const faltan = [];
      for (const id of ids) {
        if (mapa.has(id)) resultados.set(id, mapa.get(id));
        else faltan.push(id);
      }
      if (faltan.length) {
        for (const delta of [-1, 1]) {
          if (!faltan.some(id => !resultados.has(id))) break;
          const otro = await marcadorLiga(liga, moverFecha(fecha, delta));
          for (const id of faltan) {
            if (!resultados.has(id) && otro.has(id)) resultados.set(id, otro.get(id));
          }
        }
      }
    } catch (e) {
      console.warn(`Cierre ${fecha}: sin marcadores de ESPN para ${liga.nombre} (${e.message}).`);
    }
  }

  const pendientes = picks.filter(p => {
    const r = resultados.get(String(p.eventoId));
    return !r || r.estado !== 'post' || r.scoreLocal == null || r.scoreVisitante == null;
  });
  if (pendientes.length) {
    console.log(`Cierre ${fecha}: ${pendientes.length} de ${picks.length} picks aún no tienen resultado final. No se añade al historial.`);
    for (const p of pendientes.slice(0, 10)) {
      const r = resultados.get(String(p.eventoId));
      console.log(`  · ${p.local} - ${p.visitante}: ${r ? `${r.estado} ${r.detalle}` : 'sin marcador'}`);
    }
    return;
  }

  const stakeU = picks.reduce((a, p) => a + (Number(p.stakeU) || 0), 0);
  let retornoU = 0;
  let acertadas = 0;
  const detalle = [];
  for (const p of picks) {
    const r = resultados.get(String(p.eventoId));
    const gana = resultadoPick(p, r);
    if (gana === undefined) {
      console.log(`Cierre ${fecha}: mercado no soportado (${p.mercadoId}); no se añade al historial.`);
      return;
    }
    const stakePick = Number(p.stakeU) || 0;
    const cuota = Number(p.cuota) || 0;
    let retornoPick = 0;
    if (gana === true) {
      acertadas++;
      retornoPick = stakePick * cuota;
      retornoU += retornoPick;
    } else if (gana === null) {
      retornoPick = stakePick;
      retornoU += retornoPick;
    }
    detalle.push({
      eventoId: String(p.eventoId),
      local: p.local,
      visitante: p.visitante,
      competicion: p.competicion,
      inicio: p.inicio,
      mercado: p.mercado,
      seleccion: p.seleccion,
      cuota: redondear(cuota, 2),
      casa: p.casa,
      stake_u: redondear(stakePick, 2),
      resultado: gana === true ? 'acierto' : gana === null ? 'nulo' : 'fallo',
      retorno_u: redondear(retornoPick, 2),
      marcador: `${r.scoreLocal}-${r.scoreVisitante}`
    });
  }

  const stake = redondear(stakeU, 2);
  const retorno = redondear(retornoU, 2);
  const dia = {
    fecha,
    perfil,
    picks: picks.length,
    acertadas,
    stake_u: stake,
    retorno_u: retorno,
    beneficio_u: redondear(retorno - stake, 2),
    detalle
  };

  const rutaHistorial = path.join(RAIZ, 'data', 'historial.json');
  let historial = {
    actualizado: fechaMadrid(0),
    nota: 'Historial real de jornadas cerradas. Solo se añaden resultados finales.',
    dias: []
  };
  if (fs.existsSync(rutaHistorial)) {
    try {
      const leido = JSON.parse(fs.readFileSync(rutaHistorial, 'utf8'));
      historial = { ...historial, ...leido };
      if (!Array.isArray(historial.dias)) historial.dias = [];
    } catch (e) {
      console.warn(`Historial existente ilegible (${e.message}); se recrea.`);
    }
  }

  const anterior = historial.dias.find(d => d && d.fecha === fecha);
  const campos = ['perfil', 'picks', 'acertadas', 'stake_u', 'retorno_u', 'beneficio_u'];
  const detalleIgual = JSON.stringify(anterior?.detalle || []) === JSON.stringify(dia.detalle);
  const igual = anterior && campos.every(k => anterior[k] === dia[k]) && detalleIgual;
  if (igual) {
    console.log(`Cierre ${fecha}: ya estaba en el historial (${dia.acertadas}/${dia.picks} aciertos, ${dia.beneficio_u >= 0 ? '+' : ''}${dia.beneficio_u} u). Sin cambios.`);
    return;
  }

  const dias = historial.dias.filter(d => d && d.fecha !== fecha);
  dias.push(dia);
  dias.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  historial.dias = dias;
  historial.actualizado = fechaMadrid(0);
  if (!historial.nota) historial.nota = 'Historial real de jornadas cerradas. Solo se añaden resultados finales.';

  const temporal = `${rutaHistorial}.tmp`;
  fs.writeFileSync(temporal, JSON.stringify(historial, null, 2) + '\n', 'utf8');
  fs.renameSync(temporal, rutaHistorial);

  const roi = stake > 0 ? (retorno - stake) / stake : 0;
  console.log(`✓ Jornada ${fecha} cerrada: ${dia.acertadas}/${dia.picks} aciertos · stake ${stake.toFixed(2)} u · retorno ${retorno.toFixed(2)} u · beneficio ${dia.beneficio_u >= 0 ? '+' : ''}${dia.beneficio_u.toFixed(2)} u · ROI ${(roi * 100).toFixed(1)} %`);
}

if (require.main === module) {
  main().catch(e => {
    console.error('\n✗ Error cerrando jornada:', e.message);
    process.exitCode = 1;
  });
}

module.exports = { resultadoPick };
