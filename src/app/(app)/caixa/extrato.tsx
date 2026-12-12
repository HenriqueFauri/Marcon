import Link from "next/link";
import type { ReactNode } from "react";
import type { LancamentoCaixa } from "@/types/domain";
import { formatBRL, formatData, hojeISO, somarDias } from "@/lib/format";
import { Grupo } from "@/components/ajustes";
import { SetaLink, linkPendente } from "@/components/seta-link";
import { IconBox, IconWallet } from "@/components/icons";
import { EmptyState } from "@/components/ui";
import { LancamentoForm } from "../fluxo-de-caixa/novo-lancamento-form";

export type LancamentoDoExtrato = LancamentoCaixa & {
  vendas: { cliente_nome: string | null; venda_itens: { produto_id: string | null; produto_nome: string }[] | null } | null;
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

// variação é gravada com travessão no nome; na tela vira vírgula
const semTravessao = (t: string) => t.replace(/\s+[—–]\s+/g, ", ");

// título diz o que foi; o complemento e o tipo só acrescentam (nada de "Venda · Venda")
function textos(l: LancamentoDoExtrato): { titulo: string; complemento: string; tipo: string } {
  const o = origem(l);
  if (l.vendas) {
    // gasto e ajuste guardam o motivo na descrição; o nome do produto esconderia isso
    const itens = l.origem === "gasto" || l.origem === "ajuste" ? [] : (l.vendas.venda_itens ?? []);
    const titulo = itens[0]?.produto_nome ?? l.descricao;
    const complemento = [itens.length > 1 ? `${itens.length} itens` : null, l.vendas.cliente_nome].filter(Boolean).join(" · ");
    return { titulo: semTravessao(titulo), complemento, tipo: o };
  }
  const compra = /^Entrada de estoque:\s*/i;
  if (o === "Estoque" && compra.test(l.descricao)) return { titulo: semTravessao(l.descricao.replace(compra, "")), complemento: "", tipo: "Compra de estoque" };
  const tipo = o === "Manual" ? l.categoria : o;
  return { titulo: l.descricao, complemento: "", tipo: tipo === l.descricao ? "" : tipo };
}

export function Extrato({
  lancamentos,
  total,
  hoje,
  categorias,
  fotos,
  idDaCapa,
}: {
  lancamentos: LancamentoDoExtrato[];
  total: number;
  hoje: string;
  categorias: string[];
  fotos: Map<string, string>;
  idDaCapa: (l: LancamentoDoExtrato) => string | null | undefined;
}) {
  if (lancamentos.length === 0) return <EmptyState title="Nenhum lançamento neste período" />;

  const porDia = new Map<string, LancamentoDoExtrato[]>();
  for (const l of lancamentos) porDia.set(l.data, [...(porDia.get(l.data) ?? []), l]);
  const ontem = somarDias(hojeISO(), -1);
  const nomeDoDia = (dia: string) => (dia === hoje ? "Hoje" : dia === ontem ? "Ontem" : formatData(dia));
  // com a lista cortada, o dia mais antigo pode estar incompleto: fica sem saldo
  const diaCortado = total > lancamentos.length ? lancamentos[lancamentos.length - 1].data : null;
  const comSinal = (v: number) => `${v < 0 ? "−" : "+"} ${formatBRL(Math.abs(v))}`;

  // mesma grade das linhas de Vendas: foto, o que foi, tipo (no computador), valor e seta
  const classe =
    "grid w-full grid-cols-[48px_minmax(0,1fr)_auto_16px] items-center gap-3 px-4 py-3 text-left sm:grid-cols-[52px_minmax(0,1.6fr)_minmax(0,1fr)_140px_16px] sm:gap-4 sm:px-[18px]";
  const toque = "transition active:bg-fill sm:hover:bg-fill/50";

  // a linha leva à venda ou ao produto; lançamento manual abre a janela de editar (com excluir no fim)
  const linha = (l: LancamentoDoExtrato): ReactNode => {
    const { titulo, complemento, tipo } = textos(l);
    const id = idDaCapa(l);
    const foto = (id && fotos.get(id)) || null;
    const manual = origem(l) === "Manual";
    const conteudo = (
      <>
        <span className="h-12 w-12 sm:h-[52px] sm:w-[52px]">
          {foto ? (
            // eslint-disable-next-line @next/next/no-img-element -- link assinado do Storage
            <img src={foto} alt="" className="h-full w-full rounded-[14px] object-cover" />
          ) : (
            <span aria-hidden="true" className="flex h-full w-full items-center justify-center rounded-[14px] bg-fill text-ink-muted">
              {manual ? <IconWallet width={20} height={20} /> : <IconBox width={20} height={20} />}
            </span>
          )}
        </span>
        <span className="min-w-0">
          <span className="block truncate text-[17px] text-ink">{titulo}</span>
          {complemento && <span className="hidden truncate text-[13px] text-ink-muted sm:block">{complemento}</span>}
          <span className="block truncate text-[13px] text-ink-muted sm:hidden">{[tipo, complemento].filter(Boolean).join(" · ")}</span>
        </span>
        <span className="hidden truncate text-[15px] text-ink-2 sm:block">{tipo}</span>
        <span className={`whitespace-nowrap text-right text-[17px] tabular-nums ${l.tipo === "entrada" ? "text-positive" : "text-ink"}`}>
          {comSinal(l.tipo === "entrada" ? Number(l.valor) : -Number(l.valor))}
        </span>
      </>
    );
    if (l.venda_id || l.produto_id) {
      return (
        <Link href={l.venda_id ? `/vendas/${l.venda_id}` : `/produtos/${l.produto_id}`} className={`${classe} ${toque} ${linkPendente}`}>
          {conteudo}
          <SetaLink />
        </Link>
      );
    }
    if (manual) {
      return (
        <LancamentoForm
          hoje={hoje}
          categorias={categorias}
          lancamento={{ id: l.id, tipo: l.tipo, descricao: l.descricao, valor: Number(l.valor), data: l.data, categoria: l.categoria }}
          triggerClassName={`${classe} ${toque}`}
          trigger={
            <>
              {conteudo}
              <span aria-hidden="true" className="text-center text-lg text-ink-faint">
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
        <Grupo
          key={dia}
          semPadding
          titulo={
            <span className="flex items-baseline justify-between gap-3">
              <span>{nomeDoDia(dia)}</span>
              {dia !== diaCortado && <span className="normal-case tabular-nums">{comSinal(doDia.reduce((s, l) => s + (l.tipo === "entrada" ? 1 : -1) * Math.round(Number(l.valor) * 100), 0) / 100)}</span>}
            </span>
          }
        >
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
