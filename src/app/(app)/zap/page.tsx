import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { lerUsoWhatsapp } from "@/lib/itens-whatsapp";
import { BUCKET_MIDIAS, type Midia } from "@/lib/midias";
import { dadosDaConta } from "@/lib/respostas-servidor";
import { lerPlanoZap } from "@/lib/zap-plano";
import { ItensZap } from "./itens-zap";
import type { Mensagem } from "./mensagens/mensagens";

export const metadata: Metadata = { title: "WhatsApp" };

const CAMPOS_MIDIA = "id, tipo, titulo, nome_arquivo, path, mime, tamanho, duracao, origem, resposta_id, favorito, created_at";

// /zap: tela de Itens (mensagens e arquivos agrupados por tipo, com busca única).
export default async function ZapPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: usoBruto }, { data: mensagensBruto }, { data: midiasBruto }, dados, planoZap] = await Promise.all([
    supabase.rpc("uso_whatsapp"),
    supabase.from("respostas_prontas").select("id, titulo, texto, atalho, ordem, favorito").order("ordem").order("created_at"),
    supabase.from("midias").select(CAMPOS_MIDIA).order("created_at", { ascending: false }),
    enderecoDoApp().then((base) => dadosDaConta(supabase, user, base)),
    lerPlanoZap(supabase),
  ]);

  const uso = lerUsoWhatsapp(usoBruto);
  const mensagens = (mensagensBruto ?? []) as Mensagem[];
  const midias = ((midiasBruto ?? []) as Midia[]).map((m) => ({ ...m, tamanho: Number(m.tamanho) }));

  // assina só as miniaturas das 4 primeiras fotos/vídeos à vista (risco 7)
  const fotosVisiveis = midias
    .filter((m) => m.tipo === "imagem" || m.tipo === "video")
    .slice(0, 4)
    .filter((m) => m.tipo === "imagem")
    .map((m) => m.path);
  const miniaturas: Record<string, string> = {};
  if (fotosVisiveis.length > 0) {
    const { data: assinadas } = await supabase.storage.from(BUCKET_MIDIAS).createSignedUrls(fotosVisiveis, 3600);
    for (const a of assinadas ?? []) if (a.path && a.signedUrl) miniaturas[a.path] = a.signedUrl;
  }

  return <ItensZap uso={uso} mensagens={mensagens} midias={midias} miniaturas={miniaturas} dados={dados} plano={planoZap} />;
}
