import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { deslocarMes, formatBRL, hojeISO, intervaloDoMes } from "@/lib/format";
import { agruparVendas, margem, totaisDeVendas, vendasConcluidas, type VendaResumo } from "@/lib/relatorios";
import {
  caixaDoPeriodo,
  capasDeProdutos,
  dinheiroParado,
  ordenarProdutos,
  produtosVendidos,
  type CaixaPeriodo,
  type DinheiroParado,
  type ProdutoVendido,
} from "@/lib/relatorios-dados";
import { achadoDasDespesas, achadoDasVendas, calorDasVendas, emCentavos, lucroEscrito, partesDasVendas, partesDe, pctEscrito, reais, ritmoDasVendas } from "@/lib/relatorios-visual";
import type { ComparacaoDoMes } from "@/lib/fechamento";
import type { PeriodoCaixa } from "@/lib/periodo";
import { EmptyState, btnSecondary } from "@/components/ui";
import { CaminhoDoDinheiro } from "@/components/graficos/caminho-dinheiro";
import { CartaoGrafico, classeDaParte } from "@/components/graficos/cartao";
import { FotoProduto } from "@/components/foto-produto";
import { CartaoCalor, CartaoOrigem, CartaoProdutos, CartaoRitmo, type ChaveDeLista, type ListaDeProdutos } from "./cartoes";

// Relatório do período: o caminho do dinheiro (quanto sobrou), ritmo, horário, produtos, canais, despesas e estoque parado.
//   Sobrou = Lucro das vendas − Despesas (mesma conta do PDF, ver lib/fechamento)

const SEM_CANAL = "Sem canal";
const SEM_PAGAMENTO = "Não informada";
const MARGEM_BAIXA = 15;
const POR_LISTA = 5;

export async function carregarAnalise(supabase: SupabaseClient, periodo: PeriodoCaixa, hoje: string = hojeISO()) {
  const { inicio, fimExclusivo } = periodo;
  const anterior = periodo.modo === "mes" ? intervaloDoMes(deslocarMes(periodo.mes, -1)) : null;
  const [vendas, caixa, produtos, parado, doMesAnterior] = await Promise.all([
    vendasConcluidas(supabase, inicio, fimExclusivo),
    caixaDoPeriodo(supabase, inicio, fimExclusivo),
    produtosVendidos(supabase, inicio, fimExclusivo),
    dinheiroParado(supabase),
    anterior ? vendasConcluidas(supabase, anterior.inicio, anterior.fimExclusivo) : Promise.resolve([]),
  ]);
  const ranking = {
    lucro: ordenarProdutos(produtos, "lucro"),
    vendidos: ordenarProdutos(produtos, "vendidos"),
    // margem baixa: rendeu menos de 15% ou deu prejuízo; os piores primeiro
    baixa: produtos.filter((p) => p.lucro < 0 || (p.receita > 0 && p.margem < MARGEM_BAIXA)).sort((a, b) => a.margem - b.margem),
  };
  const naTela = Object.values(ranking).flatMap((l) => l.slice(0, POR_LISTA));
  const maiores = parado.maiores.slice(0, 3);
  const capas = await capasDeProdutos(supabase, [...naTela.map((p) => p.id).filter((id): id is string => !!id), ...maiores.map((p) => p.id)]);
  return montarAnalise({ vendas, doMesAnterior, caixa, ranking, parado: { ...parado, maiores }, capas, periodo, hoje });
}

