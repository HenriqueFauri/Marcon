import type { SupabaseClient } from "@supabase/supabase-js";
import { LIMITES_ZAP_MARCON, PLANO_GRATIS } from "./planos";
import { lerBloqueados, lerUso, type Bloqueados, type PlanoAtual } from "./uso";

// O plano na área WhatsApp (/zap): quanto a conta já tem de cada grupo e quais itens ficaram guardados
// depois de um downgrade (0088). Só leitura; quem impõe é o banco.

export type GrupoZap = "mensagens" | "audios" | "arquivos" | "fluxos";

export interface PlanoZap {
  plano: PlanoAtual;
  usado: Record<GrupoZap, number>;
  // limite do plano grátis por grupo (o que vale quando plano === "gratis")
  limitesGratis: Record<GrupoZap, number>;
  guardados: Bloqueados["guardados"];
}

// null se o banco ainda não tem a 0088: as telas seguem sem aviso nem selo
export async function lerPlanoZap(supabase: SupabaseClient): Promise<PlanoZap | null> {
  const [uso, bloqueados] = await Promise.all([lerUso(supabase), lerBloqueados(supabase)]);
  if (!uso || !bloqueados) return null;
  return {
    plano: uso.plano,
    usado: { mensagens: uso.zapMensagens, audios: uso.zapAudios, arquivos: uso.zapArquivos, fluxos: uso.zapFluxos },
    limitesGratis: {
      mensagens: PLANO_GRATIS.limites.mensagens,
      audios: PLANO_GRATIS.limites.audios,
      arquivos: PLANO_GRATIS.limites.arquivos,
      fluxos: PLANO_GRATIS.limites.fluxos,
    },
    guardados: bloqueados.guardados,
  };
}

// o grupo bateu o limite do plano grátis (só vale no grátis; o teste e o Marcon têm outro limite)
export function noLimiteGratis(p: PlanoZap | null, grupo: GrupoZap): boolean {
  return !!p && p.plano === "gratis" && p.usado[grupo] >= p.limitesGratis[grupo];
}

// texto do aviso quando o grupo bateu o limite do plano grátis
export const TEXTO_LIMITE: Record<GrupoZap, string> = {
  mensagens: `Você chegou a ${PLANO_GRATIS.limites.mensagens} mensagens prontas no plano grátis. Assine o Marcon para criar até ${LIMITES_ZAP_MARCON.mensagens}.`,
  audios: `Você chegou a ${PLANO_GRATIS.limites.audios} áudios no plano grátis. Assine o Marcon para criar até ${LIMITES_ZAP_MARCON.audios}.`,
  arquivos: `Você chegou a ${PLANO_GRATIS.limites.arquivos} fotos e arquivos no plano grátis. Assine o Marcon para criar até ${LIMITES_ZAP_MARCON.arquivos}.`,
  fluxos: `Seu plano grátis tem ${PLANO_GRATIS.limites.fluxos} fluxo. Assine o Marcon para criar até ${LIMITES_ZAP_MARCON.fluxos}.`,
};

// uma linha: "Plano grátis: 3 de 5 mensagens, 1 de 2 áudios, 0 de 3 arquivos e 1 de 1 fluxo."
export function resumoDoGratis(p: PlanoZap): string {
  const g = p.limitesGratis;
  const u = p.usado;
  return `Plano grátis: ${u.mensagens} de ${g.mensagens} mensagens, ${u.audios} de ${g.audios} áudios, ${u.arquivos} de ${g.arquivos} arquivos e ${u.fluxos} de ${g.fluxos} fluxo.`;
}
