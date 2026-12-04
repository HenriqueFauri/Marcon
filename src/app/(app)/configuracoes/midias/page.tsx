import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ehUuid } from "@/lib/respostas";

const SECAO: Record<string, string> = { imagem: "fotos", video: "fotos", documento: "documentos", audio: "audios" };
const FILTRO: Record<string, string> = { fotos: "fotos", pdfs: "documentos", audios: "audios" };

// Endereço antigo: a biblioteca de mídia agora é Áudios, Fotos e vídeos e Documentos na área WhatsApp
export default async function Page({ searchParams }: PageProps<"/configuracoes/midias">) {
  const sp = await searchParams;
  if (typeof sp.editar === "string" && ehUuid(sp.editar)) {
    const supabase = await createClient();
    const { data } = await supabase.from("midias").select("tipo").eq("id", sp.editar).maybeSingle();
    if (data) redirect(`/zap/${SECAO[data.tipo as string] ?? "fotos"}?editar=${sp.editar}`);
  }
  const filtro = typeof sp.tipo === "string" ? FILTRO[sp.tipo] : undefined;
  redirect(filtro ? `/zap/${filtro}` : "/zap");
}
