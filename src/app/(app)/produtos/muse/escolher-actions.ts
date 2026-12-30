"use server";

// Escolher na tela do Muse o que entra na fila. Aqui só se lê e se agrupa: quem marca é marcarParaMuse,
// e o banco (0092 e 0093) confere cada anúncio de novo.
import { createClient } from "@/lib/supabase/server";
import { falha, ok, type ActionResult } from "@/lib/action";
import { capasDeProdutos, lerCapas } from "@/lib/capas";
import { situacaoEstoque } from "@/lib/estoque";
import { lerTudo } from "@/lib/ler-tudo";
import { limparCondicao, type CondicaoMuse } from "@/lib/muse";
import type { ProdutoAnuncio, ProdutoComEstoque } from "@/types/domain";
import { desmarcarDoMuse, marcarParaMuse } from "../muse-actions";

export interface AnuncioParaEscolher {
  anuncioId: string | null; // nulo: o produto ainda não tem anúncio
  produtoId: string;
  produtoNome: string;
  titulo: string | null;
  rotulo: string | null; // só quando o produto tem mais de um anúncio
  preco: number;
  foto: string | null;
  condicao: CondicaoMuse | null;
  zerado: boolean;
  jaPublicado: boolean; // o produto já tem link de anúncio no ar
  repetido: boolean; // outro anúncio do mesmo produto (e variação) já está na fila ou vem antes na lista
  falta: string[]; // "o preço", "a condição"... vazio = completo, pode ir
}

type Produto = Pick<ProdutoComEstoque, "id" | "nome" | "preco_varejo" | "estoque_total" | "alerta_estoque_baixo">;
type Anuncio = Pick<ProdutoAnuncio, "id" | "produto_id" | "variacao_id" | "rotulo" | "titulo" | "descricao" | "condicao">;

// Os anúncios dos produtos ativos que ainda não estão com o Muse, na ordem do nome do produto.
export async function anunciosParaEscolher(): Promise<{ ok: true; anuncios: AnuncioParaEscolher[] } | { ok: false; error: string }> {
  try {
    const supabase = await createClient();
    const [produtos, anuncios, variacoes, fila, publicacoes, capasLidas] = await Promise.all([
      lerTudo<Produto>((de, ate) =>
        supabase
          .from("produtos_com_estoque")
          .select("id, nome, preco_varejo, estoque_total, alerta_estoque_baixo")
          .eq("status", "ativo")
          .order("nome")
          .order("id")
          .range(de, ate),
      ),
      lerTudo<Anuncio>((de, ate) =>
        supabase.from("produto_anuncios").select("id, produto_id, variacao_id, rotulo, titulo, descricao, condicao").order("created_at").order("id").range(de, ate),
      ),
      lerTudo<{ id: string; preco_venda: number | null }>((de, ate) =>
        supabase.from("produto_variacoes").select("id, preco_venda").not("preco_venda", "is", null).order("id").range(de, ate),
      ),
      lerTudo<{ anuncio_id: string }>((de, ate) => supabase.from("muse_fila").select("anuncio_id").order("id").range(de, ate)),
      lerTudo<{ produto_id: string }>((de, ate) => supabase.from("anuncio_publicacoes").select("produto_id").not("link", "is", null).order("id").range(de, ate)),
      lerCapas(supabase),
    ]);

    const noMuse = new Set(fila.map((f) => f.anuncio_id));
    const publicados = new Set(publicacoes.map((p) => p.produto_id));
    const precos = new Map(variacoes.map((v) => [v.id, v.preco_venda]));
    const doProduto = new Map<string, Anuncio[]>();
    for (const a of anuncios) doProduto.set(a.produto_id, [...(doProduto.get(a.produto_id) ?? []), a]);
    const assunto = (a: Anuncio) => `${a.produto_id}:${a.variacao_id ?? ""}`;
    const vistos = new Set(anuncios.filter((a) => noMuse.has(a.id)).map(assunto));
    const capas = await capasDeProdutos(supabase, produtos.map((p) => p.id), capasLidas);

    const lista = produtos.flatMap((p): AnuncioParaEscolher[] => {
      const versoes = doProduto.get(p.id) ?? [];
      const base = {
        produtoId: p.id,
        produtoNome: p.nome,
        foto: capas.get(p.id) ?? null,
        zerado: situacaoEstoque(p) === "sem",
        jaPublicado: publicados.has(p.id),
      };
      const escritas = versoes.map((a, i) => ({ a, i })).filter(({ a }) => noMuse.has(a.id) || a.titulo?.trim() || a.descricao?.trim());
      if (escritas.length === 0) {
        return [{ ...base, anuncioId: null, titulo: null, rotulo: null, preco: Number(p.preco_varejo ?? 0), condicao: null, repetido: false, falta: ["escrever o anúncio"] }];
      }
      return escritas
        .filter(({ a }) => !noMuse.has(a.id))
        .map(({ a, i }) => {
          const preco = Number((a.variacao_id && precos.get(a.variacao_id)) ?? p.preco_varejo ?? 0);
          const condicao = limparCondicao(a.condicao);
          // as mesmas conferências do banco (muse_dados e muse_marcar)
          const falta = [
            !a.titulo?.trim() && "o título",
            !a.descricao?.trim() && "a descrição",
            !(preco > 0) && "o preço",
            !capasLidas.get(p.id)?.totalFotos && "a foto",
            !condicao && "a condição",
          ].filter((f) => f !== false);
          const repetido = vistos.has(assunto(a));
          if (falta.length === 0) vistos.add(assunto(a));
          return {
            ...base,
            anuncioId: a.id,
            titulo: a.titulo?.trim() || null,
            rotulo: versoes.length > 1 ? a.rotulo?.trim() || `Anúncio #${i + 1}` : null,
            preco,
            condicao,
            repetido,
            falta,
          };
        });
    });
    return { ok: true, anuncios: lista };
  } catch (e) {
    return falha(e) as { ok: false; error: string };
  }
}

