// Roda dentro do web.whatsapp.com. Só faz isto, sempre a pedido da própria extensão ou do dono:
// 1) coloca o texto pronto na caixa de mensagem (sem enviar) e oferece o Desfazer por 5 s;
// 2) coloca uma foto ou PDF na prévia de anexo do WhatsApp (sem enviar), com a legenda quando pedida;
// 3) diz o nome da conversa aberta e, depois do clique do dono em "Enviar voz" confirmado para essa
//    conversa, manda UM áudio de voz por pagina.ts (mundo da página, WA-JS);
// 4) mostra o painel embutido nos modos Lateral, Recolhido e Só na caixa (painel-embutido.ts, pilula.ts);
// 5) põe a barra de favoritos (página da própria extensão, num quadro) acima da caixa de mensagem
//    (barra-aba.ts), com Alt+1 a Alt+4, e desenha a confirmação de voz e o Desfazer (acima.ts).
// 6) fluxos automáticos (desde a 0.6.0, só com o interruptor "Fluxos ligados" do painel): o motor
//    (fluxos-aba.ts e motor.ts) recebe as mensagens novas da página, confere as condições e envia os
//    passos. Fala com o banco só pelo service worker, com os pedidos "motor*".
// 7) paleta com / na caixa (atalhos-aba.ts): mensagens, arquivos e produtos. Nunca envia.
// 8) conversa à vista (conversa-aba.ts): nome, telefone, sugestão de produto pela última mensagem do
//    cliente e "Você ofereceu agora". Fica só neste computador; nada vai a servidor.
import { acharCaixa, inserirTexto, textoDaCaixa, type ResultadoInsercao } from "./inserir.ts";
import { anexarArquivo, montarArquivo } from "./anexar.ts";
import { falarComPagina } from "./voz.ts";
import type { AvisoDaAba, EstadoDaAba, PedidoAba } from "./mensagens.ts";
import { barraLigada, iniciarBarra, topoDaBarra } from "./barra-aba.ts";
import { iniciarAtalhos } from "./atalhos-aba.ts";
import { dispararManual, iniciarFluxos, pararConversa, recarregarFluxos, retomarConversa, retratoDoMotor } from "./fluxos-aba.ts";
import { alternarPainel, definirModo, iniciarPainel, menuRecolhido, modoDoPainel, ouvirModo, temaDoPainel } from "./painel-embutido.ts";
import { ancorar, confirmarVoz, conversaMudou, esconderDesfazer, fecharVoz, mostrarDesfazer, posicionar } from "./acima.ts";
import { avisarConversa, conversaAtual, iniciarConversa, ofertas, ouvirConversa, sugestaoAtual } from "./conversa-aba.ts";
import { configurarDesfazer, desfazer, guardarDesfazer } from "./desfazer-aba.ts";
import { iniciarTema } from "./tema-aba.ts";
import { conferirPilula, iniciarPilula } from "./pilula.ts";
import type { Oferta } from "./regras-painel.ts";

const avisarQuadros = (recado: AvisoDaAba) => void chrome.runtime.sendMessage(recado)?.catch?.(() => {});

// Inserir: guarda o que havia na caixa (Desfazer) e marca o produto oferecido
export async function inserirComDesfazer(texto: string, oferta?: Oferta): Promise<ResultadoInsercao> {
  const antes = acharCaixa();
  const textoAntes = antes ? textoDaCaixa(antes) : "";
  const r = await inserirTexto(texto);
  const caixa = acharCaixa();
  if (!r.ok || !caixa) return r;
  registrarDesfazer(caixa, textoAntes, oferta);
  return r;
}

function registrarDesfazer(caixa: HTMLElement, textoAntes: string, oferta?: Oferta) {
  const nova = !!oferta && ofertas.registrar(oferta);
  guardarDesfazer(
    caixa,
    textoAntes,
    nova
      ? () => {
          ofertas.tirar(oferta!.chave);
          avisarConversa();
        }
      : undefined,
  );
  if (nova) avisarConversa();
}

function estado(): EstadoDaAba {
  const modo = modoDoPainel() ?? "lateral";
  return { site: "whatsapp", modo, conversa: conversaAtual(), sugestao: sugestaoAtual(), ofertas: ofertas.lista(), desfazer: false };
}

