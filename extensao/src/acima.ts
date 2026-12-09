// Acima da caixa de mensagem do WhatsApp, desenhado pelo script da aba: a confirmação do áudio de voz
// (.pend) e o aviso Desfazer. Ficam em cima dos chips da barra. Só a extensão pede (mensagem interna) e
// só o clique do dono responde; Enter não envia (o foco nasce em Cancelar).
import { criarHost } from "./estilo-aba.ts";
import { temaDaAba } from "./tema-aba.ts";

const ESTILO = `
.raiz { display: flex; flex-direction: column; gap: 6px; padding: 0 12px 6px; font-size: 13px; line-height: 1.35; }
.pend { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 12px; background: var(--brand-tint); color: var(--ink); pointer-events: auto; }
.miniatura { flex: none; width: 36px; height: 36px; border-radius: 10px; display: flex; align-items: center; justify-content: center; background: var(--surface); color: var(--brand-text); }
.texto { flex: 1 1 180px; min-width: 0; overflow-wrap: anywhere; }
.texto small { display: block; font-size: 12px; color: var(--ink-muted); }
.rascunho { flex: 0 0 100%; color: var(--warning); }
.botao { padding: 5px 12px; border-radius: 999px; background: var(--surface); color: var(--ink); font-weight: 600; font-size: 13px; }
.botao.destaque { background: var(--brand-gradient); color: var(--on-brand); }
.desfazer { align-self: flex-start; display: flex; align-items: center; gap: 10px; padding: 5px 12px; border-radius: 999px; background: var(--ink); color: var(--surface); pointer-events: auto; }
.desfazer button { background: none; padding: 0; font-weight: 600; color: var(--brand); }
`;

export interface PedidoDeVoz {
  conversa: string;
  nome: string;
  titulo: string;
  duracao: string;
  rascunho: boolean;
}
export type RespostaDeVoz = "enviar" | "cancelar" | "mudou";

let pecas: { host: HTMLDivElement; raiz: HTMLDivElement } | null = null;
let pend: { el: HTMLElement; conversa: string; responder: ((r: RespostaDeVoz) => void) | null } | null = null;
let desfazerEl: HTMLElement | null = null;
let aoPosicionar: () => number = () => 0;

// o topo do que já está acima do rodapé (a barra de chips); definido por quem monta a barra
export function ancorar(topo: () => number) {
  aoPosicionar = topo;
}

function montar() {
  if (pecas) return pecas;
  pecas = criarHost(ESTILO, temaDaAba());
  pecas.host.style.cssText = "position:fixed;z-index:2147483646;pointer-events:none;display:none";
  document.documentElement.append(pecas.host);
  window.setInterval(posicionar, 300);
  return pecas;
}

export function posicionar() {
  if (!pecas) return;
  const { host, raiz } = pecas;
  const rodape = document.querySelector<HTMLElement>("#main footer") ?? document.querySelector<HTMLElement>("[data-marcon-caixa]");
  if (!rodape || (!pend && !desfazerEl)) {
    host.style.display = "none";
    return;
  }
  const r = rodape.getBoundingClientRect();
  raiz.dataset.tema = temaDaAba();
  host.style.display = "block";
  host.style.left = `${Math.max(0, Math.round(r.left))}px`;
  host.style.width = `${Math.max(240, Math.round(r.width))}px`;
  host.style.bottom = `${Math.max(0, Math.round(window.innerHeight - (aoPosicionar() || r.top)))}px`;
}

function desenhar() {
  const { raiz } = montar();
  raiz.replaceChildren(...[pend?.el, desfazerEl].filter((x): x is HTMLElement => !!x));
  posicionar();
}

function el(tag: string, classe: string, texto?: string) {
  const e = document.createElement(tag);
  e.className = classe;
  if (texto !== undefined) e.textContent = texto;
  return e;
}

export function fecharVoz(resposta: RespostaDeVoz = "cancelar") {
  const atual = pend;
  if (!atual) return;
  pend = null;
  document.removeEventListener("keydown", esc, true);
  atual.responder?.(resposta);
  desenhar();
}

function esc(ev: KeyboardEvent) {
  // depois do clique em Enviar voz não há o que cancelar
  if (ev.key !== "Escape" || !pend?.responder) return;
  ev.preventDefault();
  ev.stopImmediatePropagation();
  fecharVoz("cancelar");
}

export function confirmarVoz(p: PedidoDeVoz): Promise<RespostaDeVoz> {
  fecharVoz("cancelar");
  return new Promise((resolve) => {
    const caixa = el("div", "pend");
    caixa.setAttribute("role", "dialog");
    caixa.setAttribute("aria-label", "Confirmar envio do áudio de voz");
    const icone = el("span", "miniatura");
    // desenho fixo (microfone), nunca dado de fora
    icone.innerHTML =
      '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/></svg>';
    const texto = el("div", "texto");
    const nome = el("b", "", p.nome);
    texto.append("Enviar para ", nome, " como mensagem de voz?", el("small", "", [p.titulo, p.duracao].filter(Boolean).join(", ")));
    const cancelar = el("button", "botao", "Cancelar") as HTMLButtonElement;
    const enviar = el("button", "botao destaque", "Enviar voz") as HTMLButtonElement;
    cancelar.type = enviar.type = "button";
    caixa.append(icone, texto, cancelar, enviar);
    if (p.rascunho) caixa.append(el("div", "rascunho", "Tem texto na caixa que ainda não saiu. Se enviar agora, o áudio chega antes dele."));
    cancelar.addEventListener("click", () => fecharVoz("cancelar"));
    enviar.addEventListener("click", (ev) => {
      if (!ev.isTrusted || !pend?.responder) return;
      const responder = pend.responder;
      pend.responder = null;
      enviar.textContent = "Enviando...";
      enviar.disabled = cancelar.disabled = true;
      document.removeEventListener("keydown", esc, true);
      responder("enviar");
    });
    pend = { el: caixa, conversa: p.conversa, responder: resolve };
    document.addEventListener("keydown", esc, true);
    desenhar();
    // foco em Cancelar: um Enter sem querer não envia
    cancelar.focus({ preventScroll: true });
  });
}

// trocou de conversa antes do clique: a confirmação some e nada sai
export function conversaMudou(id: string | null) {
  if (pend?.responder && pend.conversa !== id) fecharVoz("mudou");
}

export function mostrarDesfazer(aoDesfazer: () => void) {
  const caixa = el("div", "desfazer");
  caixa.setAttribute("role", "status");
  const botao = el("button", "", "Desfazer") as HTMLButtonElement;
  botao.type = "button";
  botao.addEventListener("click", aoDesfazer);
  caixa.append(el("span", "", "Texto inserido"), botao);
  desfazerEl = caixa;
  desenhar();
}

export function esconderDesfazer() {
  if (!desfazerEl) return;
  desfazerEl = null;
  desenhar();
}
