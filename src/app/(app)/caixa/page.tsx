import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatData, hojeISO } from "@/lib/format";
import { mensagemDeErro } from "@/lib/action";
import { comecarNaPrimeira, paramsDoPeriodo, resolverPeriodo } from "@/lib/periodo";
import { paginar } from "@/lib/relatorios";
import { Grupo, LinhaLink } from "@/components/ajustes";
import { IconPlus } from "@/components/icons";
import { ErrorMessage, FaixaNumeros, PageHeader, Segmentos, btnPrimary } from "@/components/ui";
import { FormDatas, PeriodoMenu } from "@/components/seletor-periodo";
import { LancamentoForm } from "../fluxo-de-caixa/novo-lancamento-form";
import { Extrato, type LancamentoDoExtrato } from "./extrato";

export const metadata: Metadata = { title: "Caixa" };

// O Caixa é só dinheiro: um período, o que entrou e saiu, o que receber e pagar e o extrato.
// A análise do negócio fica em /relatorios. Tudo vem da URL.

// a lista mostra os mais recentes; os totais vêm do banco (resumo_caixa) e valem para o período todo
const LIMITE_LISTA = 300;

export default async function CaixaPage({ searchParams }: PageProps<"/caixa">) {
  const sp = await searchParams;
  const texto = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  // link antigo da aba Análise
  if (sp.aba === "analise") {
    const qs = new URLSearchParams();
    for (const k of ["mes", "meses", "todo", "de", "ate"]) {
      const v = texto(sp[k]);
      if (v) qs.set(k, v);
    }
    if (sp.ordem === "vendidos") qs.set("lista", "vendidos");
    const s = qs.toString();
    redirect(s ? `/relatorios?${s}` : "/relatorios");
  }
  let periodo = resolverPeriodo({ mes: texto(sp.mes), meses: texto(sp.meses), todo: texto(sp.todo), de: texto(sp.de), ate: texto(sp.ate) });
  const tipo = sp.tipo === "entrada" || sp.tipo === "saida" ? sp.tipo : undefined;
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
        // a venda vem junto para a linha dizer o que foi vendido e para quem
        .select("*, vendas(cliente_nome, venda_itens(produto_nome))", { count: "exact" })
        .gte("data", inicio)
        .lt("data", fimExclusivo)
        .order("data", { ascending: false })
        .order("created_at", { ascending: false })
        .range(0, LIMITE_LISTA - 1);
      if (tipo) query = query.eq("tipo", tipo);
      const { data, error, count } = await query;
      if (error) throw error;
      return { lancamentos: (data ?? []) as unknown as LancamentoDoExtrato[], total: count ?? data?.length ?? 0 };
    };

    const [resumo, categorias, parcelas, contas, lista] = await Promise.all([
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
      extrato(),
    ]);
    const erro = resumo.error ?? categorias.error;
    if (erro) throw erro;
    dados = { resumo: resumo.data as { entradas: number; saidas: number }, categorias: categorias.data ?? [], parcelas, contas, lista };
  } catch (e) {
    return (
      <div>
        {titulo}
        <ErrorMessage>Não foi possível carregar o caixa: {mensagemDeErro(e)}</ErrorMessage>
      </div>
    );
  }

  const { resumo, parcelas, contas, lista } = dados;
  const categorias = Array.from(new Set(dados.categorias.map((c) => c.categoria as string)));
  const soma = (l: { valor: number }[]) => l.reduce((s, i) => s + Number(i.valor), 0);
  const atrasadas = (l: { vencimento: string }[]) => l.filter((i) => i.vencimento < hoje).length;

  // endereço mantendo o período; troca só o que vier em `extra`
  const params = { tipo };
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

      {/* no computador, o resumo fica parado à esquerda e o extrato corre à direita */}
      <div className="flex flex-col gap-7 lg:grid lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
       <div className="flex flex-col gap-7 lg:sticky lg:top-6">
        <div className="flex flex-col gap-3">
          <div className="sm:w-72 lg:w-full">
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
       </div>

        <div className="flex flex-col gap-3">
          <Segmentos
            rotulo="Tipo de lançamento"
            className="sm:w-80"
            itens={[
              { href: href({ tipo: undefined }), label: "Tudo", ativo: !tipo },
              { href: href({ tipo: "entrada" }), label: "Entradas", ativo: tipo === "entrada" },
              { href: href({ tipo: "saida" }), label: "Saídas", ativo: tipo === "saida" },
            ]}
          />
          <Extrato lancamentos={lista.lancamentos} total={lista.total} hoje={hoje} categorias={categorias} />
        </div>
      </div>
    </div>
  );
}
