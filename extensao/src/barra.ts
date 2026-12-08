// Barra de favoritos: página da extensão que o script da aba do WhatsApp põe embaixo da caixa de
// mensagem (iframe). Chips com os itens favoritos. Um clique faz UMA coisa: mensagem vai para a caixa
// (sem enviar), foto, vídeo e documento abrem a prévia do WhatsApp (quem envia é o dono, na prévia) e
// o áudio vai como mensagem de voz, com a confirmação do nome da conversa (Ajustes). A sequência abre a
// confirmação com o nome da conversa e, confirmada, a barra avança passo a passo: um clique, uma ação,
// nada anda sozinho (o estado fica só em memória). Por ser página
// da extensão, fala com o service worker como o painel; o script da aba só posiciona e mostra a barra.
import { pedir } from "./mensagens.ts";
import type { FavoritoDaBarra } from "./respostas-db.ts";
import { aplicarTema, CHAVE_TEMA, gravarAjustes, lerAjustes, ouvirAjustes, ouvirMudanca, temaGuardado } from "./ajustes.ts";
import { anexarComBotao, bytesDaMidia, confirmarComecoDeSequencia, enviarAudioDeVoz, iniciarFluxoComConfirmacao, inserirNaConversa } from "./acoes.ts";
import { INICIO, acaoAtual, depoisDaAcao, pular, rotuloDaAcao, rotuloProgresso, terminou, type Acao, type Posicao, type Roteiro } from "./sequencias.ts";
import { avisar, criarAviso, h } from "./ui.ts";
import { icone, type NomeIcone } from "./icones.ts";

aplicarTema(temaGuardado(), false);
// o dono trocou o tema no painel (mesma origem): a barra acompanha
window.addEventListener("storage", (e) => e.key === CHAVE_TEMA && aplicarTema(temaGuardado(), false));

const ALTURA_BARRA = 48;
const ALTURA_ABERTA = 360; // confirmações e avisos aparecem por cima da conversa
const ORIGEM_WHATSAPP = "https://web.whatsapp.com";

