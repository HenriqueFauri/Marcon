import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  Fornecedor,
  MovimentoEstoque,
  ProdutoAnuncio,
  ProdutoComEstoque,
  ProdutoFoto,
  ProdutoVariacao,
} from "@/types/domain";
import { iaDisponivel } from "@/lib/ia-anuncio";
import { lerUso } from "@/lib/uso";
import { formatBRL, formatData, hojeISO } from "@/lib/format";
import { situacaoEstoque } from "@/lib/estoque";
import { Badge, EmptyState, PageHeader, Segmentos, StatCard, btnSecondary, tbodyClass, tdClass, thClass, theadClass } from "@/components/ui";
import { Grupo } from "@/components/ajustes";
import { IconPencil } from "@/components/icons";
import { ProdutoAcoes } from "./produto-acoes";
import { VariacoesSection } from "./variacoes-section";
import { ExcluirProdutoButton } from "./excluir-produto-button";
import { AnunciosVersoes } from "./anuncio/versoes";
import { FotosSection } from "./anuncio/fotos-section";

const TIPO_MOVIMENTO: Record<string, string> = { compra: "Compra", ajuste: "Ajuste", devolucao: "Devolução" };

// o título da aba mostra o nome do produto
export async function generateMetadata({ params }: PageProps<"/produtos/[id]">): Promise<Metadata> {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("produtos").select("nome").eq("id", id).maybeSingle();
  return { title: data?.nome ?? "Produto" };
}

