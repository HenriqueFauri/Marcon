import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import type { ProdutoComEstoque } from "@/types/domain";
import { formatBRL, hojeISO, somarDias } from "@/lib/format";
import { capasDeProdutos, lerCapas } from "@/lib/capas";
import { lerTudo } from "@/lib/ler-tudo";
import { ItemMenu, MenuPopover } from "@/components/menu-popover";
import { SetaLink, linkPendente } from "@/components/seta-link";
import { FotoProduto } from "@/components/foto-produto";
import { situacaoEstoque } from "@/lib/estoque";
import { SearchInput } from "@/components/search-input";
import {
  Badge,
  EmptyState,
  ErrorMessage,
  PageHeader,
  StatCard,
  Table,
  btnPrimary,
  tbodyClass,
  tdClass,
  thClass,
  theadClass,
  Segmentos,
} from "@/components/ui";
import { IconPlus } from "@/components/icons";
import { LerCodigoBusca } from "./_components/ler-codigo-busca";

export const metadata: Metadata = { title: "Produtos" };

const FILTROS = [
  { valor: "", label: "Ativos" },
  { valor: "baixo", label: "Acabando" },
  { valor: "sem", label: "Zerados" },
  { valor: "parados", label: "Parados" },
  { valor: "inativos", label: "Inativos" },
] as const;

// o que ainda falta no produto: serve de fila de trabalho para quem anuncia
const FALTAS = [
  { valor: "", label: "Tudo" },
  { valor: "anuncio", label: "Sem anúncio" },
  { valor: "foto", label: "Sem foto" },
] as const;

