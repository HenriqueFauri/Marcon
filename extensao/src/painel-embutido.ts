// Painel embutido na própria aba (WhatsApp Web e Facebook): uma caixa fixa à direita com a página
// painel.html da extensão num quadro. Não empurra a página. Aberto: 288px. Recolhido: 56px.
const ID_PAINEL = "marcon-painel-embutido";
const LARGURA_ABERTO = 288;
const LARGURA_RECOLHIDO = 56;

export function alternarPainel(): void {
  const atual = document.getElementById(ID_PAINEL);
  if (atual) {
    atual.remove();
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
    "background:#f2f2f7",
  ].join(";");
  const quadro = document.createElement("iframe");
  quadro.src = chrome.runtime.getURL("painel.html?modo=embutido");
  quadro.allow = "clipboard-write";
  quadro.title = "Marcon";
  quadro.style.cssText = "border:0;width:100%;height:100%;display:block";
  caixa.appendChild(quadro);
  document.documentElement.appendChild(caixa);
}

export function recolherPainel(recolhido: boolean, altura?: number): void {
  const caixa = document.getElementById(ID_PAINEL);
  if (!caixa) return;
  if (recolhido) {
    const h = Math.max(240, Math.min(window.innerHeight - 24, altura ?? 360));
    caixa.style.width = `${LARGURA_RECOLHIDO}px`;
    caixa.style.height = `${h}px`;
    caixa.style.top = "50%";
    caixa.style.transform = "translateY(-50%)";
    caixa.style.borderRadius = "26px 0 0 26px";
    caixa.style.overflow = "hidden";
  } else {
    caixa.style.width = `${LARGURA_ABERTO}px`;
    caixa.style.height = "100vh";
    caixa.style.top = "0";
    caixa.style.transform = "";
    caixa.style.borderRadius = "";
    caixa.style.overflow = "";
  }
}
