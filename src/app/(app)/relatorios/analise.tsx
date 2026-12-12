import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatBRL } from "@/lib/format";
import { agruparVendas, formatPct, margem, totaisDeVendas, vendasConcluidas, type GrupoDeVendas } from "@/lib/relatorios";
import { caixaDoPeriodo, capasDeProdutos, dinheiroParado, ordenarProdutos, produtosVendidos } from "@/lib/relatorios-dados";
import { Grupo } from "@/components/ajustes";
import { Badge, EmptyState, FaixaNumeros, Segmentos, btnSecondary } from "@/components/ui";
import { LinhaBarra } from "@/components/graficos/barras";
import { FotoProduto } from "@/components/foto-produto";

// Relatório do período: números, a conta (quanto sobrou), produtos, canais, despesas e estoque parado.
//   Sobrou = Lucro das vendas − Despesas (mesma conta do PDF, ver lib/fechamento)

export type ListaDeProdutos = "lucro" | "vendidos" | "baixa";
export type CorteDeMargem = "canal" | "pagamento";

export async function carregarAnalise(supabase: SupabaseClient, inicio: string, fimExclusivo: string, lista: ListaDeProdutos) {
  const [vendas, caixa, produtos, parado] = await Promise.all([
    vendasConcluidas(supabase, inicio, fimExclusivo),
    caixaDoPeriodo(supabase, inicio, fimExclusivo),
    produtosVendidos(supabase, inicio, fimExclusivo),
    dinheiroParado(supabase),
  ]);
  // margem baixa: vendeu e rendeu menos de 15% ou deu prejuízo; os piores primeiro
  const melhores = (
    lista === "baixa" ? produtos.filter((p) => p.lucro < 0 || (p.receita > 0 && p.margem < 15)).sort((a, b) => a.margem - b.margem) : ordenarProdutos(produtos, lista)
  ).slice(0, 5);
  const capas = await capasDeProdutos(supabase, [...melhores.map((p) => p.id).filter((id): id is string => !!id), ...parado.maiores.map((p) => p.id)]);
  const totais = totaisDeVendas(vendas);
  const gastosDasVendas = vendas.reduce((s, v) => s + v.outros_gastos, 0);
  return {
    totais,
    gastosDasVendas,
    custo: totais.receita - totais.lucro - gastosDasVendas,
    sobrou: totais.lucro - caixa.despesas,
    caixa,
    temProdutos: produtos.length > 0,
    melhores,
    canais: agruparVendas(vendas, "canal", "Sem canal"),
    pagamentos: agruparVendas(vendas, "forma_pagamento", "Não informada"),
    parado,
    capas,
  };
}

// uma linha da conta: rótulo à esquerda, valor à direita
function LinhaConta({ rotulo, detalhe, valor, menos = false, forte = false, tom = "text-ink" }: { rotulo: string; detalhe?: string; valor: number; menos?: boolean; forte?: boolean; tom?: string }) {
  return (
    <li className="flex items-center gap-3 px-4 py-3">
      <div className="min-w-0 flex-1">
        <p className={`truncate text-[17px] text-ink ${forte ? "font-semibold" : ""}`}>{rotulo}</p>
        {detalhe && <p className="truncate text-[13px] text-ink-muted">{detalhe}</p>}
      </div>
      <p className={`shrink-0 text-[17px] tabular-nums ${forte ? "font-semibold" : ""} ${tom}`}>
        {menos || valor < 0 ? "− " : ""}
        {formatBRL(Math.abs(valor))}
      </p>
    </li>
  );
}

