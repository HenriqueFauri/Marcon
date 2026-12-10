// Ajustes do dono na extensão, guardados neste navegador (chrome.storage.local): o painel muda, a
// barra de favoritos e o script da aba do WhatsApp leem e ouvem a mudança na hora, tema incluído.

import { escolhaDeTema, temaEfetivo, type EscolhaTema, type Site, type Tema } from "./regras-painel.ts";

export interface Ajustes {
  // pergunta o nome da conversa antes de mandar o áudio de voz (padrão: sim)
  perguntarAudio: boolean;
  // barra de favoritos acima da caixa de mensagem do WhatsApp (padrão: ligada)
  barra: boolean;
  // fluxos favoritos e ligados aparecem na barra (padrão: sim)
  barraFluxos: boolean;
}

export const CHAVE_AJUSTES = "marcon_ajustes";
// muda quando o dono salva algo no painel (favorito, item novo): a barra recarrega
export const CHAVE_MUDANCA = "marcon_itens_mudaram";
export const PADRAO: Ajustes = { perguntarAudio: true, barra: true, barraFluxos: true };
// interruptor geral dos fluxos automáticos (padrão: desligado). Fica fora dos Ajustes de propósito:
// é a trava principal, mostrada em destaque no topo da aba Fluxos do painel.
export const CHAVE_FLUXOS_LIGADOS = "marcon_fluxos_ligados";

export function normalizarAjustes(bruto: unknown): Ajustes {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Partial<Record<keyof Ajustes, unknown>>;
  return {
    perguntarAudio: typeof o.perguntarAudio === "boolean" ? o.perguntarAudio : PADRAO.perguntarAudio,
    barra: typeof o.barra === "boolean" ? o.barra : PADRAO.barra,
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

// Tema: Automático (padrão), Claro ou Escuro. Automático segue o WhatsApp no WhatsApp Web e o sistema no
// Facebook; quem descobre é o script da aba (tema-aba.ts), que grava o tema em uso por site.
export const CHAVE_ESCOLHA_TEMA = "marcon_tema_escolha";
// o painel antigo guardava só o tema; "dark" continua valendo para quem escolheu
export const CHAVE_TEMA_ANTIGA = "marcon_tema";
export const chaveDoTema = (site: Site) => `marcon_tema_${site}`;

export async function lerEscolhaDeTema(): Promise<EscolhaTema> {
  try {
    const r = await chrome.storage.local.get([CHAVE_ESCOLHA_TEMA, CHAVE_TEMA_ANTIGA]);
    return escolhaDeTema(r[CHAVE_ESCOLHA_TEMA], r[CHAVE_TEMA_ANTIGA]);
  } catch {
    return "auto";
  }
}

export function gravarEscolhaDeTema(escolha: EscolhaTema) {
  return chrome.storage.local.set({ [CHAVE_ESCOLHA_TEMA]: escolha }).catch(() => {});
}

export function aplicarTema(tema: Tema) {
  if (tema === "dark") document.documentElement.setAttribute("data-theme", "dark");
  else document.documentElement.removeAttribute("data-theme");
}

const escuroNoSistema = () => typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;

// Páginas da extensão (painel e barra): aplica o tema do site em que estão e acompanha as mudanças.
// Sem site (fora das abas), o Automático segue o sistema.
export function seguirTema(site: Site | null) {
  let doSite: Tema | null = null;
  let escolha: EscolhaTema = "auto";
  const aplicar = () => aplicarTema(escolha === "auto" ? (doSite ?? temaEfetivo("auto", escuroNoSistema())) : escolha);
  const ler = async () => {
    escolha = await lerEscolhaDeTema();
    if (site) {
      const chave = chaveDoTema(site);
      const r: Record<string, unknown> = await chrome.storage.local.get(chave).catch(() => ({}));
      doSite = r[chave] === "dark" || r[chave] === "light" ? (r[chave] as Tema) : null;
    }
    aplicar();
  };
  aplicar();
  void ler();
  chrome.storage.onChanged?.addListener((mudou, area) => {
    if (area === "local" && (mudou[CHAVE_ESCOLHA_TEMA] || (site && mudou[chaveDoTema(site)]))) void ler();
  });
  if (typeof matchMedia === "function") matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", aplicar);
}
