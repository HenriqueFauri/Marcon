// Barra de favoritos na aba do WhatsApp: um quadro (iframe) com a página barra.html da extensão,
// posto por cima da página, logo acima da caixa de mensagem da conversa aberta. Não entra no DOM do
// WhatsApp (fica num contêiner próprio, como o painel embutido) e só olha onde está o rodapé da
// conversa (#main footer) para se posicionar. Não lê mensagens. Some sem conversa aberta, com o
// interruptor desligado (Ajustes) ou sem login (a própria barra pede altura 0).
import { CHAVE_AJUSTES, normalizarAjustes } from "./ajustes.ts";

const ID_BARRA = "marcon-barra-favoritos";
const ALTURA_PADRAO = 48;
const ALTURA_MAXIMA = 320;

let ligada = true;
// começa escondida: a barra diz o tamanho quando carrega (e altura 0 sem login)
let alturaPedida = 0;
let larguraPedida = 0;
let quadro: HTMLIFrameElement | null = null;
let caixa: HTMLDivElement | null = null;

// rodapé da conversa aberta (onde fica a caixa de mensagem); a simulação local usa data-marcon-caixa
function rodape(doc: Document = document): HTMLElement | null {
  return doc.querySelector<HTMLElement>("#main footer") ?? doc.querySelector<HTMLElement>("[data-marcon-caixa]");
}

function criar() {
  caixa = document.createElement("div");
  caixa.id = ID_BARRA;
  caixa.style.cssText = ["position:fixed", "z-index:2147483646", "pointer-events:none", "display:none"].join(";");
  quadro = document.createElement("iframe");
  quadro.src = chrome.runtime.getURL("barra.html");
  quadro.title = "Favoritos do Marcon";
  // sem fundo próprio: só os chips aparecem
  quadro.setAttribute("allowtransparency", "true");
  quadro.allow = "clipboard-write";
  quadro.style.cssText = "border:0;width:100%;height:100%;display:block;background:transparent;color-scheme:normal;pointer-events:auto";
  caixa.appendChild(quadro);
  document.documentElement.appendChild(caixa);
}

// encaixa a barra acima do rodapé, do tamanho dos chips; some sem conversa, desligada ou sem login.
// Desligada, nem olha o rodapé.
export function posicionar() {
  const r = ligada ? rodape() : null;
  // o quadro nasce escondido na primeira conversa aberta: carrega e diz o tamanho (altura 0 sem login)
  if (r && !caixa) criar();
  if (!r || alturaPedida <= 0) {
    if (caixa) caixa.style.display = "none";
    return;
  }
  const ret = r.getBoundingClientRect();
  if (ret.width < 200 || ret.top <= 0) {
    caixa!.style.display = "none";
    return;
  }
  const altura = Math.min(alturaPedida, ALTURA_MAXIMA, Math.max(ALTURA_PADRAO, ret.top));
  Object.assign(caixa!.style, {
    display: "block",
    left: `${ret.left}px`,
    width: `${Math.min(ret.width, Math.max(160, larguraPedida))}px`,
    top: `${ret.top - altura}px`,
    height: `${altura}px`,
  });
}

export function iniciarBarra() {
  chrome.storage.local
    .get(CHAVE_AJUSTES)
    .then((r) => {
      ligada = normalizarAjustes(r[CHAVE_AJUSTES]).barra;
      posicionar();
    })
    .catch(() => posicionar());
  chrome.storage.onChanged.addListener((mudou, area) => {
    if (area !== "local" || !mudou[CHAVE_AJUSTES]) return;
    ligada = normalizarAjustes(mudou[CHAVE_AJUSTES].newValue).barra;
    posicionar();
  });
  // só o nosso quadro muda a altura (confirmação do áudio e avisos sobem por cima da conversa)
  window.addEventListener("message", (ev) => {
    const d = ev.data as { fonte?: string; altura?: unknown } | undefined;
    if (!quadro || ev.source !== quadro.contentWindow || d?.fonte !== "marcon-barra") return;
    const n = Number(d.altura);
    if (!Number.isFinite(n)) return;
    alturaPedida = Math.max(0, Math.min(ALTURA_MAXIMA, Math.round(n)));
    const l = Number((d as { largura?: unknown }).largura);
    larguraPedida = Number.isFinite(l) ? Math.max(0, Math.min(2000, Math.round(l))) : 0;
    posicionar();
  });
  // a conversa troca, a janela muda de tamanho, o painel embutido abre: confere a posição de tempos
  // em tempos (só o retângulo do rodapé; nada do conteúdo da conversa)
  window.addEventListener("resize", posicionar);
  window.setInterval(posicionar, 500);
}
