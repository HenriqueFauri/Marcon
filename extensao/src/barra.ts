// Barra de favoritos: página da extensão que o script da aba do WhatsApp põe acima da caixa de mensagem
// (iframe). Primeiro o chip da sugestão (produto que o cliente citou), depois os favoritos; os quatro
// primeiros respondem a Alt+1 a Alt+4. Um clique faz UMA coisa: mensagem vai para a caixa (sem enviar),
// foto, vídeo e documento abrem a prévia do WhatsApp (quem envia é o dono, na prévia) e o áudio vai como
// mensagem de voz, com a confirmação do nome da conversa (Ajustes). Por ser página da extensão, fala com
// o service worker como o painel. Também faz o anexo e a voz escolhidos na paleta "/".
import { pedir, type AvisoDaAba, type EstadoDaAba } from "./mensagens.ts";
import type { FavoritoDaBarra } from "./respostas-db.ts";
import { gravarAjustes, lerAjustes, ouvirAjustes, ouvirMudanca, seguirTema, type Ajustes } from "./ajustes.ts";
import { formatarMensagem } from "./formatar.ts";
import { ofertaVendavel } from "./regras-painel.ts";
import { formatarDuracao } from "../../src/lib/midias.ts";
import { anexarComBotao, bytesDaMidia, enviarAudioDeVoz, iniciarFluxoComConfirmacao, inserirNaConversa } from "./acoes.ts";
import { avisar, criarAviso, h } from "./ui.ts";
import { icone, type NomeIcone } from "./icones.ts";

seguirTema("whatsapp");

const ALTURA_BARRA = 42;
const ALTURA_ABERTA = 360; // confirmações e avisos aparecem por cima da conversa
const ORIGEM_WHATSAPP = "https://web.whatsapp.com";

// pede ao script da aba a altura e a largura do quadro (altura 0 esconde: sem login). A largura é a
// dos chips: o resto da faixa fica livre para os cliques do WhatsApp (seta de ir ao fim, clipe).
const ultimoEnvio = { altura: -1, largura: -1 };
function altura(px: number) {
  const aberta = px > ALTURA_BARRA;
  // soma dos chips: a fileira quebra o que não cabe, então a largura dela não diz o tamanho de todos
  const todos = [...chips.children].reduce((soma, c) => soma + (c as HTMLElement).offsetWidth + 6, 0);
  const largura = aberta ? 460 : Math.ceil(todos + 64);
  if (ultimoEnvio.altura === px && ultimoEnvio.largura === largura) return;
  ultimoEnvio.altura = px;
  ultimoEnvio.largura = largura;
  try {
    // só o tamanho vai na mensagem; destino: a página que embute a barra (o WhatsApp; na simulação, a página local)
    window.parent.postMessage({ fonte: "marcon-barra", altura: px, largura }, location.ancestorOrigins?.[0] ?? ORIGEM_WHATSAPP);
  } catch {
    // fora do WhatsApp (simulação): nada a fazer
  }
}

let confirmando = false;
let ligada = true;
const aviso = criarAviso();
function ajustarAltura() {
  altura(confirmando || !aviso.hidden ? ALTURA_ABERTA : ALTURA_BARRA);
}
new MutationObserver(ajustarAltura).observe(aviso, { attributes: true, attributeFilter: ["hidden"] });
// o quadro nasce escondido (sem layout, a largura medida sai errada): confere de tempos em tempos e
// reenvia só quando o tamanho mudou (altura() não repete o mesmo envio)
window.setInterval(ajustarAltura, 700);

const ICONE: Record<FavoritoDaBarra["tipo"], NomeIcone> = {
  fluxo: "fluxo",
  mensagem: "mensagem",
  audio: "onda",
  imagem: "foto",
  video: "video",
  documento: "documento",
};
const ACAO: Record<FavoritoDaBarra["tipo"], string> = {
  fluxo: "Iniciar fluxo",
  mensagem: "Pôr na caixa",
  audio: "Enviar áudio de voz",
  imagem: "Anexar foto",
  video: "Anexar vídeo",
  documento: "Anexar documento",
};

const chips = h("div", { class: "chips-barra", role: "toolbar", "aria-label": "Favoritos do Marcon" });
const esconder = h(
  "button",
  { class: "btn-icone esconder-barra", type: "button", "aria-label": "Esconder a barra de favoritos", title: "Esconder a barra (liga de novo em Ajustes, no painel)" },
  icone("fechar", 16),
);
esconder.addEventListener("click", () => gravarAjustes({ barra: false }));

// só a confirmação de fluxo abre dentro da barra (a de voz fica na página, acima dela)
const ACOES_FLUXO = {
  abrir: () => ((confirmando = true), ajustarAltura()),
  fechar: () => ((confirmando = false), ajustarAltura()),
};

const duracaoDe = (s: number | null | undefined) => (s ? formatarDuracao(s) : "");

