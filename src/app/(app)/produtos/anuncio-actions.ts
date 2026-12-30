"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import Anthropic from "@anthropic-ai/sdk";
import { falha, mensagemDeErro, type ActionResult } from "@/lib/action";
import { LIMITE_DESCRICAO, LIMITE_TITULO, cortar } from "@/lib/anuncio";
import { ErroCobrado, MODELO_IA, escreverAnuncioComIA, iaDisponivel } from "@/lib/ia-anuncio";
import { limparAjuste, limparPerguntas, limparTipo, type AjusteTexto, type PerguntasIA, type TipoTexto } from "@/lib/ia-perguntas";
import { limparCondicao, type CondicaoMuse } from "@/lib/muse";
import { lerUso, restante } from "@/lib/uso";
import type { ProdutoVariacao } from "@/types/domain";

// cria (id nulo) ou atualiza o anúncio do produto (um só, sem canal)
export async function salvarAnuncio(dados: {
  id: string | null;
  produtoId: string;
  variacaoId: string | null;
  titulo: string;
  descricao: string;
  condicao: CondicaoMuse | null; // nula não mexe na que está salva
}): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("salvar_anuncio_versao", {
      p_id: dados.id,
      p_produto_id: dados.produtoId,
      p_canal_id: null,
      p_variacao_id: dados.variacaoId,
      p_titulo: dados.titulo.trim() || null,
      p_descricao: dados.descricao.trim() || null,
      p_condicao: limparCondicao(dados.condicao),
    });
    if (error) return falha(error);

    revalidatePath(`/produtos/${dados.produtoId}`);
    revalidatePath("/produtos");
    return { ok: true, message: "Anúncio salvo.", id: data as string };
  } catch (e) {
    return falha(e);
  }
}

// Diz por que a chamada à IA falhou, em português. Enquanto a IA está em teste, o motivo
// real aparece na tela (e vai inteiro para o log do servidor) para achar o problema rápido.
function motivoDaFalhaDaIA(e: InstanceType<typeof Anthropic.APIError>) {
  const detalhe = (e.message ?? "").replace(/\s+/g, " ").slice(0, 200);
  const sobra = "Sua cota não foi usada.";
  if (e.status === 401) return `A chave da IA (ANTHROPIC_API_KEY) foi recusada. Confira a chave na Vercel e refaça o deploy. ${sobra}`;
  if (e.status === 403) return `A chave da IA não tem permissão para isso (use uma chave de workspace, não de organização). ${sobra}`;
  if (e.status === 404) return `O modelo da IA não foi encontrado. ${sobra}`;
  if (e.status === 429) return `Muitos pedidos à IA ao mesmo tempo. Espere um pouco e tente de novo. ${sobra}`;
  if (/credit balance|billing|saldo/i.test(detalhe)) {
    return `A conta da Anthropic está sem saldo. Adicione créditos em console.anthropic.com > Billing. ${sobra}`;
  }
  if (e.status && e.status >= 500) return `A IA está fora do ar agora. Tente de novo em instantes. ${sobra}`;
  return `A IA recusou o pedido (erro ${e.status ?? "de conexão"}): ${detalhe} ${sobra}`;
}

// valor gravado em ia_geracoes.canal: o anúncio não tem mais canal, a coluna só precisa de um texto
const CANAL_UNICO = "Geral";

export type ResultadoIA =
  | { ok: true; titulos: string[]; descricao: string; perguntas: string[]; restantes: number | null }
  | { ok: false; error: string };

