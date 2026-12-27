import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { adminConfirmado } from "@/lib/admin";
import { formatBRL } from "@/lib/format";
import { EmptyState, ErrorMessage, PageHeader } from "@/components/ui";
import { ItemMenu, MenuPopover } from "@/components/menu-popover";
import { SearchInput } from "@/components/search-input";
import { linkPendente } from "@/components/seta-link";
import { carregarContas, saquesPendentes, type LinhaConta } from "../carregar";
import { AcoesRapidas } from "../gerenciar-conta";
import { AbasAdmin, Avatar } from "../pecas";

export const metadata: Metadata = { title: "Contas" };

// quem está pendente ou cancelada com período pago aparece em "Todas" e na busca
const FILTROS: { chave: string; label: string; vale: (l: LinhaConta) => boolean }[] = [
  { chave: "", label: "Todas", vale: () => true },
  { chave: "pagantes", label: "Pagantes", vale: (l) => l.grupo === "pagantes" },
  { chave: "cortesia", label: "Cortesia", vale: (l) => l.grupo === "cortesia" },
  { chave: "teste", label: "Teste", vale: (l) => l.grupo === "teste" },
  { chave: "gratis", label: "Grátis", vale: (l) => l.grupo === "gratis" },
  { chave: "paradas", label: "Paradas", vale: (l) => l.diasParada !== null },
  { chave: "bloqueadas", label: "Bloqueadas", vale: (l) => l.bloqueada },
];

const vendas = (n: number) => `${n} ${n === 1 ? "venda" : "vendas"}`;

function corDoPlano(l: LinhaConta) {
  if (l.bloqueada || l.rotulo.tom === "warning") return "text-warning";
  return l.rotulo.tom === "positive" ? "text-positive" : "text-ink-2";
}