export default async function ProdutoDetalhePage({ params, searchParams }: PageProps<"/produtos/[id]">) {
  const { id } = await params;
  const sp = await searchParams;
  // duas abas na mesma tela: o estoque e o anúncio (fotos e texto) do produto
  const aba = sp.aba === "anuncio" ? "anuncio" : "estoque";
  const supabase = await createClient();

  const [
    { data: produto },
    { data: movimentos },
    { data: variacoesData },
    { data: fornecedoresData },
    { data: vendidosData },
  ] = await Promise.all([
    supabase.from("produtos_com_estoque").select("*, categorias(nome)").eq("id", id).maybeSingle(),
    supabase
      .from("movimentos_estoque")
      .select("*")
      .eq("produto_id", id)
      .order("data", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(50),
    supabase.from("produto_variacoes").select("*").eq("produto_id", id).order("nome_combinacao"),
    supabase.from("fornecedores").select("*").order("nome"),
    supabase.from("venda_itens").select("quantidade, preco_unitario, custo_unitario, vendas!inner(status)").eq("produto_id", id).neq("vendas.status", "cancelada"),
  ]);

  if (!produto) notFound();

  const p = produto as ProdutoComEstoque;
  const anuncioDados = aba === "anuncio" ? await carregarAnuncio(supabase, id) : null;
  const historico = (movimentos ?? []) as MovimentoEstoque[];
  const variacoes = (variacoesData ?? []) as ProdutoVariacao[];
  const fornecedores = (fornecedoresData ?? []) as Fornecedor[];
  const vendidos = (vendidosData ?? []) as { quantidade: number; preco_unitario: number; custo_unitario: number }[];

  const unidadesVendidas = vendidos.reduce((s, v) => s + v.quantidade, 0);
  const lucroVendas = vendidos.reduce((s, v) => s + v.quantidade * (Number(v.preco_unitario) - Number(v.custo_unitario)), 0);
  const valorCustoEstoque = Number(p.valor_estoque ?? Math.max(p.estoque_total, 0) * Number(p.custo_min));
  const valorVendaEstoque = Number(p.valor_venda_estoque ?? Math.max(p.estoque_total, 0) * Number(p.preco_varejo));
  const lucroEstoque = valorVendaEstoque - valorCustoEstoque;
  const dicaLucro = valorVendaEstoque > 0 ? `Lucro est. ${formatBRL(lucroEstoque)}` : null;
  const margem = Number(p.preco_varejo) > 0 ? ((Number(p.preco_varejo) - Number(p.custo_min)) / Number(p.preco_varejo)) * 100 : null;
  const situacao = situacaoEstoque(p);
  const precisaVariacao = p.tem_variacoes && variacoes.length === 0;
  // nome do item no histórico: só a variação (o movimento grava "Produto — Variação")
  const nomeVariacao = (nome: string) => nome.replace(`${p.nome} — `, "").replace(/ — /g, " · ");

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        back={{ href: "/produtos", label: "Produtos" }}
        title={
          <span className="flex flex-wrap items-center gap-2">
            {p.nome}
            {p.status === "inativo" && <Badge>Inativo</Badge>}
          </span>
        }
        description={[p.categorias?.nome ?? "Sem categoria", p.marca, p.sku ? `SKU ${p.sku}` : null].filter(Boolean).join(" · ")}
        action={
          <Link href={`/produtos/${p.id}/editar`} className={btnSecondary}>
            <IconPencil width={15} height={15} /> Editar
          </Link>
        }
      />

      <Segmentos
        rotulo="Seções do produto"
        substituir={false}
        className="mb-6 sm:w-72"
        itens={[
          { href: `/produtos/${p.id}`, label: "Estoque", ativo: aba === "estoque" },
          { href: `/produtos/${p.id}?aba=anuncio`, label: "Anúncio", ativo: aba === "anuncio" },
        ]}
      />

      {anuncioDados ? (
        <div className="flex flex-col gap-7 pb-24 lg:pb-0">
          <FotosSection
            produtoId={p.id}
            nomeProduto={p.nome}
            fotos={anuncioDados.fotos}
            variacoes={variacoes}
            maxFotos={anuncioDados.maxFotos}
          />
          <AnunciosVersoes
            produtoId={p.id}
            anuncios={anuncioDados.anuncios}
            fotos={anuncioDados.fotos}
            fotosPorVersao={anuncioDados.fotosPorVersao}
            limite={anuncioDados.limiteVersoes}
            iaDisponivel={iaDisponivel()}
            dados={{
              nome: p.nome,
              marca: p.marca,
              descricao: p.descricao,
              categoria: p.categorias?.nome ?? null,
              precoVarejo: Number(p.preco_varejo),
              unidade: p.unidade_medida,
              variacoes,
            }}
          />
        </div>
      ) : (
      <>
      <ProdutoAcoes
        produtoId={p.id}
        custoAtual={Number(p.custo_min)}
        estoqueAtual={Number(p.estoque_atual)}
        variacoes={variacoes}
        fornecedores={fornecedores}
        fornecedorPadrao={p.fornecedor_id}
        hoje={hojeISO()}
        precisaVariacao={precisaVariacao}
      />

      <div className="mb-7 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label={p.tem_variacoes ? "Custo (menor)" : "Custo médio"}
          value={formatBRL(p.custo_min)}
          hint={p.fornecedor_nome ? `Fornecedor: ${p.fornecedor_nome}` : undefined}
        />
        <StatCard
          label="Preço"
          value={formatBRL(p.preco_varejo)}
          hint={margem !== null ? `${margem.toFixed(1)}% de margem` : undefined}
        />
        <StatCard
          label="Em estoque"
          value={`${p.estoque_total} ${p.unidade_medida}`}
          tone={situacao === "sem" ? "negative" : situacao === "baixo" ? "warning" : "positive"}
          hint={
            situacao === "sem"
              ? "Zerado"
              : [
                  situacao === "baixo" ? "Acabando" : p.alerta_estoque_baixo != null ? `Alerta com ${p.alerta_estoque_baixo} ou menos` : null,
                  dicaLucro,
                ]
                  .filter(Boolean)
                  .join(" · ") || undefined
          }
        />
        <StatCard label="Vendidos" value={unidadesVendidas} hint={`${formatBRL(lucroVendas)} de lucro`} />
      </div>

      <div className="flex flex-col gap-7">
        {p.tem_variacoes && (
          <VariacoesSection produtoId={p.id} variacoes={variacoes} custoPadrao={Number(p.custo)} precoPadrao={Number(p.preco_varejo)} />
        )}

        {historico.length === 0 ? (
          <section>
            <h2 className="mb-1.5 px-4 text-[13px] uppercase text-ink-muted">Histórico de estoque</h2>
            <EmptyState title="Nenhuma movimentação ainda" description="Entradas, saídas e ajustes deste produto aparecem aqui." />
          </section>
        ) : (
          <Grupo titulo="Histórico de estoque" semPadding>
            {/* celular: lista agrupada */}
            <ul className="divide-y divide-line sm:hidden">
              {historico.map((m) => {
                const variacao = m.produto_nome !== p.nome ? nomeVariacao(m.produto_nome) : null;
                return (
                  <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[17px] text-ink">
                        {TIPO_MOVIMENTO[m.tipo] ?? m.tipo}
                        {variacao && <span className="text-ink-muted"> · {variacao}</span>}
                      </p>
                      <p className="truncate text-[13px] text-ink-muted">
                        {[formatData(m.data), m.fornecedor_nome, m.observacoes].filter(Boolean).join(" · ")}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[17px] tabular-nums text-ink">{m.quantidade > 0 ? `+${m.quantidade}` : m.quantidade}</p>
                      <p className="text-[13px] tabular-nums text-ink-muted">{formatBRL(m.quantidade * Number(m.valor_unitario))}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
            {/* computador: tabela */}
            <div className="hidden overflow-x-auto sm:block">
              <table className="w-full text-sm">
                <thead className={theadClass}>
                  <tr>
                    <th className={thClass}>Data</th>
                    <th className={thClass}>Item</th>
                    <th className={`${thClass} text-right`}>Qtd.</th>
                    <th className={`${thClass} text-right`}>Preço unit.</th>
                    <th className={`${thClass} text-right`}>Total</th>
                    <th className={thClass}>Fornecedor</th>
                  </tr>
                </thead>
                <tbody className={tbodyClass}>
                  {historico.map((m) => (
                    <tr key={m.id}>
                      <td className={`${tdClass} whitespace-nowrap text-ink-2`}>{formatData(m.data)}</td>
                      <td className={`${tdClass} text-ink-2`}>
                        {TIPO_MOVIMENTO[m.tipo] ?? m.tipo}
                        {m.produto_nome !== p.nome && <span className="block text-xs text-ink-muted">{nomeVariacao(m.produto_nome)}</span>}
                        {m.observacoes && <span className="block text-xs text-ink-muted">{m.observacoes}</span>}
                      </td>
                      <td className={`${tdClass} text-right tabular-nums text-ink`}>{m.quantidade}</td>
                      <td className={`${tdClass} text-right tabular-nums text-ink-2`}>{formatBRL(m.valor_unitario)}</td>
                      <td className={`${tdClass} text-right tabular-nums text-ink`}>{formatBRL(m.quantidade * Number(m.valor_unitario))}</td>
                      <td className={`${tdClass} text-ink-muted`}>{m.fornecedor_nome}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Grupo>
        )}
      </div>

      {/* segunda ação do cabeçalho e a destrutiva no fim, longe dos atalhos do dia a dia */}
      <div className="mt-10 flex flex-col items-center gap-1">
        <Link href={`/produtos/novo?copiar=${p.id}`} className="rounded-full px-4 py-2 text-[15px] font-medium text-brand-text transition hover:bg-fill">
          Duplicar produto
        </Link>
        <ExcluirProdutoButton produtoId={p.id} nome={p.nome} />
      </div>
      </>
      )}
    </div>
  );
}

// Fotos (com a URL assinada), as versões de anúncio do produto (da mais antiga à mais nova) e a escolha de fotos de cada uma.
async function carregarAnuncio(supabase: Awaited<ReturnType<typeof createClient>>, id: string) {
  const [{ data: fotosData }, { data: anunciosData }, uso] = await Promise.all([
    supabase.from("produto_fotos").select("*").eq("produto_id", id).order("ordem").order("created_at"),
    supabase.from("produto_anuncios").select("*").eq("produto_id", id).order("created_at").order("id"),
    lerUso(supabase),
  ]);
  const fotos = (fotosData ?? []) as ProdutoFoto[];
  const anuncios = (anunciosData ?? []) as ProdutoAnuncio[];
  // sem a migration 0089 a tabela não existe: a leitura falha e todas as versões usam todas as fotos
  const { data: escolhas } = anuncios.length
    ? await supabase.from("anuncio_fotos").select("anuncio_id, foto_id").in("anuncio_id", anuncios.map((a) => a.id)).order("ordem")
    : { data: [] };
  const fotosPorVersao: Record<string, string[]> = {};
  for (const e of escolhas ?? []) (fotosPorVersao[e.anuncio_id] ??= []).push(e.foto_id);
  const { data: assinadas } = fotos.length
    ? await supabase.storage.from("produto-fotos").createSignedUrls(fotos.map((f) => f.path), 3600)
    : { data: [] };
  return {
    anuncios,
    fotosPorVersao,
    limiteVersoes: uso?.limites.anunciosPorProduto ?? null,
    maxFotos: uso?.limites.fotosPorItem,
    fotos: fotos.map((foto, i) => ({
      id: foto.id,
      path: foto.path,
      variacao_id: foto.variacao_id,
      url: assinadas?.[i]?.signedUrl ?? null,
    })),
  };
}
