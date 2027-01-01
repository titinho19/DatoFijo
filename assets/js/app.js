/* Interfaz de DIEZ: carga los datos, deja elegir perfil, pinta las 10 y el cupón. */
(() => {
  'use strict';

  const $ = id => document.getElementById(id);
  const LEDE_BASE = $('hero-lede')?.innerHTML || '';
  const TZ = 'Europe/Madrid';
  const CLAVES = {
    perfil: 'diez:perfil',
    banca: 'diez:banca',
    cupon: 'diez:cupon',
    modo: 'diez:modo',
    radar: 'diez:radar'
  };

  const PERFILES = {
    conservador: {
      nombre: 'Conservador',
      desc: 'Prioriza acertar. Acepta cuotas justas (edge cercano a 0); no es una promesa de rentabilidad.'
    },
    equilibrado: {
      nombre: 'Equilibrado',
      desc: 'Probabilidad y precio. El punto medio: ni picks de relleno ni cuotas imposibles.'
    },
    valor: {
      nombre: 'Valor',
      desc: 'Prioriza el edge. Más riesgo y menos probabilidad, pero mejor precio si el modelo acierta.'
    }
  };

  const ICONOS = {
    futbol: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m12 7 4.1 3-1.6 4.8H9.5L7.9 10 12 7Z"/><path d="M12 3v4M4.6 9.4 7.9 10M6.3 19l3.2-4M17.7 19l-3.2-4M19.4 9.4 16.1 10"/></svg>',
    baloncesto: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3.4 9.3c5.9.3 12.1 5.5 14.1 11.2M20.6 9.3C14.7 9.6 8.5 14.8 6.5 20.5M12 3v18M3 12h18"/></svg>',
    tenis: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M5.2 5.2c4.6 1.2 9.4 6 10.6 10.6M18.8 5.2c-1.2 4.6-6 9.4-10.6 10.6"/></svg>',
    nfl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c-2-2 8-14 14-14 2 2-8 14-14 14Z"/><path d="m9 15 6-6M10.5 10.5l3 3M12.5 8.5l3 3"/></svg>',
    beisbol: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M6.2 5.4c1.6 3.7 1.6 9.5 0 13.2M17.8 5.4c-1.6 3.7-1.6 9.5 0 13.2"/></svg>',
    hockey: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4v10c0 3 2 5 5 5h10"/><ellipse cx="9" cy="20" rx="4" ry="1.4"/></svg>',
    otros: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="8"/></svg>',
    todos: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/></svg>'
  };

  const estado = {
    datos: null,
    evaluados: [],
    picks: [],
    radar: [],
    cupon: new Set(),
    mapa: new Map(),
    perfil: 'equilibrado',
    deporte: 'todos',
    busqueda: '',
    banca: 1000,
    modo: 'singles',
    verRadar: false,
    drawerId: null,
    focoPrevio: null,
    aviso: '',
    cfg: null
  };

  /* ---------- Utilidades ---------- */

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  const num = (v, d = 2) => Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 1) => `${num(v * 100, d)} %`;
  const signedPct = (v, d = 1) => `${v > 0 ? '+' : ''}${num(v * 100, d)} %`;
  const euros = (v, d = 0) => Number(v).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d });
  const signedEuros = (v, d = 2) => `${v > 0 ? '+' : ''}${euros(v, d)}`;
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;
  const fmtDato = v => String(v ?? '').replace(/^(-?\d+)\.(\d+)$/, '$1,$2');

  function leer(clave) {
    try { return localStorage.getItem(clave); } catch { return null; }
  }
  function guardar(clave, valor) {
    try { localStorage.setItem(clave, valor); } catch { /* modo privado */ }
  }
  function leerJSON(clave) {
    try { const v = localStorage.getItem(clave); return v ? JSON.parse(v) : null; } catch { return null; }
  }
  function guardarCupon() {
    const firma = estado.datos?.meta?.actualizado || estado.datos?.meta?.fecha || '';
    guardar(CLAVES.cupon, JSON.stringify({ firma, ids: [...estado.cupon] }));
  }

  /* ---------- Fechas ---------- */

  function fechaLarga(fecha) {
    if (!fecha) return 'Sin fecha';
    const d = new Date(`${fecha}T12:00:00`);
    return cap(new Intl.DateTimeFormat('es-ES', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: TZ
    }).format(d)).replace(',', '');
  }
  function fechaCorta(fecha) {
    if (!fecha) return '';
    return new Intl.DateTimeFormat('es-ES', {
      weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ
    }).format(new Date(`${fecha}T12:00:00`)).replace('.', '');
  }
  function ddmm(fecha) {
    if (!fecha) return '—';
    return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: '2-digit', timeZone: TZ })
      .format(new Date(`${fecha}T12:00:00`));
  }
  function horaMadrid(iso) {
    return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(new Date(iso));
  }
  function diaMadrid(iso) {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ }).format(new Date(iso));
  }
  function hoyMadrid() {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ }).format(new Date());
  }
  function mananaMadrid() {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ }).format(new Date(Date.now() + 86400000));
  }
  function fechaHora(iso) {
    if (!iso) return '';
    const dia = diaMadrid(iso);
    const hora = horaMadrid(iso);
    if (dia === hoyMadrid()) return `Hoy · ${hora} (Madrid)`;
    if (dia === mananaMadrid()) return `Mañana · ${hora} (Madrid)`;
    const d = new Date(iso);
    return `${cap(new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', timeZone: TZ }).format(d)).replace('.', '')} · ${hora} (Madrid)`;
  }
  function tiempoHasta(iso) {
    const ms = new Date(iso).getTime() - Date.now();
    if (ms <= 0) return 'en juego';
    const min = Math.round(ms / 60000);
    if (min < 60) return `en ${min} min`;
    const h = Math.floor(min / 60);
    const m = min % 60;
    if (h < 24) return `en ${h} h ${m} min`;
    return `en ${Math.round(h / 24)} días`;
  }
  function esCerrado(iso) {
    return new Date(iso).getTime() < Date.now();
  }
  function proximoEvento(eventos) {
    return (eventos || [])
      .filter(e => e.inicio && new Date(e.inicio).getTime() > Date.now())
      .sort((a, b) => new Date(a.inicio) - new Date(b.inicio))[0] || null;
  }

  /* ---------- Carga ---------- */

  async function cargarDatos() {
    const params = new URLSearchParams(location.search);
    const extra = params.get('datos');
    const fuentes = [];
    if (extra) fuentes.push(`data/${extra.replace(/[^a-z0-9_-]/gi, '')}.json`);
    fuentes.push('data/apuestas-actual.json', 'data/apuestas-ejemplo.json');
    for (const url of fuentes) {
      try {
        const r = await fetch(url, { cache: 'no-store' });
        if (!r.ok) continue;
        const datos = await r.json();
        if (datos && Array.isArray(datos.eventos) && (datos.eventos.length || datos.meta?.sin_eventos === true)) return datos;
      } catch { /* siguiente fuente */ }
    }
    throw new Error('No se han podido cargar los datos. Revisa que data/apuestas-actual.json exista y que la web se sirva por HTTP.');
  }

  function buscarPick(id) {
    return estado.mapa.get(id) || null;
  }

  function picksCupon() {
    return [...estado.cupon].map(id => estado.mapa.get(id)).filter(Boolean);
  }

  /* ---------- Estado y cálculo ---------- */

  function initEstado(datos) {
    estado.datos = datos;
    datos.meta = datos.meta || {};
    datos.ajustes = datos.ajustes || {};

    const perfilGuardado = leer(CLAVES.perfil);
    estado.perfil = PERFILES[perfilGuardado] ? perfilGuardado : (PERFILES[datos.ajustes.perfil] ? datos.ajustes.perfil : 'conservador');
    estado.banca = clamp(Number(leer(CLAVES.banca)) || Number(datos.meta.banca_sugerida) || 1000, 10, 10000000);
    estado.modo = leer(CLAVES.modo) === 'combinada' ? 'combinada' : 'singles';
    estado.verRadar = leer(CLAVES.radar) === '1';

    const cuponGuardado = leerJSON(CLAVES.cupon);
    const firma = datos.meta?.actualizado || datos.meta?.fecha || '';
    const idsGuardados = cuponGuardado && cuponGuardado.firma === firma && Array.isArray(cuponGuardado.ids)
      ? cuponGuardado.ids
      : null;
    recalcular({ reset: !idsGuardados });
    if (idsGuardados) {
      const ids = new Set(estado.evaluados.map(p => p.id));
      const filtrado = idsGuardados.filter(id => ids.has(id));
      if (filtrado.length) estado.cupon = new Set(filtrado);
    }
    const deportes = new Set(estado.picks.map(p => p.deporte));
    if (estado.deporte !== 'todos' && !deportes.has(estado.deporte)) estado.deporte = 'todos';
    guardarCupon();
  }

  function recalcular({ reset = false } = {}) {
    const res = Engine.seleccionar(estado.datos.eventos, estado.datos.ajustes, estado.perfil, 10);
    estado.evaluados = res.evaluados;
    estado.picks = res.picks;
    estado.radar = res.radar;
    estado.aviso = res.aviso || '';
    if (estado.datos.meta?.sin_eventos) {
      estado.aviso = estado.datos.meta.aviso || 'Hoy no hay partidos programados en las ligas cubiertas.';
    }
    estado.cfg = res.cfg;
    estado.picks.forEach((p, i) => { p.rank = i + 1; });
    estado.radar.forEach(p => { p.rank = null; });
    estado.mapa = new Map(res.evaluados.map(p => [p.id, p]));
    if (reset) {
      estado.cupon = new Set(res.picks.map(p => p.id));
    } else {
      const ids = new Set(res.evaluados.map(p => p.id));
      estado.cupon = new Set([...estado.cupon].filter(id => ids.has(id)));
      if (!estado.cupon.size) estado.cupon = new Set(res.picks.map(p => p.id));
    }
    guardarCupon();
  }

  function cambiarPerfil(perfil) {
    if (!PERFILES[perfil] || perfil === estado.perfil) return;
    estado.perfil = perfil;
    guardar(CLAVES.perfil, perfil);
    recalcular({ reset: true });
    const deportes = new Set(estado.picks.map(p => p.deporte));
    if (estado.deporte !== 'todos' && !deportes.has(estado.deporte)) estado.deporte = 'todos';
    render();
    document.querySelector(`[data-perfil="${perfil}"]`)?.focus();
    toast(`Perfil ${PERFILES[perfil].nombre}: cupón actualizado`);
  }

  function alternarCupon(id, forzar) {
    if (!estado.mapa.has(id)) return;
    const teniaFoco = document.activeElement?.dataset?.add === id;
    const estaba = estado.cupon.has(id);
    const poner = forzar === undefined ? !estaba : Boolean(forzar);
    if (poner) estado.cupon.add(id); else estado.cupon.delete(id);
    guardarCupon();
    renderPicks();
    renderCupon();
    renderRadar();
    renderHero();
    if (estado.drawerId) renderDrawer();
    if (teniaFoco) {
      const nuevo = [...document.querySelectorAll('[data-add]')].filter(b => b.dataset.add === id).pop();
      nuevo?.focus();
    }
    toast(poner ? 'Añadido al cupón' : 'Quitado del cupón');
  }

  function setBanca(valor) {
    const n = Number(valor);
    if (!Number.isFinite(n) || n <= 0) return;
    estado.banca = clamp(n, 10, 10000000);
    guardar(CLAVES.banca, String(estado.banca));
    $('banca-top').textContent = euros(estado.banca, 0);
    renderPicks();
    renderHero();
    renderCuponResumen();
  }

  /* ---------- Filtros ---------- */

  function aplicarFiltros(lista) {
    const q = norm(estado.busqueda);
    return lista.filter(p => {
      if (estado.deporte !== 'todos' && p.deporte !== estado.deporte) return false;
      if (!q) return true;
      return norm(`${p.local} ${p.visitante} ${p.competicion} ${p.mercado} ${p.seleccion} ${p.casa} ${p.deporte}`).includes(q);
    });
  }

  /* ---------- Render ---------- */

  function render() {
    if (!estado.datos) return;
    renderCabecera();
    renderBanner();
    renderHero();
    renderTicker();
    renderFiltros();
    renderPerfilActivo();
    renderResumen();
    renderPicks();
    renderRadar();
    renderCupon();
    if (estado.drawerId) renderDrawer();
  }

  function renderCabecera() {
    const meta = estado.datos.meta || {};
    $('fecha-top').textContent = fechaCorta(meta.fecha);
    $('banca-top').textContent = euros(estado.banca, 0);
  }

  function renderBanner() {
    const meta = estado.datos.meta || {};
    const avisos = [];
    if (meta.origen && meta.origen !== 'real') {
      avisos.push('<b>Datos de demostración.</b> No los uses como si fueran cuotas reales. Sustitúyelos con <code>node scripts/generar-datos.js</code>.');
    }
    if (meta.fecha && meta.fecha !== hoyMadrid()) {
      avisos.push(`<b>Los datos son del ${esc(meta.fecha)}.</b> Hoy es ${esc(hoyMadrid())}. Actualiza la jornada antes de usarlos: <code>node scripts/generar-datos.js</code>.`);
    }
    const el = $('aviso-demo');
    if (avisos.length) { el.innerHTML = avisos.join(' '); el.hidden = false; }
    else el.hidden = true;
  }

  function metrica(etiqueta, valor, nota, clase = '') {
    return `<div class="metrica"><span>${etiqueta}</span><b class="${clase}">${valor}</b><small>${nota}</small></div>`;
  }

  function renderHero() {
    const meta = estado.datos.meta || {};
    const sinEventos = Boolean(meta.sin_eventos);
    const picks = estado.picks || [];
    const res = Engine.resumen(picks, estado.banca);
    const probMedia = picks.length ? picks.reduce((a, p) => a + p.pFinal, 0) / picks.length : 0;
    const conValor = picks.filter(p => p.edge > 0.02).length;
    const justos = picks.filter(p => p.edge >= -0.005 && p.edge <= 0.02).length;
    const sinValor = picks.filter(p => p.edge < -0.005).length;
    const prox = proximoEvento(estado.datos.eventos);
    const abierto = Boolean(prox);
    const casas = meta.casas || new Set(estado.evaluados.map(p => p.casa)).size;
    const objetivo = res.n > 0 ? (res.n >= 10 ? 7 : Math.max(1, res.n - 1)) : 1;
    const probObjetivo = res.n > 0 ? Engine.probAlMenos(res.dist, objetivo) : 0;

    $('hero-fecha').textContent = fechaLarga(meta.fecha);
    $('panel-fecha').textContent = ddmm(meta.fecha);
    $('hero-picks').textContent = String(picks.length);
    if (LEDE_BASE) {
      $('hero-lede').innerHTML = sinEventos
        ? 'Hoy no hay partidos programados en las ligas que cubrimos. No inventamos una jornada: volvemos cuando haya partidos.'
        : LEDE_BASE;
    }
    // El contador va dentro del lede: hay que rellenarlo DESPUÉS de
    // restaurar LEDE_BASE, o la restauración lo deja en «—».
    const casasEl = $('hero-casas');
    if (casasEl) {
      if (casas > 0) casasEl.textContent = String(casas);
      else casasEl.outerHTML = 'las principales';
    }
    $('hero-punto').classList.toggle('cerrado', !abierto);
    const estadoEl = $('panel-estado');
    estadoEl.classList.toggle('cerrado', !abierto);
    estadoEl.innerHTML = `<i></i> ${sinEventos ? 'SIN JORNADA' : abierto ? 'MERCADO ABIERTO' : 'JORNADA CERRADA'}`;

    $('hero-metricas').innerHTML = [
      metrica('Prob. media', pct(probMedia), 'de acierto por pick'),
      metrica('ROI esperado', signedPct(res.roi), 'sobre la inversión', res.roi >= 0 ? 'pos' : 'neg'),
      metrica('Aciertos', `${num(res.aciertosEsperados, 1)} / ${res.n}`, 'esperados'),
      metrica(`P(${objetivo} o más)`, pct(probObjetivo), 'de la jornada')
    ].join('');

    $('hero-pie').innerHTML = `
      <div>Inversión <b>${num(res.stakeU, 2)} u · ${euros(res.stake)}</b><br>Banca <b>${euros(estado.banca, 0)}</b> · 1 u = 1 %</div>
      <div style="text-align:right">${prox
        ? `Próximo cierre <b>${fechaHora(prox.inicio)}</b><br>${esc(prox.local)} – ${esc(prox.visitante)}`
        : sinEventos
          ? 'Hoy no hay partidos programados<br>Vuelve en la próxima jornada'
          : 'Sin eventos próximos<br>Revisa la fecha de los datos'}</div>`;

    let nota = `Perfil <b>${PERFILES[estado.perfil]?.nombre || estado.perfil}</b> · ${conValor} picks con valor · ${justos + sinValor} a precio justo o bajo.`;
    if (picks.length < 10) nota = `<span style="color:var(--naranja)">${esc(estado.aviso)}</span>`;
    if (meta.actualizado_texto) nota += ` Actualizado ${esc(meta.actualizado_texto)}.`;
    $('hero-nota').innerHTML = nota;
  }

  function renderTicker() {
    const picks = estado.picks || [];
    const items = picks.map((p, i) => {
      return `<span class="ticker-item"><b>${String(i + 1).padStart(2, '0')}</b> ${esc(p.local)}–${esc(p.visitante)} <i>·</i> <span>${esc(p.seleccion)}</span> <i>·</i> <b>${num(p.cuota)}</b> <span>${esc(p.casa)}</span></span>`;
    }).join('');
    $('ticker').hidden = !items;
    $('ticker-track').innerHTML = items + items;
  }

  function renderFiltros() {
    const cuenta = new Map();
    for (const p of estado.picks) cuenta.set(p.deporte, (cuenta.get(p.deporte) || 0) + 1);
    const deportes = ['todos', ...cuenta.keys()];
    $('filtros-deporte').innerHTML = deportes.map(d => {
      const nombre = d === 'todos' ? 'Todos' : (Engine.DEPORTES[d]?.nombre || d);
      const n = d === 'todos' ? estado.picks.length : (cuenta.get(d) || 0);
      return `<button class="chip ${estado.deporte === d ? 'activo' : ''}" type="button" data-deporte="${esc(d)}" aria-pressed="${estado.deporte === d}">${ICONOS[d] || ICONOS.todos} ${esc(nombre)} <span class="cuenta">${n}</span></button>`;
    }).join('');
    $('perfiles').innerHTML = Object.entries(PERFILES).map(([k, v]) =>
      `<button class="perfil ${estado.perfil === k ? 'activo' : ''}" type="button" data-perfil="${k}" title="${esc(v.desc)}" aria-pressed="${estado.perfil === k}">${esc(v.nombre)}</button>`
    ).join('');
  }

  function renderPerfilActivo() {
    const p = PERFILES[estado.perfil] || { nombre: estado.perfil, desc: '' };
    $('perfil-activo').innerHTML = `Perfil activo: <b>${esc(p.nombre)}</b> — ${esc(p.desc)}`;
  }

  function resumenLista(lista) {
    if (!lista.length) return { prob: 0, edge: 0 };
    return {
      prob: lista.reduce((a, p) => a + p.pFinal, 0) / lista.length,
      edge: lista.reduce((a, p) => a + p.edge, 0) / lista.length
    };
  }

  function renderResumen() {
    const visibles = aplicarFiltros(estado.picks);
    const r = resumenLista(visibles);
    const radarBoton = estado.verRadar ? 'Ocultar banquillo' : `Ver banquillo (${estado.radar.length})`;
    $('barra-resumen').innerHTML = `
      <div class="resumen-datos">
        <span>Mostrando <b>${visibles.length}</b> de <b>${estado.picks.length}</b></span>
        <span>P media <b>${pct(r.prob)}</b></span>
        <span>Edge medio <b class="${r.edge >= 0 ? 'pos' : 'neg'}">${signedPct(r.edge)}</b></span>
        ${estado.aviso ? `<span class="aviso-inline">${esc(estado.aviso)}</span>` : ''}
      </div>
      <button class="enlace-boton" type="button" data-radar aria-expanded="${estado.verRadar}" aria-controls="radar">${radarBoton}</button>`;
  }

  function tarjetaPick(p) {
    const seleccionado = estado.cupon.has(p.id);
    const cerrado = esCerrado(p.inicio);
    const edgeClase = p.edge >= 0 ? 'pos' : 'neg';
    const alerta = p.div > 0.15 ? 'Modelo contra mercado' : (p.edge < -0.005 ? 'Cuota justa' : (p.cuotaOutlier ? 'Cuota destacada' : ''));
    const alertaClase = p.div > 0.15 ? 'modelo' : (p.edge < -0.005 ? 'justa' : '');
    const barras = Array.from({ length: 5 }, (_, i) => `<i class="${i < Math.round(p.confianza / 20) ? 'on' : ''}"></i>`).join('');
    const stake = (p.stakeU / 100) * estado.banca;
    return `<article class="pick ${seleccionado ? 'seleccionado' : ''} ${cerrado ? 'cerrado' : ''}" data-pick="${esc(p.id)}">
      ${alerta ? `<span class="alerta-pick ${alertaClase}">${esc(alerta)}</span>` : ''}
      <div class="pick-cabeza">
        <span class="pick-deporte">${ICONOS[p.deporte] || ICONOS.otros} ${esc(Engine.DEPORTES[p.deporte]?.nombre || p.deporte)} · ${esc(p.competicion)}</span>
        <span class="pick-hora">${cerrado ? 'Cerrado' : fechaHora(p.inicio)}</span>
      </div>
      <span class="pick-rank">${String(p.rank || 0).padStart(2, '0')}</span>
      <h2 class="pick-evento"><button class="pick-abrir" type="button" data-pick="${esc(p.id)}">${esc(p.local)} <em>vs</em> ${esc(p.visitante)}<small>${p.nCasas} casas · cuota media ${num(p.cuotaMedia)}</small><span class="sr-only">Ver análisis</span></button></h2>
      <p class="pick-mercado"><b>${esc(p.mercado)}</b> · <span class="seleccion">${esc(p.seleccion)}</span></p>
      <div class="pick-cifras">
        <div class="pick-cifra principal"><span>Mejor cuota</span><b>${num(p.cuota)}</b><small>${esc(p.casa)}</small></div>
        <div class="pick-cifra"><span>Prob.</span><b>${pct(p.pFinal)}</b><small>prob. final</small></div>
        <div class="pick-cifra"><span>Edge</span><b class="${edgeClase}">${signedPct(p.edge)}</b><small>${p.edge >= 0.02 ? 'valor' : p.edge >= 0 ? 'justo' : 'sin valor'}</small></div>
      </div>
      <div class="pick-prob">
        <div class="prob-track"><i style="width:${clamp(p.pFinal * 100, 0, 100)}%"></i><b style="left:${clamp(p.pMercado * 100, 0, 100)}%"></b></div>
        <div class="prob-labels"><span>final <b>${pct(p.pFinal)}</b></span><span>mercado <b>${pct(p.pMercado)}</b></span></div>
      </div>
      <div class="pick-pie">
        <span class="confianza"><span class="confianza-barras" aria-hidden="true">${barras}</span><span>Confianza <b>${p.confianza}</b></span></span>
        <span class="pick-acciones">
          <span class="stake-chip">${num(p.stakeU, 2)} u · ${euros(stake, 2)}</span>
          <button class="compartir" type="button" data-compartir="${esc(p.id)}" aria-label="Compartir o copiar este pick">↗</button>
          <button class="add ${seleccionado ? 'quitar' : ''}" type="button" data-add="${esc(p.id)}" aria-label="${seleccionado ? 'Quitar del cupón' : 'Añadir al cupón'}">${seleccionado ? '×' : '+'}</button>
        </span>
      </div>
    </article>`;
  }

  function renderPicks() {
    const visibles = aplicarFiltros(estado.picks);
    $('vacio').hidden = visibles.length > 0;
    if (!visibles.length) {
      $('vacio').innerHTML = estado.picks.length
        ? `<h2>Sin resultados</h2><p>No hay picks que coincidan con el filtro. Prueba otro deporte, borra la búsqueda o cambia de perfil.</p>`
        : estado.datos?.meta?.sin_eventos
          ? `<h2>Hoy no hay jornada</h2><p>${esc(estado.aviso || 'Hoy no hay partidos programados en las ligas cubiertas.')}</p>`
          : `<h2>Hoy no hay 10 picks</h2><p>${esc(estado.aviso || 'Ningún candidato pasa el filtro. Cambia de perfil o actualiza las cuotas.')}</p>`;
    }
    $('rejilla-picks').innerHTML = visibles.map(tarjetaPick).join('');
    const live = $('resultados-live');
    if (live) live.textContent = estado.busqueda ? `${visibles.length} picks coinciden con «${estado.busqueda}»` : `${visibles.length} picks visibles`;
  }

  function renderRadar() {
    const cont = $('radar');
    cont.hidden = !estado.verRadar;
    if (!estado.verRadar) return;
    const visibles = aplicarFiltros(estado.radar).slice(0, 32);
    $('rejilla-radar').innerHTML = visibles.length ? visibles.map((p, i) => {
      const sel = estado.cupon.has(p.id);
      return `<div class="radar-fila" data-pick="${esc(p.id)}">
        <span class="radar-pos">${String(i + 1).padStart(2, '0')}</span>
        <button class="radar-evento" type="button" data-pick="${esc(p.id)}"><b>${esc(p.local)} – ${esc(p.visitante)}</b><small>${esc(p.competicion)} · ${esc(p.mercado)} · ${esc(p.seleccion)}</small><span class="sr-only">Ver análisis</span></button>
        <span class="radar-cuota">${num(p.cuota)}</span>
        <span class="radar-p">${pct(p.pFinal)}</span>
        <span class="radar-edge ${p.edge >= 0 ? 'pos' : 'neg'}">${signedPct(p.edge)}</span>
        <button class="radar-add" type="button" data-add="${esc(p.id)}" aria-label="${sel ? 'Quitar del cupón' : 'Añadir al cupón'}">${sel ? '×' : '+'}</button>
      </div>`;
    }).join('') : `<div class="vacio" style="margin-top:14px"><h2>Banquillo vacío</h2><p>No quedan candidatos que pasen este filtro. Prueba otro perfil o actualiza los datos.</p></div>`;
  }

  function itemCupon(p) {
    return `<div class="cupon-item">
      <div class="cupon-item-info"><b>${esc(p.local)} – ${esc(p.visitante)}</b><small>${esc(p.mercado)} · ${esc(p.seleccion)} · ${esc(p.casa)} ${num(p.cuota)}${esCerrado(p.inicio) ? ' · cerrado' : ''}</small></div>
      <span class="cupon-item-odds">${num(p.cuota)}</span>
      <button class="cupon-item-quitar" type="button" data-quitar="${esc(p.id)}" aria-label="Quitar ${esc(p.local)} ${esc(p.visitante)}">×</button>
    </div>`;
  }

  function lineasResumenSingles(res) {
    const objetivo = Math.min(7, res.n);
    const probObjetivo = objetivo === res.n ? res.prob10 : res.prob7;
    return `
      <div class="linea"><span>Inversión</span><b>${num(res.stakeU, 2)} u · ${euros(res.stake, 2)}</b></div>
      <div class="linea"><span>Retorno esperado</span><b>${euros(res.retorno, 2)}</b></div>
      <div class="linea"><span>Beneficio esperado</span><b class="${res.beneficio >= 0 ? 'pos' : 'neg'}">${signedEuros(res.beneficio, 2)}</b></div>
      <div class="linea"><span>ROI esperado</span><b class="${res.roi >= 0 ? 'pos' : 'neg'}">${signedPct(res.roi)}</b></div>
      <div class="linea total"><span>Aciertos esperados</span><b>${num(res.aciertosEsperados, 1)} / ${res.n}</b></div>
      <div class="linea"><span>P(${objetivo} o más)</span><b>${pct(probObjetivo)}</b></div>
      <div class="linea"><span>P(todas las ${res.n})</span><b>${pct(res.prob10, 2)}</b></div>`;
  }

  function lineasResumenCombi(res) {
    return `
      <div class="linea"><span>Cuota total</span><b class="pos">${num(res.cuotaCombinada, 2)}</b></div>
      <div class="linea"><span>Probabilidad</span><b>${pct(res.probCombinada, 3)}</b></div>
      <div class="linea"><span>Inversión</span><b>${euros(res.stake, 2)}</b></div>
      <div class="linea"><span>Retorno potencial</span><b>${euros(res.stake * res.cuotaCombinada, 0)}</b></div>
      <div class="linea total"><span>Beneficio potencial</span><b>${euros(res.stake * (res.cuotaCombinada - 1), 0)}</b></div>
      <div class="cupon-alerta">La combinada multiplica el riesgo: ${pct(res.probCombinada, 3)} de acertar todo. No es la forma recomendada.</div>`;
  }

  function renderCuponResumen() {
    const cont = $('cupon-resumen');
    if (!cont) return;
    const picks = picksCupon();
    if (!picks.length) { cont.innerHTML = ''; return; }
    const res = Engine.resumen(picks, estado.banca);
    cont.innerHTML = estado.modo === 'combinada' ? lineasResumenCombi(res) : lineasResumenSingles(res);
  }

  function renderCupon() {
    const picks = picksCupon();
    const base = estado.cfg?.stake_base || 0;
    const frac = estado.cfg?.fraccion_kelly ?? 0.25;
    const tope = estado.cfg?.max_unidades ?? 1.5;
    const cuentaEventos = new Map();
    for (const p of picks) cuentaEventos.set(p.eventoId, (cuentaEventos.get(p.eventoId) || 0) + 1);
    const repetidos = [...cuentaEventos.values()].filter(n => n > 1).reduce((a, n) => a + n, 0);
    const correlacion = repetidos > 0
      ? `Tienes ${repetidos} picks de partidos repetidos. No los combines: están correlacionados.`
      : '';
    const cerrados = picks.filter(p => esCerrado(p.inicio)).length;
    const alertaCerrados = cerrados > 0
      ? `${cerrados} pick(s) ya han empezado. No los apuestes a posteriori; la cuota que ves puede no existir.`
      : '';
    $('cupon').innerHTML = `
      <div class="cupon-cabeza"><h2>Tu cupón</h2><span class="cupon-count">${picks.length}</span></div>
      <div class="cupon-modo" role="group" aria-label="Modo de cupón">
        <button class="modo ${estado.modo === 'singles' ? 'activo' : ''}" type="button" data-modo="singles" aria-pressed="${estado.modo === 'singles'}">Singles</button>
        <button class="modo ${estado.modo === 'combinada' ? 'activo' : ''}" type="button" data-modo="combinada" aria-pressed="${estado.modo === 'combinada'}">Combinada</button>
      </div>
      ${picks.length
        ? `<div class="cupon-lista">${picks.map(itemCupon).join('')}</div>`
        : estado.datos?.meta?.sin_eventos
          ? `<div class="cupon-vacio">Hoy no hay partidos.<br>No hay nada que calcular.</div>`
          : `<div class="cupon-vacio">No has seleccionado nada.<br><button class="enlace-boton" type="button" data-reset-cupon>Cargar las 10 del día</button></div>`}
      <div class="cupon-resumen" id="cupon-resumen"></div>
      ${correlacion ? `<div class="cupon-alerta">${esc(correlacion)}</div>` : ''}
      ${alertaCerrados ? `<div class="cupon-alerta">${esc(alertaCerrados)}</div>` : ''}
      ${picks.length ? `<div class="cupon-botones"><button class="boton boton-fantasma" type="button" data-copiar>Copiar cupón</button><button class="boton boton-fantasma" type="button" data-csv>CSV</button></div>` : ''}
      <div class="cupon-banca"><label for="banca">Banca</label><input id="banca" type="number" min="10" step="10" value="${estado.banca}" inputmode="numeric" aria-label="Banca en euros"></div>
      <p class="cupon-mini">1 unidad = 1 % de la banca. ${base > 0 ? `Stake base ${num(base, 2)} u + ` : ''}Kelly fraccionado al ${pct(frac, 0)}. Tope ${num(tope, 1)} u.</p>
      ${picks.length ? `<p class="cupon-mini"><button class="enlace-boton" type="button" data-reset-cupon>Restaurar las 10 del día</button></p>` : ''}
    `;
    renderCuponResumen();
  }

  /* ---------- Drawer ---------- */

  function abrirDrawer(id) {
    if (!estado.mapa.has(id)) return;
    estado.focoPrevio = document.activeElement;
    estado.drawerId = id;
    $('drawer').hidden = false;
    document.body.style.overflow = 'hidden';
    renderDrawer();
    $('drawer').querySelector('.drawer-cerrar')?.focus();
  }

  function cerrarDrawer() {
    if (!estado.drawerId) return;
    estado.drawerId = null;
    $('drawer').hidden = true;
    document.body.style.overflow = '';
    estado.focoPrevio?.focus?.();
  }

  function confLinea(etiqueta, valor) {
    return `<div class="conf-linea"><span>${esc(etiqueta)}</span><div class="barra"><i style="width:${clamp(valor * 100, 0, 100)}%"></i></div><b>${Math.round(valor * 100)}</b></div>`;
  }

  function probFila(etiqueta, valor, clase = '') {
    return `<div class="prob-fila"><span>${esc(etiqueta)}</span><div class="barra ${clase}"><i style="width:${clamp(valor * 100, 0, 100)}%"></i></div><b>${pct(valor)}</b></div>`;
  }

  function renderDrawer() {
    const p = buscarPick(estado.drawerId);
    if (!p) { cerrarDrawer(); return; }
    const evento = (Array.isArray(estado.datos.eventos) ? estado.datos.eventos : []).find(e => e.id === p.eventoId);
    const mercado = Array.isArray(evento?.mercados) ? evento.mercados.find(m => m.id === p.mercadoId) : null;
    if (!evento || !mercado) { cerrarDrawer(); return; }
    const enCupon = estado.cupon.has(p.id);
    const opciones = Engine.opcionesDeMercado(evento, mercado);
    const libros = Engine.librosDeMercado(evento, mercado)
      .filter(l => l.probabilidades && opciones.every(o => Number(l.odds?.[o.codigo]) > 1));
    const mejores = {};
    for (const op of opciones) mejores[op.codigo] = Math.max(0, ...libros.map(l => Number(l.odds?.[op.codigo]) || 0));
    const corto = s => { const t = String(s); return t.length > 17 ? `${t.slice(0, 16)}…` : t; };
    const tesis = (Array.isArray(evento.analisis?.tesis) ? evento.analisis.tesis : []).slice(0, 5);
    const riesgos = (Array.isArray(evento.analisis?.riesgos) ? evento.analisis.riesgos : []).slice(0, 5);
    const stats = Array.isArray(evento.stats) ? evento.stats : [];
    const factor = mercado.factor || 1;
    const pN = clamp((p.pFinal - 0.45) / 0.40, 0, 1);
    const eN = clamp(p.edge / 0.06, 0, 1);
    const aN = clamp(1 - p.dispersion / 0.06, 0, 1);
    const nN = clamp((p.nCasas - 2) / 5, 0, 1);
    const mN = p.tieneModelo ? 1 : 0.5;

    const filasTabla = libros.map(l => {
      const margen = opciones.reduce((a, o) => a + 1 / Number(l.odds[o.codigo]), 0) - factor;
      const celdas = opciones.map(o => {
        const c = Number(l.odds[o.codigo]);
        const esMejor = c === mejores[o.codigo];
        return `<td class="${o.codigo === p.codigo ? 'seleccion-col' : ''} ${esMejor ? 'mejor' : ''}">${num(c)}</td>`;
      }).join('');
      return `<tr><td class="${l.casa === p.casa ? 'mejor' : ''}">${esc(l.casa)}</td>${celdas}<td class="margen">${pct(Math.max(0, margen))}</td></tr>`;
    }).join('');

    const filasStats = stats.map(s => `<tr>
      <td>${esc(s.etiqueta)}</td>
      <td class="${s.mejor === 'local' ? 'mejor' : ''}">${esc(fmtDato(s.local))}</td>
      <td class="${s.mejor === 'visitante' ? 'mejor' : ''}">${esc(fmtDato(s.visitante))}</td>
    </tr>`).join('');

    const avisos = [];
    if (p.div > 0.15) avisos.push('El modelo y el mercado discrepan. Hemos reducido el peso del modelo: la probabilidad final está más cerca del mercado.');
    if (p.edge < -0.005) avisos.push('El precio está por debajo de la cuota justa. Es una apuesta de probabilidad, no de valor.');
    if (p.cuotaOutlier) avisos.push('La mejor cuota destaca sobre la media. Comprueba que la casa siga ofreciéndola antes de apostar.');

    const html = `
      <p class="drawer-kicker">${esc(Engine.DEPORTES[p.deporte]?.nombre || p.deporte)} · ${esc(p.competicion)} · ${fechaHora(p.inicio)}</p>
      <h2 class="drawer-titulo" id="drawer-titulo">${esc(p.local)}<br><span style="color:var(--lima)">vs</span> ${esc(p.visitante)}</h2>
      <p class="drawer-evento"><b>${esc(p.mercado)}</b> · ${esc(p.seleccion)}</p>
      <span class="drawer-mercado">${esc(p.etiqueta)} · confianza ${p.confianza}</span>

      <div class="veredicto">
        <div><span>Mejor cuota</span><b class="lima">${num(p.cuota)}</b><small>${esc(p.casa)}</small></div>
        <div><span>Prob. final</span><b>${pct(p.pFinal)}</b><small>modelo + mercado</small></div>
        <div><span>Edge</span><b class="${p.edge >= 0 ? 'lima' : 'naranja'}">${signedPct(p.edge)}</b><small>${p.edge >= 0 ? 'valor' : 'precio justo'}</small></div>
      </div>

      ${avisos.map(a => `<div class="cupon-alerta">${esc(a)}</div>`).join('')}

      <section class="seccion">
        <h3>Por qué está aquí</h3>
        <ul class="lista-tesis">${tesis.map(t => `<li>${esc(t)}</li>`).join('') || '<li>Sin tesis detallada. La probabilidad y el precio mandan.</li>'}</ul>
      </section>

      <section class="seccion">
        <h3>Lo que puede salir mal</h3>
        <ul class="lista-riesgos">${riesgos.map(t => `<li>${esc(t)}</li>`).join('') || '<li>Ninguna apuesta está garantizada. Revisa alineaciones y cuotas antes de jugar.</li>'}</ul>
      </section>

      <section class="seccion">
        <h3>Probabilidades</h3>
        <div class="probs">
          ${probFila('Modelo', p.pModelo, 'modelo')}
          ${probFila('Mercado', p.pMercado, 'mercado')}
          ${probFila('Final', p.pFinal)}
          ${probFila('Precio implícito', 1 / p.cuota, 'precio')}
        </div>
      </section>

      <section class="seccion">
        <h3>Confianza: ${p.confianza} / 100</h3>
        <div class="confianza-desglose">
          ${confLinea('Probabilidad', pN)}
          ${confLinea('Valor', eN)}
          ${confLinea('Acuerdo casas', aN)}
          ${confLinea('Nº de casas', nN)}
          ${confLinea('Modelo', mN)}
        </div>
        <p class="cupon-mini" style="margin-top:7px">Los componentes son índices de 0 a 100; no son la probabilidad de acierto. La probabilidad final es la de arriba.</p>
      </section>

      <section class="seccion">
        <h3>Comparativa de casas (${libros.length})</h3>
        <div class="tabla-scroll">
          <table class="tabla">
            <thead><tr><th>Casa</th>${opciones.map(o => `<th class="${o.codigo === p.codigo ? 'seleccion-col' : ''}">${esc(corto(o.seleccion))}</th>`).join('')}<th>Margen</th></tr></thead>
            <tbody>${filasTabla || `<tr><td colspan="${opciones.length + 2}">Sin libros completos.</td></tr>`}</tbody>
          </table>
        </div>
        <p class="cupon-mini" style="margin-top:8px">La columna marcada es la selección. Las celdas en lima son la mejor cuota de cada opción. Margen = comisión media de la casa.</p>
      </section>

      ${stats.length ? `<section class="seccion">
        <h3>Números del partido</h3>
        <div class="tabla-scroll">
          <table class="tabla tabla-stats">
            <thead><tr><th>Dato</th><th>${esc(p.local)}</th><th>${esc(p.visitante)}</th></tr></thead>
            <tbody>${filasStats}</tbody>
          </table>
        </div>
      </section>` : ''}

      <section class="seccion">
        <h3>Cuota y stake</h3>
        <div class="stake-box">
          <div><span>Kelly completo</span><b>${pct(p.kelly)}</b><small>de la banca</small></div>
          <div><span>Kelly fraccionado</span><b>${pct(p.kelly * (estado.cfg?.fraccion_kelly ?? 0.25))}</b><small>al ${pct(estado.cfg?.fraccion_kelly ?? 0.25, 0)}</small></div>
          <div><span>Stake</span><b>${num(p.stakeU, 2)} u</b><small>${euros(p.stakeU / 100 * estado.banca, 2)} con tu banca</small></div>
          <div><span>Cuota justa</span><b>${num(p.cuotaJusta)}</b><small>media ${num(p.cuotaMedia)}</small></div>
        </div>
        <p class="cupon-mini" style="margin-top:8px">${estado.cfg?.stake_base ? `Incluye ${num(estado.cfg.stake_base, 2)} u de stake base por ser un pick de probabilidad. ` : ''}Modelo: ${esc(evento.modelo?.tipo || 'manual')} · ${esc(evento.modelo?.muestra || 'sin muestra')} · ${p.nCasas} casas · dispersión ${pct(p.dispersion)} · margen ${pct(p.margenCasas)}.</p>
      </section>

      <div class="drawer-acciones">
        <button class="boton ${enCupon ? 'boton-fantasma' : 'boton-primario'}" type="button" data-add="${esc(p.id)}">${enCupon ? 'Quitar del cupón' : 'Añadir al cupón'}</button>
        <button class="boton boton-fantasma" type="button" data-compartir="${esc(p.id)}">Compartir pick</button>
      </div>`;
    $('drawer-contenido').innerHTML = html;
  }

  /* ---------- Cupón: copiar y CSV ---------- */

  function textoCupon() {
    const meta = estado.datos.meta || {};
    const picks = picksCupon();
    const res = Engine.resumen(picks, estado.banca);
    const lineas = picks.map((p, i) =>
      `${i + 1}. ${p.local} - ${p.visitante} | ${p.mercado}: ${p.seleccion} | ${num(p.cuota)} (${p.casa}) | ${pct(p.pFinal)} | ${num(p.stakeU, 2)} u`
    );
    return `DIEZ · ${fechaLarga(meta.fecha)} · Perfil ${PERFILES[estado.perfil]?.nombre || estado.perfil}\n\n${lineas.join('\n')}\n\nInversión: ${num(res.stakeU, 2)} u (${euros(res.stake, 2)}) · ROI esperado: ${signedPct(res.roi)} · P(7+): ${pct(res.prob7)}\n\nEstimaciones, no garantías. 18+.`;
  }

  function textoPick(p) {
    return `DIEZ · ${p.local} - ${p.visitante}\n${fechaHora(p.inicio)} · ${p.competicion}\n${p.mercado}: ${p.seleccion} · Cuota ${num(p.cuota)} (${p.casa})\nProb. estimada ${pct(p.pFinal)} · Edge ${signedPct(p.edge)} · Confianza ${p.confianza}\n\nEstimación, no garantía. 18+. Juega con responsabilidad.`;
  }

  async function compartirPick(id) {
    const p = buscarPick(id);
    if (!p) return;
    const texto = textoPick(p);
    if (navigator.share) {
      try { await navigator.share({ title: 'DIEZ · Pick del día', text: texto, url: location.href }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    await copiarTexto(texto, 'Pick copiado');
  }

  async function copiarTexto(texto, mensaje = 'Cupón copiado') {
    try {
      await navigator.clipboard.writeText(texto);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = texto;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      ta.remove();
    }
    toast(mensaje);
  }

  function descargarCSV() {
    const picks = picksCupon();
    const meta = estado.datos.meta || {};
    const cab = ['Fecha', 'Deporte', 'Competicion', 'Local', 'Visitante', 'Mercado', 'Seleccion', 'Cuota', 'Casa', 'Probabilidad', 'Edge', 'StakeU', 'StakeEUR'];
    const filas = picks.map(p => [
      meta.fecha, p.deporte, p.competicion, p.local, p.visitante, p.mercado, p.seleccion,
      num(p.cuota), p.casa, num(p.pFinal, 4), num(p.edge, 4), num(p.stakeU, 2), num(p.stakeU / 100 * estado.banca, 2)
    ]);
    const csv = '\uFEFF' + [cab, ...filas].map(f => f.map(v => `"${String(v).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `diez-cupon-${meta.fecha || 'hoy'}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    toast('CSV descargado');
  }

  /* ---------- Toast ---------- */

  let toastTimer = null;
  function toast(texto) {
    const el = $('toast');
    el.textContent = texto;
    el.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('visible'), 2200);
  }

  /* ---------- Eventos ---------- */

  document.addEventListener('click', e => {
    const add = e.target.closest('[data-add]');
    if (add) {
      e.preventDefault();
      e.stopPropagation();
      alternarCupon(add.dataset.add);
      return;
    }
    const quitar = e.target.closest('[data-quitar]');
    if (quitar) {
      e.preventDefault();
      e.stopPropagation();
      alternarCupon(quitar.dataset.quitar, false);
      return;
    }
    const compartir = e.target.closest('[data-compartir]');
    if (compartir) { e.preventDefault(); e.stopPropagation(); compartirPick(compartir.dataset.compartir); return; }
    const pick = e.target.closest('[data-pick]');
    if (pick) {
      abrirDrawer(pick.dataset.pick);
      return;
    }
    const perfil = e.target.closest('[data-perfil]');
    if (perfil) { cambiarPerfil(perfil.dataset.perfil); return; }
    const deporte = e.target.closest('[data-deporte]');
    if (deporte) { estado.deporte = deporte.dataset.deporte; renderResumen(); renderPicks(); renderRadar(); renderFiltros(); document.querySelector(`[data-deporte="${estado.deporte}"]`)?.focus(); return; }
    const modo = e.target.closest('[data-modo]');
    if (modo) {
      estado.modo = modo.dataset.modo === 'combinada' ? 'combinada' : 'singles';
      guardar(CLAVES.modo, estado.modo);
      renderCupon();
      document.querySelector(`[data-modo="${estado.modo}"]`)?.focus();
      return;
    }
    const radar = e.target.closest('[data-radar]');
    if (radar) {
      estado.verRadar = !estado.verRadar;
      guardar(CLAVES.radar, estado.verRadar ? '1' : '0');
      renderRadar();
      renderResumen();
      document.querySelector('#barra-resumen [data-radar]')?.focus();
      if (estado.verRadar) $('radar').scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const copiar = e.target.closest('[data-copiar]');
    if (copiar) { e.preventDefault(); copiarTexto(textoCupon()); return; }
    const csv = e.target.closest('[data-csv]');
    if (csv) { e.preventDefault(); descargarCSV(); return; }
    const reset = e.target.closest('[data-reset-cupon]');
    if (reset) {
      estado.cupon = new Set(estado.picks.map(p => p.id));
      guardarCupon();
      renderPicks();
      renderCupon();
      renderHero();
      toast('Cupón restaurado');
      return;
    }
    const cerrar = e.target.closest('[data-cerrar]');
    if (cerrar) { cerrarDrawer(); return; }
    const bancaBoton = e.target.closest('#banca-boton');
    if (bancaBoton) {
      const input = $('banca');
      if (input) { input.scrollIntoView({ behavior: 'smooth', block: 'center' }); input.focus(); input.select(); }
      return;
    }
  });

  document.addEventListener('input', e => {
    if (e.target.id === 'buscador') {
      estado.busqueda = e.target.value;
      renderResumen();
      renderPicks();
      renderRadar();
      return;
    }
    if (e.target.id === 'banca') {
      const v = Number(e.target.value);
      if (Number.isFinite(v) && v > 0) {
        estado.banca = clamp(v, 10, 10000000);
        guardar(CLAVES.banca, String(estado.banca));
        $('banca-top').textContent = euros(estado.banca, 0);
        renderPicks();
        renderHero();
        renderCuponResumen();
      }
    }
  });

  document.addEventListener('change', e => {
    if (e.target.id === 'banca') {
      const v = Number(e.target.value);
      if (!Number.isFinite(v) || v <= 0) e.target.value = estado.banca;
      else e.target.value = clamp(v, 10, 10000000);
    }
  });

  document.addEventListener('keydown', e => {
    if (!estado.drawerId) return;
    if (e.key === 'Escape') { cerrarDrawer(); return; }
    if (e.key !== 'Tab') return;
    const panel = $('drawer').querySelector('.drawer-panel');
    const enfocables = [...panel.querySelectorAll('a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      .filter(el => el.offsetParent !== null);
    if (!enfocables.length) return;
    const primero = enfocables[0];
    const ultimo = enfocables[enfocables.length - 1];
    if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus(); }
    else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus(); }
  });

  /* ---------- Arranque ---------- */

  function renderError(error) {
    const file = location.protocol === 'file:';
    $('hero-fecha').textContent = 'Sin datos';
    $('hero-metricas').innerHTML = '';
    $('hero-pie').innerHTML = '';
    $('ticker').hidden = true;
    $('rejilla-picks').innerHTML = `<div class="error-carga">
      <h2>No hay jornada cargada</h2>
      <p>${esc(error.message)}</p>
      <p>${file
        ? 'Estás abriendo el archivo con doble clic. Los navegadores bloquean <code>fetch()</code> en <code>file://</code>. Arranca <code>servir.bat</code> o publica la web en Vercel.'
        : 'Revisa que <code>data/apuestas-actual.json</code> exista. Puedes generarlo con <code>node scripts/generar-datos.js</code>.'}</p>
    </div>`;
    $('cupon').innerHTML = '<div class="cupon-cabeza"><h2>Tu cupón</h2><span class="cupon-count">0</span></div><div class="cupon-vacio">Sin datos.<br>No hay nada que calcular.</div>';
  }

  async function init() {
    try {
      const datos = await cargarDatos();
      initEstado(datos);
      render();
      setInterval(() => { if (estado.datos) renderHero(); }, 60000);
    } catch (e) {
      renderError(e);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