export function Analise({
  dados,
  titulo,
  comparacao,
  lista,
  hrefLista,
  corte,
  hrefCorte,
  pdf,
}: {
  dados: Awaited<ReturnType<typeof carregarAnalise>>;
  titulo: string;
  comparacao?: string;
  lista: ListaDeProdutos;
  hrefLista: (l: ListaDeProdutos) => string;
  corte: CorteDeMargem;
  hrefCorte: (c: CorteDeMargem) => string;
  pdf: string | null;
}) {
  const { totais, gastosDasVendas, custo, sobrou, caixa, temProdutos, melhores, parado, capas } = dados;
  const grupos: GrupoDeVendas[] = corte === "canal" ? dados.canais : dados.pagamentos;
  const semNada = totais.vendas === 0 && caixa.entradas === 0 && caixa.saidas === 0;
  const valorDaLista = (p: (typeof melhores)[number]) => (lista === "vendidos" ? p.quantidade : p.lucro);
  const maiorProduto = Math.max(...melhores.map(valorDaLista), 1);
  const maiorMargem = Math.max(...grupos.map((g) => Math.abs(g.margem)), 1);
  const maiorGasto = Math.max(...caixa.gastos.map((g) => g.valor), 1);

  // o parado é de hoje, não do período: aparece mesmo sem movimento
  const grupoParado = parado.total > 0 && (
    <Grupo titulo={`Parado hoje: ${formatBRL(parado.total)}`} semPadding>
      <ul className="divide-y divide-line">
        {parado.maiores.map((p) => (
          <li key={p.id} className="flex items-center gap-3 px-4 py-3">
            <FotoProduto url={capas.get(p.id) ?? null} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] text-ink">{p.nome}</p>
              <p className="truncate text-[13px] text-ink-muted">
                {p.estoque} em estoque, há {p.dias} dias
              </p>
            </div>
            <p className="shrink-0 text-[15px] font-semibold tabular-nums text-ink">{formatBRL(p.valor)}</p>
          </li>
        ))}
      </ul>
    </Grupo>
  );

  return (
    <div className="flex flex-col gap-7">
      {semNada ? (
        <>
          <EmptyState
            ilustracao="grafico"
            title="Sem movimento neste período"
            action={
              <Link href="/vendas/novo" className={btnSecondary}>
                Nova venda
              </Link>
            }
          />
          {grupoParado}
        </>
      ) : (
        <>
        <FaixaNumeros
          itens={[
            { label: sobrou >= 0 ? "Sobrou" : "Faltou", value: formatBRL(Math.abs(sobrou)), tone: sobrou >= 0 ? "positive" : "negative", hint: comparacao },
            { label: "Vendido", value: formatBRL(totais.receita) },
            { label: "Lucro", value: formatBRL(totais.lucro), tone: totais.lucro >= 0 ? "positive" : "negative" },
            { label: "Margem", value: formatPct(margem(totais.lucro, totais.receita)) },
          ]}
        />
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-2 lg:items-start">
          <Grupo titulo={titulo} semPadding>
            <ul className="divide-y divide-line">
              <LinhaConta rotulo="Vendas" detalhe={`${totais.vendas} ${totais.vendas === 1 ? "venda" : "vendas"}`} valor={totais.receita} />
              <LinhaConta rotulo="Custo dos produtos" valor={custo} menos />
              {gastosDasVendas > 0 && <LinhaConta rotulo="Gastos das vendas" valor={gastosDasVendas} menos />}
              <LinhaConta rotulo="Lucro" valor={totais.lucro} forte />
              <LinhaConta rotulo="Despesas" valor={caixa.despesas} menos />
              <LinhaConta rotulo={sobrou >= 0 ? "Sobrou" : "Faltou"} valor={sobrou} forte tom={sobrou >= 0 ? "text-positive" : "text-danger"} />
              {caixa.compras > 0 && <LinhaConta rotulo="Comprou de estoque" detalhe="Virou produto, não é despesa" valor={caixa.compras} tom="text-ink-muted" />}
            </ul>
          </Grupo>

          {temProdutos && (
            <div className="flex flex-col gap-1.5">
              <h2 className="px-4 text-[13px] uppercase text-ink-muted">Produtos</h2>
              <Segmentos
                rotulo="Lista de produtos"
                itens={[
                  { href: hrefLista("lucro"), label: "Mais lucro", ativo: lista === "lucro" },
                  { href: hrefLista("vendidos"), label: "Mais vendidos", ativo: lista === "vendidos" },
                  { href: hrefLista("baixa"), label: "Margem baixa", ativo: lista === "baixa" },
                ]}
              />
              <Grupo semPadding>
                <ul className="divide-y divide-line">
                  {melhores.length === 0 && <li className="px-4 py-3 text-[15px] text-ink-muted">Nenhum produto com margem baixa</li>}
                  {lista === "baixa"
                    ? melhores.map((p) => (
                        <li key={p.id ?? p.nome} className="flex items-center gap-3 px-4 py-3">
                          <FotoProduto url={(p.id && capas.get(p.id)) || null} />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[15px] text-ink">{p.nome}</p>
                            <p className="truncate text-[13px] text-ink-muted">
                              {p.quantidade} un · lucro {formatBRL(p.lucro)}
                            </p>
                          </div>
                          <Badge tone={p.margem < 0 ? "negative" : "warning"}>{p.margem < 0 ? "Prejuízo" : `Margem ${formatPct(p.margem)}`}</Badge>
                        </li>
                      ))
                    : melhores.map((p) => (
                        <LinhaBarra
                          key={p.id ?? p.nome}
                          inicio={<FotoProduto url={(p.id && capas.get(p.id)) || null} />}
                          nome={p.nome}
                          tom="verde"
                          valor={lista === "lucro" ? formatBRL(p.lucro) : `${p.quantidade} un`}
                          valorTom={lista === "lucro" && p.lucro < 0 ? "text-danger" : "text-ink"}
                          fracao={Math.max(valorDaLista(p), 0) / maiorProduto}
                          detalhe={lista === "lucro" ? `${p.quantidade} un · margem ${formatPct(p.margem)}` : `lucro ${formatBRL(p.lucro)}`}
                        />
                      ))}
                </ul>
              </Grupo>
            </div>
          )}

          {totais.vendas > 0 && (
            <div className="flex flex-col gap-1.5">
              <h2 className="px-4 text-[13px] uppercase text-ink-muted">Margem das vendas</h2>
              <Segmentos
                rotulo="Margem das vendas"
                itens={[
                  { href: hrefCorte("canal"), label: "Por canal", ativo: corte === "canal" },
                  { href: hrefCorte("pagamento"), label: "Por pagamento", ativo: corte === "pagamento" },
                ]}
              />
              <Grupo semPadding>
                <ul className="divide-y divide-line">
                  {grupos.map((g) => (
                    <LinhaBarra
                      key={g.nome}
                      nome={g.nome}
                      tom={g.margem < 0 ? "perigo" : "azul"}
                      valor={formatPct(g.margem)}
                      valorTom={g.margem < 0 ? "text-danger" : "text-ink"}
                      fracao={Math.abs(g.margem) / maiorMargem}
                      detalhe={`${g.vendas} ${g.vendas === 1 ? "venda" : "vendas"} · ${formatBRL(g.receita)} · lucro ${formatBRL(g.lucro)}`}
                    />
                  ))}
                </ul>
              </Grupo>
            </div>
          )}

          {caixa.gastos.length > 0 && (
            <Grupo titulo="Despesas por categoria" semPadding>
              <ul className="divide-y divide-line">
                {caixa.gastos.map((g) => (
                  <LinhaBarra key={g.categoria} nome={g.categoria} valor={formatBRL(g.valor)} fracao={g.valor / maiorGasto} />
                ))}
              </ul>
            </Grupo>
          )}
          {grupoParado}
        </div>
        </>
      )}

      {pdf && !semNada && (
        <a href={pdf} download className={`${btnSecondary} self-start`}>
          Baixar PDF do mês
        </a>
      )}
    </div>
  );
}
