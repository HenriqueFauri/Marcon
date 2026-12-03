import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { dadosDaConta } from "@/lib/respostas-servidor";
import { BUCKET_MIDIAS } from "@/lib/midias";
import type { PassoSequencia } from "@/lib/sequencias";
import { Sequencias, type ArquivoResumo, type MensagemResumo, type SequenciaItem } from "./sequencias";

export const metadata: Metadata = { title: "Sequências" };

// /zap/sequencias: lista e, com ?id=<id>, o detalhe (no computador, lado a lado). ?novo=1 abre a
// criação. ?editar=<id> é o endereço antigo de Configurações.
export default async function SequenciasPage({ searchParams }: PageProps<"/zap/sequencias">) {
  const sp = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: seqs }, { data: passos }, { data: respostas }, { data: midias }, dados] = await Promise.all([
    supabase.from("sequencias").select("id, titulo, ordem, favorito").order("ordem").order("created_at"),
    supabase.from("sequencia_passos").select("id, sequencia_id, ordem, texto, resposta_id, midia_id").order("ordem").order("created_at"),
    supabase.from("respostas_prontas").select("id, titulo, texto").order("ordem").order("created_at"),
    supabase.from("midias").select("id, tipo, titulo, path, mime").order("created_at", { ascending: false }),
    enderecoDoApp().then((base) => dadosDaConta(supabase, user, base)),
  ]);
  const sequencias = (seqs ?? []) as SequenciaItem[];
  const arquivos = (midias ?? []) as ArquivoResumo[];

  const pedido = typeof sp.id === "string" ? sp.id : typeof sp.editar === "string" ? sp.editar : null;
  const selecionada = pedido ? (sequencias.find((s) => s.id === pedido) ?? null) : null;
  if (pedido && !selecionada) redirect("/zap/sequencias");

  // miniaturas das fotos para o seletor de passos e a lista de passos
  const fotos = arquivos.filter((m) => m.tipo === "imagem").map((m) => m.path);
  const miniaturas: Record<string, string> = {};
  if (selecionada && fotos.length > 0) {
    const { data: assinadas } = await supabase.storage.from(BUCKET_MIDIAS).createSignedUrls(fotos, 3600);
    for (const a of assinadas ?? []) if (a.path && a.signedUrl) miniaturas[a.path] = a.signedUrl;
  }

  return (
    <Sequencias
      sequencias={sequencias}
      passos={(passos ?? []) as PassoSequencia[]}
      mensagens={(respostas ?? []) as MensagemResumo[]}
      arquivos={arquivos}
      miniaturas={miniaturas}
      dados={dados}
      selecionada={selecionada}
      criar={!!sp.novo}
    />
  );
}
