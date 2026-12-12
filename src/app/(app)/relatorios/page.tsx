import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { formatData, nomeDoMes } from "@/lib/format";
import { mensagemDeErro } from "@/lib/action";
import { comecarNaPrimeira, paramsDoPeriodo, resolverPeriodo } from "@/lib/periodo";
import { comparacaoComMesAnterior } from "@/lib/fechamento";
import { ErrorMessage, PageHeader } from "@/components/ui";
import { FormDatas, PeriodoMenu } from "@/components/seletor-periodo";
import { Analise, carregarAnalise, type CorteDeMargem, type ListaDeProdutos } from "./analise";

export const metadata: Metadata = { title: "Relatórios" };

// Uma página só: um período e, embaixo, números, a conta, produtos, canais e despesas. Tudo vem da URL.
export default async function RelatoriosPage({ searchParams }: PageProps<"/relatorios">) {
  const sp = await searchParams;
  const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  let periodo = resolverPeriodo({ mes: texto(sp.mes), meses: texto(sp.meses), todo: texto(sp.todo), de: texto(sp.de), ate: texto(sp.ate) });
  const lista: ListaDeProdutos = sp.lista === "vendidos" || sp.lista === "baixa" ? sp.lista : "lucro";
  const corte: CorteDeMargem = sp.por === "pagamento" ? "pagamento" : "canal";

  const supabase = await createClient();
  let dados;
  let comparacao: string | undefined;
  try {
    if (periodo.modo === "todo") {
      // começa no que veio antes: a primeira venda ou o primeiro lançamento
      const [venda, lancamento] = await Promise.all(
        ["vendas", "lancamentos_caixa"].map((t) => supabase.from(t).select("data").order("data", { ascending: true }).limit(1)),
      );
      const datas = [venda.data?.[0]?.data, lancamento.data?.[0]?.data].filter(Boolean) as string[];
      periodo = comecarNaPrimeira(periodo, datas.sort()[0]);
    }
    dados = await carregarAnalise(supabase, periodo.inicio, periodo.fimExclusivo, lista);
    if (periodo.modo === "mes") comparacao = await comparacaoComMesAnterior(supabase, periodo.mes, dados.sobrou);
  } catch (e) {
    return (
      <div>
        <PageHeader title="Relatórios" />
        <ErrorMessage>Não foi possível carregar o relatório: {mensagemDeErro(e)}</ErrorMessage>
      </div>
    );
  }

  // endereço mantendo o período; troca só o que vier em `extra`
  const params = { lista: lista === "lucro" ? undefined : lista, por: corte === "canal" ? undefined : corte };
  const href = (extra: Partial<typeof params>) => {
    const qs = new URLSearchParams(paramsDoPeriodo(periodo));
    for (const [k, v] of Object.entries({ ...params, ...extra })) if (v) qs.set(k, v);
    const s = qs.toString();
    return s ? `/relatorios?${s}` : "/relatorios";
  };

  return (
    <div>
      <PageHeader title="Relatórios" />
      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-3">
          <div className="sm:w-72">
            <PeriodoMenu periodo={periodo} basePath="/relatorios" params={params} />
          </div>
          {periodo.modo === "intervalo" && <FormDatas basePath="/relatorios" de={periodo.de} ate={periodo.ate} params={params} />}
          {periodo.modo !== "mes" && (
            <p className="px-1 text-[13px] text-ink-muted">
              {periodo.modo === "todo" ? `Desde ${formatData(periodo.de)} até hoje` : `De ${formatData(periodo.de)} até ${formatData(periodo.ate)}`}
            </p>
          )}
        </div>

        <Analise
          dados={dados}
          titulo={periodo.modo === "mes" ? `A conta de ${nomeDoMes(periodo.mes).split(" ")[0].toLowerCase()}` : "A conta do período"}
          comparacao={comparacao}
          lista={lista}
          hrefLista={(l) => href({ lista: l === "lucro" ? undefined : l })}
          corte={corte}
          hrefCorte={(c) => href({ por: c === "canal" ? undefined : c })}
          pdf={periodo.modo === "mes" ? `/relatorios/fechamento/pdf?mes=${periodo.mes}` : null}
        />
      </div>
    </div>
  );
}
