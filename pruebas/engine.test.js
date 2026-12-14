'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Engine = require('../assets/js/engine.js');

const cerca = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) <= eps, `${a} != ${b}`);

test('quitarMargen normaliza las probabilidades de un 1X2', () => {
  const p = Engine.quitarMargen([2, 4, 4]);
  assert.equal(p.length, 3);
  cerca(p.reduce((a, b) => a + b, 0), 1);
  cerca(p[0], 0.5);
  cerca(p[1], 0.25);
  cerca(p[2], 0.25);
});

test('quitarMargen usa factor 2 en doble oportunidad', () => {
  const p = Engine.quitarMargen([2, 1.5, 1.5], 2);
  cerca(p.reduce((a, b) => a + b, 0), 2);
  assert.ok(p[1] > p[0]);
});

test('la matriz de marcadores y el 1X2 suman 1', () => {
  const m = Engine.matrizMarcadores(1.6, 1.1);
  const total = m.flat().reduce((a, b) => a + b, 0);
  cerca(total, 1, 1e-9);
  const p = Engine.probs1X2(m);
  cerca(p['1'] + p.X + p['2'], 1, 1e-9);
  assert.ok(p['1'] > p['2']);
});

test('el consenso entre casas quita el margen y mide la dispersión', () => {
  const mercado = {
    factor: 1,
    opciones: [{ codigo: '1' }, { codigo: 'X' }, { codigo: '2' }],
    cuotas: [
      { casa: 'A', odds: { 1: 2.0, X: 3.5, 2: 4.0 } },
      { casa: 'B', odds: { 1: 2.02, X: 3.4, 2: 4.1 } },
      { casa: 'C', odds: { 1: 1.98, X: 3.6, 2: 3.9 } }
    ]
  };
  const c = Engine.consensoMercado(mercado, '1');
  assert.equal(c.n, 3);
  assert.ok(c.p > 0.45 && c.p < 0.55);
  assert.ok(c.dispersion >= 0 && c.dispersion < 0.02);
  cerca(1 / c.cuotaJusta, c.p);
});

test('evaluarOpcion calcula edge, Kelly y stake', () => {
  const evento = {
    id: 'test',
    deporte: 'futbol',
    local: 'Local',
    visitante: 'Visitante',
    inicio: '2026-12-14T18:00:00Z',
    modelo: { tipo: 'manual' },
    mercados: []
  };
  const mercado = {
    id: 'm',
    familia: 'resultado',
    nombre: 'Resultado',
    factor: 1,
    opciones: [
      { codigo: '1', seleccion: 'Local', prob_modelo: 0.58 },
      { codigo: 'X', seleccion: 'Empate', prob_modelo: 0.24 },
      { codigo: '2', seleccion: 'Visitante', prob_modelo: 0.18 }
    ],
    cuotas: [
      { casa: 'A', odds: { 1: 2.0, X: 3.5, 2: 4.0 } },
      { casa: 'B', odds: { 1: 2.02, X: 3.4, 2: 4.1 } },
      { casa: 'C', odds: { 1: 1.98, X: 3.6, 2: 3.9 } }
    ]
  };
  const cfg = Engine.configPerfil({
    peso_modelo: 0.2,
    desvio_max: 0.05,
    min_casas: 3,
    fraccion_kelly: 0.25,
    max_unidades: 1.5,
    perfiles: {}
  }, 'equilibrado');
  const pick = Engine.evaluarOpcion(evento, mercado, mercado.opciones[0], cfg);
  assert.ok(pick);
  assert.equal(pick.codigo, '1');
  assert.ok(pick.pFinal >= 0.5);
  assert.ok(pick.cuota >= 2);
  assert.ok(pick.edge > 0);
  assert.ok(pick.kelly > 0);
  assert.ok(pick.stakeU > 0 && pick.stakeU <= 1.5);
  assert.ok(pick.confianza >= 0 && pick.confianza <= 100);
});