// Escreve título e descrição com IA. Não salva nada no anúncio: o texto volta para a
// tela, o usuário revisa e salva. A geração é registrada antes de chamar a IA para o
// banco barrar quem passou do limite do mês; se a IA falhar, o registro é apagado e a
// cota volta. Resposta cobrada e reprovada pelo conteúdo (ErroCobrado) conta.
export async function escreverAnuncioIA(dados: {
  produtoId: string;
  anuncioId: string | null; // a versão que está na tela
  perguntas: PerguntasIA;
  tipo: TipoTexto;
  ajuste: AjusteTexto | null;
  atual: { titulo: string; descricao: string };
}): Promise<ResultadoIA> {
  if (!iaDisponivel()) return { ok: false, error: "A escrita com IA ainda não está ligada neste servidor." };
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Sua sessão expirou. Entre novamente." };
    // o usuário não pode apagar nem editar ia_geracoes (a cota é a contagem dessas linhas): quem devolve a cota
    // e grava os tokens é o servidor, com a chave de serviço, sempre filtrando pelo dono
    const admin = createAdminClient();
    if (!admin) return { ok: false, error: "A escrita com IA ainda não está ligada neste servidor." };
    const [{ data: produto }, { data: variacoesData }, { data: fotosData }, { data: versoes }, { data: escolhidas }] = await Promise.all([
      supabase.from("produtos").select("nome, marca, descricao, categorias(nome)").eq("id", dados.produtoId).maybeSingle(),
      supabase.from("produto_variacoes").select("*").eq("produto_id", dados.produtoId).order("nome_combinacao"),
      supabase.from("produto_fotos").select("id, path, variacao_id").eq("produto_id", dados.produtoId).order("ordem").order("created_at"),
      supabase.from("produto_anuncios").select("id, titulo, descricao").eq("produto_id", dados.produtoId).order("created_at"),
      dados.anuncioId ? supabase.from("anuncio_fotos").select("foto_id").eq("anuncio_id", dados.anuncioId).order("ordem") : { data: null },
    ]);
    if (!produto) return { ok: false, error: "Produto não encontrado." };

    const variacoes = (variacoesData ?? []) as ProdutoVariacao[];
    // as fotos que a versão usa, na ordem dela; sem escolha, as gerais do produto e depois as de variação. No máximo 3
    const todas = [...(fotosData ?? [])].sort((a, b) => Number(a.variacao_id !== null) - Number(b.variacao_id !== null));
    const daVersao = (escolhidas ?? []).flatMap((x) => todas.find((f) => f.id === x.foto_id) ?? []);
    const fotos = (daVersao.length ? daVersao : todas).slice(0, 3);
    const texto = (t: { titulo: string | null; descricao: string | null }) => ({
      titulo: String(t.titulo ?? "").slice(0, LIMITE_TITULO),
      descricao: String(t.descricao ?? "").slice(0, LIMITE_DESCRICAO),
    });

    const { data: registro, error: erroRegistro } = await supabase
      .from("ia_geracoes")
      .insert({ produto_id: dados.produtoId, canal: CANAL_UNICO, modelo: MODELO_IA })
      .select("id")
      .single();
    if (erroRegistro) {
      if (erroRegistro.code === "42P01") return { ok: false, error: "O banco de dados está desatualizado. Rode as migrations mais recentes." };
      return { ok: false, error: mensagemDeErro(erroRegistro) };
    }

    let saida;
    try {
      const categoria = produto.categorias as unknown as { nome: string } | null;
      const baixadas = await Promise.all(fotos.map((f) => supabase.storage.from("produto-fotos").download(f.path)));
      saida = await escreverAnuncioComIA(
        {
          nome: produto.nome,
          marca: produto.marca,
          categoria: categoria?.nome ?? null,
          descricao: produto.descricao,
          variacoes,
          perguntas: limparPerguntas(dados.perguntas),
          tipo: limparTipo(dados.tipo),
          ajuste: limparAjuste(dados.ajuste),
          atual: texto(dados.atual),
          outras: (versoes ?? []).filter((v) => v.id !== dados.anuncioId && (v.titulo || v.descricao)).map(texto),
        },
        baixadas.map((b) => b.data).filter((b): b is Blob => !!b),
      );
    } catch (e) {
      console.error("[ia-anuncio]", e);
      if (e instanceof ErroCobrado) {
        await admin
          .from("ia_geracoes")
          .update({ tokens_entrada: e.tokensEntrada, tokens_saida: e.tokensSaida })
          .eq("id", registro.id)
          .eq("owner_id", user.id);
        return { ok: false, error: e.message };
      }
      const { error: erroDevolver } = await admin.from("ia_geracoes").delete().eq("id", registro.id).eq("owner_id", user.id);
      if (erroDevolver) {
        console.error("[ia-anuncio] cota não devolvida", erroDevolver);
        return { ok: false, error: "A IA não conseguiu escrever agora, e esta tentativa pode ter contado no mês." };
      }
      if (e instanceof Anthropic.APIError) return { ok: false, error: motivoDaFalhaDaIA(e) };
      return { ok: false, error: mensagemDeErro(e, "A IA não conseguiu escrever agora. Tente de novo; sua cota não foi usada.") };
    }

    await admin
      .from("ia_geracoes")
      .update({ tokens_entrada: saida.tokensEntrada, tokens_saida: saida.tokensSaida })
      .eq("id", registro.id)
      .eq("owner_id", user.id);

    const uso = await lerUso(supabase);
    return {
      ok: true,
      titulos: saida.titulos.map((t) => cortar(t, LIMITE_TITULO)),
      descricao: cortar(saida.descricao, LIMITE_DESCRICAO),
      perguntas: saida.perguntas,
      restantes: uso ? restante(uso.iaMes, uso.limites.iaMes) : null,
    };
  } catch (e) {
    return { ok: false, error: mensagemDeErro(e) };
  }
}

