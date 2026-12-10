// "Só na caixa": a pílula Marcon no cabeçalho da conversa aberta, à esquerda dos ícones do WhatsApp,
// reabre o painel. Sem conversa aberta, some.
import { criarHost } from "./estilo-aba.ts";
import { temaDaAba } from "./tema-aba.ts";
import { definirModo, modoDoPainel } from "./painel-embutido.ts";

const ESTILO = `
.pilula { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border-radius: 999px; background: var(--brand-gradient); color: var(--on-brand); font-size: 13px; font-weight: 600; white-space: nowrap; }
`;

let pecas: { host: HTMLDivElement; raiz: HTMLDivElement } | null = null;

export function conferirPilula() {
  const cabecalho = document.querySelector<HTMLElement>("#main header");
  if (modoDoPainel() !== "caixa" || !cabecalho) {
    pecas?.host.remove();
    return;
  }
  if (!pecas) {
    pecas = criarHost(ESTILO, temaDaAba());
    pecas.host.style.cssText = "flex:none;align-self:center;margin:0 8px";
    const botao = document.createElement("button");
    botao.type = "button";
    botao.className = "pilula";
    botao.innerHTML =
      '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="4.5" width="17" height="15" rx="2.5"/><path d="M15 4.5v15M10 9.5 7.5 12 10 14.5"/></svg>';
    botao.append("Marcon");
    botao.addEventListener("click", () => definirModo("lateral"));
    pecas.raiz.append(botao);
  }
  pecas.raiz.dataset.tema = temaDaAba();
  // antes do último bloco do cabeçalho (os ícones nativos)
  if (pecas.host.parentElement !== cabecalho) cabecalho.insertBefore(pecas.host, cabecalho.lastElementChild);
}

export function iniciarPilula() {
  conferirPilula();
  window.setInterval(conferirPilula, 700);
}
