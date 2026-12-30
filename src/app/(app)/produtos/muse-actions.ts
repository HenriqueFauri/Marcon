"use server";

// Publicar pelo Muse: o que a tela chama. O banco (0092) confere o dono em cada função.
import { createHash, randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { falha, type ActionResult } from "@/lib/action";
import {
  CAMINHO_CONECTOR,
  MENSAGEM_PARA_PUBLICAR,
  mensagemParaConectar,
  type CondicaoMuse,
  type ConexaoMuse,
  type VersaoNoMuse,
} from "@/lib/muse";

function atualizarTelas(produtoId: string) {
  revalidatePath(`/produtos/${produtoId}`);
  revalidatePath("/produtos");
}

interface LinhaDoBanco {
  anuncio_id: string;
  produto_id: string;
  produto_nome: string;
  rotulo: string | null;
  titulo: string | null;
  preco: number | null;
  total_fotos: number;
  status: VersaoNoMuse["status"];
  condicao: CondicaoMuse | null;
  link: string | null;
  marcado_em: string | null;
  entregue_em: string | null;
  publicado_em: string | null;
  problemas: string[];
}

// Com produtoId: todas as versões dele, marcadas ou não. Sem: tudo o que está marcado na conta.
export async function situacaoMuse(produtoId?: string): Promise<{ ok: true; versoes: VersaoNoMuse[] } | { ok: false; error: string }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("muse_situacao", { p_produto_id: produtoId ?? null });
    if (error) return falha(error) as { ok: false; error: string };
    return {
      ok: true,
      versoes: ((data ?? []) as LinhaDoBanco[]).map((l) => ({
        anuncioId: l.anuncio_id,
        produtoId: l.produto_id,
        produtoNome: l.produto_nome,
        rotulo: l.rotulo,
        titulo: l.titulo,
        preco: Number(l.preco ?? 0),
        totalFotos: l.total_fotos,
        status: l.status,
        condicao: l.condicao,
        link: l.link,
        marcadoEm: l.marcado_em,
        entregueEm: l.entregue_em,
        publicadoEm: l.publicado_em,
        problemas: l.problemas,
      })),
    };
  } catch (e) {
    return falha(e) as { ok: false; error: string };
  }
}

// Marca a versão para o Muse publicar, ou troca a condição de uma já marcada.
export async function marcarParaMuse(dados: { anuncioId: string; produtoId: string; condicao: CondicaoMuse }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("muse_marcar", { p_anuncio_id: dados.anuncioId, p_condicao: dados.condicao });
    if (error) return falha(error);
    atualizarTelas(dados.produtoId);
    if (data === "publicado") return { ok: false, error: "Esse anúncio já foi publicado." };
    return { ok: true, message: "Anúncio na fila do Muse." };
  } catch (e) {
    return falha(e);
  }
}

export async function desmarcarDoMuse(dados: { anuncioId: string; produtoId: string }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("muse_desmarcar", { p_anuncio_id: dados.anuncioId });
    if (error) return falha(error);
    atualizarTelas(dados.produtoId);
    if (data === "publicado") return { ok: false, error: "Esse anúncio já foi publicado. Para tirar do ar, apague no Marketplace." };
    return { ok: true, message: "Anúncio fora da fila." };
  } catch (e) {
    return falha(e);
  }
}

// Só para quem apagou o anúncio no Marketplace ou viu um link errado. A tela pede confirmação antes.
export async function publicarDeNovoNoMuse(dados: { anuncioId: string; produtoId: string }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("muse_publicar_de_novo", { p_anuncio_id: dados.anuncioId });
    if (error) return falha(error);
    atualizarTelas(dados.produtoId);
    return { ok: true, message: "Anúncio de volta na fila do Muse." };
  } catch (e) {
    return falha(e);
  }
}

async function enderecoDoConector() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "www.usemarcon.com";
  const local = host.startsWith("localhost") || host.startsWith("127.0.0.1");
  const protocolo = h.get("x-forwarded-proto") ?? (local ? "http" : "https");
  return `${protocolo}://${host}${CAMINHO_CONECTOR}`;
}

export async function conexaoMuse(): Promise<({ ok: true } & ConexaoMuse) | { ok: false; error: string }> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("muse_conexao");
    if (error) return falha(error) as { ok: false; error: string };
    const chave = data as { prefixo: string; criada_em: string; ultimo_uso_em: string | null } | null;
    const url = await enderecoDoConector();
    return {
      ok: true,
      url,
      chave: chave ? { prefixo: chave.prefixo, criadaEm: chave.criada_em, ultimoUsoEm: chave.ultimo_uso_em } : null,
      mensagemParaConectar: mensagemParaConectar(url),
      mensagemParaPublicar: MENSAGEM_PARA_PUBLICAR,
    };
  } catch (e) {
    return falha(e) as { ok: false; error: string };
  }
}

// Cria a chave (e revoga a anterior). A chave só existe nesta resposta: o banco guarda o hash.
export async function gerarChaveMuse(): Promise<{ ok: true; chave: string } | { ok: false; error: string }> {
  try {
    const chave = `mmk_${randomBytes(32).toString("base64url")}`;
    const supabase = await createClient();
    const { error } = await supabase.rpc("muse_gerar_chave", {
      p_hash: createHash("sha256").update(chave).digest("hex"),
      p_prefixo: chave.slice(0, 8),
    });
    if (error) return falha(error) as { ok: false; error: string };
    revalidatePath("/configuracoes");
    return { ok: true, chave };
  } catch (e) {
    return falha(e) as { ok: false; error: string };
  }
}

export async function revogarChaveMuse(): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("muse_revogar_chave");
    if (error) return falha(error);
    revalidatePath("/configuracoes");
    return { ok: true, message: "Acesso do Muse desligado." };
  } catch (e) {
    return falha(e);
  }
}