// pede ao script da aba a altura e a largura do quadro (altura 0 esconde: sem login). A largura é a
// dos chips: o resto da faixa fica livre para os cliques do WhatsApp (seta de ir ao fim, clipe).
const ultimoEnvio = { altura: -1, largura: -1 };
function altura(px: number) {
  const aberta = px > ALTURA_BARRA;
  const largura = aberta || seq ? 460 : Math.ceil(chips.scrollWidth + 62);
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
// sequência em andamento nesta barra (some ao recarregar a aba; o painel guarda a própria)
let seq: { roteiro: Roteiro; pos: Posicao } | null = null;
let seqOcupada = false;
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
  sequencia: "lista",
  mensagem: "mensagem",
  audio: "onda",
  imagem: "foto",
  video: "video",
  documento: "documento",
};
const ACAO: Record<FavoritoDaBarra["tipo"], string> = {
  fluxo: "Iniciar fluxo",
  sequencia: "Começar sequência",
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

const ACOES_AUDIO = {
  abrir: () => ((confirmando = true), ajustarAltura()),
  fechar: () => ((confirmando = false), ajustarAltura()),
  // na barra o áudio sempre pergunta o nome da conversa (o chip fica colado na caixa de mensagem)
  sempre: true,
};

// faz a ação do passo (a mesma do painel); true quando o texto entrou ou a prévia abriu
async function agir(a: Acao, botao: HTMLButtonElement): Promise<boolean> {
  if (a.tipo === "texto") return inserirNaConversa(a.texto);
  if (a.midia.tipo === "audio") return enviarAudioDeVoz(a.midia.titulo, () => bytesDaMidia(a.midia.id), botao, undefined, ACOES_AUDIO);
  return anexarComBotao({ tipo: "anexarMidia", id: a.midia.id }, botao);
}

function chip(f: FavoritoDaBarra) {
  const b = h("button", { class: `chip chip-${f.tipo}`, type: "button", "aria-label": `${ACAO[f.tipo]}: ${f.titulo}`, title: `${ACAO[f.tipo]}: ${f.titulo}` }, icone(ICONE[f.tipo], 15), h("span", {}, f.titulo));
  b.addEventListener("click", async () => {
    if (b.disabled) return;
    if (f.tipo === "fluxo") {
      // a barra não entra em modo nenhum: quem anda é o motor
      b.disabled = true;
      await iniciarFluxoComConfirmacao(f.id, f.titulo, ACOES_AUDIO);
      b.disabled = false;
      return;
    }
    if (f.tipo === "sequencia") {
      const roteiro = f.roteiro;
      if (!roteiro || roteiro.passos.length === 0) return;
      b.disabled = true;
      const sim = await confirmarComecoDeSequencia(f.titulo, roteiro.passos.length, ACOES_AUDIO);
      b.disabled = false;
      if (!sim) return;
      seq = { roteiro, pos: INICIO };
      desenharLinha();
      return;
    }
    if (f.tipo === "mensagem") {
      b.disabled = true;
      await inserirNaConversa(f.texto ?? "");
      b.disabled = false;
      return;
    }
    if (f.tipo === "audio") {
      await enviarAudioDeVoz(f.titulo, () => bytesDaMidia(f.id), b, undefined, ACOES_AUDIO);
      return;
    }
    await anexarComBotao({ tipo: "anexarMidia", id: f.id }, b);
  });
  return b;
}

// Modo sequência: [ nome · passo ] [ ação ] [ Pular ] [ x ]. Cada clique faz UMA ação e só então
// aponta para a próxima; o botão fica travado até a ação voltar (clique duplo não repete).
function linhaSequencia(s: { roteiro: Roteiro; pos: Posicao }) {
  const { roteiro, pos } = s;
  const fim = terminou(roteiro, pos);
  const progresso = rotuloProgresso(roteiro, pos);
  const rotulo = fim ? progresso : `${roteiro.titulo} · ${progresso}`;
  const info = h("span", { class: "seq-info", title: rotulo }, rotulo);
  const sair = () => {
    seq = null;
    desenharLinha();
  };
  if (fim) {
    const pronto = h("button", { class: "btn-pequeno destaque", type: "button" }, "Pronto");
    pronto.addEventListener("click", sair);
    return [info, pronto];
  }
  const acao = acaoAtual(roteiro, pos)!;
  const principal = h("button", { class: "btn-pequeno destaque seq-acao", type: "button" }, rotuloDaAcao(acao));
  const pularB = h("button", { class: "btn-pequeno neutro", type: "button" }, "Pular");
  const parar = h("button", { class: "btn-icone esconder-barra", type: "button", "aria-label": "Parar a sequência", title: "Parar a sequência" }, icone("fechar", 16));
  principal.addEventListener("click", async () => {
    if (seqOcupada || !seq) return;
    seqOcupada = true;
    // texto desabilita aqui; áudio e mídia (anexarComBotao) recusam se já vier disabled
    if (acao.tipo === "texto") principal.disabled = true;
    pularB.disabled = true;
    const deu = await agir(acao, principal);
    seqOcupada = false;
    if (deu && seq) seq = { ...seq, pos: depoisDaAcao(seq.roteiro, seq.pos) };
    desenharLinha();
  });
  pularB.addEventListener("click", () => {
    if (seqOcupada || !seq) return;
    seq = { ...seq, pos: pular(seq.roteiro, seq.pos) };
    desenharLinha();
  });
  parar.addEventListener("click", () => !seqOcupada && sair());
  return [info, principal, pularB, parar];
}

const linha = h("div", { class: "linha-barra" });
function desenharLinha() {
  linha.classList.toggle("em-sequencia", !!seq);
  linha.replaceChildren(...(seq ? linhaSequencia(seq) : [chips, esconder]));
  ajustarAltura();
}

let favoritos: FavoritoDaBarra[] | null = null;
let comSequencias = true;
let comFluxos = true;
function desenharChips() {
  if (!favoritos) return;
  // Ajustes: sequências fora da barra somem antes de desenhar
  const lista = favoritos.filter((f) => (comSequencias || f.tipo !== "sequencia") && (comFluxos || f.tipo !== "fluxo"));
  chips.replaceChildren(
    ...(lista.length > 0 ? lista.map(chip) : [h("span", { class: "detalhe barra-vazia" }, "Toque no coração de um item no painel do Marcon e ele aparece aqui.")]),
  );
  ajustarAltura();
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
  // a sequência em andamento segue com o roteiro que já tem; a lista nova vale na próxima vez
  favoritos = r.dados;
  desenharChips();
}

document.getElementById("app")!.replaceChildren(h("div", { class: "barra" }, aviso, linha));
desenharLinha();
lerAjustes().then((a) => {
  comSequencias = a.barraSequencias;
  comFluxos = a.barraFluxos;
  desenharChips();
});
ouvirAjustes((a) => {
  comSequencias = a.barraSequencias;
  comFluxos = a.barraFluxos;
  desenharChips();
});

// o dono mudou algo no painel (favorito, item novo), voltou à aba ou entrou: recarrega
ouvirMudanca(carregar);
document.addEventListener("visibilitychange", () => document.visibilityState === "visible" && carregar());
chrome.storage.onChanged.addListener((mudou, area) => {
  if (area === "local" && Object.keys(mudou).some((k) => k.startsWith("sb-") && k.endsWith("-auth-token"))) carregar();
});
carregar();
