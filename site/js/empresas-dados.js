// The accounts and the closing prices that the pages Empresas, Descobrir and Mapa share (only in dev): read once a visit, by the
// first of them that opens, and with the prices asked for once, because the source takes few requests a minute.
import { prepara } from './empresas.js';
import { exemplo } from './demo-dev.js';
import { isoToday } from './engine.js';
import { MESES, comTrocas, falta, hojeNY, loadCot, pedeCot, saveCot, temChave } from './cotacoes.js';

// Null when the accounts did not come. { B: the accounts, per share of today; cot: the prices, or null; cotE: what is said of
// them (estadoCot); ouve(f): f(mudou) at each step of the requests, mudou when there is something new to draw in the two pages
// that only need the last close; pede(); exemplo: in the demo, what the visit starts with (demo-dev.js) }.
export async function abreDados({ demo = false, key = '', store = globalThis.localStorage } = {}) {
  let B0 = null;
  try { const r = await fetch('empresas.json'); if (r.ok) B0 = prepara(await r.json()); } catch { /* the page says it */ }
  if (!B0) return null;
  const ouvem = [], D = { cot: demo || !temChave(key) ? null : loadCot(store), ouve: (f) => { ouvem.push(f); } };
  D.cotE = demo ? { fase: 'demo' } : D.cot ? {} : { fase: 'chave' };
  D.B = comTrocas(B0, D.cot);
  if (demo) D.exemplo = exemplo(D.B, isoToday());
  const avisa = (mudou) => { for (const f of ouvem) f(mudou); };
  // What is missing: the last close first, and then the months of the chart, which take some minutes the first time.
  const precos = async () => {
    const tickers = B0.lista.filter((c) => !c.europa).map((c) => c.t), hoje = hojeNY(Date.now()), f = falta(D.cot, hoje, tickers);
    if (!f.dia && !f.antes && !f.meses.length) return;
    let cheio = false;
    const diz = (e, mudou = false) => { D.cotE = { ...e, cheio }; avisa(mudou); };
    diz(f.dia ? { fase: 'pede' } : { feitos: MESES - f.meses.length });
    const r = await pedeCot({ C: D.cot, key, tickers, hoje, guarda: (c) => { D.cot = c; cheio = !saveCot(c, store); }, avisa: (e) => { const novo = !!e.dia && f.dia; if (novo) D.B = comTrocas(B0, D.cot); diz(e, novo); } });
    if (r.erro === 'codigo') { D.cot = null; D.B = B0; } // what another login left in this browser is not for this one
    diz(r.ok ? {} : { erro: r.erro, dia: !!D.cot && !falta(D.cot, hoje, tickers).dia }, true);
  };
  let pedido = null;
  D.pede = () => (pedido ||= D.cot ? precos() : Promise.resolve());
  return D;
}
