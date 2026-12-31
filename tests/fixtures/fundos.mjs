// Fictional funds and companies, with round figures: as the SEC gives a report (form 13F), and in the shape of fundos.json.
const linha = ([nome, cusip, v, n, opcao = '', tipo = 'SH'], p) => `<${p}infoTable><${p}nameOfIssuer>${nome}</${p}nameOfIssuer><${p}titleOfClass>COM</${p}titleOfClass><${p}cusip>${cusip}</${p}cusip><${p}value>${v}</${p}value><${p}shrsOrPrnAmt><${p}sshPrnamt>${n}</${p}sshPrnamt><${p}sshPrnamtType>${tipo}</${p}sshPrnamtType></${p}shrsOrPrnAmt>${opcao && `<${p}putCall>${opcao}</${p}putCall>`}</${p}infoTable>`;
// L: [name, code, value, shares, Put or Call, SH or PRN]. mais: a declared total or number of lines that is another, a correction, a secret.
export const relatorio = (L, { total, entradas, correcao = '', omite = false, p = '' } = {}) => `<SEC-DOCUMENT><isConfidentialOmitted>${omite}</isConfidentialOmitted>${correcao && `<amendmentInfo><amendmentType>${correcao}</amendmentType></amendmentInfo>`}<tableEntryTotal>${entradas ?? L.length}</tableEntryTotal><tableValueTotal>${total ?? L.reduce((s, x) => s + x[2], 0)}</tableValueTotal><${p}informationTable>${L.map((x) => linha(x, p)).join('\n')}</${p}informationTable></SEC-DOCUMENT>`;

// [symbol, name, in Empresas, value in thousands, shares, value before, shares before, in doubt]
const muitas = Array.from({ length: 18 }, (_, i) => ['M' + i, 'Muitas ' + i, 0, 100 - i, 10, 100 - i, 10, 0]);
export const FUNDOS = {
  v: 1, feito: '2026-12-28', fundos: [
    { id: 'alfa', nome: 'Alfa Exemplo', fim: '2026-09-30', entregue: '2026-11-13', antes: '2026-06-30', L: [['EXA', 'Exemplo Azul', 1, 600000, 1200, 400000, 1000, 0], ['OUR', 'O’Ouro & Filhos', 1, 300000, 500, 500000, 1000, 0], ['', 'Fora da Lista', 0, 100000, 10, 0, 0, 0], ['EXV', 'Exemplo Verde', 1, 0, 0, 100000, 70, 0]], fora: [['EXA', 'Exemplo Azul', 'venda', 5000]] },
    { id: 'beta', nome: 'Beta Exemplo', fim: '2026-09-30', entregue: '2026-11-16', antes: '2026-06-30', omite: true, L: [['EXA', 'Exemplo Azul', 1, 900, 30, 0, 0, 0], ['DUV', 'Dúvida', 0, 100, 20, 200, 10, 1], ...muitas] },
    { id: 'berkshire', nome: 'Gama Exemplo', fim: '2026-09-30', entregue: '2026-11-16', antes: null, L: [['OUR', 'O’Ouro & Filhos', 1, 2500000, 9, 0, 0, 0]] },
    { id: 'velho', nome: 'Velho Exemplo', fim: '2026-06-30', entregue: '2026-08-14', antes: '2026-03-31', L: [['EXA', 'Exemplo Azul', 1, 50, 5, 50, 5, 0]] },
  ],
};
// For the browser tests that open Empresas, which asks for this file too: it is not in the repository.
export const daFundos = (path) => (path === '/folio-dev/fundos.json' ? Response.json(FUNDOS) : null);
