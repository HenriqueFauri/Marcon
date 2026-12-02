// Roda dentro do web.whatsapp.com. Só faz isto, sempre a pedido da própria extensão:
// 1) coloca o texto pronto na caixa de mensagem (sem enviar);
// 2) coloca uma foto ou PDF na prévia de anexo do WhatsApp (sem enviar);
// 3) diz o nome da conversa aberta e, depois do clique do dono em "Enviar áudio de voz" confirmado
//    para essa conversa, manda UM áudio de voz por pagina.ts (mundo da página, WA-JS);
// 4) no navegador sem painel lateral, mostra ou esconde o painel embutido;
// 5) põe a barra de favoritos (página da própria extensão, num quadro) acima da caixa de mensagem,
//    olhando só onde fica o rodapé da conversa aberta (barra-aba.ts).
// 6) fluxos automáticos (desde a 0.6.0, só com o interruptor "Fluxos ligados" do painel): o motor
//    (fluxos-aba.ts e motor.ts) recebe as mensagens novas da página, confere as condições e envia os
//    passos. Fala com o banco só pelo service worker, com os pedidos "motor*".
import { acharCaixa, inserirTexto } from "./inserir.ts";
import { anexarArquivo, montarArquivo } from "./anexar.ts";
import { falarComPagina } from "./voz.ts";
import type { PedidoAba } from "./mensagens.ts";
import { iniciarBarra } from "./barra-aba.ts";
import { iniciarFluxos, pararConversa, recarregarFluxos, retomarConversa, retratoDoMotor } from "./fluxos-aba.ts";

const ID_PAINEL = "marcon-painel-embutido";

function alternarPainel() {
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
    "width:380px",
    "max-width:100vw",
    "height:100vh",
    "z-index:2147483647",
    "box-shadow:-8px 0 24px rgba(0,0,0,.18)",
    "background:#f2f2f7",
  ].join(";");
  const quadro = document.createElement("iframe");
  quadro.src = chrome.runtime.getURL("painel.html?modo=embutido");
  // microfone: gravar áudio no painel embutido (o WhatsApp pode não repassar; aí o painel avisa)
  quadro.allow = "clipboard-write; microphone";
  quadro.title = "Marcon";
  quadro.style.cssText = "border:0;width:100%;height:100%;display:block";
  caixa.appendChild(quadro);
  document.documentElement.appendChild(caixa);
}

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
  if (pedido.tipo === "recarregarFluxos") {
    recarregarFluxos().then(() => responder({ ok: true, dados: retratoDoMotor() }));
    return true;
  }
  if (pedido.tipo === "alternarPainel") {
    alternarPainel();
    responder({ ok: true });
  }
  if (pedido.tipo === "recolherPainel") {
    const caixa = document.getElementById(ID_PAINEL);
    if (caixa) {
      if (pedido.recolhido) {
        const altura = Math.max(240, Math.min(window.innerHeight - 24, pedido.altura ?? 320));
        caixa.style.width = "52px";
        caixa.style.height = `${altura}px`;
        caixa.style.top = "50%";
        caixa.style.transform = "translateY(-50%)";
        caixa.style.borderRadius = "26px 0 0 26px";
        caixa.style.overflow = "hidden";
      } else {
        caixa.style.width = "380px";
        caixa.style.height = "100vh";
        caixa.style.top = "0";
        caixa.style.transform = "";
        caixa.style.borderRadius = "";
        caixa.style.overflow = "";
      }
    }
    responder({ ok: true });
    return false;
  }
  return false;
});

iniciarBarra();
iniciarFluxos();
