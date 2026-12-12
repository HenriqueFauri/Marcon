import type { SupabaseClient } from "@supabase/supabase-js";
import { deslocarMes, formatBRL, hojeISO, intervaloDoMes, nomeDoMes, somarDias } from "@/lib/format";
import { serieEvolucao, totaisDeVendas, vendasConcluidas, type PontoEvolucao, type TotaisVendas } from "@/lib/relatorios";
import {
  aPagarNoPeriodo,
  aReceberNoPeriodo,
  caixaDoPeriodo,
  ordenarProdutos,
  produtosVendidos,
  valorEmEstoque,
  type CaixaPeriodo,
  type ProdutoVendido,
} from "@/lib/relatorios-dados";

// Fechamento do mês: quanto sobrou de verdade, vendas, caixa, despesas e compras de estoque,
// produtos, o que vem no mês seguinte, com o mês anterior ao lado.
//
// Sobrou = Lucro das vendas − Despesas
//   Lucro das vendas = Σ vendas.valor_total − Σ vendas.custo_total (status concluida, data no mês).
//     custo_total já soma o custo dos produtos e os outros gastos da venda (motoboy, embalagem).
//   Despesas = Σ lancamentos_caixa.valor das saídas do mês que não são compra de estoque, nem
//     ligadas a uma venda, nem retirada do dono (ver tipoDeSaida em relatorios-dados).

export interface ResumoMes extends CaixaPeriodo {
  mes: string;
  vendas: TotaisVendas;
  custoMercadorias: number; // custo dos produtos vendidos
  gastosDasVendas: number; // outros gastos das vendas (já descontados do lucro)
  sobrou: number;
  dias: PontoEvolucao[]; // faturamento e lucro de cada dia do mês
  maisLucrativos: ProdutoVendido[]; // só no mês fechado (o anterior vem vazio)
}

async function resumoDoMes(supabase: SupabaseClient, mes: string, comProdutos: boolean): Promise<ResumoMes> {
  const { inicio, fimExclusivo } = intervaloDoMes(mes);
  const [vendas, caixa, produtos] = await Promise.all([
    vendasConcluidas(supabase, inicio, fimExclusivo),
    caixaDoPeriodo(supabase, inicio, fimExclusivo),
    comProdutos ? produtosVendidos(supabase, inicio, fimExclusivo) : Promise.resolve([] as ProdutoVendido[]),
  ]);
  const totais = totaisDeVendas(vendas);
  const gastosDasVendas = vendas.reduce((s, v) => s + v.outros_gastos, 0);
  const custoTotal = totais.receita - totais.lucro;
  return {
    mes,
    vendas: totais,
    custoMercadorias: custoTotal - gastosDasVendas,
    gastosDasVendas,
    ...caixa,
    sobrou: totais.lucro - caixa.despesas,
    dias: serieEvolucao(vendas, inicio, somarDias(fimExclusivo, -1)).pontos,
    maisLucrativos: ordenarProdutos(produtos, "lucro").slice(0, 5),
  };
}

// Sobrou de um período: a mesma conta, sem o resto do fechamento.
async function sobrouEntre(supabase: SupabaseClient, inicio: string, fimExclusivo: string) {
  const [vendas, caixa] = await Promise.all([vendasConcluidas(supabase, inicio, fimExclusivo), caixaDoPeriodo(supabase, inicio, fimExclusivo)]);
  return { sobrou: totaisDeVendas(vendas).lucro - caixa.despesas, temMovimento: vendas.length > 0 || caixa.despesas > 0 };
}

export interface ComparacaoDoMes {
  texto: string;
  tom: "bom" | "ruim" | "neutro";
}

// Compara com o mês anterior. No mês em andamento, só o mesmo trecho dele (dias 1 a hoje).
export async function comparacaoComMesAnterior(supabase: SupabaseClient, mes: string, sobrou: number, hoje: string = hojeISO()): Promise<ComparacaoDoMes | undefined> {
  const anterior = deslocarMes(mes, -1);
  const { inicio, fimExclusivo } = intervaloDoMes(anterior);
  // no mês em andamento corta o anterior no mesmo dia; se ele for mais curto, vale o mês inteiro
  const trecho = somarDias(inicio, Number(hoje.slice(8, 10)));
  const parcial = mes === hoje.slice(0, 7) && trecho < fimExclusivo;
  const antes = await sobrouEntre(supabase, inicio, parcial ? trecho : fimExclusivo);
  if (!antes.temMovimento) return undefined;
  const nome = nomeDoMes(anterior).split(" ")[0].toLowerCase() + (parcial ? ` até o dia ${Number(hoje.slice(8, 10))}` : "");
  // com prejuízo ou base zero a porcentagem engana: mostra o valor de antes
  if (antes.sobrou <= 0 || sobrou < 0) return { texto: `${antes.sobrou < 0 ? "Faltou" : "Sobrou"} ${formatBRL(Math.abs(antes.sobrou))} em ${nome}`, tom: "neutro" };
  const pct = Math.round(((sobrou - antes.sobrou) / antes.sobrou) * 100);
  if (pct === 0) return { texto: `Igual a ${nome}`, tom: "neutro" };
  return { texto: `${Math.abs(pct)}% ${pct > 0 ? "acima" : "abaixo"} de ${nome}`, tom: pct > 0 ? "bom" : "ruim" };
}

export interface ProximoMes {
  mes: string;
  aPagar: { total: number; quantidade: number }; // contas_a_pagar abertas que vencem no mês seguinte
  aReceber: { total: number; quantidade: number }; // parcelas não pagas que vencem no mês seguinte
  estoqueHoje: number; // valor do estoque a custo, hoje
}

export async function fechamentoDoMes(supabase: SupabaseClient, mes: string) {
  const proximo = deslocarMes(mes, 1);
  const p = intervaloDoMes(proximo);
  const [atual, anterior, aPagar, aReceber, estoqueHoje] = await Promise.all([
    resumoDoMes(supabase, mes, true),
    resumoDoMes(supabase, deslocarMes(mes, -1), false),
    aPagarNoPeriodo(supabase, p.inicio, p.fimExclusivo),
    aReceberNoPeriodo(supabase, p.inicio, p.fimExclusivo),
    valorEmEstoque(supabase),
  ]);
  const seguinte: ProximoMes = { mes: proximo, aPagar, aReceber, estoqueHoje };
  return { atual, anterior, seguinte };
}
