// The sector of a company, for the page Descobrir: from the code of its activity that the SEC keeps (SIC), in eleven groups.
// The codes are old and some say little (7389 is "business services": Visa, Uber and eBay), so the companies they put in the
// wrong place are named below; the list was read whole on 2026-12-31. A new company follows the rule until it is named.
const REGRAS = [
  [100, 999, 'Consumo básico'], [1000, 1299, 'Materiais'], [1300, 1399, 'Energia'], [1400, 1499, 'Materiais'], [1520, 1531, 'Consumo discricionário'], [1500, 1799, 'Indústria'],
  [2000, 2199, 'Consumo básico'], [2200, 2399, 'Consumo discricionário'], [2400, 2499, 'Materiais'], [2500, 2599, 'Consumo discricionário'], [2600, 2699, 'Materiais'], [2700, 2799, 'Comunicações'],
  [2830, 2836, 'Saúde'], [2840, 2844, 'Consumo básico'], [2800, 2899, 'Materiais'], [2900, 2999, 'Energia'], [3021, 3021, 'Consumo discricionário'], [3000, 3099, 'Materiais'], [3100, 3199, 'Consumo discricionário'],
  [3200, 3399, 'Materiais'], [3400, 3499, 'Indústria'], [3533, 3533, 'Energia'], [3559, 3559, 'Tecnologia'], [3570, 3579, 'Tecnologia'], [3500, 3629, 'Indústria'], [3630, 3659, 'Consumo discricionário'],
  [3660, 3679, 'Tecnologia'], [3690, 3699, 'Indústria'], [3711, 3716, 'Consumo discricionário'], [3751, 3751, 'Consumo discricionário'], [3700, 3812, 'Indústria'], [3820, 3851, 'Saúde'], [3861, 3861, 'Tecnologia'],
  [3900, 3999, 'Consumo discricionário'], [4000, 4799, 'Indústria'], [4800, 4899, 'Comunicações'], [4922, 4922, 'Energia'], [4953, 4955, 'Indústria'], [4900, 4999, 'Serviços públicos'],
  [5045, 5065, 'Tecnologia'], [5122, 5122, 'Saúde'], [5140, 5149, 'Consumo básico'], [5000, 5199, 'Indústria'], [5331, 5331, 'Consumo básico'], [5411, 5411, 'Consumo básico'], [5912, 5912, 'Saúde'], [5200, 5999, 'Consumo discricionário'],
  [6324, 6324, 'Saúde'], [6000, 6499, 'Finanças'], [6500, 6552, 'Imobiliário'], [6798, 6798, 'Imobiliário'], [6700, 6799, 'Finanças'],
  [7000, 7299, 'Consumo discricionário'], [7370, 7374, 'Tecnologia'], [7300, 7399, 'Indústria'], [7800, 7999, 'Comunicações'], [8000, 8099, 'Saúde'], [8731, 8734, 'Saúde'], [8200, 8299, 'Consumo discricionário'], [8700, 8799, 'Indústria'],
];
const NOMEADAS = {
  'Comunicações': 'GOOGL GOOG META RDDT PINS TTWO RBLX TTD OMC',
  'Consumo básico': 'KMB',
  'Consumo discricionário': 'ABNB BKNG CCL DASH DKNG DPZ DUOL EBAY EXPE FLUT GPC GRMN MELI RCL',
  'Energia': 'ENB LNG MPLX OKE TPL',
  'Finanças': 'CPAY FIS FISV GPN MA MCO MSCI PYPL SPGI TOST V XYZ',
  'Imobiliário': 'CSGP ZG',
  'Indústria': 'ADP AME CPRT CSL CTAS FAST FTV HUBB HWM LDOS MMM PCAR ROK TT VLTO VRSK VRT',
  'Materiais': 'AMCR BALL CTVA ECL RS SHW',
  'Saúde': 'VEEV',
  'Tecnologia': 'ACN CDW COHR FICO GLW IT KEYS KLAC ROP TDY TRMB ZBRA',
};
const POR_NOME = new Map(Object.entries(NOMEADAS).flatMap(([s, L]) => L.split(' ').map((t) => [t, s])));

// Null for a code that no rule knows: the company then only shows among all of them.
export const setor = (sic, t) => POR_NOME.get(t) || (REGRAS.find(([a, b]) => sic >= a && sic <= b) || [])[2] || null;
