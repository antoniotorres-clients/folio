// The backup (site/js/backup.js): made from what the browser keeps, read back with the page's own checks, and restored
// all or nothing. Fictional data only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TIPO, PARTS, ALL_KEYS, kept, makeBackup, leftOut, readBackup, applyBackup } from '../site/js/backup.js';
import { demoModel } from '../site/js/demo.js';
import { TIPO as REF_TIPO } from '../site/js/refdata.js';

const memory = (init = {}) => {
  const m = new Map(Object.entries(init));
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
const { model, settings } = demoModel();
const REF = { v: 1, tipo: REF_TIPO, reco: { base: { fonte: 'justETF', data: '2026-12-01', etfs: [{ isin: 'IE0000000AA1', ticker: 'REF1', categoria: 'ref', ter: 0.07 }] }, fonte: 'Fonte fictícia.' } };
const APP = { v: 1, tema: 'escuro', esconder: true, login: 'tempo', minutos: 30, copia: '2026-12-01' };
const MKT = { v: 1, tickers: { IE00B4L5Y983: 'EUNL.XETRA' }, bce: { taxa: 2.5, data: '2026-12-15' }, ultima: '2026-12-15T10:08:26.000Z' };
const COT = { v: 1, dia: { d: '2026-12-11', p: { EXA: 50 }, falta: [] }, desd: [['EXA', '2026-05-04', 2]], meses: { '2026-11': { d: '2026-11-30', p: { EXA: 48 }, falta: [] } } };
const EMP = { v: 1, t: 'EXA', ret: 10, precos: { EXA: { p: 185.4, d: '2026-12-15' } }, lado: ['OUR'], notas: { EXA: { x: 'Uma nota\ncom duas linhas.', d: '2026-12-15' }, OUR: { x: 'Outra', d: '2026-12-16' } } };
const DESC = { v: 1, pesos: { cresc: 1, margem: 2, livre: 0, divida: 1, preco: 3 }, min: { cresc: 0, margem: 50, livre: 0, divida: 0, preco: 25 }, setor: 'Saúde' };
const RAD = { v: 1, f: 'berkshire', segue: ['berkshire', 'tci'] };
const APR = { v: 1, t: 'EXA', feitos: { EXA: { contas: '2026-09-30' } } };
const CODE = 'codigo-ficticio-0123456789';
const full = () => memory({
  'money.data.v1': JSON.stringify({ ...model, v: 1 }),
  'money.settings.v1': JSON.stringify({ ...settings, v: 1 }),
  'money.ref.v1': JSON.stringify(REF),
  'money.reco.v1': '{"etfs":[]}',
  'money.app.v1': JSON.stringify(APP),
  'money.mkt.v1': JSON.stringify(MKT),
  'money.empresas.v1': JSON.stringify(EMP),
  'money.cotacoes.v1': JSON.stringify(COT),
  'money.descobrir.v1': JSON.stringify(DESC),
  'money.radar.v1': JSON.stringify(RAD),
  'money.aprender.v1': JSON.stringify(APR),
  'money.login': 'hash-do-login',
  'money.seen': '123',
  'money.token.v1': CODE,
});

test('a backup carries every part this browser keeps, and never the login nor the refresh code', () => {
  const s = full();
  const b = makeBackup(s.getItem, '2026-12-14T22:00:00.000Z');
  assert.equal(b.tipo, TIPO);
  assert.deepEqual(Object.keys(b.partes), ['carteira', 'preferencias', 'referencia', 'colados', 'definicoes', 'mercado', 'empresas', 'cotacoes', 'descobrir', 'radar', 'aprender']);
  assert.equal(b.partes.colados, '{"etfs":[]}', 'the pasted text stays text');
  assert.ok(!JSON.stringify(b).includes('hash-do-login'));
  assert.ok(!JSON.stringify(b).includes(CODE));
  assert.deepEqual(kept(s.getItem), PARTS.map((p) => p[2]));
  assert.deepEqual(kept(memory().getItem), []);
});

test('read back: what it has, in words, and the date it was made', () => {
  const r = readBackup(JSON.stringify(makeBackup(full().getItem, '2026-12-14T22:00:00.000Z')));
  assert.ok(r.ok);
  assert.equal(r.criado, '14/12/2026');
  assert.deepEqual(r.resumo.map((x) => x[0]), ['Carteira', 'Preferências', 'Dados de referência', 'Recomendações', 'Definições', 'Última atualização', 'Empresas', 'Preços de fecho', 'Descobrir', 'Radar de Fundos', 'Aprender']);
  assert.match(r.resumo[0][1], /compras e vendas/);
  assert.equal(r.resumo[2][1], 'Recomendações');
  assert.equal(r.resumo[6][1], '1 preço escrito e 2 notas');
  assert.equal(r.resumo[9][1], '2 fundos seguidos');
  assert.equal(r.resumo[10][1], '1 empresa');
  assert.deepEqual(JSON.parse(r.write['money.radar.v1']), RAD);
  assert.deepEqual(JSON.parse(r.write['money.aprender.v1']), APR);
});

test('anything the page could not use refuses the whole file', () => {
  const b = () => makeBackup(full().getItem, '2026-12-14T22:00:00.000Z');
  const with_ = (part, v) => { const x = b(); x.partes[part] = v; return JSON.stringify(x); };
  assert.match(readBackup('nada').msgs[0].t, /não é JSON válido/);
  assert.match(readBackup('{"v":1,"tipo":"money-viewer-referencia"}').msgs[0].t, /Não é uma cópia de segurança do Folio/);
  assert.match(readBackup(JSON.stringify({ v: 1, tipo: TIPO, partes: {} })).msgs[0].t, /nada para restaurar/);
  assert.match(readBackup(with_('carteira', { v: 1, tx: 'x' })).msgs[0].t, /carteira não é válida/);
  assert.match(readBackup(with_('carteira', { ...model, tx: [...model.tx, {}] })).msgs[0].t, new RegExp('carteira não é válida \\(compra ou venda nº ' + (model.tx.length + 1)));
  assert.match(readBackup(with_('preferencias', { ...settings, v: 1, perfil: { ...settings.perfil, acoes: { alvo: 90, min: 10, max: 95 } } })).msgs[0].t, /^Cópia: Perfil/);
  assert.match(readBackup(with_('referencia', { v: 1, tipo: REF_TIPO })).msgs[0].t, /^Cópia: O ficheiro não tem dados/);
  assert.match(readBackup(with_('colados', '{nope')).msgs[0].t, /colados/);
  assert.match(readBackup(with_('definicoes', { ...APP, tema: 'azul' })).msgs[0].t, /definições não são válidas/);
  assert.match(readBackup(with_('mercado', { ...MKT, tickers: { IE00B4L5Y983: 'not a ticker' } })).msgs[0].t, /tickers não são válidos/);
  assert.match(readBackup(with_('mercado', { ...MKT, bce: { taxa: '2,5' } })).msgs[0].t, /taxa do BCE/);
  assert.match(readBackup(with_('empresas', { ...EMP, precos: { EXA: { p: -1, d: '2026-12-15' } } })).msgs[0].t, /^Cópia: o preço de EXA não é válido\.$/);
  assert.match(readBackup(with_('empresas', { ...EMP, notas: { EXA: { x: 5, d: '2026-12-15' } } })).msgs[0].t, /^Cópia: a nota de EXA não é válida\.$/);
  assert.equal(readBackup(with_('empresas', { v: 1, t: '', ret: 10, precos: {} })).ok, true, 'one made before there were notes');
  for (const x of [{ ...DESC, setor: '<b>' }, { ...DESC, pesos: { ...DESC.pesos, preco: 4 } }, { ...DESC, min: {} }]) assert.match(readBackup(with_('descobrir', x)).msgs[0].t, /^Cópia: as escolhas da página Descobrir não são válidas\.$/);
  assert.match(readBackup(with_('aprender', { ...APR, feitos: { EXA: { contas: 'ontem' } } })).msgs[0].t, /^Cópia: os passos de Aprender não são válidos\.$/);
  assert.match(readBackup(with_('radar', { ...RAD, segue: ['<b>'] })).msgs[0].t, /^Cópia: os fundos que segues não são válidos\.$/);
  assert.match(readBackup('x'.repeat(10000001)).msgs[0].t, /grande demais/);
});

test('a portfolio the page cannot use stays out of the backup, which can still be restored', () => {
  for (const raw of [JSON.stringify({ ...model, v: 1, tx: [{}] }), '{"v":1,"tx":[']) {
    const s = full();
    s.setItem('money.data.v1', raw);
    const b = makeBackup(s.getItem, '2026-12-14T22:00:00.000Z');
    assert.ok(!('carteira' in b.partes));
    assert.deepEqual(leftOut(s.getItem, b), ['a carteira importada']);
    const r = readBackup(JSON.stringify(b));
    assert.ok(r.ok);
    assert.equal(r.resumo[0][0], 'Preferências');
  }
  assert.deepEqual(leftOut(full().getItem, makeBackup(full().getItem, 'x')), []);
});

test('restore: replaces every part, removes what the file lacks, and leaves the login and the refresh code', () => {
  const from = memory({ 'money.settings.v1': JSON.stringify({ ...settings, v: 1 }) });
  const r = readBackup(JSON.stringify(makeBackup(from.getItem, '2026-12-14T22:00:00.000Z')));
  const to = full();
  assert.ok(applyBackup(r, to));
  assert.deepEqual([...to.m.keys()].sort(), ['money.login', 'money.seen', 'money.settings.v1', 'money.token.v1']);
});

test('restore: when the browser refuses halfway, what it had is back', () => {
  const r = readBackup(JSON.stringify(makeBackup(full().getItem, '2026-12-14T22:00:00.000Z')));
  const to = memory({ 'money.data.v1': 'antes', 'money.app.v1': 'antes-app' });
  const set = to.setItem;
  to.setItem = (k, v) => { if (k === 'money.reco.v1') throw new Error('QuotaExceededError'); set(k, v); };
  assert.equal(applyBackup(r, to), false);
  assert.deepEqual(Object.fromEntries(to.m), { 'money.data.v1': 'antes', 'money.app.v1': 'antes-app' });
});

test('"Apagar tudo" removes every key of the page', () => {
  assert.deepEqual(ALL_KEYS, ['money.data.v1', 'money.settings.v1', 'money.ref.v1', 'money.reco.v1', 'money.app.v1', 'money.mkt.v1', 'money.empresas.v1', 'money.cotacoes.v1', 'money.descobrir.v1', 'money.radar.v1', 'money.aprender.v1', 'money.login', 'money.acesso', 'money.seen', 'money.token.v1', 'money.setup.v1']);
});