function atualizarTelas(produtoId: string) {
  revalidatePath(`/produtos/${produtoId}`);
  revalidatePath("/produtos");
}

// Cria uma versão em branco. O limite do plano (1 no grátis, 3 no pago) é do banco: se passou, a mensagem dele volta aqui.
export async function criarVersaoAnuncio(produtoId: string): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("salvar_anuncio_versao", {
      p_id: null,
      p_produto_id: produtoId,
      p_canal_id: null,
      p_variacao_id: null,
      p_titulo: null,
      p_descricao: null,
    });
    if (error) return falha(error);
    atualizarTelas(produtoId);
    return { ok: true, id: data as string };
  } catch (e) {
    return falha(e);
  }
}

// Dá nome à versão. Nome em branco volta ao padrão "Anúncio #n".
export async function renomearVersaoAnuncio(dados: { id: string; produtoId: string; rotulo: string }): Promise<ActionResult> {
  try {
    const rotulo = dados.rotulo.slice(0, 40).trim();
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("produto_anuncios")
      .update({ rotulo: rotulo || null })
      .eq("id", dados.id)
      .eq("produto_id", dados.produtoId)
      .select("id");
    if (error) return falha(error);
    if (!data?.length) return { ok: false, error: "Essa versão não existe mais. Atualize a página." };
    atualizarTelas(dados.produtoId);
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}

export async function excluirVersaoAnuncio(dados: { id: string; produtoId: string }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("produto_anuncios").delete().eq("id", dados.id).eq("produto_id", dados.produtoId).select("id");
    if (error) return falha(error);
    if (!data?.length) return { ok: false, error: "Essa versão não existe mais. Atualize a página." };
    atualizarTelas(dados.produtoId);
    return { ok: true, message: "Versão apagada." };
  } catch (e) {
    return falha(e);
  }
}

// Fotos da versão, na ordem em que vieram. Lista vazia = todas as fotos do produto (o padrão).
export async function definirFotosVersao(dados: { id: string; produtoId: string; fotoIds: string[] }): Promise<ActionResult> {
  try {
    const supabase = await createClient();
    const { error } = await supabase.rpc("definir_fotos_anuncio", { p_anuncio_id: dados.id, p_fotos: dados.fotoIds });
    if (error) return falha(error);
    atualizarTelas(dados.produtoId);
    return { ok: true };
  } catch (e) {
    return falha(e);
  }
}