// Monta o que cada cartão mostra a partir do que foi lido
function montarAnalise({
  vendas,
  doMesAnterior,
  caixa,
  ranking,
  parado,
  capas,
  periodo,
  hoje,
}: {
  vendas: VendaResumo[];
  doMesAnterior: VendaResumo[];
  caixa: CaixaPeriodo;
  ranking: Record<ChaveDeLista, ProdutoVendido[]>;
  parado: DinheiroParado;
  capas: Map<string, string>;
  periodo: PeriodoCaixa;
  hoje: string;
}) {
  const totais = totaisDeVendas(vendas);
  const gastosDasVendas = vendas.reduce((s, v) => s + v.outros_gastos, 0);
  const canais = partesDasVendas(agruparVendas(vendas, "canal", SEM_CANAL));
  const pagamentos = partesDasVendas(agruparVendas(vendas, "forma_pagamento", SEM_PAGAMENTO));
  return {
    totais,
    gastosDasVendas,
    custo: totais.receita - totais.lucro - gastosDasVendas,
    sobrou: emCentavos(totais.lucro - caixa.despesas),
    caixa,
    semNada: totais.vendas === 0 && caixa.entradas === 0 && caixa.saidas === 0,
    ritmo: ritmoDasVendas(vendas, periodo.de, periodo.ate, hoje, periodo.modo === "mes" ? periodo.mes : null, doMesAnterior),
    calor: calorDasVendas(vendas),
    listas: ranking.lucro.length > 0 ? listasDeProdutos(ranking, capas) : null,
    canal: { partes: canais, achado: achadoDasVendas(canais, SEM_CANAL, "canal") },
    pagamento: { partes: pagamentos, achado: achadoDasVendas(pagamentos, SEM_PAGAMENTO, "pagamento") },
    despesas: partesDe(caixa.gastos.map((g) => ({ nome: g.categoria, valor: g.valor }))),
    parado: { ...parado, maiores: parado.maiores.map((p) => ({ ...p, capa: capas.get(p.id) ?? null })) },
  };
}

function listasDeProdutos({ lucro, vendidos, baixa }: Record<ChaveDeLista, ProdutoVendido[]>, capas: Map<string, string>): Record<ChaveDeLista, ListaDeProdutos> {
  // medida: o que a barra compara; teto: a barra cheia
  const itens = (lista: ProdutoVendido[], teto: number, texto: (p: ProdutoVendido) => { medida: number; valor: string; detalhe: string; ruim?: boolean }) =>
    lista.slice(0, POR_LISTA).map((p) => {
      const { medida, valor, detalhe, ruim = false } = texto(p);
      return { chave: p.id ?? p.nome, nome: p.nome, capa: (p.id && capas.get(p.id)) || null, valor, detalhe, ruim, fracao: teto > 0 ? Math.min(Math.max(medida / teto, 0), 1) : 0 };
    });
  return {
    lucro: {
      achado: lucro[0].lucro > 0 ? `${lucro[0].nome} puxa o lucro` : "Nenhum produto deu lucro",
      itens: itens(lucro, lucro[0].lucro, (p) => ({ medida: p.lucro, valor: `${p.lucro < 0 ? "− " : ""}${formatBRL(Math.abs(p.lucro))}`, detalhe: `${p.quantidade} un · margem ${pctEscrito(p.margem)}`, ruim: p.lucro < 0 })),
    },
    vendidos: {
      achado: `${vendidos[0].nome} é o que mais sai`,
      itens: itens(vendidos, vendidos[0].quantidade, (p) => ({ medida: p.quantidade, valor: `${p.quantidade} un`, detalhe: lucroEscrito(p.lucro) })),
    },
    baixa: {
      achado:
        baixa.length === 0
          ? `Nenhum produto rende menos de ${MARGEM_BAIXA}%`
          : `${baixa.length === 1 ? "1 produto rende" : `${baixa.length} produtos rendem`} menos de ${MARGEM_BAIXA}%`,
      itens: itens(baixa, MARGEM_BAIXA, (p) => ({ medida: p.margem, valor: pctEscrito(p.margem), detalhe: `${p.quantidade} un · ${lucroEscrito(p.lucro)}`, ruim: p.lucro < 0 })),
    },
  };
}

type Dados = ReturnType<typeof montarAnalise>;

const TONS_DA_COMPARACAO: Record<ComparacaoDoMes["tom"], string> = {
  bom: "bg-positive-tint text-positive",
  ruim: "bg-danger-tint text-danger",
  neutro: "bg-fill text-ink-2",
};

