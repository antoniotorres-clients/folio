// The "Ficha Técnica" page (address #calculos): how every number of Folio is made, in plain words, with worked examples
// from the demo, where the data come from, why the sources can be trusted and what limits they have, and the whole
// bibliography (bibliografia.js). The other pages keep no note about method or sources: each links to its section here. The examples are computed
// when the page opens, from the demo portfolio (demo.js) and with the same functions as the pages, so they never drift
// from the code; tests/calculos.test.mjs checks them. Nothing here reads the user's own data: the page is the same for
// everyone. The sources' limits were checked on each source's own pages on VERIFICADO. The addresses are only in
// bibliografia.js: links the visitor may click, never asked for by the page.
import { calc, fmt, pct, sg, dt, mLab, addY, excl, IRS, planExec, r2 } from './engine.js';
import { SERIES_DIA, HICP_DIA } from './historico.js';
import { makeInst } from './inst.js';
import { RESIDENCIAS, taxaTxt } from './residencia.js';
import { demoModel } from './demo.js';
import { riscoVM, CRASH0 } from './risco.js';
import { baseScenario } from './resumo.js';
import { evoVM, costAt } from './evolucao.js';
import { contaLiq } from './settings.js';
import { NIVEIS, PRAZOS, OBJETIVOS, QUEDAS, sugere, mensalDe } from './sugestao.js';
import { WEIGHTS, CAT_LAB, norm, analyse } from './recomendacoes.js';
import { JUMP, HIST_MONTHS, MAX_HIST } from './refresh.js';
import { TOPO, limiteDe, ganhoMax, compara } from './englobamento.js';
import { ESCALOES, ORIGEM, ULTIMO, porPublicar } from './factos.js';
import { vendaVM } from './venda.js';
import { custosDe } from './posicoes.js';
import { pontualVM, PEQUENA } from './pontual.js';
import { cenariosVM, piorQueda, acoesDaQueda, CENARIOS, MAIS, FASEAR, EUA_MUNDO, GARANTIA, SEGUNDA, QUASE } from './cenarios.js';
import { linhasIrs } from './vendasirs.js';
import { projVM, deHoje, postoHoje, INFL, CRASH_Y8 } from './projecao.js';
import { metaVM, UI as GUI } from './meta.js';
import { MARGEM, MARGEM_SEM } from './indice.js';
import { ANOS_ICS } from './calendario.js';
import { BIBLIOGRAFIA, citadas, BIB_EMPRESAS } from './bibliografia.js';
import { semVM, fichas, comum, UNIVERSOS, SMALL_IMI, ORDEM, MAX_ANOS, PARECIDO, IGUAL } from './semelhancas.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const eur = (v, d = 2) => fmt(v, d) + ' €';
const un = (v) => fmt(v, 6).replace(/,?0+$/, ''); // units without trailing zeros

// The day the sources' limits below were read on their own pages.
export const VERIFICADO = '2026-12-21';

// The words the page uses most, in one line each.
export const PALAVRAS = [
  ['Lote', 'Cada compra, com a sua data, as unidades e o custo. Os impostos contam-se lote a lote.'],
  ['Custo', 'O que pagaste por um lote, com a comissão e o imposto da compra.'],
  ['Valor', 'Unidades vezes o preço em uso: o que o fundo vale hoje.'],
  ['Mais-valia', 'Valor menos custo. Latente enquanto não vendes; realizada quando vendes. Se for negativa, é uma menos-valia.'],
  ['Depósitos líquidos', 'O dinheiro que puseste na conta menos o que tiraste.'],
  ['Classe', 'Ações, defensivo (fundos monetários e de obrigações) ou liquidez (o dinheiro na conta).'],
  ['Alvo e banda', 'O peso que queres para cada classe e o intervalo aceitável à volta dele.'],
  ['TER', 'O custo anual de um fundo, em percentagem. Já vem descontado no preço.'],
  ['Retorno por ano', 'A taxa que, repetida todos os anos, dá o crescimento total (juro composto).'],
  ['TIR', 'Taxa interna de rentabilidade: o retorno por ano que conta a data em que cada euro entrou ou saiu.'],
  ['Volatilidade', 'Quanto o valor costuma subir e descer à volta da média num ano. Mais volatilidade, mais sustos.'],
  ['Queda máxima', 'A maior descida desde um pico até ao ponto mais baixo que se lhe seguiu.'],
  ['Cenário', 'Um retorno anual que escolhes para projetar o futuro. Não é uma previsão.'],
  ['ISIN', 'O código de 12 caracteres que identifica cada fundo, igual em todas as bolsas.'],
];

// The sources: who they are, what they give, why they can be trusted, their limits and how Folio asks them.
// id: the key the sections use in `fontes`.
export const FONTES = [
  {
    id: 'tr', nome: 'Trade Republic (o teu extrato)',
    da: 'Todos os teus movimentos: compras, vendas, depósitos, levantamentos, juros e dividendos.',
    quem: 'A Trade Republic Bank GmbH é um banco alemão, com licença bancária completa, supervisionado pela BaFin e pelo Deutsche Bundesbank. A 16/07/2026 anunciou a sucursal em Portugal, com IBAN português. Diz que reparte o dinheiro da conta por bancos parceiros e que uma parte pode ficar em fundos de liquidez. A garantia alemã de depósitos cobre até 100.000 € por pessoa e por banco; os fundos de liquidez não são depósitos e não a têm. Os ETF que compras são teus e também não entram nessa garantia.',
    fiavel: 'O extrato de transações é o que o próprio banco registou na tua conta. Para a declaração do IRS vale o Relatório Fiscal, não este ficheiro. O Folio confirma ainda, linha a linha, que unidades vezes preço dá o valor da linha.',
    limites: [
      'Não há forma automática de obter os movimentos: só entram quando exportas o CSV na app e o importas em Dados.',
      'O formato pode mudar sem aviso. Se faltar uma coluna que as contas usam, o ficheiro é recusado em vez de ser lido mal.',
      'A Trade Republic não publica o formato: os tipos de linha que o Folio ainda não conhece são lidos pelo nome e pelo sinal, e só entram depois de os confirmares.',
      'A cripto fica fora das posições; o dinheiro das compras e vendas de cripto conta no saldo da conta. Linhas noutras moedas que não o euro ficam de fora, com aviso.',
      'As linhas da mudança para a sucursal portuguesa (MIGRATION), os desdobramentos, as trocas de títulos e as transferências para outro banco não mexem nas posições, com aviso.',
      'O valor que algumas compras trazem na coluna do imposto tem natureza por confirmar: o Folio soma-o ao custo. Pode ser o Imposto do Selo de 4% sobre a comissão, que o preçário prevê (0,04 € numa ordem de 1 €).',
    ],
    limite: 'Sem limite: exportas o ficheiro quando quiseres.', uso: 'Quando importas o CSV.',
  },
  {
    id: 'eodhd', nome: 'EODHD',
    da: 'Os preços de hoje dos teus ETF e os fechos mensais da Evolução.',
    quem: 'Empresa francesa de dados de bolsa (Unicorn Data Services, Lyon), a funcionar desde 2017.',
    fiavel: 'Diz ter contratos diretos com várias bolsas; os dados europeus vêm da Cboe Europe. É um revendedor de dados, não a bolsa: pode haver erros, por isso o Folio recusa uma cotação que salte mais de ' + fmt(JUMP * 100) + '% face a um preço dos últimos 30 dias.',
    limites: [
      'Plano gratuito: 20 pedidos por dia (o contador volta a zero à meia-noite de Greenwich) e 20 por minuto, mais 500 pedidos de boas-vindas, uma só vez.',
      'Cada cotação custa um pedido por ETF; cada pesquisa de um ISIN e cada série de fechos também custam um.',
      'Cotações com 15 a 20 minutos de atraso. Histórico diário só do último ano.',
      'A própria EODHD diz que parte dos preços atrasados vem de criadores de mercado, não da bolsa.',
      'Os termos são de uso pessoal e não comercial e proíbem partilhar os dados com outras pessoas: por isso o servidor só os dá às entradas autorizadas nele.',
      'A Trade Republic executa as ordens ao melhor preço entre várias bolsas: o preço na app pode diferir alguns cêntimos do que o Folio mostra, que é em regra o do Xetra.',
    ],
    limite: '20 pedidos por dia e 20 por minuto; 1 ano de histórico.',
    uso: 'Por ETF e em cada centro de dados da Cloudflare: em regra, até 2 cotações por dia (uma durante a sessão, outra depois do fecho), quantas vezes e quantas pessoas atualizarem, e 1 pesquisa do ISIN a cada 30 dias. Os fechos, uma vez por mês em cada navegador.',
  },
  {
    id: 'bce', nome: 'Banco Central Europeu (BCE)',
    da: 'A taxa de depósito do BCE, que a tua conta pode seguir.',
    quem: 'O banco central da zona euro, em Frankfurt. É ele que decide esta taxa.',
    fiavel: 'É a fonte original: o Folio lê a taxa no portal de dados do próprio BCE.',
    limites: [
      'Não pede chave e não publica um limite de pedidos. Às vezes não responde: a atualização diz-o e a taxa que já tens fica.',
      'É a taxa do BCE, não necessariamente a que a Trade Republic te paga: confirma-a na app.',
    ],
    limite: 'Sem chave e sem limite publicado.', uso: 'Em regra, uma vez a cada 6 horas em cada centro de dados da Cloudflare.',
  },
  {
    id: 'alpha', nome: 'Alpha Vantage',
    da: 'Os fechos semanais de cada ETF da base de Recomendações, com que o Folio calcula retornos, volatilidade e quedas.',
    quem: 'Empresa americana de dados financeiros (Alpha Vantage Inc.), fornecedora licenciada pela Nasdaq para cotações dos EUA.',
    fiavel: 'Dá séries longas de fechos numa chave gratuita. É um revendedor de dados, não a bolsa: pode haver erros. O Folio pede-lhe só os preços de fecho, ajustados aos dividendos, e faz as contas ele próprio, sempre da mesma maneira.',
    limites: [
      'Chave gratuita: 25 pedidos por dia.',
      'Uso pessoal e não comercial: deixar outras pessoas aceder aos dados conta como uso comercial, por isso o servidor só dá estes números às entradas autorizadas nele.',
      'Os dados vêm "tal como estão", sem garantia de exatidão.',
      'Fechos semanais: uma queda que recupera dentro da mesma semana não aparece.',
      'Há ETF que ela não conhece pelo símbolo do Xetra: esses ficam sem números ou são medidos por outra classe do mesmo fundo, e o Folio di-lo.',
    ],
    limite: '25 pedidos por dia.', uso: 'Uma vez por hora, um ETF de cada vez, só depois do fim de cada mês (no máximo 24 por dia).',
  },
  {
    id: 'curvo', nome: 'Curvo Backtest',
    da: 'Os retornos mensais, em euros, de seis séries (S&P 500, FTSE All-World, MSCI World, STOXX Europe 600, monetário e obrigações do Estado da zona euro), desde 1999, para o Histórico, para os perfis-modelo e para a comparação da Evolução com um só ETF.',
    quem: 'Uma ferramenta gratuita da Curvo (Amsterdão, Países Baixos), feita para quem investe na Europa. A Curvo é uma marca da NNEK, empresa de investimento autorizada pela AFM, o regulador dos mercados nos Países Baixos.',
    fiavel: 'Junta séries de índices públicos (S&P 500, MSCI, FTSE, STOXX), em euros, com os dividendos reinvestidos e o custo (TER) de cada fundo descontado. Não conta impostos nem custos de ordens: é uma aproximação do que um investidor na Europa recebe.',
    limites: [
      'Dados mensais: o valor de cada mês é o do último dia.',
      'Antes de um fundo existir, usa o índice como se o fundo o seguisse na perfeição.',
      'Não diz de que fornecedor vem cada índice e não publica limites de pedidos.',
    ],
    limite: 'Gratuito, sem limite publicado.', uso: 'Uma vez por hora, só depois do fim de cada mês, até ter todas as séries; se falhar, tenta no dia seguinte. Se a partir do dia ' + SERIES_DIA + ' ainda faltar o mês anterior, a página avisa que o Histórico está atrasado.',
  },
  {
    id: 'eurostat', nome: 'Eurostat',
    da: 'A inflação de Portugal (o índice de preços HICP), para os retornos depois da inflação.',
    quem: 'O gabinete de estatística da União Europeia.',
    fiavel: 'É estatística oficial. O HICP é o índice de preços que o BCE usa para medir a inflação.',
    limites: [
      'Gratuito e sem chave; não publica um limite de pedidos.',
      'O mês chega cerca de duas semanas depois de acabar: até lá, o Histórico para no mês anterior.',
    ],
    limite: 'Gratuito, sem chave e sem limite publicado.', uso: 'Uma vez por dia depois do fim de cada mês, até o mês aparecer. Se a partir do dia ' + HICP_DIA + ' faltar a inflação de há dois meses, a página avisa.',
  },
  {
    id: 'xetra', nome: 'Deutsche Börse (lista de ETF do Xetra)',
    da: 'O custo (TER), a política de dividendos, a réplica e o símbolo de cada ETF da base de Recomendações.',
    quem: 'A empresa que gere a bolsa de Frankfurt e o Xetra, a bolsa eletrónica onde se negoceiam os ETF desta lista.',
    fiavel: 'É a lista oficial dos ETF que a própria bolsa negoceia.',
    limites: [
      'Ficheiro descarregado à mão: só muda quando o dono da página publica a base de novo.',
      'Um TER que o emitente baixe depois fica atrasado até essa nova publicação.',
    ],
    limite: 'Ficheiro gratuito, descarregado à mão.', uso: 'Quando o dono da página publica a base.',
  },
  {
    id: 'emitentes', nome: 'Emitentes dos ETF',
    da: 'A dimensão do fundo, a data de lançamento, o número de posições, as 10 maiores e o peso dos EUA. Por agora, estes números chegam ao Folio copiados do justETF.',
    quem: 'As gestoras que criam os fundos: iShares, Vanguard, Xtrackers, Amundi, SPDR, Invesco, UBS e HSBC, entre outras.',
    fiavel: 'São quem gere os fundos: os números que o justETF mostra são os que elas publicam. Antes de comprar, confirma na ficha da gestora e no documento de informação (KID).',
    limites: [
      'As fichas são escritas à mão. As da base atual vêm da recolha no justETF de 26/11/2026; a origem e a data de cada uma estão na dica do ETF, nas Recomendações.',
      'A dimensão e os pesos mudam todos os dias; o Folio guarda a data de cada ficha e mostra-a.',
    ],
    limite: 'Gratuito, escrito à mão.', uso: 'Quando o dono da página publica a base.',
  },
  {
    id: 'justetf', nome: 'justETF',
    da: 'O peso dos EUA e o TER dos ETF que o Folio conhece de raiz (Posições, Resumo, Risco, Semelhanças), e as fichas da base de Recomendações.',
    quem: 'Portal alemão de comparação de ETF.',
    fiavel: 'Mostra, para cada ETF, os dados que os emitentes publicam.',
    limites: [
      'Os números foram copiados à mão a 26/11/2026 (países a 30/09/2026) e só mudam quando o código muda.',
      'Os pesos dos EUA do justETF ficam um pouco abaixo dos das fichas dos índices de 30/11/2026: 70,8% e 72,8% no MSCI World, 60,3% e 62,7% no FTSE All-World. A exposição aos EUA pode por isso estar cerca de 2 pontos abaixo da real.',
      'Os termos do justETF proíbem pedidos automáticos: o Folio nunca o consulta.',
      'Num fundo que não está nessa lista, o Folio assume 60% nos EUA até o corrigires em Dados.',
      'O TER do VWCE é o do aviso da Vanguard de 21/07/2026: 0,14% desde 28/07/2026.',
    ],
    limite: 'Pedidos automáticos proibidos.', uso: 'Nunca.',
  },
  {
    id: 'indices', nome: 'Fichas dos índices (MSCI e FTSE Russell)',
    da: 'A repartição aproximada de cada tipo de índice por regiões (Europa, outros países desenvolvidos, emergentes), para as Semelhanças.',
    quem: 'As empresas que definem os índices que os ETF seguem: a MSCI (World, ACWI, Emerging Markets) e a FTSE Russell (All-World, Developed).',
    fiavel: 'São quem calcula os índices: as fichas mensais de cada um dizem o peso de cada país.',
    limites: [
      'Os pesos foram arredondados e escritos à mão em dezembro de 2026 e só mudam quando o código muda.',
      'A ficha do MSCI World de 30/11/2026 dá 72,8% nos EUA, 5,7% no Japão, 3,5% no Reino Unido, 3,4% no Canadá, 2,4% na Suíça e 12,2% nos restantes países, o que é compatível com a repartição usada fora dos EUA: 57% na Europa e 43% noutros países desenvolvidos.',
      'Pela ficha do FTSE All-World de 30/11/2026, o que fica fora dos EUA reparte-se por cerca de 37% na Europa, 37% noutros países desenvolvidos e 26% nos emergentes. O Folio usa 39%, 30% e 31%. A maior parte da diferença é a Coreia do Sul, que a FTSE conta como país desenvolvido e a MSCI como emergente.',
      'Servem só para estimar o que dois ETF têm em comum: a composição exata de um fundo está na ficha do emitente.',
    ],
    limite: 'Escrito à mão.', uso: 'Nunca.',
  },
  {
    id: 'cloudflare', nome: 'Cloudflare (o servidor da página)',
    da: 'Não dá dados: é onde corre o servidor que guarda as chaves das fontes, lhes faz os pedidos e guarda as respostas.',
    quem: 'Empresa americana de serviços de Internet (Cloudflare, Inc.), com centros de dados em vários países. O Folio usa o plano gratuito.',
    fiavel: 'O servidor só fala com as fontes desta lista, só responde às entradas autorizadas nele, só recebe os ISIN, os símbolos de bolsa, o mês do fecho em falta e a chave da entrada (nunca quantidades nem valores) e não guarda nada disso junto à tua entrada.',
    limites: [
      'Plano gratuito: 100.000 pedidos por dia, 10 milissegundos de processamento por pedido e 5 tarefas agendadas por conta.',
      'Armazenamento (KV): 100.000 leituras e 1.000 escritas por dia, 1 GB.',
      'Se um limite se esgotar, a atualização falha até à meia-noite UTC; os teus números continuam no navegador.',
    ],
    limite: '100.000 pedidos por dia; 1.000 escritas por dia.', uso: 'Em cada atualização, em cada entrada com login e uma vez por hora.',
  },
  {
    id: 'lei', nome: 'Lei portuguesa (IRS)',
    da: 'As regras dos impostos: as taxas do continente, dos Açores e da Madeira, a exclusão pela antiguidade, o englobamento, os escalões e o anexo de cada venda.',
    quem: 'O Código do IRS e o Orçamento do Estado de cada ano. Cada artigo, impresso e instrução que o Folio usa está na bibliografia, com a ligação para o texto oficial.',
    fiavel: 'É a lei, lida no Portal das Finanças. O Folio aplica-a a números que vês e podes conferir.',
    limites: [
      'As regras e os escalões mudam com cada Orçamento' + (porPublicar(ULTIMO) ? ': o de ' + ULTIMO + ' foi aprovado a ' + dt(ORIGEM[ULTIMO].votado) + ' e, a ' + dt(ORIGEM[ULTIMO].visto) + ', ainda não estava publicado.' : '. Os mais recentes que o Folio conhece são os de ' + ULTIMO + ' (' + ORIGEM[ULTIMO].lei + ').'),
      'Os Açores e a Madeira têm taxas próprias, em diplomas regionais, que podem mudar em datas diferentes das do continente. Quem reside noutro país segue outras regras, que o Folio não conhece.',
      'O Folio estima; não substitui a declaração nem o Relatório Fiscal da Trade Republic, que prevalece.',
    ],
    limite: 'Pública.', uso: 'Está no código da página.',
  },
];

