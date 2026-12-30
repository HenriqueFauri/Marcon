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
import { lerUso, restante } from "@/lib/uso";
import { formatBRL, hojeISO, somarDias } from "@/lib/format";
import { capasDosProdutos } from "@/lib/capas-produto";
import { situacaoEstoque } from "@/lib/estoque";
import { lerTudo } from "@/lib/ler-tudo";
import { montarMovimento, type VendaDoProduto } from "@/lib/movimento-estoque";
import { Badge, EmptyState, LinkVoltar, Segmentos, TresNumeros, btnPrimary, btnSecondary } from "@/components/ui";
import { FotoProduto } from "@/components/foto-produto";
import { SeloEstoque } from "@/components/selo-estoque";
import { IconCart } from "@/components/icons";
import { BotaoEstoque, MexerEstoqueProvider, type ModoEstoque, type ProdutoNoEstoque } from "../_components/mexer-estoque";
import { lucroPorVenda } from "../_components/lista-produtos";
import { CurvaEstoque } from "./curva-estoque";
import { Movimento } from "./movimento";
import { MaisAcoes } from "./mais-acoes";
import { VariacoesSection } from "./variacoes-section";
import { AnunciosVersoes } from "./anuncio/versoes";
import { conexaoMuse, situacaoMuse } from "../muse-actions";

type Supabase = Awaited<ReturnType<typeof createClient>>;

const DIAS = 30;
const MAX_MOVIMENTOS = 200;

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

  const [{ data: produto }, { data: variacoesData }, capas, estoque, anuncio, muse] = await Promise.all([
    supabase.from("produtos_com_estoque").select("*, categorias(nome)").eq("id", id).maybeSingle(),
    supabase.from("produto_variacoes").select("*").eq("produto_id", id).order("nome_combinacao"),
    capasDosProdutos(supabase, [id]),
    aba === "estoque" ? carregarEstoque(supabase, id) : null,
    aba === "anuncio" ? carregarAnuncio(supabase, id) : null,
    aba === "anuncio" ? carregarMuse(id) : null,
  ]);

  if (!produto) notFound();

  const p = produto as ProdutoComEstoque;
  const variacoes = (variacoesData ?? []) as ProdutoVariacao[];
  const foto = capas.get(id) ?? null;

  return (
    <div>
      <LinkVoltar href="/produtos" label="Produtos" />
      <div className="mt-1 grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start lg:gap-7 xl:grid-cols-[332px_minmax(0,1fr)]">
        <Palco p={p} foto={foto} encolhido={aba === "anuncio"} />

        <div className="flex min-w-0 flex-col gap-5">
          <Segmentos
            rotulo="Seções do produto"
            substituir={false}
            className="sm:w-72"
            itens={[
              { href: `/produtos/${p.id}`, label: "Estoque", ativo: aba === "estoque" },
              { href: `/produtos/${p.id}?aba=anuncio`, label: "Anúncio", ativo: aba === "anuncio" },
            ]}
          />

          {anuncio && (
            <AnunciosVersoes
              produtoId={p.id}
              anuncios={anuncio.anuncios}
              fotos={anuncio.fotos}
              fotosPorVersao={anuncio.fotosPorVersao}
              limite={anuncio.limiteVersoes}
              maxFotos={anuncio.maxFotos}
              iaDisponivel={iaDisponivel()}
              iaRestante={anuncio.iaRestante}
              muse={muse}
              versaoInicial={typeof sp.versao === "string" ? sp.versao : null}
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
          )}
          {estoque && <AbaEstoque p={p} foto={foto} variacoes={variacoes} dados={estoque} mexer={typeof sp.mexer === "string" ? sp.mexer : null} />}
        </div>
      </div>
    </div>
  );
}

