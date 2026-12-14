// Public facts about ETFs, so that a position is classified and its US weight and costs are known without asking.
// Equity ETFs: justETF, 2026-11-26 (data of 2026-11-25): ticker, name, focus, TER (% a year), weight of US
// companies (%) and distribution policy. Defensive ETFs (money market, overnight rate) have no US weight.
// Nothing here is about a person: which of these anyone holds comes only from their own CSV.

export const EQUITY = [
  {isin: 'IE00B5BMR087', tk: 'SXR8', nome: 'iShares Core S&P 500 UCITS ETF USD (Acc)', foco: 'Ações, EUA', ter: 0.07, eua: 97.43, politica: 'acumulacao'},
  {isin: 'IE00BK5BQT80', tk: 'VWCE', nome: 'Vanguard FTSE All-World UCITS ETF (USD) Accumulating', foco: 'Ações, mundo (desenvolvidos e emergentes)', ter: 0.14, eua: 60.33, politica: 'acumulacao'},
  {isin: 'IE00B4L5Y983', tk: 'IWDA', nome: 'iShares Core MSCI World UCITS ETF USD (Acc)', foco: 'Ações, mundo desenvolvido', ter: 0.2, eua: 70.81, politica: 'acumulacao'},
  {isin: 'IE00B3YLTY66', tk: 'SPYI', nome: 'State Street SPDR MSCI All Country World Investable Market UCITS ETF USD Unhedged (Acc)', foco: 'Ações, mundo, todas as dimensões (inclui small caps)', ter: 0.17, eua: 61.61, politica: 'acumulacao'},
  {isin: 'IE00B6R52259', tk: 'IUSQ', nome: 'iShares MSCI All Country World UCITS ETF USD (Acc)', foco: 'Ações, mundo (desenvolvidos e emergentes)', ter: 0.2, eua: 62.39, politica: 'acumulacao'},
  {isin: 'IE00B4K48X80', tk: 'EUNK', nome: 'iShares Core MSCI Europe UCITS ETF EUR (Acc)', foco: 'Ações, Europa desenvolvida', ter: 0.12, eua: 0, politica: 'acumulacao'},
  {isin: 'IE00BK5BQX27', tk: 'VWCG', nome: 'Vanguard FTSE Developed Europe UCITS ETF (EUR) Accumulating', foco: 'Ações, Europa desenvolvida', ter: 0.1, eua: 0, politica: 'acumulacao'},
  {isin: 'LU0274209237', tk: 'XMEU', nome: 'Xtrackers MSCI Europe UCITS ETF 1C', foco: 'Ações, Europa desenvolvida', ter: 0.12, eua: 0, politica: 'acumulacao'},
  {isin: 'IE0006WW1TQ4', tk: 'EXUS', nome: 'Xtrackers MSCI World ex USA UCITS ETF 1C', foco: 'Ações, mundo desenvolvido sem EUA', ter: 0.15, eua: 0, politica: 'acumulacao'},
  {isin: 'IE00BKM4GZ66', tk: 'IS3N', nome: 'iShares Core MSCI Emerging Markets IMI UCITS ETF (Acc)', foco: 'Ações, mercados emergentes (inclui small caps)', ter: 0.18, eua: 0, politica: 'acumulacao'},
  {isin: 'IE00BTJRMP35', tk: 'XMME', nome: 'Xtrackers MSCI Emerging Markets UCITS ETF 1C', foco: 'Ações, mercados emergentes', ter: 0.18, eua: 0, politica: 'acumulacao'},
  {isin: 'IE00BK5BR733', tk: 'VFEA', nome: 'Vanguard FTSE Emerging Markets UCITS ETF (USD) Accumulating', foco: 'Ações, mercados emergentes (índice FTSE: exclui a Coreia do Sul)', ter: 0.17, eua: 0, politica: 'acumulacao'},
  {isin: 'IE00B4L5YC18', tk: 'EUNM', nome: 'iShares MSCI EM UCITS ETF (Acc)', foco: 'Ações, mercados emergentes', ter: 0.18, eua: 0, politica: 'acumulacao'},
  {isin: 'LU0322253906', tk: 'XXSC', nome: 'Xtrackers MSCI Europe Small Cap UCITS ETF 1C', foco: 'Ações, small caps da Europa', ter: 0.3, eua: 0, politica: 'acumulacao'},
  {isin: 'IE00BF4RFH31', tk: 'IUSN', nome: 'iShares MSCI World Small Cap UCITS ETF', foco: 'Ações, small caps do mundo desenvolvido', ter: 0.35, eua: 58.91, politica: 'acumulacao'},
  {isin: 'IE00BCBJG560', tk: 'ZPRS', nome: 'State Street SPDR MSCI World Small Cap UCITS ETF USD Unhedged (Acc)', foco: 'Ações, small caps do mundo desenvolvido', ter: 0.45, eua: 59.18, politica: 'acumulacao'},
  {isin: 'IE00B44Z5B48', tk: 'SPYY', nome: 'State Street SPDR MSCI All Country World UCITS ETF USD Unhedged (Acc)', foco: 'Ações, mundo (desenvolvidos e emergentes)', ter: 0.12, eua: 62.75, politica: 'acumulacao'},
  {isin: 'LU0908500753', tk: 'LYP6', nome: 'Amundi Core Stoxx Europe 600 UCITS ETF Acc', foco: 'Ações, Europa (600 empresas, inclui médias)', ter: 0.07, eua: 0, politica: 'acumulacao'},
  {isin: 'IE000716YHJ7', tk: 'FWIA', nome: 'Invesco FTSE All-World UCITS ETF Acc', foco: 'Ações, mundo (desenvolvidos e emergentes)', ter: 0.15, eua: 60.85, politica: 'acumulacao'},
  {isin: 'IE00BFY0GT14', tk: 'SPPW', nome: 'State Street SPDR MSCI World UCITS ETF USD Unhedged (Acc)', foco: 'Ações, mundo desenvolvido', ter: 0.12, eua: 71.07, politica: 'acumulacao'},
  {isin: 'IE00BD4TXV59', tk: 'UETW', nome: 'UBS Core MSCI World UCITS ETF USD acc', foco: 'Ações, mundo desenvolvido', ter: 0.06, eua: 70.64, politica: 'acumulacao'},
  {isin: 'IE00BJ0KDQ92', tk: 'XDWD', nome: 'Xtrackers MSCI World UCITS ETF 1C', foco: 'Ações, mundo desenvolvido', ter: 0.12, eua: 71.05, politica: 'acumulacao'},
  {isin: 'IE00B60SX394', tk: 'SC0J', nome: 'Invesco MSCI World UCITS ETF Acc', foco: 'Ações, mundo desenvolvido', ter: 0.05, eua: 70.81, politica: 'acumulacao'},
  {isin: 'IE000UQND7H4', tk: 'H4ZY', nome: 'HSBC MSCI World UCITS ETF USD (Acc)', foco: 'Ações, mundo desenvolvido', ter: 0.15, eua: 70.99, politica: 'acumulacao'},
  {isin: 'IE00BK5BQV03', tk: 'VGVF', nome: 'Vanguard FTSE Developed World UCITS ETF Acc', foco: 'Ações, mundo desenvolvido', ter: 0.12, eua: 66.58, politica: 'acumulacao'},
  {isin: 'IE0009DRDY20', tk: 'F50A', nome: 'Amundi Prime Global UCITS ETF Acc', foco: 'Ações, mundo desenvolvido', ter: 0.05, eua: 70.1, politica: 'acumulacao'},
  {isin: 'LU0328475792', tk: 'XSX6', nome: 'Xtrackers STOXX Europe 600 UCITS ETF 1C', foco: 'Ações, Europa (600 empresas, inclui médias)', ter: 0.2, eua: 0, politica: 'acumulacao'},
  {isin: 'LU1437015735', tk: 'CEU2', nome: 'Amundi Core MSCI Europe UCITS ETF Acc', foco: 'Ações, Europa desenvolvida', ter: 0.12, eua: 0, politica: 'acumulacao'},
  {isin: 'IE00B60SWW18', tk: 'SC0C', nome: 'Invesco STOXX Europe 600 UCITS ETF', foco: 'Ações, Europa (600 empresas, inclui médias)', ter: 0.19, eua: 0, politica: 'acumulacao'},
  {isin: 'LU1437017350', tk: '10AF', nome: 'Amundi Core MSCI Emerging Markets UCITS ETF Acc', foco: 'Ações, mercados emergentes', ter: 0.18, eua: 0, politica: 'acumulacao'},
  {isin: 'LU2573967036', tk: 'LEMA', nome: 'Amundi Core MSCI Emerging Markets Swap UCITS ETF Acc', foco: 'Ações, mercados emergentes', ter: 0.14, eua: 0, politica: 'acumulacao'},
  {isin: 'LU1681045370', tk: 'AMEM', nome: 'Amundi MSCI Emerging Markets Swap UCITS ETF EUR Acc', foco: 'Ações, mercados emergentes', ter: 0.2, eua: 0, politica: 'acumulacao'},
  {isin: 'IE000KCS7J59', tk: 'H4Z3', nome: 'HSBC MSCI Emerging Markets UCITS ETF USD (Acc)', foco: 'Ações, mercados emergentes', ter: 0.15, eua: 0, politica: 'acumulacao'},
  {isin: 'IE00B469F816', tk: 'SPYM', nome: 'State Street SPDR MSCI Emerging Markets UCITS ETF (Acc)', foco: 'Ações, mercados emergentes', ter: 0.18, eua: 0, politica: 'acumulacao'},
  {isin: 'LU1681045453', tk: 'X9I1', nome: 'Amundi MSCI Emerging Markets Swap UCITS ETF USD Acc', foco: 'Ações, mercados emergentes', ter: 0.2, eua: 0, politica: 'acumulacao'},
];

export const DEFENSIVE = [
  { isin: 'LU1190417599', tk: 'LYOR', nome: 'Amundi Smart Overnight Return UCITS ETF Acc', foco: 'Mercado monetário, euro', ter: 0.10, eua: 0, politica: 'acumulacao' },
  { isin: 'LU0290358497', tk: 'XEON', nome: 'Xtrackers II EUR Overnight Rate Swap UCITS ETF 1C', foco: 'Mercado monetário, euro', ter: 0.10, eua: 0, politica: 'acumulacao' },
];