// ---------- the examples, from the demo ----------

// The "Recomendações" example: one fictional ETF with round numbers against a fictional reference, scored by the page's
// own method (analyse) with the demo's filters.
function recoExemplo(F, today) {
  const y = (n) => addY(today, -n);
  const root = {
    data: today, etfs: [
      { isin: 'XX0000000010', ticker: 'REF', nome: 'Referência', categoria: 'ref', ter: 0.07, dimensao_meur: 100000, lancamento: y(15), domicilio: 'IE', politica: 'acumulacao', eua: 100, ret_5a: 80, vol_5a: 16, mdd_5a: -25 },
      { isin: 'XX0000000028', ticker: 'EXEMPLO', nome: 'ETF de exemplo', categoria: 'nucleo', ter: 0.12, dimensao_meur: 5000, lancamento: y(10), domicilio: 'IE', politica: 'acumulacao', eua: 60, ret_5a: 61.051, vol_5a: 15, mdd_5a: -25 },
    ],
  };
  const r = norm(root, null);
  const an = analyse(r.ds, F, false, {}, null, today);
  return an.items.find((i) => i.tk === 'EXEMPLO');
}

export function calcVM(now = new Date()) {
  const { model: M, settings: S, fechos } = demoModel(now);
  const inst = makeInst({});
  const C = calc(M, inst);
  const T = C.T, f = fmt, today = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  const pf = S.perfil, pl = S.plano, ce = S.cenario;

  // O extrato.
  const nB = M.tx.filter((t) => t.t === 'B').length, nDep = M.mov.filter((m) => m.t === 'DEP').length, nLev = M.mov.filter((m) => m.t === 'LEV').length, nJur = M.mov.filter((m) => m.t === 'JUR').length;
  const b1 = C.tx.find((t) => t.t === 'B');
  const extrato = [
    ['Primeira compra', un(b1.un) + ' unidades de ' + inst(b1.isin).tk + ' a ' + dt(b1.d)],
    ['Custo desse lote', eur(b1.amt) + ', já com ' + eur(b1.fee) + ' de comissão'],
    ['Movimentos da demonstração', nB + ' compras, ' + nDep + ' depósitos, ' + nLev + ' levantamento' + (nLev === 1 ? '' : 's') + ' e ' + nJur + ' créditos de juros'],
  ];

  // Resumo.
  const wA = C.AC / T * 100, ret = T - C.depLiq;
  const resumo = [
    ['Ações', eur(C.AC)], ['Defensivo', eur(C.DV)], ['Dinheiro na conta', eur(C.CASH)],
    ['Património total', eur(C.AC) + ' + ' + eur(C.DV) + ' + ' + eur(C.CASH) + ' = ' + eur(T)],
    ['Depósitos líquidos', eur(C.dep) + ' − ' + eur(C.lev) + ' = ' + eur(C.depLiq)],
    ['Retorno total', eur(T) + ' − ' + eur(C.depLiq) + ' = ' + sg(ret) + ' € (' + (ret >= 0 ? '+' : '') + pct(ret / C.depLiq * 100) + ')'],
    ['Retorno por ano (TIR)', (C.tir >= 0 ? '+' : '') + pct(C.tir * 100) + ': a crescer a esta taxa desde o seu dia, os depósitos e os levantamentos dão ' + eur(T)],
    ['Peso das ações', eur(C.AC) + ' ÷ ' + eur(T) + ' = ' + pct(wA) + ' (banda de ' + pf.acoes.min + ' a ' + pf.acoes.max + '%: ' + (wA > pf.acoes.max ? 'acima' : wA < pf.acoes.min ? 'abaixo' : 'dentro') + ')'],
    ['Exposição aos EUA', eur(C.usac) + ', ' + pct(C.usac / T * 100) + ' do património'],
  ];

  // Posições: the first equity position.
  const p = C.pos[0], g = p.valor - p.custo;
  const KC = custosDe(C, M, inst);
  const posicoes = [
    ['Lotes de ' + p.tk, p.lots.length + ' compras: ' + p.lots.map((l) => un(l.un)).join(' + ') + ' = ' + un(p.un) + ' unidades'],
    ['Custo', p.lots.map((l) => eur(l.custo)).join(' + ') + ' = ' + eur(p.custo)],
    ['Preço médio de compra', eur(p.custo) + ' ÷ ' + un(p.un) + ' = ' + eur(p.custo / p.un)],
    ['Valor', un(p.un) + ' × ' + eur(p.preco) + ' = ' + eur(p.valor)],
    ['Ganho', sg(g) + ' € (' + (g >= 0 ? '+' : '') + pct(g / p.custo * 100) + ' sobre o custo)'],
    ['Peso no património', eur(p.valor) + ' ÷ ' + eur(T) + ' = ' + pct(p.valor / T * 100)],
    ['Custo por ano', eur(p.valor) + ' × ' + p.ter + ' = ' + eur(KC.por[p.isin])],
    ['TER média da carteira', eur(KC.ano) + ' por ano ÷ ' + eur(C.AC + C.DV) + ' em ETF = ' + f(KC.ter, 2) + '%'],
  ];

  // Semelhanças: the two pairs of the demo with the most in common, and the ETF closest to the plan's sold into it.
  const SV = semVM(C, M, S, inst, null, null, { dest: null, anos: 10 }), SF = fichas(C, M, inst, null), sBy = Object.fromEntries(SF.map((x) => [x.tk, x]));
  const p1 = (v) => pct(v, 1), parEx = (q) => { const a = sBy[q.a], b = sBy[q.b], c = comum(a.v, b.v); return [a.tk + ' e ' + b.tk, Object.entries({ us: 'EUA', eu: 'Europa', od: 'outros desenvolvidos', em: 'emergentes' }).filter(([k]) => c.por[k] >= 0.05).map(([k, nome]) => nome + ': o menor de ' + p1(a.v[k]) + ' e ' + p1(b.v[k])).join('; ') + ' = ' + p1(c.o) + ' em comum']; };
  const sl = SV.linhas.slice().sort((x, y) => y.o - x.o)[0], sm = sl.m, sd = sBy[SV.dest.tk];
  const semelhancas = [
    ...SV.pares.slice(0, 2).map(parEx),
    ['Vender o ' + sl.tk + ' hoje', 'vale ' + eur(sm.V) + ', custou ' + eur(sm.custo) + ': mais-valia de ' + sg(sm.ganho) + ' €, ' + eur(sm.tr0) + ' depois das isenções'],
    ['IRS dessa venda', eur(sm.tr0) + ' × 28% = ' + eur(sm.irs0)],
    ['TER poupado por ano no ' + sd.tk, eur(sm.V) + ' × (' + f(sl.x.ter, 2) + '% − ' + f(sd.ter, 2) + '%) = ' + eur(sm.poupTer)],
    ['Manter, ao fim de 10 anos', eur(sm.fica) + ' depois de IRS (ações a ' + f(ce.acoes, 1).replace(/,0$/, '') + '% ao ano)'],
    ['Juntar, ao fim de 10 anos', eur(sm.junta) + ' depois de IRS: ' + sg(sm.delta) + ' € face a manter'],
    ['Compensa?', sm.be === null ? 'não nos próximos ' + MAX_ANOS + ' anos' : 'a partir do ano ' + sm.be],
  ];
  const tipos = Object.values(UNIVERSOS).filter((u) => Object.keys(u.resto).length).map((u) => ({ nome: u.nome, v: ['eu', 'od', 'em'].map((k) => (u.resto[k] ? u.resto[k] + '%' : '')) }));

  // Evolução: the newest whole month at market value (the rows run from the newest), the newest one left at cost for
  // want of a close, and today.
  const E = evoVM(M, C, inst, fechos), mk = E.rows.find((r) => r.base === 'mercado');
  const mc = mk ? E.rows.slice(E.rows.indexOf(mk)).find((r) => r.base === 'custo') : null;
  const evolucao = [];
  if (mk) {
    const custo = costAt(C.tx, mk.end);
    evolucao.push(['Fim de ' + mLab(mk.ym + '-01') + ', títulos ao custo', eur(custo)], ['Fim de ' + mLab(mk.ym + '-01') + ', títulos a valor de mercado', eur(mk.tit) + ' (unidades nesse dia × fecho do mês)'],
      ['Total nesse dia', eur(mk.tit) + ' + ' + eur(mk.din) + ' na conta = ' + eur(mk.tot)], ['Face aos depósitos', eur(mk.tot) + ' − ' + eur(mk.dep) + ' = ' + sg(mk.g) + ' €']);
  }
  const mg = E.rows.find((r) => r.mes && r.base === 'mercado');
  if (mg) evolucao.push(['Ganho de ' + mLab(mg.ym + '-01'), sg(mg.mes.total) + ' € no total, menos ' + sg(mg.mes.put) + ' € de depósitos = ' + sg(mg.mes.gain) + ' €, dos quais ' + sg(mg.mes.jur) + ' € de juros e ' + sg(mg.mes.mkt) + ' € do mercado']);
  if (mc) evolucao.push(['Fim de ' + mLab(mc.ym + '-01'), 'sem os fechos (mais de 12 meses atrás): títulos ao custo, ' + eur(mc.tit)]);
  const hj = E.hojeRow;
  evolucao.push(['Hoje', eur(hj.tit) + ' em títulos + ' + eur(hj.din) + ' na conta = ' + eur(hj.tot) + ', ' + sg(hj.g) + ' € face aos depósitos']);
  // The comparison with one ETF, in round numbers: the demo has no index series.
  const ix = { compra: 1900, preco: 95, fecho: 100, mes: 200, hoje: 230 }, nv = ix.mes * ix.preco / ix.fecho;
  evolucao.push(['Face a um só ETF, com números redondos: o índice no dia da compra', 'pagaste ' + eur(ix.preco) + ' por um ETF que fechou o mês a ' + eur(ix.fecho) + ', com o índice em ' + ix.mes + ': nesse dia estava em ' + ix.mes + ' × ' + ix.preco + ' ÷ ' + ix.fecho + ' = ' + nv],
    ['A mesma compra no índice', eur(ix.compra) + ' × ' + ix.hoje + ' ÷ ' + nv + ' = ' + eur(ix.compra * ix.hoje / nv)]);

  // Risco: the slider's start, in whole euros as the page shows them.
  const crash = CRASH0, R = riscoVM(C, S, crash), lossE = C.AC * crash / 100;
  const risco = [
    ['Queda nas ações', '−' + crash + '%'],
    ['Perda', eur(C.AC, 0) + ' × ' + crash + '% = ' + eur(lossE, 0)],
    ['Em % do património', eur(lossE, 0) + ' ÷ ' + eur(T, 0) + ' = ' + pct(lossE / T * 100)],
    ['Património depois da queda', eur(T - lossE, 0)],
    ['Face ao perfil (' + S.risco.min + ' a ' + S.risco.max + '%)', R.tag],
    ['Defensivo e liquidez', eur(C.DV, 0) + ' + ' + eur(C.CASH, 0) + ' = ' + eur(C.DV + C.CASH, 0) + (R.coverOk ? ': chegam sem vender ações' : ': não chegam')],
  ];

  // Histórico: round numbers (the demo has no historical series).
  const cresc = 2.5, anos = 10, cagr = Math.pow(cresc, 1 / anos) - 1, inf = 0.02, real = (1 + cagr) / (1 + inf) - 1;
  const historico = [
    ['10.000 € que passam a 25.000 € em 10 anos', 'crescem ' + pct((cresc - 1) * 100, 0) + ' no total'],
    ['Retorno por ano', '(25.000 ÷ 10.000) elevado a 1/10, menos 1 = ' + pct(cagr * 100)],
    ['Com 2% de inflação por ano', '(1 + ' + pct(cagr * 100) + ') ÷ (1 + 2%) − 1 = ' + pct(real * 100) + ' por ano'],
    ['Uma queda de 100 para 60', 'é uma queda de 40%; para voltar a 100 é preciso subir ' + pct(100 / 60 * 100 - 100, 0)],
  ];

  // Perfil: the demo's objective and horizon, with a drop accepted of up to 20%.
  const ob = OBJETIVOS.find((x) => x[0] === S.sobre.objetivo), pr = PRAZOS.find((x) => x[0] === S.sobre.prazo);
  const qi = QUEDAS.findIndex(([max]) => max === 20), sug = sugere(S.sobre, qi), mensal = mensalDe(C.tx, today);
  const perfil = [
    ['Objetivo e prazo', ob[1] + ', ' + pr[2] + ': o prazo permite até ' + NIVEIS[Math.max(0, pr[3] - (ob[3] ? 1 : 0))].nome],
    ['Queda que aguentas', 'até ' + QUEDAS[qi][0] + '%: aponta para ' + NIVEIS[qi].nome],
    ['Perfil sugerido', NIVEIS[sug.n].nome + ' (' + NIVEIS[sug.n].a[0] + '% em ações). ' + sug.porque],
    ['Reforço mensal lido no CSV', mensal ? eur(mensal, 0) + ' (compras de valor parecido em pelo menos 3 dos últimos 6 meses)' : 'nenhuma compra se repete'],
  ];

  // Plano.
  const mb = baseScenario(C, S);
  let tm = -1;
  for (let i = 0; i < mb.length; i++) if (mb[i].D / mb[i].T >= pf.defensivo.alvo / 100) { tm = i; break; }
  const PX = planExec(C, M, pl, inst, pf), tkD = inst(pl.defIsin).tk, tkA = inst(pl.acoesIsin).tk;
  const rp = pontualVM(C, M, S, inst, { txt: '10000', valor: 10000, naConta: false });
  const plano = [
    ['Plano', eur(pl.mensal, 0) + ' por mês desde ' + dt(pl.inicio) + (pl.fase1 ? ', todos em ' + tkD + ' na fase 1' : '')],
    ['Defensivo hoje', eur(C.DV) + ' ÷ ' + eur(T) + ' = ' + pct(C.DV / T * 100) + ' (alvo de ' + pf.defensivo.alvo + '%)'],
    ['Fim da fase 1 (cenário base)', tm > 0 ? 'por volta de ' + mLab(C.ref, tm) + ', no mês ' + tm : tm === 0 ? 'já atingido' : 'depois de 10 anos'],
    ['Depois, por mês', f(pl.mensal * pf.acoes.alvo / 100) + ' € ' + tkA + ' (' + pf.acoes.alvo + '%), ' + f(pl.mensal * pf.defensivo.alvo / 100) + ' € ' + tkD + ' (' + pf.defensivo.alvo + '%), ' + f(pl.mensal * pf.liquidez.alvo / 100) + ' € na conta (' + pf.liquidez.alvo + '%)'],
    ['Execução', PX.txt],
    ['Reforço pontual de 10.000 €', rp.linhas.map((l) => l.nome.toLowerCase() + ' ' + eur(l.v, 0) + ' (' + pct(l.antes) + ' para ' + pct(l.depois) + ')').join(', ')],
  ];

  // Projeção.
  const mr = (r) => Math.pow(1 + r / 100, 1 / 12) - 1, inv10 = T + pl.mensal * 120;
  const projecao = [
    ['Ações a ' + f(ce.acoes, 1).replace(/,0$/, '') + '% por ano', 'por mês: (1 + ' + f(ce.acoes, 1).replace(/,0$/, '') + '%) elevado a 1/12, menos 1 = ' + pct(mr(ce.acoes) * 100, 3)],
    ['Conta a ' + f(S.conta.bruta, 1).replace(/,0$/, '') + '% bruto', f(S.conta.bruta, 1).replace(/,0$/, '') + '% × (1 − 28%) = ' + pct(contaLiq(S), 2) + ' líquido'],
    ['Daqui a 1 ano (base)', eur(mb[12].T, 0)],
    ['Daqui a 10 anos (base)', eur(mb[120].T, 0)],
    ['Partida mais reforços em 10 anos', eur(T, 0) + ' + ' + eur(pl.mensal, 0) + ' × 120 = ' + eur(inv10, 0)],
    ['Valorização em 10 anos', eur(mb[120].T, 0) + ' − ' + eur(inv10, 0) + ' = ' + sg(Math.round(mb[120].T - inv10)).replace(/,00$/, '') + ' €'],
    ['Daqui a 10 anos, em euros de hoje', eur(mb[120].T, 0) + ' ÷ ' + f(Math.pow(1 + INFL / 100, 10), 3) + ' = ' + eur(deHoje(mb[120].T, 10), 0)],
    ['Partida mais reforços, em euros de hoje', eur(postoHoje(T, pl.mensal, 10), 0) + ' (cada reforço na sua data)'],
    ['No prazo do perfil da demonstração', projVM(C, S, {}, null).frase],
    ['Objetivo de ' + eur(300000, 0) + ' de hoje em ' + (+C.ref.slice(0, 4) + 20), metaVM(C, { ...S, meta: { v: 300000, ano: +C.ref.slice(0, 4) + 20 } }, {}, GUI).frase],
  ];

  // Fiscalidade: the oldest open lot, and the whole portfolio.
  const L = C.openLots[0], lg = L.valor - L.custo, lx = excl(L.d, C.av), ld = Math.round((Date.parse(C.av) - Date.parse(L.d)) / 864e5);
  // The demo has no sale: a fictional one of the oldest lot and part of the next, on the day of its last movement.
  const l0 = C.openLots[0], l1 = C.openLots.find((l) => l.isin === l0.isin && l.n !== l0.n), uv = l0.un + l1.un / 4, MV = { ...M, tx: M.tx.concat({ d: M.ref, t: 'S', isin: l0.isin, un: uv, amt: r2(uv * C.posBy[l0.isin].preco), fee: ORDEM }) };
  const li = linhasIrs(calc(MV, inst), MV, S, inst);
  const vp = vendaVM(C, S, { txt: '5000', valor: 5000 }, today), v1 = vp.linhas.find((l) => !l.mista);
  const RE = 12000, GE = Math.max(1, r2(C.taxable)), xe = compara(RE, GE, 2026); // the option, on a fictional income
  const fiscalidade = [
    ['Lote ' + L.n + ' (' + C.posBy[L.isin].tk + ', comprado a ' + dt(L.d) + ')', 'custo ' + eur(L.custo) + ', vale ' + eur(L.valor) + ', mais-valia ' + sg(lg) + ' €'],
    ['Antiguidade a ' + dt(C.av), ld + ' dias: ' + (lx ? pct(lx * 100, 0) + ' da mais-valia fica isenta' : 'ainda nada fica isento (só depois de 2 anos e 1 dia)')],
    ['IRS se vendesse esse lote', sg(lg) + ' € × ' + (lx ? '(1 − ' + pct(lx * 100, 0) + ') × ' : '') + '28% = ' + eur(Math.max(0, IRS * lg * (1 - lx)))],
    ['Mais-valia latente de todos os títulos', sg(C.gain) + ' €'],
    ['Base tributável (com as isenções)', eur(C.taxable)],
    ['IRS latente', eur(C.taxable) + ' × 28% = ' + eur(C.irs)],
    ['A mesma base com englobamento, com ' + eur(RE, 0) + ' de rendimento coletável (escalões de 2026)', eur(xe.englobada) + ' em vez de ' + eur(xe.autonoma) + '; compensa até ' + eur(Math.floor(ganhoMax(RE, 2026)), 0) + ' de mais-valia tributável'],
    ['Venda parcial para ficar com 5.000 €, só com ' + v1.nome, '5.000,00 € + ' + eur(v1.irs) + ' de IRS + ' + eur(ORDEM) + ' da ordem = ' + eur(v1.g)],
    ['Linhas para o IRS de uma venda fictícia de ' + un(uv) + ' ' + li[0].tk + ' a ' + dt(M.ref) + ' (Anexo ' + li[0].anexo + ')', li.map((l, i) => (i + 1) + '.ª: realização ' + eur(l.rea) + ', comprado a ' + dt(l.dAq) + ' por ' + eur(l.aq) + ', despesas ' + eur(l.desp)).join('; ')],
  ];

  // Calendário: the newest open lot.
  const Ln = C.openLots[C.openLots.length - 1];
  const calendario = [
    ['Compra (lote ' + Ln.n + ', ' + C.posBy[Ln.isin].tk + ')', dt(Ln.d)],
    ['Passa 365 dias', dt(addY(Ln.d, 0, 365))],
    ['Passa 2 anos e 1 dia (10% isento)', dt(addY(Ln.d, 2, 1))],
    ['Faz 5 anos (20% isento)', dt(addY(Ln.d, 5))],
    ['Faz 8 anos (30% isento)', dt(addY(Ln.d, 8))],
  ];

  // Recomendações: the three scenarios and the two bolder ones for 50.000 € of new money, then the score of one ETF.
  const cv = cenariosVM(C, M, S, inst, null, { txt: '50000', valor: 50000, sat: true }, today), [cp, cm, ca] = cv.cols, [cb, cg] = cv.mais.cols, RK = S.risco;
  const p0 = (v) => f(v, Math.abs(v - Math.round(v)) < 0.05 ? 0 : 1) + '%', alvosTxt = (c) => p0(c.t[0]) + ' de ações, ' + p0(c.t[1]) + ' de defensivo, ' + p0(c.t[2]) + ' na conta';
  const compraTxt = (c) => [['base global', c.v.nuc], ['diversificar', c.v.div], ['mais risco', c.v.deg], ['satélite', c.v.sat], ['defensivo', c.v.def], ['conta', c.v.conta]].filter((x) => x[1] > 0).map((x) => x[0] + ' ' + eur(x[1], 0)).join(', ');
  const entre = (w) => { const P = [[0, 0], ...NIVEIS.map((n) => [n.a[0], n.queda])], i = Math.max(1, P.findIndex((q) => w <= q[0])); return 'entre ' + P[i - 1][0] + '% de ações (−' + P[i - 1][1] + '%) e ' + P[i][0] + '% (−' + P[i][1] + '%)'; };
  const cenarios = [
    ['Reforço', eur(50000, 0) + ' de dinheiro novo, numa carteira de ' + eur(T) + ' com ' + pct(C.AC / T * 100) + ' de ações, ' + pct(C.DV / T * 100) + ' de defensivo e ' + pct(C.CASH / T * 100) + ' na conta'],
    ['Ações que a queda aceite permite', 'aceitas até ' + RK.max + '%: ' + pct(acoesDaQueda(RK.max)) + ' de ações, lido ' + entre(acoesDaQueda(RK.max))],
    ['Prudente procura', alvosTxt(cp) + (cp.teto ? ' (o mínimo da banda: a meio caminho, ' + p0((pf.acoes.min + pf.acoes.alvo) / 2) + ', passava do que a queda aceite permite)' : ' (ações a meio caminho entre ' + pf.acoes.min + '% e ' + pf.acoes.alvo + '%)')],
    ['Produtos', cv.produtos.map((q) => q.tk + ' (' + q.papel.toLowerCase() + ', ' + q.isin + ')').join(', ')],
    ['Diversificar, da lista pública', (() => { const q = cv.produtos.find((x) => x.k === 'div'); return q ? q.tk + ': ' + q.foco + ', ' + q.carac.slice(0, 3).join(', ') + '; ' + q.filtros.t : 'nenhum fundo da lista cumpre os filtros'; })()],
    ['Prudente compra', compraTxt(cp)],
    ['Moderado procura', alvosTxt(cm) + ' (os alvos do perfil)'],
    ['Moderado compra', compraTxt(cm)],
    ['Dinâmico procura', alvosTxt(ca) + (ca.teto ? ' (o alvo: a meio caminho, ' + p0((pf.acoes.alvo + pf.acoes.max) / 2) + ', passava do que a queda aceite permite)' : ' (ações a meio caminho entre ' + pf.acoes.alvo + '% e ' + pf.acoes.max + '%)')],
    ['Dinâmico compra', compraTxt(ca)],
    cb && ['Arrojado procura', alvosTxt(cb) + ' (o máximo da banda de ações, ' + pf.acoes.max + '%, sem olhar à queda aceite)'],
    cb && ['Arrojado compra', compraTxt(cb)],
    cg && ['Agressivo compra', compraTxt(cg) + ' (o que procura é o mesmo do arrojado)'],
    ['Diversificar, no moderado', cm.v.div ? 'o menor de ' + Math.round(CENARIOS[1].div * 100) + '% × ' + eur(cm.G, 0) + ' = ' + eur(CENARIOS[1].div * cm.G, 0) + ' e do que levava os EUA das ações de ' + pct(C.usac / C.AC * 100) + ' a ' + pct(EUA_MUNDO) + ': ficam em ' + pct(cm.eua) : 'nada: ' + (cm.G ? 'as ações não têm mais EUA do que um índice mundial' : 'o moderado não compra ações')],
    ['Pior queda, no moderado', pct(cm.w[0]) + ' de ações depois, ' + entre(cm.w[0]) + ': −' + pct(cm.queda.pct) + ', ou ' + eur(cm.queda.eur, 0) + ' em ' + eur(cm.T1, 0)],
    ['Entrada, no prudente', !cp.Ge ? 'sem compras de ações' : cp.n > 1 ? eur(cp.Ge, 0) + ' de ações são mais de ' + FASEAR + '% de ' + eur(T + 50000, 0) + ': ' + cp.n + ' partes de ' + eur(cp.parte, 0) + ', uma por mês' : eur(cp.Ge, 0) + ' de ações: de uma vez'],
  ].filter(Boolean);
  // The recipe of the three scenarios and of the two bolder ones, a column each.
  const CINCO = CENARIOS.concat(MAIS), seCouber = (c) => (c.livre ? '' : ', se couber na queda que aceitas');
  const receita = [
    { fator: 'Ações procuradas', v: ['a meio entre o mínimo da banda e o alvo', 'o alvo do perfil', 'a meio entre o alvo e o máximo da banda', 'o máximo da banda', 'o máximo da banda'] },
    { fator: 'A queda que aceitas', v: ['baixa as ações, até ao mínimo da banda', 'não muda os pesos', 'trava as ações, a parte de mais risco e o satélite', 'não limita', 'não limita'] },
    { fator: 'Diversificar (até)', v: CINCO.map((c) => (c.div ? Math.round(c.div * 100) + '% das compras de ações' : 'nada')) },
    { fator: 'Diversificar com mais risco', v: CINCO.map((c) => (c.deg ? Math.round(c.deg * 100) + '% das compras de ações' + seCouber(c) : 'nada')) },
    { fator: 'Satélite de alto risco', v: CINCO.map((c) => (c.sat ? 'até ' + Math.round(c.sat * 100) + '% das compras de ações' + seCouber(c) : 'nada')) },
    { fator: 'Entrada das compras de ações', v: CINCO.map((c) => (c.fases > 1 ? 'até ' + c.fases + ' meses' : 'de uma vez')) },
  ];
  const it = recoExemplo(S.filtros, today), NM = { eficiencia: 'Retorno por risco', risco: 'Risco', custo: 'Custo', solidez: 'Dimensão', divers: 'Menos EUA' };
  const reco = [
    ['ETF de exemplo', 'TER 0,12%, dimensão 5.000 M€, 60% nos EUA, volatilidade 15%, queda máxima −25%, retorno 10% por ano (5 anos)'],
    ['Custo', '(' + f(S.filtros.terMax, 2) + ' − 0,12) ÷ ' + f(S.filtros.terMax, 2) + ' = ' + f(it.parts.custo, 2)],
    ['Dimensão', 'log10(5.000 ÷ ' + f(S.filtros.aumMin) + ') ÷ 2 = ' + f(it.parts.solidez, 2)],
    ['Menos EUA', '1 − 60% = ' + f(it.parts.divers, 2)],
    ['Risco', 'metade de (1 − (15 − 10) ÷ 10) + metade de (1 − (25 − 10) ÷ 20) = ' + f(it.parts.risco, 2)],
    ['Retorno por risco', '10 ÷ 15 = ' + f(it.parts.eficiencia, 2)],
    ['Nota em ' + CAT_LAB.nucleo, Object.keys(WEIGHTS.nucleo).map((k) => Math.round(WEIGHTS.nucleo[k] * 100) + '% × ' + f(it.parts[k], 2)).join(' + ') + ' = ' + it.score + ' em 100'],
  ];
  const pesos = Object.keys(NM).map((k) => ({ fator: NM[k], v: ['nucleo', 'diversificar', 'degrau'].map((c) => Math.round(WEIGHTS[c][k] * 100) + '%') }));

  // Atualizar: the jump filter.
  const atualizar = [
    ['Preço anterior (há menos de 30 dias)', '100,00 €'],
    ['Cotação nova de 135,00 €', 'afasta-se 35%, mais de ' + fmt(JUMP * 100) + '%: não é aplicada'],
    ['Cotação nova de 125,00 €', 'afasta-se 25%: é aplicada'],
  ];

  const secoes = [
    {
      id: 'extrato', titulo: 'O extrato da Trade Republic', pagina: 'dados', paginaLab: 'Abrir Dados',
      mostra: 'Como o ficheiro que exportas da app (o extrato de transações, em CSV) se transforma na tua carteira. Quase todos os números partem daqui.',
      como: [
        'Cada linha do ficheiro é um movimento: compra, venda, depósito, levantamento, juros, dividendos ou outro movimento da conta.',
        'O dinheiro que cada linha mexe na conta é o valor mais a comissão mais o imposto, tal como o ficheiro os traz (a comissão e o imposto vêm à parte, com sinal negativo).',
        'Numa compra, o custo é o valor pago mais a comissão e o imposto. Numa venda, recebes o valor bruto menos esses custos.',
        'O Folio confirma que unidades × preço dá o valor de cada compra e venda. Se não der, avisa ou recusa o ficheiro.',
        'Uma linha repetida (o mesmo número de transação) conta uma vez só.',
        'Um ficheiro que começa no início substitui tudo; um que começa mais tarde substitui só o período que cobre.',
        'Um ficheiro gravado de novo noutro programa também serve: ponto e vírgula ou tabulação, vírgula decimal, datas como 05/01/2026, UTF-16 ou Windows-1252. A vírgula ou o ponto decimal vêm dos números do próprio ficheiro. Uma data como 03/07/2026 lê-se como dia/mês, a não ser que o ficheiro mostre a ordem americana; sem nenhum dia acima de 12, o Folio avisa. O Folio diz o que leu de outra forma.',
        'A conclusão no topo de Dados pede um extrato novo quando o último movimento tem mais de 35 dias, e a atualização de um preço com mais de 7 dias ou anterior ao último movimento.',
        'Com várias contas no mesmo ficheiro (a de um filho, por exemplo), escolhes qual importar; a escolha fica para o ficheiro seguinte.',
        'Títulos que entram sem compra (saveback, ofertas, transferências de outro banco) contam como lotes, com o valor da linha como custo, depois de confirmares. Não contam como reforço do plano. Só mexem no saldo quando a linha traz um valor negativo e, num prémio, quando o crédito em dinheiro do mesmo valor está no ficheiro (até 35 dias de distância); senão, o valor conta como dinheiro posto. Um dividendo pago em títulos conta o valor como dividendo.',
        'Títulos que saem a troco de dinheiro, sem outros a entrar no mesmo dia (uma oferta pública, uma fusão paga em dinheiro), contam como venda. Uma linha com as unidades que já tens e dinheiro a entrar (uma devolução de capital) conta como outro movimento da conta.',
        'Um tipo que anula uma operação, ou um tipo novo com unidades e valor, conta como compra ou venda pelo sinal do valor, que é o que mexe na conta; se as unidades tiverem o sinal contrário, o Folio avisa.',
        'A base do imposto sobre fundos (PRE_DETERMINED_TAX_BASE) não é dinheiro: só o imposto e a comissão dessa linha mexem no saldo.',
        'Uma obrigação cotada em percentagem do nominal conta em unidades de 100 € de nominal, para o preço ser o da cotação; o custo é o valor da linha. Os juros que paga contam como rendimento do título, não como juros da conta. Um título que deixa de existir (um knock-out, um vencimento) conta como venda pelo valor que pagou.',
        'Um ficheiro de outra conta que não a da carteira, ou vários ficheiros juntos com o cabeçalho repetido, são ditos antes de aplicar.',
      ],
      exemplo: extrato,
      limites: ['A Trade Republic não dá os movimentos de forma automática: só entram quando importas um ficheiro novo.', 'A cripto fica fora das posições, mas o dinheiro que mexe conta no saldo. Movimentos noutras moedas ficam de fora.', 'A mudança para a sucursal portuguesa não mexe nas posições: os lotes mantêm a data de compra original.', 'Desdobramentos, trocas de títulos e transferências para outro banco não mexem nas posições: o Folio avisa, e uma venda depois deles só se aplica quando confirmas.', 'O custo de títulos que entram sem compra é o valor da linha; sem valor nem preço, é 0 €, e o ganho e o IRS dessas unidades ficam sobrestimados.', 'Numa fusão com troca de títulos e dinheiro, nem as unidades nem o dinheiro entram: o Folio avisa, e confirmas na app. Uma devolução de capital não baixa o custo dos títulos: as mais-valias ficam sobrestimadas.'],
      fontes: ['tr'],
    },
    {
      id: 'atualizar', titulo: 'Preços de hoje e taxa do BCE', pagina: 'dados', paginaLab: 'Abrir Dados',
      mostra: 'O que acontece quando carregas no botão de atualizar, ao lado do total, ou quando trazes o CSV no primeiro passo do perfil.',
      como: [
        'Ao trazeres o CSV no primeiro passo do perfil, o Folio atualiza sozinho, sem relatório, enquanto respondes aos outros passos. A visita guiada espera por isso no máximo 8 segundos, para abrir com o total de hoje.',
        'O navegador pede ao servidor da página os preços de hoje dos ETF que tens, os fechos mensais que faltam à Evolução e a taxa de depósito do BCE. Envia os ISIN, os símbolos de bolsa, o mês do fecho mais antigo em falta e a chave da entrada, nunca quantidades nem valores.',
        'O servidor procura cada ISIN no EODHD, em euros, primeiro no Xetra e depois noutras bolsas (Frankfurt, Amesterdão, Paris, Milão, e outras).',
        'Uma cotação fica guardada até às 17:55 de Frankfurt (o Xetra fecha às 17:30 e as cotações chegam com 15 a 20 minutos de atraso). Uma tirada depois disso fica até às 9:00 do dia útil seguinte. Assim cada ETF gasta, em regra, até dois pedidos por dia em cada centro de dados da Cloudflare, seja quem for que atualize.',
        'Uma cotação que se afaste mais de ' + fmt(JUMP * 100) + '% de um preço dos últimos 30 dias não é aplicada: é mais provável ser um erro do que o mercado. Podes escrever o preço à mão em Dados.',
        'Os fechos mensais pedem-se uma vez por mês por ETF, até ' + HIST_MONTHS + ' meses para trás e no máximo ' + MAX_HIST + ' ETF de cada vez. Ficam neste navegador.',
        'A taxa do BCE fica guardada 6 horas. Se escolheste que a conta segue o BCE, passa a ser a taxa bruta da conta.',
      ],
      exemplo: atualizar, exemploNota: 'A demonstração tem preços fictícios e o botão desligado: este exemplo usa números redondos.',
      limites: ['Só funciona numa entrada autorizada no servidor: nas outras, o botão diz que a entrada não recebe os dados, e os preços escrevem-se em Dados.', 'Cada atualização aceita até 20 títulos. Com mais, o servidor recusa o pedido e os preços escrevem-se em Dados.', 'Os feriados da bolsa não são conhecidos: num feriado repete-se a última cotação.', 'Os movimentos não se atualizam com este botão: vêm só do CSV.'],
      fontes: ['eodhd', 'bce', 'cloudflare'],
    },
    {
      id: 'resumo', titulo: 'Resumo', pagina: 'resumo',
      mostra: 'Quanto vale a carteira, quanto rendeu e se cada classe está dentro do teu perfil.',
      como: [
        'Património total = ações + defensivo + dinheiro na conta. Cada fundo vale as unidades que tens vezes o preço em uso.',
        'A classe de cada fundo vem de uma lista de ETF conhecidos. Um fundo novo é classificado pelo nome, e podes corrigi-lo em Dados.',
        'Depósitos líquidos = depósitos − levantamentos + outros movimentos da conta (um pagamento com cartão tira dinheiro, um reembolso põe).',
        'Retorno total = património total − depósitos líquidos. A percentagem é esse retorno a dividir pelos depósitos líquidos.',
        'Retorno por ano (TIR) = a taxa anual que, aplicada a cada depósito, levantamento e outro movimento da conta desde o seu dia, dá o património de hoje. Os juros e os dividendos contam como ganho. É a conta da função XIRR das folhas de cálculo. Só aparece um ano depois do primeiro movimento.',
        'Mais-valia latente das ações = o que as ações valem hoje − o que custaram.',
        'Peso de uma classe = valor da classe ÷ património total. O círculo mostra onde estás; a zona sombreada é a banda do teu perfil.',
        'A conclusão no topo compara o peso de cada classe com a banda do teu perfil e nomeia todas as que estão fora. Com as ações acima do máximo, o mês em que voltam à banda sai da mesma projeção do Plano: só com os reforços, sem vendas, no cenário base, até 10 anos.',
        'Exposição aos EUA = soma, em cada ETF de ações, do valor vezes o peso das empresas americanas nesse ETF.',
        'Avisa quando o último movimento tem mais de 35 dias (e mais de 90, desatualizado) ou quando um preço tem mais de 7 dias.',
      ],
      exemplo: resumo,
      limites: ['O retorno total não conta o tempo: 9% em dois anos não é 9% por ano. Para comparar com os cenários da Projeção, usa a TIR.', 'A TIR é antes de IRS e da inflação. Depende de quando puseste o dinheiro: se quase tudo entrou há pouco, um ganho pequeno dá uma taxa anual grande.', 'O peso dos EUA de cada ETF é uma fotografia e muda com o mercado.'],
      fontes: ['tr', 'eodhd', 'justetf'],
    },
    {
      id: 'posicoes', titulo: 'Posições', pagina: 'posicoes',
      mostra: 'Cada fundo que tens, quanto vale e quanto ganhou desde que o compraste.',
      como: [
        'Cada compra é um lote, com data, unidades e custo próprios.',
        'Numa venda saem primeiro as unidades compradas primeiro (FIFO: primeiro a entrar, primeiro a sair), a regra que a lei usa para os impostos.',
        'Custo da posição = soma do custo dos lotes que ainda tens. Preço médio = custo ÷ unidades.',
        'Valor = unidades × preço em uso. Ganho = valor − custo; em percentagem, a dividir pelo custo.',
        'Custo por ano = valor de cada ETF × a sua TER. A TER média pesa cada ETF pelo valor; a conta fica de fora. O fundo já desconta a TER no preço, por isso não se subtrai do ganho.',
        'O custo inclui a comissão de cada ordem e o valor que algumas compras trazem na coluna do imposto. O ganho total inclui o defensivo.',
        'Exposição aos EUA: o valor de cada ETF de ações vezes o peso dos EUA nele. Num ETF sem esse dado, conta 60%.',
        'IRS se vendesses hoje, na dica de cada fundo: a taxa da tua residência fiscal sobre o ganho, com a parte isenta de cada lote à data de avaliação (ver Fiscalidade).',
        'Comissões de ordens: a soma das que o extrato mostra, em compras e vendas, também de ETF que já vendeste. O imposto retido não conta como comissão.',
        'Preço em uso: o mais recente entre o da última atualização, o que escreveste em Dados e o da última compra no extrato (o preço da ordem, sem custos).',
      ],
      exemplo: posicoes,
      limites: ['O TER e o peso dos EUA vêm de uma lista fixa: um fundo fora dela mostra n/d até o corrigires em Dados, e não entra na TER média.', 'O custo por ano usa o valor e a TER de hoje: é uma estimativa. A diferença entre o preço de compra e o de venda na bolsa não vem no extrato e não conta.'],
      fontes: ['tr', 'eodhd', 'justetf'],
    },
    {
      id: 'semelhancas', titulo: 'Semelhanças', pagina: 'semelhancas',
      mostra: 'Se deves juntar os fundos de ações que se repetem, e quando: o que têm em comum, o IRS de os juntar, o TER que poupas e o valor ao fim do horizonte.',
      como: [
        'Cada ETF de ações tem um tipo de índice (EUA, mundo desenvolvido, mundo com emergentes, Europa, e outros), lido do foco que a lista de ETF lhe dá, e é repartido por regiões. Um foco que não seja um destes índices gerais (um setor, um só país) fica por classificar. O peso dos EUA é o da lista de ETF; o que fica fora dos EUA divide-se pela repartição aproximada desse tipo de índice (tabela abaixo). Num índice que também tem small caps, ' + SMALL_IMI + '% de cada região conta como small caps.',
        'Em comum entre dois ETF = a soma, região a região, do menor dos dois pesos. A partir de ' + PARECIDO + '% são muito parecidos; a partir de ' + IGUAL + '%, quase o mesmo fundo.',
        '"Iguais a um só": as regiões de cada ETF, pesadas pelo valor de cada um, comparadas com cada ETF que tens. Sem escolha tua nem plano, é nesse ETF que a página junta.',
        'IRS de juntar = o IRS de vender hoje todos os lotes do ETF, lote a lote (ver Fiscalidade), somado às vendas já feitas no ano. Cada linha é a venda desse ETF sozinha; a decisão e o quadro do IRS vendem no mesmo ano todos os que têm mais de ' + PARECIDO + '% em comum com o ETF escolhido, e as mais e as menos-valias somam-se.',
        'TER poupado por ano = valor do ETF × (o TER dele − o TER do ETF onde juntas).',
        'Manter: os lotes crescem ao retorno das ações do teu cenário base, menos (ou mais) a diferença de TER, e vendem-se no fim do horizonte, cada um à taxa da sua antiguidade.',
        'Juntar: o valor de hoje, menos ' + eur(ORDEM, 0) + ' da ordem de venda e o IRS da venda, compra um lote novo (outra ordem de ' + eur(ORDEM, 0) + '), que cresce ao retorno do cenário base e se vende no fim do horizonte, à taxa de um lote com essa idade.',
        'Na tabela, "Juntar a N anos" é o valor depois de IRS ao juntar, menos o de manter. Nos dois casos vende-se tudo no fim do horizonte.',
        'Compensa a partir do ano N: o primeiro ano a partir do qual juntar vale pelo menos tanto como manter, depois de IRS, em todos os anos até ao ' + MAX_ANOS + '. Antes dele pode haver um ano solto em que juntar vale mais (quando o lote novo chega a uma taxa que o lote mantido já tinha): esse não conta.',
        'A decisão, por ETF com ' + PARECIDO + '% ou mais em comum com o ETF onde juntas: "junta" quando compensa até ao horizonte escolhido; "só a partir do ano N" quando só compensa depois dele; "mantém" quando o ETF onde juntas não é mais barato, ou quando a poupança não paga o imposto em ' + MAX_ANOS + ' anos. Com menos de ' + PARECIDO + '%, "outra exposição": a página faz as contas mas não decide, porque juntar esses fundos é trocar de exposição e a simulação só vale entre fundos parecidos.',
        'Quando custa menos: cada venda sozinha, nos dias em que um lote passa 2 anos e 1 dia, 5 anos ou 8 anos, e o IRS da venda nesse dia, aos valores de hoje.',
        'Com as séries do Histórico, na dica de cada par: a correlação dos retornos mensais dos índices e em quantos períodos de 10 anos um rendeu mais do que o outro.',
      ],
      exemplo: semelhancas, exemploNota: 'O plano da demonstração reforça as ações no ' + sd.tk + ': é nele que o exemplo junta.',
      tipos,
      limites: [
        'O que dois ETF têm em comum é estimado pelas regiões, não título a título: na mesma região, índices de fornecedores diferentes não têm exatamente as mesmas empresas, por isso o número real é um pouco menor.',
        'A repartição por regiões é arredondada, de fichas de 2026, e muda com os mercados.',
        'A simulação assume que os dois ETF rendem o mesmo antes de custos. Não conta a diferença entre o preço de compra e o de venda, o desvio de cada fundo face ao seu índice, nem o IRS dos dividendos de um fundo que os distribua (a página avisa quando um distribui e o outro acumula).',
        'O IRS da venda sai do que reinvestes no próprio dia; na prática só o pagas no ano seguinte.',
        'Um ETF fora da lista que a página conhece, ou de um setor ou país, fica por classificar e fora da estimativa.',
        'É uma estimativa: não decide por ti e não substitui o Relatório Fiscal da Trade Republic.',
      ],
      fontes: ['tr', 'justetf', 'indices', 'lei'],
    },
    {
      id: 'evolucao', titulo: 'Evolução', pagina: 'evolucao',
      mostra: 'Como o património cresceu mês a mês, entre o que depositaste e o que os títulos valem.',
      como: [
        'Para cada mês desde o primeiro movimento: os depósitos líquidos acumulados, o dinheiro na conta e os títulos, no último dia do mês.',
        'Títulos ao custo: o custo dos lotes que tinhas nesse dia. O extrato não tem preços do passado.',
        'Títulos a valor de mercado: as unidades de cada ETF no último dia do mês vezes o fecho desse mês. Só quando há o fecho de todos os ETF que tinhas; se faltar um, o mês inteiro fica ao custo, marcado.',
        'Face aos depósitos = total − depósitos líquidos acumulados. O retorno por ano (TIR) é o do Resumo.',
        'Ganho do mês = total no fim do mês − total no fim do anterior − depósitos líquidos do mês. Inclui juros, dividendos, custos de ordem e a mudança dos preços. Só existe quando os dois fins de mês estão a valor de mercado; na linha Hoje, conta desde o último fim de mês conhecido. O Resumo repete o do último mês.',
        'Juros: o valor creditado em cada mês, como vem no extrato.',
        'Face a um só ETF mundial: a página repete no índice FTSE All-World as tuas compras e vendas de ações, no mesmo dia e pelo mesmo valor, e à parte tudo o que depositaste e levantaste. O valor é o do fim do último mês com as séries e o fecho de todos os teus ETF. Os dividendos contam como uma venda, para não contarem duas vezes.',
        'As séries são mensais: o preço de cada compra num ETF com série própria (ver Histórico) diz onde estava o mercado nesse dia, e entre dois pontos conhecidos o índice cresce a ritmo constante. O índice conta com o custo anual do ETF descontado.',
        'Só se diz quem rendeu mais quando a diferença passa ' + pct(MARGEM * 100) + ' do valor simulado, ou ' + pct(MARGEM_SEM * 100) + ' quando menos de metade das compras é de ETF com série própria: abaixo disso cabe no erro do cálculo.',
      ],
      exemplo: evolucao,
      limites: ['A comparação com um só ETF é antes de IRS, e a linha com todos os depósitos não conta custos de ordem. Só aparece a quem recebe as séries do Histórico, e não na demonstração.', 'O plano gratuito do EODHD só dá um ano de fechos: os meses mais antigos ficam ao custo, a não ser que este navegador os tenha guardado antes.', 'O fecho é o preço real do último dia do mês. O mês em curso só passa a valor de mercado quando acabar e o extrato já tiver um movimento de um mês seguinte.'],
      fontes: ['tr', 'eodhd', 'curvo'],
    },
    {
      id: 'risco', titulo: 'Risco', pagina: 'risco',
      mostra: 'Quanto perderias numa queda forte das ações, e se o defensivo e a conta aguentam.',
      como: [
        'Perda = valor das ações × a queda que escolhes na régua.',
        'Perda em % do património = perda ÷ património total. Como só as ações caem, essa percentagem é menor do que a queda.',
        'A conclusão no topo compara essa percentagem com a queda que aceitas no perfil: abaixo do mínimo, dentro do perfil; entre o mínimo e o máximo, no limite; acima do máximo, acima do perfil.',
        'Cobertura: o defensivo mais o dinheiro da conta acima do fundo de emergência. Se chegarem para a perda, não precisas de vender ações.',
        'Com património fora da Trade Republic escrito em Dados, mostra também a perda face ao património líquido.',
      ],
      exemplo: risco, exemploNota: 'Na demonstração o fundo de emergência está noutro banco: toda a conta conta para a cobertura.',
      limites: ['É uma simulação simples: a mesma queda em todas as ações e nenhuma no defensivo, que também pode cair (as obrigações caíram em 2022).', 'Não diz se nem quando uma queda vai acontecer.'],
      fontes: ['tr', 'eodhd'],
    },
    {
      id: 'historico', titulo: 'Histórico', pagina: 'historico',
      mostra: 'Como uma carteira com os teus pesos de hoje se teria portado desde 1999.',
      como: [
        'Usa os retornos mensais de seis séries, em euros, com o TER descontado e os dividendos reinvestidos: S&P 500, FTSE All-World, MSCI World, STOXX Europe 600, monetário e obrigações do Estado da zona euro (todas as maturidades, em euros).',
        'Só o SXR8, o VWCE, o IWDA, o LYP6, o XEON, o LYOR e o ETF de obrigações IE00B4WXJJ64 têm série própria. Os outros títulos de ações contam como o FTSE All-World; no defensivo, os fundos de obrigações contam como obrigações do Estado da zona euro e os restantes como monetário, tal como a conta. A página diz quais dos teus estão nesse caso.',
        'FTSE All-World antes de 10/2003: o MSCI ACWI IMI.',
        'Monetário: o ETF XEON (correlação mensal de 0,97 com o LYOR desde 2015, com um retorno 0,2 pontos por ano abaixo). Antes de 02/2003, em que o XEON não tem dados, a taxa EONIA (Eurostat, irt_st_m, de 01/1999 a 01/2003) menos 0,10% por ano. De 06/2014 a 07/2022 a taxa de depósito do BCE foi negativa.',
        'Obrigações: o iBoxx € Sovereigns até 04/2009 e o Bloomberg Euro Aggregate Treasury depois (correlação mensal de 0,998 entre os dois, de 05/2009 a 01/2023), menos o TER de um ETF de cada índice.',
        'Inflação: o índice de preços HICP de Portugal (Eurostat, prc_hicp_minr, total, 2015 = 100).',
        'A conclusão no topo usa as posições de hoje, sem as repor nem vender: a crise que mais euros custaria, face à queda que aceitas.',
        'Simula 1 € investido no início com os pesos de hoje, repostos uma vez por ano.',
        'Retorno por ano: o crescimento total elevado a 1 sobre o número de anos, menos 1. Depois da inflação: o mesmo, descontando a subida dos preços em Portugal.',
        'Pior queda: a maior descida desde um pico até ao mínimo seguinte, e quanto tempo levou a voltar ao pico.',
        'Volatilidade: quanto os retornos mensais se afastam da média (o desvio padrão), vezes a raiz de 12 para dar um número por ano.',
        'Crises: a pior queda dentro de cada janela (bolha tecnológica, crise financeira, covid, entre outras). Nas colunas de perfil, com os pesos repostos uma vez por ano. "Hoje, sem vender" aplica as mesmas datas aos euros de cada posição de hoje, sem repor pesos; a queda de cada índice é medida entre esse pico e esse mínimo.',
        'Quanto em ações cabe no perfil: cada linha põe ações na mistura de hoje, o teu alvo de liquidez na conta e o resto no defensivo; com o monetário, o defensivo e a conta juntam-se. O pior ano só conta anos civis completos.',
        'Períodos: todos os períodos de 1, 2, 3, 5, 8 e 10 anos, um por cada mês de início, e quantos acabaram a perder. Os períodos sobrepõem-se.',
        'Reforços mensais: o mesmo valor todos os meses; compara o valor da carteira com a soma dos reforços.',
        'Correlação entre índices: a dos retornos mensais, em euros.',
        'Histórico longo: seis ETF fixos, tenhas ou não esses fundos, com números do Curvo Backtest ou calculados pelo Folio a partir das séries dele, desde o primeiro mês do índice, com o TER descontado, sem repor pesos e sem impostos. No LYOR são os preços do próprio fundo. A pior queda conta do pico até voltar ao pico.',
      ],
      exemplo: historico, exemploNota: 'A demonstração não tem as séries históricas (o servidor só as dá às entradas autorizadas nele): este exemplo usa números redondos.',
      limites: ['Dados mensais: as quedas dentro do mês não aparecem. Em março de 2020 o mínimo diário foi mais fundo do que o valor de fim de mês.', 'Índices, não fundos: antes de um fundo existir, conta como se seguisse o índice na perfeição, e depois ignora o resto da diferença entre os dois.', 'Sem impostos, custos de ordem nem vendas. Repor os pesos uma vez por ano é uma aproximação de quem os acerta com os reforços.', 'Passado não é previsão: a amostra tem cerca de 28 anos e começa perto do pico de 2000, o que pesa nos piores períodos. Não diz qual será a próxima crise nem quando; serve para calibrar o perfil.'],
      fontes: ['curvo', 'eurostat'],
    },
    {
      id: 'perfil', titulo: 'Perfil e perfil sugerido', pagina: 'perfil', paginaLab: 'Abrir Perfil',
      mostra: 'O teu perfil por extenso e o perfil-modelo que as tuas respostas sugerem.',
      como: [
        'Há cinco perfis-modelo, de Proteção a Dinâmico, cada um com alvo e banda para ações, defensivo e conta (tabela abaixo).',
        'A percentagem de ações de cada um vem da pior queda, desde 1999, de uma carteira de ações mundiais e monetário reposta uma vez por ano.',
        'O tempo de recuperação é o período mais longo, desde 1999, em que essa mistura esteve abaixo de um máximo anterior, arredondado a anos. Não é um prazo sem perdas: a mistura do Dinâmico ainda perdeu dinheiro em alguns períodos de 11 anos.',
        'A sugestão é a mais prudente de duas respostas: o prazo (com um nível a menos quando a data não pode esperar, como comprar casa) e a queda que aguentas.',
        'O reforço mensal lido no CSV conta só compras do mesmo ETF que se repetem com valor parecido (até 10% de diferença) em pelo menos 3 dos últimos 6 meses.',
        'Se a reserva que guardas na conta for maior do que o alvo da conta, o alvo da conta sobe e o defensivo desce o mesmo.',
      ],
      exemplo: perfil, exemploNota: 'O objetivo e o prazo são os da demonstração; a queda de 20% foi escolhida para este exemplo.',
      niveis: NIVEIS.map((n) => ({ nome: n.nome, a: n.a[0] + '%', d: n.d[0] + '%', l: n.l[0] + '%', queda: '−' + n.queda + '%', rec: n.rec })),
      limites: ['É um método, não um conselho: os perfis são indicativos e podes mudar cada número em Dados.', 'As quedas de referência são de dados mensais desde 1999: o futuro pode trazer pior.'],
      fontes: ['curvo'],
    },
    {
      id: 'plano', titulo: 'Plano', pagina: 'plano',
      mostra: 'Para onde vai cada reforço mensal, como dividir um reforço pontual e se o que compraste segue o plano.',
      como: [
        'Fase 1, se a escolheres: todo o reforço vai para o ETF defensivo até o defensivo chegar ao alvo.',
        'Fase 2 (ou sem fase 1): o reforço divide-se pelos alvos do perfil. Com a fase 1 escolhida, num mês em que o defensivo volte a ficar abaixo do alvo, o reforço vai todo para ele.',
        'A data de fim da fase 1 é uma estimativa do cenário base (ver Projeção).',
        'Execução: compara o que o CSV mostra comprado desde o início do plano com o que o plano previa, mês a mês. O mês em curso só conta quando a compra aparece.',
        'Fica em linha quando nenhuma classe ficou abaixo do previsto, as ações não passaram o previsto e não houve compras de ações fora do ETF do plano. Admite-se 1 € por mês de diferença, o custo de uma ordem.',
        'Reforço pontual: divide o valor de forma a que os pesos fiquem o mais perto possível dos alvos (a menor soma dos quadrados das distâncias), sem vender. Uma classe que, já com o dinheiro novo no total, continue acima do alvo não recebe nada. Se o dinheiro já está na conta, sai primeiro da conta e só depois se divide.',
        'Reforço pontual, exceções: o que falta na conta para o fundo de emergência vem primeiro. As compras são em euros inteiros e já incluem ' + eur(ORDEM, 0) + ' por ordem; uma compra de menos de 100 € junta-se à outra, porque a ordem custaria mais de 1%.',
        'Um reforço registado fica fora da execução do plano. As compras dele são as do mesmo ETF, desde 7 dias antes do registo até 31 dias depois, com o valor mais parecido (até 10% ou 5 € de diferença).',
      ],
      exemplo: plano,
      limites: ['A estimativa assume retornos constantes: na vida real a data muda com o mercado.', 'O custo de uma ordem é o preço normal da Trade Republic, 1 €. Uma ordem com a bolsa escolhida por ti (Preço Direto) custa 2 €, à comissão pode acrescer o Imposto do Selo de 4% (0,04 € em 1 €), e a execução de um plano de investimento é gratuita: o Folio não conta estas diferenças nas ordens futuras.'],
      fontes: ['tr'],
    },
    {
      id: 'projecao', titulo: 'Projeção', pagina: 'projecao',
      mostra: 'Quanto pode valer a carteira até ao teu prazo, em três cenários.',
      como: [
        'Mês a mês, durante 10, 20 ou 30 anos, a partir dos valores de hoje. A página abre no prazo do teu perfil; as contas das outras páginas ficam nos 10 anos.',
        'Cada classe cresce à sua taxa. A taxa anual passa a mensal com juro composto: (1 + taxa) elevado a 1/12, menos 1.',
        'A conta rende a taxa bruta que indicaste menos o imposto sobre juros da tua residência fiscal: 28% no continente, 19,6% nos Açores e na Madeira (28% na Madeira se a conta ainda está na entidade alemã).',
        'No fim de cada mês entra o reforço, dividido como no Plano: com a fase 1 escolhida, vai todo para o defensivo sempre que este fica abaixo do alvo.',
        'Três cenários, prudente, base e favorável, com os retornos que escolheste.',
        'Valorização = valor projetado − (património de hoje + reforços). Em euros de hoje, cada reforço conta a partir da sua data.',
        'Queda perto do fim: a perda de uma queda de ' + CRASH_Y8 + '% nas ações, dois anos antes do fim do período escolhido, no cenário base. Esta conta e a do IRS usam o reforço do plano e o cenário base; dos controlos da página, só contam o período e os euros de hoje.',
        'A inflação de Portugal que a página compara com os ' + INFL + '% é o HICP do Eurostat, a mesma série do Histórico.',
        'Em euros de hoje: o valor de um ano ÷ (1 + ' + INFL + '%) elevado ao número de anos. ' + INFL + '% é o objetivo de inflação do BCE. Cada reforço conta na sua data, porque 800 € daqui a 20 anos valem menos do que hoje.',
        'Ações acima do perfil: a projeção nunca vende, por isso em prazos longos as ações podem passar do teu máximo. A página avisa e mostra o valor se, no fim de cada ano em que isso acontece, voltasses aos alvos.',
        'Objetivo: o valor que escreves está em euros de hoje e sobe ' + INFL + '% por ano até dezembro do ano que escolheste. A página procura o primeiro mês em que a projeção o alcança e o reforço mensal mais baixo, de 10 em 10 €, que chega a tempo.',
        'IRS se vendesse tudo: lote a lote, com a taxa de cada antiguidade (ver Fiscalidade).',
      ],
      exemplo: projecao,
      limites: ['Retornos constantes não existem: o mercado sobe e desce. Quanto maior o prazo, mais um pequeno erro na taxa muda o resultado.', 'Valores antes de impostos. Só contam a inflação quando escolhes euros de hoje.', 'O reforço fica sempre igual, sem acompanhar a inflação, e os alvos do perfil não mudam quando o prazo se aproxima.', 'O valor com os alvos repostos não conta o IRS dessas vendas.', 'O objetivo só conta a carteira da Trade Republic, antes de IRS. Fica no valor que escreveste: se os preços subirem muito, revê-o.'],
      fontes: ['tr', 'eurostat', 'bce', 'lei'],
    },
    {
      id: 'calendario', titulo: 'Calendário', pagina: 'calendario',
      mostra: 'As datas que contam: revisões, prazos do IRS e lotes que mudam de taxa.',
      como: [
        'Datas de cada lote: a compra mais 365 dias (deixa de contar para o englobamento obrigatório), mais 2 anos e 1 dia (10% isento), mais 5 anos (20%) e mais 8 anos (30%). Para os 5 e os 8 anos, a página mostra só o primeiro lote a lá chegar. Um lote sem parte isenta (um derivado ou um certificado, ver Fiscalidade) tem só a data dos 365 dias.',
        'Revisões: a cada 1, 3, 6 ou 12 meses, a partir da data que indicaste.',
        'Prazo do IRS: 30 de junho do ano seguinte.',
        'À vista ficam as datas dos próximos 3 meses e o próximo passo. As outras, com os lotes que passam 365 dias, estão na informação complementar.',
        'Estimativas (fim da fase 1, mudança do plano, concentração) vêm do cenário base.',
        'Ficheiro para o calendário (.ics): os prazos do IRS (1 de abril e 30 de junho), os lotes que passam 2, 5 ou 8 anos, as revisões e os lembretes com data dos próximos ' + ANOS_ICS + ' anos. Sem valores nem unidades. É feito no teu navegador e não é enviado a ninguém: quem o recebe é o calendário onde o importares.',
        'O conselho de subir o reforço compara o cenário base em 10 anos com mais 100 € por mês.',
      ],
      exemplo: calendario,
      limites: ['As estimativas mudam com o mercado; as datas da lei não.', 'O ficheiro para o calendário não se atualiza sozinho e não leva as estimativas nem os lotes que passam 365 dias.'],
      fontes: ['tr', 'lei'],
    },
    {
      id: 'recomendacoes', titulo: 'Recomendações', pagina: 'recomendacoes',
      mostra: 'O que fazer com um valor para investir, em três cenários dentro do teu perfil e em dois mais arrojados, no limite dele, e os fundos que melhor cumprem os teus filtros, em três categorias.',
      como: [
        'Cenários: o valor que escreves é dividido de três maneiras, sempre sem vender e sempre dentro das bandas do teu perfil. O que muda de um para outro é o peso de ações que procuram, de que são feitas as compras de ações e em quantos meses entram (tabela abaixo). Um cenário é prudente ou arrojado no seu todo, não em cada compra.',
        'Cenários, a divisão: é a do reforço pontual do Plano (a menor soma dos quadrados das distâncias aos pesos procurados, sem vender, com o fundo de emergência primeiro e ' + eur(ORDEM, 0) + ' por ordem), com os pesos de cada cenário. No moderado os pesos são os alvos do perfil, por isso dá o mesmo que o Plano. O que as ações cedem no prudente vai para o defensivo, até ao máximo da banda dele, e só depois para a conta; no dinâmico é ao contrário.',
        'Cenários, onde está o dinheiro: divide-se a soma do que está por depositar com o que já está na conta, e este sai primeiro da conta, para não contar duas vezes.',
        'Cenários, comprar já: com dinheiro nos dois sítios, o que está na conta completa primeiro o fundo de emergência e depois faz as compras do primeiro mês, a começar pela classe que hoje está mais abaixo do peso que o cenário procura: o defensivo primeiro quando lhe falta mais do que às ações, as ações primeiro no caso contrário. As outras esperam pelo depósito. Uma compra só se parte em duas quando cada parte tem pelo menos ' + eur(PEQUENA, 0) + '; a segunda ordem custa mais ' + eur(ORDEM, 0) + ', que não entra nos pesos depois das compras.',
        'Cenários, a queda que aceitas: o peso de ações que a queda aceite permite é lido entre os cinco perfis-modelo do Perfil (por exemplo, a meio entre 40% e 60% de ações fica a meio entre −' + NIVEIS[2].queda + '% e −' + NIVEIS[3].queda + '%). Se o peso do prudente passar dele, desce até ao mínimo da banda. O dinâmico nunca sobe acima desse peso, nem desce abaixo do alvo. Com um prazo de 5 anos ou menos, o dinâmico fica no alvo. As palavras por baixo do nome de cada cenário seguem o resultado: «mais ações» ou «menos ações» só aparecem quando o peso procurado é mesmo diferente do alvo. Quando nenhum dos três cabe na queda que aceitas, a conclusão diz isso, com a pior queda do prudente e o peso de ações que cabia, e, com um valor escrito, «Antes de investir» dá a queda do moderado, a mesma da tabela; se só a estimativa para o alvo do perfil passar do limite, dá as duas, cada uma com a sua origem, e o ponto continua por ver.',
        'Cenários, o histórico: com as séries do Histórico neste navegador, cada cenário é medido na sua própria história desde 1999, com a carteira depois das compras e os pesos repostos uma vez por ano: retorno por ano, retorno acima da inflação, pior queda, tempo até voltar ao pico e pior ano civil, este comparado com a perda que aceitas num ano. Cada fundo usa a série do seu índice; um fundo sem série própria usa a do FTSE All-World, ou a do STOXX Europe 600 se for de ações europeias, e uma linha por baixo da tabela diz quais. O tempo até voltar ao pico conta-se desde o pico antes da pior queda, e cada célula dá o mês do pico e o mês em que a carteira voltou a ele. Muda pouco entre misturas parecidas, porque todas caem e recuperam com as mesmas ações, exceto quando há duas quedas seguidas: se, depois de cair ' + SEGUNDA + '% ou mais, a carteira volta a menos de ' + QUASE + '% do pico sem o atingir e cai outra vez ' + SEGUNDA + '% ou mais, o tempo junta as duas quedas. Só conta quando separa os cenários: outro já tinha voltado ao pico nessa altura, ou tem a sua pior queda a partir daí. Se todos passaram pelos mesmos meses sem voltar ao pico, foi uma só queda, com recuperações pelo meio, e não há marca. Uma carteira que voltou ao pico um mês antes da segunda queda mostra poucos anos, e outra que ficou a uma fração de 1% dele mostra o dobro: a célula marca «duas quedas seguidas» e a linha por baixo diz a que distância do pico a carteira estava, e quando. Dos outros cenários, a linha só diz o que os meses mostram: que já tinham voltado ao pico nessa altura, ou que a pior queda deles é a segunda. Sem duas quedas seguidas, quando as piores quedas dos cenários começam com mais de um ano de diferença, a linha diz que os tempos não contam desde o mesmo pico. Sem as séries, como na demonstração, a pior queda é lida entre os perfis-modelo e as outras linhas não aparecem.',
        'Cenários, os produtos: cada compra tem um produto com nome e ISIN. A base é o ETF de ações do teu plano e o defensivo é o ETF defensivo do plano. A linha só se chama «base global» quando o índice desse ETF é o mundo desenvolvido ou o mundo com emergentes, lido do foco como em Semelhanças; se for dos EUA, da Europa, do mundo sem EUA, de mercados emergentes ou só de small caps, chama-se «ETF do plano», com o foco ao lado, e «Antes de investir» avisa que não é uma base global. Com um foco que o Folio não sabe ler (um setor, um tema, outro país), a linha chama-se «ETF do plano» e nada mais é dito. A parte para diversificar é a que leva o peso dos EUA nas tuas ações até ao de um índice mundial (' + pct(EUA_MUNDO) + ', o do FTSE All-World), até ao limite da tabela; usa um fundo sem EUA que já tenhas, ou o melhor de «Diversificar». A parte de mais risco usa o melhor de «Diversificar com mais risco» e, nos três cenários, só entra se, com ela, a pior queda não passar da que aceitas (no agressivo, um dos dois mais arrojados, entra sempre que há fundo). Quando passa, a percentagem dela junta-se ao limite da parte para diversificar (' + Math.round((CENARIOS[2].div + CENARIOS[2].deg) * 100) + '% em vez de ' + Math.round(CENARIOS[2].div * 100) + '%), sempre só até ao peso dos EUA de um índice mundial, e o resto vai para a base. Uma parte de menos de ' + eur(PEQUENA, 0) + ' junta-se à base.',
        'Cenários, o peso dos EUA nunca sobe: em qualquer cenário, também no prudente e nos dois mais arrojados, a parte para diversificar é pelo menos a que impede as compras de deixar as tuas ações com mais empresas dos EUA do que têm hoje, ou do que um índice mundial se hoje têm menos, mesmo acima do limite da tabela e até ao total das compras da base (a parte de mais risco e o satélite ficam). Uma subida que não muda o peso mostrado, com uma casa decimal, não conta. Para a entrada não perder os seus meses, esta parte cresce até ao que cada mês precisa (' + eur(PEQUENA, 0) + ' por mês). O peso sobe, e a linha «EUA nas ações» marca «sobe» com a razão em «Como se chega a cada cenário», quando não há um fundo com menos EUA que passe os teus filtros, quando o fundo para diversificar não tem menos EUA do que a base, quando a parte ficava abaixo de ' + eur(PEQUENA, 0) + ', ou quando nem todas as compras da base chegam.',
        'Cenários, sem a base de ETF ou sem plano: o produto vem da lista pública de ETF do Folio. É o fundo de menor TER, do foco que a parte pede, que não falha nenhum dos teus filtros que a lista mostra (domicílio, pelo país do ISIN, acumulação e TER). Base global: um fundo do mundo inteiro, desenvolvidos e emergentes. Diversificar: mercados desenvolvidos fora dos EUA, primeiro o mundo sem EUA e depois a Europa, sem small caps. Defensivo: um fundo monetário em euros. Não há parte de mais risco, porque só a base mede o risco de cada fundo.',
        'Cenários, os teus filtros: cada produto é conferido com os filtros de Dados (domicílio, acumulação, TER, dimensão e anos de histórico) e diz se cumpre, o que falha, ou o que fica por confirmar quando só a lista pública o conhece (a dimensão e os anos de histórico). O ETF do teu plano aparece mesmo que falhe um filtro, com o aviso. Os números de cada produto (TER, dimensão, retorno, volatilidade e quedas) são os da base de ETF.',
        'Cenários, o satélite de alto risco (a proposta é Bitcoin, comprado na app da Trade Republic): só no dinâmico e no agressivo, é opcional e só entra se tiveres definido a queda que aceitas e o fundo de emergência, se o fundo ficar completo e se o prazo for de mais de 5 anos. No dinâmico, só entra também se a pior queda, com o satélite contado como perdido por inteiro, não passar do teu limite. O Folio não acompanha cripto: o satélite fica fora dos pesos da carteira depois das compras.',
        'Cenários mais arrojados (o tópico «Cenários mais arrojados, no limite do perfil»): dois cenários à parte dos três, para analisar. Procuram o máximo da tua banda de ações: o que as ações sobem sai do defensivo, até ao mínimo da banda dele, e só depois da conta. Quando, com o valor escrito e sem vender, isso deixava o defensivo ou a conta abaixo da banda, procuram menos ações, de meio em meio ponto e nunca menos do que o alvo, até as duas classes ficarem dentro das bandas; as palavras por baixo do nome dizem se o que procuram foi atingido. A queda que aceitas não os limita; a linha da pior queda diz se cada um cabe nela. As compras de ações entram de uma vez. O arrojado só usa a base e a parte para diversificar, até ' + Math.round(MAIS[0].div * 100) + '% das compras de ações; o agressivo junta-lhe a parte de mais risco (' + Math.round(MAIS[1].deg * 100) + '%) e o satélite (até ' + Math.round(MAIS[1].sat * 100) + '%), e só aparece quando tem uma destas duas; sem fundo de mais risco, ou com uma parte dele abaixo de ' + eur(PEQUENA, 0) + ', a percentagem dessa parte junta-se ao limite da parte para diversificar. Não há cenários mais arrojados com um prazo de 5 anos ou menos, nem quando as bandas do perfil não deixam procurar mais ações do que o dinâmico procura, nem quando, com o valor escrito, mais ações do que isso deixavam o defensivo ou a conta abaixo da banda.',
        'Cenários mais arrojados, vantagens e desvantagens: são lidas dos números da tabela. O arrojado é comparado com o moderado: o peso de ações depois das compras, o retorno desde 1999 (só com as séries do Histórico), a pior queda, só quando é maior, e a entrada. Quando, com o valor escrito, não fica com mais ações do que o moderado, é só isso que é dito. O agressivo é comparado com o arrojado: o que junta, a pior queda com o satélite contado como perdido por inteiro, o peso dos EUA nas ações quando fica maior, o fundo que o histórico mede pelo índice de outro e, com a base de ETF, o retorno e a volatilidade do fundo de mais risco contra os do ETF da base, no mesmo período de 3 ou 5 anos. A marca «duas quedas seguidas» de um cenário mais arrojado compara-o com os outros quatro; a dos três cenários compara cada um só com os outros dois. Quando foi o moderado a ser apanhado por uma segunda queda de que os mais arrojados já tinham saído, uma linha por baixo da tabela dos mais arrojados diz isso, com as datas; e, sem duas quedas seguidas, quando a pior queda do moderado e a de um mais arrojado começam com mais de 12 meses de diferença, diz que os tempos não contam desde o mesmo pico.',
        'Cenários, a entrada: quando as compras de ações passam de ' + FASEAR + '% da carteira depois do reforço, entram em partes mensais iguais (tabela abaixo), cada uma de pelo menos ' + eur(PEQUENA, 0) + ' por ETF. O defensivo compra-se de uma vez; o que espera fica na conta.',
        'Cenários, registar: o cenário que seguires fica guardado como reforços pontuais (um por mês de entrada), para a «Execução do plano» não contar essas compras como desvio. Só se pode registar um cenário em que cada compra tem um ETF escolhido.',
        '«Antes de investir» confere o que vem antes de qualquer compra: o fundo de emergência, as outras dívidas que escreveste em Dados, o prazo, a queda que aceitas e as bandas de hoje. Com um valor escrito, avisa também quando o que fica na conta da Trade Republic passa dos ' + eur(GARANTIA, 0) + ' por cliente e por banco da garantia de depósitos.',
        'Os ETF: parte de uma base de ETF com os custos da lista do Xetra, os retornos e o risco calculados pelo Folio e os dados das fichas dos emitentes.',
        'Primeiro filtra: domicílio, acumulação, TER máxima, dimensão mínima, anos de histórico, e só ETF com retorno, volatilidade e queda máxima de 3 ou 5 anos.',
        'Depois dá uma nota de 0 a 100 com cinco fatores, cada um entre 0 e 1: custo = (TER máxima − TER) ÷ TER máxima; dimensão = log10(dimensão ÷ dimensão mínima) ÷ 2; menos EUA = 1 − peso dos EUA; risco = metade pela volatilidade e metade pela queda máxima; retorno por risco = retorno por ano ÷ volatilidade.',
        'Cada categoria pesa os fatores à sua maneira (tabela abaixo). Custo e dimensão contam a partir dos teus limites: a nota do custo é zero na TER máxima e a da dimensão sobe até 100 vezes a dimensão mínima. Na dica de cada ETF, os pontos são a contribuição de cada fator para a nota.',
        'Período: 5 anos. Quando algum elegível da categoria só tem 3, toda a categoria é comparada a 3 anos, sempre com o ETF de referência no mesmo período. O retorno do último ano não conta para a nota, para não correr atrás de modas.',
        'Em "Diversificar com mais risco", um ETF não pode oscilar mais de 4 pontos acima do ETF de referência nem cair mais 5 pontos do que ele, no período usado. A página mostra os limites de hoje.',
        'Os ETF de réplica sintética (swap) entram e são pontuados como os físicos; ficam assinalados.',
        'Peso dos EUA: nos índices que excluem os EUA por construção (Europa, mundo sem EUA, emergentes) é 0%, pela regra do índice. Um peso desconhecido conta como 100%. A exposição da tua carteira é a mesma estimativa do Resumo.',
        'Retorno a 1, 3 e 5 anos: do fecho na mesma data 1, 3 ou 5 anos antes até ao último fecho do mês anterior. Volatilidade: desvio padrão dos retornos semanais vezes a raiz de 52. Queda máxima: a maior descida desde um pico, de fecho a fecho. Os fechos são os do Xetra, em euros e ajustados aos dividendos.',
        'Se colaste uma base antiga do justETF, os retornos, a volatilidade e as quedas são os que o justETF calculou, com o fecho do dia útil anterior à recolha. O justETF só mostra os 4 maiores países de cada fundo.',
      ],
      exemplo: cenarios.concat(reco), exemploNota: 'A demonstração não tem a base de ETF (o servidor só a dá às entradas autorizadas nele): nos cenários, o fundo para diversificar vem da lista pública, não há parte de mais risco e a pior queda é lida entre os perfis-modelo; a nota usa um ETF fictício e os filtros da demonstração.',
      receita, pesos,
      limites: ['Fechos semanais escondem quedas dentro da semana: a volatilidade e a queda saem um pouco menores do que com fechos diários.', 'Os números são do fim do mês anterior.', 'A janela de 5 anos não inclui as quedas de 2020 nem de 2008, e a de 3 anos não inclui a de 2022: por isso os cartões mostram também a pior queda desde o primeiro fecho de cada ETF.', 'Notas próximas entre ETF de índices parecidos refletem sobretudo a dimensão e o custo, não exposições diferentes.', 'A nota é um método, não um conselho: confirma o fundo na app e lê o KID antes de comprar.',
        'Os cenários são um método, não uma previsão nem um conselho: as percentagens de cada um são uma regra fixa do Folio, igual para todos; os limites são os teus.', 'Os cenários compram o ETF de ações do teu plano, seja ele qual for: não o trocam por outro. Se segue só uma região, a carteira continua concentrada nela; os cenários só impedem que o peso dos EUA suba.', 'O peso dos EUA de cada fundo é o da lista pública, uma fotografia que muda com o mercado. Sem foco conhecido, na base de ETF ou na lista pública, o Folio não diz se a base é global.', 'O tempo até recuperar depende de meses exatos: uma diferença de décimas no ponto mais alto entre duas quedas muda-o em anos. Lê-o com as datas e com a marca «duas quedas seguidas», não como uma medida de risco só por si.', 'O histórico de cada cenário usa índices, não fundos, com dados mensais desde 1999, sem impostos nem custos: as quedas dentro do mês não aparecem e o futuro pode trazer pior. Sem as séries, a pior queda é uma estimativa lida entre cinco carteiras-modelo de ações mundiais e monetário.', 'Um produto da lista pública só tem conferidos o domicílio, a acumulação e a TER: a dimensão e os anos de histórico ficam por confirmar. O Folio não sabe se a Trade Republic vende cada fundo: confirma na app.', 'O satélite não tem números no Folio: nem preços, nem histórico, nem IRS. Bitcoin é a proposta por ser o criptoativo mais antigo; não é uma previsão de que suba.', 'Entrar em partes baixa o risco de comprar tudo antes de uma queda, mas deixa dinheiro à espera: se o mercado subir, as partes seguintes compram mais caro.', 'Os pesos depois das compras usam os preços em uso e não contam o IRS nem o que o satélite vier a valer.'],
      fontes: ['tr', 'curvo', 'alpha', 'xetra', 'emitentes', 'justetf'],
    },
    {
      id: 'fiscalidade', titulo: 'Fiscalidade', pagina: 'fiscalidade',
      mostra: 'Quanto IRS pagarias se vendesses, e como a antiguidade de cada lote baixa a taxa.',
      como: [
        'Mais-valia de um lote = valor de venda − custo de compra, com comissões. Vendem-se primeiro as unidades mais antigas de cada ETF (FIFO), e o custo da ordem de venda reparte-se pelos lotes vendidos.',
        'IRS = mais-valia × a taxa autónoma da residência fiscal que escolhes em Dados: 28% no continente e na Madeira, 19,6% nos Açores (tabela abaixo). Sem escolha, a do continente.',
        'Antiguidade: depois de 2 anos e 1 dia, 10% da mais-valia fica isenta; depois de 5 anos, 20%; depois de 8 anos, 30%. A taxa efetiva desce de 28% para 25,2%, 22,4% e 19,6%; nos Açores, de 19,6% para ' + [1, 2, 3].map((i) => taxaTxt(RESIDENCIAS.acores.mais * (10 - i) / 10)).join(', ').replace(/, ([^ ]+)$/, ' e $1') + '.',
        'A parte isenta é só para valores mobiliários admitidos à negociação (ações, obrigações, ETF) e para unidades de fundos abertos, nas mais-valias da alínea b) do artigo 10.º, n.º 1. Os derivados, os warrants e os certificados (alíneas e), f) e g)) pagam a taxa sobre todo o ganho. O Folio lê a classe de cada produto no extrato de transações: FUND, ETF, STOCK e BOND têm a parte isenta; DERIVATIVE, ETC, ETN, ETP e qualquer outra classe não a têm. Um produto sem classe (dados importados antes de 22/12/2026) tem-na, e a página pede para carregar de novo o CSV quando há um que não é um ETF conhecido.',
        'IRS latente = soma, lote a lote, de (valor − custo) × (1 − parte isenta) × taxa, à data de avaliação: a do preço mais antigo em uso, nunca antes do último movimento. Um só preço antigo atrasa a antiguidade de todos os lotes. A perda de um lote abate o ganho de outro.',
        'Uma venda hoje soma-se às vendas já feitas no mesmo ano: o IRS da venda é o que ela acrescenta ao imposto do ano.',
        'A conclusão no topo soma o IRS das vendas ainda por pagar, as deste ano e, até 31 de agosto, as do ano passado, e o que vender hoje o resto acrescentava. A próxima taxa a baixar é o primeiro dia, depois da data de avaliação, em que um lote passa os 2, 5 ou 8 anos.',
        'Prazo do IRS: 30 de junho do ano seguinte ao dos rendimentos. Até esse dia, a página mostra o do ano passado; depois, o deste ano.',
        'Venda total: hoje e, com o plano, o perfil e o cenário base definidos, nos anos 2, 5, 8 e 10, lote a lote, com a taxa de cada antiguidade. Capital investido = depósitos líquidos + reforços. Em euros de hoje, com ' + INFL + '% de inflação por ano. Não muda com os controlos da Projeção.',
        'Venda parcial: o que tens de vender = o que queres + o IRS dessa venda + ' + eur(ORDEM, 0) + ' por ordem, com os lotes mais antigos primeiro. A antiguidade conta à data de hoje e o valor aos preços em uso. Se a venda der perda e baixar o IRS do ano, essa baixa é dita mas não conta como dinheiro recebido. Os pesos de cada classe são os que ficam depois de gastares o dinheiro e pagares o IRS.',
        'Venda parcial, combinações: a página procura a mistura de ETF que paga menos IRS e mostra-a quando poupa 1 € ou mais. Se a venda mais barata afastar as ações ou o defensivo das bandas do teu perfil (mais do que estão hoje), procura também a mais barata que não o faz. A procura é por passos e fica, em regra, a menos de 1 € do mínimo. Nunca sugere vender mais do que o preciso para apanhar lotes com perda.',
        'Venda parcial, esperar: o primeiro dia em que a mesma venda, aos preços de hoje, paga pelo menos 1 € a menos, porque um lote passa para a taxa seguinte. Num dia de outro ano já não contam as vendas feitas este ano, nem as suas perdas.',
        'Englobamento obrigatório: só se, no mesmo ano, venderes lotes com menos de 365 dias com saldo positivo e o teu rendimento coletável, com esse saldo, chegar ao último escalão (' + eur(TOPO[2026], 0) + ' em 2026).',
        'Englobamento por opção: a página compara o IRS à taxa autónoma com o que a mesma mais-valia tributável acrescenta ao imposto do teu rendimento coletável, escalão a escalão: imposto(rendimento + mais-valia) − imposto(rendimento), com a taxa adicional de solidariedade acima de 80.000 €. A exclusão pela antiguidade é igual nos dois casos. Usa o ano do rendimento que indicaste em Dados, porque a escolha faz-se na declaração, no ano seguinte.',
        'Escalões de 2026 (' + ORIGEM[2026].lei + '): ' + ESCALOES[2026].map(([l, t], i, a) => (l === Infinity ? 'acima de ' + eur(a[i - 1][0], 0) : 'até ' + eur(l, 0)) + ', ' + pct(t)).join('; ') + '. Por isso a opção nunca compensa com um rendimento coletável de ' + eur(limiteDe(2026), 0) + ' ou mais; numa declaração conjunta, o limite é o dobro, ' + eur(2 * limiteDe(2026), 0) + ' para o casal. Nos Açores e na Madeira cada taxa é 30% mais baixa. O limite dos Açores é o mesmo; o da Madeira sobe para ' + eur(limiteDe(2026, RESIDENCIAS.madeira), 0) + ', porque a taxa das mais-valias não baixa. Os de ' + ULTIMO + ' (' + eur(limiteDe(ULTIMO), 0) + ' nesse limite) ' + (porPublicar(ULTIMO) ? 'foram votados e, a ' + dt(ORIGEM[ULTIMO].visto) + ', ainda não estavam publicados.' : 'são os do ' + ORIGEM[ULTIMO].lei + '.'),
        'Ano com menos-valia: a opção pelo englobamento guarda-a para os 5 anos seguintes. O valor que a página mostra é o máximo, a taxa das mais-valias vezes a perda, e só existe se houver mais-valias nesses anos.',
        'Anexo de cada venda: pela sucursal portuguesa da Trade Republic (desde a data da mudança, em Dados ou no CSV), Anexo G, quadro 9, código G22, porque a mais-valia paga através de um estabelecimento em Portugal conta como obtida em Portugal; pela entidade alemã, Anexo J, quadro 9.2A, código G20. O saldo do ano junta os dois anexos.',
        'Linhas para a declaração: uma por lote vendido, com os campos dos impressos aprovados pela Portaria n.º 104/2026/1. O impresso pede as despesas à parte: o custo da ordem de compra sai da aquisição e junta-se ao da venda, na proporção das unidades, sem mudar a mais-valia. Os cêntimos de cada venda somam sempre o total dela.',
        'País da fonte: o do emitente, pelas duas primeiras letras do ISIN. País da contraparte: o da entidade que fez a venda, 620 pela sucursal portuguesa e 276 pela entidade alemã. Os códigos G20 e G22 são os dos fundos; num título que a página não reconhece como fundo, o código fica por confirmar.',
        'Juros e dividendos pagos pela entidade alemã: Anexo J, quadro 8A (juros com o código E21, dividendos com o E11), no ano em que são recebidos, e a conta nessa entidade no quadro 11. Os juros pagos pela sucursal portuguesa já trazem o imposto retido e não se declaram.',
        'Relatório Fiscal: os números que escreves em Dados conferem com o CSV quando a diferença é de 5 cêntimos ou menos. A diferença é o relatório menos o CSV. Quando diferem, prevalece o relatório.',
      ],
      exemplo: fiscalidade, exemploNota: 'A demonstração usa as taxas do continente.',
      residencias: [['Mais-valias', 'mais'], ['Juros e dividendos retidos em Portugal', 'retido'], ['Juros e dividendos pagos do estrangeiro (Anexo J)', 'mais']].map(([nome, k]) => ({ nome, v: Object.values(RESIDENCIAS).map((r) => taxaTxt(r[k])) }))
        .concat([{ nome: 'Escalões de 2026', v: Object.values(RESIDENCIAS).map((r) => (r.escaloes === 1 ? 'nacionais' : '−' + fmt((1 - r.escaloes) * 100) + '%')) }]),
      limites: ['É uma estimativa: a declaração é tua e o Relatório Fiscal da Trade Republic prevalece.', 'A residência fiscal é uma só para todos os anos: se mudaste de região, as vendas antigas aparecem com as taxas da atual.', 'Nos Açores e na Madeira (nesta, desde 2025), a retenção mais baixa sobre juros e dividendos depende de o banco saber onde resides. Se reteve 28%, podes reclamar à Autoridade Tributária no prazo de dois anos (informação vinculativa n.º 25858, sobre um caso dos Açores).', 'Os escalões da Madeira para 2027 ainda não estão aprovados: para esse ano, a página não compara o englobamento de quem lá reside.', 'Na Madeira, alguns guias de bancos indicam 19,6% também para as mais-valias. O diploma regional só baixa as taxas retidas e os escalões, e o Folio segue o diploma.', 'Residência fiscal noutro país: estas regras não são as tuas, e o IRS que a página mostra não se aplica.', 'Os ETC (por exemplo, de ouro), os ETN e os ETP ficam sem parte isenta: a lei não diz se são valores mobiliários da alínea b) ou certificados da alínea g), e o Folio segue a leitura prudente. Se forem da alínea b), o IRS que mostra para eles é alto demais.', 'Um título não cotado ou um fundo fechado sem classe própria no extrato (por exemplo, com a classe FUND) fica com a parte isenta, que a lei não lhe dá: o IRS que a página mostra para ele é baixo demais.', 'Uma menos-valia abate as mais-valias do mesmo ano; só passa para os anos seguintes com o englobamento, no ano da perda.', 'A venda parcial não conhece as vendas noutras corretoras, que contam para o mesmo IRS. O englobamento por opção compara-se à parte, em «No ano da venda».', 'A comparação do englobamento por opção é para uma declaração individual e só conhece os ETF desta carteira: não conta outros rendimentos da categoria G, que a opção junta, nem perdas de anos anteriores, deduções à coleta, mínimo de existência ou IRS Jovem. Os juros da conta são de outra categoria, com uma opção à parte, que a página não compara.', 'Quando a venda é feita pela sucursal, há fontes que mandam os fundos estrangeiros para o Anexo J. A página segue a lei (CIRS, artigo 18.º) e o guia da Ordem dos Contabilistas: Anexo G, desde que a sucursal comunique a venda à AT.', 'A correção monetária do custo, que a AT aplica sozinha às partes sociais com mais de 24 meses, não entra nestas contas.', 'A antiguidade conta-se lote a lote: é a leitura que a página faz da lei, que fala nos «ativos detidos» sem o dizer expressamente.', 'Nenhuma venda tem IRS retido: a lei não prevê retenção sobre mais-valias, e o imposto paga-se com a declaração.'],
      fontes: ['tr', 'lei'],
    },
  ];

  return { secoes, fontes: FONTES, bibliografia: BIBLIOGRAFIA, palavras: PALAVRAS, verificado: dt(VERIFICADO), hoje: dt(today) };
}

