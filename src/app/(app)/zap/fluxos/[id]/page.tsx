import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehUuid } from "@/lib/respostas";
import { lerGrafo, type EstadoExecucao } from "@/lib/fluxos";
import { EditorFluxo, type ExecucaoDoFluxo } from "./editor";

export const metadata: Metadata = { title: "Fluxo" };

// /zap/fluxos/<id>: o editor visual do fluxo, com o que ele pode enviar (mensagens, arquivos e
// produtos da conta) e as últimas execuções.
export default async function FluxoPage({ params }: PageProps<"/zap/fluxos/[id]">) {
  const { id } = await params;
  if (!ehUuid(id)) notFound();
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: fluxo }, { data: respostas }, { data: midias }, { data: produtos }, { data: execs }] = await Promise.all([
    supabase.from("fluxos").select("id, titulo, ativo, favorito, grafo, reiniciar_horas").eq("id", id).maybeSingle(),
    supabase.from("respostas_prontas").select("id, titulo").order("ordem").order("created_at"),
    supabase.from("midias").select("id, tipo, titulo").order("created_at", { ascending: false }),
    supabase.from("produtos").select("id, nome").eq("status", "ativo").order("nome").limit(1000),
    supabase
      .from("fluxo_execucoes")
      .select("id, contato_nome, estado, motivo, passo_atual, iniciada_em, fluxo_envios(count)")
      .eq("fluxo_id", id)
      .order("iniciada_em", { ascending: false })
      .limit(20),
  ]);
  if (!fluxo) notFound();

  const execucoes: ExecucaoDoFluxo[] = (execs ?? []).map((x) => ({
    id: x.id as string,
    contato: (x.contato_nome as string | null) ?? null,
    estado: x.estado as EstadoExecucao,
    motivo: (x.motivo as string | null) ?? null,
    passo: (x.passo_atual as string | null) ?? null,
    iniciadaEm: x.iniciada_em as string,
    enviados: (x.fluxo_envios as { count: number }[] | null)?.[0]?.count ?? 0,
  }));

  return (
    <EditorFluxo
      key={id}
      fluxo={{ id: fluxo.id as string, titulo: fluxo.titulo as string, ativo: !!fluxo.ativo, reiniciarHoras: Number(fluxo.reiniciar_horas) || 24 }}
      grafoInicial={lerGrafo(fluxo.grafo)}
      mensagens={(respostas ?? []) as { id: string; titulo: string }[]}
      midias={(midias ?? []) as { id: string; tipo: "imagem" | "video" | "documento" | "audio"; titulo: string }[]}
      produtos={(produtos ?? []) as { id: string; nome: string }[]}
      execucoes={execucoes}
    />
  );
}
