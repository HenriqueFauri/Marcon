import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import { formatBRL } from "@/lib/format";
import { formatPct, totaisDeVendas, vendasConcluidas } from "@/lib/relatorios";
import { caixaDoPeriodo, capasDeProdutos, dinheiroParado, ordenarProdutos, produtosVendidos, type OrdemProdutos } from "@/lib/relatorios-dados";
import { Grupo } from "@/components/ajustes";
import { EmptyState, Segmentos, btnSecondary } from "@/components/ui";
import { LinhaBarra } from "@/components/graficos/barras";
import { FotoProduto } from "@/components/foto-produto";

// Análise do período: a conta (quanto sobrou), produtos, despesas e estoque parado.
//   Sobrou = Lucro das vendas − Despesas (mesma conta do PDF, ver lib/fechamento)

export async function carregarAnalise(supabase: SupabaseClient, inicio: string, fimExclusivo: string, ordem: OrdemProdutos) {
  const [vendas, caixa, produtos, parado] = await Promise.all([
    vendasConcluidas(supabase, inicio, fimExclusivo),
    caixaDoPeriodo(supabase, inicio, fimExclusivo),
    produtosVendidos(supabase, inicio, fimExclusivo),
    dinheiroParado(supabase),
  ]);
  const melhores = ordenarProdutos(produtos, ordem).slice(0, 5);
  const capas = await capasDeProdutos(supabase, [...melhores.map((p) => p.id).filter((id): id is string => !!id), ...parado.maiores.map((p) => p.id)]);
  const totais = totaisDeVendas(vendas);
  const gastosDasVendas = vendas.reduce((s, v) => s + v.outros_gastos, 0);
  return { totais, gastosDasVendas, custo: totais.receita - totais.lucro - gastosDasVendas, caixa, melhores, parado, capas };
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
  ordem,
  hrefOrdem,
  pdf,
}: {
  dados: Awaited<ReturnType<typeof carregarAnalise>>;
  titulo: string;
  ordem: OrdemProdutos;
  hrefOrdem: (o: OrdemProdutos) => string;
  pdf: string | null;
}) {
  const { totais, gastosDasVendas, custo, caixa, melhores, parado, capas } = dados;
  const sobrou = totais.lucro - caixa.despesas;
  const semNada = totais.vendas === 0 && caixa.entradas === 0 && caixa.saidas === 0;
  const maiorProduto = Math.max(...melhores.map((p) => (ordem === "lucro" ? p.lucro : p.quantidade)), 1);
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

          {melhores.length > 0 && (
            <div className="flex flex-col gap-1.5">
              <h2 className="px-4 text-[13px] uppercase text-ink-muted">Produtos</h2>
              <Segmentos
                rotulo="Ordem dos produtos"
                itens={[
                  { href: hrefOrdem("lucro"), label: "Mais lucraram", ativo: ordem === "lucro" },
                  { href: hrefOrdem("vendidos"), label: "Mais vendidos", ativo: ordem === "vendidos" },
                ]}
              />
              <Grupo semPadding>
                <ul className="divide-y divide-line">
                  {melhores.map((p) => (
                    <LinhaBarra
                      key={p.id ?? p.nome}
                      inicio={<FotoProduto url={(p.id && capas.get(p.id)) || null} />}
                      nome={p.nome}
                      tom="verde"
                      valor={ordem === "lucro" ? formatBRL(p.lucro) : `${p.quantidade} un`}
                      valorTom={ordem === "lucro" && p.lucro < 0 ? "text-danger" : "text-ink"}
                      fracao={Math.max(ordem === "lucro" ? p.lucro : p.quantidade, 0) / maiorProduto}
                      detalhe={ordem === "lucro" ? `${p.quantidade} un · margem ${formatPct(p.margem)}` : `lucro ${formatBRL(p.lucro)}`}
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
      )}

      {pdf && !semNada && (
        <a href={pdf} download className={`${btnSecondary} self-start`}>
          Baixar PDF do mês
        </a>
      )}
    </div>
  );
}