// ---------- drawing ----------
const list = (xs) => `<ul class="cs-list">${xs.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
// A table of figures sets every column after the first to the right; one of words (fig false) keeps them on the left.
const table = (cols, rows, cls = '', fig = true) => {
  const r = (i) => (i && fig ? ' class="r"' : '');
  return `<div class="htbl${cls ? ' ' + cls : ''}"><table class="n"><thead><tr>${cols.map((c, i) => `<th${r(i)}>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((v, i) => `<td${r(i)}>${esc(v)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
};

// A link to a source's own page: the browser opens it only when the visitor clicks, in a new tab and without saying
// where the visit came from.
const fora = (x) => `<a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.nome)}</a>`;

function secao(s, F) {
  const ex = `<div class="cs-ex"><h3>Exemplo da demonstração</h3><dl class="cs-dl">${s.exemplo.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd class="n">${esc(v)}</dd></div>`).join('')}</dl>${s.exemploNota ? `<p class="fine">${esc(s.exemploNota)}</p>` : ''}</div>`;
  const niveis = s.niveis ? `<h3>Os cinco perfis-modelo</h3>${table(['Perfil', 'Ações', 'Defensivo', 'Conta', 'Pior queda desde 1999', 'Tempo de recuperação'], s.niveis.map((n) => [n.nome, n.a, n.d, n.l, n.queda, n.rec]), 'cs-t')}` : '';
  const receita = s.receita ? `<h3>A receita de cada cenário</h3>${table(['', ...CENARIOS.concat(MAIS).map((c) => c.nome)], s.receita.map((p) => [p.fator, ...p.v]), 'cs-t')}` : '';
  const pesos = s.pesos ? `<h3>Peso de cada fator na nota</h3>${table(['Fator', CAT_LAB.nucleo, CAT_LAB.diversificar, CAT_LAB.degrau], s.pesos.map((p) => [p.fator, ...p.v]), 'cs-t')}` : '';
  const residencias = s.residencias ? `<h3>Taxas por residência fiscal</h3>${table(['Rendimento', 'Continente', 'Açores', 'Madeira'], s.residencias.map((r) => [r.nome, ...r.v]), 'cs-t')}` : '';
  const tipos = s.tipos ? `<h3>Fora dos EUA, por tipo de índice</h3>${table(['Tipo de índice', 'Europa', 'Outros desenvolvidos', 'Emergentes'], s.tipos.map((t) => [t.nome, ...t.v]), 'cs-t')}` : '';
  const fontes = s.fontes.map((id) => F.find((x) => x.id === id)).filter(Boolean).map((x) => `<button type="button" class="textbtn" data-cs="cf-${x.id}">${esc(x.nome)}</button>`);
  const docs = citadas(s.id);
  return `<section class="cs" aria-labelledby="cs-${s.id}">
<div class="hh"><h2 id="cs-${s.id}" tabindex="-1">${esc(s.titulo)}</h2>${s.pagina ? `<a class="cs-go" href="#${s.pagina}">${esc(s.paginaLab || 'Abrir ' + s.titulo)}</a>` : ''}</div>
<p class="cs-what">${esc(s.mostra)}</p>
<h3>Como se calcula</h3>${list(s.como)}
${niveis}${receita}${pesos}${tipos}${residencias}${ex}
<h3>Limites</h3>${list(s.limites)}
<h3>Fontes</h3><p class="cs-src">${fontes.join('')}</p>
${docs.length ? `<h3>Documentos consultados</h3><ul class="cs-docs">${docs.map((x) => `<li>${fora(x)}</li>`).join('')}</ul>` : ''}
</section>`;
}

// What changes with shares of companies. Marked (data-acoes), so that the page can be compared with one without it.
const ACOES = {
  como: [
    'Uma posição é uma ação quando o extrato da Trade Republic a classifica assim (STOCK) e ela não está na lista de ETF que o Folio conhece.',
    'O nome curto é o que vem no extrato, sem a forma jurídica (Inc., SE, S.A.).',
    'Uma ação não tem TER: não entra no custo por ano nem na TER média.',
    'Lotes, custo, ganho, comissões e IRS da venda calculam-se como nos fundos, com a mesma parte isenta pela antiguidade.',
    'Peso dos EUA: 100% quando o ISIN começa por US, 0% nos outros. As duas primeiras letras do ISIN são o país da sede da empresa.',
    'Semelhanças, as sugestões do Perfil e os ETF das Recomendações e dos cenários só usam fundos: uma ação nunca é proposta como ETF.',
    'No peso das classes, no plano e no limite de concentração, uma ação conta como ações.',
    'Código da venda na declaração de IRS: G01, no quadro 9 do Anexo G e no quadro 9.2A do Anexo J, pelas instruções dos dois impressos (na Bibliografia). Os fundos têm outros, G22 e G20.',
    'Uma cotação a mais de ' + JUMP * 100 + '% de um preço com menos de 30 dias não é aplicada, como nos fundos. Numa ação pode ser um dia de resultados ou um desdobramento: a página avisa e fica o preço anterior até o confirmares em Dados.',
  ],
  limites: [
    'A sede pode não ser o país do negócio: uma empresa americana com sede na Irlanda conta 0% nos EUA, e um certificado americano (ADR) de uma empresa de outro país conta 100%. Corrige-se em Dados, em Instrumentos.',
    'No Histórico e nos cenários das Recomendações, uma ação segue a série do FTSE All-World. Uma só empresa pode cair muito mais do que o mercado e não recuperar.',
    'Desdobramentos, fusões e trocas de títulos não mexem nas posições, com aviso: confirma na app as unidades.',
  ],
};
const acoesSec = () => `<section class="cs" data-acoes aria-labelledby="cs-acoes">
<h2 id="cs-acoes" tabindex="-1">Ações de empresas</h2>
<p class="cs-what">O que muda nas contas quando a carteira tem ações de empresas, além de fundos.</p>
<h3>Como se calcula</h3>${list(ACOES.como)}
<h3>Limites</h3>${list(ACOES.limites)}
<h3>Fontes</h3><p class="cs-src"><button type="button" class="textbtn" data-cs="cf-tr">Trade Republic</button></p>
</section>`;

// The page Empresas, which only dev has (worker/dev.js): its section and its documents, marked like the one above.
const EMPRESAS = {
  como: [
    'As contas são as que cada empresa entregou à SEC, o regulador americano. São lidas uma a uma, sem estimativas nem correções à mão. Um número que não está lá aparece como «n/d» e nunca conta como zero.',
    'São lidas de novo todas as semanas, ao domingo. Se passarem mais de 14 dias sem isso, a página avisa.',
    'As empresas são as 500 maiores cotadas nos EUA, pelo valor das ações nas mãos do público que cada uma declara uma vez por ano, e algumas europeias que também entregam lá as contas.',
    '12 meses = último ano fechado + os meses já entregues deste ano − os mesmos meses do ano anterior. Quando a empresa corrige um número, conta o último entregue. Só contam os relatórios de contas: a convocatória da assembleia repete o lucro, às vezes noutra unidade, e fica de fora.',
    'Lucro e dividendo por ação: quando a empresa troca cada ação por várias (ou várias por uma), os valores anteriores passam a ser por ação de hoje. A troca reconhece-se quando um relatório volta a dar o número de ações de um período antigo, multiplicado.',
    'Margem líquida = lucro ÷ vendas. Caixa livre = dinheiro gerado pelo negócio − investimento em instalações e equipamento.',
    'Dívida = empréstimos e obrigações a pagar mais tarde + os que vencem num ano. Os anos para a pagar são a dívida ÷ a caixa livre dos 12 meses. Não entram as rendas nem o que se deve a fornecedores.',
    'Num banco, numa seguradora ou numa corretora, a caixa livre e a dívida não se aplicam: o dinheiro dos clientes passa pelas mesmas contas.',
    'Lugar entre as maiores: a parte das empresas americanas da lista com um valor abaixo do desta. São quatro comparações à parte, sem uma nota final.',
    'Preço por lucro = preço em euros × câmbio do BCE ÷ lucro por ação de 12 meses. O preço é o mais recente dos dois, o último fecho ou o que escreveste; o câmbio é o do dia em que as contas foram lidas.',
    'Preços de fecho: os da bolsa americana, pedidos à Massive uma vez por dia para todas as ações dos EUA de uma vez. Nenhum pedido diz que empresas estudas. Este navegador guarda só os das empresas da lista: o último, o do dia anterior e o do fim de cada um dos 12 meses anteriores. Vão na cópia de segurança.',
    'Só os recebe a entrada autorizada no servidor, porque a fonte só permite uso pessoal. Noutra entrada e na demonstração, o preço escreve-se à mão.',
    'Uma ação da BeOne na bolsa dos EUA é um certificado que vale 13 ações da empresa: o lucro por ação dela está multiplicado por 13, para se comparar com esse preço.',
    'Desdobramento entre o último relatório e o último fecho: o lucro e o dividendo por ação dividem-se pelo número de ações que cada uma passou a ser, e a página avisa. No gráfico do preço, os fechos anteriores também se dividem.',
    'O que o preço já pede: crescimento por ano = (1 + retorno que queres) × (preço por lucro de hoje ÷ preço por lucro daqui a 5 anos)^(1/5) − 1. Não é uma previsão: diz o que teria de acontecer.',
    'Lucro em 5 anos: crescimento por ano = (lucro do último ano fechado ÷ lucro de 5 anos antes)^(1/5) − 1. Não se mostra quando um dos dois anos deu prejuízo, nem quando a empresa separou um negócio pelo meio.',
    'Lado a lado: cada número é o da página dessa empresa. Com moedas diferentes, as vendas passam a euros ao mesmo câmbio do BCE. A barra é o lugar entre as maiores e, na dívida, conta ao contrário: mais cheia é dever menos. Um número em falta não tem barra nem lugar.',
    'Próximos resultados: o dia em que a empresa anunciou os do mesmo trimestre no ano anterior + 52 semanas. É uma estimativa. Nas 500 maiores, mais de 9 em cada 10 anúncios do último ano saíram a uma semana ou menos desse dia. Nas europeias conta o dia do relatório anual.',
    'Na página Aprender, os passos das contas e do preço voltam a abrir quando a empresa entrega contas até um dia mais recente do que o das que lá estavam ao marcá-los.',
    'No Calendário estão as datas das empresas que segues (as que têm preço ou nota tua) e, semana a semana, as de todas nos próximos 3 meses. A semana estimada foi a certa em 3 de cada 4 anúncios do último ano. Quando o dia passa e o anúncio ainda não chegou às contas, a página diz que já passou.',
    'A cor clara no gráfico marca os anos antes de uma correção de vendas acima de 5%, quase sempre porque a empresa separou ou vendeu um negócio.',
  ],
  limites: [
    'As empresas europeias só entregam contas anuais. Algumas americanas aparecem com meses de atraso nos dados da SEC, e a página avisa quando passam 200 dias.',
    'Cada empresa escolhe os nomes com que declara. Quando usa um que a página não conhece, o número falta: acontece mais na dívida e no investimento.',
    'A margem, a caixa livre e a dívida dependem do ramo: entre um supermercado e uma empresa de programas, a diferença diz mais do ramo do que das empresas.',
    'Empresas com vários tipos de ação, como a Visa ou a Berkshire Hathaway, podem não dar o lucro por ação num só número.',
    'Depois de a empresa trocar cada ação por várias, o lucro por ação só fica certo com o relatório seguinte: até lá é o da ação antiga. Com preços de fecho automáticos, a página já o acerta.',
    'O dia dos próximos resultados é estimado: a data certa está no site da empresa. Nas europeias faltam os resultados do trimestre e do semestre, que a SEC não separa das outras notícias. As datas não entram no ficheiro para o teu calendário, que não se atualiza sozinho.',
    'Num preço escrito por ti, a página confirma se faz sentido face ao lucro, não se está certo.',
    'O último fecho é o do dia útil anterior, e não o preço de agora. Nas europeias não há preço automático: o que se negoceia nos EUA é um certificado (ADR), que pode valer mais ou menos do que uma ação.',
    'O gráfico do preço não conta os dividendos. A fonte não regista todas as trocas de ações: quando as contas mostram uma que falta lá, o gráfico começa depois dela; quando o preço muda mais de 80% entre dois fechos, a página avisa.',
  ],
};
const empresasSec = (B) => `<section class="cs" data-acoes aria-labelledby="cs-empresas">
<div class="hh"><h2 id="cs-empresas" tabindex="-1">Empresas</h2><a class="cs-go" href="#empresas">Abrir Empresas</a></div>
<p class="cs-what">As contas de uma empresa, ano a ano, e o que o preço já pede ao lucro dela.</p>
<h3>Como se calcula</h3>${list(EMPRESAS.como)}
<h3>Limites</h3>${list(EMPRESAS.limites)}
<h3>Documentos consultados</h3>${docsDe(B, 'empresas')}
</section>`;
const docsDe = (B, id) => `<ul class="cs-docs">${B.itens.filter((x) => x.onde.includes(id)).map((x) => `<li>${fora(x)}</li>`).join('')}</ul>`;

// The page Descobrir, beside Empresas in dev.
const DESCOBRIR = {
  como: [
    'As contas e os preços de fecho são os da página Empresas. Entram só as 500 maiores cotadas nos EUA: as europeias ficam de fora, porque só entregam contas anuais e não têm preço automático.',
    'São cinco medidas: crescimento das vendas, margem líquida, caixa livre em cada 100 de vendas, dívida em anos de caixa livre, e preço por lucro ao último fecho. Um preço escrito por ti em Empresas não conta aqui, para que todas se comparem no mesmo dia.',
    'Lugar = a parte das empresas da lista que fica atrás, de 1% a 99%. Na dívida e no preço conta ao contrário: à frente é dever menos e custar menos vezes o lucro.',
    'Média = soma dos lugares × o que cada medida conta (0, 1, 2 ou 3) ÷ soma do que contam. A lista vai da média mais alta para a mais baixa e, em caso de empate, por ordem alfabética.',
    'Uma empresa a que falte um dos números em uso sai da lista, e a página diz quantas saíram e por que medida. Um número em falta nunca conta como zero.',
    'Uma empresa com prejuízo fica no fim no preço, porque não há lucro que o pague. Uma com dívida e sem caixa livre fica no fim na dívida.',
    'Bancos, seguradoras e corretoras ordenam-se à parte, com três medidas: crescimento, margem e preço. O lugar deles é, na mesma, entre as 500.',
    'O setor sai do código de atividade que a SEC guarda, em onze grupos. Alguns códigos são vagos, como o que junta a Visa, a Uber e a eBay: nesses casos, o setor foi escrito à mão, empresa a empresa.',
  ],
  limites: [
    'O lugar mede o ano que passou. Um lucro fora do normal, uma compra ou uma venda de um negócio mudam-no sem que a empresa tenha melhorado ou piorado: os avisos de cada linha são os da página Empresas.',
    'As medidas não são independentes: uma empresa com margem alta costuma ter também caixa livre alta, e conta duas vezes por isso.',
    'Nenhuma medida foi testada como forma de ganhar mais do que o mercado. A lista serve para escolher o que estudar.',
    'Num setor, o lugar continua a ser entre as 500, e não só entre as do setor.',
    'Uma empresa que entre na lista fica com o setor do código dela, que pode não ser o mais certo.',
  ],
};
const descobrirSec = (B) => `<section class="cs" data-acoes aria-labelledby="cs-descobrir">
<div class="hh"><h2 id="cs-descobrir" tabindex="-1">Descobrir</h2><a class="cs-go" href="#descobrir">Abrir Descobrir</a></div>
<p class="cs-what">As maiores empresas dos EUA, filtradas e ordenadas pelo que escolheres que conta.</p>
<h3>Como se calcula</h3>${list(DESCOBRIR.como)}
<h3>Limites</h3>${list(DESCOBRIR.limites)}
<h3>Documentos consultados</h3><p class="cs-src">Os da secção <button type="button" class="textbtn" data-cs="cs-empresas">Empresas</button> e mais este:</p>${docsDe(B, 'descobrir')}
</section>`;

// The page Mapa, beside the two above in dev.
const MAPA = {
  como: [
    'As contas e os preços de fecho são os da página Empresas. No mapa estão as 100 maiores pelo valor em bolsa, ou as 50 maiores num ecrã estreito; ao escolher um setor, todas as desse setor.',
    'Valor em bolsa = último preço de fecho × número de ações. O número de ações é o que a empresa declara na capa do último relatório. Quem só o declara por tipo de ação conta com a média do último período, já com as ações prometidas, por exemplo a empregados.',
    'Variação = último fecho ÷ fecho de comparação − 1. No dia: o dia útil anterior. No mês: o fim do mês anterior. Em 12 meses: o fecho mais antigo que o Folio guarda, no fim de um mês, há 11 a 12 meses. A página diz sempre as duas datas.',
    'Os preços de antes de um desdobramento dividem-se por ele. Quando as contas mostram uma troca de ações que a fonte dos preços não tem, a variação aparece como «n/d».',
    'Em conjunto: soma do valor em bolsa de hoje ÷ soma do valor que as mesmas empresas teriam ao preço de então, com as ações de hoje. As maiores pesam mais.',
    'As cores têm três forças para cada lado, com limites diferentes no dia, no mês e em 12 meses, à vista por baixo do mapa. As empresas que desceram têm também riscas, para não depender da cor.',
    'Na demonstração não há preços de fecho, porque a fonte só permite uso pessoal. O mapa faz-se só com as contas entregues ao regulador: o tamanho é o lucro dos últimos 12 meses e a cor é a variação das vendas face aos 12 anteriores, com limites de 5%, 15% e 30%. As contas noutra moeda passam a dólares.',
  ],
  limites: [
    'Na demonstração, o tamanho não é o peso da empresa num ETF: esse segue o valor em bolsa. As empresas sem lucro nesses 12 meses ficam de fora, e a página diz quais são.',
    'Não contam os dividendos.',
    'Uma empresa com vários tipos de ação conta toda ao preço do tipo que está na lista. Quando a média declarada é só a de um dos tipos, aparece mais pequena do que é: é o caso da Interactive Brokers.',
    'As que só dão as ações e o lucro por tipo, como a Berkshire Hathaway e a Visa, não têm tamanho e ficam fora do mapa. A página diz quais são.',
    'As ações mudam todos os dias, com compras de ações próprias e entregas a empregados: o número pode ter uns meses.',
  ],
};
const mapaSec = () => `<section class="cs" data-acoes aria-labelledby="cs-mapa">
<div class="hh"><h2 id="cs-mapa" tabindex="-1">Mapa</h2><a class="cs-go" href="#mapa">Abrir Mapa</a></div>
<p class="cs-what">O valor em bolsa das maiores empresas dos EUA e quanto subiram ou desceram.</p>
<h3>Como se calcula</h3>${list(MAPA.como)}
<h3>Limites</h3>${list(MAPA.limites)}
<h3>Documentos consultados</h3><p class="cs-src">Os da secção <button type="button" class="textbtn" data-cs="cs-empresas">Empresas</button>.</p>
</section>`;

// The chart of Posições that only dev has (dentro.js).
const dentroSec = () => `<section class="cs" data-acoes aria-labelledby="cs-dentro">
<div class="hh"><h2 id="cs-dentro" tabindex="-1">Por dentro dos ETF</h2><a class="cs-go" href="#posicoes">Abrir Posições</a></div>
<p class="cs-what">Quanto pesa cada ETF de ações, em que regiões investe e o que têm em comum dois a dois.</p>
<h3>Como se calcula</h3>${list([
    'Largura = valor do ETF ÷ valor de todos os teus ETF de ações. As ações de empresas e o defensivo não entram.',
    'As regiões e o que há em comum são os da secção Semelhanças: o peso dos EUA de cada ETF e, fora dos EUA, a divisão do índice que segue.',
    'Parte nos EUA = soma do valor de cada ETF × o seu peso dos EUA ÷ soma dos valores.',
  ])}
<h3>Limites</h3>${list(['É uma estimativa por regiões, e não a lista das empresas de cada fundo.', 'Um ETF com um índice que o Folio não conhece aparece sem regiões e fica fora das contas.'])}
</section>`;

// The page Radar de Fundos, beside the ones above in dev.
const RADAR = {
  como: [
    'As posições são as que cada fundo declara à SEC todos os trimestres, no formulário 13F. São lidas de novo todas as semanas, ao domingo. Um relatório só conta se vierem todas as linhas e se a soma bater com o total que o próprio fundo declara, com uma tolerância de 0,1%.',
    'Peso = valor da posição ÷ soma das ações que o fundo declara. As opções e a dívida que pode passar a ações ficam à parte.',
    'Movimento = número de ações agora ÷ número de ações no trimestre anterior − 1. Menos de 1% para qualquer lado é «Manteve». O peso não serve para isto: muda quando muda o preço, sem o fundo comprar nem vender.',
    'Desdobramentos: quando as contas da empresa mostram um e o preço mudou na mesma proporção, as ações antigas acertam-se antes de comparar. Quando o preço mudou muito e não se sabe se foi por isso, a página diz só «Reforçou» ou «Reduziu», ou «Por confirmar» se nem isso for certo.',
    'A regra manda declarar em dólares, mas há fundos que ainda declaram em milhares. O Folio percebe-o pelo preço de cada ação, comparado com o dos outros fundos no mesmo dia, e acerta o valor.',
    'As correções entregues mais tarde entram: umas substituem o relatório, outras acrescentam posições.',
    'O símbolo de cada ação vem do OpenFIGI, que só recebe o código dela. As duas classes de ações da Alphabet e da Fox contam juntas.',
    'Em mais do que um fundo: entre os que segues, se forem dois ou mais; se não, entre todos. Só entram os que já entregaram o último trimestre.',
    'Na página Empresas, cada fundo conta com o último trimestre que entregou. Fica de fora o que tenha dois ou mais trimestres de atraso face aos outros.',
  ],
  limites: [
    'É a carteira no último dia do trimestre, e o fundo tem 45 dias para a entregar.',
    'Só estão as ações e opções compradas que se negoceiam nos EUA. Não estão o dinheiro parado, as apostas na descida, nem as ações só cotadas noutros países.',
    'Um fundo pode deixar de fora uma posição com menos de 10.000 ações e de 200.000 dólares, ou pedir sigilo para outra. Por isso a página diz «Já não aparece», e não «Vendeu».',
    'A lista de fundos foi escolhida à mão, entre gestoras conhecidas com poucas posições. Não é uma recomendação nem diz quem ganhou mais.',
  ],
};
const radarSec = (B) => `<section class="cs" data-acoes aria-labelledby="cs-radar">
<div class="hh"><h2 id="cs-radar" tabindex="-1">Radar de Fundos</h2><a class="cs-go" href="#radar">Abrir Radar de Fundos</a></div>
<p class="cs-what">O que alguns fundos conhecidos declaram ter, e o que mudou num trimestre.</p>
<h3>Como se calcula</h3>${list(RADAR.como)}
<h3>Limites</h3>${list(RADAR.limites)}
<h3>Documentos consultados</h3><p class="cs-src">Os da secção <button type="button" class="textbtn" data-cs="cs-empresas">Empresas</button> e mais estes:</p>${docsDe(B, 'radar')}
</section>`;

function fonte(x) {
  return `<article class="fonte" aria-labelledby="cf-${x.id}">
<h3 id="cf-${x.id}" tabindex="-1">${esc(x.nome)}</h3>
<dl class="cs-dl">
<div><dt>O que dá ao Folio</dt><dd>${esc(x.da)}</dd></div>
<div><dt>Quem é</dt><dd>${esc(x.quem)}</dd></div>
<div><dt>Porque é fiável</dt><dd>${esc(x.fiavel)}</dd></div>
<div><dt>Limites</dt><dd>${list(x.limites)}</dd></div>
<div><dt>Quantas vezes o Folio pede</dt><dd>${esc(x.uso)}</dd></div>
</dl></article>`;
}

// The bibliography: each entry with its link, who wrote it, what it supports, the sections that use it and the day its
// address was last opened.
function grupo(g, secoes) {
  const nome = (id) => { const s = secoes.find((x) => x.id === id); return `<a href="#calculos/${id}">${esc(s ? s.titulo : id)}</a>`; };
  return `<section aria-labelledby="cb-${g.id}"><h3 class="bib-t" id="cb-${g.id}">${esc(g.titulo)}</h3><p class="cs-what">${esc(g.intro)}</p>
<dl class="cs-dl bib">${g.itens.map((x) => `<div><dt>${fora(x)}<span>${esc(x.quem)}</span></dt><dd>${esc(x.da)}<span>Usado em: ${x.onde.map(nome).join(', ')}. ${x.aberto ? 'Aberto a ' + dt(x.aberto) + '.' : '<b>Por conferir.</b>'}${x.nota ? ' ' + esc(x.nota) : ''}</span></dd></div>`).join('')}</dl></section>`;
}

// empresas: whether this page has the pages Descobrir, Mapa, Empresas and Radar de Fundos.
export function renderCalculos(el, vm, empresas = false) {
  const toc = [['cs-palavras', 'Palavras usadas']].concat(vm.secoes.map((s) => ['cs-' + s.id, s.titulo]), [['cs-acoes', 'Ações de empresas']], empresas ? [['cs-dentro', 'Por dentro dos ETF'], ['cs-descobrir', 'Descobrir'], ['cs-mapa', 'Mapa'], ['cs-empresas', 'Empresas'], ['cs-radar', 'Radar de Fundos']] : [], [['cs-fontes', 'As fontes e os seus limites'], ['cs-bibliografia', 'Bibliografia']]);
  const nDocs = vm.bibliografia.reduce((n, g) => n + g.itens.length, 0);
  el.innerHTML = `<div data-nomask>
<section class="cs first" aria-labelledby="cs-ideias">
<h2 id="cs-ideias" tabindex="-1">Para começar</h2>
${list([
    'As contas são feitas neste navegador, no teu computador ou telemóvel. Os teus números ficam aqui.',
    'Quase tudo parte do extrato de transações da Trade Republic: compras, vendas, depósitos, levantamentos, juros e dividendos.',
    'O que o extrato não tem (os preços de hoje e do passado, a inflação, os dados dos ETF) vem do servidor da página, que o pede a fontes públicas. O servidor recebe os ISIN e os símbolos de bolsa dos fundos, nunca quantidades nem valores.',
    'Só as entradas autorizadas no servidor recebem esses dados, porque as fontes dos preços só permitem uso pessoal. Numa entrada sem acesso, escreves os preços em Dados.',
    'O que é uma escolha tua (perfil, plano, fundo de emergência, cenários) escreves no perfil ou em Dados. O Folio não o adivinha.',
    'As contas de impostos usam as taxas da residência fiscal que escolhes em Dados: Portugal continental, Açores ou Madeira. Sem escolha, as do continente. Quem reside noutro país segue outras regras, que o Folio não conhece.',
    'Nada aqui é segredo: cada regra de impostos tem o artigo da lei, e cada dado tem a fonte, com a ligação para a página oficial. São ' + nDocs + ' documentos, todos na Bibliografia, no fim.',
    'Os exemplos usam a carteira fictícia da demonstração, calculada hoje (' + vm.hoje + ') com as mesmas contas que a tua.',
  ])}${empresas ? '<p class="fine" data-acoes>A carteira dos exemplos é só de ETF e dinheiro: não tem a ação da Apple que a demonstração mostra.</p>' : ''}
<nav class="cs-toc" aria-label="Nesta página"><h3>Nesta página</h3><ol>${toc.map(([id, t]) => `<li${['cs-acoes', 'cs-dentro', 'cs-descobrir', 'cs-mapa', 'cs-empresas', 'cs-radar'].includes(id) ? ' data-acoes' : ''}><button type="button" class="textbtn" data-cs="${id}">${esc(t)}</button></li>`).join('')}</ol></nav>
</section>
<section class="cs" aria-labelledby="cs-palavras">
<h2 id="cs-palavras" tabindex="-1">Palavras usadas</h2>
<dl class="cs-words">${vm.palavras.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
</section>
${vm.secoes.map((s) => secao(s, vm.fontes)).join('')}${acoesSec()}${empresas ? dentroSec() + descobrirSec(BIB_EMPRESAS) + mapaSec() + empresasSec(BIB_EMPRESAS) + radarSec(BIB_EMPRESAS) : ''}
<section class="cs" aria-labelledby="cs-fontes">
<h2 id="cs-fontes" tabindex="-1">As fontes e os seus limites</h2>
<p class="cs-what">De onde vem cada dado, porque se pode confiar nele e o que o limita. Limites verificados nas páginas de cada fonte a ${esc(vm.verificado)}; podem mudar.</p>
${table(['Fonte', 'Limite', 'Quantas vezes o Folio pede'], vm.fontes.map((x) => [x.nome, x.limite, x.uso]), 'cs-t cs-sum', false)}
<div class="fontes">${vm.fontes.map(fonte).join('')}</div>
</section>
<section class="cs" aria-labelledby="cs-bibliografia">
<h2 id="cs-bibliografia" tabindex="-1">Bibliografia</h2>
<p class="cs-what">Os ${nDocs} documentos consultados para construir o Folio: o que cada um sustenta, em que secção e quando foi aberto pela última vez. As ligações abrem o site da fonte num separador novo; o Folio nunca lhes pede nada sozinho.</p>
${vm.bibliografia.map((g) => grupo(g, vm.secoes)).join('\n')}${empresas ? `<div data-acoes>${grupo(BIB_EMPRESAS, [{ id: 'empresas', titulo: 'Empresas' }, { id: 'descobrir', titulo: 'Descobrir' }, { id: 'radar', titulo: 'Radar de Fundos' }])}</div>` : ''}
</section>
</div>`;
}

// Draws the page once (it does not depend on the user's data) and moves to a part of it from the list at the top, with
// buttons that scroll smoothly. The sections also have an address, #calculos/<id>, that the other pages link to (main.js).
export function mountCalculos(el, now = new Date()) {
  renderCalculos(el, calcVM(now), !!document.getElementById('empresas'));
  el.addEventListener('click', (e) => {
    const b = e.target.closest('[data-cs]');
    if (!b) return;
    const h = el.querySelector('#' + b.dataset.cs);
    if (!h) return;
    h.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    h.focus({ preventScroll: true });
  });
}
