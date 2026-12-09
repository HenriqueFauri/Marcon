import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { lerTudo } from "@/lib/ler-tudo";
import { lerCapas } from "@/lib/capas";
import type { ProdutoComEstoque } from "@/types/domain";
import { SearchInput } from "@/components/search-input";
import { Badge, EmptyState, ErrorMessage, PageHeader, Segmentos, btnPrimary } from "@/components/ui";
import { IconBox } from "@/components/icons";
import { FotoProduto } from "@/components/foto-produto";
import { VistaToggle, type Vista } from "./vista-toggle";

export const metadata: Metadata = { title: "Anúncios" };

const FILTROS = [
  { valor: "", label: "Todos" },
  { valor: "sem", label: "Sem anúncio" },
  { valor: "com", label: "Com anúncio" },
] as const;

export default async function AnunciosPage({ searchParams }: PageProps<"/anuncios">) {
  const sp = await searchParams;
  const q = typeof sp.q === "string" ? sp.q.trim().toLowerCase() : "";
  const filtro = FILTROS.find((f) => f.valor === sp.filtro)?.valor ?? "";
  // a vista vem da URL; sem ela, vale a última escolha (cookie) e, na primeira vez, a lista
  const lembrada = (await cookies()).get("marcon-vista-anuncios")?.value;
  const vistaParam = typeof sp.vista === "string" ? sp.vista : lembrada;
  const vista: Vista = vistaParam === "galeria" ? "galeria" : "lista";

  const supabase = await createClient();
  // tudo página a página (o PostgREST corta cada consulta em 1000 linhas); das fotos vem só a capa de cada produto
  const [{ data, error }, anunciosData, capas] = await Promise.all([
    lerTudo((de, ate) =>
      supabase
        .from("produtos_com_estoque")
        .select("*, categorias(nome)")
        .neq("status", "inativo")
        .order("nome")
        .order("id")
        .range(de, ate),
    ).then(
      (linhas) => ({ data: linhas, error: null }),
      (e: unknown) => ({ data: null, error: { message: e instanceof Error ? e.message : String(e) } }),
    ),
    lerTudo((de, ate) => supabase.from("produto_anuncios").select("produto_id, titulo, descricao").order("id").range(de, ate)).catch(
      () => [],
    ),
    lerCapas(supabase),
  ]);

  if (error) {
    return (
      <div>
        <PageHeader title="Anúncios" />
        <ErrorMessage>Não foi possível carregar os produtos: {error.message}</ErrorMessage>
      </div>
    );
  }

  const produtos = (data ?? []) as ProdutoComEstoque[];
  // um anúncio por produto: tem anúncio quem tem algum texto salvo (as versões antigas por canal contam como o mesmo)
  const comAnuncio = new Set<string>();
  for (const a of anunciosData ?? []) {
    if (a.titulo || a.descricao) comAnuncio.add(a.produto_id);
  }
  // a capa é a primeira foto geral; foto de variação só entra se o produto não tiver nenhuma geral
  const capaPorProduto = new Map([...capas].map(([id, c]) => [id, c.path]));
  const totalFotos = new Map([...capas].map(([id, c]) => [id, c.totalFotos]));

  const lista = produtos.filter((p) => {
    const tem = comAnuncio.has(p.id);
    if (filtro === "sem" && tem) return false;
    if (filtro === "com" && !tem) return false;
    if (!q) return true;
    return [p.nome, p.marca, p.sku, p.categorias?.nome].some((v) => v?.toLowerCase().includes(q));
  });

  // só assina as capas que vão aparecer
  const caminhos = lista.map((p) => capaPorProduto.get(p.id)).filter((c): c is string => !!c);
  const { data: assinadas } = caminhos.length
    ? await supabase.storage.from("produto-fotos").createSignedUrls(caminhos, 3600)
    : { data: [] };
  const urlPorCaminho = new Map((assinadas ?? []).map((a) => [a.path, a.signedUrl]));

  const href = (opcoes: { filtro?: string; vista?: Vista }) => {
    const qs = new URLSearchParams();
    const f = opcoes.filtro ?? filtro;
    if (f) qs.set("filtro", f);
    if (q) qs.set("q", q);
    qs.set("vista", opcoes.vista ?? vista);
    return `/anuncios?${qs.toString()}`;
  };

  return (
    <div>
      <PageHeader title="Anúncios" />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <Segmentos
          rotulo="Filtrar anúncios"
          className="sm:w-96 lg:w-80 lg:shrink-0"
          itens={FILTROS.map((f) => ({ href: href({ filtro: f.valor }), label: f.label, ativo: filtro === f.valor }))}
        />
        <div className="flex min-w-0 items-center gap-3 lg:flex-1 lg:justify-end">
          <SearchInput placeholder="Buscar produto..." />
          <VistaToggle vista={vista} hrefLista={href({ vista: "lista" })} hrefGaleria={href({ vista: "galeria" })} />
        </div>
      </div>

      {produtos.length === 0 ? (
        <EmptyState
          title="Nenhum produto cadastrado"
          description="Cadastre um produto para montar os anúncios dele."
          action={
            <Link href="/produtos/novo" className={btnPrimary}>
              Cadastrar produto
            </Link>
          }
        />
      ) : lista.length === 0 ? (
        <EmptyState title="Nenhum produto encontrado" description="Tente outro termo de busca ou filtro." />
      ) : vista === "galeria" ? (
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
          {lista.map((p) => {
            const capa = capaPorProduto.get(p.id);
            const url = capa ? urlPorCaminho.get(capa) : undefined;
            const tem = comAnuncio.has(p.id);
            const fotos = totalFotos.get(p.id) ?? 0;
            return (
              <li key={p.id} className="hairline relative flex min-w-0 flex-col overflow-hidden rounded-2xl bg-surface hover:bg-fill/50">
                {/* overflow-hidden e a foto absoluta: sem isso uma foto alta estica o quadrado e os cards ficam de tamanhos diferentes */}
                <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-fill text-ink-muted">
                  {url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={url} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
                  ) : (
                    <IconBox width={32} height={32} />
                  )}
                  <div className="absolute left-2 top-2 flex flex-wrap gap-1">
                    {tem && <Badge tone="positive">Com anúncio</Badge>}
                  </div>
                  {fotos > 1 && (
                    <span className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {fotos} fotos
                    </span>
                  )}
                </div>
                <div className="min-w-0 p-2.5">
                  <Link href={`/anuncios/${p.id}`} className="block truncate text-sm font-medium text-ink after:absolute after:inset-0">
                    {p.nome}
                  </Link>
                  <p className="truncate text-xs text-ink-muted">
                    {[p.categorias?.nome, p.marca].filter(Boolean).join(" · ") || "Sem categoria"}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul className="hairline divide-y divide-line overflow-hidden rounded-3xl bg-surface sm:grid sm:grid-cols-2 sm:gap-3 sm:divide-y-0 sm:overflow-visible sm:rounded-none sm:bg-transparent sm:shadow-none xl:grid-cols-3 2xl:grid-cols-4">
          {lista.map((p) => {
            const capa = capaPorProduto.get(p.id);
            const url = capa ? urlPorCaminho.get(capa) : undefined;
            const tem = comAnuncio.has(p.id);
            const fotos = totalFotos.get(p.id) ?? 0;
            return (
              <li key={p.id} className="relative flex min-w-0 items-center gap-3 px-4 py-3 active:bg-fill sm:hairline sm:rounded-2xl sm:bg-surface sm:p-3 sm:hover:bg-fill/50">
                <FotoProduto url={url ?? null} />
                <div className="min-w-0 flex-1">
                  <Link href={`/anuncios/${p.id}`} className="line-clamp-2 text-[17px] leading-snug text-ink after:absolute after:inset-0 sm:text-[15px] sm:font-medium">
                    {p.nome}
                  </Link>
                  <p className="mt-0.5 truncate text-[13px] text-ink-muted">
                    <span className={tem ? "text-positive" : ""}>{tem ? "Com anúncio" : "Sem anúncio"}</span>
                    {" · "}
                    {fotos ? `${fotos} ${fotos === 1 ? "foto" : "fotos"}` : "Sem fotos"}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
