import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import type { Fornecedor, ProdutoComEstoque } from "@/types/domain";
import { formatBRL, hojeISO, somarDias } from "@/lib/format";
import { capasDeProdutos, lerCapas } from "@/lib/capas";
import { lerTudo } from "@/lib/ler-tudo";
import { situacaoEstoque } from "@/lib/estoque";
import { ItemMenu, MenuPopover } from "@/components/menu-popover";
import { SearchInput } from "@/components/search-input";
import { EmptyState, ErrorMessage, PageHeader, btnPrimary } from "@/components/ui";
import { IconPlus } from "@/components/icons";
import { LerCodigoBusca } from "./_components/ler-codigo-busca";
import { MexerEstoqueProvider } from "./_components/mexer-estoque";
import { CartaoValorEstoque, GaleriaProdutos, ListaProdutos, PedeAtencao, type ProdutoNaLista, type Tarefa } from "./_components/lista-produtos";
import { TrocaVista } from "./_components/troca-vista";
import { COOKIE_VISTA, type Vista } from "./_components/vista";

export const metadata: Metadata = { title: "Produtos" };

// Um filtro por vez no menu. "falta" continua na URL como antes (o redirecionamento de /anuncios, a
// Vitrine e as notificações usam esses endereços).
const FILTROS = [
  { chave: "todos", label: "Todos", qs: {} },
  { chave: "baixo", label: "Acabando", qs: { filtro: "baixo" } },
  { chave: "sem", label: "Zerados", qs: { filtro: "sem" } },
  { chave: "parados", label: "Parados", qs: { filtro: "parados" } },
  { chave: "anuncio", label: "Sem anúncio", qs: { falta: "anuncio" } },
  { chave: "foto", label: "Sem foto", qs: { falta: "foto" } },
  { chave: "inativos", label: "Inativos", qs: { filtro: "inativos" } },
] as const;
type Filtro = (typeof FILTROS)[number]["chave"];

const DIAS = 30;

