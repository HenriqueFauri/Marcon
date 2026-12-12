import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { enderecoDoApp } from "@/lib/indicacao-servidor";
import { PageHeader } from "@/components/ui";
import { ProdutoNaVitrine } from "./produto-na-vitrine";

export const metadata: Metadata = { title: "Vitrine | Produto" };

// Como um produto aparece na loja: se aparece, a capa, as fotos e o texto. Tudo o que é da vitrine
// fica aqui; a tela de Anúncios cuida só dos anúncios (e de enviar as fotos).
export default async function ProdutoDaVitrinePage({ params }: PageProps<"/vitrine/produtos/[id]">) {
  const { id } = await params;
  const supabase = await createClient();

  const [{ data: p }, { data: variacoes }, { data: fotos }, { data: anuncios }, { data: vitrine }, base] =
    await Promise.all([
      // da tabela, não da view: a view produtos_com_estoque não tem as colunas da vitrine
      supabase
        .from("produtos")
        .select("id, nome, marca, descricao, preco_varejo, status, na_vitrine, destaque, tem_variacoes, estoque_atual, vitrine_titulo, vitrine_descricao, vitrine_capa_id")
        .eq("id", id)
        .maybeSingle(),
      supabase.from("produto_variacoes").select("id, nome_combinacao, preco_venda, estoque").eq("produto_id", id).order("created_at"),
      supabase.from("produto_fotos").select("id, path, variacao_id, na_vitrine").eq("produto_id", id).order("ordem").order("created_at"),
      supabase.from("produto_anuncios").select("id, rotulo, titulo, descricao").eq("produto_id", id).order("created_at").order("id"),
      supabase.from("vitrines").select("slug, ativa, cor, tema, cor_botao, cor_fundo, cor_texto, cor_faixa").maybeSingle(),
      enderecoDoApp(),
    ]);

  if (!p) notFound();

  const { data: assinadas } = fotos?.length
    ? await supabase.storage.from("produto-fotos").createSignedUrls(fotos.map((f) => f.path), 3600)
    : { data: [] };

  const precos = (variacoes ?? []).map((v) => Number(v.preco_venda ?? p.preco_varejo));
  const menor = precos.length ? Math.min(...precos) : Number(p.preco_varejo);

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Produto na loja" back={{ href: "/vitrine", label: "Vitrine" }} />
    <ProdutoNaVitrine
      produto={{
        id: p.id,
        nome: p.nome,
        descricao: p.descricao ?? "",
        preco: menor,
        precoBase: Number(p.preco_varejo),
        marca: p.marca ?? null,
        temVariacoes: p.tem_variacoes,
        esgotado: p.tem_variacoes ? false : Number(p.estoque_atual) <= 0,
        precoVaria: precos.length > 1 && Math.max(...precos) !== menor,
        ativo: p.status === "ativo",
        naVitrine: p.na_vitrine,
        destaque: p.destaque,
        titulo: p.vitrine_titulo ?? "",
        descricaoDaLoja: p.vitrine_descricao ?? "",
        capaId: p.vitrine_capa_id ?? null,
      }}
      fotos={(fotos ?? []).map((f, i) => ({
        id: f.id,
        url: assinadas?.[i]?.signedUrl ?? null,
        variacaoId: f.variacao_id,
        naVitrine: f.na_vitrine !== false,
      }))}
      variacoes={(variacoes ?? []).map((v) => ({
        id: v.id,
        nome: v.nome_combinacao,
        preco: Number(v.preco_venda ?? p.preco_varejo),
        esgotado: Number(v.estoque) <= 0,
      }))}
      lojaCores={
        vitrine
          ? {
              cor: vitrine.cor,
              tema: vitrine.tema,
              cor_botao: vitrine.cor_botao,
              cor_fundo: vitrine.cor_fundo,
              cor_texto: vitrine.cor_texto,
              cor_faixa: vitrine.cor_faixa,
            }
          : null
      }
      anuncios={(anuncios ?? [])
        // o número é a posição da versão no produto, o mesmo da aba Anúncio
        .map((a, i) => ({ ...a, rotulo: a.rotulo?.trim() || `Anúncio #${i + 1}` }))
        .filter((a) => (a.titulo ?? "").trim() || (a.descricao ?? "").trim())
        .map((a) => ({
          id: a.id,
          rotulo: a.rotulo,
          titulo: a.titulo ?? "",
          descricao: a.descricao ?? "",
        }))}
      linkNaLoja={vitrine?.ativa ? `${base}/loja/${vitrine.slug}?p=${p.id}` : null}
    />
    </div>
  );
}
