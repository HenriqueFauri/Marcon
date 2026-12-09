// Roda no www.facebook.com. Só faz isto, sempre a pedido da própria extensão e depois de um clique do
// dono: diz qual conversa está escolhida, coloca o texto na caixa ou um arquivo na prévia de anexo (com
// a legenda quando pedida) e desfaz o último texto. Nunca envia, não lê mensagens, não pede nada ao
// service worker e não roda fluxo automático. Ao painel só avisa que algo mudou.
import { acompanharCaixa, anexarNoFacebook, caixaEscolhida, conversaDoFacebook, inserirNoFacebook } from "./conversa-fb.ts";
import { montarArquivo } from "./anexar.ts";
import { textoDaCaixa } from "./inserir.ts";
import type { AvisoDaAba, EstadoDaAba, PedidoAba } from "./mensagens.ts";
import { alternarPainel, definirModo, iniciarPainel, menuRecolhido, modoDoPainel, ouvirModo, temaDoPainel } from "./painel-embutido.ts";
import { configurarDesfazer, desfazer, guardarDesfazer, podeDesfazer } from "./desfazer-aba.ts";
import { iniciarTema } from "./tema-aba.ts";
import { OfertasDaConversa, type Oferta } from "./regras-painel.ts";

const ofertas = new OfertasDaConversa();
const avisarQuadros = () => void chrome.runtime.sendMessage({ tipo: "abaMudou" } satisfies AvisoDaAba)?.catch?.(() => {});

function conversa() {
  const r = conversaDoFacebook();
  return r.ok ? { id: r.conversa.id, nome: r.conversa.nome, individual: true } : null;
}

function conferirConversa() {
  if (ofertas.trocar(conversa()?.id ?? null)) avisarQuadros();
}

let conversaVista = "";
function conferirTroca() {
  const agora = JSON.stringify(conversa());
  conferirConversa();
  if (agora === conversaVista) return;
  conversaVista = agora;
  avisarQuadros();
}

async function inserir(texto: string, oferta?: Oferta) {
  const caixa = caixaEscolhida();
  const antes = caixa ? textoDaCaixa(caixa) : "";
  const r = await inserirNoFacebook(texto);
  if (!r.ok || !caixa) return r;
  conferirConversa();
  const nova = !!oferta && ofertas.registrar(oferta);
  guardarDesfazer(caixa, antes, nova ? () => (ofertas.tirar(oferta!.chave), avisarQuadros()) : undefined);
  if (nova) avisarQuadros();
  return r;
}

chrome.runtime.onMessage.addListener((pedido: PedidoAba, remetente, responder) => {
  if (remetente.id !== chrome.runtime.id || remetente.tab) return false;
  const feito = (dados: unknown = true) => responder({ ok: true, dados });
  if (pedido.tipo === "conversa") {
    responder(conversaDoFacebook());
    return false;
  }
  if (pedido.tipo === "inserir") {
    inserir(String(pedido.texto ?? ""), pedido.oferta)
      .then(responder)
      .catch(() => responder({ ok: false, motivo: "nao-entrou" }));
    return true;
  }
  if (pedido.tipo === "anexar") {
    Promise.resolve()
      .then(() => anexarNoFacebook(montarArquivo(pedido.arquivo), String(pedido.conversa ?? "")))
      .then(async (r) => {
        if (!r.ok) return responder(r);
        // a legenda vai na mesma caixa da foto; só a oferta entra mesmo se o texto falhar
        const legenda = pedido.legenda ? await inserirNoFacebook(pedido.legenda) : null;
        conferirConversa();
        if (pedido.oferta && ofertas.registrar(pedido.oferta)) avisarQuadros();
        responder(legenda && !legenda.ok ? { ...r, semLegenda: true } : r);
      })
      .catch(() => responder({ ok: false, motivo: "nao-abriu" }));
    return true;
  }
  if (pedido.tipo === "estado") {
    const modo = modoDoPainel() ?? "lateral";
    conferirConversa();
    feito({ site: "facebook", modo, conversa: conversa(), sugestao: null, ofertas: ofertas.lista(), desfazer: podeDesfazer() } satisfies EstadoDaAba);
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
  if (pedido.tipo === "desfazer") {
    desfazer().then(feito);
    return true;
  }
  if (pedido.tipo === "vendaFeita") {
    ofertas.limpar();
    avisarQuadros();
    feito();
    return false;
  }
  if (pedido.tipo === "alternarPainel") {
    alternarPainel();
    responder({ ok: true });
  }
  return false;
});

acompanharCaixa();
configurarDesfazer(
  () => conversa()?.id ?? null,
  () => avisarQuadros(),
);
ouvirModo(avisarQuadros);
iniciarTema("facebook", temaDoPainel);
void iniciarPainel();
// a conversa à vista só é conferida com o painel aberto
window.setInterval(() => modoDoPainel() && document.visibilityState === "visible" && conferirTroca(), 1500);
