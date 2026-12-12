import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatBRL, formatData, hojeISO } from "@/lib/format";
import { mensagemDeErro } from "@/lib/action";
import { comecarNaPrimeira, paramsDoPeriodo, resolverPeriodo } from "@/lib/periodo";
import { paginar } from "@/lib/relatorios";
import { capasDosProdutos } from "@/lib/capas-produto";
import { IconPlus } from "@/components/icons";
import { ErrorMessage, FaixaNumeros, PageHeader, btnPrimary } from "@/components/ui";
import { ItemMenu, MenuPopover } from "@/components/menu-popover";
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
        .select("*, vendas(cliente_nome, venda_itens(produto_id, produto_nome))", { count: "exact" })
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
  // A receber e A pagar somam tudo que está aberto, não só o período: a dica avisa
  const resumoDe = (n: number, um: string, varios: string, atraso: number) =>
    n === 0 ? (
      "em aberto"
    ) : (
      <>
        {n} {n === 1 ? um : varios} em aberto
        {atraso > 0 && <span className="text-danger">, {atraso} em atraso</span>}
      </>
    );
  const tipos = [
    { chave: undefined, label: "Tudo" },
    { chave: "entrada" as const, label: "Entradas" },
    { chave: "saida" as const, label: "Saídas" },
  ];

  // capa do produto de cada linha (o primeiro item da venda ou o produto comprado)
  const idDaCapa = (l: (typeof lista.lancamentos)[number]) => l.vendas?.venda_itens?.[0]?.produto_id ?? l.produto_id;
  const fotos = await capasDosProdutos(
    supabase,
    lista.lancamentos.map(idDaCapa).filter((id): id is string => !!id),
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

      {/* mesma ordem de Vendas: período e filtro, números e a lista por dia */}
      <div className="mb-4 flex items-center gap-2">
        <div className="min-w-0 flex-1 sm:w-72 sm:flex-none">
          <PeriodoMenu periodo={periodo} basePath="/caixa" params={params} />
        </div>
        <MenuPopover rotulo={tipo ? tipos.find((t) => t.chave === tipo)!.label : "Filtro"} destaque={!!tipo} titulo="Filtro" alinhar="direita" className="shrink-0">
          {tipos.map((t) => (
            <ItemMenu key={t.label} href={href({ tipo: t.chave })} ativo={t.chave === tipo}>
              {t.label}
            </ItemMenu>
          ))}
        </MenuPopover>
      </div>
      {periodo.modo === "intervalo" && (
        <div className="mb-4">
          <FormDatas basePath="/caixa" de={periodo.de} ate={periodo.ate} params={params} />
        </div>
      )}
      {!noMes && (
        <p className="mb-3 text-[13px] text-ink-muted">
          {periodo.modo === "todo" ? `Desde o primeiro lançamento, ${formatData(periodo.de)}, até hoje` : `De ${formatData(periodo.de)} até ${formatData(periodo.ate)}`}
        </p>
      )}

      <FaixaNumeros
        className="mb-7"
        itens={[
          { label: "Entrou", value: formatBRL(Number(resumo.entradas)), tone: "positive" },
          { label: "Saiu", value: formatBRL(Number(resumo.saidas)) },
          { label: "A receber", value: formatBRL(soma(parcelas)), hint: resumoDe(parcelas.length, "parcela", "parcelas", atrasadas(parcelas)), href: "/contas-a-receber" },
          { label: "A pagar", value: formatBRL(soma(contas)), hint: resumoDe(contas.length, "conta", "contas", atrasadas(contas)), href: "/contas-a-pagar" },
        ]}
      />

      <Extrato lancamentos={lista.lancamentos} total={lista.total} hoje={hoje} categorias={categorias} fotos={fotos} idDaCapa={idDaCapa} />
    </div>
  );
}
