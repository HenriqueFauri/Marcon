// Roda dentro do web.whatsapp.com. Só faz isto, sempre a pedido da própria extensão:
// 1) coloca o texto pronto na caixa de mensagem (sem enviar);
// 2) coloca uma foto ou PDF na prévia de anexo do WhatsApp (sem enviar);
// 3) diz o nome da conversa aberta e, depois do clique do dono em "Enviar áudio de voz" confirmado
//    para essa conversa, manda UM áudio de voz por pagina.ts (mundo da página, WA-JS);
// 4) mostra ou esconde o painel embutido (painel-embutido.ts);
// 5) põe a barra de favoritos (página da própria extensão, num quadro) acima da caixa de mensagem,
//    olhando só onde fica o rodapé da conversa aberta (barra-aba.ts).
// 6) fluxos automáticos (desde a 0.6.0, só com o interruptor "Fluxos ligados" do painel): o motor
//    (fluxos-aba.ts e motor.ts) recebe as mensagens novas da página, confere as condições e envia os
//    passos. Fala com o banco só pelo service worker, com os pedidos "motor*".
// 7) autocomplete com / na caixa (atalhos-aba.ts, desde a 0.8.3): menu de mensagens rápidas que troca o
//    "/termo" pelo texto preenchido. Nunca envia. Só pede ao service worker a lista, com "atalhos".
import { acharCaixa, inserirTexto } from "./inserir.ts";
import { anexarArquivo, montarArquivo } from "./anexar.ts";
import { falarComPagina } from "./voz.ts";
import type { PedidoAba } from "./mensagens.ts";
import { iniciarBarra } from "./barra-aba.ts";
import { iniciarAtalhos } from "./atalhos-aba.ts";
import { dispararManual, iniciarFluxos, pararConversa, recarregarFluxos, retomarConversa, retratoDoMotor } from "./fluxos-aba.ts";

import { alternarPainel, recolherPainel } from "./painel-embutido.ts";

chrome.runtime.onMessage.addListener((pedido: PedidoAba, remetente, responder) => {
  if (remetente.id !== chrome.runtime.id) return false;
  if (pedido.tipo === "inserir") {
    inserirTexto(String(pedido.texto ?? ""))
      .then(responder)
      .catch(() => responder({ ok: false, motivo: "nao-entrou" }));
    return true;
  }
  if (pedido.tipo === "anexar") {
    Promise.resolve()
      .then(() => anexarArquivo(montarArquivo(pedido.arquivo)))
      .then(responder)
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
    responder({ ok: true, dados: retratoDoMotor() });
    return false;
  }
  if (pedido.tipo === "pararFluxo" || pedido.tipo === "retomarFluxo") {
    const conversa = String(pedido.conversa ?? "");
    (pedido.tipo === "pararFluxo" ? pararConversa(conversa) : retomarConversa(conversa)).then(() => responder({ ok: true, dados: retratoDoMotor() }));
    return true;
  }
  if (pedido.tipo === "dispararFluxo") {
    dispararManual(pedido.fluxo, String(pedido.conversa ?? ""), String(pedido.nome ?? "")).then((r) => responder({ ok: true, dados: r }));
    return true;
  }
  if (pedido.tipo === "recarregarFluxos") {
    recarregarFluxos().then(() => responder({ ok: true, dados: retratoDoMotor() }));
    return true;
  }
  if (pedido.tipo === "alternarPainel") {
    alternarPainel();
    responder({ ok: true });
  }
  if (pedido.tipo === "recolherPainel") {
    recolherPainel(pedido.recolhido, pedido.altura);
    responder({ ok: true });
    return false;
  }
  return false;
});

iniciarBarra();
iniciarFluxos();
iniciarAtalhos();
