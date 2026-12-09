import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { lerPlanoZap } from "@/lib/zap-plano";
import { ListaFluxos, type FluxoDaLista } from "./lista";

export const metadata: Metadata = { title: "Fluxos" };

function agoraNoServidor() {
  return Date.now();
}

function seteDiasAtras() {
  return new Date(Date.now() - 7 * 24 * 3600 * 1000).toISOString();
}

// /zap/fluxos: os fluxos automáticos da conta. ?novo=1 abre a criação.
export default async function FluxosPage({ searchParams }: PageProps<"/zap/fluxos">) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: fluxos }, { data: execs }, { data: interruptor }, plano] = await Promise.all([
    supabase.from("fluxos").select("id, titulo, ativo, favorito, grafo").order("ordem").order("created_at"),
    // execuções dos últimos 7 dias, para o "rodou N vezes" de cada fluxo
    supabase
      .from("fluxo_execucoes")
      .select("fluxo_id")
      .gte("iniciada_em", seteDiasAtras())
      .limit(2000),
    // o "Fluxos ligados" da extensão, guardado na conta (0081)
    supabase.from("fluxo_interruptor").select("ligado, atualizado_em"),
    lerPlanoZap(supabase),
  ]);
  const vezes = new Map<string, number>();
  for (const e of execs ?? []) if (e.fluxo_id) vezes.set(e.fluxo_id as string, (vezes.get(e.fluxo_id as string) ?? 0) + 1);

  return (
    <ListaFluxos
      fluxos={((fluxos ?? []) as Omit<FluxoDaLista, "execucoes7d">[]).map((f) => ({ ...f, execucoes7d: vezes.get(f.id) ?? 0 }))}
      criar={!!sp.novo}
      guardados={plano?.guardados.fluxos ?? []}
      limiteGratis={plano?.plano === "gratis" ? plano.limitesGratis.fluxos : null}
      agora={agoraNoServidor()}
      extensao={(interruptor ?? []).map((l) => ({ ligado: !!l.ligado, atualizadoEm: l.atualizado_em as string }))}
    />
  );
}
