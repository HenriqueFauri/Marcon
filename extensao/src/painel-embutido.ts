// Painel embutido na própria aba (WhatsApp Web e Facebook): uma caixa fixa à direita com a página
// painel.html da extensão num quadro. Três modos: Lateral (288 px), Recolhido (48 px, altura toda) e,
// só no WhatsApp, Só na caixa (painel fora, a pílula Marcon no cabeçalho da conversa reabre). No
// WhatsApp Web empurra a conversa para a esquerda (a partir de 900px de janela); no Facebook fica por cima.
import { LARGURA_LATERAL, LARGURA_TRILHO, chaveDoModo, modoInicial, modoValido, type ModoPainel, type Site, type Tema } from "./regras-painel.ts";

const ID_PAINEL = "marcon-painel-embutido";
const ID_ENCOLHER = "marcon-encolher";
// o menu da conta no Recolhido abre à esquerda do trilho: o quadro alarga só enquanto ele está aberto
const LARGURA_MENU = 272;
// mesmo --canvas de src/design/tokens.css (o teste confere): a caixa precisa da cor antes de o CSS do quadro carregar
export const FUNDO = { light: "#f2f2f7", dark: "#000000" } as const;

const site: Site = typeof location !== "undefined" && location.hostname === "www.facebook.com" ? "facebook" : "whatsapp";

// null: o dono ainda não abriu o painel nesta aba (ou fechou pelo ícone)
let modo: ModoPainel | null = null;
let escolha: unknown = null;
let menuAberto = false;
let tema: Tema = "light";
const ouvintes = new Set<() => void>();

export function modoDoPainel(): ModoPainel | null {
  return modo;
}

export function ouvirModo(fazer: () => void) {
  ouvintes.add(fazer);
}

export function quadroDoPainel(): HTMLIFrameElement | null {
  return document.querySelector<HTMLIFrameElement>(`#${ID_PAINEL} iframe`);
}

// Lê a escolha guardada deste site. Quem escolheu "Só na caixa" já vê a pílula ao abrir a página.
export async function iniciarPainel(): Promise<void> {
  try {
    const chave = chaveDoModo(site);
    escolha = (await chrome.storage.local.get(chave))[chave];
  } catch {
    escolha = null;
  }
  if (modo === null && modoValido(escolha, site) === "caixa") {
    modo = "caixa";
    for (const f of ouvintes) f();
  }
}

// Só no WhatsApp Web: folha própria que encolhe o #app para o painel não cobrir a conversa.
// Abaixo de 900px de janela o painel continua por cima (a conversa ficaria estreita demais).
// Com null remove a folha e a página volta a 100% sem recarregar.
export function encolherPagina(largura: number | null): void {
  if (location.hostname !== "web.whatsapp.com") return;
  const existente = document.getElementById(ID_ENCOLHER);
  if (largura === null) {
    existente?.remove();
    return;
  }
  const folha = existente ?? document.createElement("style");
  folha.id = ID_ENCOLHER;
  folha.textContent = `@media (min-width: 900px) { #app { width: calc(100% - ${largura}px) !important; } }`;
  if (!existente) (document.head ?? document.documentElement).appendChild(folha);
}

function criar(): HTMLElement {
  const caixa = document.createElement("div");
  caixa.id = ID_PAINEL;
  caixa.style.cssText = ["position:fixed", "top:0", "right:0", "max-width:100vw", "height:100vh", "z-index:2147483647"].join(";");
  const quadro = document.createElement("iframe");
  quadro.src = chrome.runtime.getURL(`painel.html?modo=embutido&site=${site}`);
  quadro.allow = "clipboard-write";
  quadro.title = "Marcon";
  // invisível até o painel.js aplicar o tema (load): nem a caixa nem o quadro piscam claro
  quadro.style.cssText = "border:0;width:100%;height:100%;display:block;visibility:hidden";
  quadro.addEventListener("load", () => {
    quadro.style.visibility = "visible";
  });
  caixa.appendChild(quadro);
  document.documentElement.appendChild(caixa);
  return caixa;
}

function desenhar(): void {
  let caixa = document.getElementById(ID_PAINEL);
  if (modo === null) {
    caixa?.remove();
    encolherPagina(null);
    return;
  }
  if (modo === "caixa") {
    // escondido, não removido: o carrinho de Vender continua
    if (caixa) caixa.style.display = "none";
    encolherPagina(null);
    return;
  }
  caixa ??= criar();
  const largura = modo === "lateral" ? LARGURA_LATERAL : LARGURA_TRILHO;
  const comMenu = modo === "recolhido" && menuAberto;
  caixa.style.display = "";
  caixa.style.width = `${comMenu ? largura + LARGURA_MENU : largura}px`;
  caixa.style.background = comMenu ? "transparent" : FUNDO[tema];
  caixa.style.boxShadow = comMenu ? "none" : "-8px 0 24px rgba(0,0,0,.18)";
  const quadro = caixa.querySelector("iframe");
  // mesmo color-scheme dos dois lados: sem isso o navegador pinta o fundo do quadro transparente
  if (quadro) quadro.style.colorScheme = tema;
  encolherPagina(largura);
}

export function temaDoPainel(novo: Tema): void {
  tema = novo;
  if (modo === "lateral" || modo === "recolhido") desenhar();
}

export function definirModo(novo: ModoPainel, salvar = true): void {
  modo = modoValido(novo, site) ?? "lateral";
  menuAberto = false;
  if (salvar) {
    escolha = modo;
    chrome.storage?.local?.set({ [chaveDoModo(site)]: modo }).catch(() => {});
  }
  desenhar();
  for (const f of ouvintes) f();
}

export function menuRecolhido(aberto: boolean): void {
  menuAberto = aberto;
  desenhar();
}

// Clique no ícone da extensão (e o "Fechar painel" do Facebook): abre no modo escolhido ou fecha.
export function alternarPainel(): void {
  if (modo === "lateral" || modo === "recolhido") {
    modo = null;
  } else {
    // vindo de "Só na caixa", o clique no ícone mostra o painel
    const inicial = modo === "caixa" ? "lateral" : modoInicial(window.innerWidth, escolha, site);
    modo = inicial === "caixa" ? "lateral" : inicial;
  }
  menuAberto = false;
  desenhar();
  for (const f of ouvintes) f();
}
