// O plano na extensão (0088): quais itens ficaram guardados depois de um downgrade. Lê
// bloqueados_whatsapp (a mesma regra do banco, por ordem de criação) e guarda por 2 minutos, como o
// link da vitrine. Só leitura: a trava de verdade dos fluxos é do banco; aqui a extensão apenas
// não oferece o que está guardado. Erro não é guardado e vira "nada guardado" (não bloqueia à toa).
import type { SupabaseClient } from "@supabase/supabase-js";

export interface Bloqueados {
  // plano grátis: só nele aparece o rodapé com o limite
  gratis: boolean;
  mensagens: string[];
  audios: string[];
  arquivos: string[];
  fluxos: string[];
}

export const SEM_BLOQUEIOS: Bloqueados = { gratis: false, mensagens: [], audios: [], arquivos: [], fluxos: [] };

export const ERRO_GUARDADO = "Este item está fora do plano grátis. Assine o Marcon para usar.";
export const AVISO_FLUXO_GUARDADO = "Assine o Marcon para ligar este fluxo.";
export const RODAPE_ITENS_GRATIS = "Plano grátis: 5 mensagens, 2 áudios, 3 arquivos e 1 fluxo.";
export const RODAPE_FLUXOS_GRATIS = "Plano grátis: 1 fluxo. Assine o Marcon para ter até 30.";

let cache: { ate: number; dados: Bloqueados } | null = null;
export function esquecerBloqueados() {
  cache = null;
}

function ids(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

export function lerBloqueadosBrutos(bruto: unknown): Bloqueados {
  const o = (bruto ?? {}) as { plano?: unknown; guardados?: Record<string, unknown> };
  const g = o.guardados ?? {};
  return { gratis: o.plano === "gratis", mensagens: ids(g.mensagens), audios: ids(g.audios), arquivos: ids(g.arquivos), fluxos: ids(g.fluxos) };
}

export async function bloqueadosDaConta(db: SupabaseClient): Promise<Bloqueados> {
  if (cache && cache.ate > Date.now()) return cache.dados;
  const { data, error } = await db.rpc("bloqueados_whatsapp");
  // sem a função (banco sem a 0088) ou com erro: nada guardado, sem prender a falha no cache
  if (error) return SEM_BLOQUEIOS;
  const dados = lerBloqueadosBrutos(data);
  cache = { ate: Date.now() + 2 * 60 * 1000, dados };
  return dados;
}

// ids de itens (mensagens, áudios e arquivos) guardados
export function itensGuardados(b: Bloqueados): Set<string> {
  return new Set([...b.mensagens, ...b.audios, ...b.arquivos]);
}
