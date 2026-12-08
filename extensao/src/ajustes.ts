// Ajustes do dono na extensão, guardados neste navegador (chrome.storage.local): o painel muda, a
// barra de favoritos e o script da aba do WhatsApp leem e ouvem a mudança na hora. O tema fica no
// localStorage das páginas da extensão (painel e barra), como antes.

export interface Ajustes {
  // pergunta o nome da conversa antes de mandar o áudio de voz (padrão: sim)
  perguntarAudio: boolean;
  // barra de favoritos acima da caixa de mensagem do WhatsApp (padrão: ligada)
  barra: boolean;
  // sequências favoritas aparecem na barra (padrão: sim)
  barraSequencias: boolean;
  // fluxos favoritos e ligados aparecem na barra (padrão: sim)
  barraFluxos: boolean;
}

export const CHAVE_AJUSTES = "marcon_ajustes";
// muda quando o dono salva algo no painel (favorito, item novo): a barra recarrega
export const CHAVE_MUDANCA = "marcon_itens_mudaram";
export const PADRAO: Ajustes = { perguntarAudio: true, barra: true, barraSequencias: true, barraFluxos: true };
// interruptor geral dos fluxos automáticos (padrão: desligado). Fica fora dos Ajustes de propósito:
// é a trava principal, mostrada em destaque no topo da aba Fluxos do painel.
export const CHAVE_FLUXOS_LIGADOS = "marcon_fluxos_ligados";

export function normalizarAjustes(bruto: unknown): Ajustes {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Partial<Record<keyof Ajustes, unknown>>;
  return {
    perguntarAudio: typeof o.perguntarAudio === "boolean" ? o.perguntarAudio : PADRAO.perguntarAudio,
    barra: typeof o.barra === "boolean" ? o.barra : PADRAO.barra,
    barraSequencias: typeof o.barraSequencias === "boolean" ? o.barraSequencias : PADRAO.barraSequencias,
    barraFluxos: typeof o.barraFluxos === "boolean" ? o.barraFluxos : PADRAO.barraFluxos,
  };
}

export async function lerAjustes(): Promise<Ajustes> {
  try {
    const r = await chrome.storage.local.get(CHAVE_AJUSTES);
    return normalizarAjustes(r[CHAVE_AJUSTES]);
  } catch {
    return { ...PADRAO };
  }
}

export async function gravarAjustes(mudanca: Partial<Ajustes>): Promise<Ajustes> {
  const novo = { ...(await lerAjustes()), ...mudanca };
  await chrome.storage.local.set({ [CHAVE_AJUSTES]: novo });
  return novo;
}

export function ouvirAjustes(fazer: (a: Ajustes) => void) {
  chrome.storage.onChanged.addListener((mudou, area) => {
    if (area === "local" && mudou[CHAVE_AJUSTES]) fazer(normalizarAjustes(mudou[CHAVE_AJUSTES].newValue));
  });
}

// avisa as outras páginas da extensão (a barra) que a lista mudou
export function avisarMudanca() {
  chrome.storage.local.set({ [CHAVE_MUDANCA]: Date.now() }).catch(() => {});
}

export function ouvirMudanca(fazer: () => void) {
  chrome.storage.onChanged.addListener((mudou, area) => {
    if (area === "local" && mudou[CHAVE_MUDANCA]) fazer();
  });
}

// Tema como no app: Claro por padrão, Escuro só com a escolha do dono (painel e barra, mesma origem)
export const CHAVE_TEMA = "marcon-tema";
// espelho do tema em chrome.storage.local: o script da aba (painel embutido) não lê o localStorage das páginas da extensão
export const CHAVE_TEMA_ABA = "marcon_tema";
export function temaAtual(): "light" | "dark" {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}
export function aplicarTema(tema: "light" | "dark", guardar = true) {
  if (tema === "dark") document.documentElement.setAttribute("data-theme", "dark");
  else document.documentElement.removeAttribute("data-theme");
  if (guardar) {
    try {
      localStorage.setItem(CHAVE_TEMA, tema);
      chrome.storage.local.set({ [CHAVE_TEMA_ABA]: tema }).catch(() => {});
    } catch {
      // sem armazenamento: vale só enquanto a página está aberta
    }
  }
}
export function temaGuardado(): "light" | "dark" {
  try {
    return localStorage.getItem(CHAVE_TEMA) === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}
