import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { lerUsoWhatsapp, totalDeArquivos } from "@/lib/itens-whatsapp";
import { BUCKET_MIDIAS, type Midia, type TipoMidia } from "@/lib/midias";
import { lerPlanoZap } from "@/lib/zap-plano";
import { Biblioteca, type Secao } from "./biblioteca";

const CAMPOS = "id, tipo, titulo, nome_arquivo, path, mime, tamanho, duracao, origem, resposta_id, favorito, created_at";
const TIPOS: Record<Secao, TipoMidia[]> = { audios: ["audio"], fotos: ["imagem", "video"], documentos: ["documento"] };

// Áudios, Fotos e vídeos e Documentos: a mesma lista, filtrada pelo tipo. ?novo=1 abre o Adicionar e
// ?editar=<id> o arquivo (links antigos de Configurações e o Gerenciar da extensão).
export async function PaginaBiblioteca({ secao, sp }: { secao: Secao; sp: Record<string, string | string[] | undefined> }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data }, { data: respostas }, { data: uso }, plano] = await Promise.all([
    supabase.from("midias").select(CAMPOS).in("tipo", TIPOS[secao]).order("created_at", { ascending: false }),
    supabase.from("respostas_prontas").select("id, titulo").order("ordem").order("created_at"),
    supabase.rpc("uso_whatsapp"),
    lerPlanoZap(supabase),
  ]);
  const midias = ((data ?? []) as Midia[]).map((m) => ({ ...m, tamanho: Number(m.tamanho) }));
  const u = lerUsoWhatsapp(uso);

  const fotos = midias.filter((m) => m.tipo === "imagem").map((m) => m.path);
  const miniaturas: Record<string, string> = {};
  if (fotos.length > 0) {
    const { data: assinadas } = await supabase.storage.from(BUCKET_MIDIAS).createSignedUrls(fotos, 3600);
    for (const a of assinadas ?? []) if (a.path && a.signedUrl) miniaturas[a.path] = a.signedUrl;
  }

  const editar = typeof sp.editar === "string" ? sp.editar : null;
  const inicial = editar ? (midias.find((m) => m.id === editar) ?? null) : sp.novo ? "novo" : null;

  return (
    <Biblioteca
      secao={secao}
      midias={midias}
      miniaturas={miniaturas}
      usados={u.bytes}
      arquivosNaConta={Math.max(u.arquivos_storage, totalDeArquivos(u))}
      respostas={(respostas ?? []) as { id: string; titulo: string }[]}
      guardados={(secao === "audios" ? plano?.guardados.audios : plano?.guardados.arquivos) ?? []}
      inicial={inicial}
    />
  );
}
