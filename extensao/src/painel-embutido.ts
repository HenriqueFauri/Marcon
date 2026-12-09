// Painel embutido na própria aba (WhatsApp Web e Facebook): uma caixa fixa à direita com a página
// painel.html da extensão num quadro. No WhatsApp Web empurra a conversa para a esquerda (a partir de 900px de janela);
// no Facebook fica por cima. Aberto: 372px. Recolhido: 52px.
import { CHAVE_TEMA_ABA } from "./ajustes.ts";

const ID_PAINEL = "marcon-painel-embutido";
const ID_ENCOLHER = "marcon-encolher";
const LARGURA_ABERTO = 372;
const LARGURA_RECOLHIDO = 52;
// mesmo --canvas de src/design/tokens.css (o teste confere): a caixa precisa da cor antes de o CSS do quadro carregar
export const FUNDO = { light: "#f2f2f7", dark: "#000000" } as const;

// tema do dono, espelhado pelo painel em chrome.storage.local (o localStorage do painel não chega à aba)
let tema: keyof typeof FUNDO = "light";
function guardarTema(v: unknown) {
  tema = v === "dark" ? "dark" : "light";
  const caixa = document.getElementById(ID_PAINEL);
  if (caixa) caixa.style.background = FUNDO[tema];
}
if (typeof chrome !== "undefined" && chrome.storage?.local) {
  chrome.storage.local.get(CHAVE_TEMA_ABA).then((r) => guardarTema(r[CHAVE_TEMA_ABA]), () => {});
  chrome.storage.onChanged.addListener((mudou, area) => {
    if (area === "local" && mudou[CHAVE_TEMA_ABA]) guardarTema(mudou[CHAVE_TEMA_ABA].newValue);
  });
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

export function alternarPainel(): void {
  const atual = document.getElementById(ID_PAINEL);
  if (atual) {
    atual.remove();
    encolherPagina(null);
    return;
  }
  const caixa = document.createElement("div");
  caixa.id = ID_PAINEL;
  caixa.style.cssText = [
    "position:fixed",
    "top:0",
    "right:0",
    `width:${LARGURA_ABERTO}px`,
    "max-width:100vw",
    "height:100vh",
    "z-index:2147483647",
    "box-shadow:-8px 0 24px rgba(0,0,0,.18)",
    `background:${FUNDO[tema]}`,
  ].join(";");
  const quadro = document.createElement("iframe");
  quadro.src = chrome.runtime.getURL("painel.html?modo=embutido");
  quadro.allow = "clipboard-write";
  quadro.title = "Marcon";
  // invisível até o painel.js aplicar o tema (load): nem a caixa nem o quadro piscam claro
  quadro.style.cssText = "border:0;width:100%;height:100%;display:block;visibility:hidden";
  quadro.addEventListener("load", () => { quadro.style.visibility = "visible"; });
  caixa.appendChild(quadro);
  document.documentElement.appendChild(caixa);
  encolherPagina(LARGURA_ABERTO);
}

export function recolherPainel(recolhido: boolean, altura?: number): void {
  const caixa = document.getElementById(ID_PAINEL);
  if (!caixa) return;
  if (recolhido) {
    const h = Math.max(200, Math.min(window.innerHeight - 24, altura ?? 360));
    caixa.style.width = `${LARGURA_RECOLHIDO}px`;
    caixa.style.height = `${h}px`;
    caixa.style.top = "50%";
    caixa.style.transform = "translateY(-50%)";
    caixa.style.borderRadius = "26px 0 0 26px";
    caixa.style.overflow = "hidden";
    encolherPagina(LARGURA_RECOLHIDO);
  } else {
    caixa.style.width = `${LARGURA_ABERTO}px`;
    caixa.style.height = "100vh";
    caixa.style.top = "0";
    caixa.style.transform = "";
    caixa.style.borderRadius = "";
    caixa.style.overflow = "";
    encolherPagina(LARGURA_ABERTO);
  }
}