export default async function ProdutosPage({ searchParams }: PageProps<"/produtos">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const filtro: Filtro = FILTROS.find((f) => f.chave === (sp.falta || sp.filtro))?.chave ?? "todos";
  const vista: Vista = (await cookies()).get(COOKIE_VISTA)?.value === "fotos" ? "fotos" : "lista";

  const supabase = await createClient();
  const desde = somarDias(hojeISO(), -DIAS);
  const [{ data, error }, capasLidas, comAnuncio, vendidos, { data: fornecedoresData }, { count: noMuse }] = await Promise.all([
    supabase.from("produtos_com_estoque").select("*, categorias(nome)").order("nome"),
    lerCapas(supabase),
    // quem tem algum anúncio escrito; se a leitura falhar, a tela não acusa ninguém de estar sem
    lerTudo<{ produto_id: string }>((de, ate) =>
      supabase.from("produto_anuncios").select("produto_id").or("titulo.not.is.null,descricao.not.is.null").order("id").range(de, ate),
    )
      .then((l) => new Set(l.map((a) => a.produto_id)))
      .catch(() => null),
    // unidades vendidas em 30 dias (sem as canceladas), por produto
    lerTudo<{ produto_id: string | null; quantidade: number }>((de, ate) =>
      supabase
        .from("venda_itens")
        .select("produto_id, quantidade, vendas!inner(data, status)")
        .gt("vendas.data", desde)
        .neq("vendas.status", "cancelada")
        .order("id")
        .range(de, ate),
    )
      .then((l) => {
        const soma = new Map<string, number>();
        for (const i of l) if (i.produto_id) soma.set(i.produto_id, (soma.get(i.produto_id) ?? 0) + Number(i.quantidade));
        return soma;
      })
      .catch(() => null),
    supabase.from("fornecedores").select("id, nome").order("nome"),
    // anúncios marcados para o Muse; sem a tabela (0092), a contagem vem nula
    supabase.from("muse_fila").select("id", { count: "exact", head: true }),
  ]);

  const novo = (
    <Link href="/produtos/novo" className={btnPrimary}>
      <IconPlus width={16} height={16} /> Novo produto
    </Link>
  );

  if (error) {
    return (
      <div>
        <PageHeader title="Produtos" action={novo} />
        <ErrorMessage>Não foi possível carregar os produtos: {error.message}</ErrorMessage>
      </div>
    );
  }

  const todos = (data ?? []) as ProdutoComEstoque[];
  const ativos = todos.filter((p) => p.status !== "inativo");
  const vendeu = (p: ProdutoComEstoque) => vendidos?.get(p.id) ?? 0;
  const semAnuncio = (p: ProdutoComEstoque) => !!comAnuncio && !comAnuncio.has(p.id);
  const semFoto = (p: ProdutoComEstoque) => (capasLidas.get(p.id)?.totalFotos ?? 0) === 0;
  // com estoque e sem venda (não cancelada) há 30 dias
  const parado = (p: ProdutoComEstoque) => !!vendidos && p.estoque_total > 0 && !vendidos.has(p.id);

  const passa: Record<Filtro, (p: ProdutoComEstoque) => boolean> = {
    todos: () => true,
    baixo: (p) => situacaoEstoque(p) === "baixo",
    sem: (p) => situacaoEstoque(p) === "sem",
    parados: parado,
    anuncio: semAnuncio,
    foto: semFoto,
    inativos: () => true,
  };
  const base = filtro === "inativos" ? todos.filter((p) => p.status === "inativo") : ativos;
  const encontrados = base.filter(
    (p) => passa[filtro](p) && (!q || [p.nome, p.marca, p.sku, p.codigo_barras, p.categorias?.nome].some((v) => v?.toLowerCase().includes(q))),
  );

  // A fila só aparece na tela cheia: com busca ou filtro a pessoa já sabe o que procura.
  const tarefas = filtro === "todos" && !q ? filaDeTarefas(ativos, vendeu, semAnuncio, (p) => parado(p) && p.created_at.slice(0, 10) <= desde) : [];
  const naTela = new Set([...encontrados, ...tarefas.slice(0, 3).map((t) => t.p)].map((p) => p.id));
  const capas = await capasDeProdutos(supabase, naTela, capasLidas);
  const naLista = (p: ProdutoComEstoque): ProdutoNaLista => ({ p, foto: capas.get(p.id) ?? null, semAnuncio: semAnuncio(p) });

  const href = (qs: Record<string, string>) => {
    const s = new URLSearchParams({ ...qs, ...(q ? { q } : {}) }).toString();
    return s ? `/produtos?${s}` : "/produtos";
  };
  const contagem = (chave: Filtro) => (chave === "inativos" ? todos.length - ativos.length : ativos.filter(passa[chave]).length);
  const resumo = filtro === "todos" && !q && ativos.length > 0;

  return (
    <MexerEstoqueProvider fornecedores={(fornecedoresData ?? []) as Pick<Fornecedor, "id" | "nome">[]} hoje={hojeISO()}>
      <PageHeader title="Produtos" action={novo} />

      {resumo && (
        <div className="mb-6 grid gap-3 lg:grid-cols-12">
          <CartaoValorEstoque {...valorDoEstoque(ativos)} />
          <PedeAtencao total={tarefas.length} tarefas={tarefas.slice(0, 3).map((t): Tarefa => ({ ...naLista(t.p), tipo: t.tipo, texto: t.texto }))} />
        </div>
      )}

      {todos.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <div className="flex min-w-0 flex-1 basis-full items-center gap-2 sm:basis-0">
            {/* key: ao ler um código, o campo recomeça com o termo novo da URL */}
            <SearchInput key={q} placeholder="Nome, marca ou código" className="min-w-0 flex-1" />
            <LerCodigoBusca />
          </div>
          <MenuPopover
            rotulo={filtro === "todos" ? "Filtro" : FILTROS.find((f) => f.chave === filtro)!.label}
            destaque={filtro !== "todos"}
            titulo="Mostrar"
            alinhar="direita"
            className="shrink-0 max-sm:order-last max-sm:ml-auto"
          >
            {FILTROS.map((f) => (
              <ItemMenu key={f.chave} href={href(f.qs)} ativo={f.chave === filtro} contagem={contagem(f.chave)}>
                {f.label}
              </ItemMenu>
            ))}
            {!!noMuse && (
              <ItemMenu href="/produtos/muse" contagem={noMuse} substituir={false}>
                No Muse
              </ItemMenu>
            )}
          </MenuPopover>
          <TrocaVista vista={vista} />
        </div>
      )}

      {filtro === "parados" && encontrados.length > 0 && (
        <p className="mb-3 px-4 text-[13px] text-ink-muted">
          {formatBRL(encontrados.reduce((s, p) => s + custoDoEstoque(p), 0))} parados há {DIAS} dias, a preço de custo.
        </p>
      )}

      {todos.length === 0 ? (
        <EmptyState
          title="Nenhum produto cadastrado"
          description="Cadastre seus produtos com custo e preço de venda. O lucro de cada venda é calculado sozinho."
          action={novo}
        />
      ) : encontrados.length === 0 ? (
        <EmptyState
          title="Nenhum produto aqui"
          action={
            <Link href="/produtos" className="text-[15px] font-medium text-brand-text hover:underline">
              Ver todos
            </Link>
          }
        />
      ) : vista === "fotos" ? (
        <GaleriaProdutos produtos={encontrados.map(naLista)} />
      ) : (
        <ListaProdutos produtos={encontrados.map(naLista)} />
      )}
    </MexerEstoqueProvider>
  );
}

