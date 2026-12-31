// Glossário (only in dev: worker/dev.js puts the page in, main.js opens it): the words of the accounts, of the price and of
// investing, in plain Portuguese, each with the one that English reports use. The definitions are written here alone: the
// page Empresas takes its own from here (palavra), and the words of the portfolio come from the Ficha Técnica (calculos.js).
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// [word, English, what it is]
export const GRUPOS = [
  { id: 'contas', t: 'As contas de uma empresa', L: [
    ['Vendas', 'revenue, net sales', 'Tudo o que a empresa faturou, antes de tirar qualquer custo.'],
    ['Lucro', 'net income', 'O que sobra das vendas depois de todos os custos, juros e impostos.'],
    ['Margem líquida', 'net margin', 'O que fica em lucro de cada 100 vendidos.'],
    ['Lucro por ação', 'diluted EPS', 'O lucro a dividir por todas as ações, já com as que a empresa prometeu entregar, por exemplo a empregados.'],
    ['Caixa livre', 'free cash flow', 'O dinheiro que o negócio gerou menos o que gastou em instalações e equipamento. É dele que saem os dividendos e o pagamento das dívidas.'],
    ['Dívida', 'debt', 'Os empréstimos e as obrigações por pagar.'],
    ['Capital próprio', 'equity', 'O que a empresa tem menos o que deve.'],
    ['Dividendo', 'dividend', 'A parte do lucro que a empresa paga em dinheiro a quem tem ações. Pode cortá-lo quando quiser.'],
    ['Compra de ações próprias', 'buyback', 'A empresa compra ações suas. O mesmo lucro passa a dividir-se por menos ações, e o lucro por ação sobe sem o negócio crescer.'],
    ['Resultados', 'earnings', 'O anúncio das contas de um trimestre, quase sempre antes do relatório completo.'],
    ['Previsões da empresa', 'guidance', 'O que a direção conta vender e ganhar a seguir. Saem com os resultados e não fazem parte das contas: o Folio não as mostra.'],
    ['Balanço', 'balance sheet', 'O que a empresa tem e o que deve num dia certo, por exemplo a 31 de dezembro. As vendas e o lucro contam-se ao longo de meses; o balanço é a fotografia de um dia.'],
    ['EBITDA', 'earnings before interest, taxes, depreciation and amortization', 'O lucro antes de tirar juros, impostos e o desgaste do equipamento e de outros bens. É quase sempre maior do que o lucro, porque deixa de fora custos verdadeiros. O Folio não o usa.'],
    ['Rentabilidade do capital próprio', 'return on equity, ROE', 'O lucro de um ano a dividir pelo capital próprio. Uma empresa com muita dívida pode ter este número alto sem ter um negócio melhor, e com capital negativo ele não diz nada.'],
    ['Crescimento orgânico', 'organic growth', 'O aumento das vendas sem contar com as empresas compradas entretanto. Um salto nas vendas pode vir só de uma compra.'],
    ['Relatório anual e trimestral', '10-K, 10-Q', 'As contas completas que uma empresa dos EUA entrega ao regulador, a SEC: o 10-K uma vez por ano e o 10-Q nos outros três trimestres. As europeias que o Folio tem entregam o 20-F, uma vez por ano.'],
  ] },
  { id: 'preco', t: 'O preço de uma ação', L: [
    ['Vezes o lucro', 'P/E', 'O preço de uma ação a dividir pelo lucro por ação. A 20 vezes, pagas 20 € por cada euro de lucro num ano.'],
    ['Valor em bolsa', 'market cap', 'O preço de uma ação a multiplicar pelo número de ações da empresa. No Mapa com preços de fecho, é o tamanho de cada bloco.'],
    ['Desdobramento', 'stock split', 'Cada ação passa a ser várias, mais baratas. Num de 10 por 1, uma ação de 500 $ passa a dez de 50 $: o que tens vale o mesmo.'],
    ['Certificado de ações', 'ADR', 'Um título negociado nos EUA que representa ações de uma empresa de fora. Pode valer uma ação, várias ou só parte de uma: por isso, o preço dele nem sempre se compara com o lucro por ação.'],
    ['Preço-alvo', 'price target', 'O preço a que um analista acha que a ação vai chegar, quase sempre em 12 meses. É uma opinião. O Folio não o mostra.'],
    ['Valor justo', 'fair value, intrinsic value', 'O que alguém calcula que uma ação vale, pelo dinheiro que a empresa deve gerar no futuro. Muda muito com pequenas mudanças no que se supõe.'],
    ['Margem de segurança', 'margin of safety', 'A folga entre o que achas que uma ação vale e o preço que pagas. Se achas que vale 100 € e pagas 70 €, a folga é de 30%, para o caso de te enganares.'],
    ['Taxa de desconto', 'discount rate', 'A taxa que diz quanto vale hoje o dinheiro do futuro. A 10% por ano, 110 € daqui a um ano valem hoje 100 €. Quanto maior a taxa, menos vale o futuro.'],
  ] },
  { id: 'investir', t: 'Investir em geral', L: [
    ['Ação', 'share, stock', 'Uma parte de uma empresa. Quem a tem é dono dessa parte: ganha se a empresa valer mais e, no pior caso, perde tudo o que pagou.'],
    ['Obrigação', 'bond', 'Um empréstimo a um Estado ou a uma empresa, que paga juros e devolve o dinheiro numa data marcada, se puder. Quando os juros do mercado sobem, o preço das que já existem desce.'],
    ['Índice', 'index', 'Uma lista de títulos escolhidos por regras, que serve para medir um mercado. O S&P 500 junta cerca de 500 das maiores empresas dos EUA.'],
    ['ETF', 'exchange-traded fund', 'Um fundo que se compra e vende na bolsa como uma ação. A maior parte segue um índice: com uma só compra, ficas com um pouco de cada título dele.'],
    ['Empresa de imóveis', 'REIT', 'Uma empresa que tem imóveis para arrendar e é obrigada a distribuir a maior parte do que ganha. REIT é o nome nos EUA; em França chama-se SIIC e em Portugal SIGI.'],
    ['Diversificação', 'diversification', 'Repartir o dinheiro por investimentos que não dependem todos do mesmo. Dez empresas do mesmo setor são dez nomes, mas podem cair todas pela mesma razão.'],
    ['Correlação', 'correlation', 'Quanto dois investimentos se mexem em conjunto, de −1 a 1. Perto de 1, sobem e descem ao mesmo tempo; perto de 0, um não diz nada sobre o outro; perto de −1, um sobe quando o outro desce.'],
    ['Alavancagem', 'leverage', 'Investir com dinheiro emprestado. Com metade emprestada, uma descida de 10% leva 20% do que é teu, e ainda há os juros.'],
    ['Liquidez', 'liquidity', 'A facilidade de transformar um investimento em dinheiro depressa e sem baixar o preço. No Folio, é também o nome do dinheiro na conta.'],
    ['Setor defensivo', 'defensive sector', 'Um ramo em que se gasta quase o mesmo em tempos maus, como a alimentação, a saúde ou a eletricidade. Não é o «defensivo» da tua carteira, que são fundos monetários e de obrigações.'],
    ['Inflação', 'inflation', 'A subida dos preços em geral. Com 3% num ano, 100 € compram no fim o que cerca de 97 € compravam no início.'],
    ['Mediana', 'median', 'O valor do meio, com todos postos por ordem. Um valor enorme puxa a média para cima, mas quase não muda a mediana.'],
  ] },
];
// Other names people look for: they find the word, and are not shown.
const TAMBEM = {
  'Vezes o lucro': 'PER', 'Valor em bolsa': 'capitalização bolsista', 'Compra de ações próprias': 'recompra', 'Caixa livre': 'fluxo de caixa livre', 'Dividendo': 'dividendos',
  'Rentabilidade do capital próprio': 'rendibilidade', 'Lucro por ação': 'EPS, LPA', 'Vendas': 'receitas, faturação', 'Empresa de imóveis': 'SIIC, SIGI', 'Relatório anual e trimestral': '20-F', 'Desdobramento': 'split', 'Lucro': 'resultado líquido',
};
const TODAS = new Map(GRUPOS.flatMap((g) => g.L).map((x) => [x[0], x]));
export const outros = Object.keys(TAMBEM);
// One word, for another page to show: [word, English, what it is]. A name that is not here is a mistake of the page.
export function palavra(nome) {
  const x = TODAS.get(nome);
  if (!x) throw new Error('not in the glossary: ' + nome);
  return x;
}

