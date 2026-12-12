import Link from "next/link";
import type { ReactNode } from "react";
import type { LancamentoCaixa } from "@/types/domain";
import { formatBRL, formatData, hojeISO, somarDias } from "@/lib/format";
import { Grupo } from "@/components/ajustes";
import { SetaLink, linkPendente } from "@/components/seta-link";
import { EmptyState } from "@/components/ui";
import { LancamentoForm } from "../fluxo-de-caixa/novo-lancamento-form";

export type LancamentoDoExtrato = LancamentoCaixa & {
  vendas: { cliente_nome: string | null; venda_itens: { produto_nome: string }[] | null } | null;
};

// de onde veio o lançamento
function origem(l: LancamentoCaixa) {
  if (l.parcela_id) return "Parcela";
  if (l.venda_id) {
    if (l.origem === "gasto") return "Gasto da venda";
    if (l.origem === "ajuste") return l.tipo === "entrada" ? "Ajuste" : "Estorno";
    return l.tipo === "saida" ? "Estorno" : "Venda";
  }
  if (l.movimento_estoque_id || l.origem === "compra") return "Estoque";
  return "Manual";
}

// título diz o que foi; o detalhe só acrescenta (nada de "Venda · Venda")
function textos(l: LancamentoDoExtrato): { titulo: string; detalhe: string } {
  const o = origem(l);
  if (l.vendas) {
    const cliente = l.vendas.cliente_nome;
    // gasto e ajuste guardam o motivo na descrição; o nome do produto esconderia isso
    const itens = l.origem === "gasto" || l.origem === "ajuste" ? [] : (l.vendas.venda_itens ?? []);
    const titulo = itens[0]?.produto_nome ?? l.descricao;
    const detalhe = [o, itens.length > 1 ? `${itens.length} itens` : null, cliente].filter(Boolean).join(" · ");
    // variação é gravada com travessão no nome; na tela vira vírgula
    return { titulo: titulo.replace(/\s+[—–]\s+/g, ", "), detalhe };
  }
  const compra = /^Entrada de estoque:\s*/i;
  if (o === "Estoque" && compra.test(l.descricao)) return { titulo: l.descricao.replace(compra, ""), detalhe: "Compra de estoque" };
  const detalhe = o === "Manual" ? l.categoria : o;
  return { titulo: l.descricao, detalhe: detalhe === l.descricao ? "" : detalhe };
}

export function Extrato({ lancamentos, total, hoje, categorias }: { lancamentos: LancamentoDoExtrato[]; total: number; hoje: string; categorias: string[] }) {
  if (lancamentos.length === 0) return <EmptyState title="Nenhum lançamento neste período" />;

  const porDia = new Map<string, LancamentoDoExtrato[]>();
  for (const l of lancamentos) porDia.set(l.data, [...(porDia.get(l.data) ?? []), l]);
  const ontem = somarDias(hojeISO(), -1);
  const nomeDoDia = (dia: string) => (dia === hoje ? "Hoje" : dia === ontem ? "Ontem" : formatData(dia));

  // a linha leva à venda ou ao produto; lançamento manual abre a janela de editar (com excluir no fim)
  const linha = (l: LancamentoDoExtrato): ReactNode => {
    const { titulo, detalhe } = textos(l);
    const classe = "flex min-h-[60px] items-center gap-3 px-4 py-2.5 transition hover:bg-fill/60 active:bg-fill";
    const conteudo = (
      <>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[17px] text-ink">{titulo}</span>
          {detalhe && <span className="block truncate text-[13px] text-ink-muted">{detalhe}</span>}
        </span>
        <span className={`shrink-0 whitespace-nowrap text-[17px] tabular-nums ${l.tipo === "entrada" ? "text-positive" : "text-ink"}`}>
          {l.tipo === "entrada" ? "+ " : "− "}
          {formatBRL(l.valor)}
        </span>
      </>
    );
    if (l.venda_id || l.produto_id) {
      return (
        <Link href={l.venda_id ? `/vendas/${l.venda_id}` : `/produtos/${l.produto_id}`} className={`${classe} ${linkPendente}`}>
          {conteudo}
          <SetaLink />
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
              <span aria-hidden="true" className="text-lg text-ink-faint">
                ›
              </span>
            </>
          }
        />
      );
    }
    return <div className={classe}>{conteudo}</div>;
  };

  return (
    <div className="flex flex-col gap-6">
      {Array.from(porDia).map(([dia, doDia]) => (
        <Grupo key={dia} titulo={nomeDoDia(dia)} semPadding>
          <ul className="divide-y divide-line">
            {doDia.map((l) => (
              <li key={l.id}>{linha(l)}</li>
            ))}
          </ul>
        </Grupo>
      ))}
      {total > lancamentos.length && (
        <p className="px-4 text-[13px] text-ink-muted">
          Mostrando os {lancamentos.length} mais recentes de {total}. Os totais contam todos.
        </p>
      )}
    </div>
  );
}