function CartaoDoDinheiro({ dados, quando, comparacao }: { dados: Dados; quando: string; comparacao?: ComparacaoDoMes }) {
  const { totais, sobrou, custo, gastosDasVendas, caixa } = dados;
  const valor = formatBRL(Math.abs(sobrou));
  const deCem = totais.receita > 0 ? (sobrou / totais.receita) * 100 : 0;
  const inteiro = Math.round(deCem);
  return (
    <section className="cartao-vivo entra-cartao motion-reduce:animate-none! grid min-w-0 grid-cols-1 gap-5 rounded-3xl p-[18px] lg:col-span-12 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-center lg:gap-9 lg:p-[22px]">
      <div className="min-w-0">
        <h2 className="text-[13px] text-vivo-muted">
          {sobrou >= 0 ? "Sobrou" : "Faltou"} {quando}
        </h2>
        <p
          className={`mt-0.5 whitespace-nowrap font-bold leading-[1.1] tracking-tighter tabular-nums ${valor.length > 12 ? "text-[34px] lg:text-[40px]" : "text-[42px] lg:text-[50px]"} ${
            sobrou >= 0 ? "text-vivo-ink" : "text-danger"
          }`}
        >
          {valor}
        </p>
        {comparacao && <p className={`mt-2 inline-block rounded-full px-3 py-1 text-[13px] font-semibold ${TONS_DA_COMPARACAO[comparacao.tom]}`}>{comparacao.texto}</p>}
        {deCem > 0 && (
          <>
            <p className="mt-4 text-[17px] leading-snug text-vivo-ink">
              De cada R$&nbsp;100 vendidos, <b className="text-brand-text">{inteiro < 1 ? `sobrou menos de ${reais(1)}` : `${inteiro === 1 ? "sobrou" : "sobraram"} ${reais(inteiro)}`}</b>.
            </p>
            <div className="mt-2.5 flex max-w-[320px] gap-1.5" aria-hidden="true">
              {Array.from({ length: 10 }, (_, i) => (
                <span key={i} className="h-5 flex-1 overflow-hidden rounded-[5px] bg-fill-strong">
                  <span className="block h-full bg-brand" style={{ width: `${Math.min(Math.max(deCem / 10 - i, 0), 1) * 100}%` }} />
                </span>
              ))}
            </div>
          </>
        )}
        {sobrou < 0 && (
          <p className="mt-4 text-[17px] leading-snug text-vivo-ink">
            {totais.vendas === 0 ? "Teve despesa e nenhuma venda." : totais.lucro < 0 ? "As vendas saíram abaixo do custo." : "O lucro das vendas não cobriu as despesas."}
          </p>
        )}
        {totais.vendas > 0 && (
          <p className="mt-4 text-[13px] text-vivo-muted">
            {totais.vendas} {totais.vendas === 1 ? "venda" : "vendas"} · {lucroEscrito(totais.lucro)} · margem {pctEscrito(margem(totais.lucro, totais.receita))}
          </p>
        )}
        {caixa.compras > 0 && <p className="mt-1 text-[13px] text-vivo-muted">Comprou {formatBRL(caixa.compras)} de estoque: virou produto, não é despesa</p>}
      </div>
      <CaminhoDoDinheiro vendido={totais.receita} custo={Math.max(custo, 0)} despesas={caixa.despesas} gastos={gastosDasVendas} />
    </section>
  );
}

function CartaoDespesas({ partes, total, className }: { partes: Dados["despesas"]; total: number; className?: string }) {
  return (
    <CartaoGrafico titulo="Despesas" achado={achadoDasDespesas(partes)} valor={formatBRL(total)} className={className}>
      <div className="mb-3 flex h-11 gap-1" aria-hidden="true">
        {partes.map((p, i) => (
          <span key={p.nome} className={`graf-barra-h min-w-1.5 rounded-[9px] ${classeDaParte(i, p.outros)}`} style={{ flex: `${p.pct} 0 0px` }} />
        ))}
      </div>
      <ul>
        {partes.map((p, i) => (
          <li key={p.nome} className="flex items-center gap-2.5 py-2">
            <i aria-hidden="true" className={`h-3 w-3 shrink-0 rounded-[4px] ${classeDaParte(i, p.outros)}`} />
            <span className="min-w-0 flex-1 truncate text-[15px] text-ink">{p.nome}</span>
            <span className="text-[13px] tabular-nums text-ink-muted">{pctEscrito(Math.round(p.pct))}</span>
            <b className="min-w-[92px] shrink-0 text-right text-[15px] font-semibold tabular-nums text-ink">{formatBRL(p.valor)}</b>
          </li>
        ))}
      </ul>
    </CartaoGrafico>
  );
}