function chip(f: FavoritoDaBarra, posicao: number) {
  const rotulo = `${ACAO[f.tipo]}: ${f.titulo}`;
  const atalho = posicao < 4 ? `Alt ${posicao + 1}` : "";
  const b = h(
    "button",
    { class: `chip chip-${f.tipo}`, type: "button", "aria-label": rotulo, title: atalho ? `${rotulo} (Alt+${posicao + 1})` : rotulo },
    icone(ICONE[f.tipo], 15),
    h("span", {}, f.titulo),
    atalho ? h("kbd", {}, atalho) : null,
  );
  b.addEventListener("click", async () => {
    if (b.disabled) return;
    if (f.tipo === "fluxo") {
      // a barra não entra em modo nenhum: quem anda é o motor
      b.disabled = true;
      await iniciarFluxoComConfirmacao(f.id, f.titulo, ACOES_FLUXO);
      b.disabled = false;
      return;
    }
    if (f.tipo === "mensagem") {
      b.disabled = true;
      await inserirNaConversa(f.texto ?? "");
      b.disabled = false;
      return;
    }
    if (f.tipo === "audio") {
      await enviarAudioDeVoz(f.titulo, () => bytesDaMidia(f.id), b, undefined, duracaoDe(f.duracao), true);
      return;
    }
    await anexarComBotao({ tipo: "anexarMidia", id: f.id }, b);
  });
  return b;
}

// o produto que o cliente citou na última mensagem: um toque põe o texto na caixa
function chipDaSugestao(s: NonNullable<EstadoDaAba["sugestao"]>) {
  const p = s.produto;
  const b = h(
    "button",
    { class: "chip chip-sugestao", type: "button", "aria-label": `Pôr na caixa: ${p.nome}`, title: `Pôr na caixa: ${p.nome}` },
    icone("brilho", 15),
    h("span", {}, p.nome),
  );
  b.addEventListener("click", async () => {
    if (b.disabled) return;
    b.disabled = true;
    // com variações, vai o texto do produto inteiro (e nada entra em "Você ofereceu agora")
    await inserirNaConversa(formatarMensagem(p), undefined, ofertaVendavel(p) ?? undefined);
    b.disabled = false;
  });
  return b;
}

const linha = h("div", { class: "linha-barra" });
function desenharLinha() {
  linha.replaceChildren(chips, esconder);
  ajustarAltura();
}

let favoritos: FavoritoDaBarra[] | null = null;
let comFluxos = true;
let sugestao: EstadoDaAba["sugestao"] = null;
function desenharChips() {
  if (!favoritos) return;
  // Ajustes: fluxos fora da barra somem antes de desenhar
  const lista = favoritos.filter((f) => comFluxos || f.tipo !== "fluxo");
  const itens: HTMLElement[] = lista.length > 0 ? lista.map(chip) : [h("span", { class: "detalhe barra-vazia" }, "Marque um item como favorito no painel.")];
  chips.replaceChildren(...(sugestao ? [chipDaSugestao(sugestao), ...itens] : itens));
  ajustarAltura();
}

async function lerSugestao() {
  const r = await pedir<EstadoDaAba>({ tipo: "estadoAba" });
  const nova = r.ok ? r.dados.sugestao : null;
  if (JSON.stringify(nova) === JSON.stringify(sugestao)) return;
  sugestao = nova;
  desenharChips();
}

let carregando = false;
async function carregar() {
  if (carregando) return;
  carregando = true;
  const r = await pedir<FavoritoDaBarra[]>({ tipo: "favoritos" });
  carregando = false;
  if (!r.ok) {
    // sem login: a barra some até o dono entrar no painel
    if (r.erro.includes("sessão")) return altura(0);
    chips.replaceChildren(h("span", { class: "detalhe barra-vazia" }, "Não deu para carregar os favoritos."));
    return ajustarAltura();
  }
  favoritos = r.dados;
  desenharChips();
}

document.getElementById("app")!.replaceChildren(h("div", { class: "barra" }, aviso, linha));
desenharLinha();
function comAjustes(a: Ajustes) {
  comFluxos = a.barraFluxos;
  ligada = a.barra;
  // desligada, o quadro só aparece para um aviso: sem os chips
  linha.hidden = !ligada;
  desenharChips();
}
lerAjustes().then(comAjustes);
ouvirAjustes(comAjustes);

// paleta "/": o arquivo ou o áudio escolhido sai daqui, como no clique no chip
function agir(r: Extract<AvisoDaAba, { tipo: "agirNaAba" }>) {
  const botao = h("button", { type: "button" }, r.titulo);
  if (r.acao === "voz") void enviarAudioDeVoz(r.titulo, () => bytesDaMidia(r.id), botao, undefined, r.duracao, true);
  else void anexarComBotao({ tipo: "anexarMidia", id: r.id }, botao);
}

// recados do script da aba (só os da aba em que este quadro está)
const minhaAba = new Promise<number | undefined>((resolve) => {
  if (!chrome.tabs?.getCurrent) return resolve(undefined);
  chrome.tabs.getCurrent((t) => resolve(t?.id));
});
chrome.runtime.onMessage?.addListener((recado: AvisoDaAba, remetente) => {
  if (remetente.id !== chrome.runtime.id || !remetente.tab) return false;
  void minhaAba.then((aba) => {
    if (aba !== undefined && remetente.tab?.id !== aba) return;
    if (recado.tipo === "abaMudou") void lerSugestao();
    else if (recado.tipo === "atalhoAlt" && ligada) {
      const alvo = chips.querySelectorAll<HTMLButtonElement>(".chip:not(.chip-sugestao)")[recado.posicao - 1];
      alvo?.click();
    } else if (recado.tipo === "agirNaAba") agir(recado);
  });
  return false;
});
void lerSugestao();

// o dono mudou algo no painel (favorito, item novo), voltou à aba ou entrou: recarrega
ouvirMudanca(carregar);
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && carregar());
chrome.storage.onChanged.addListener((mudou, area) => {
  if (area === "local" && Object.keys(mudou).some((k) => k.startsWith("sb-") && k.endsWith("-auth-token"))) carregar();
});
carregar();
