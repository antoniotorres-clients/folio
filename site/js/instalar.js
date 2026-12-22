// Folio installed on the phone or the computer (site/manifest.webmanifest): the steps for the device in use, shown in
// Definições. It still needs the network to open.

// Where the page runs: 'app' (already installed), 'ios' (iPhone or iPad), 'android' or 'computador'. n: navigator;
// janela: whether the page is in a window of its own (display-mode).
export function aparelho(n, janela) {
  if (janela || n.standalone === true) return 'app';
  const ua = n.userAgent || '';
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && n.maxTouchPoints > 1)) return 'ios'; // an iPad says it is a Mac
  return /Android/.test(ua) ? 'android' : 'computador';
}

// { passos, nota }, or null when there is nothing to install.
export function passos(onde) {
  if (onde === 'ios') return {
    passos: ['Se já tens dados aqui, guarda primeiro uma cópia de segurança, mais abaixo nesta página.', 'No Safari, carrega em Partilhar e escolhe "Adicionar ao ecrã principal".', 'Abre o Folio pelo ícone novo, entra e, no primeiro ecrã, escolhe "Restaurar uma cópia".'],
    nota: 'No iPhone e no iPad, o Folio instalado começa vazio: não vê os dados do Safari, e o que mudares num não passa para o outro. Usa só um deles.',
  };
  if (onde === 'android') return {
    passos: ['No Chrome, abre o menu, com os três pontos.', 'Escolhe "Adicionar ao ecrã principal" ou "Instalar app".'],
    nota: 'Instalado pelo Chrome, o Folio usa os dados que já tens no Chrome deste telemóvel.',
  };
  if (onde === 'computador') return {
    passos: ['No Chrome ou no Edge, carrega no ícone de instalar, na ponta direita da barra de endereço.', 'No Safari do Mac, abre o menu Ficheiro e escolhe "Adicionar à Dock".'],
    nota: 'Instalado pelo Chrome ou pelo Edge, o Folio usa os dados que já tens nesse navegador. Pelo Safari começa vazio: restaura lá uma cópia de segurança.',
  };
  return null;
}
