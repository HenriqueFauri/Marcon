import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { dadosDaConta } from "@/lib/respostas-servidor";
import { lerPlanoZap } from "@/lib/zap-plano";
import { Mensagens, type ArquivoLigado, type Mensagem } from "./mensagens";

export const metadata: Metadata = { title: "Mensagens" };

// Lista em /zap/mensagens; ?novo=1 abre o editor vazio e ?editar=<id> a mensagem.
export default async function MensagensPage({ searchParams }: PageProps<"/zap/mensagens">) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data }, { data: midias }, dados, plano] = await Promise.all([
    supabase.from("respostas_prontas").select("id, titulo, texto, atalho, ordem, favorito").order("ordem").order("created_at"),
    supabase.from("midias").select("id, tipo, titulo, resposta_id").not("resposta_id", "is", null),
    enderecoDoApp().then((base) => dadosDaConta(supabase, user, base)),
    lerPlanoZap(supabase),
  ]);
  const mensagens = (data ?? []) as Mensagem[];
  const arquivosPorMensagem: Record<string, ArquivoLigado[]> = {};
  for (const m of (midias ?? []) as (ArquivoLigado & { resposta_id: string | null })[]) {
    if (!m.resposta_id) continue;
    (arquivosPorMensagem[m.resposta_id] ??= []).push({ id: m.id, tipo: m.tipo, titulo: m.titulo });
  }
  const editar = typeof sp.editar === "string" ? sp.editar : null;
  const inicial = editar ? (mensagens.find((m) => m.id === editar) ?? null) : null;

  return (
    <Mensagens
      mensagens={mensagens}
      dados={dados}
      arquivosPorMensagem={arquivosPorMensagem}
      guardados={plano?.guardados.mensagens ?? []}
      inicial={inicial ? inicial : sp.novo ? "nova" : null}
    />
  );
}