// O produto em si, igual nas duas abas: foto, nome, preço, lucro e vender. No computador acompanha a
// rolagem; no celular, a aba Anúncio encolhe para a foto e o nome.
function Palco({ p, foto, encolhido }: { p: ProdutoComEstoque; foto: string | null; encolhido: boolean }) {
  const detalhe = [p.categorias?.nome, p.marca, p.sku ? `SKU ${p.sku}` : null].filter(Boolean).join(" · ");
  const lucro = lucroPorVenda(p);
  const margem = lucro === null ? null : (lucro / Number(p.preco_varejo)) * 100;
  const custoVaria = Number(p.custo_max) > Number(p.custo_min);
  const soGrande = encolhido ? "max-lg:hidden" : "";
  return (
    <aside className={`min-w-0 lg:sticky lg:top-6 ${encolhido ? "max-lg:grid max-lg:grid-cols-[64px_minmax(0,1fr)] max-lg:items-center max-lg:gap-x-3" : ""}`}>
      <div className={`relative overflow-hidden ${encolhido ? "aspect-square rounded-2xl lg:rounded-[28px]" : "aspect-[1.25] rounded-[28px] sm:aspect-[2] lg:aspect-square"}`}>
        <FotoProduto url={foto} tamanho="cheia" alt={p.nome} />
        <span className={`absolute bottom-3.5 left-3.5 ${soGrande}`}>
          <SeloEstoque produto={p} />
        </span>
      </div>
      <div className={`min-w-0 ${encolhido ? "lg:mt-4" : "mt-4"}`}>
        <h1 className={`font-bold leading-tight tracking-tight text-ink ${encolhido ? "line-clamp-2 text-[19px] lg:line-clamp-none lg:text-[23px]" : "text-[23px]"}`}>{p.nome}</h1>
        <p className="mt-0.5 text-[15px] text-ink-muted">
          {detalhe || "Sem categoria"}
          {p.status === "inativo" && (
            <span className="ml-2 inline-block">
              <Badge>Inativo</Badge>
            </span>
          )}
        </p>
      </div>
      <div className={`col-span-2 ${soGrande}`}>
        <div className="mt-4 flex items-end justify-between gap-3 tabular-nums">
          <p className="text-[32px] font-bold leading-none tracking-tighter text-ink">{formatBRL(p.preco_varejo)}</p>
          {lucro === null ? (
            <Link href={`/produtos/${p.id}/editar`} className="text-right text-[13px] font-medium text-brand-text hover:underline">
              {Number(p.preco_varejo) > 0 ? "Pôr o custo" : "Pôr o preço"}
            </Link>
          ) : (
            <p className="text-right text-[13px] leading-snug text-ink-muted">
              <b className={`block text-[15px] font-semibold ${lucro >= 0 ? "text-positive" : "text-danger"}`}>
                {custoVaria && "até "}
                {lucro >= 0 ? "+" : "−"}
                {formatBRL(Math.abs(lucro))}
              </b>
              {margem!.toFixed(0)}% por venda
            </p>
          )}
        </div>
        <div className="mt-4 flex gap-2">
          {/* um botão principal por tela: na aba Anúncio ele é o de copiar; com estoque devendo, o de acertar */}
          <Link href={`/vendas/novo?produto=${p.id}`} className={`${encolhido || p.estoque_total < 0 ? btnSecondary : btnPrimary} flex-1 py-3`}>
            <IconCart width={17} height={17} /> Vender
          </Link>
          <MaisAcoes produtoId={p.id} nome={p.nome} />
        </div>
      </div>
    </aside>
  );
}

const MODOS_DO_LINK: Record<string, ModoEstoque> = { entrada: "entrada", saida: "saida", contagem: "contagem" };

