import Link from "next/link";
import type { ReactNode } from "react";
import type { LancamentoCaixa } from "@/types/domain";
import { formatBRL, formatData } from "@/lib/format";
import { SetaLink, linkPendente } from "@/components/seta-link";
import { EmptyState, Table, tbodyClass, tdClass, thClass, theadClass } from "@/components/ui";
import { LancamentoForm } from "../fluxo-de-caixa/novo-lancamento-form";

// de onde veio o lançamento; vai como texto no detalhe da linha (selo só para estado raro)
function origem(l: LancamentoCaixa) {
  if (l.parcela_id) return "Parcela";
  if (l.venda_id) return l.tipo === "saida" || l.origem === "ajuste" ? "Estorno" : "Venda";
  if (l.movimento_estoque_id || l.origem === "compra") return "Estoque";
  return "Manual";
}

function detalhe(l: LancamentoCaixa) {
  const o = origem(l);
  return o === l.categoria || o === "Manual" ? l.categoria : `${o} · ${l.categoria}`;
}

function Valor({ l, className = "" }: { l: LancamentoCaixa; className?: string }) {
  return (
    <span className={`whitespace-nowrap tabular-nums ${l.tipo === "entrada" ? "text-positive" : "text-ink"} ${className}`}>
      {l.tipo === "entrada" ? "+ " : "− "}
      {formatBRL(l.valor)}
    </span>
  );
}

export function Extrato({ lancamentos, total, hoje, categorias }: { lancamentos: LancamentoCaixa[]; total: number; hoje: string; categorias: string[] }) {
  if (lancamentos.length === 0) {
    return <EmptyState title="Nenhum lançamento neste período" description="Vendas à vista, parcelas recebidas e compras de estoque entram aqui sozinhas." />;
  }

  // lista do celular separada por dia, como em Vendas
  const porDia = new Map<string, LancamentoCaixa[]>();
  for (const l of lancamentos) porDia.set(l.data, [...(porDia.get(l.data) ?? []), l]);

  // a linha leva à venda ou ao produto; lançamento manual abre a janela de editar (com excluir no fim)
  const linha = (l: LancamentoCaixa, conteudo: ReactNode, classe: string, comSeta: boolean): ReactNode => {
    if (l.venda_id || l.produto_id) {
      return (
        <Link href={l.venda_id ? `/vendas/${l.venda_id}` : `/produtos/${l.produto_id}`} className={`${classe} ${linkPendente}`}>
          {conteudo}
          {comSeta ? <SetaLink /> : null}
        </Link>
      );
    }
    if (origem(l) === "Manual") {
      return (
        <LancamentoForm
          hoje={hoje}
          categorias={categorias}
          lancamento={{ id: l.id, tipo: l.tipo, descricao: l.descricao, valor: Number(l.valor), data: l.data, categoria: l.categoria }}
          triggerClassName={`${classe} w-full text-left`}
          trigger={
            <>
              {conteudo}
              {comSeta && (
                <span aria-hidden="true" className="text-lg text-ink-faint">
                  ›
                </span>
              )}
            </>
          }
        />
      );
    }
    return <div className={classe}>{conteudo}</div>;
  };

  return (
    <div className="flex flex-col gap-3">
      {/* celular: lista agrupada por dia */}
      <div className="flex flex-col gap-6 sm:hidden">
        {Array.from(porDia).map(([dia, doDia]) => (
          <section key={dia}>
            <h2 className="mb-1.5 px-4 text-[13px] uppercase text-ink-muted">{dia === hoje ? "Hoje" : formatData(dia)}</h2>
            <ul className="hairline divide-y divide-line overflow-hidden rounded-3xl bg-surface">
              {doDia.map((l) => (
                <li key={l.id}>
                  {linha(
                    l,
                    <>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[17px] text-ink">{l.descricao}</span>
                        <span className="block truncate text-[13px] text-ink-muted">{detalhe(l)}</span>
                      </span>
                      <Valor l={l} className="shrink-0 text-[17px]" />
                    </>,
                    "flex items-center gap-3 px-4 py-3 transition active:bg-fill",
                    true,
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>

      {/* computador: tabela */}
      <div className="hidden sm:block">
        <Table compacta>
          <thead className={theadClass}>
            <tr>
              <th className={thClass}>Data</th>
              <th className={thClass}>Descrição</th>
              <th className={thClass}>Categoria</th>
              <th className={`${thClass} text-right`}>Valor</th>
            </tr>
          </thead>
          <tbody className={tbodyClass}>
            {lancamentos.map((l) => (
              <tr key={l.id} className="hover:bg-fill/50">
                <td className={`${tdClass} whitespace-nowrap text-ink-2`}>{formatData(l.data)}</td>
                <td className={tdClass}>
                  {linha(
                    l,
                    <span className="min-w-0">
                      <span className="block text-ink hover:underline">{l.descricao}</span>
                      <span className="block text-xs text-ink-muted">{origem(l)}</span>
                    </span>,
                    "block",
                    false,
                  )}
                </td>
                <td className={`${tdClass} text-ink-muted`}>{l.categoria}</td>
                <td className={`${tdClass} text-right font-medium`}>
                  <Valor l={l} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      </div>

      {total > lancamentos.length && (
        <p className="px-4 text-[13px] text-ink-muted">
          Mostrando os {lancamentos.length} mais recentes de {total}. Os totais contam todos.
        </p>
      )}
    </div>
  );
}