const custoDoEstoque = (p: ProdutoComEstoque) => Number(p.valor_estoque ?? Math.max(p.estoque_total, 0) * Number(p.custo_min));

// Quanto entra se vender tudo que tem. Sem preço de venda o custo viraria prejuízo; sem custo a venda
// inteira viraria lucro: os dois ficam fora, e a tela diz quantos são.
function valorDoEstoque(ativos: ProdutoComEstoque[]) {
  const r = { venda: 0, custo: 0, unidades: 0, produtos: 0, semPreco: 0, semCusto: 0 };
  for (const p of ativos) {
    if (p.estoque_total <= 0) continue;
    const venda = Number(p.valor_venda_estoque ?? p.estoque_total * Number(p.preco_varejo));
    if (Number(p.custo_min) <= 0) r.semCusto += 1;
    else if (venda <= 0) r.semPreco += 1;
    else {
      r.venda += venda;
      r.custo += custoDoEstoque(p);
      r.unidades += p.estoque_total;
      r.produtos += 1;
    }
  }
  return r;
}

// O que pede atenção, do mais urgente ao menos: vendeu além do estoque, zerou e vendia, está acabando,
// tem estoque e não tem anúncio. Zerado que ninguém comprou em 30 dias fica só no filtro Zerados.
function filaDeTarefas(ativos: ProdutoComEstoque[], vendeu: (p: ProdutoComEstoque) => number, semAnuncio: (p: ProdutoComEstoque) => boolean, semVenda: (p: ProdutoComEstoque) => boolean) {
  const fila: { p: ProdutoComEstoque; ordem: number; tipo: Tarefa["tipo"]; texto: string }[] = [];
  for (const p of ativos) {
    const n = p.estoque_total;
    const v = vendeu(p);
    if (n < 0) fila.push({ p, ordem: 0, tipo: "acertar", texto: `Vendeu ${-n} a mais do que tinha` });
    else if (n === 0 && v > 0) fila.push({ p, ordem: 1, tipo: "zerado", texto: `Zerado, vendeu ${v} em ${DIAS} dias` });
    else if (situacaoEstoque(p) === "baixo") fila.push({ p, ordem: 2, tipo: "acabando", texto: `Acabando, só ${n} ${p.unidade_medida}` });
    else if (n > 0 && semAnuncio(p)) fila.push({ p, ordem: 3, tipo: "anunciar", texto: semVenda(p) ? `Sem anúncio e sem venda há ${DIAS} dias` : "Sem anúncio" });
  }
  return fila.sort((a, b) => a.ordem - b.ordem || vendeu(b.p) - vendeu(a.p) || a.p.nome.localeCompare(b.p.nome, "pt-BR"));
}