function AbaEstoque({
  p,
  foto,
  variacoes,
  dados,
  mexer,
}: {
  p: ProdutoComEstoque;
  foto: string | null;
  variacoes: ProdutoVariacao[];
  dados: Awaited<ReturnType<typeof carregarEstoque>>;
  mexer: string | null;
}) {
  const hoje = hojeISO();
  const n = p.estoque_total;
  const situacao = situacaoEstoque(p);
  const precisaVariacao = p.tem_variacoes && variacoes.length === 0;
  const { linhas, serie } = montarMovimento({
    estoque: n,
    vendas: dados.vendas,
    movimentos: dados.movimentos,
    comVariacoes: p.tem_variacoes,
    movimentosCortados: dados.movimentos.length === MAX_MOVIMENTOS,
    produto: p.nome,
    hoje,
    dias: DIAS,
  });

  const inicio = somarDias(hoje, -DIAS);
  const soma = (vendas: VendaDoProduto[]) =>
    vendas.reduce(
      (s, v) => ({ un: s.un + Number(v.quantidade), lucro: s.lucro + Number(v.quantidade) * (Number(v.preco_unitario) - Number(v.custo_unitario)) }),
      { un: 0, lucro: 0 },
    );
  const recente = soma(dados.vendas.filter((v) => v.vendas.data > inicio));
  const total = soma(dados.vendas);

  const naJanela: ProdutoNoEstoque = {
    id: p.id,
    nome: p.nome,
    foto,
    estoque: n,
    // variação sem custo próprio vale o do produto, não o menor entre elas
    custo: Number(p.tem_variacoes ? p.custo : p.custo_min),
    unidade: p.unidade_medida,
    fornecedorId: p.fornecedor_id,
  };
  const modoInicial = mexer && !precisaVariacao ? MODOS_DO_LINK[mexer] : undefined;
  const frase =
    n < 0
      ? `Vendeu ${-n} a mais do que tinha`
      : situacao === "baixo"
        ? "Acabando"
        : n === 0
          ? "Zerado"
          : p.alerta_estoque_baixo != null
            ? `Avisa quando chegar em ${p.alerta_estoque_baixo}`
            : null;

  return (
    <MexerEstoqueProvider fornecedores={dados.fornecedores} hoje={hoje} inicial={modoInicial ? { produto: naJanela, modo: modoInicial, variacoes } : null}>
      <div className="flex flex-col gap-7">
        {n < 0 && !precisaVariacao && (
          <div role="status" className="flex flex-wrap items-center gap-3 rounded-3xl bg-danger-tint px-4 py-3.5">
            <p className="min-w-0 flex-1 basis-60 text-[15px] font-medium text-danger">
              {n === -1 ? "1 unidade vendida" : `${-n} unidades vendidas`} a mais do que havia
              <span className="mt-0.5 block text-[13px] font-normal text-ink-2">Chegou mercadoria? Dê entrada. Se não, conte a prateleira.</span>
            </p>
            <BotaoEstoque produto={naJanela} modo="contagem" variacoes={variacoes} className={`${btnPrimary} max-sm:w-full`}>
              Acertar
            </BotaoEstoque>
          </div>
        )}

        <section className="cartao-vivo entra-cartao min-w-0 rounded-3xl p-5 pb-0">
          <div className={`relative z-10 flex flex-wrap items-start justify-between gap-x-4 gap-y-3 ${serie ? "" : "pb-6"}`}>
            <div>
              <h2 className="text-[15px] text-vivo-muted">Em estoque</h2>
              <p className="text-[46px] font-bold leading-[1.08] tracking-tighter tabular-nums text-vivo-ink">
                {Math.max(n, 0)}
                <span className="ml-2 text-[19px] font-medium tracking-tight text-vivo-muted">
                  {p.unidade_medida === "un" ? (n === 1 ? "unidade" : "unidades") : p.unidade_medida}
                </span>
              </p>
              {frase && <p className={`text-[15px] ${n <= 0 ? "text-danger" : situacao === "baixo" ? "text-warning" : "text-vivo-muted"}`}>{frase}</p>}
            </div>
            {!precisaVariacao && (
              <BotaoEstoque produto={naJanela} modo="entrada" variacoes={variacoes} className={`${btnSecondary} max-sm:w-full`}>
                Mexer no estoque
              </BotaoEstoque>
            )}
          </div>
          {serie && <CurvaEstoque serie={serie} unidade={p.unidade_medida} />}
        </section>

        <TresNumeros
          itens={[
            { label: "Vendidos", value: recente.un, hint: `${DIAS} dias, total ${total.un}` },
            {
              label: "Lucro",
              value: formatBRL(recente.lucro),
              tone: recente.lucro > 0 ? "positive" : recente.lucro < 0 ? "negative" : "neutral",
              hint: `${DIAS} dias, total ${formatBRL(total.lucro)}`,
            },
            {
              label: p.tem_variacoes ? "Menor custo" : "Custo médio",
              value: formatBRL(p.custo_min),
              hint: p.fornecedor_nome ?? "por unidade",
            },
          ]}
        />

        {p.tem_variacoes && (
          <VariacoesSection produtoId={p.id} variacoes={variacoes} custoPadrao={Number(p.custo)} precoPadrao={Number(p.preco_varejo)} />
        )}

        {linhas.length > 0 ? (
          <Movimento linhas={linhas} hoje={hoje} ontem={somarDias(hoje, -1)} />
        ) : (
          <EmptyState title="Nenhum movimento ainda" description="Vendas, compras e contagens aparecem aqui." />
        )}
      </div>
    </MexerEstoqueProvider>
  );
}

// Vendas, movimentos e fornecedores: só a aba Estoque usa.
async function carregarEstoque(supabase: Supabase, id: string) {
  const [vendas, { data: movimentos }, { data: fornecedores }] = await Promise.all([
    lerTudo<VendaDoProduto>(
      (de, ate) =>
        supabase
          .from("venda_itens")
          .select("id, quantidade, preco_unitario, custo_unitario, produto_nome, variacao_id, vendas!inner(id, data, status, cliente_nome, created_at, importado_ref)")
          .eq("produto_id", id)
          .neq("vendas.status", "cancelada")
          .order("id")
          .range(de, ate) as unknown as PromiseLike<{ data: VendaDoProduto[] | null; error: unknown }>,
    ),
    supabase
      .from("movimentos_estoque")
      .select("*")
      .eq("produto_id", id)
      .order("data", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(MAX_MOVIMENTOS),
    supabase.from("fornecedores").select("id, nome").order("nome"),
  ]);
  return {
    vendas,
    movimentos: (movimentos ?? []) as MovimentoEstoque[],
    fornecedores: (fornecedores ?? []) as Pick<Fornecedor, "id" | "nome">[],
  };
}

// O que vai para o Muse. Se não der para ler, a aba Anúncio aparece sem ele.
async function carregarMuse(id: string) {
  const [situacao, conexao] = await Promise.all([situacaoMuse(id), conexaoMuse()]);
  return situacao.ok ? { versoes: situacao.versoes, conectado: conexao.ok && !!conexao.chave } : null;
}

// Fotos (com a URL assinada), as versões de anúncio do produto (da mais antiga à mais nova) e a escolha de fotos de cada uma.
async function carregarAnuncio(supabase: Supabase, id: string) {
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
    iaRestante: uso ? restante(uso.iaMes, uso.limites.iaMes) : null,
    fotos: fotos.map((foto, i) => ({
      id: foto.id,
      path: foto.path,
      variacao_id: foto.variacao_id,
      url: assinadas?.[i]?.signedUrl ?? null,
    })),
  };
}
