import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import type { LancamentoCaixa } from "@/types/domain";
import { formatBRL, formatData, hojeISO, nomeDoMes } from "@/lib/format";
import { mensagemDeErro } from "@/lib/action";
import { comecarNaPrimeira, paramsDoPeriodo, resolverPeriodo } from "@/lib/periodo";
import { paginar } from "@/lib/relatorios";
import type { OrdemProdutos } from "@/lib/relatorios-dados";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { IconPlus } from "@/components/icons";
import { ErrorMessage, FaixaNumeros, PageHeader, Segmentos, btnPrimary } from "@/components/ui";
import { FormDatas, PeriodoMenu } from "@/components/seletor-periodo";
import { LancamentoForm } from "../fluxo-de-caixa/novo-lancamento-form";
import { Extrato } from "./extrato";
import { Analise, carregarAnalise } from "./analise";

export const metadata: Metadata = { title: "Caixa" };

// O Caixa é uma página só: um período, o que entrou e saiu, o que receber e pagar e, embaixo,
// Extrato (lançamentos) ou Análise (o antigo Relatórios). Tudo vem da URL.

// a lista mostra os mais recentes; os totais vêm do banco (resumo_caixa) e valem para o período todo
const LIMITE_LISTA = 300;

export default async function CaixaPage({ searchParams }: PageProps<"/caixa">) {
  const sp = await searchParams;
  const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  let periodo = resolverPeriodo({ mes: texto(sp.mes), meses: texto(sp.meses), todo: texto(sp.todo), de: texto(sp.de), ate: texto(sp.ate) });
  const aba = sp.aba === "analise" ? "analise" : "extrato";
  const tipo = sp.tipo === "entrada" || sp.tipo === "saida" ? sp.tipo : undefined;
  const ordem: OrdemProdutos = sp.ordem === "vendidos" ? "vendidos" : "lucro";
  const hoje = hojeISO();

  const supabase = await createClient();
  const titulo = <PageHeader title="Caixa" />;

  let dados;
  try {
    if (periodo.modo === "todo") {
      const { data: primeiro } = await supabase.from("lancamentos_caixa").select("data").order("data", { ascending: true }).limit(1);
      periodo = comecarNaPrimeira(periodo, primeiro?.[0]?.data);
    }
    const { inicio, fimExclusivo } = periodo;

    const extrato = async () => {
      let query = supabase
        .from("lancamentos_caixa")
        .select("*", { count: "exact" })
        .gte("data", inicio)
        .lt("data", fimExclusivo)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false })
        .range(0, LIMITE_LISTA - 1);
      if (tipo) query = query.eq("tipo", tipo);
      const { data, error, count } = await query;
      if (error) throw error;
      return { lancamentos: (data ?? []) as LancamentoCaixa[], total: count ?? data?.length ?? 0 };
    };

    const [resumo, categorias, parcelas, contas, lista, analise] = await Promise.all([
      // entradas e saídas somadas no banco (o PostgREST corta em 1000 linhas)
      supabase.rpc("resumo_caixa", { p_inicio: inicio, p_fim_exclusivo: fimExclusivo }),
      // categorias já usadas, para sugerir no lançamento
      supabase.from("lancamentos_caixa").select("categoria").order("data", { ascending: false }).limit(300),
      paginar<{ valor: number; vencimento: string }>((de, ate) =>
        supabase.from("parcelas").select("valor, vencimento").neq("status", "pago").order("vencimento").order("id").range(de, ate),
      ),
      paginar<{ valor: number; vencimento: string }>((de, ate) =>
        supabase.from("contas_a_pagar").select("valor, vencimento").eq("status", "aberta").order("vencimento").order("id").range(de, ate),
      ),
      aba === "extrato" ? extrato() : null,
      aba === "analise" ? carregarAnalise(supabase, inicio, fimExclusivo, ordem) : null,
    ]);
    const erro = resumo.error ?? categorias.error;
    if (erro) throw erro;
    dados = { resumo: resumo.data as { entradas: number; saidas: number }, categorias: categorias.data ?? [], parcelas, contas, lista, analise };
  } catch (e) {
    return (
      <div>
        {titulo}
        <ErrorMessage>Não foi possível carregar o caixa: {mensagemDeErro(e)}</ErrorMessage>
      </div>
    );
  }

  const { resumo, parcelas, contas, lista, analise } = dados;
  const categorias = Array.from(new Set(dados.categorias.map((c) => c.categoria as string)));
  const soma = (l: { valor: number }[]) => l.reduce((s, i) => s + Number(i.valor), 0);
  const atrasadas = (l: { vencimento: string }[]) => l.filter((i) => i.vencimento < hoje).length;

  // endereço mantendo o período e a aba; troca só o que vier em `extra`
  const params = { aba: aba === "analise" ? "analise" : undefined, tipo, ordem: ordem === "vendidos" ? "vendidos" : undefined };
  const href = (extra: Partial<typeof params>) => {
    const qs = new URLSearchParams(paramsDoPeriodo(periodo));
    for (const [k, v] of Object.entries({ ...params, ...extra })) if (v) qs.set(k, v);
    const s = qs.toString();
    return s ? `/caixa?${s}` : "/caixa";
  };

  const noMes = periodo.modo === "mes";
  // duas linhas no celular: nome em cima, contagem e atraso embaixo (senão o "em atraso" corta)
  const linhaConta = (rotulo: string, n: number, um: string, varios: string, atraso: number) => (
    <>
      <span className="block truncate">{rotulo}</span>
      {n > 0 && (
        <span className="block truncate text-[13px] text-ink-muted">
          {n} {n === 1 ? um : varios}
          {atraso > 0 && <span className="text-danger">, {atraso} em atraso</span>}
        </span>
      )}
    </>
  );

  return (
    <div>
      <PageHeader
        title="Caixa"
        action={
          <LancamentoForm
            hoje={hoje}
            categorias={categorias}
            triggerClassName={btnPrimary}
            trigger={
              <>
                <IconPlus width={16} height={16} /> Lançar
              </>
            }
          />
        }
      />

      <div className="flex flex-col gap-7">
        <div className="flex flex-col gap-3">
          <div className="sm:w-72">
            <PeriodoMenu periodo={periodo} basePath="/caixa" params={params} />
          </div>
          {periodo.modo === "intervalo" && <FormDatas basePath="/caixa" de={periodo.de} ate={periodo.ate} params={params} />}
          {!noMes && (
            <p className="px-1 text-[13px] text-ink-muted">
              {periodo.modo === "todo" ? `Desde o primeiro lançamento, ${formatData(periodo.de)}, até hoje` : `De ${formatData(periodo.de)} até ${formatData(periodo.ate)}`}
            </p>
          )}
        </div>

        <FaixaNumeros
          itens={[
            { label: "Entrou", value: formatBRL(Number(resumo.entradas)), tone: "positive" },
            { label: "Saiu", value: formatBRL(Number(resumo.saidas)) },
          ]}
        />

        <Grupo semPadding>
          <LinhaLink href="/contas-a-receber" rotulo={linhaConta("A receber", parcelas.length, "parcela", "parcelas", atrasadas(parcelas))} detalhe={formatBRL(soma(parcelas))} />
          <LinhaLink href="/contas-a-pagar" rotulo={linhaConta("A pagar", contas.length, "conta", "contas", atrasadas(contas))} detalhe={formatBRL(soma(contas))} />
        </Grupo>

        <div className="flex flex-col gap-3">
          <Segmentos
            rotulo="Seções do caixa"
            substituir={false}
            className="sm:w-80"
            itens={[
              { href: href({ aba: undefined }), label: "Extrato", ativo: aba === "extrato" },
              { href: href({ aba: "analise" }), label: "Análise", ativo: aba === "analise" },
            ]}
          />
          {aba === "extrato" && (
            <Segmentos
              rotulo="Tipo de lançamento"
              className="sm:w-80"
              itens={[
                { href: href({ tipo: undefined }), label: "Tudo", ativo: !tipo },
                { href: href({ tipo: "entrada" }), label: "Entradas", ativo: tipo === "entrada" },
                { href: href({ tipo: "saida" }), label: "Saídas", ativo: tipo === "saida" },
              ]}
            />
          )}
        </div>

        {lista && <Extrato lancamentos={lista.lancamentos} total={lista.total} hoje={hoje} categorias={categorias} />}
        {analise && (
          <Analise
            dados={analise}
            titulo={periodo.modo === "mes" ? `A conta de ${nomeDoMes(periodo.mes).split(" ")[0].toLowerCase()}` : "A conta do período"}
            ordem={ordem}
            hrefOrdem={(o) => href({ ordem: o === "vendidos" ? "vendidos" : undefined })}
            pdf={periodo.modo === "mes" ? `/relatorios/fechamento/pdf?mes=${periodo.mes}` : null}
          />
        )}
      </div>
    </div>
  );
}
