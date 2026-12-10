// Barra de favoritos na aba do WhatsApp: um quadro (iframe) com a página barra.html da extensão,
// posto logo ACIMA da caixa de mensagem da conversa aberta. Para não tapar as mensagens, o rodapé ganha
// uma folga em cima (marcon-barra-reserva), que sai sozinha quando a barra some. Se o WhatsApp mudar o
// layout e a folga não abrir espaço, ela sai e a barra fica por cima da conversa (nunca cobre a caixa).
// O quadro fica num contêiner próprio, fora do DOM do WhatsApp, e só olha onde está o rodapé da
// conversa. Some sem conversa aberta, com o interruptor desligado (Ajustes) ou sem login (a própria
// barra pede altura 0). Desligada, o quadro continua carregado e escondido: é ele que anexa e envia o
// que a paleta "/" escolhe, e aparece só enquanto tiver um aviso para mostrar.
import { CHAVE_AJUSTES, normalizarAjustes } from "./ajustes.ts";

const ID_BARRA = "marcon-barra-favoritos";
const ID_RESERVA = "marcon-barra-reserva";
const ID_PAINEL = "marcon-painel-embutido";
// chips (32) e a folga de baixo (6) mais a de cima
const ALTURA_PADRAO = 42;
// cabe a confirmação do áudio (cresce para cima, presa na borda de baixo)
const ALTURA_MAXIMA = 360;

let ligada = true;
// começa escondida: a barra diz o tamanho quando carrega (e altura 0 sem login)
let alturaPedida = 0;
let larguraPedida = 0;
let quadro: HTMLIFrameElement | null = null;
let caixa: HTMLDivElement | null = null;
// a reserva não abriu espaço neste rodapé: a barra fica por cima da conversa
let semReserva = false;
let rodapeVisto: HTMLElement | null = null;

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

function tirarReserva() {
  document.getElementById(ID_RESERVA)?.remove();
}

// põe a reserva e confere se a conversa encolheu; se não, tira e a barra fica por cima
function porReserva(r: HTMLElement): boolean {
  if (document.getElementById(ID_RESERVA)) return true;
  const conversa = r.previousElementSibling;
  const antes = conversa?.getBoundingClientRect().bottom ?? 0;
  const estilo = document.createElement("style");
  estilo.id = ID_RESERVA;
  estilo.textContent = `#main footer { margin-top: ${ALTURA_PADRAO}px !important }`;
  document.head.appendChild(estilo);
  // a leitura força o layout: o retângulo já vem com a regra
  const depois = conversa?.getBoundingClientRect().bottom ?? 0;
  if (antes - depois < ALTURA_PADRAO / 2) {
    estilo.remove();
    return false;
  }
  return true;
}

function esconder() {
  if (caixa) caixa.style.display = "none";
  tirarReserva();
}

export const barraLigada = () => ligada;

// topo da barra na tela (0 sem barra): a confirmação de voz e o Desfazer ficam em cima dela
export function topoDaBarra(): number {
  return caixa && caixa.style.display !== "none" ? caixa.getBoundingClientRect().top : 0;
}

// encaixa a barra acima da caixa, do tamanho dos chips; some sem conversa, desligada ou sem login
export function posicionar() {
  const r = rodape();
  // outro rodapé (trocou de conversa ou o WhatsApp refez a tela): tenta a reserva de novo
  if (r !== rodapeVisto) {
    rodapeVisto = r;
    semReserva = false;
  }
  // o quadro nasce escondido na primeira conversa aberta: carrega e diz o tamanho (altura 0 sem login)
  if (r && !caixa) criar();
  // desligada, só aparece para mostrar um aviso
  if (!r || alturaPedida <= 0 || (!ligada && alturaPedida <= ALTURA_PADRAO)) return esconder();
  let ret = r.getBoundingClientRect();
  if (ret.width < 200) return esconder();
  // reserva só vale com o rodapé do WhatsApp (#main footer): a simulação usa outro elemento
  if (ligada && r.matches("#main footer") && !semReserva) {
    semReserva = !porReserva(r);
    ret = r.getBoundingClientRect();
  } else {
    tirarReserva();
  }
  if (ret.top <= 0) return esconder();
  // largura: a da caixa, a que a barra pediu e, com o painel embutido por cima, o espaço até ele
  const painel = document.getElementById(ID_PAINEL)?.getBoundingClientRect();
  const espaco = painel && painel.width > 0 ? painel.left - ret.left - 8 : Infinity;
  const largura = Math.max(120, Math.min(ret.width, Math.max(160, larguraPedida), espaco));
  // preso pela borda de baixo: quando cresce (confirmação, avisos), cresce para cima
  const bottom = Math.max(0, window.innerHeight - ret.top);
  const teto = Math.max(ALTURA_PADRAO, window.innerHeight - bottom);
  const altura = Math.min(alturaPedida, ALTURA_MAXIMA, teto);
  Object.assign(caixa!.style, {
    display: "block",
    left: `${ret.left}px`,
    width: `${largura}px`,
    top: "auto",
    bottom: `${bottom}px`,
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