export default async function ProdutosPage({ searchParams }: PageProps<"/produtos">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const filtro = FILTROS.find((f) => f.valor === sp.filtro)?.valor ?? "";
  const falta = FALTAS.find((f) => f.valor === sp.falta)?.valor ?? "";

  const supabase = await createClient();
  const { data, error } = await supabase.from("produtos_com_estoque").select("*, categorias(nome)").order("nome");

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

  // Parados: com estoque e sem venda (não cancelada) há 30 dias. Lê em páginas porque o banco devolve no máximo 1000 linhas por consulta.
  const vendidos = new Set<string>();
  if (filtro === "parados") {
    const desde = somarDias(hojeISO(), -30);
    for (let de = 0; de < 20000; de += 1000) {
      const { data: itens } = await supabase
        .from("venda_itens")
        .select("produto_id, vendas!inner(data, status)")
        .gte("vendas.data", desde)
        .neq("vendas.status", "cancelada")
        .order("id")
        .range(de, de + 999);
      for (const i of itens ?? []) if (i.produto_id) vendidos.add(i.produto_id as string);
      if ((itens?.length ?? 0) < 1000) break;
    }
  }
  const parado = (p: ProdutoComEstoque) => p.estoque_total > 0 && !vendidos.has(p.id);
  const ativos = todos.filter((p) => p.status !== "inativo");
  const valorEstoque = ativos.reduce(
    (s, p) => s + Number(p.valor_estoque ?? Math.max(p.estoque_total, 0) * Number(p.custo_min)),
    0,
  );
  // sem preço de venda o custo viraria prejuízo; sem custo a venda inteira viraria lucro: os dois ficam fora
  let valorVendaEstoque = 0;
  let custoComPreco = 0;
  let semPreco = 0;
  let semCusto = 0;
  for (const p of ativos) {
    if (p.estoque_total <= 0) continue;
    const venda = Number(p.valor_venda_estoque ?? p.estoque_total * Number(p.preco_varejo));
    const custo = Number(p.valor_estoque ?? p.estoque_total * Number(p.custo_min));
    if (Number(p.custo_min) <= 0) semCusto += 1;
    else if (venda <= 0) semPreco += 1;
    else {
      valorVendaEstoque += venda;
      custoComPreco += custo;
    }
  }
  const lucroEstimado = valorVendaEstoque - custoComPreco;
  const margemEstoque = valorVendaEstoque > 0 ? (lucroEstimado / valorVendaEstoque) * 100 : null;
  const foraDaConta = [semCusto > 0 && `${semCusto} sem custo`, semPreco > 0 && `${semPreco} sem preço`].filter(Boolean).join(", ");
  const contagem = {
    baixo: ativos.filter((p) => situacaoEstoque(p) === "baixo").length,
    sem: ativos.filter((p) => situacaoEstoque(p) === "sem").length,
  };

  // só lê fotos e anúncios quando o filtro "Falta" está ligado (a lista comum não paga essa consulta)
  const fotosPorProduto = falta === "foto" ? await lerCapas(supabase) : null;
  const comAnuncio = new Set<string>();
  if (falta === "anuncio") {
    const textos = await lerTudo<{ produto_id: string; titulo: string | null; descricao: string | null }>((de, ate) =>
      supabase.from("produto_anuncios").select("produto_id, titulo, descricao").order("id").range(de, ate),
    ).catch(() => []);
    for (const a of textos) if (a.titulo || a.descricao) comAnuncio.add(a.produto_id);
  }

  const lista = todos.filter((p) => {
    if (falta === "anuncio" && comAnuncio.has(p.id)) return false;
    if (falta === "foto" && (fotosPorProduto?.get(p.id)?.totalFotos ?? 0) > 0) return false;
    if (filtro === "inativos") {
      if (p.status !== "inativo") return false;
    } else {
      if (p.status === "inativo") return false;
      if (filtro === "parados") {
        if (!parado(p)) return false;
      } else if (filtro && situacaoEstoque(p) !== filtro) return false;
    }
    if (!q) return true;
    return [p.nome, p.marca, p.sku, p.codigo_barras, p.categorias?.nome].some((v) => v?.toLowerCase().includes(q));
  });

  const capas = await capasDeProdutos(
    supabase,
    lista.map((p) => p.id),
  );

  const filtroHref = (valor: string, faltaValor: string = falta) => {
    const qs = new URLSearchParams();
    if (valor) qs.set("filtro", valor);
    if (faltaValor) qs.set("falta", faltaValor);
    if (q) qs.set("q", q);
    const s = qs.toString();
    return s ? `/produtos?${s}` : "/produtos";
  };

  return (
    <div>
      <PageHeader title="Produtos" action={novo} />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Valor em estoque (custo)"
          value={formatBRL(valorEstoque)}
          hint={`${ativos.length} ${ativos.length === 1 ? "produto ativo" : "produtos ativos"}`}
        />
        <StatCard
          label="Lucro estimado em estoque"
          value={formatBRL(lucroEstimado)}
          tone={lucroEstimado > 0 ? "positive" : lucroEstimado < 0 ? "negative" : "neutral"}
          hint={
            foraDaConta
              ? `Fora da conta: ${foraDaConta}`
              : margemEstoque !== null
                ? `Venda ${formatBRL(valorVendaEstoque)} · ${margemEstoque.toFixed(0)}%`
                : undefined
          }
        />
        <StatCard
          label="Acabando"
          value={contagem.baixo}
          tone={contagem.baixo ? "warning" : "neutral"}
          href={contagem.baixo ? "/produtos?filtro=baixo" : undefined}
        />
        <StatCard
          label="Zerados"
          value={contagem.sem}
          tone={contagem.sem ? "negative" : "neutral"}
          href={contagem.sem ? "/produtos?filtro=sem" : undefined}
        />
      </div>

      <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          {/* key: ao ler um código, o campo recomeça com o termo novo da URL */}
          <SearchInput key={q} placeholder="Buscar por nome, marca, SKU ou código..." />
          <LerCodigoBusca />
        </div>
        <div className="flex min-w-0 items-center gap-2">
          <Segmentos
            rotulo="Filtrar produtos"
            className="min-w-0 flex-1 xl:w-[32rem] xl:flex-none"
            itens={FILTROS.map((f) => ({ href: filtroHref(f.valor), label: f.label, ativo: filtro === f.valor }))}
          />
          <MenuPopover
            rotulo={falta ? (FALTAS.find((f) => f.valor === falta)?.label ?? "Falta") : "Falta"}
            destaque={!!falta}
            titulo="O que falta"
            alinhar="direita"
            className="shrink-0"
          >
            {FALTAS.map((f) => (
              <ItemMenu key={f.valor || "tudo"} href={filtroHref(filtro, f.valor)} ativo={f.valor === falta}>
                {f.label}
              </ItemMenu>
            ))}
          </MenuPopover>
        </div>
      </div>

      {filtro === "parados" && lista.length > 0 && (
        <p className="mb-3 text-[13px] text-ink-muted">
          Sem venda há 30 dias, com {formatBRL(lista.reduce((s, p) => s + Number(p.valor_estoque ?? Math.max(p.estoque_total, 0) * Number(p.custo_min)), 0))} parados em estoque (a custo).
        </p>
      )}

      {todos.length === 0 ? (
        <EmptyState
          title="Nenhum produto cadastrado"
          description="Cadastre seus produtos com custo e preço de venda. O lucro de cada venda é calculado sozinho."
          action={novo}
        />
      ) : lista.length === 0 ? (
        <EmptyState title="Nenhum produto encontrado" description="Tente outro termo de busca ou filtro." />
      ) : (
        <>
        {/* no celular, lista do iPhone: nome, categoria, preço e estoque; a tabela fica para telas largas */}
        <ul className="hairline divide-y divide-line overflow-hidden rounded-3xl bg-surface sm:hidden">
          {lista.map((p) => {
            const situacao = situacaoEstoque(p);
            return (
              <li key={p.id}>
                <Link href={`/produtos/${p.id}`} className={`flex items-center gap-3 px-4 py-3 transition active:bg-fill ${linkPendente}`}>
                  <FotoProduto url={capas.get(p.id) ?? null} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-[17px] leading-snug text-ink">{p.nome}</span>
                    <span className="block truncate text-[13px] text-ink-muted">
                      {[p.categorias?.nome, p.marca].filter(Boolean).join(" · ") || "Sem categoria"}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[17px] tabular-nums text-ink">{formatBRL(p.preco_varejo)}</span>
                    <span
                      className={`block text-[13px] tabular-nums ${situacao === "sem" ? "text-danger" : situacao === "baixo" ? "text-warning" : "text-ink-muted"}`}
                    >
                      {p.estoque_total} {p.unidade_medida}
                    </span>
                  </span>
                  <SetaLink />
                </Link>
              </li>
            );
          })}
        </ul>
        <div className="hidden sm:block">
        <Table compacta>
          <thead className={theadClass}>
            <tr>
              <th className={thClass}>Produto</th>
              <th className={`${thClass} hidden text-right sm:table-cell 2xl:w-36`}>Custo</th>
              <th className={`${thClass} text-right 2xl:w-36`}>Preço</th>
              <th className={`${thClass} hidden text-right sm:table-cell 2xl:w-36`}>Margem</th>
              <th className={`${thClass} text-right 2xl:w-40`}>Estoque</th>
            </tr>
          </thead>
          <tbody className={tbodyClass}>
            {lista.map((p) => {
              const preco = Number(p.preco_varejo);
              const custo = Number(p.custo_min);
              const margem = preco > 0 ? ((preco - custo) / preco) * 100 : null;
              const situacao = situacaoEstoque(p);
              return (
                <tr key={p.id} className="relative hover:bg-fill/50">
                  <td className={tdClass}>
                    <div className="flex items-center gap-3">
                      <FotoProduto compacta url={capas.get(p.id) ?? null} />
                      <div className="min-w-0">
                        <Link href={`/produtos/${p.id}`} className="font-medium text-ink after:absolute after:inset-0">
                          {p.nome}
                        </Link>
                        <p className="text-xs text-ink-muted">
                          {[p.categorias?.nome, p.marca, p.tem_variacoes ? "com variações" : null].filter(Boolean).join(" · ") ||
                            "Sem categoria"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${tdClass} hidden text-right tabular-nums text-ink-muted sm:table-cell`}>
                    {formatBRL(custo)}
                    {p.tem_variacoes && Number(p.custo_max) !== custo && (
                      <span className="block text-xs text-ink-faint">até {formatBRL(p.custo_max)}</span>
                    )}
                  </td>
                  <td className={`${tdClass} text-right tabular-nums text-ink`}>
                    {formatBRL(preco)}
                  </td>
                  <td
                    className={`${tdClass} hidden text-right tabular-nums sm:table-cell ${margem === null ? "text-ink-faint" : margem < 0 ? "text-danger" : margem < 20 ? "text-warning" : "text-positive"}`}
                  >
                    {margem === null ? "" : `${margem.toFixed(0)}%`}
                  </td>
                  <td className={`${tdClass} text-right`}>
                    <Badge tone={situacao === "sem" ? "negative" : situacao === "baixo" ? "warning" : "positive"}>
                      {p.estoque_total} {p.unidade_medida}
                    </Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </Table>
        </div>
        </>
      )}
    </div>
  );
}
