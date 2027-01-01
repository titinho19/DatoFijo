/* Historial: pinta data/historial.json. Sin datos inventados. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const num = (v, d = 2) => Number(v).toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
  const pct = (v, d = 1) => `${num(v * 100, d)} %`;
  const euros = (v, d = 2) => Number(v).toLocaleString('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d });
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : s;

  function fechaLarga(fecha) {
    if (!fecha) return '—';
    return cap(new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Madrid' })
      .format(new Date(`${fecha}T12:00:00`))).replace('.', '');
  }

  function renderVacio(nota) {
    $('meta-dias').textContent = '0';
    $('meta-picks').textContent = '0';
    $('meta-roi').textContent = '—';
    $('meta-roi').className = '';
    if (nota) $('historial-contenido').innerHTML = `<div class="historial-vacio"><div class="numero">0</div><h2>Aún no hay días cerrados</h2><p>${esc(nota)}</p><p><a class="boton boton-fantasma" href="metodologia.html">Leer el método</a></p></div>`;
  }

  async function cargar() {
    let datos;
    try {
      const r = await fetch('data/historial.json', { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      datos = await r.json();
    } catch (e) {
      renderVacio('No se ha podido leer data/historial.json. Revisa que exista y que la web se sirva por HTTP.');
      return;
    }
    const dias = Array.isArray(datos.dias) ? datos.dias.filter(d => d && d.fecha) : [];
    $('meta-actualizado').textContent = datos.actualizado ? fechaLarga(datos.actualizado) : '—';
    if (!dias.length) { renderVacio(datos.nota || 'Añade el primer día en data/historial.json cuando cierre la jornada.'); return; }

    const picks = dias.reduce((a, d) => a + (Number(d.picks) || 0), 0);
    const acertadas = dias.reduce((a, d) => a + (Number(d.acertadas) || 0), 0);
    const stake = dias.reduce((a, d) => a + (Number(d.stake_u) || 0), 0);
    const retorno = dias.reduce((a, d) => a + (Number(d.retorno_u) || 0), 0);
    const beneficio = retorno - stake;
    const roi = stake > 0 ? beneficio / stake : 0;
    const hit = picks > 0 ? acertadas / picks : 0;
    const mediaPicks = dias.length ? picks / dias.length : 0;
    const diasConBeneficio = dias.map(d => ({
      ...d,
      _beneficio: (Number(d.retorno_u) || 0) - (Number(d.stake_u) || 0)
    }));
    const mejor = diasConBeneficio.reduce((a, d) => Math.max(a, d._beneficio), 0);
    const peor = diasConBeneficio.reduce((a, d) => Math.min(a, d._beneficio), 0);

    $('meta-dias').textContent = String(dias.length);
    $('meta-picks').textContent = String(picks);
    $('meta-roi').textContent = `${roi >= 0 ? '+' : ''}${pct(roi)}`;
    $('meta-roi').className = roi >= 0 ? 'lima' : 'naranja';

    const maxAbs = Math.max(0.01, ...diasConBeneficio.map(d => Math.abs(d._beneficio)));
    const barras = diasConBeneficio.map(d => {
      const b = d._beneficio;
      const h = Math.max(2, Math.abs(b) / maxAbs * 100);
      return `<div class="historial-barra ${b < 0 ? 'neg' : ''}" title="${esc(fechaLarga(d.fecha))}: ${b >= 0 ? '+' : ''}${num(b, 2)} u">
        <i style="height:${h}%"></i><span>${esc((d.fecha || '').slice(8, 10))}</span>
      </div>`;
    }).join('');

    const filas = [...dias].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map(d => {
      const p = Number(d.picks) || 0;
      const a = Number(d.acertadas) || 0;
      const s = Number(d.stake_u) || 0;
      const r = Number(d.retorno_u) || 0;
      const b = r - s;
      const ro = s > 0 ? b / s : 0;
      return `<tr>
        <td>${esc(fechaLarga(d.fecha))}</td>
        <td>${esc(d.perfil || '—')}</td>
        <td>${p}</td>
        <td>${a}</td>
        <td>${p ? pct(a / p, 0) : '—'}</td>
        <td>${num(s, 2)} u</td>
        <td>${num(r, 2)} u</td>
        <td class="${b >= 0 ? 'pos' : 'neg'}">${b >= 0 ? '+' : ''}${num(b, 2)} u</td>
        <td class="${ro >= 0 ? 'pos' : 'neg'}">${ro >= 0 ? '+' : ''}${pct(ro)}</td>
      </tr>`;
    }).join('');

    const detalles = [...dias].sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).map((d, idx) => {
      const det = Array.isArray(d.detalle) ? d.detalle.filter(p => p && p.local && p.visitante) : [];
      const aciertos = det.filter(p => p.resultado === 'acierto').length;
      const fallos = det.filter(p => p.resultado === 'fallo').length;
      const nulos = det.filter(p => p.resultado === 'nulo').length;
      const b = (Number(d.retorno_u) || 0) - (Number(d.stake_u) || 0);
      const chips = [
        aciertos ? `<span class="historial-chip ok">${aciertos} aciertos</span>` : '',
        fallos ? `<span class="historial-chip no">${fallos} fallos</span>` : '',
        nulos ? `<span class="historial-chip nulo">${nulos} nulas</span>` : ''
      ].join('');

      if (!det.length) {
        return `<details class="historial-dia"${idx === 0 ? ' open' : ''}>
          <summary><div><b>${esc(fechaLarga(d.fecha))}</b><small>Sin detalle pick a pick guardado para este día.</small></div></summary>
        </details>`;
      }

      const filasDet = det.map(p => {
        const clase = p.resultado === 'acierto' ? 'ok' : p.resultado === 'nulo' ? 'nulo' : 'no';
        const etiqueta = p.resultado === 'acierto' ? 'Acertada' : p.resultado === 'nulo' ? 'Nula' : 'Fallada';
        const cuota = Number(p.cuota) || 0;
        const stake = Number(p.stake_u) || 0;
        const retorno = Number(p.retorno_u) || 0;
        return `<article class="historial-pick">
          <span class="historial-pick-estado ${clase}">${etiqueta}</span>
          <div class="historial-pick-info">
            <b>${esc(p.local)} – ${esc(p.visitante)}${p.marcador ? ` <span class="historial-pick-marcador">${esc(p.marcador)}</span>` : ''}</b>
            <small>${esc(p.competicion || '')} · ${esc(p.mercado || '')} · ${esc(p.seleccion || '')}</small>
          </div>
          <div class="historial-pick-datos">
            <span>${num(cuota)}<small>${esc(p.casa || '')}</small></span>
            <span>${num(stake)} u<small>stake</small></span>
            <span class="${retorno > 0 ? 'pos' : 'cero'}">${retorno > 0 ? '+' : ''}${num(retorno)} u<small>retorno</small></span>
          </div>
        </article>`;
      }).join('');

      return `<details class="historial-dia"${idx === 0 ? ' open' : ''}>
        <summary>
          <div><b>${esc(fechaLarga(d.fecha))}</b><small>${det.length} picks · ${esc(d.perfil || '—')} · ${b >= 0 ? '+' : ''}${num(b, 2)} u</small></div>
          <div class="historial-chips">${chips}</div>
        </summary>
        <div class="historial-lista">${filasDet}</div>
      </details>`;
    }).join('');


    /* ----- Beneficio acumulado, racha, desglose y calibración (datos reales) ----- */
    const ordenados = [...diasConBeneficio].sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
    let acum = 0;
    const serie = ordenados.map(d => { acum += d._beneficio; return { fecha: d.fecha, valor: acum }; });
    const W = 720, H = 190, PAD = 34;
    const vals = [0, ...serie.map(x => x.valor)];
    const minV = Math.min(...vals), maxV = Math.max(...vals);
    const rango = Math.max(0.5, maxV - minV);
    const px = i => PAD + (serie.length <= 1 ? (W - PAD * 2) / 2 : i * (W - PAD * 2) / (serie.length - 1));
    const py = v => 14 + (maxV - v) / rango * (H - 52);
    const puntos = serie.map((x, i) => `${px(i).toFixed(1)},${py(x.valor).toFixed(1)}`).join(' ');
    const ultimo = serie[serie.length - 1];
    const grafAcum = serie.length ? `
      <div class="historial-acumulado ${ultimo.valor < 0 ? 'neg' : ''}" role="img"
           aria-label="Beneficio acumulado: ${ultimo.valor >= 0 ? '+' : ''}${num(ultimo.valor, 2)} unidades tras ${serie.length} días cerrados">
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
          <line class="eje-cero" x1="${PAD}" x2="${W - PAD}" y1="${py(0).toFixed(1)}" y2="${py(0).toFixed(1)}"></line>
          <text x="${PAD}" y="${(py(0) - 5).toFixed(1)}">0 u</text>
          <polyline class="linea-acum ${ultimo.valor < 0 ? 'neg' : ''}" points="${puntos}"></polyline>
          ${serie.map((x, i) => `<circle cx="${px(i).toFixed(1)}" cy="${py(x.valor).toFixed(1)}" r="3"><title>${esc(fechaLarga(x.fecha))}: ${x.valor >= 0 ? '+' : ''}${num(x.valor, 2)} u</title></circle>`).join('')}
          <text x="${PAD}" y="${H - 8}">${esc(fechaLarga(serie[0].fecha))}</text>
          <text x="${W - PAD}" y="${H - 8}" text-anchor="end">${esc(fechaLarga(ultimo.fecha))} · ${ultimo.valor >= 0 ? '+' : ''}${num(ultimo.valor, 2)} u</text>
        </svg>
      </div>
      <p style="font-size:10px;color:var(--tenue-2);margin:0 0 18px">Beneficio acumulado en unidades, día a día. La línea no promete nada: enseña el camino real, con sus bajadas.</p>` : '';

    const detalleTodos = ordenados.flatMap(d => (Array.isArray(d.detalle) ? d.detalle : []).map(x => ({ ...x, _fecha: d.fecha })))
      .filter(x => x.resultado === 'acierto' || x.resultado === 'fallo');
    let racha = 0, rachaTipo = '';
    for (let i = detalleTodos.length - 1; i >= 0; i--) {
      const t = detalleTodos[i].resultado;
      if (!rachaTipo) { rachaTipo = t; racha = 1; }
      else if (t === rachaTipo) racha++;
      else break;
    }
    const rachaTexto = detalleTodos.length
      ? `${racha} ${rachaTipo === 'acierto' ? (racha === 1 ? 'acierto seguido' : 'aciertos seguidos') : (racha === 1 ? 'fallo seguido' : 'fallos seguidos')}`
      : '—';

    function desglose(clave) {
      const mapa = new Map();
      for (const x of detalleTodos) {
        const k = x[clave] || '—';
        const g = mapa.get(k) || { n: 0, ok: 0, stake: 0, retorno: 0 };
        g.n++; if (x.resultado === 'acierto') g.ok++;
        g.stake += Number(x.stake_u) || 0; g.retorno += Number(x.retorno_u) || 0;
        mapa.set(k, g);
      }
      return [...mapa.entries()].sort((a, b) => b[1].n - a[1].n).map(([k, g]) => {
        const b = g.retorno - g.stake;
        const ro = g.stake > 0 ? b / g.stake : 0;
        return `<tr><td>${esc(k)}</td><td>${g.n}</td><td>${pct(g.ok / g.n, 0)}</td>
          <td class="${b >= 0 ? 'pos' : 'neg'}">${b >= 0 ? '+' : ''}${num(b, 2)} u</td>
          <td class="${ro >= 0 ? 'pos' : 'neg'}">${ro >= 0 ? '+' : ''}${pct(ro)}</td></tr>`;
      }).join('');
    }

    /* Calibración: probabilidad implícita de la cuota (1/cuota) vs acierto real.
       El detalle guardado no incluye la probabilidad del modelo, así que se usa
       la implícita y se dice tal cual; con pocos picks es solo orientativa. */
    const tramos = [[0.4, 0.5], [0.5, 0.6], [0.6, 0.7], [0.7, 1.01]];
    const filasCal = tramos.map(([lo, hi]) => {
      const g = detalleTodos.filter(x => { const pr = 1 / (Number(x.cuota) || 0); return pr >= lo && pr < hi; });
      if (!g.length) return '';
      const impl = g.reduce((a, x) => a + 1 / (Number(x.cuota) || 1), 0) / g.length;
      const real = g.filter(x => x.resultado === 'acierto').length / g.length;
      return `<tr><td>${pct(lo, 0)}–${pct(Math.min(hi, 1), 0)}</td><td>${g.length}</td><td>${pct(impl)}</td><td>${pct(real)}</td>
        <td class="${real >= impl ? 'pos' : 'neg'}">${real >= impl ? '+' : ''}${pct(real - impl)}</td></tr>`;
    }).join('');

    const extraHtml = detalleTodos.length ? `
      <div class="historial-extra">
        <div>
          <h3>Por mercado</h3>
          <div style="overflow-x:auto"><table class="historial-tabla">
            <thead><tr><th>Mercado</th><th>Picks</th><th>Hit</th><th>Beneficio</th><th>ROI</th></tr></thead>
            <tbody>${desglose('mercado')}</tbody></table></div>
          <p style="font-size:11px;color:var(--tenue-2);margin-top:10px">Racha actual: <b>${esc(rachaTexto)}</b> (sobre el detalle pick a pick guardado).</p>
        </div>
        <div>
          <h3>Calibración</h3>
          <div style="overflow-x:auto"><table class="historial-tabla">
            <thead><tr><th>Prob. implícita</th><th>Picks</th><th>Implícita media</th><th>Acierto real</th><th>Diferencia</th></tr></thead>
            <tbody>${filasCal}</tbody></table></div>
          <p style="font-size:11px;color:var(--tenue-2);margin-top:10px">Probabilidad implícita de la cuota (1/cuota) frente a acierto real. Con ${detalleTodos.length} picks es orientativo: la muestra aún es pequeña.</p>
        </div>
      </div>` : '';

    $('historial-contenido').innerHTML = `
      <div class="historial-resumen">
        <div class="historial-metrica"><span>Días cerrados</span><b>${dias.length}</b><small>${num(mediaPicks, 1)} picks/día de media</small></div>
        <div class="historial-metrica"><span>Aciertos</span><b>${picks ? pct(hit) : '—'}</b><small>${acertadas} de ${picks} picks</small></div>
        <div class="historial-metrica"><span>Beneficio</span><b class="${beneficio >= 0 ? 'pos' : 'neg'}">${beneficio >= 0 ? '+' : ''}${num(beneficio, 2)} u</b><small>${euros(beneficio * 100, 0)} con banca de 10.000 €</small></div>
        <div class="historial-metrica"><span>ROI</span><b class="${roi >= 0 ? 'pos' : 'neg'}">${roi >= 0 ? '+' : ''}${pct(roi)}</b><small>Stake total ${num(stake, 2)} u</small></div>
      </div>
      ${grafAcum}
      <div class="historial-barras" role="img" aria-label="Beneficio por día">${barras}</div>
      <p style="font-size:10px;color:var(--tenue-2);margin:0 0 18px">Verde: día positivo. Naranja: día negativo. Cada barra es un día; el eje no está a escala entre días.</p>
      <div style="overflow-x:auto">
        <table class="historial-tabla">
          <thead><tr><th>Fecha</th><th>Perfil</th><th>Picks</th><th>Aciertos</th><th>Hit</th><th>Stake</th><th>Retorno</th><th>Beneficio</th><th>ROI</th></tr></thead>
          <tbody>${filas}</tbody>
        </table>
      </div>
      <p style="font-size:11px;color:var(--tenue-2);margin-top:12px">Mejor día: ${mejor >= 0 ? '+' : ''}${num(mejor, 2)} u · Peor día: ${peor >= 0 ? '+' : ''}${num(peor, 2)} u. Beneficio calculado con el stake en unidades, no con euros de una banca concreta.</p>
      ${extraHtml}
      <div class="historial-detalles">
        <h2>Resultado pick a pick</h2>
        <p class="historial-detalles-nota">Cada apuesta con su marcador final, cuota, stake y retorno. Las jornadas más recientes aparecen abiertas.</p>
        ${detalles}
      </div>`;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cargar);
  else cargar();
})();