// Põe os escolhidos na fila. Um que não entre não segura os outros: o aviso diz quantos ficaram e por quê.
export async function adicionarAoMuse(itens: { anuncioId: string; produtoId: string }[]): Promise<ActionResult> {
  if (!Array.isArray(itens) || itens.length === 0) return { ok: false, error: "Escolha pelo menos um anúncio." };
  const erros: string[] = [];
  for (let i = 0; i < itens.length; i += 10) {
    const lote = await Promise.all(itens.slice(i, i + 10).map(marcarParaMuse));
    for (const r of lote) if (!r.ok) erros.push(r.error);
  }
  if (erros.length === 0) return ok(itens.length === 1 ? "Anúncio na fila." : `${itens.length} anúncios na fila.`);
  if (itens.length === 1) return { ok: false, error: erros[0] };
  return { ok: false, error: `${erros.length} de ${itens.length} não ${erros.length === 1 ? "entrou" : "entraram"} na fila. ${erros[0]}` };
}

// O "Desfazer" do aviso: tira de uma vez os que acabaram de entrar.
export async function tirarDoMuse(itens: { anuncioId: string; produtoId: string }[]): Promise<ActionResult> {
  if (!Array.isArray(itens) || itens.length === 0) return { ok: false, error: "Escolha pelo menos um anúncio." };
  const erros: string[] = [];
  for (let i = 0; i < itens.length; i += 10) {
    const lote = await Promise.all(itens.slice(i, i + 10).map(desmarcarDoMuse));
    for (const r of lote) if (!r.ok) erros.push(r.error);
  }
  if (erros.length > 0) return { ok: false, error: itens.length === 1 ? erros[0] : `${erros.length} de ${itens.length} não ${erros.length === 1 ? "saiu" : "saíram"} da fila. ${erros[0]}` };
  return ok(itens.length === 1 ? "Anúncio fora da fila." : `${itens.length} anúncios fora da fila.`);
}
