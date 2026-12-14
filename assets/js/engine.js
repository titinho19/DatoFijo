/* Motor de análisis de apuestas.
   Funciones puras: reciben datos, devuelven números. Sin DOM.
   Se usa en el navegador (window.Engine) y en Node (module.exports). */
const Engine = (() => {
  const DEPORTES = {
    futbol: { nombre: 'Fútbol', icono: 'balon' },
    baloncesto: { nombre: 'Baloncesto', icono: 'canasta' },
    tenis: { nombre: 'Tenis', icono: 'raqueta' },
    nfl: { nombre: 'NFL', icono: 'nfl' },
    beisbol: { nombre: 'Béisbol', icono: 'beisbol' },
    hockey: { nombre: 'Hockey', icono: 'hockey' },
    otros: { nombre: 'Otros', icono: 'punto' }
  };

  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

  /* ---------- Distribuciones ---------- */

  function poisson(k, lambda) {
    if (!(lambda > 0)) return k === 0 ? 1 : 0;
    let p = Math.exp(-lambda);
    for (let i = 1; i <= k; i++) p *= lambda / i;
    return p;
  }

  // Matriz de marcadores Poisson con corrección Dixon-Coles para resultados cortos.
  function matrizMarcadores(lh, la, rho = -0.08, max = 10) {
    const m = [];
    let total = 0;
    for (let i = 0; i <= max; i++) {
      m[i] = [];
      for (let j = 0; j <= max; j++) {
        let tau = 1;
        if (i === 0 && j === 0) tau = 1 - lh * la * rho;
        else if (i === 0 && j === 1) tau = 1 + lh * rho;
        else if (i === 1 && j === 0) tau = 1 + la * rho;
        else if (i === 1 && j === 1) tau = 1 - rho;
        const v = poisson(i, lh) * poisson(j, la) * Math.max(tau, 0);
        m[i][j] = v;
        total += v;
      }
    }
    if (total > 0) for (const fila of m) for (let j = 0; j < fila.length; j++) fila[j] /= total;
    return m;
  }

  function probs1X2(m) {
    const p = { '1': 0, X: 0, '2': 0 };
    m.forEach((fila, i) => fila.forEach((v, j) => {
      if (i > j) p['1'] += v;
      else if (i === j) p.X += v;
      else p['2'] += v;
    }));
    return p;
  }

  function probGoles(m, linea, lado) {
    let p = 0;
    m.forEach((fila, i) => fila.forEach((v, j) => {
      const total = i + j;
      if (lado === 'over' ? total > linea : total < linea) p += v;
    }));
    return p;
  }

  function probBTTS(m) {
    let p = 0;
    m.forEach((fila, i) => fila.forEach((v, j) => { if (i > 0 && j > 0) p += v; }));
    return p;
  }

  // Aproximación de la función error (Abramowitz y Stegun 7.1.26).
  function erf(x) {
    const signo = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const y = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
    return signo * y;
  }

  function normalCdf(x) {
    return 0.5 * (1 + erf(x / Math.SQRT2));
  }

  /* ---------- Mercado ---------- */

  function implicita(cuota) {
    return cuota > 1 ? 1 / cuota : null;
  }

  // Quita el margen de una casa. factor = 2 para mercados solapados (doble oportunidad).
  function quitarMargen(cuotas, factor = 1) {
    const inv = cuotas.map(c => (c > 1 ? 1 / c : 0));
    const suma = inv.reduce((a, b) => a + b, 0);
    if (!(suma > 0)) return null;
    return inv.map(v => v / (suma / factor));
  }

  function codigosDe(mercado) {
    return Array.isArray(mercado?.opciones) ? mercado.opciones.map(o => o.codigo) : [];
  }

  // Consenso de casas para una selección concreta de un mercado.
  function consensoMercado(mercado, codigo) {
    const codigos = codigosDe(mercado);
    const idx = codigos.indexOf(codigo);
    if (idx < 0) return null;
    const factor = mercado.factor || 1;
    const probs = [];
    let margen = 0;
    const cuotasLibros = Array.isArray(mercado.cuotas) ? mercado.cuotas : [];
    for (const libro of cuotasLibros) {
      if (!libro.odds) continue;
      const cuotas = codigos.map(c => Number(libro.odds[c]));
      if (cuotas.some(c => !(c > 1))) continue;
      const normal = quitarMargen(cuotas, factor);
      if (!normal) continue;
      const suma = cuotas.reduce((a, c) => a + 1 / c, 0);
      margen += suma - factor;
      probs.push(normal);
    }
    if (!probs.length) return null;
    const p = probs.reduce((a, arr) => a + arr[idx], 0) / probs.length;
    const dispersion = Math.sqrt(probs.reduce((a, arr) => a + (arr[idx] - p) ** 2, 0) / probs.length);
    return {
      p,
      dispersion,
      n: probs.length,
      margen: margen / probs.length,
      cuotaJusta: 1 / p
    };
  }

  function mejorCuota(mercado, codigo) {
    let mejor = { cuota: 0, casa: '' };
    const cuotas = Array.isArray(mercado?.cuotas) ? mercado.cuotas : [];
    for (const libro of cuotas) {
      const c = Number(libro.odds?.[codigo]);
      if (c > mejor.cuota) mejor = { cuota: c, casa: libro.casa };
    }
    return mejor;
  }

  function cuotaMedia(mercado, codigo) {
    const valores = (Array.isArray(mercado?.cuotas) ? mercado.cuotas : [])
      .map(l => Number(l.odds?.[codigo]))
      .filter(c => c > 1);
    if (!valores.length) return null;
    return valores.reduce((a, b) => a + b, 0) / valores.length;
  }

  /* ---------- Modelo ---------- */

  function probModeloOpcion(evento, mercado, opcion) {
    if (opcion.prob_modelo != null) return Number(opcion.prob_modelo);
    const modelo = evento.modelo || {};
    const familia = mercado.familia || 'otros';
    if (modelo.tipo === 'poisson' && (familia === 'resultado' || familia === 'goles')) {
      const m = matrizMarcadores(modelo.lambda_local, modelo.lambda_visitante, modelo.rho ?? -0.08);
      const p = probs1X2(m);
      switch (opcion.codigo) {
        case '1': return p['1'];
        case 'X': return p.X;
        case '2': return p['2'];
        case 'dc_1x': return p['1'] + p.X;
        case 'dc_12': return p['1'] + p['2'];
        case 'dc_x2': return p.X + p['2'];
        case 'over': return probGoles(m, mercado.linea, 'over');
        case 'under': return probGoles(m, mercado.linea, 'under');
        case 'btts_si': return probBTTS(m);
        case 'btts_no': return 1 - probBTTS(m);
        default: return null;
      }
    }
    if (modelo.tipo === 'normal' && (familia === 'resultado' || familia === 'goles' || familia === 'handicap')) {
      const margen = Number(modelo.margen) || 0;
      const total = Number(modelo.total) || 0;
      const sdM = Number(modelo.sd_margen) || 12;
      const sdT = Number(modelo.sd_total) || 18;
      switch (opcion.codigo) {
        case 'local': return normalCdf(margen / sdM);
        case 'visitante': return 1 - normalCdf(margen / sdM);
        case 'over': return 1 - normalCdf((mercado.linea - total) / sdT);
        case 'under': return normalCdf((mercado.linea - total) / sdT);
        case 'handicap_local': return normalCdf((margen + mercado.linea) / sdM);
        case 'handicap_visitante': return 1 - normalCdf((margen + mercado.linea) / sdM);
        default: return null;
      }
    }
    return null;
  }

  function recalcularEvento(evento) {
    const modelo = evento.modelo || {};
    if (modelo.tipo !== 'poisson' && modelo.tipo !== 'normal') return evento;
    const mercados = Array.isArray(evento.mercados) ? evento.mercados : [];
    for (const mercado of mercados) {
      for (const opcion of (Array.isArray(mercado.opciones) ? mercado.opciones : [])) {
        if (opcion.codigo === 'custom') continue;
        const p = probModeloOpcion(evento, mercado, { ...opcion, prob_modelo: null });
        if (p != null && Number.isFinite(p)) opcion.prob_modelo = clamp(p, 0.001, 0.999);
      }
    }
    return evento;
  }

  /* ---------- Evaluación ---------- */

  function multiplicadorFamilia(familia) {
    return {
      resultado: 1,
      goles: 0.96,
      handicap: 0.94,
      corners: 0.86,
      tarjetas: 0.84,
      jugador: 0.8,
      otros: 0.9
    }[familia] || 0.9;
  }

  function confianza({ p, edge, n, dispersion, div, familia, tieneModelo }) {
    const pN = clamp((p - 0.45) / 0.40, 0, 1);
    const eN = clamp(edge / 0.06, 0, 1);
    const aN = clamp(1 - dispersion / 0.06, 0, 1);
    const nN = clamp((n - 2) / 5, 0, 1);
    const mN = tieneModelo ? 1 : 0.5;
    let s = 0.30 * pN + 0.30 * eN + 0.16 * aN + 0.10 * nN + 0.14 * mN;
    if (div > 0.12) s *= 0.88;
    if (div > 0.20) s *= 0.90;
    if (edge < 0) s *= 0.92;
    s *= multiplicadorFamilia(familia);
    return Math.round(100 * clamp(0.18 + 0.82 * s, 0, 1));
  }

  function etiquetaConfianza(c) {
    if (c >= 70) return 'Alta';
    if (c >= 55) return 'Media';
    return 'Especulativa';
  }

  function evaluarOpcion(evento, mercado, opcion, cfg) {
    const consenso = consensoMercado(mercado, opcion.codigo);
    const best = mejorCuota(mercado, opcion.codigo);
    if (!consenso || !(best.cuota > 1)) return null;
    const pMercado = consenso.p;
    const modelo = probModeloOpcion(evento, mercado, opcion);
    const tieneModelo = modelo != null && Number.isFinite(modelo);
    const pModelo = tieneModelo ? clamp(modelo, 0.001, 0.999) : pMercado;
    const div = Math.abs(pModelo - pMercado);
    const peso = div > 0.15 ? cfg.peso_modelo * 0.5 : cfg.peso_modelo;
    const delta = clamp(peso * (pModelo - pMercado), -cfg.desvio_max, cfg.desvio_max);
    const pFinal = clamp(pMercado + delta, 0.001, 0.999);
    const cuota = best.cuota;
    const edge = pFinal * cuota - 1;
    const b = cuota - 1;
    const kelly = b > 0 ? (pFinal * b - (1 - pFinal)) / b : 0;
    const baseStake = cfg.stake_base || 0;
    const stakeCrudo = clamp(baseStake + Math.max(0, kelly) * cfg.fraccion_kelly * 100, baseStake > 0 ? baseStake : 0, cfg.max_unidades);
    const stakeU = Math.round(stakeCrudo * 100) / 100;
    const c = confianza({
      p: pFinal,
      edge,
      n: consenso.n,
      dispersion: consenso.dispersion,
      div,
      familia: mercado.familia,
      tieneModelo
    });
    const puntuacion = c
      + 10 * clamp(edge / 0.05, 0, 1)
      + 6 * clamp((pFinal - 0.5) / 0.25, 0, 1);
    return {
      id: `${evento.id}:${mercado.id}:${opcion.codigo}`,
      eventoId: evento.id,
      deporte: evento.deporte,
      competicion: evento.competicion,
      pais: evento.pais,
      local: evento.local,
      visitante: evento.visitante,
      inicio: evento.inicio,
      mercadoId: mercado.id,
      mercado: mercado.nombre,
      familia: mercado.familia,
      linea: mercado.linea ?? null,
      codigo: opcion.codigo,
      seleccion: opcion.seleccion,
      cuota,
      casa: best.casa,
      cuotaMedia: cuotaMedia(mercado, opcion.codigo),
      cuotaJusta: 1 / pFinal,
      pModelo,
      pMercado,
      pFinal,
      dispersion: consenso.dispersion,
      nCasas: consenso.n,
      margenCasas: consenso.margen,
      div,
      edge,
      kelly: Math.max(0, kelly),
      stakeU,
      confianza: c,
      etiqueta: etiquetaConfianza(c),
      puntuacion,
      tieneModelo,
      cuotaOutlier: cuota > (cuotaMedia(mercado, opcion.codigo) || cuota) * 1.06
    };
  }

  function evaluarEvento(evento, cfg) {
    const out = [];
    const mercados = Array.isArray(evento.mercados) ? evento.mercados : [];
    for (const mercado of mercados) {
      for (const opcion of (Array.isArray(mercado.opciones) ? mercado.opciones : [])) {
        const pick = evaluarOpcion(evento, mercado, opcion, cfg);
        if (pick) out.push(pick);
      }
    }
    return out;
  }

  function evaluarTodo(eventos, cfg) {
    const lista = Array.isArray(eventos) ? eventos : [];
    return lista.flatMap(e => evaluarEvento(e, cfg));
  }

  function configPerfil(ajustes, perfil) {
    const base = { ...ajustes };
    delete base.perfiles;
    const extra = ajustes?.perfiles?.[perfil] || {};
    return {
      ...base,
      ...extra,
      peso_modelo: extra.peso_modelo ?? base.peso_modelo ?? 0.2,
      desvio_max: extra.desvio_max ?? base.desvio_max ?? 0.05,
      max_por_evento: base.max_por_evento ?? 1,
      max_por_deporte: base.max_por_deporte ?? 10,
      min_casas: base.min_casas ?? 3,
      fraccion_kelly: base.fraccion_kelly ?? 0.25,
      max_unidades: base.max_unidades ?? 1.5,
      stake_base: extra.stake_base ?? base.stake_base ?? 0
    };
  }

  function puntuarPerfil(c, perfil) {
    if (perfil === 'conservador') return c.pFinal * 100 + c.confianza * 0.45 + Math.max(0, c.edge) * 100;
    if (perfil === 'valor') return c.confianza + Math.max(0, c.edge) * 320;
    return c.puntuacion;
  }

  function seleccionar(eventos, ajustes, perfil = 'equilibrado', limite = 10) {
    const cfg = configPerfil(ajustes, perfil);
    const evaluados = evaluarTodo(eventos, cfg);
    const base = evaluados.filter(c =>
      c.pFinal >= cfg.min_probabilidad &&
      c.edge >= cfg.min_edge &&
      c.cuota <= cfg.max_cuota &&
      c.cuota >= 1.15 &&
      c.pFinal <= 0.92 &&
      c.nCasas >= cfg.min_casas
    );
    const orden = [...base].sort((a, b) => puntuarPerfil(b, perfil) - puntuarPerfil(a, perfil));

    const picks = [];
    const porEvento = new Map();
    const porDeporte = new Map();
    const meter = (c, maxEvento) => {
      if (picks.length >= limite) return false;
      if (picks.some(p => p.id === c.id)) return false;
      if ((porEvento.get(c.eventoId) || 0) >= maxEvento) return false;
      if ((porDeporte.get(c.deporte) || 0) >= cfg.max_por_deporte) return false;
      picks.push(c);
      porEvento.set(c.eventoId, (porEvento.get(c.eventoId) || 0) + 1);
      porDeporte.set(c.deporte, (porDeporte.get(c.deporte) || 0) + 1);
      return true;
    };

    for (const c of orden) {
      meter(c, cfg.max_por_evento);
      if (picks.length >= limite) break;
    }

    const ids = new Set(picks.map(p => p.id));
    const radar = orden.filter(c => !ids.has(c.id));
    return {
      picks,
      radar,
      evaluados,
      cfg,
      aviso: picks.length < limite
        ? `Solo ${picks.length} de ${limite} cumplen los filtros. No rellenamos con apuestas de relleno.`
        : ''
    };
  }

  /* ---------- Cupón ---------- */

  function distribucionAciertos(picks) {
    let dist = [1];
    for (const p of picks) {
      const nueva = new Array(dist.length + 1).fill(0);
      dist.forEach((v, k) => {
        nueva[k] += v * (1 - p.pFinal);
        nueva[k + 1] += v * p.pFinal;
      });
      dist = nueva;
    }
    return dist;
  }

  function probAlMenos(dist, k) {
    return dist.slice(k).reduce((a, b) => a + b, 0);
  }

  function resumen(picks, banca = 1000) {
    const lista = picks || [];
    const stakeU = lista.reduce((a, p) => a + p.stakeU, 0);
    const stake = (stakeU / 100) * banca;
    const dist = distribucionAciertos(lista);
    const prob10 = lista.reduce((a, p) => a * p.pFinal, 1);
    const retorno = lista.reduce((a, p) => a + (p.stakeU / 100) * banca * p.cuota * p.pFinal, 0);
    const beneficio = retorno - stake;
    const edgePonderado = stakeU > 0 ? lista.reduce((a, p) => a + p.edge * p.stakeU, 0) / stakeU : 0;
    return {
      n: lista.length,
      stakeU,
      stake,
      retorno,
      beneficio,
      roi: stake > 0 ? beneficio / stake : 0,
      prob10,
      prob7: probAlMenos(dist, 7),
      prob8: probAlMenos(dist, 8),
      prob9: probAlMenos(dist, 9),
      aciertosEsperados: lista.reduce((a, p) => a + p.pFinal, 0),
      cuotaCombinada: lista.reduce((a, p) => a * p.cuota, 1),
      probCombinada: prob10,
      confianzaMedia: lista.length ? lista.reduce((a, p) => a + p.confianza, 0) / lista.length : 0,
      edgeMedio: edgePonderado,
      casas: new Set(lista.map(p => p.casa)).size,
      dist
    };
  }

  function opcionesDeMercado(evento, mercado) {
    const opciones = Array.isArray(mercado?.opciones) ? mercado.opciones : [];
    return opciones.map(op => {
      const consenso = consensoMercado(mercado, op.codigo);
      const best = mejorCuota(mercado, op.codigo);
      const modelo = probModeloOpcion(evento, mercado, op);
      return {
        ...op,
        pMercado: consenso?.p ?? null,
        cuota: best.cuota,
        casa: best.casa,
        pModelo: modelo,
        dispersion: consenso?.dispersion ?? null,
        nCasas: consenso?.n ?? 0
      };
    });
  }

  function librosDeMercado(evento, mercado) {
    const cuotas = Array.isArray(mercado?.cuotas) ? mercado.cuotas : [];
    const opciones = Array.isArray(mercado?.opciones) ? mercado.opciones : [];
    return cuotas.map(libro => ({
      ...libro,
      probabilidades: quitarMargen(
        opciones.map(op => Number(libro.odds?.[op.codigo])),
        mercado.factor || 1
      )
    }));
  }

  return {
    DEPORTES,
    clamp,
    poisson,
    matrizMarcadores,
    probs1X2,
    probGoles,
    probBTTS,
    normalCdf,
    implicita,
    quitarMargen,
    consensoMercado,
    mejorCuota,
    cuotaMedia,
    probModeloOpcion,
    recalcularEvento,
    evaluarOpcion,
    evaluarEvento,
    evaluarTodo,
    configPerfil,
    seleccionar,
    distribucionAciertos,
    probAlMenos,
    resumen,
    etiquetaConfianza,
    opcionesDeMercado,
    librosDeMercado
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = Engine;
if (typeof window !== 'undefined') window.Engine = Engine;
