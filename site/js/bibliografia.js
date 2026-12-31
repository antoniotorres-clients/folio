// The bibliography of the "Ficha Técnica" page (calculos.js): every law, official instruction, technical document and
// article read to build the pages, with what each one supports and where. Only addresses the visitor may click: nothing
// here is ever asked for by the page (tests/smoke.mjs allows the sources' addresses in this file alone, and checks it
// makes no request and holds no key).
// onde: ids of the sections of calculos.js. aberto: the last day the address was opened and answered; null when it did
// not open that day, and then nota says so. A new source, or one read again, changes its entry here.
const A = '2026-12-21';
const PF = 'https://info.portaldasfinancas.gov.pt/pt/';
const FISCAL = PF + 'informacao_fiscal/';
const DIPLOMAS = FISCAL + 'legislacao/diplomas_legislativos/Documents/';
const OFICIOS = FISCAL + 'legislacao/instrucoes_administrativas/Documents/';
const PIV = FISCAL + 'informacoes_vinculativas/rendimento/cirs/Documents/';
const IMPRESSOS = PF + 'apoio_contribuinte/modelos_formularios/irs/Documents/';
const FTSE = 'https://research.ftserussell.com/Analytics/FactSheets/Home/DownloadSingleIssue?isManual=False&issueName=';

const F = ['fiscalidade'];
// An article of the Código do IRS: its number as written, the page's name in the Portal, what it supports and where.
const cirs = (n, pagina, da, onde = F) => ({ id: 'cirs-' + pagina, nome: 'Artigo ' + n + ' do Código do IRS', quem: 'Autoridade Tributária, Portal das Finanças', url: FISCAL + 'codigos_tributarios/cirs_rep/Pages/irs' + pagina + '.aspx', da, onde, aberto: A });
const doc = (id, nome, quem, url, da, onde, mais = {}) => ({ id, nome, quem, url, da, onde, aberto: A, ...mais });

