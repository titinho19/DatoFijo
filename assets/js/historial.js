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

    $('historial-contenido').innerHTML = `
      <div class="historial-resumen">
        <div class="historial-metrica"><span>Días cerrados</span><b>${dias.length}</b><small>${num(mediaPicks, 1)} picks/día de media</small></div>
        <div class="historial-metrica"><span>Aciertos</span><b>${picks ? pct(hit) : '—'}</b><small>${acertadas} de ${picks} picks</small></div>
        <div class="historial-metrica"><span>Beneficio</span><b class="${beneficio >= 0 ? 'pos' : 'neg'}">${beneficio >= 0 ? '+' : ''}${num(beneficio, 2)} u</b><small>${euros(beneficio * 100, 0)} con banca de 10.000 €</small></div>
        <div class="historial-metrica"><span>ROI</span><b class="${roi >= 0 ? 'pos' : 'neg'}">${roi >= 0 ? '+' : ''}${pct(roi)}</b><small>Stake total ${num(stake, 2)} u</small></div>
      </div>
      <div class="historial-barras" role="img" aria-label="Beneficio por día">${barras}</div>
      <p style="font-size:10px;color:var(--tenue-2);margin:0 0 18px">Verde: día positivo. Naranja: día negativo. Cada barra es un día; el eje no está a escala entre días.</p>
      <div style="overflow-x:auto">
        <table class="historial-tabla">
          <thead><tr><th>Fecha</th><th>Perfil</th><th>Picks</th><th>Aciertos</th><th>Hit</th><th>Stake</th><th>Retorno</th><th>Beneficio</th><th>ROI</th></tr></thead>
          <tbody>${filas}</tbody>
        </table>
      </div>
      <p style="font-size:11px;color:var(--tenue-2);margin-top:12px">Mejor día: ${mejor >= 0 ? '+' : ''}${num(mejor, 2)} u · Peor día: ${peor >= 0 ? '+' : ''}${num(peor, 2)} u. Beneficio calculado con el stake en unidades, no con euros de una banca concreta.</p>
      <div class="historial-detalles">
        <h2>Resultado pick a pick</h2>
        <p class="historial-detalles-nota">Cada apuesta con su marcador final, cuota, stake y retorno. Las jornadas más recientes aparecen abiertas.</p>
        ${detalles}
      </div>`;
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', cargar);
  else cargar();
})();