chrome.runtime.onMessage.addListener((pedido: PedidoAba, remetente, responder) => {
  // recados deste mesmo script (e dos de outras abas) não são pedidos
  if (remetente.id !== chrome.runtime.id || remetente.tab) return false;
  const feito = (dados: unknown = true) => responder({ ok: true, dados });
  if (pedido.tipo === "inserir") {
    inserirComDesfazer(String(pedido.texto ?? ""), pedido.oferta)
      .then(responder)
      .catch(() => responder({ ok: false, motivo: "nao-entrou" }));
    return true;
  }
  if (pedido.tipo === "anexar") {
    Promise.resolve()
      .then(() => anexarArquivo(montarArquivo(pedido.arquivo), document, pedido.legenda))
      .then((r) => {
        if (r.ok && pedido.oferta && ofertas.registrar(pedido.oferta)) avisarConversa();
        responder(r);
      })
      .catch(() => responder({ ok: false, motivo: "nao-abriu" }));
    return true;
  }
  if (pedido.tipo === "conversa") {
    falarComPagina("conversa", {}, pedido.prazo ?? 5000).then(responder);
    return true;
  }
  if (pedido.tipo === "caixaTemTexto") {
    // só sim ou não: a mensagem de voz chegaria antes de um texto que ainda está na caixa
    responder({ ok: true, temTexto: (acharCaixa()?.textContent ?? "").trim().length > 0 });
    return false;
  }
  if (pedido.tipo === "enviarVoz") {
    // o envio espera a confirmação do servidor do WhatsApp: prazo maior
    falarComPagina("enviarVoz", { conversa: pedido.conversa, base64: pedido.base64 }, 60000).then(responder);
    return true;
  }
  if (pedido.tipo === "fluxosEstado") {
    feito(retratoDoMotor());
    return false;
  }
  if (pedido.tipo === "pararFluxo" || pedido.tipo === "retomarFluxo") {
    const conversa = String(pedido.conversa ?? "");
    (pedido.tipo === "pararFluxo" ? pararConversa(conversa) : retomarConversa(conversa)).then(() => feito(retratoDoMotor()));
    return true;
  }
  if (pedido.tipo === "dispararFluxo") {
    dispararManual(pedido.fluxo, String(pedido.conversa ?? ""), String(pedido.nome ?? "")).then(feito);
    return true;
  }
  if (pedido.tipo === "recarregarFluxos") {
    recarregarFluxos().then(() => feito(retratoDoMotor()));
    return true;
  }
  if (pedido.tipo === "estado") {
    feito(estado());
    return false;
  }
  if (pedido.tipo === "modoPainel") {
    definirModo(pedido.modo, pedido.salvar !== false);
    feito();
    return false;
  }
  if (pedido.tipo === "menuRecolhido") {
    menuRecolhido(pedido.aberto);
    feito();
    return false;
  }
  if (pedido.tipo === "confirmarVoz") {
    confirmarVoz(pedido).then(feito);
    return true;
  }
  if (pedido.tipo === "fecharVoz") {
    fecharVoz();
    feito();
    return false;
  }
  if (pedido.tipo === "desfazer") {
    desfazer().then(feito);
    return true;
  }
  if (pedido.tipo === "vendaFeita") {
    ofertas.limpar();
    avisarConversa();
    feito();
    return false;
  }
  if (pedido.tipo === "alternarPainel") {
    alternarPainel();
    responder({ ok: true });
  }
  return false;
});

// com a prévia de foto aberta há uma caixa de legenda fora da lista e do rodapé
function previaAberta() {
  return [...document.querySelectorAll<HTMLElement>('[contenteditable="true"]')].some(
    (el) => !el.closest("#side") && !el.closest("#main footer") && !el.closest("[data-marcon-caixa]") && el.getClientRects().length > 0,
  );
}

// Alt+1 a Alt+4: os quatro primeiros favoritos da barra. Só com a conversa aberta e o foco na página
// (teclas dentro do painel não chegam aqui) e nunca por tecla fabricada pela página.
window.addEventListener(
  "keydown",
  (ev) => {
    const n = /^(?:Digit|Numpad)([1-4])$/.exec(ev.code ?? "")?.[1];
    if (!n || !ev.isTrusted || !ev.altKey || ev.ctrlKey || ev.metaKey || ev.shiftKey || ev.repeat) return;
    if (!barraLigada() || !acharCaixa() || previaAberta()) return;
    ev.preventDefault();
    ev.stopImmediatePropagation();
    avisarQuadros({ tipo: "atalhoAlt", posicao: Number(n) });
  },
  true,
);

configurarDesfazer(
  () => conversaAtual()?.id ?? null,
  (ativo) => (ativo ? mostrarDesfazer(() => void desfazer()) : esconderDesfazer()),
);
ouvirConversa(() => {
  conversaMudou(conversaAtual()?.id ?? null);
  avisarQuadros({ tipo: "abaMudou" });
});
ouvirModo(() => {
  conferirPilula();
  avisarQuadros({ tipo: "abaMudou" });
});

iniciarTema("whatsapp", (tema) => {
  temaDoPainel(tema);
  conferirPilula();
  posicionar();
});
ancorar(topoDaBarra);
iniciarBarra();
iniciarFluxos();
iniciarAtalhos(registrarDesfazer);
iniciarConversa();
void iniciarPainel();
iniciarPilula();