export const BIBLIOGRAFIA = [
  {
    id: 'cirs', titulo: 'Código do IRS, artigo a artigo',
    intro: 'O texto da lei, tal como a Autoridade Tributária o publica no Portal das Finanças. É a base de tudo o que o Folio diz sobre impostos.',
    itens: [
      cirs('5.º', '5', 'Os juros e os dividendos são rendimentos de capitais (categoria E).'),
      cirs('9.º', '9', 'As mais-valias são incrementos patrimoniais (categoria G).'),
      cirs('10.º', '10', 'N.º 1, alínea b): o ganho na venda de fundos e de outros valores mobiliários é uma mais-valia. Alíneas e), f) e g): os derivados, os warrants e os certificados, sem a parte isenta pela antiguidade.'),
      cirs('12.º-B', '12b', 'IRS Jovem: um dos regimes que a comparação do englobamento não conta.'),
      cirs('18.º', '18', 'N.º 1, alínea i): quando a mais-valia conta como obtida em Portugal. Decide entre o Anexo G e o Anexo J.'),
      cirs('22.º', '22', 'N.os 3 e 5: escolher o englobamento obriga a juntar todos os rendimentos da mesma categoria.'),
      cirs('40.º-A', '40a', 'Os lucros que, com englobamento, contam só por metade. Consultado para os dividendos; o Folio não faz essa conta.'),
      cirs('43.º', '43', 'N.º 1: o saldo do ano. N.º 5: a parte isenta de 10%, 20% e 30% pela antiguidade, só para valores mobiliários admitidos à negociação e fundos abertos. N.os 8 e 9: vendem-se primeiro as unidades mais antigas (FIFO), em cada instituição.', ['posicoes', 'semelhancas', 'projecao', 'calendario', 'fiscalidade']),
      cirs('44.º', '44', 'O valor de realização: o que conta como valor de venda.'),
      cirs('48.º', '48', 'O valor de aquisição: o que conta como custo.'),
      cirs('50.º', '50', 'A correção monetária do custo depois de 24 meses, que as contas do Folio não incluem.'),
      cirs('51.º', '51', 'N.º 1, alínea b): as despesas de compra e de venda entram na conta.'),
      cirs('55.º', '55', 'N.º 1, alínea d): uma menos-valia só passa para os 5 anos seguintes com o englobamento.', ['semelhancas', 'fiscalidade']),
      cirs('60.º', '60', 'N.º 1: a declaração entrega-se de 1 de abril a 30 de junho.', ['semelhancas', 'calendario', 'fiscalidade']),
      cirs('68.º', '68', 'N.º 1: os escalões e as taxas de 2026.'),
      cirs('68.º-A', '68a', 'A taxa adicional de solidariedade, acima de 80.000 €.'),
      cirs('69.º', '69', 'A declaração conjunta: o rendimento do casal divide-se por dois.'),
      cirs('70.º', '70', 'O mínimo de existência, que a comparação do englobamento não conta.'),
      cirs('71.º', '71', 'N.º 1: os 28% retidos sobre os juros e os dividendos pagos em Portugal.', ['projecao', 'fiscalidade']),
      cirs('72.º', '72', 'N.º 1: a taxa de 28% sobre as mais-valias. N.º 13: a escolha do englobamento. N.º 14: quando é obrigatório, nos títulos detidos há menos de 365 dias.', ['semelhancas', 'projecao', 'calendario', 'fiscalidade']),
      cirs('78.º', '78', 'As deduções à coleta, que a comparação do englobamento não conta.'),
      cirs('97.º', '97', 'N.º 1, alínea a): o imposto paga-se até 31 de agosto.', ['semelhancas', 'fiscalidade']),
      cirs('101.º', '101', 'As retenções na fonte: a lei não prevê nenhuma sobre as mais-valias.', ['semelhancas', 'fiscalidade']),
      cirs('119.º', '119', 'O que quem paga rendimentos tem de comunicar à Autoridade Tributária.'),
      cirs('124.º', '124', 'A comunicação das operações com valores mobiliários à Autoridade Tributária, pelas instituições financeiras.'),
    ],
  },
  {
    id: 'at', titulo: 'Leis, impressos e instruções oficiais',
    intro: 'As leis que mudaram o Código, os impressos da declaração e o que a Autoridade Tributária (AT) escreveu sobre eles.',
    itens: [
      doc('lei31', 'Lei n.º 31/2024, de 28 de junho', 'Assembleia da República', DIPLOMAS + 'Lei_31_2024.pdf', 'Criou a parte isenta da mais-valia pela antiguidade: 10%, 20% e 30%.', ['calendario', 'fiscalidade']),
      doc('dl212', 'Decreto-Lei n.º 212/2026, de 4 de novembro', 'Governo', DIPLOMAS + 'decreto-lei-212-2026.pdf', 'Os escalões de IRS de 2026 que o Folio usa.', F),
      doc('dl212dr', 'Decreto-Lei n.º 212/2026, no Diário da República', 'Imprensa Nacional', 'https://files.diariodarepublica.pt/1s/2026/11/21400/0000500006.pdf', 'A publicação oficial do mesmo diploma.', F),
      doc('port104', 'Portaria n.º 104/2026/1, de 5 de março', 'Governo', DIPLOMAS + 'portaria-104-2026-1.pdf', 'Aprova os impressos da declaração Modelo 3: os campos das linhas para o IRS seguem-nos.', F),
      doc('of20291', 'Ofício Circulado n.º 20291/2026, de 17 de março', 'Autoridade Tributária', OFICIOS + 'Oficio-circulado-20291-2026.pdf', 'As instruções da AT para a Modelo 3 a partir de 2026.', F),
      doc('of20278', 'Ofício Circulado n.º 20278/2025', 'Autoridade Tributária', OFICIOS + 'Oficio_circulado_20278_2025.pdf', 'As instruções da AT do ano anterior, para comparar o que mudou nos impressos.', F),
      doc('anexog', 'Anexo G da Modelo 3, com instruções', 'Autoridade Tributária', IMPRESSOS + 'Mod_3_anexo_G.pdf', 'Quadro 9 e código G22: as vendas feitas pela sucursal portuguesa.', F),
      doc('anexoj', 'Anexo J da Modelo 3, com instruções', 'Autoridade Tributária', IMPRESSOS + 'Mod_3_anexo_J.pdf', 'Quadro 9.2A e código G20 (vendas), quadro 8A e código E21 (juros), quadro 11 (contas no estrangeiro).', F),
      doc('guiaat', 'Guia «Tributação de produtos financeiros em sede de IRS»', 'Autoridade Tributária, outubro de 2023', PF + 'apoio_contribuinte/Guias/Documents/Guia_Fiscal_produtos_financeiros.pdf', 'Como a AT explica o IRS dos juros, dos dividendos e dos fundos. É anterior à Lei n.º 31/2024.', F),
      doc('taxas26', 'Folheto «Sistema Fiscal Português: taxas aplicáveis, 2026»', 'Autoridade Tributária', PF + 'apoio_contribuinte/Folhetos_informativos/Documents/SFP-Taxas-2026.pdf', 'Nos Açores, as taxas do IRS são 30% mais baixas, também as especiais e as liberatórias: 19,6% em vez de 28%.', ['projecao', 'fiscalidade']),
      doc('piv25858', 'Informação vinculativa n.º 25858, de 20/05/2024', 'Autoridade Tributária', PIV + 'PIV_25858.pdf', 'A redução de 30% a quem reside nos Açores, aplicada a uma taxa de 28% sobre juros.', ['projecao', 'fiscalidade']),
      doc('madeira', 'Boletim da AT da Madeira, janeiro de 2026', 'Autoridade Tributária e Assuntos Fiscais da Madeira', 'https://at.madeira.gov.pt/Ficheiros/NL/AFJaneiro2026.pdf', 'Na Madeira, em 2026, os escalões e as taxas liberatórias (juros e dividendos retidos em Portugal) são 30% mais baixos do que no continente.', ['projecao', 'fiscalidade']),
      doc('dlr6m', 'Decreto Legislativo Regional n.º 6/2024/M, de 29 de julho', 'Assembleia Legislativa da Madeira', FISCAL + 'legislacao/outros_diplomas/Documents/Decreto_Legislativo_Regional_6_2024_M.pdf', 'Artigo 18.º: na Madeira, as taxas retidas do artigo 71.º do Código baixam 30%, desde 1 de janeiro de 2025, e as restantes ficam como no Código. Por isso as mais-valias pagam 28%.', ['projecao', 'fiscalidade']),
      doc('dlr17m', 'Decreto Legislativo Regional n.º 17/2026/M, de 5 de novembro', 'Assembleia Legislativa da Madeira', FISCAL + 'legislacao/outros_diplomas/Documents/decreto-legislativo-regional-17-2026-m.pdf', 'Os escalões de IRS da Madeira em 2026.', F),
      doc('regras21', 'Regras de liquidação do IRS de 2021, residentes', 'Autoridade Tributária', PF + 'apoio_contribuinte/Manuais/Documents/Regras_Liquidacao_IRS_2021_Residentes.pdf', 'A taxa adicional de solidariedade é a mesma no continente e nas regiões autónomas (nota 36-A).', F),
      doc('piv25182', 'Informação vinculativa n.º 25182, de 24/05/2024', 'Autoridade Tributária', PIV + 'PIV_25182.pdf', 'Como a AT aplica o englobamento obrigatório do artigo 72.º.', F),
      doc('piv29146', 'Informação vinculativa n.º 29146, de 19/05/2026', 'Autoridade Tributária', PIV + 'PIV_29146.pdf', 'Como a AT trata as menos-valias que passam para os anos seguintes (artigo 55.º).', F),
    ],
  },
  {
    id: 'dados', titulo: 'Documentação das fontes dos dados',
    intro: 'As páginas onde cada fonte diz o que os dados são, que limites têm e o que se pode fazer com eles. Os resumos estão em «As fontes e os seus limites».',
    itens: [
      doc('eod-preco', 'EODHD: planos e preços', 'EODHD', 'https://eodhd.com/pricing', 'Plano gratuito: 20 pedidos por dia, 20 por minuto e 500 de boas-vindas.', ['atualizar', 'evolucao']),
      doc('eod-lim', 'EODHD: limites da API', 'EODHD', 'https://eodhd.com/financial-apis/api-limits', 'Quanto custa cada pedido e a que horas o contador volta a zero.', ['atualizar']),
      doc('eod-live', 'EODHD: cotações com atraso', 'EODHD', 'https://eodhd.com/financial-apis/live-realtime-stocks-api', 'As cotações chegam com 15 a 20 minutos de atraso.', ['atualizar', 'resumo', 'posicoes', 'risco']),
      doc('eod-hist', 'EODHD: fechos históricos', 'EODHD', 'https://eodhd.com/financial-apis/api-for-historical-data-and-volumes', 'Os fechos mensais da Evolução e o ano de histórico do plano gratuito.', ['evolucao']),
      doc('eod-orig', 'EODHD: de onde vêm os dados', 'EODHD', 'https://eodhd.com/financial-apis/our-data-sources-and-data-partners', 'Os dados europeus vêm da Cboe Europe; parte dos preços atrasados vem de criadores de mercado.', ['atualizar']),
      doc('eod-termos', 'EODHD: termos de uso', 'EODHD', 'https://eodhd.com/financial-apis/terms-conditions', 'Uso pessoal, sem partilhar os dados: por isso só as entradas autorizadas os recebem.', ['atualizar']),
      doc('eod-lic', 'EODHD: licença pessoal e comercial', 'EODHD', 'https://eodhd.com/financial-apis/commercial-vs-personal-license-use', 'O que separa o uso pessoal do comercial.', ['atualizar']),
      doc('bce-api', 'Portal de dados do BCE: como pedir dados', 'Banco Central Europeu', 'https://data.ecb.europa.eu/help/api/data', 'Como o Folio lê a taxa de depósito.', ['atualizar']),
      doc('bce-ger', 'Portal de dados do BCE: apresentação', 'Banco Central Europeu', 'https://data.ecb.europa.eu/help/api/overview', 'O serviço público de dados do BCE e as suas regras.', ['atualizar']),
      doc('bce-serie', 'Taxa de depósito do BCE, a série', 'Banco Central Europeu', 'https://data.ecb.europa.eu/data/datasets/FM/FM.D.U2.EUR.4F.KR.DFR.LEV', 'A série que o Folio lê, dia a dia.', ['atualizar']),
      doc('bce-taxas', 'Taxas de juro do BCE', 'Banco Central Europeu', 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/key_ecb_interest_rates/html/index.en.html', 'O que é a taxa de depósito e quem a decide.', ['atualizar', 'historico']),
      doc('bce-2', 'O objetivo de inflação de 2%', 'Banco Central Europeu', 'https://www.ecb.europa.eu/mopo/strategy/pricestab/html/index.en.html', 'Os 2% por ano com que o Folio passa valores futuros a euros de hoje.', ['projecao', 'fiscalidade']),
      doc('av-doc', 'Alpha Vantage: documentação', 'Alpha Vantage', 'https://www.alphavantage.co/documentation/', 'Os fechos semanais ajustados aos dividendos.', ['recomendacoes']),
      doc('av-lim', 'Alpha Vantage: limites da chave gratuita', 'Alpha Vantage', 'https://www.alphavantage.co/support/', '25 pedidos por dia.', ['recomendacoes']),
      doc('av-termos', 'Alpha Vantage: termos de uso', 'Alpha Vantage', 'https://www.alphavantage.co/terms_of_service/', 'Uso pessoal e não comercial; dados sem garantia.', ['recomendacoes']),
      doc('av-prem', 'Alpha Vantage: planos pagos', 'Alpha Vantage', 'https://www.alphavantage.co/premium/', 'O que o plano gratuito não inclui.', ['recomendacoes']),
      doc('curvo-faq', 'Curvo Backtest: perguntas frequentes', 'Curvo', 'https://curvo.eu/backtest/en/faq', 'Dados mensais, dividendos reinvestidos, índices antes de o fundo existir.', ['historico', 'perfil', 'evolucao']),
      doc('curvo-prog', 'Curvo Backtest: acesso para programas', 'Curvo', 'https://curvo.eu/backtest/en/use-mcp-with-ai', 'O serviço aberto a que o servidor do Folio pede as séries mensais.', ['historico', 'perfil', 'evolucao']),
      doc('curvo-sede', 'Curvo Backtest: política de privacidade', 'Curvo B.V.', 'https://curvo.eu/backtest/en/privacy-policy', 'A sede da empresa, em Amsterdão.', ['historico']),
      doc('curvo-sobre', 'Curvo: quem é', 'Curvo', 'https://curvo.eu/about', 'A Curvo é uma marca da NNEK, autorizada pela AFM.', ['historico']),
      doc('es-api', 'Eurostat: acesso aos dados', 'Eurostat', 'https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-introduction', 'O serviço é gratuito e aberto.', ['historico']),
      doc('es-dir', 'Eurostat: reutilização dos dados', 'Eurostat', 'https://ec.europa.eu/eurostat/web/main/help/copyright-notice', 'Os dados podem ser reutilizados, com indicação da fonte.', ['historico']),
      doc('es-hicp', 'Inflação de Portugal: HICP (prc_hicp_minr)', 'Eurostat', 'https://ec.europa.eu/eurostat/databrowser/view/prc_hicp_minr/default/table?lang=en', 'O índice de preços total, 2015 = 100, com que se descontam os retornos.', ['historico']),
      doc('es-eonia', 'Taxas do mercado monetário (irt_st_m)', 'Eurostat', 'https://ec.europa.eu/eurostat/databrowser/view/irt_st_m/default/table?lang=en', 'A taxa a um dia da área do euro (EONIA), de 01/1999 a 01/2003: o monetário antes de haver fundos.', ['historico', 'perfil']),
      doc('xetra-lista', 'Lista de ETF negociados no Xetra', 'Deutsche Börse', 'https://www.cashmarket.deutsche-boerse.com/cash-en/Data-Tech/statistics/etf-etp-statistics/etp-list', 'O custo, a política de dividendos, a réplica e o símbolo de cada ETF.', ['recomendacoes']),
      doc('justetf', 'justETF', 'justETF GmbH', 'https://www.justetf.com/en/', 'O peso dos EUA e o TER dos ETF conhecidos, copiados à mão a 26/11/2026, e as fichas da base de Recomendações.', ['resumo', 'posicoes', 'semelhancas', 'risco', 'recomendacoes'], { aberto: '2026-11-26' }),
      doc('justetf-termos', 'justETF: termos e condições', 'justETF GmbH', 'https://www.justetf.com/documents/justETF_general_terms_and_conditions.pdf', 'Os pedidos automáticos são proibidos: o Folio nunca consulta o justETF.', ['recomendacoes']),
      doc('cf-w', 'Cloudflare Workers: limites', 'Cloudflare', 'https://developers.cloudflare.com/workers/platform/limits/', '100.000 pedidos por dia e 10 milissegundos por pedido no plano gratuito.', ['atualizar']),
      doc('cf-kv', 'Cloudflare KV: limites', 'Cloudflare', 'https://developers.cloudflare.com/kv/platform/limits/', '100.000 leituras e 1.000 escritas por dia.', ['atualizar']),
      doc('cf-cron', 'Cloudflare: tarefas agendadas', 'Cloudflare', 'https://developers.cloudflare.com/workers/configuration/cron-triggers/', 'A tarefa de hora a hora que renova os dados de referência.', ['atualizar', 'historico', 'recomendacoes']),
    ],
  },
  {
    id: 'indices', titulo: 'Índices e custos dos fundos',
    intro: 'As fichas de quem calcula os índices e os avisos das gestoras.',
    itens: [
      doc('ftse-aw', 'Ficha do índice FTSE All-World', 'FTSE Russell, dados de 30/11/2026', FTSE + 'AWORLDS', 'O peso de cada país: EUA 62,73%, Europa 13,6%. Confere a ordem de grandeza da repartição por regiões.', ['resumo', 'semelhancas', 'evolucao']),
      doc('ftse-dev', 'Ficha do índice FTSE Developed', 'FTSE Russell, dados de 30/11/2026', FTSE + 'AWD', 'O mesmo para os países desenvolvidos: EUA 69,57%. A FTSE conta a Coreia do Sul como país desenvolvido.', ['semelhancas']),
      doc('msci', 'Ficha do índice MSCI World', 'MSCI, dados de 30/11/2026', 'https://www.msci.com/indexes/index/990100/msci-world-index', 'O peso de cada país: EUA 72,8%, Japão 5,7%, Reino Unido 3,5%, Canadá 3,4%, Suíça 2,4%. Confere a repartição arredondada do mundo desenvolvido.', ['resumo', 'semelhancas']),
      doc('msci-scr', 'Ficha do índice MSCI World Screened', 'MSCI, dados de 30/11/2026', 'https://www.msci.com/documents/10199/255599/msci-world-screened-index-eur-net.pdf', 'Um índice parecido com o MSCI World, mas não o mesmo: serviu para conferir a ordem de grandeza dos retornos em euros.', ['historico']),
      doc('vanguard', 'Aviso da descida do custo do VWCE', 'Vanguard', 'https://www.ch.vanguard/en/private-investor/insights/we-are-lowering-fees-on-one-of-our-most-popular-etfs', 'O TER do Vanguard FTSE All-World passou de 0,19% para 0,14% a 28/07/2026.', ['posicoes', 'semelhancas']),
      doc('dws', 'Aviso da descida do custo de cinco ETF Xtrackers', 'Xtrackers (DWS), em vigor desde 01/07/2025', 'https://etf.deutsche-am.com/en-gb/about-us/press-releases/dws-reduces-fees-for-five-xtrackers-etfs/', 'O TER do Xtrackers MSCI World passou de 0,19% para 0,12%.', ['posicoes', 'recomendacoes'], { nota: 'O site pede primeiro o país e a aceitação dos seus termos.' }),
    ],
  },
  {
    id: 'instituicoes', titulo: 'Trade Republic, supervisores e calendário',
    intro: 'Quem guarda o teu dinheiro, quem vigia essas empresas e como importar as datas.',
    itens: [
      doc('tr-pt', 'Trade Republic em Portugal', 'Trade Republic', 'https://traderepublic.com/pt-pt', 'O banco, a conta e a oferta em Portugal.', ['extrato']),
      doc('tr-suc', 'Comunicado da abertura da sucursal em Portugal', 'Trade Republic, 16/07/2026', 'https://assets.traderepublic.com/assets/files/Press_Release_Portugal_PT_EN.pdf', 'A sucursal portuguesa, o IBAN português, a supervisão pela BaFin e pelo Deutsche Bundesbank e onde fica o dinheiro da conta: em bancos parceiros e, em parte, em fundos de liquidez.', ['extrato', 'fiscalidade']),
      doc('tr-dep', 'Folha de informação ao depositante', 'Trade Republic', 'https://assets.traderepublic.com/assets/files/TradeRepublic_DepositorInformationSheet.pdf', 'A garantia de 100.000 € por depositante e por banco.', ['extrato', 'recomendacoes']),
      doc('tr-preco', 'Preçário da Trade Republic', 'Trade Republic', 'https://traderepublic.com/pt-pt?openModal=pricing-scheme', 'Ordem: 1 €, ou 2 € com Preço Direto. Planos de investimento: gratuitos. À comissão pode acrescer o Imposto do Selo, de 4%.', ['extrato', 'posicoes', 'semelhancas', 'plano', 'fiscalidade']),
      doc('tr-ordem', 'Comunicado do «Melhor Preço» e do «Preço Direto»', 'Trade Republic, 02/07/2026', 'https://assets.traderepublic.com/assets/files/PressRelease_Webtrading_PT_PT_2.pdf', 'O custo de 1 € por ordem, e de 2 € quando se escolhe a bolsa. Sem escolha, a ordem é executada ao melhor preço entre várias bolsas.', ['atualizar', 'semelhancas', 'plano', 'fiscalidade']),
      doc('bafin', 'Garantia de depósitos', 'BaFin, o supervisor alemão', 'https://kontenvergleich.bafin.de/en/glossary/deposit-protection', 'A mesma garantia, explicada pelo supervisor.', ['extrato']),
      doc('afm', 'Registos da AFM', 'AFM, o supervisor dos mercados nos Países Baixos', 'https://www.afm.nl/en/sector/registers', 'Onde se confirma a autorização da NNEK, a empresa da Curvo.', ['historico']),
      doc('cboe', 'Cboe Europe', 'Cboe', 'https://markets.cboe.com/europe/equities/overview/', 'A bolsa de onde o EODHD recebe os dados europeus.', ['atualizar']),
      doc('gcal-imp', 'Importar eventos para o Google Calendar', 'Google', 'https://support.google.com/calendar/answer/37118?hl=pt-PT&co=GENIE.Platform%3DDesktop', 'Os passos para importar o ficheiro .ics.', ['calendario']),
      doc('gcal-novo', 'Criar um calendário no Google Calendar', 'Google', 'https://support.google.com/calendar/answer/37100?hl=pt-PT&co=GENIE.Platform%3DDesktop', 'Como ter as datas num calendário à parte.', ['calendario']),
    ],
  },
  {
    id: 'confirmacao', titulo: 'Consultadas para confirmação',
    intro: 'Guias, imprensa e projetos de outras pessoas. Não são a lei: serviram para confirmar a leitura dela e do extrato. Só os escalões de 2027, enquanto não saírem no Diário da República, vêm daqui.',
    itens: [
      doc('occ', 'Guia prático «Mais-valias mobiliárias e rendimentos de capitais»', 'Ordem dos Contabilistas Certificados, abril de 2025', 'https://www.occ.pt/sites/default/files/public/2025-04/Guia_Pratico_MAIS-VALIASMd2.pdf', 'Anexo G ou Anexo J, e os códigos de cada operação. O guia usa também os códigos G01 e G90 para os ETF.', F),
      doc('easytax', 'Mais e menos-valias mobiliárias: entre a letra da lei e a aplicação prática', 'EasyTax, Jornal Económico, 14/01/2026', 'https://easytax.jornaleconomico.pt/easytax/mais-e-menos-valias-mobiliarias-entre-a-letra-da-lei-e-a-aplicacao-pratica/', 'A parte isenta pela antiguidade também nos fundos estrangeiros.', F),
      doc('acad-j', 'Anexo J do IRS: como preencher', 'Academia das Finanças', 'https://academiafinancas.com/anexo-j-irs-como-preencher/', 'O quadro 9.2A e o código G20 num ETF irlandês.', F),
      doc('acad-g', 'Anexo G do IRS: ações e ETF', 'Academia das Finanças', 'https://academiafinancas.com/anexo-g-irs-mais-valias-acoes-etfs/', 'O quadro 9 e os códigos G01 e G22.', F),
      doc('onefin', 'Anexo G: declarar mais-valias', 'OneFinance', 'https://onefinance.pt/irs/anexo-g/', 'A leitura contrária, que manda os fundos estrangeiros sempre para o Anexo J.', F),
      doc('simula', 'Escalões de IRS para 2027', 'Simula.pt', 'https://simula.pt/noticias/irs-escaloes-2027/', 'Os escalões de 2027 votados no Orçamento.', F),
      doc('rankia', 'Orçamento do Estado e IRS', 'Rankia', 'https://www.rankia.pt/fiscalidade/orcamento-do-estado-irs/', 'O mesmo, noutra fonte.', F),
      doc('deco', 'O que muda com o Orçamento de 2027', 'DECO PROteste', 'https://www.deco.proteste.pt/familia-consumo/orcamento-familiar/noticias/orcamento-estado-que-vai-mudar-2027', 'O mesmo, noutra fonte.', F),
      doc('eco-oe', 'Decreto do OE2027 no Diário da Assembleia da República', 'ECO, 11/12/2026', 'https://eco.sapo.pt/2026/12/11/decreto-do-oe2027-publicado-no-diario-da-assembleia-da-republica/', 'Em que ponto está a publicação do Orçamento de 2027.', F),
      doc('occ-agenda', 'Agenda 2026: tabelas de taxas', 'Ordem dos Contabilistas Certificados', 'https://www.occ.pt/en/node/51831', 'As taxas por região: 28% nas mais-valias no continente e na Madeira, 19,6% nos Açores; 19,6% nos juros e dividendos retidos nas duas regiões.', ['projecao', 'fiscalidade']),
      doc('eco-oe2', 'O Orçamento de 2027 em apreciação pelo Presidente da República', 'ECO, 17/12/2026', 'https://eco.sapo.pt/2026/12/17/seguro-diz-que-oe2027-esta-a-ser-avaliado-por-juristas-e-economistas-da-sua-casa-civil/', 'Ainda não estava promulgado nem publicado nessa data.', F),
      doc('eco-tr', 'Trade Republic faz ultimato a clientes antigos', 'ECO, 18/09/2026', 'https://eco.sapo.pt/2026/09/18/trade-republic-faz-ultimato-de-48-horas-a-clientes-antigos-antes-de-cortar-juros-e-apoio/', 'A mudança das contas da entidade alemã para a sucursal portuguesa.', ['extrato', 'fiscalidade']),
      doc('informador', 'Artigo 43.º do Código do IRS, anotado', 'Informador Fiscal', 'https://informador.pt/legislacao/lexit/codigos/direito-fiscal/codigo-do-irs/capitulo-ii-determinacao-do-rendimento-coletavel/seccao-vi-incrementos-patrimoniais/artigo-43-o-mais-valias/', 'Outra cópia do artigo 43.º, para comparar a redação. O texto que vale é o do Portal das Finanças.', F),
      doc('libtr', 'Formato do extrato da Trade Republic', 'libtraderepublic, projeto de código aberto', 'https://github.com/aritzmmartinez/libtraderepublic/blob/main/SCHEMA.md', 'As colunas e os tipos de linha do CSV, que a Trade Republic não publica.', ['extrato']),
    ],
  },
];

// The documents of the pages Empresas, Descobrir and Radar de Fundos, which only dev has: apart, so that the ones above and their count stay those of main.
const E = { aberto: '2026-12-30' }, M = { aberto: '2026-12-31' };
export const BIB_EMPRESAS = {
  id: 'empresas', titulo: 'Contas, preços e fundos',
  intro: 'De onde vêm os números das páginas Empresas, Descobrir e Radar de Fundos e em que condições se podem usar.',
  itens: [
    doc('sec-api', 'EDGAR: acesso aos dados das contas', 'SEC, o regulador dos mercados dos EUA', 'https://www.sec.gov/search-filings/edgar-application-programming-interfaces', 'O serviço público, sem chave, com os números de cada relatório entregue (10-K, 10-Q, 20-F).', ['empresas'], E),
    doc('sec-lim', 'EDGAR: regras de acesso', 'SEC', 'https://www.sec.gov/os/accessing-edgar-data', 'O limite de 10 pedidos por segundo.', ['empresas'], E),
    doc('sec-8k', 'Formulário 8-K: perguntas e respostas, secção 106', 'SEC', 'https://www.sec.gov/rules-regulations/staff-guidance/compliance-disclosure-interpretations/exchange-act-form-8-k', 'O anúncio dos resultados de um trimestre ou ano fechado entrega-se à SEC no ponto 2.02 deste formulário: é daí que vem o dia de cada anúncio.', ['empresas'], E),
    doc('sec-sic', 'Lista dos códigos de atividade (SIC)', 'SEC', 'https://www.sec.gov/search-filings/standard-industrial-classification-sic-code-list', 'O código da atividade de cada empresa, de onde sai o setor.', ['descobrir'], M),
    doc('sec-uso', 'Informação pública e reutilização', 'SEC', 'https://www.sec.gov/privacy', 'A informação publicada no site pode ser copiada e distribuída sem autorização.', ['empresas'], E),
    doc('mas-dia', 'Massive: resumo diário do mercado', 'Massive', 'https://massive.com/docs/rest/stocks/aggregates/daily-market-summary', 'O preço de fecho de todas as ações dos EUA num só pedido, com dois anos de histórico no plano gratuito.', ['empresas'], M),
    doc('mas-desd', 'Massive: desdobramentos', 'Massive', 'https://massive.com/docs/rest/stocks/corporate-actions/splits', 'O dia e a proporção de cada troca de ações: os preços desse dia já são os da ação nova.', ['empresas'], M),
    doc('mas-termos', 'Massive: termos para particulares', 'Massive', 'https://massive.com/legal/individuals-terms-of-service', 'Só para uso pessoal, sem dar os dados a outra pessoa: por isso só a entrada autorizada os recebe.', ['empresas'], M),
    doc('sec-13f', 'Formulário 13F: perguntas e respostas', 'SEC', 'https://www.sec.gov/rules-regulations/staff-guidance/division-investment-management-frequently-asked-questions/frequently-asked-questions-about-form-13f', 'Quem declara, em que prazo, o que entra e o que fica de fora, os valores em dólares e as correções.', ['radar'], M),
    doc('figi-api', 'OpenFIGI: como se pede', 'Bloomberg, OpenFIGI', 'https://www.openfigi.com/api/documentation', 'O símbolo de uma ação a partir do código dela, sem chave: 25 pedidos por minuto, com 10 códigos cada.', ['radar'], M),
    doc('figi-termos', 'OpenFIGI: termos de utilização', 'Bloomberg, OpenFIGI', 'https://www.openfigi.com/docs/terms-of-service', 'O serviço é gratuito, para qualquer fim e sem garantia.', ['radar'], M),
    doc('bce-cambio', 'Taxas de câmbio de referência do euro', 'Banco Central Europeu', 'https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html', 'O câmbio com que o preço em euros se compara com contas noutra moeda. Sai nos dias úteis, por volta das 16:00, e serve só de informação.', ['empresas'], E),
  ],
};

// The entries of one section, in the order above.
export const citadas = (id) => BIBLIOGRAFIA.flatMap((g) => g.itens).filter((x) => x.onde.includes(id));
