import type { SupabaseClient } from "@supabase/supabase-js";

// Uso do plano do usuário, lido do banco (função uso_do_plano, migration 0013).
// O banco é quem impõe os limites; aqui só se lê o uso para explicar e antecipar.

export type PlanoAtual = "teste" | "gratis" | "pago";

export interface Uso {
  plano: PlanoAtual;
  vendasMes: number;
  produtos: number;
  iaMes: number;
  limites: {
    vendasMes: number | null; // null = sem limite
    produtos: number | null;
    fotosPorItem: number;
    importaHistorico: boolean;
    iaMes: number | null; // escritas com IA por mês
    anunciosPorProduto: number | null; // versões de anúncio por produto (0089); null = sem limite (admin)
    zapMensagens: number | null; // extensão do WhatsApp (0088); null = sem limite (admin)
    zapAudios: number | null;
    zapArquivos: number | null;
    zapFluxos: number | null;
  };
  // itens guardados na extensão do WhatsApp (0088): quantos a conta tem de cada grupo
  zapMensagens: number;
  zapAudios: number;
  zapArquivos: number;
  zapFluxos: number;
}

// devolve null se a função ainda não existe no banco (migration 0013 pendente):
// as telas seguem funcionando, só sem os avisos de limite
export async function lerUso(supabase: SupabaseClient): Promise<Uso | null> {
  const { data, error } = await supabase.rpc("uso_do_plano");
  if (error || !data) return null;
  const d = data as {
    plano: PlanoAtual;
    vendas_mes: number;
    produtos: number;
    ia_mes?: number; // migration 0017
    zap_mensagens?: number; // migration 0088
    zap_audios?: number;
    zap_arquivos?: number;
    zap_fluxos?: number;
    limites: {
      vendas_mes: number | null;
      produtos: number | null;
      fotos_por_item: number;
      importa_historico: boolean;
      ia_mes?: number | null;
      anuncios_por_produto?: number | null;
      zap_mensagens?: number | null;
      zap_audios?: number | null;
      zap_arquivos?: number | null;
      zap_fluxos?: number | null;
    };
  };
  return {
    plano: d.plano,
    vendasMes: d.vendas_mes,
    produtos: d.produtos,
    iaMes: d.ia_mes ?? 0,
    zapMensagens: d.zap_mensagens ?? 0,
    zapAudios: d.zap_audios ?? 0,
    zapArquivos: d.zap_arquivos ?? 0,
    zapFluxos: d.zap_fluxos ?? 0,
    limites: {
      vendasMes: d.limites.vendas_mes,
      produtos: d.limites.produtos,
      fotosPorItem: d.limites.fotos_por_item,
      importaHistorico: d.limites.importa_historico,
      iaMes: d.limites.ia_mes ?? null,
      // sem a 0089 o campo não vem: a tela não barra nada, o banco é quem impõe o limite
      anunciosPorProduto: d.limites.anuncios_por_produto ?? null,
      zapMensagens: d.limites.zap_mensagens ?? null,
      zapAudios: d.limites.zap_audios ?? null,
      zapArquivos: d.limites.zap_arquivos ?? null,
      zapFluxos: d.limites.zap_fluxos ?? null,
    },
  };
}

// Itens da extensão que ficaram guardados depois de um downgrade (função bloqueados_whatsapp, 0088).
// Nada é apagado: o item só não é usado (inserir, anexar, ligar) até a conta assinar ou apagar outro.
export interface Bloqueados {
  plano: PlanoAtual;
  // null = sem limite (admin)
  limites: { mensagens: number | null; audios: number | null; arquivos: number | null; fluxos: number | null };
  guardados: { mensagens: string[]; audios: string[]; arquivos: string[]; fluxos: string[] };
}

const SEM_BLOQUEIO: Bloqueados["guardados"] = { mensagens: [], audios: [], arquivos: [], fluxos: [] };

// null se a função ainda não existe no banco (0088 pendente): nada fica guardado e a tela segue
export async function lerBloqueados(supabase: SupabaseClient): Promise<Bloqueados | null> {
  const { data, error } = await supabase.rpc("bloqueados_whatsapp");
  if (error || !data) return null;
  const d = data as Partial<Bloqueados>;
  if (!d.plano || !d.limites) return null;
  return { plano: d.plano, limites: d.limites, guardados: { ...SEM_BLOQUEIO, ...(d.guardados ?? {}) } };
}

export const SEM_GUARDADOS = SEM_BLOQUEIO;

// quantos ainda cabem; null quando não há limite
export function restante(usado: number, limite: number | null) {
  return limite === null ? null : Math.max(limite - usado, 0);
}

// avisa quando faltam poucos, para o limite não pegar ninguém de surpresa
export const AVISAR_QUANDO_FALTAREM = 5;
