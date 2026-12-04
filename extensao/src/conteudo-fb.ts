// Roda no www.facebook.com. Só faz isto, sempre a pedido da própria extensão e depois de um clique do
// dono: diz qual conversa está escolhida, coloca o texto na caixa ou um arquivo na prévia de anexo.
// Nunca envia, não lê mensagens, não pede nada ao service worker e não roda fluxo automático.
import { acompanharCaixa, anexarNoFacebook, conversaDoFacebook, inserirNoFacebook } from "./conversa-fb.ts";
import { montarArquivo } from "./anexar.ts";
import type { PedidoAba } from "./mensagens.ts";
import { alternarPainel, recolherPainel } from "./painel-embutido.ts";

acompanharCaixa();

chrome.runtime.onMessage.addListener((pedido: PedidoAba, remetente, responder) => {
  if (remetente.id !== chrome.runtime.id) return false;
  if (pedido.tipo === "conversa") {
    responder(conversaDoFacebook());
    return false;
  }
  if (pedido.tipo === "inserir") {
    inserirNoFacebook(String(pedido.texto ?? ""))
      .then(responder)
      .catch(() => responder({ ok: false, motivo: "nao-entrou" }));
    return true;
  }
  if (pedido.tipo === "anexar") {
    Promise.resolve()
      .then(() => anexarNoFacebook(montarArquivo(pedido.arquivo), String(pedido.conversa ?? "")))
      .then(responder)
      .catch(() => responder({ ok: false, motivo: "nao-abriu" }));
    return true;
  }
  if (pedido.tipo === "alternarPainel") {
    alternarPainel();
    responder({ ok: true });
    return false;
  }
  if (pedido.tipo === "recolherPainel") {
    recolherPainel(pedido.recolhido, pedido.altura);
    responder({ ok: true });
    return false;
  }
  return false;
});
