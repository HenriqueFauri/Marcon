// Cores das peças que o script da aba desenha na página (pílula Marcon, confirmação de voz, Desfazer e
// paleta "/"), em Shadow DOM. As cores são as do tokens.css (CORES_DO_MENU, conferidas em teste).
import { CORES_DO_MENU } from "./atalhos.ts";
import type { Tema } from "./regras-painel.ts";

function bloco(c: (typeof CORES_DO_MENU)[Tema]) {
  return (
    `--surface:${c.surface};--ink:${c.ink};--ink-muted:${c.inkMuted};--fill:${c.fill};--line:${c.line};` +
    `--brand-text:${c.brandText};--brand-tint:${c.brandTint};--brand:${c.brand};--on-brand:${c.onBrand};--warning:${c.warning};` +
    `--brand-gradient:${c.brandGradient};`
  );
}

export const ESTILO_BASE = `
:host { all: initial; }
.raiz { ${bloco(CORES_DO_MENU.light)} font-family: -apple-system, "Segoe UI", system-ui, sans-serif; color: var(--ink); }
.raiz[data-tema="dark"] { ${bloco(CORES_DO_MENU.dark)} }
button { font: inherit; border: 0; cursor: pointer; }
button:disabled { opacity: 0.55; cursor: default; }
button:focus-visible { outline: 2px solid var(--brand); outline-offset: 2px; }
`;

// caixa da página (host) com a raiz já no tema; sombra fechada: a página não alcança os botões
export function criarHost(estilo: string, tema: Tema): { host: HTMLDivElement; raiz: HTMLDivElement } {
  const host = document.createElement("div");
  host.setAttribute("data-marcon", "");
  const sombra = host.attachShadow({ mode: "closed" });
  const folha = document.createElement("style");
  folha.textContent = ESTILO_BASE + estilo;
  const raiz = document.createElement("div");
  raiz.className = "raiz";
  raiz.dataset.tema = tema;
  sombra.append(folha, raiz);
  return { host, raiz };
}
