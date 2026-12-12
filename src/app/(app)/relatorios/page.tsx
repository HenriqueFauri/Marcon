import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { formatData, nomeDoMes } from "@/lib/format";
import { mensagemDeErro } from "@/lib/action";
import { comecarNaPrimeira, resolverPeriodo } from "@/lib/periodo";
import { comparacaoComMesAnterior, type ComparacaoDoMes } from "@/lib/fechamento";
import { ErrorMessage, PageHeader, btnSecondary } from "@/components/ui";
import { FormDatas, PeriodoMenu } from "@/components/seletor-periodo";
import { Analise, carregarAnalise } from "./analise";

export const metadata: Metadata = { title: "Relatórios" };

// Uma página só: o período (vem da URL) e, embaixo, os cartões com gráfico.
export default async function RelatoriosPage({ searchParams }: PageProps<"/relatorios">) {
  const sp = await searchParams;
  const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  let periodo = resolverPeriodo({ mes: texto(sp.mes), meses: texto(sp.meses), todo: texto(sp.todo), de: texto(sp.de), ate: texto(sp.ate) });

  const supabase = await createClient();
  let dados;
  let comparacao: ComparacaoDoMes | undefined;
  try {
    if (periodo.modo === "todo") {
      // começa no que veio antes: a primeira venda ou o primeiro lançamento
      const [venda, lancamento] = await Promise.all(
        ["vendas", "lancamentos_caixa"].map((t) => supabase.from(t).select("data").order("data", { ascending: true }).limit(1)),
      );
      const datas = [venda.data?.[0]?.data, lancamento.data?.[0]?.data].filter(Boolean) as string[];
      periodo = comecarNaPrimeira(periodo, datas.sort()[0]);
    }
    dados = await carregarAnalise(supabase, periodo);
    if (periodo.modo === "mes") comparacao = await comparacaoComMesAnterior(supabase, periodo.mes, dados.sobrou);
  } catch (e) {
    return (
      <div>
        <PageHeader title="Relatórios" />
        <ErrorMessage>Não foi possível carregar o relatório: {mensagemDeErro(e)}</ErrorMessage>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Relatórios"
        action={
          periodo.modo === "mes" &&
          !dados.semNada && (
            <a href={`/relatorios/fechamento/pdf?mes=${periodo.mes}`} download className={btnSecondary}>
              Baixar PDF
            </a>
          )
        }
      />
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-3">
          <div className="sm:w-72">
            <PeriodoMenu periodo={periodo} basePath="/relatorios" />
          </div>
          {periodo.modo === "intervalo" && <FormDatas basePath="/relatorios" de={periodo.de} ate={periodo.ate} params={{}} />}
          {periodo.modo !== "mes" && (
            <p className="px-1 text-[13px] text-ink-muted">
              {periodo.modo === "todo" ? `Desde ${formatData(periodo.de)} até hoje` : `De ${formatData(periodo.de)} até ${formatData(periodo.ate)}`}
            </p>
          )}
        </div>

        <Analise dados={dados} quando={periodo.modo === "mes" ? `em ${nomeDoMes(periodo.mes).split(" ")[0].toLowerCase()}` : "no período"} comparacao={comparacao} />
      </div>
    </div>
  );
}