export default async function ContasAdminPage({ searchParams }: PageProps<"/admin/contas">) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!(await adminConfirmado(user))) notFound();

  const admin = createAdminClient();
  if (!admin) {
    return (
      <div>
        <PageHeader title="Administração" />
        <ErrorMessage>Defina SUPABASE_SERVICE_ROLE_KEY no servidor para ver as contas.</ErrorMessage>
      </div>
    );
  }

  const sp = await searchParams;
  const busca = (typeof sp.q === "string" ? sp.q : "").trim().toLowerCase();
  const filtro = FILTROS.find((f) => f.chave === sp.filtro) ?? FILTROS[0];

  const [{ linhas, erroResumo }, saques] = await Promise.all([carregarContas(admin), saquesPendentes(admin)]);

  const filtradas = linhas
    .filter(filtro.vale)
    .filter((l) => !busca || [l.u.email, l.negocio, l.nome].some((t) => t?.toLowerCase().includes(busca)));
  // parou há menos tempo primeiro: é quem tem mais chance de voltar
  if (filtro.chave === "paradas") filtradas.sort((a, b) => (a.diasParada ?? 0) - (b.diasParada ?? 0));
  const somaDoMes = filtradas.reduce((s, l) => s + Number(l.resumo?.valor_mes ?? 0), 0);

  const hrefDoFiltro = (chave: string) => {
    const p = new URLSearchParams();
    if (chave) p.set("filtro", chave);
    if (busca) p.set("q", busca);
    const qs = p.toString();
    return qs ? `/admin/contas?${qs}` : "/admin/contas";
  };

  return (
    <div>
      <PageHeader title="Administração" />
      <AbasAdmin atual="contas" saques={saques.qtd} />

      <div className="mb-6 flex items-center gap-2">
        <SearchInput placeholder="Buscar conta" className="flex-1 sm:w-80 sm:flex-none" />
        <MenuPopover rotulo={filtro.chave ? filtro.label : "Filtro"} destaque={!!filtro.chave} titulo="Filtro" alinhar="direita" className="shrink-0">
          {FILTROS.map((f) => (
            <ItemMenu key={f.chave || "todas"} href={hrefDoFiltro(f.chave)} ativo={f.chave === filtro.chave} contagem={linhas.filter(f.vale).length}>
              {f.label}
            </ItemMenu>
          ))}
        </MenuPopover>
      </div>

      {erroResumo && (
        <div className="mb-4">
          <ErrorMessage>Não consegui ler os números das contas. Rode a migration 0048_admin_seguro.sql.</ErrorMessage>
        </div>
      )}

      {filtradas.length === 0 ? (
        <EmptyState title="Nenhuma conta encontrada" />
      ) : (
        <section>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 px-4 text-[13px] text-ink-muted">
            <h2 className="uppercase">{filtradas.length === 1 ? "1 conta" : `${filtradas.length} contas`}</h2>
            <p className="tabular-nums">{formatBRL(somaDoMes)} no mês</p>
          </div>
          <ul className="hairline divide-y divide-line overflow-hidden rounded-3xl bg-surface">
            {filtradas.map((l) => {
              const parada = filtro.chave === "paradas" ? `Parada há ${l.diasParada} dias` : null;
              const situacao = l.bloqueada ? "Bloqueada" : l.rotulo.texto;
              const andamento = parada ?? (!l.u.email_confirmed_at ? "Não confirmou o cadastro" : l.funil?.texto);
              const lucro = Number(l.resumo?.lucro_mes ?? 0);
              const qtd = l.resumo?.vendas_mes ?? 0;
              return (
                <li key={l.u.id} className={`flex items-center pr-2 ${l.bloqueada ? "opacity-50" : ""}`}>
                  <Link
                    href={`/admin/contas/${l.u.id}`}
                    className={`grid min-w-0 flex-1 grid-cols-[44px_minmax(0,1fr)_auto] items-center gap-3 py-3 pl-4 pr-1 transition active:bg-fill sm:grid-cols-[44px_minmax(0,1.5fr)_minmax(0,1.2fr)_130px] sm:gap-4 sm:hover:bg-fill/50 2xl:grid-cols-[44px_minmax(0,1.5fr)_minmax(0,1.2fr)_130px_130px] ${linkPendente}`}
                  >
                    <Avatar nome={l.titulo} />
                    <span className="min-w-0">
                      <span className="block truncate text-[17px] text-ink">
                        {l.titulo}
                        {l.u.id === user!.id ? <span className="text-ink-muted"> (você)</span> : l.eAdmin && <span className="text-ink-muted"> (admin)</span>}
                      </span>
                      <span className="hidden truncate text-[13px] text-ink-muted sm:block">{l.u.email}</span>
                      <span className={`block truncate text-[13px] sm:hidden ${corDoPlano(l)}`}>{parada ?? situacao}</span>
                    </span>
                    <span className="hidden min-w-0 sm:block">
                      <span className={`block truncate text-[15px] ${corDoPlano(l)}`}>
                        {situacao}
                        {l.motivo && <span className="text-ink-muted"> · {l.motivo}</span>}
                      </span>
                      <span className="block truncate text-[13px] text-ink-muted">{andamento}</span>
                    </span>
                    <span className="text-right">
                      <span className="block text-[17px] tabular-nums text-ink">{formatBRL(Number(l.resumo?.valor_mes ?? 0))}</span>
                      <span className={`block text-[13px] tabular-nums ${!qtd ? "text-ink-muted" : lucro < 0 ? "text-danger" : "text-positive"}`}>
                        {!qtd ? "sem venda" : `${lucro < 0 ? "" : "+"}${formatBRL(lucro)}`}
                      </span>
                    </span>
                    {/* tela grande: o total desde o início tem coluna própria */}
                    <span className="hidden text-right 2xl:block">
                      <span className="block text-[17px] tabular-nums text-ink">{formatBRL(Number(l.resumo?.valor_total ?? 0))}</span>
                      <span className="block text-[13px] tabular-nums text-ink-muted">{vendas(l.resumo?.vendas_total ?? 0)} ao todo</span>
                    </span>
                  </Link>
                  <AcoesRapidas conta={l.gerenciavel} />
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
