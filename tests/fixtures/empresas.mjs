// Fictional companies in the shape of empresas.json (tools/empresas.mjs), with round figures, for the page Empresas.
const fonte = { form: '10-Q', ate: '2026-09-30', entregue: '2026-10-20', accn: '0000000001-26-000001', tag: 'Revenues' };
const anos = (n, vendas, lucro, livre) => Array.from({ length: n }, (_, i) => ({ fim: `${2026 - n + i}-12-31`, vendas: vendas(i), lucro: lucro(i), livre: livre(i) }));
const empresa = (t, nome, mais = {}) => ({
  t, nome, oficial: nome.toUpperCase() + ' INC', cik: 1, moeda: 'USD', ate: '2026-09-30', base: '12 meses', entregue: '2026-10-20',
  vendas: 1200, vendas0: 1000, lucro: 120, lucro0: 90, lpa: 2, lpa0: 1.5, cfo: 200, cfo0: 170, invest: 50, invest0: 50, op: 150, divida: 300, dividaIncerta: false, capital: 500, dps: 0.5, quebra: null,
  anuncios: ['2025-07-24', '2025-10-23', '2026-01-29', '2026-04-23', '2026-07-23', '2026-10-20'],
  anos: anos(10, (i) => 500 + 50 * i, (i) => 50 * 1.1 ** i, (i) => 40 + i), fontes: { vendas: fonte, lucro: { ...fonte, tag: 'NetIncomeLoss' } }, ...mais,
});
export const HOJE = '2026-12-30';
export const EMPRESAS = {
  v: 1, feito: '2026-12-28', cambio: { d: '2026-12-24', USD: 1.25, EUR: 1 },
  empresas: [
    empresa('EXA', 'Exemplo Azul'),
    empresa('EXV', 'Exemplo Verde', { vendas: 900, lucro: -40, lpa: -0.5, invest: 260, capital: -20, dps: 0, dividaIncerta: true, ate: '2026-03-31' }),
    empresa('BEX', 'Banco Exemplo', { financeira: true, lpa: null, dps: null, quebra: '2021-12-31' }),
    empresa('OUR', 'O’Ouro & Filhos', { vendas: 2000, vendas0: 1000, lucro: 600, divida: null, op: 300 }),
    empresa('EUX', 'Europa Exemplo', { europa: true, moeda: 'EUR', vendas: null, vendas0: null, base: 'ano', ate: '2025-12-31', entregue: '2026-02-25', anuncios: ['2025-02-26', '2026-02-25'], anos: [], lpa: 4 }),
  ],
};
