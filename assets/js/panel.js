/* Panel de datos de DIEZ.
   Edita el JSON en memoria y descarga apuestas-actual.json.
   No escribe en el servidor: la web es estática. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const CLAVE_BORRADOR = 'diez:panel-borrador';
  const TZ = 'Europe/Madrid';
  const PERFILES = ['conservador', 'equilibrado', 'valor'];
  const DEPORTES = ['futbol', 'baloncesto', 'tenis', 'nfl', 'beisbol', 'hockey', 'otros'];
  const FAMILIAS = ['resultado', 'goles', 'handicap', 'corners', 'tarjetas', 'jugador', 'otros'];

  const estado = {
    datos: null,
    borrador: null,
    jsonInicializado: false,
    guardarTimer: null,
    abiertos: new Set()
  };

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (v, d = 2) => Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 1) => `${num(v * 100, d)} %`;
  const valInput = (v, d = 2) => String(Number(Number(v).toFixed(d)));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  function hoyMadrid() {
    return new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ }).format(new Date());
  }

  function leerBorrador() {
    try { const v = localStorage.getItem(CLAVE_BORRADOR); return v ? JSON.parse(v) : null; } catch { return null; }
  }
  function guardarBorrador() {
    clearTimeout(estado.guardarTimer);
    estado.guardarTimer = setTimeout(() => {
      try { localStorage.setItem(CLAVE_BORRADOR, JSON.stringify(estado.datos)); } catch { /* privado */ }
    }, 450);
  }
  function borrarBorrador() {
    try { localStorage.removeItem(CLAVE_BORRADOR); } catch { /* privado */ }
  }

  function setPath(obj, path, value) {
    const partes = String(path).split('.');
    let cur = obj;
    for (let i = 0; i < partes.length - 1; i++) {
      const k = partes[i];
      if (cur[k] == null || typeof cur[k] !== 'object') cur[k] = {};
      cur = cur[k];
    }
    cur[partes[partes.length - 1]] = value;
  }

  function parseJSON(texto) {
    try { return { ok: true, valor: JSON.parse(texto) }; }
    catch (e) { return { ok: false, error: e.message }; }
  }

  function valorDe(el) {
    if (el.type === 'checkbox') return el.checked;
    if (el.dataset.escala) {
      const n = Number(el.value);
      return Number.isFinite(n) ? n / Number(el.dataset.escala) : 0;
    }
    if (el.type === 'number') return el.value === '' ? null : Number(el.value);
    return el.value;
  }

  function fechaInput(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (isNaN(d)) return '';
    const p = n => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }

  function fechaLegible(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (isNaN(d)) return '—';
    return new Intl.DateTimeFormat('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: TZ }).format(d).replace('.', '');
  }

  function toast(texto) {
    const el = $('toast');
    el.textContent = texto;
    el.classList.add('visible');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('visible'), 2400);
  }

  function mostrarAviso(html, tipo = 'ok') {
    const el = $('panel-aviso');
    el.className = `panel-aviso${tipo === 'error' ? ' error' : ''}`;
    el.innerHTML = html;
  }

  /* ---------- Plantillas ---------- */

  function ajustesBase() {
    return {
      perfil: 'equilibrado',
      peso_modelo: 0.2,
      desvio_max: 0.05,
      min_casas: 3,
      fraccion_kelly: 0.25,
      max_unidades: 1.5,
      max_por_evento: 1,
      max_por_deporte: 10,
      perfiles: {
        conservador: { min_probabilidad: 0.53, min_edge: -0.015, max_cuota: 2.2, peso_modelo: 0.15, desvio_max: 0.04, stake_base: 0.4 },
        equilibrado: { min_probabilidad: 0.5, min_edge: 0, max_cuota: 3.5, peso_modelo: 0.2, desvio_max: 0.05, stake_base: 0 },
        valor: { min_probabilidad: 0.46, min_edge: 0.02, max_cuota: 4.5, peso_modelo: 0.3, desvio_max: 0.08, stake_base: 0 }
      }
    };
  }

  function mercadoBase(tipo = '1x2') {
    if (tipo === 'ou') return { id: `ou-2.5`, familia: 'goles', nombre: 'Total de goles', linea: 2.5, factor: 1, opciones: [{ codigo: 'over', seleccion: 'Más de 2.5', prob_modelo: null }, { codigo: 'under', seleccion: 'Menos de 2.5', prob_modelo: null }], cuotas: [] };
    if (tipo === 'btts') return { id: 'btts', familia: 'goles', nombre: 'Ambos equipos marcan', factor: 1, opciones: [{ codigo: 'btts_si', seleccion: 'Sí', prob_modelo: null }, { codigo: 'btts_no', seleccion: 'No', prob_modelo: null }], cuotas: [] };
    if (tipo === 'dc') return { id: 'dc', familia: 'resultado', nombre: 'Doble oportunidad', factor: 2, opciones: [{ codigo: 'dc_1x', seleccion: 'Local o empate', prob_modelo: null }, { codigo: 'dc_12', seleccion: 'Local o visitante', prob_modelo: null }, { codigo: 'dc_x2', seleccion: 'Empate o visitante', prob_modelo: null }], cuotas: [] };
    if (tipo === 'corners') return { id: 'corners-9.5', familia: 'corners', nombre: 'Total de córners', linea: 9.5, factor: 1, opciones: [{ codigo: 'over', seleccion: 'Más de 9.5', prob_modelo: null }, { codigo: 'under', seleccion: 'Menos de 9.5', prob_modelo: null }], cuotas: [] };
    if (tipo === 'tarjetas') return { id: 'tarjetas-4.5', familia: 'tarjetas', nombre: 'Total de tarjetas', linea: 4.5, factor: 1, opciones: [{ codigo: 'over', seleccion: 'Más de 4.5', prob_modelo: null }, { codigo: 'under', seleccion: 'Menos de 4.5', prob_modelo: null }], cuotas: [] };
    if (tipo === 'custom') return { id: `custom-${Date.now()}`, familia: 'otros', nombre: 'Mercado nuevo', factor: 1, opciones: [{ codigo: 'local', seleccion: 'Opción A', prob_modelo: null }, { codigo: 'visitante', seleccion: 'Opción B', prob_modelo: null }], cuotas: [] };
    return { id: '1x2', familia: 'resultado', nombre: 'Resultado final', factor: 1, opciones: [{ codigo: '1', seleccion: 'Local', prob_modelo: null }, { codigo: 'X', seleccion: 'Empate', prob_modelo: null }, { codigo: '2', seleccion: 'Visitante', prob_modelo: null }], cuotas: [] };
  }

  function eventoBase() {
    return {
      id: `evento-${Date.now()}`,
      deporte: 'futbol',
      competicion: 'Nueva competición',
      pais: '',
      local: 'Local',
      visitante: 'Visitante',
      inicio: new Date(Date.now() + 3600000).toISOString(),
      estado: 'abierto',
      modelo: { tipo: 'manual', muestra: 'manual' },
      stats: [],
      mercados: [mercadoBase('1x2')],
      analisis: { tesis: [], riesgos: [] }
    };
  }

  function plantillaVacia() {
    return {
      meta: {
        version: 1,
        titulo: 'Las 10 del día',
        fecha: hoyMadrid(),
        actualizado: new Date().toISOString(),
        actualizado_texto: '',
        origen: 'demo',
        fuentes: [],
        casas: 0,
        eventos: 0,
        mercados: 0,
        moneda: 'EUR',
        banca_sugerida: 1000,
        aviso: 'Datos de demostración. Edita los eventos y las cuotas antes de publicar.'
      },
      ajustes: ajustesBase(),
      eventos: [eventoBase()]
    };
  }

  /* ---------- Carga ---------- */

  async function cargar() {
    let datos = null;
    let error = null;
    try {
      const r = await fetch('data/apuestas-actual.json', { cache: 'no-store' });
      if (r.ok) datos = await r.json();
      else error = `HTTP ${r.status}`;
    } catch (e) { error = e.message; }

    estado.datos = datos && datos.eventos ? datos : plantillaVacia();
    if (!datos) {
      mostrarAviso(`No se ha podido leer <b>data/apuestas-actual.json</b> (${esc(error)}). He creado una plantilla vacía. Descarga el JSON cuando termines y súbelo al repositorio.`, 'error');
    }
    const borrador = leerBorrador();
    if (borrador && borrador.eventos) {
      estado.borrador = borrador;
      mostrarBorrador();
    } else if (datos) {
      mostrarAviso(`Datos cargados: <b>${esc(estado.datos.meta?.fecha || 'sin fecha')}</b> · ${(estado.datos.eventos || []).length} eventos. Los cambios se guardan como borrador en este navegador.`);
    }
    renderTodo();
    if (!estado.jsonInicializado) volcarJSON();
  }

  function mostrarBorrador() {
    const fecha = estado.borrador?.meta?.fecha || 'sin fecha';
    mostrarAviso(`Hay un <b>borrador local</b> (${esc(fecha)}) guardado en este navegador.
      <div class="panel-pie-acciones" style="margin-top:8px">
        <button class="boton-mini" type="button" data-accion="recuperar-borrador">Recuperar borrador</button>
        <button class="boton-mini boton-peligro" type="button" data-accion="descartar-borrador">Descartar</button>
      </div>`);
  }

  /* ---------- Render ---------- */

  function renderTodo() {
    renderAjustes();
    renderEventos();
    actualizarResumen();
    if (!estado.jsonInicializado) { volcarJSON(); estado.jsonInicializado = true; }
  }

  function renderAjustes() {
    const meta = estado.datos.meta || (estado.datos.meta = {});
    const a = estado.datos.ajustes || (estado.datos.ajustes = ajustesBase());
    if (!a.perfiles) a.perfiles = ajustesBase().perfiles;

    const metaHTML = `
      <div class="panel-subtitulo">Jornada</div>
      <div class="campo-fila">
        <label class="campo"><span>Fecha</span><input type="date" data-meta="fecha" value="${esc(meta.fecha || '')}"></label>
        <label class="campo"><span>Banca sugerida (€)</span><input type="number" min="0" step="10" data-meta="banca_sugerida" value="${esc(meta.banca_sugerida ?? 1000)}"></label>
      </div>
      <div class="campo-fila">
        <label class="campo"><span>Origen</span><select data-meta="origen">
          <option value="real" ${meta.origen === 'real' ? 'selected' : ''}>real</option>
          <option value="demo" ${meta.origen !== 'real' ? 'selected' : ''}>demo</option>
        </select></label>
        <label class="campo"><span>Título</span><input type="text" data-meta="titulo" value="${esc(meta.titulo || 'Las 10 del día')}"></label>
      </div>
      <label class="campo"><span>Texto de actualización</span><input type="text" data-meta="actualizado_texto" value="${esc(meta.actualizado_texto || '')}" placeholder="14/12/2026, 15:30"></label>
      <label class="campo"><span>Aviso de la jornada</span><textarea data-meta="aviso">${esc(meta.aviso || '')}</textarea></label>

      <div class="panel-subtitulo">Motor</div>
      <div class="campo-fila">
        <label class="campo"><span>Perfil por defecto</span><select data-ajuste="perfil">
          ${PERFILES.map(p => `<option value="${p}" ${a.perfil === p ? 'selected' : ''}>${p}</option>`).join('')}
        </select></label>
        <label class="campo"><span>Mín. casas</span><input type="number" min="1" step="1" data-ajuste="min_casas" value="${esc(a.min_casas ?? 3)}"></label>
      </div>
      <div class="campo-fila">
        <label class="campo"><span>Peso modelo (%)</span><input type="number" min="0" max="100" step="1" data-ajuste="peso_modelo" data-escala="100" value="${esc(valInput((a.peso_modelo ?? .2) * 100, 0))}"></label>
        <label class="campo"><span>Desvío máximo (%)</span><input type="number" min="0" max="30" step="0.5" data-ajuste="desvio_max" data-escala="100" value="${esc(valInput((a.desvio_max ?? .05) * 100, 1))}"></label>
      </div>
      <div class="campo-fila">
        <label class="campo"><span>Fracción Kelly (%)</span><input type="number" min="0" max="100" step="5" data-ajuste="fraccion_kelly" data-escala="100" value="${esc(valInput((a.fraccion_kelly ?? .25) * 100, 0))}"></label>
        <label class="campo"><span>Tope stake (u)</span><input type="number" min="0" step="0.1" data-ajuste="max_unidades" value="${esc(a.max_unidades ?? 1.5)}"></label>
      </div>
      <div class="campo-fila">
        <label class="campo"><span>Máx. por evento</span><input type="number" min="1" step="1" data-ajuste="max_por_evento" value="${esc(a.max_por_evento ?? 1)}"></label>
        <label class="campo"><span>Máx. por deporte</span><input type="number" min="1" step="1" data-ajuste="max_por_deporte" value="${esc(a.max_por_deporte ?? 10)}"></label>
      </div>
      <p class="panel-hint">Los porcentajes se guardan como decimales (53 % → 0,53). El motor usa el perfil por defecto de la web; los tres perfiles se editan abajo.</p>

      <div class="panel-subtitulo">Perfiles</div>
      ${PERFILES.map(p => {
        const x = a.perfiles[p] || {};
        return `<div class="evento-bloque" style="margin-top:8px">
          <h3>${p}</h3>
          <div class="campo-fila">
            <label class="campo"><span>Prob. mín. (%)</span><input type="number" min="0" max="100" step="1" data-perfil="${p}" data-campo="min_probabilidad" data-escala="100" value="${esc(valInput((x.min_probabilidad ?? .5) * 100, 0))}"></label>
            <label class="campo"><span>Edge mín. (%)</span><input type="number" min="-20" max="20" step="0.1" data-perfil="${p}" data-campo="min_edge" data-escala="100" value="${esc(valInput((x.min_edge ?? 0) * 100, 1))}"></label>
          </div>
          <div class="campo-fila">
            <label class="campo"><span>Cuota máx.</span><input type="number" min="1" step="0.1" data-perfil="${p}" data-campo="max_cuota" value="${esc(x.max_cuota ?? 3.5)}"></label>
            <label class="campo"><span>Stake base (u)</span><input type="number" min="0" step="0.05" data-perfil="${p}" data-campo="stake_base" value="${esc(x.stake_base ?? 0)}"></label>
          </div>
          <div class="campo-fila">
            <label class="campo"><span>Peso modelo (%)</span><input type="number" min="0" max="100" step="1" data-perfil="${p}" data-campo="peso_modelo" data-escala="100" value="${esc(valInput((x.peso_modelo ?? .2) * 100, 0))}"></label>
            <label class="campo"><span>Desvío máx. (%)</span><input type="number" min="0" max="30" step="0.5" data-perfil="${p}" data-campo="desvio_max" data-escala="100" value="${esc(valInput((x.desvio_max ?? .05) * 100, 1))}"></label>
          </div>
        </div>`;
      }).join('')}`;
    $('form-ajustes').innerHTML = metaHTML;
  }

  function opcionesSelect(lista, valor) {
    return lista.map(x => `<option value="${esc(x)}" ${x === valor ? 'selected' : ''}>${esc(x)}</option>`).join('');
  }

  function renderModelo(ev, i) {
    const m = ev.modelo || (ev.modelo = { tipo: 'manual', muestra: 'manual' });
    const tipo = m.tipo || 'manual';
    let campos = '';
    if (tipo === 'poisson') {
      campos = `
        <div class="campo-fila-3">
          <label class="campo"><span>λ local</span><input type="number" min="0" step="0.01" data-evento="${i}" data-campo="modelo.lambda_local" value="${esc(m.lambda_local ?? 1.4)}"></label>
          <label class="campo"><span>λ visitante</span><input type="number" min="0" step="0.01" data-evento="${i}" data-campo="modelo.lambda_visitante" value="${esc(m.lambda_visitante ?? 1.1)}"></label>
          <label class="campo"><span>ρ Dixon-Coles</span><input type="number" min="-0.3" max="0.3" step="0.01" data-evento="${i}" data-campo="modelo.rho" value="${esc(m.rho ?? -0.08)}"></label>
        </div>
        <div class="campo-fila">
          <label class="campo"><span>Media de la liga</span><input type="number" min="0" step="0.01" data-evento="${i}" data-campo="modelo.liga_media" value="${esc(m.liga_media ?? 1.35)}"></label>
          <label class="campo"><span>Muestra</span><input type="text" data-evento="${i}" data-campo="modelo.muestra" value="${esc(m.muestra || '')}"></label>
        </div>`;
    } else if (tipo === 'normal') {
      campos = `
        <div class="campo-fila-3">
          <label class="campo"><span>Margen local</span><input type="number" step="0.1" data-evento="${i}" data-campo="modelo.margen" value="${esc(m.margen ?? 0)}"></label>
          <label class="campo"><span>Total</span><input type="number" step="0.5" data-evento="${i}" data-campo="modelo.total" value="${esc(m.total ?? 220)}"></label>
          <label class="campo"><span>SD margen</span><input type="number" min="1" step="0.5" data-evento="${i}" data-campo="modelo.sd_margen" value="${esc(m.sd_margen ?? 13.5)}"></label>
        </div>
        <div class="campo-fila-3">
          <label class="campo"><span>SD total</span><input type="number" min="1" step="0.5" data-evento="${i}" data-campo="modelo.sd_total" value="${esc(m.sd_total ?? 24)}"></label>
          <label class="campo"><span>Margen bruto</span><input type="number" step="0.1" data-evento="${i}" data-campo="modelo.margen_bruto" value="${esc(m.margen_bruto ?? '')}"></label>
          <label class="campo"><span>Total bruto</span><input type="number" step="0.5" data-evento="${i}" data-campo="modelo.total_bruto" value="${esc(m.total_bruto ?? '')}"></label>
        </div>
        <label class="campo"><span>Muestra</span><input type="text" data-evento="${i}" data-campo="modelo.muestra" value="${esc(m.muestra || '')}"></label>`;
    } else {
      campos = `<label class="campo"><span>Muestra / nota</span><input type="text" data-evento="${i}" data-campo="modelo.muestra" value="${esc(m.muestra || 'manual')}"></label>`;
    }
    return `<div class="evento-bloque">
      <h3>Modelo</h3>
      <div class="campo-fila">
        <label class="campo"><span>Tipo</span><select data-evento="${i}" data-campo="modelo.tipo">${opcionesSelect(['poisson', 'normal', 'manual'], tipo)}</select></label>
        <div style="display:flex;align-items:flex-end"><button class="boton-mini" type="button" data-accion="recalcular" data-evento="${i}">Recalcular modelo</button></div>
      </div>
      ${campos}
      <p class="panel-hint">Recalcular rellena <code>prob_modelo</code> para los códigos estándar (1, X, 2, over, under, btts_si, btts_no, dc_*, local, visitante, handicap_*). En mercados manuales (córners, tarjetas) escribe la probabilidad a mano en las opciones.</p>
    </div>`;
  }

  function renderMercado(m, i, j) {
    const opcionesArr = Array.isArray(m.opciones) ? m.opciones : [];
    const cuotasArr = Array.isArray(m.cuotas) ? m.cuotas : [];
    const opciones = JSON.stringify(opcionesArr, null, 2);
    const cuotas = JSON.stringify(cuotasArr, null, 2);
    return `<details class="mercado-editor">
      <summary><span>${esc(m.nombre || 'Mercado')} · ${esc(m.familia || 'otros')}</span><span>${opcionesArr.length} opciones · ${cuotasArr.length} casas</span></summary>
      <div class="mercado-cuerpo">
        <div class="campo-fila-3">
          <label class="campo"><span>ID</span><input type="text" data-evento="${i}" data-mercado="${j}" data-campo="id" value="${esc(m.id || '')}"></label>
          <label class="campo"><span>Familia</span><select data-evento="${i}" data-mercado="${j}" data-campo="familia">${opcionesSelect(FAMILIAS, m.familia || 'otros')}</select></label>
          <label class="campo"><span>Nombre</span><input type="text" data-evento="${i}" data-mercado="${j}" data-campo="nombre" value="${esc(m.nombre || '')}"></label>
        </div>
        <div class="campo-fila-3">
          <label class="campo"><span>Línea</span><input type="number" step="0.5" data-evento="${i}" data-mercado="${j}" data-campo="linea" value="${esc(m.linea ?? '')}"></label>
          <label class="campo"><span>Factor de margen</span><input type="number" min="1" step="1" data-evento="${i}" data-mercado="${j}" data-campo="factor" value="${esc(m.factor ?? 1)}"></label>
          <div style="display:flex;align-items:flex-end"><button class="boton-mini boton-peligro" type="button" data-accion="eliminar-mercado" data-evento="${i}" data-mercado="${j}">Eliminar</button></div>
        </div>
        <label class="campo"><span>Opciones (JSON: codigo, seleccion, prob_modelo 0-1)</span><textarea data-json="opciones" data-evento="${i}" data-mercado="${j}">${esc(opciones)}</textarea></label>
        <label class="campo"><span>Cuotas por casa (JSON: casa, odds)</span><textarea data-json="cuotas" data-evento="${i}" data-mercado="${j}">${esc(cuotas)}</textarea></label>
        <p class="panel-hint">Ejemplo de cuota: <code>{"casa":"Bet365","odds":{"1":1.95,"X":3.4,"2":4.2}}</code>. Los códigos deben coincidir con las opciones.</p>
      </div>
    </details>`;
  }

  function renderEventos() {
    const eventos = estado.datos.eventos || [];
    if (!eventos.length) {
      $('eventos').innerHTML = '<div class="vacio"><h2>Sin eventos</h2><p>Añade un evento para empezar.</p></div>';
      return;
    }
    $('eventos').innerHTML = eventos.map((ev, i) => {
      const mercados = Array.isArray(ev.mercados) ? ev.mercados : [];
      const casas = new Set(mercados.flatMap(m => (Array.isArray(m.cuotas) ? m.cuotas : []).map(l => l.casa)));
      const abierto = estado.abiertos.has(ev.id) || (i === 0 && estado.abiertos.size === 0);
      return `<details class="evento-editor" data-ev-id="${esc(ev.id || '')}" ${abierto ? 'open' : ''}>
        <summary>
          <div><b>${esc(ev.local || 'Local')} – ${esc(ev.visitante || 'Visitante')}</b><small>${esc(ev.competicion || 'Sin competición')} · ${mercados.length} mercados · ${casas.size} casas</small></div>
          <div class="evento-resumen-derecha">
            <span>${esc(fechaLegible(ev.inicio))}</span>
            <button class="boton-mini boton-peligro" type="button" data-accion="eliminar-evento" data-evento="${i}">Eliminar</button>
          </div>
        </summary>
        <div class="evento-cuerpo">
          <div class="evento-bloque">
            <h3>Partido</h3>
            <div class="campo-fila-3">
              <label class="campo"><span>Deporte</span><select data-evento="${i}" data-campo="deporte">${opcionesSelect(DEPORTES, ev.deporte || 'futbol')}</select></label>
              <label class="campo"><span>Competición</span><input type="text" data-evento="${i}" data-campo="competicion" value="${esc(ev.competicion || '')}"></label>
              <label class="campo"><span>País</span><input type="text" data-evento="${i}" data-campo="pais" value="${esc(ev.pais || '')}"></label>
            </div>
            <div class="campo-fila">
              <label class="campo"><span>Local</span><input type="text" data-evento="${i}" data-campo="local" value="${esc(ev.local || '')}"></label>
              <label class="campo"><span>Visitante</span><input type="text" data-evento="${i}" data-campo="visitante" value="${esc(ev.visitante || '')}"></label>
            </div>
            <div class="campo-fila">
              <label class="campo"><span>Inicio</span><input type="datetime-local" data-evento="${i}" data-campo="inicio" value="${esc(fechaInput(ev.inicio))}"></label>
              <label class="campo"><span>Estado</span><select data-evento="${i}" data-campo="estado">${opcionesSelect(['abierto', 'cerrado'], ev.estado || 'abierto')}</select></label>
            </div>
          </div>

          ${renderModelo(ev, i)}

          <div class="evento-bloque">
            <h3>Stats del partido (JSON)</h3>
            <label class="campo"><span>Array de {etiqueta, local, visitante, mejor}</span><textarea data-json="stats" data-evento="${i}">${esc(JSON.stringify(ev.stats || [], null, 2))}</textarea></label>
          </div>

          <div class="evento-bloque">
            <h3>Tesis y riesgos (una línea por idea)</h3>
            <label class="campo"><span>Tesis</span><textarea data-lista="analisis.tesis" data-evento="${i}">${esc((ev.analisis?.tesis || []).join('\n'))}</textarea></label>
            <label class="campo"><span>Riesgos</span><textarea data-lista="analisis.riesgos" data-evento="${i}">${esc((ev.analisis?.riesgos || []).join('\n'))}</textarea></label>
          </div>

          <div class="evento-bloque">
            <h3>Mercados (${mercados.length})</h3>
            ${mercados.map((m, j) => renderMercado(m, i, j)).join('') || '<p class="panel-hint">Sin mercados. Añade uno con los botones de abajo.</p>'}
            <div class="panel-pie-acciones">
              ${['1x2', 'ou', 'btts', 'dc', 'corners', 'tarjetas', 'custom'].map(p => `<button class="boton-mini" type="button" data-accion="add-mercado" data-evento="${i}" data-preset="${p}">+ ${p}</button>`).join('')}
            </div>
          </div>
        </div>
      </details>`;
    }).join('');
  }

  function contar() {
    const evs = Array.isArray(estado.datos.eventos) ? estado.datos.eventos : [];
    const mercados = evs.reduce((a, e) => a + (Array.isArray(e.mercados) ? e.mercados.length : 0), 0);
    const casas = new Set();
    for (const e of evs) for (const m of (Array.isArray(e.mercados) ? e.mercados : [])) for (const l of (Array.isArray(m.cuotas) ? m.cuotas : [])) if (l.casa) casas.add(l.casa);
    let picks = 0, aviso = '';
    try {
      const res = Engine.seleccionar(evs, estado.datos.ajustes || ajustesBase(), estado.datos.ajustes?.perfil || 'equilibrado', 10);
      picks = res.picks.length;
      aviso = res.aviso;
    } catch (e) { aviso = `No se puede calcular la selección: ${e.message}`; }
    return { eventos: evs.length, mercados, casas: casas.size, picks, aviso };
  }

  function actualizarResumen() {
    const c = contar();
    $('panel-resumen').innerHTML = `
      <div class="linea"><span>Eventos</span><b>${c.eventos}</b></div>
      <div class="linea"><span>Mercados</span><b>${c.mercados}</b></div>
      <div class="linea"><span>Casas</span><b>${c.casas}</b></div>
      <div class="linea total"><span>Picks que salen</span><b>${c.picks} / 10</b></div>
      ${c.aviso ? `<p class="panel-hint" style="color:var(--naranja)">${esc(c.aviso)}</p>` : ''}`;
  }

  /* ---------- Validación ---------- */

  function validar(datos) {
    const errores = [];
    const avisos = [];
    if (!datos || typeof datos !== 'object') { errores.push('El JSON no es un objeto.'); return { errores, avisos }; }
    const meta = datos.meta || {};
    if (!/^\d{4}-\d{2}-\d{2}$/.test(meta.fecha || '')) errores.push('meta.fecha debe ser YYYY-MM-DD.');
    const eventos = Array.isArray(datos.eventos) ? datos.eventos : [];
    if (!eventos.length) errores.push('No hay eventos.');
    const ids = new Set();
    eventos.forEach((ev, i) => {
      const pref = `Evento ${i + 1}`;
      if (!ev.local || !ev.visitante) errores.push(`${pref}: faltan local o visitante.`);
      if (!ev.competicion) avisos.push(`${pref}: sin competición.`);
      if (!ev.inicio || isNaN(new Date(ev.inicio))) errores.push(`${pref}: inicio inválido.`);
      if (ev.id && ids.has(ev.id)) errores.push(`${pref}: id de evento duplicado (${ev.id}).`);
      if (ev.id) ids.add(ev.id);
      if (ev.mercados != null && !Array.isArray(ev.mercados)) errores.push(`${pref}: mercados debe ser un array.`);
      if (ev.stats != null && !Array.isArray(ev.stats)) avisos.push(`${pref}: stats debería ser un array.`);
      const mercados = Array.isArray(ev.mercados) ? ev.mercados : [];
      if (!mercados.length) avisos.push(`${pref}: sin mercados.`);
      const mids = new Set();
      mercados.forEach((m, j) => {
        const pm = `${pref}, mercado ${j + 1}`;
        if (!m.id) errores.push(`${pm}: falta id.`);
        else if (mids.has(m.id)) errores.push(`${pm}: id de mercado duplicado (${m.id}).`);
        else mids.add(m.id);
        if (!m.nombre) avisos.push(`${pm}: sin nombre.`);
        if (m.opciones != null && !Array.isArray(m.opciones)) errores.push(`${pm}: opciones debe ser un array.`);
        if (m.cuotas != null && !Array.isArray(m.cuotas)) errores.push(`${pm}: cuotas debe ser un array.`);
        const opciones = Array.isArray(m.opciones) ? m.opciones : [];
        const cuotas = Array.isArray(m.cuotas) ? m.cuotas : [];
        if (opciones.some(o => o.codigo === 'over' || o.codigo === 'under') && m.linea == null) avisos.push(`${pm}: over/under sin línea.`);
        const codigos = opciones.map(o => o.codigo);
        if (opciones.length < 2) errores.push(`${pm}: necesita al menos 2 opciones.`);
        if (cuotas.length < 3) avisos.push(`${pm}: menos de 3 casas.`);
        const cods = new Set();
        for (const o of opciones) {
          if (!o.codigo || !o.seleccion) errores.push(`${pm}: opción sin código o selección.`);
          if (o.codigo && cods.has(o.codigo)) errores.push(`${pm}: código de opción duplicado (${o.codigo}).`);
          if (o.codigo) cods.add(o.codigo);
          if (o.prob_modelo != null && (o.prob_modelo < 0 || o.prob_modelo > 1)) errores.push(`${pm}: prob_modelo de ${o.codigo || '?'} fuera de 0-1.`);
        }
        cuotas.forEach((l, k) => {
          if (!l.casa) errores.push(`${pm}, libro ${k + 1}: falta casa.`);
          for (const c of codigos) {
            if (!(Number(l.odds?.[c]) > 1)) errores.push(`${pm}, ${l.casa || 'casa'}: cuota inválida para ${c}.`);
          }
        });
      });
    });
    return { errores, avisos };
  }

  function pintarValidacion(res) {
    if (res.errores.length) {
      mostrarAviso(`<b>Hay ${res.errores.length} error(es).</b> Corrígelos antes de descargar.<ul>${res.errores.slice(0, 18).map(e => `<li>${esc(e)}</li>`).join('')}</ul>`, 'error');
      return false;
    }
    const avisos = res.avisos.length
      ? `<ul>${res.avisos.slice(0, 12).map(a => `<li>${esc(a)}</li>`).join('')}</ul>`
      : '';
    mostrarAviso(`<b>Todo correcto.</b> La jornada se puede descargar.${avisos ? ' Hay avisos, no bloquean:' : ''}${avisos}`);
    return true;
  }

  /* ---------- Acciones ---------- */

  function actualizarMeta() {
    const evs = Array.isArray(estado.datos.eventos) ? estado.datos.eventos : [];
    const casas = new Set();
    let mercados = 0;
    for (const e of evs) for (const m of (Array.isArray(e.mercados) ? e.mercados : [])) {
      mercados++;
      for (const l of (Array.isArray(m.cuotas) ? m.cuotas : [])) if (l.casa) casas.add(l.casa);
    }
    estado.datos.meta = estado.datos.meta || {};
    estado.datos.meta.casas = casas.size;
    estado.datos.meta.eventos = evs.length;
    estado.datos.meta.mercados = mercados;
    estado.datos.meta.actualizado = new Date().toISOString();
    estado.datos.meta.actualizado_texto = new Intl.DateTimeFormat('es-ES', { dateStyle: 'short', timeStyle: 'short' }).format(new Date());
  }

  function descargar() {
    const res = validar(estado.datos);
    if (!pintarValidacion(res)) { toast('Corrige los errores antes de descargar'); return; }
    actualizarMeta();
    const json = JSON.stringify(estado.datos, null, 2) + '\n';
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'apuestas-actual.json';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(a.href);
    volcarJSON();
    toast('JSON descargado');
  }

  function volcarJSON() {
    $('json').value = JSON.stringify(estado.datos, null, 2);
  }

  function preview() {
    const res = validar(estado.datos);
    if (res.errores.length) { pintarValidacion(res); toast('Corrige los errores antes de la vista previa'); return; }
    let sel;
    try {
      sel = Engine.seleccionar(estado.datos.eventos || [], estado.datos.ajustes || ajustesBase(), estado.datos.ajustes?.perfil || 'equilibrado', 10);
    } catch (e) {
      mostrarAviso(`No se ha podido calcular la selección: ${esc(e.message)}`, 'error');
      return;
    }
    const perfil = estado.datos.ajustes?.perfil || 'equilibrado';
    $('preview').innerHTML = `
      <p class="panel-hint">Perfil <b>${esc(perfil)}</b> · ${sel.picks.length} picks · ${sel.aviso ? esc(sel.aviso) : 'sin avisos'}</p>
      <ol>${sel.picks.map(p => `<li><b>${esc(p.local)} – ${esc(p.visitante)}</b> · ${esc(p.seleccion)} · ${num(p.cuota)} (${esc(p.casa)}) · <span class="${p.edge >= 0 ? 'pos' : 'neg'}">${p.edge >= 0 ? '+' : ''}${pct(p.edge)} edge</span> · ${pct(p.pFinal)} · ${num(p.stakeU, 2)} u</li>`).join('') || '<li>Ningún pick pasa los filtros.</li>'}</ol>
      <p class="panel-hint">Recuerda: esta vista usa el estado actual del panel, no el JSON descargado. Descarga el JSON para publicarlo.</p>`;
    $('preview-seccion').hidden = false;
    $('preview-seccion').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  function addEvento() {
    estado.datos.eventos = estado.datos.eventos || [];
    estado.datos.eventos.push(eventoBase());
    renderEventos();
    actualizarResumen();
    guardarBorrador();
    toast('Evento añadido');
  }

  function addMercado(i, preset) {
    const ev = estado.datos.eventos[i];
    if (!ev) return;
    ev.mercados = ev.mercados || [];
    ev.mercados.push(mercadoBase(preset));
    renderEventos();
    actualizarResumen();
    guardarBorrador();
    toast('Mercado añadido');
  }

  function eliminarEvento(i) {
    const ev = estado.datos.eventos[i];
    if (!ev) return;
    if (!confirm(`¿Eliminar ${ev.local || 'evento'} – ${ev.visitante || ''}?`)) return;
    estado.datos.eventos.splice(i, 1);
    renderEventos();
    actualizarResumen();
    guardarBorrador();
    toast('Evento eliminado');
  }

  function eliminarMercado(i, j) {
    const ev = estado.datos.eventos[i];
    if (!ev || !ev.mercados?.[j]) return;
    if (!confirm(`¿Eliminar el mercado "${ev.mercados[j].nombre || ''}"?`)) return;
    ev.mercados.splice(j, 1);
    renderEventos();
    actualizarResumen();
    guardarBorrador();
    toast('Mercado eliminado');
  }

  /* ---------- Eventos de la interfaz ---------- */

  document.addEventListener('toggle', e => {
    const d = e.target.closest?.('.evento-editor');
    if (!d) return;
    const id = d.dataset.evId;
    if (!id) return;
    if (d.open) estado.abiertos.add(id); else estado.abiertos.delete(id);
  }, true);

  document.addEventListener('input', e => {
    const el = e.target;
    if (!estado.datos) return;
    if (el.matches('[data-meta]')) {
      estado.datos.meta = estado.datos.meta || {};
      estado.datos.meta[el.dataset.meta] = valorDe(el);
      guardarBorrador();
      return;
    }
    if (el.matches('[data-ajuste]')) {
      estado.datos.ajustes = estado.datos.ajustes || ajustesBase();
      estado.datos.ajustes[el.dataset.ajuste] = valorDe(el);
      markCambio();
      return;
    }
    if (el.matches('[data-perfil]')) {
      const p = el.dataset.perfil;
      estado.datos.ajustes = estado.datos.ajustes || ajustesBase();
      estado.datos.ajustes.perfiles = estado.datos.ajustes.perfiles || {};
      estado.datos.ajustes.perfiles[p] = estado.datos.ajustes.perfiles[p] || {};
      estado.datos.ajustes.perfiles[p][el.dataset.campo] = valorDe(el);
      markCambio();
      return;
    }
    if (el.matches('[data-evento][data-mercado][data-campo]')) {
      const ev = estado.datos.eventos?.[Number(el.dataset.evento)];
      const m = ev?.mercados?.[Number(el.dataset.mercado)];
      if (!m) return;
      setPath(m, el.dataset.campo, valorDe(el));
      markCambio();
      return;
    }
    if (el.matches('[data-evento][data-campo]')) {
      const ev = estado.datos.eventos?.[Number(el.dataset.evento)];
      if (!ev) return;
      let valor = valorDe(el);
      if (el.dataset.campo === 'inicio' && el.value) {
        const d = new Date(el.value);
        if (!isNaN(d)) valor = d.toISOString();
      }
      setPath(ev, el.dataset.campo, valor);
      markCambio();
      return;
    }
    if (el.matches('[data-lista]')) {
      const ev = estado.datos.eventos?.[Number(el.dataset.evento)];
      if (!ev) return;
      const lista = el.value.split('\n').map(x => x.trim()).filter(Boolean);
      setPath(ev, el.dataset.lista, lista);
      guardarBorrador();
    }
  });

  document.addEventListener('change', e => {
    const el = e.target;
    if (!estado.datos) return;
    if (el.matches('[data-json]')) {
      const parsed = parseJSON(el.value);
      if (!parsed.ok) {
        el.style.borderColor = 'var(--naranja)';
        toast(`JSON inválido: ${parsed.error}`);
        return;
      }
      el.style.borderColor = '';
      const i = Number(el.dataset.evento);
      const ev = estado.datos.eventos?.[i];
      if (!ev) return;
      if (el.dataset.json === 'stats') {
        if (!Array.isArray(parsed.valor)) { el.style.borderColor = 'var(--naranja)'; toast('Stats debe ser un array'); return; }
        ev.stats = parsed.valor;
      } else {
        if (!Array.isArray(parsed.valor)) { el.style.borderColor = 'var(--naranja)'; toast('Opciones y cuotas deben ser arrays'); return; }
        const m = ev.mercados?.[Number(el.dataset.mercado)];
        if (m) m[el.dataset.json] = parsed.valor;
      }
      markCambio();
      toast('JSON aplicado');
      return;
    }
    if (el.matches('[data-evento][data-campo="modelo.tipo"]')) {
      renderEventos();
      actualizarResumen();
      guardarBorrador();
    }
  });

  document.addEventListener('click', e => {
    const btn = e.target.closest('[data-accion]');
    if (!btn) return;
    const accion = btn.dataset.accion;
    if (accion === 'eliminar-evento' || accion === 'eliminar-mercado') {
      e.preventDefault();
      e.stopPropagation();
    }
    switch (accion) {
      case 'add-evento': addEvento(); break;
      case 'eliminar-evento': eliminarEvento(Number(btn.dataset.evento)); break;
      case 'add-mercado': addMercado(Number(btn.dataset.evento), btn.dataset.preset); break;
      case 'eliminar-mercado': eliminarMercado(Number(btn.dataset.evento), Number(btn.dataset.mercado)); break;
      case 'recalcular': {
        const ev = estado.datos.eventos?.[Number(btn.dataset.evento)];
        if (!ev) break;
        Engine.recalcularEvento(ev);
        renderEventos();
        actualizarResumen();
        guardarBorrador();
        toast('Modelo recalculado');
        break;
      }
      case 'preview': preview(); break;
      case 'validar': pintarValidacion(validar(estado.datos)); break;
      case 'descargar': descargar(); break;
      case 'volcar-json': volcarJSON(); toast('JSON volcado'); break;
      case 'formatear': {
        const parsed = parseJSON($('json').value);
        if (!parsed.ok) { toast(`JSON inválido: ${parsed.error}`); break; }
        $('json').value = JSON.stringify(parsed.valor, null, 2);
        toast('JSON formateado');
        break;
      }
      case 'aplicar-json': {
        const parsed = parseJSON($('json').value);
        if (!parsed.ok) { toast(`JSON inválido: ${parsed.error}`); break; }
        const res = validar(parsed.valor);
        if (!pintarValidacion(res)) break;
        estado.datos = parsed.valor;
        renderTodo();
        volcarJSON();
        toast('JSON aplicado');
        break;
      }
      case 'cerrar-preview': $('preview-seccion').hidden = true; break;
      case 'recuperar-borrador':
        if (estado.borrador) {
          estado.datos = estado.borrador;
          estado.borrador = null;
          renderTodo();
          volcarJSON();
          mostrarAviso('Borrador recuperado. Descarga el JSON cuando termines.');
          toast('Borrador recuperado');
        }
        break;
      case 'descartar-borrador':
        estado.borrador = null;
        borrarBorrador();
        mostrarAviso('Borrador descartado. Se mantienen los datos cargados del archivo.');
        toast('Borrador descartado');
        break;
      default: break;
    }
  });

  document.addEventListener('change', e => {
    if (e.target.id !== 'importar') return;
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseJSON(String(reader.result || ''));
      if (!parsed.ok) { toast(`JSON inválido: ${parsed.error}`); return; }
      const res = validar(parsed.valor);
      if (!pintarValidacion(res)) return;
      estado.datos = parsed.valor;
      renderTodo();
      volcarJSON();
      mostrarAviso(`Importado <b>${esc(file.name)}</b>. Revisa la vista previa y descarga el JSON definitivo.`);
      toast('JSON importado');
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  function markCambio() {
    actualizarResumen();
    guardarBorrador();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cargar);
  else cargar();
})();
