/* Valida data/apuestas-actual.json y data/historial.json.
   Uso: node scripts/validar.js [ruta-json]
   Sale con código 1 si hay errores. */
'use strict';

const fs = require('fs');
const path = require('path');

const RAIZ = path.resolve(__dirname, '..');
const archivo = process.argv[2] ? path.resolve(process.argv[2]) : path.join(RAIZ, 'data', 'apuestas-actual.json');
const errores = [];
const avisos = [];

function esFecha(v) {
  return /^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) && !isNaN(new Date(`${v}T12:00:00`));
}

if (!fs.existsSync(archivo)) {
  console.error(`✗ No existe ${archivo}`);
  process.exit(1);
}

let datos;
try {
  datos = JSON.parse(fs.readFileSync(archivo, 'utf8'));
} catch (e) {
  console.error(`✗ JSON inválido: ${e.message}`);
  process.exit(1);
}

if (!datos || typeof datos !== 'object') errores.push('El JSON raíz no es un objeto.');
const meta = datos.meta || {};
const eventos = Array.isArray(datos.eventos) ? datos.eventos : [];
const sinEventos = eventos.length === 0 && meta.sin_eventos === true;
if (!esFecha(meta.fecha)) errores.push('meta.fecha debe ser YYYY-MM-DD y válida.');
if (meta.origen && !['real', 'demo'].includes(meta.origen)) avisos.push('meta.origen debería ser "real" o "demo".');
if (!eventos.length && !sinEventos) errores.push('No hay eventos.');
if (meta.sin_eventos === true && eventos.length) errores.push('meta.sin_eventos es true pero hay eventos.');
if (meta.eventos != null && meta.eventos !== eventos.length) avisos.push(`meta.eventos (${meta.eventos}) no coincide con ${eventos.length}.`);

const idsEvento = new Set();
const casas = new Set();
let totalMercados = 0;
let mercadosCompletos = 0;

eventos.forEach((ev, i) => {
  const pref = `Evento ${i + 1}`;
  if (!ev || typeof ev !== 'object') { errores.push(`${pref}: no es un objeto.`); return; }
  if (!ev.id) errores.push(`${pref}: falta id.`);
  else if (idsEvento.has(ev.id)) errores.push(`${pref}: id duplicado (${ev.id}).`);
  else idsEvento.add(ev.id);
  if (!ev.local || !ev.visitante) errores.push(`${pref}: faltan local o visitante.`);
  if (!ev.competicion) avisos.push(`${pref}: sin competición.`);
  if (!ev.deporte) avisos.push(`${pref}: sin deporte.`);
  if (!ev.inicio || isNaN(new Date(ev.inicio))) errores.push(`${pref}: inicio inválido.`);
  if (!ev.modelo || typeof ev.modelo !== 'object') avisos.push(`${pref}: sin modelo.`);
  if (ev.mercados != null && !Array.isArray(ev.mercados)) errores.push(`${pref}: mercados debe ser un array.`);
  if (ev.stats != null && !Array.isArray(ev.stats)) avisos.push(`${pref}: stats debería ser un array.`);
  if (!ev.analisis || typeof ev.analisis !== 'object') avisos.push(`${pref}: sin análisis.`);

  const mercados = Array.isArray(ev.mercados) ? ev.mercados : [];
  if (!mercados.length) avisos.push(`${pref}: sin mercados.`);
  const idsMercado = new Set();
  mercados.forEach((m, j) => {
    const pm = `${pref}, mercado ${j + 1}`;
    totalMercados++;
    if (!m || typeof m !== 'object') { errores.push(`${pm}: no es un objeto.`); return; }
    if (!m.id) errores.push(`${pm}: falta id.`);
    else if (idsMercado.has(m.id)) errores.push(`${pm}: id duplicado (${m.id}).`);
    else idsMercado.add(m.id);
    if (!m.nombre) avisos.push(`${pm}: sin nombre.`);
    if (!m.familia) avisos.push(`${pm}: sin familia.`);
    if (m.factor != null && !(Number(m.factor) > 0)) errores.push(`${pm}: factor inválido.`);
    if (m.opciones != null && !Array.isArray(m.opciones)) errores.push(`${pm}: opciones debe ser un array.`);
    if (m.cuotas != null && !Array.isArray(m.cuotas)) errores.push(`${pm}: cuotas debe ser un array.`);
    const opciones = Array.isArray(m.opciones) ? m.opciones : [];
    const cuotas = Array.isArray(m.cuotas) ? m.cuotas : [];
    if (opciones.length < 2) errores.push(`${pm}: necesita al menos 2 opciones.`);
    if (opciones.some(o => o.codigo === 'over' || o.codigo === 'under') && m.linea == null) avisos.push(`${pm}: over/under sin línea.`);
    if (!cuotas.length) avisos.push(`${pm}: sin cuotas.`);
    if (cuotas.length >= 3) mercadosCompletos++;
    const codigos = new Set();
    opciones.forEach((o, k) => {
      if (!o || typeof o !== 'object') { errores.push(`${pm}, opción ${k + 1}: no es un objeto.`); return; }
      if (!o.codigo) errores.push(`${pm}, opción ${k + 1}: falta código.`);
      else if (codigos.has(o.codigo)) errores.push(`${pm}: código de opción duplicado (${o.codigo}).`);
      else codigos.add(o.codigo);
      if (!o.seleccion) errores.push(`${pm}: opción ${o.codigo || k + 1} sin selección.`);
      if (o.prob_modelo != null && (Number(o.prob_modelo) < 0 || Number(o.prob_modelo) > 1)) {
        errores.push(`${pm}: prob_modelo de ${o.codigo || k + 1} fuera de 0-1.`);
      }
    });
    cuotas.forEach((l, k) => {
      const pl = `${pm}, libro ${k + 1}`;
      if (!l || typeof l !== 'object') { errores.push(`${pl}: no es un objeto.`); return; }
      if (!l.casa) errores.push(`${pl}: falta casa.`);
      else casas.add(l.casa);
      for (const c of codigos) {
        if (!(Number(l.odds?.[c]) > 1)) errores.push(`${pl}: cuota inválida para ${c}.`);
        if (Number(l.odds?.[c]) > 100) avisos.push(`${pl}: cuota sospechosamente alta para ${c}.`);
      }
    });
  });
});