const plano = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[-‑/]/g, ' ').toLowerCase().trim();
// The groups with the words that have what was typed, in Portuguese or in English, by name. carteira: the words of the
// portfolio, [word, what it is], from the Ficha Técnica. A word that is in both is shown once, with the text from here.
export function glossVM(q, carteira = []) {
  const p = plano(q), G = [...GRUPOS, { id: 'carteira', t: 'A tua carteira no Folio', L: carteira.filter(([k]) => !TODAS.has(k)).map(([k, v]) => [k, '', v]) }];
  const total = G.reduce((n, g) => n + g.L.length, 0);
  // By the name of the word first; only when no name has it, by what the definition says.
  const nome = ([k, en]) => plano(k + ' ' + en + ' ' + (TAMBEM[k] || '')).includes(p), tem = G.some((g) => g.L.some(nome)) ? nome : ([, , d]) => plano(d).includes(p);
  const grupos = G.map((g) => ({ ...g, L: g.L.filter((x) => !p || tem(x)).sort((a, b) => a[0].localeCompare(b[0], 'pt')) })).filter((g) => g.L.length);
  const n = grupos.reduce((k, g) => k + g.L.length, 0);
  return { grupos, n, total, txt: !p ? total + ' palavras.' : !n ? 'Nenhuma palavra com «' + q.trim() + '». Experimenta o termo em inglês ou só o início.' : n === 1 ? '1 palavra.' : n + ' palavras.' };
}

export const lista = (L) => `<dl class="cs-words epw">${L.map(([p, en, d, ex]) => `<div><dt>${esc(p)}${en ? `<small lang="en">${esc(en)}</small>` : ''}</dt><dd>${esc(d)}${ex ? ' ' + esc(ex) : ''}</dd></div>`).join('')}</dl>`;
export const renderGloss = (vm) => vm.grupos.map((g) => `<section class="hcard" id="glossario-${g.id}"><div class="hh"><h2>${esc(g.t)}</h2></div>\n${lista(g.L)}</section>`).join('\n');

// Opens the page: called once, by main.js. What is typed is not kept.
export function mountGlossario(el, carteira) {
  el.innerHTML = `<div data-nomask>
<form class="epq soecra" id="glF" role="search"><label class="fld"><span>Procurar uma palavra</span><input class="in" id="glQ" type="search" autocomplete="off" spellcheck="false" placeholder="Em português ou em inglês, por exemplo dívida ou P/E"></label><p class="hint" id="glN" role="status"></p></form>
<div id="glL"></div>
</div>`;
  const $ = (s) => el.querySelector(s), pinta = () => { const vm = glossVM($('#glQ').value, carteira); $('#glL').innerHTML = renderGloss(vm); $('#glN').textContent = vm.txt; };
  $('#glQ').addEventListener('input', pinta);
  $('#glF').addEventListener('submit', (e) => e.preventDefault());
  pinta();
}