test('seleccionar devuelve 10 picks con 10 eventos distintos', () => {
  const eventos = Array.from({ length: 12 }, (_, i) => ({
    id: `e${i}`,
    deporte: i < 6 ? 'futbol' : 'baloncesto',
    competicion: 'Test',
    local: `Local ${i}`,
    visitante: `Visitante ${i}`,
    inicio: '2026-12-14T18:00:00Z',
    modelo: { tipo: 'manual' },
    stats: [],
    analisis: { tesis: [], riesgos: [] },
    mercados: [{
      id: '1x2',
      familia: 'resultado',
      nombre: 'Resultado final',
      factor: 1,
      opciones: [
        { codigo: '1', seleccion: 'Local', prob_modelo: 0.6 },
        { codigo: 'X', seleccion: 'Empate', prob_modelo: 0.24 },
        { codigo: '2', seleccion: 'Visitante', prob_modelo: 0.16 }
      ],
      cuotas: [
        { casa: 'A', odds: { 1: 2.0, X: 3.5, 2: 4.0 } },
        { casa: 'B', odds: { 1: 2.02, X: 3.4, 2: 4.1 } },
        { casa: 'C', odds: { 1: 1.98, X: 3.6, 2: 3.9 } }
      ]
    }]
  }));
  const ajustes = {
    perfil: 'equilibrado',
    peso_modelo: 0.2,
    desvio_max: 0.05,
    min_casas: 3,
    fraccion_kelly: 0.25,
    max_unidades: 1.5,
    max_por_evento: 1,
    max_por_deporte: 10,
    perfiles: {
      equilibrado: { min_probabilidad: 0.5, min_edge: 0, max_cuota: 3.5, peso_modelo: 0.2, desvio_max: 0.05, stake_base: 0 }
    }
  };
  const res = Engine.seleccionar(eventos, ajustes, 'equilibrado', 10);
  assert.equal(res.picks.length, 10);
  assert.equal(new Set(res.picks.map(p => p.eventoId)).size, 10);
  assert.equal(res.aviso, '');
  const s = Engine.resumen(res.picks, 1000);
  assert.equal(s.n, 10);
  assert.ok(s.stakeU > 0);
  assert.ok(s.prob7 > 0 && s.prob7 < 1);
  assert.ok(s.prob10 > 0 && s.prob10 < s.prob7);
});

test('recalcularEvento rellena las probabilidades estándar', () => {
  const ev = {
    modelo: { tipo: 'poisson', lambda_local: 1.6, lambda_visitante: 1.0, rho: -0.08 },
    mercado: null,
    mercados: [
      { id: '1x2', familia: 'resultado', linea: null, opciones: [{ codigo: '1' }, { codigo: 'X' }, { codigo: '2' }] },
      { id: 'ou', familia: 'goles', linea: 2.5, opciones: [{ codigo: 'over' }, { codigo: 'under' }] },
      { id: 'btts', familia: 'goles', linea: null, opciones: [{ codigo: 'btts_si' }, { codigo: 'btts_no' }] }
    ]
  };
  Engine.recalcularEvento(ev);
  const [a, x, b] = ev.mercados[0].opciones.map(o => o.prob_modelo);
  cerca(a + x + b, 1, 1e-9);
  const [over, under] = ev.mercados[1].opciones.map(o => o.prob_modelo);
  cerca(over + under, 1, 1e-9);
  assert.ok(over > 0 && under > 0);
  const [si, no] = ev.mercados[2].opciones.map(o => o.prob_modelo);
  cerca(si + no, 1, 1e-9);
});

test('un mercado de córners no usa el modelo de goles de fútbol', () => {
  const ev = {
    modelo: { tipo: 'poisson', lambda_local: 1.5, lambda_visitante: 1.0 },
    mercados: []
  };
  const mercado = {
    familia: 'corners',
    linea: 9.5,
    opciones: [{ codigo: 'over' }, { codigo: 'under' }]
  };
  assert.equal(Engine.probModeloOpcion(ev, mercado, mercado.opciones[0]), null);
  mercado.opciones[0].prob_modelo = 0.52;
  assert.equal(Engine.probModeloOpcion(ev, mercado, mercado.opciones[0]), 0.52);
});

test('distribución de aciertos y probabilidad acumulada', () => {
  const dist = Engine.distribucionAciertos([{ pFinal: 0.5 }, { pFinal: 0.5 }]);
  cerca(dist[0], 0.25);
  cerca(dist[1], 0.5);
  cerca(dist[2], 0.25);
  cerca(Engine.probAlMenos(dist, 1), 0.75);
});

test('normalCdf da valores conocidos', () => {
  cerca(Engine.normalCdf(0), 0.5, 1e-7);
  cerca(Engine.normalCdf(1.959963984540054), 0.975, 1e-5);
  cerca(Engine.normalCdf(-1), 1 - Engine.normalCdf(1), 1e-9);
});
