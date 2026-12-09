// Barra de favoritos: página da extensão que o script da aba do WhatsApp põe embaixo da caixa de
// mensagem (iframe). Chips com os itens favoritos. Um clique faz UMA coisa: mensagem vai para a caixa
// (sem enviar), foto, vídeo e documento abrem a prévia do WhatsApp (quem envia é o dono, na prévia) e
// o áudio vai como mensagem de voz, com a confirmação do nome da conversa (Ajustes). Por ser página
// da extensão, fala com o service worker como o painel; o script da aba só posiciona e mostra a barra.
import { pedir } from "./mensagens.ts";
import type { FavoritoDaBarra } from "./respostas-db.ts";
import { aplicarTema, CHAVE_TEMA, gravarAjustes, lerAjustes, ouvirAjustes, ouvirMudanca, temaGuardado } from "./ajustes.ts";
import { anexarComBotao, bytesDaMidia, enviarAudioDeVoz, iniciarFluxoComConfirmacao, inserirNaConversa } from "./acoes.ts";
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
  const largura = aberta ? 460 : Math.ceil(chips.scrollWidth + 62);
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

const ACOES_AUDIO = {
  abrir: () => ((confirmando = true), ajustarAltura()),
  fechar: () => ((confirmando = false), ajustarAltura()),
  // na barra o áudio sempre pergunta o nome da conversa (o chip fica colado na caixa de mensagem)
  sempre: true,
};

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

const linha = h("div", { class: "linha-barra" });
function desenharLinha() {
  linha.replaceChildren(chips, esconder);
  ajustarAltura();
}

let favoritos: FavoritoDaBarra[] | null = null;
let comFluxos = true;
function desenharChips() {
  if (!favoritos) return;
  // Ajustes: fluxos fora da barra somem antes de desenhar
  const lista = favoritos.filter((f) => comFluxos || f.tipo !== "fluxo");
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
  favoritos = r.dados;
  desenharChips();
}

document.getElementById("app")!.replaceChildren(h("div", { class: "barra" }, aviso, linha));
desenharLinha();
lerAjustes().then((a) => {
  comFluxos = a.barraFluxos;
  desenharChips();
});
ouvirAjustes((a) => {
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
