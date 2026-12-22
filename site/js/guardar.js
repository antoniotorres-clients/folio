// Saving a file made in the page (the backup, the lines for the IRS, the calendar). A browser downloads it. Folio
// installed on an iPhone or iPad may drop a download without a word, so there the file goes through the share sheet, and
// only a share that ended counts as saved. Nothing is sent by the page: the user picks where the file goes.
const naApp = (n) => n.standalone === true && n.maxTouchPoints > 1;

// How it went: 'descarga' or 'partilha' (saved), 'cancelada' (the sheet was closed), 'toque' (the browser wants a new
// tap: too long since the last one) or 'falhou'. Called in the tap itself: the share sheet opens only from one.
export async function guarda(nome, texto, tipo) {
  if (!naApp(navigator)) {
    const url = URL.createObjectURL(new Blob([texto], { type: tipo })), a = document.createElement('a');
    a.href = url; a.download = nome;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return 'descarga';
  }
  try {
    // A type the sheet does not take goes as plain text, with the same name.
    const files = [tipo, 'text/plain'].map((type) => [new File([texto], nome, { type })]).find((f) => navigator.canShare({ files: f }));
    if (!files) return 'falhou';
    await navigator.share({ files });
    return 'partilha';
  } catch (e) { return e && e.name === 'AbortError' ? 'cancelada' : e && e.name === 'NotAllowedError' ? 'toque' : 'falhou'; }
}
export const guardado = (como) => como === 'descarga' || como === 'partilha';

// The same in words, { t, tone }. o: what was saved, as the start of a sentence ("Cópia guardada").
export function dito(como, nome, o) {
  if (como === 'descarga') return { t: `${o} no ficheiro ${nome}, na pasta de transferências do navegador.`, tone: 'ok' };
  if (como === 'partilha') return { t: `Ficheiro ${nome} entregue ao destino que escolheste. Confirma que está lá.`, tone: 'ok' };
  if (como === 'cancelada') return { t: 'A partilha foi fechada: nenhum ficheiro foi guardado.', tone: 'warn' };
  if (como === 'toque') return { t: 'O ficheiro está pronto, mas ainda não foi guardado: carrega outra vez no botão.', tone: 'warn' };
  return { t: 'Este aparelho não deixou guardar o ficheiro.', tone: 'bad' };
}
