// Regras puras do autocomplete com / (sem DOM, para testar): quando o menu abre e em que ordem as
// mensagens aparecem. O menu e o teclado ficam em atalhos-aba.ts.
import { LIMITE_ATALHO, filtrarRespostas } from "./respostas.ts";

export interface ItemDoMenu {
  id: string;
  titulo: string;
  atalho: string | null;
  texto: string;
}

export const MAX_ITENS_MENU = 30;

// Barra no começo de uma palavra, até 20 letras ou números. "https://x" não bate: a barra vem depois de ":".
const GATILHO = new RegExp(`(?:^|\\s)\\/([a-z0-9]{0,${LIMITE_ATALHO}})$`, "i");

// Recebe o texto entre o começo do nó de texto e o cursor. Devolve o termo sem a barra e quantos
// caracteres o "/termo" ocupa (o que trocarTrecho seleciona), ou null se o menu não deve abrir.
export function termoDoAtalho(textoAntesDoCursor: string): { termo: string; tamanho: number } | null {
  const m = GATILHO.exec(textoAntesDoCursor);
  if (!m) return null;
  return { termo: m[1], tamanho: m[1].length + 1 };
}

// Com termo: o filtro do app (atalho exato e prefixo primeiro). Só "/": as que têm atalho primeiro, na
// ordem da lista (que já vem pela ordem do dono), depois as outras. No máximo 30.
export function ordemDoMenu<T extends ItemDoMenu>(lista: T[], termo: string): T[] {
  if (!termo) {
    const comAtalho = lista.filter((r) => r.atalho);
    const semAtalho = lista.filter((r) => !r.atalho);
    return [...comAtalho, ...semAtalho].slice(0, MAX_ITENS_MENU);
  }
  return filtrarRespostas(lista, `/${termo}`).slice(0, MAX_ITENS_MENU);
}

// Teclado com o menu aberto. A trava que importa: Enter (sem Shift) é SEMPRE engolido com o menu aberto,
// em qualquer estado (carregando, vazio, inserindo, com aviso). Não existe caminho em que ele chegue ao
// WhatsApp e envie. Menu fechado: nunca engole nada.
export interface EstadoDoMenu {
  aberto: boolean;
  inserindo: boolean;
  carregando: boolean;
  vazio: boolean; // sem nenhuma mensagem para mostrar
}
export type AcaoDoMenu = "nada" | "descer" | "subir" | "escolher" | "fechar";

export function decidirTecla(estado: EstadoDoMenu, tecla: string, shift: boolean, compondo: boolean): { engole: boolean; acao: AcaoDoMenu } {
  const nada = { engole: false, acao: "nada" as AcaoDoMenu };
  if (!estado.aberto || compondo) return nada; // IME e acentos em composição não são interceptados
  const ocupado = estado.inserindo || estado.carregando;
  switch (tecla) {
    case "ArrowDown":
    case "ArrowUp":
      return { engole: true, acao: estado.inserindo ? "nada" : tecla === "ArrowDown" ? "descer" : "subir" };
    case "Enter":
      if (shift && !estado.inserindo) return { engole: false, acao: "fechar" }; // quebra de linha normal
      if (ocupado) return { engole: true, acao: "nada" };
      return { engole: true, acao: estado.vazio ? "fechar" : "escolher" };
    case "Tab":
      if (ocupado) return nada;
      return estado.vazio ? { engole: false, acao: "fechar" } : { engole: true, acao: "escolher" };
    case "Escape":
      return { engole: true, acao: "fechar" };
    default:
      return nada;
  }
}

// Cores do menu (o content script não recebe o tokens.css do build). Copiadas de src/design/tokens.css;
// o teste teste/atalhos.test.ts confere que continuam iguais.
export const CORES_DO_MENU = {
  light: { surface: "#ffffff", ink: "#1d1d1f", inkMuted: "#636366", fill: "#e9e9ee", line: "#d8d8dc", brandText: "#a0451f" },
  dark: { surface: "#1c1c1e", ink: "#f5f5f7", inkMuted: "#98989d", fill: "#2c2c2e", line: "#38383a", brandText: "#e8763f" },
} as const;