if (meta.casas != null && meta.casas !== casas.size) avisos.push(`meta.casas (${meta.casas}) no coincide con ${casas.size}.`);
if (meta.mercados != null && meta.mercados !== totalMercados) avisos.push(`meta.mercados (${meta.mercados}) no coincide con ${totalMercados}.`);
if (!sinEventos) {
  if (mercadosCompletos < 5) avisos.push(`Solo ${mercadosCompletos} mercados tienen 3 o más casas.`);
  if (casas.size < 3) avisos.push(`Solo hay ${casas.size} casas distintas.`);
}

// Historial
const historial = path.join(RAIZ, 'data', 'historial.json');
if (fs.existsSync(historial)) {
  try {
    const h = JSON.parse(fs.readFileSync(historial, 'utf8'));
    if (!Array.isArray(h.dias)) avisos.push('historial.json: "dias" no es un array.');
    else h.dias.forEach((d, i) => {
      if (!d || typeof d !== 'object') { errores.push(`Historial día ${i + 1}: no es un objeto.`); return; }
      if (!esFecha(d.fecha)) errores.push(`Historial día ${i + 1}: fecha inválida.`);
      for (const k of ['picks', 'acertadas', 'stake_u', 'retorno_u']) {
        if (d[k] != null && (isNaN(Number(d[k])) || Number(d[k]) < 0)) errores.push(`Historial día ${i + 1}: ${k} inválido.`);
      }
      if (Number(d.acertadas) > Number(d.picks)) errores.push(`Historial día ${i + 1}: más aciertos que picks.`);
      if (d.detalle != null) {
        if (!Array.isArray(d.detalle)) errores.push(`Historial día ${i + 1}: "detalle" no es un array.`);
        else d.detalle.forEach((p, j) => {
          if (!p || typeof p !== 'object') { errores.push(`Historial día ${i + 1}, pick ${j + 1}: no es un objeto.`); return; }
          if (!['acierto', 'fallo', 'nulo'].includes(p.resultado)) errores.push(`Historial día ${i + 1}, pick ${j + 1}: resultado inválido.`);
          for (const k of ['cuota', 'stake_u', 'retorno_u']) {
            if (p[k] != null && (isNaN(Number(p[k])) || Number(p[k]) < 0)) errores.push(`Historial día ${i + 1}, pick ${j + 1}: ${k} inválido.`);
          }
        });
      }
    });
  } catch (e) {
    errores.push(`historial.json inválido: ${e.message}`);
  }
}

console.log(`\nDIEZ · validación · ${path.relative(RAIZ, archivo)}`);
console.log(sinEventos
  ? `Jornada sin partidos (${meta.fecha}) · válida`
  : `Eventos: ${eventos.length} · mercados: ${totalMercados} · casas: ${casas.size} · mercados con 3+ casas: ${mercadosCompletos}`);
if (avisos.length) {
  console.log(`\nAvisos (${avisos.length}):`);
  for (const a of avisos) console.log(`  · ${a}`);
}
if (errores.length) {
  console.log(`\nErrores (${errores.length}):`);
  for (const e of errores) console.log(`  ✗ ${e}`);
  console.log('\n✗ La validación ha fallado.\n');
  process.exit(1);
}
console.log('\n✓ Todo correcto.\n');