// o parado é de hoje, não do período: aparece mesmo sem movimento
function CartaoParado({ parado, className }: { parado: Dados["parado"]; className?: string }) {
  const antigo = parado.faixas[2].valor;
  const maior = Math.max(...parado.faixas.map((f) => f.valor), 1);
  return (
    <CartaoGrafico
      titulo="Parado no estoque hoje"
      achado={antigo > 0 ? `${reais(antigo)} sem vender há 90 dias ou mais` : "Nada parado há 90 dias ou mais"}
      valor={formatBRL(parado.total)}
      className={className}
    >
      <div className="grid grid-cols-3 items-end gap-2">
        {parado.faixas.map((f, i) => (
          <div key={f.de} className="min-w-0">
            <b className="block truncate text-[14px] tabular-nums text-ink">{reais(f.valor)}</b>
            <span aria-hidden="true" className={`graf-barra my-1.5 block rounded-xl ${["ritmo-barra", "parte-3", "parte-1"][i]}`} style={{ height: Math.max((f.valor / maior) * 84, 4) }} />
            <span className="block truncate text-[12px] text-ink-muted">{f.rotulo}</span>
          </div>
        ))}
      </div>
      <ul className="mt-3 divide-y divide-line border-t border-line">
        {parado.maiores.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2.5 last:pb-0">
            <FotoProduto url={p.capa} compacta />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] text-ink">{p.nome}</p>
              <p className="truncate text-[13px] text-ink-muted">
                {p.estoque} em estoque, há {p.dias} dias
              </p>
            </div>
            <b className="shrink-0 text-[15px] font-semibold tabular-nums text-ink">{formatBRL(p.valor)}</b>
          </li>
        ))}
      </ul>
    </CartaoGrafico>
  );
}

export function Analise({ dados, quando, comparacao }: { dados: Dados; quando: string; comparacao?: ComparacaoDoMes }) {
  const { ritmo, calor, listas, canal, pagamento, despesas, parado, caixa } = dados;
  if (dados.semNada) {
    return (
      <div className="flex flex-col gap-3">
        <EmptyState
          ilustracao="grafico"
          title="Sem movimento neste período"
          action={
            <Link href="/vendas/novo" className={btnSecondary}>
              Nova venda
            </Link>
          }
        />
        {parado.total > 0 && <CartaoParado parado={parado} />}
      </div>
    );
  }
  // em cada fileira, quem fica sozinho ocupa a largura toda
  const temOrigem = canal.partes.length > 0;
  const meia = despesas.length > 0 && parado.total > 0 ? "lg:col-span-6" : "lg:col-span-12";
  return (
    <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      <CartaoDoDinheiro dados={dados} quando={quando} comparacao={comparacao} />
      {ritmo && <CartaoRitmo ritmo={ritmo} className={calor ? "lg:col-span-7" : "lg:col-span-12"} />}
      {calor && <CartaoCalor calor={calor} className={ritmo ? "lg:col-span-5" : "lg:col-span-12"} />}
      {listas && <CartaoProdutos listas={listas} className={temOrigem ? "lg:col-span-7" : "lg:col-span-12"} />}
      {temOrigem && <CartaoOrigem canal={canal} pagamento={pagamento} className={listas ? "lg:col-span-5" : "lg:col-span-12"} />}
      {despesas.length > 0 && <CartaoDespesas partes={despesas} total={caixa.despesas} className={meia} />}
      {parado.total > 0 && <CartaoParado parado={parado} className={meia} />}
    </div>
  );
}
